import { ref } from 'vue'
import { leadsApi, notificationsApi, tasksApi } from './api'
import type { Lead, UserTask } from './types'
import { NEW_FUNNEL, PARKED_STATUSES } from './types'

export const liveLeads = ref<Lead[]>([])
export const liveTasks = ref<UserTask[]>([])
export const liveReady = ref(false)
export const liveError = ref('')

export const liveLeadColumns = [
  ...NEW_FUNNEL.map((id) => ({ id, title: id })),
  ...PARKED_STATUSES.map((id) => ({ id, title: id })),
]

let loading: Promise<void> | null = null

export function ensureLive(): Promise<void> {
  if (!loading) loading = load().finally(() => { loading = null })
  return loading
}

async function load(): Promise<void> {
  liveError.value = ''
  try {
    const [leads, tasks] = await Promise.all([leadsApi.list(), tasksApi.list()])
    liveLeads.value = leads.data
    liveTasks.value = tasks.data
    liveReady.value = true
  } catch (error: unknown) {
    liveError.value = (error as { message?: string }).message || 'Не удалось прочитать API'
    liveReady.value = true
  }
}

export async function refreshNotices(): Promise<Array<{ id: string; title: string; text: string; read: boolean; to: string }>> {
  const { data } = await notificationsApi.list(false)
  return data.map((item) => ({
    id: `n-${item.id}`,
    title: item.title,
    text: item.body,
    read: item.is_read,
    to: item.kind === 'task' ? '/tasks' : `/leads?deal=${item.link_id ?? ''}`,
  }))
}

export async function moveLiveLead(id: string, status: string): Promise<void> {
  await leadsApi.updateStatus(Number(id), status)
  const lead = liveLeads.value.find((item) => String(item.id) === id)
  if (lead) lead.status = status
}

export async function moveLiveTask(id: number, status: UserTask['status'], beforeId: number | null): Promise<void> {
  await tasksApi.update(id, { status })
  const from = liveTasks.value.findIndex((task) => task.id === id)
  if (from < 0) return
  const [item] = liveTasks.value.splice(from, 1)
  if (!item) return
  item.status = status
  if (beforeId != null) {
    const index = liveTasks.value.findIndex((task) => task.id === beforeId)
    liveTasks.value.splice(index < 0 ? liveTasks.value.length : index, 0, item)
    return
  }
  liveTasks.value.push(item)
}

export function taskColumn(task: UserTask): 'todo' | 'doing' | 'late' | 'done' {
  if (task.status === 'done') return 'done'
  if (task.status === 'blocked') return 'late'
  if (task.due_date && task.due_date.slice(0, 10) < new Date().toISOString().slice(0, 10)) return 'late'
  if (task.status === 'in_progress') return 'doing'
  return 'todo'
}
