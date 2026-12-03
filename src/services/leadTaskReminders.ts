import { reactive } from 'vue'
import { profile, type ManagerId } from '../data/mock'
import { session } from '../port/session'

/** Напоминания о сроке задачи лида. Дата без времени считается наступившей в этот календарный день. */

export type ReminderAssigneeId = ManagerId | 'demo-contract-maker' | number

export interface LeadReminderTask {
  id: string | number
  title: string
  status: string
  due?: string
  assigneeId: ReminderAssigneeId | null
  assigneeName?: string
  isContract?: boolean
}

export interface TrackedLeadTask {
  id: string
  leadId: string
  leadName: string
  assigneeId: ReminderAssigneeId | null
  title: string
  due: string
  status: string
}

export interface ReminderNote {
  id: string
  leadId: string
  text: string
}

export const trackedLeadTasks = reactive<TrackedLeadTask[]>([])
export const reminderNotes = reactive<ReminderNote[]>([])

export function syncLeadTasks(leadId: string, leadName: string, tasks: LeadReminderTask[]) {
  const next = tasks
    .filter((task) => task.due)
    .map((task) => ({
      id: String(task.id),
      leadId,
      leadName,
      assigneeId: task.assigneeId,
      title: task.title,
      due: task.due || '',
      status: task.status,
    }))
  for (let index = trackedLeadTasks.length - 1; index >= 0; index -= 1) {
    if (trackedLeadTasks[index].leadId === leadId) trackedLeadTasks.splice(index, 1)
  }
  trackedLeadTasks.push(...next)
}

function note(leadId: string, text: string) {
  reminderNotes.push({ id: `rn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, leadId, text })
}

export function parseDue(due: string): Date | null {
  const value = due.trim()
  if (!value) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number)
    return new Date(year, month - 1, day, 23, 59, 0, 0)
  }
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export type DueKind = 'overdue' | 'today'

export function dueKind(due: string, now = new Date()): DueKind | null {
  const parsed = parseDue(due)
  if (!parsed || parsed.getTime() > now.getTime()) return null
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return parsed < start ? 'overdue' : 'today'
}

export function shiftDue(days: number, now = new Date()): string {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`
}

export function reminderViewerId(): ReminderAssigneeId | null {
  if (session.demo) {
    return session.demoEmail.trim().toLowerCase() === profile.email ? profile.id : null
  }
  const id = session.user?.id
  return session.token && typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : null
}

export function eligibleLeadReminder(task: TrackedLeadTask, leadId: string | null): boolean {
  return task.leadId === leadId
    && task.assigneeId !== null
    && task.assigneeId === reminderViewerId()
    && task.status !== 'done'
    && task.status !== 'cancelled'
    && Boolean(dueKind(task.due))
}

function taskById(leadId: string, id: string) {
  return trackedLeadTasks.find((task) => task.id === id && eligibleLeadReminder(task, leadId))
}

export function snoozeLeadTask(leadId: string, id: string, due: string) {
  const task = taskById(leadId, id)
  if (!task || !due) return
  task.due = due
  task.status = 'todo'
  note(task.leadId, `Срок задачи «${task.title}» перенесён на ${due.split('-').reverse().join('.')}`)
}

export function completeLeadTask(leadId: string, id: string) {
  const task = taskById(leadId, id)
  if (!task) return
  task.status = 'done'
  note(task.leadId, `Задача «${task.title}» выполнена`)
}

export function cancelLeadTask(leadId: string, id: string) {
  const task = taskById(leadId, id)
  if (!task) return
  task.status = 'cancelled'
  note(task.leadId, `Задача «${task.title}» отменена`)
}
