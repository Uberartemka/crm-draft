import { reactive, ref } from 'vue'
import { calendarEvents, type CalEvent } from './mock'
import { crm } from './store'
import { calendarApi, type ApiCalendarEvent, type ApiCalendarInput } from '../port/api'
import { isMockMode } from '../port/mode'
import { liveTasks } from '../port/live'

export type AgendaKind = 'call' | 'meet' | 'task' | 'event'
export type AgendaColor = 'blue' | 'pink' | 'violet' | 'amber' | 'green'

export interface AgendaItem {
  id: string
  date: string
  time: string
  title: string
  kind: AgendaKind
  color: AgendaColor
  taskId?: string
  leadId?: string
  apiId?: number
  source: 'calendar' | 'task' | 'created' | 'live'
}

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']
const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']

export function monthTitle(year: number, month: number): string {
  return `${MONTHS[month]} ${year}`
}

export function weekdayName(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const stamp = new Date(Date.UTC(year, month - 1, day))
  const name = WEEKDAYS[stamp.getUTCDay()]
  return name.charAt(0).toUpperCase() + name.slice(1)
}

export function longDate(date: string): string {
  const [year, month] = date.split('-').map(Number)
  return `${weekdayName(date)}, ${MONTHS[month - 1].toLowerCase()} ${year}`
}

export function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const date = new Date(Date.UTC(year, month + delta, 1))
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() }
}

export function monthGrid(year: number, month: number): Array<{ date: string; day: number; outside: boolean }> {
  const first = new Date(Date.UTC(year, month, 1))
  const start = first.getUTCDay()
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const cells: Array<{ date: string; day: number; outside: boolean }> = []
  for (let index = 0; index < start; index += 1) {
    const date = new Date(Date.UTC(year, month, 1 - (start - index)))
    cells.push({ date: date.toISOString().slice(0, 10), day: date.getUTCDate(), outside: true })
  }
  for (let day = 1; day <= days; day += 1) cells.push({ date: isoDate(year, month, day), day, outside: false })
  while (cells.length % 7 !== 0) {
    const date = new Date(Date.UTC(year, month, days + (cells.length - start - days) + 1))
    cells.push({ date: date.toISOString().slice(0, 10), day: date.getUTCDate(), outside: true })
  }
  return cells
}

export function weekOf(date: string): string[] {
  const [year, month, day] = date.split('-').map(Number)
  const stamp = new Date(Date.UTC(year, month - 1, day))
  const start = stamp.getUTCDay()
  return Array.from({ length: 7 }, (_, index) => {
    const next = new Date(stamp)
    next.setUTCDate(stamp.getUTCDate() - start + index)
    return next.toISOString().slice(0, 10)
  })
}

function parseDue(due: string): { date: string; time: string } | null {
  const match = due.match(/^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}:\d{2}))?/)
  if (!match) return null
  return { date: `${match[3]}-${match[2]}-${match[1]}`, time: match[4] || '09:00' }
}

function dueStamp(date: string, time: string): string {
  const [year, month, day] = date.split('-')
  return `${day}.${month}.${year}${time ? ` ${time}` : ''}`
}

const colorOf = (kind: AgendaKind): AgendaColor => {
  if (kind === 'call') return 'blue'
  if (kind === 'meet') return 'pink'
  if (kind === 'task') return 'amber'
  return 'green'
}

const overrides = reactive<Record<string, { date: string; time: string }>>({})
const created = reactive<AgendaItem[]>([])
export const liveEvents = ref<AgendaItem[]>([])
let liveLoaded = false

function fromCalendar(item: CalEvent): AgendaItem {
  const moved = overrides[item.id]
  const kind: AgendaKind = item.kind === 'meet' ? 'meet' : 'call'
  return {
    id: item.id,
    date: moved?.date || item.date,
    time: moved?.time || item.time,
    title: item.title,
    kind,
    color: colorOf(kind),
    source: 'calendar',
  }
}

function fromTask(id: string, title: string, due: string): AgendaItem | null {
  const when = overrides[id] || parseDue(due)
  if (!when) return null
  return { id, date: when.date, time: when.time, title, kind: 'task', color: 'amber', taskId: id, source: 'task' }
}

function fromApi(row: ApiCalendarEvent): AgendaItem {
  const start = row.start || ''
  const kind: AgendaKind = row.kind === 'call' || row.kind === 'meet' || row.kind === 'task' ? row.kind : 'event'
  const moved = overrides[`api-${row.id}`]
  return {
    id: `api-${row.id}`,
    apiId: row.id,
    date: moved?.date || start.slice(0, 10),
    time: moved?.time || (start.length > 11 ? start.slice(11, 16) : '09:00'),
    title: row.title,
    kind,
    color: (['blue', 'pink', 'violet', 'amber', 'green'].includes(row.color || '') ? row.color : colorOf(kind)) as AgendaColor,
    leadId: row.lead_id ? String(row.lead_id) : undefined,
    source: 'live',
  }
}

export function agendaItems(): AgendaItem[] {
  if (!isMockMode()) {
    const tasks = liveTasks.value.flatMap((task) => {
      if (!task.due_date) return []
      const id = `live-${task.id}`
      const moved = overrides[id]
      return [{
        id,
        date: moved?.date || task.due_date.slice(0, 10),
        time: moved?.time || (task.due_date.length > 11 ? task.due_date.slice(11, 16) : '09:00'),
        title: task.title,
        kind: 'task' as const,
        color: 'amber' as const,
        taskId: id,
        source: 'task' as const,
      }]
    })
    return [...liveEvents.value.map((item) => {
      const moved = overrides[item.id]
      return moved ? { ...item, date: moved.date, time: moved.time } : item
    }), ...tasks, ...created]
  }
  const tasks = crm.tasks.flatMap((task) => {
    const row = fromTask(task.id, task.title, task.due)
    return row ? [row] : []
  })
  return [...calendarEvents.map(fromCalendar), ...tasks, ...created]
}

export function agendaOn(date: string): AgendaItem[] {
  return agendaItems().filter((item) => item.date === date).sort((a, b) => a.time.localeCompare(b.time))
}

export async function ensureLiveAgenda(): Promise<void> {
  if (isMockMode() || liveLoaded) return
  liveLoaded = true
  try {
    const { data } = await calendarApi.list()
    liveEvents.value = data.map(fromApi)
  } catch {
    liveEvents.value = []
  }
}

function toInput(item: Pick<AgendaItem, 'title' | 'kind' | 'date' | 'time' | 'color' | 'leadId'>): ApiCalendarInput {
  const start = `${item.date}T${item.time || '09:00'}:00`
  return {
    title: item.title,
    kind: item.kind,
    start,
    end: start,
    all_day: false,
    color: item.color,
    lead_id: item.leadId && /^\d+$/.test(item.leadId) ? Number(item.leadId) : null,
    description: '',
    done: false,
    cancelled: false,
  }
}

export async function addAgenda(item: Omit<AgendaItem, 'id' | 'source'>): Promise<void> {
  if (!isMockMode()) {
    const { data } = await calendarApi.create(toInput(item))
    liveEvents.value.push(fromApi({ ...data, id: data.id, title: item.title, kind: item.kind, start: `${item.date}T${item.time}`, color: item.color, lead_id: item.leadId ? Number(item.leadId) : null }))
    return
  }
  created.push({ ...item, id: `new-${Date.now()}`, source: 'created' })
}

export async function moveAgenda(item: AgendaItem, date: string, time = item.time): Promise<void> {
  overrides[item.id] = { date, time }
  if (item.taskId && isMockMode()) {
    const task = crm.tasks.find((row) => row.id === item.taskId)
    if (task) task.due = dueStamp(date, time)
  }
  if (item.apiId && !isMockMode()) {
    const next = { ...item, date, time }
    await calendarApi.update(item.apiId, toInput(next))
    const row = liveEvents.value.find((entry) => entry.id === item.id)
    if (row) {
      row.date = date
      row.time = time
    }
  }
  const made = created.find((entry) => entry.id === item.id)
  if (made) {
    made.date = date
    made.time = time
  }
}

export const weekdayLabels = WEEKDAYS
