import { reactive, ref } from 'vue'
import { calendarEvents, managers, managerById, profile, type CalEvent, type ManagerId } from './mock'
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
  endDate?: string
  endTime?: string
  allDay?: boolean
  title: string
  kind: AgendaKind
  color: AgendaColor
  taskId?: string
  leadId?: string
  location?: string
  description?: string
  participants?: string[]
  executorId?: ManagerId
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
const patches = reactive<Record<string, Partial<AgendaItem>>>({})
const hidden = reactive<Record<string, boolean>>({})
const created = reactive<AgendaItem[]>([])
export const liveEvents = ref<AgendaItem[]>([])
let liveLoaded = false

function fromCalendar(item: CalEvent): AgendaItem {
  const moved = overrides[item.id]
  const kind: AgendaKind = item.kind === 'meet' ? 'meet' : 'call'
  const person = managerById(item.managerId)
  return {
    id: item.id,
    date: moved?.date || item.date,
    time: moved?.time || item.time,
    endDate: item.endDate || item.date,
    endTime: item.endTime || addHour(moved?.time || item.time),
    allDay: item.allDay,
    title: item.title,
    kind,
    color: colorOf(kind),
    leadId: item.leadId,
    location: item.location,
    description: item.description,
    participants: item.participants || [person.name],
    executorId: item.managerId,
    source: 'calendar',
    ...patches[item.id],
  }
}

export function executorOf(item: Pick<AgendaItem, 'executorId'>): ManagerId {
  return item.executorId || profile.id
}

function executorFromName(name?: string | null): ManagerId | undefined {
  if (!name) return undefined
  const text = name.trim().toLowerCase()
  return managers.find((person) => person.full.toLowerCase() === text || person.name.toLowerCase() === text || text.includes(person.name.toLowerCase()))?.id
}

function addHour(time: string): string {
  const [hour, minute] = time.split(':').map(Number)
  const next = (hour + 1) % 24
  return `${String(next).padStart(2, '0')}:${String(minute || 0).padStart(2, '0')}`
}

function fromTask(id: string, title: string, due: string, executorId?: ManagerId): AgendaItem | null {
  const when = overrides[id] || parseDue(due)
  if (!when) return null
  return {
    id,
    date: when.date,
    time: when.time,
    title,
    kind: 'task',
    color: 'amber',
    taskId: id,
    executorId,
    source: 'task',
    ...patches[id],
  }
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
    endDate: (row.end || start).slice(0, 10),
    endTime: row.end && row.end.length > 11 ? row.end.slice(11, 16) : undefined,
    allDay: row.all_day,
    location: row.location || undefined,
    description: row.description || undefined,
    participants: row.assigned_name ? [row.assigned_name] : [],
    executorId: executorFromName(row.assigned_name),
    leadId: row.lead_id ? String(row.lead_id) : undefined,
    source: 'live',
    ...patches[`api-${row.id}`],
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
        executorId: executorFromName(task.assignee_name),
        source: 'task' as const,
        ...patches[id],
      }]
    })
    return [...liveEvents.value.map((item) => {
      const moved = overrides[item.id]
      const next = moved ? { ...item, date: moved.date, time: moved.time } : item
      return { ...next, ...patches[item.id] }
    }), ...tasks, ...created].filter((item) => !hidden[item.id])
  }
  const tasks = crm.tasks.flatMap((task) => {
    const row = fromTask(task.id, task.title, task.due, task.managerId)
    return row ? [row] : []
  })
  return [...calendarEvents.map(fromCalendar), ...tasks, ...created].filter((item) => !hidden[item.id])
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

function toInput(item: Pick<AgendaItem, 'title' | 'kind' | 'date' | 'time' | 'endDate' | 'endTime' | 'allDay' | 'color' | 'leadId' | 'description' | 'location' | 'executorId'>): ApiCalendarInput {
  const start = `${item.date}T${item.time || '09:00'}:00`
  const end = `${item.endDate || item.date}T${item.endTime || item.time || '10:00'}:00`
  return {
    title: item.title,
    kind: item.kind,
    start,
    end,
    all_day: !!item.allDay,
    color: item.color,
    lead_id: item.leadId && /^\d+$/.test(item.leadId) ? Number(item.leadId) : null,
    description: item.description || '',
    location: item.location || '',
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

export async function updateAgenda(item: AgendaItem, patch: Partial<AgendaItem>): Promise<void> {
  const next = { ...item, ...patch }
  patches[item.id] = { ...patches[item.id], ...patch }
  const made = created.find((entry) => entry.id === item.id)
  if (made) Object.assign(made, patch)
  const live = liveEvents.value.find((entry) => entry.id === item.id)
  if (live) Object.assign(live, patch)
  if (item.apiId && !isMockMode()) await calendarApi.update(item.apiId, toInput(next))
}

export async function removeAgenda(item: AgendaItem): Promise<void> {
  hidden[item.id] = true
  const index = created.findIndex((entry) => entry.id === item.id)
  if (index >= 0) created.splice(index, 1)
  liveEvents.value = liveEvents.value.filter((entry) => entry.id !== item.id)
  if (item.apiId && !isMockMode()) await calendarApi.remove(item.apiId)
}

export async function duplicateAgenda(item: AgendaItem): Promise<void> {
  await addAgenda({ ...item, title: `${item.title} (копия)` })
}

export const weekdayLabels = WEEKDAYS
