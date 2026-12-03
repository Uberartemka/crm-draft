<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { deals, managerById, managers, type BoardTask, type ManagerId, type ParticipantRole, type TaskPriority } from '../data/mock'
import { closeTask, crm, openLead } from '../data/store'
import { leadLayout } from '../leadLayout'
import { tasksApi } from '../port/api'
import { liveTasks } from '../port/live'
import { isMockMode } from '../port/mode'
import type { TaskDetail, UserTask } from '../port/types'
import Icon from './Icon.vue'
import UserAvatar from './UserAvatar.vue'
import OverlayBackdrop from './OverlayBackdrop.vue'

type ApiStatus = 'todo' | 'in_progress' | 'blocked' | 'done'

function isManager(id: string): boolean {
  return managers.some((person) => person.id === id)
}

function asManager(id: string): ManagerId {
  return id as ManagerId
}

interface Item { id: string; text: string; isDone: boolean }
interface Group { id: string; title: string; items: Item[] }
interface Note { id: string; content: string; createdAt: string; authorName: string }
interface Person { id: string; name: string; role: ParticipantRole }
interface FileRow { id: string; name: string; sizeBytes: number }

interface Panel {
  key: string
  liveId: number | null
  title: string
  description: string
  apiStatus: ApiStatus
  priority: TaskPriority
  dueLocal: string
  assigneeId: string
  assigneeLabel: string
  leadId: string
  company: string
  creatorName: string
  createdAt: string
  timeHours: number | null
  estimatedMinutes: number | null
  groups: Group[]
  comments: Note[]
  people: Person[]
  files: FileRow[]
}

const STATUS_LABELS: Record<ApiStatus, string> = {
  todo: 'К выполнению',
  in_progress: 'В работе',
  blocked: 'Срочное',
  done: 'Готово',
}
const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
  urgent: 'Срочный',
}
const ROLE_LABELS: Record<ParticipantRole, string> = {
  accomplice: 'Соисполнитель',
  watcher: 'Наблюдатель',
}
const statusOrder: ApiStatus[] = ['todo', 'in_progress', 'blocked', 'done']
const priorityOrder: TaskPriority[] = ['low', 'medium', 'high', 'urgent']

const mock = isMockMode()
const panel = ref<Panel | null>(null)
const held = ref<Panel | null>(null)
const loading = ref(false)
const error = ref('')
const confirmDelete = ref(false)
const showInvite = ref(false)
const inviteRole = ref<ParticipantRole>('accomplice')
const newComment = ref('')
const mentionQuery = ref('')
const mentionStart = ref(-1)
const commentRef = ref<HTMLTextAreaElement | null>(null)
const newItem = ref<Record<string, string>>({})
const renamingId = ref<string | null>(null)
const renamingTitle = ref('')
const editingId = ref<string | null>(null)
const editingText = ref('')
let holdTimer = 0

const shown = computed(() => panel.value ?? held.value)
const open = computed(() => Boolean(crm.openTaskId))
const sheetTransition = {
  opacity: { duration: 0.12, ease: 'easeOut' as const },
  layout: leadLayout.layout,
}

function inputValue(event: Event): string {
  return (event.target as HTMLInputElement).value
}

function boardStatus(status: ApiStatus): BoardTask['status'] {
  if (status === 'in_progress') return 'doing'
  if (status === 'blocked') return 'late'
  if (status === 'done') return 'done'
  return 'todo'
}

function apiStatusOf(status: BoardTask['status']): ApiStatus {
  if (status === 'doing') return 'in_progress'
  if (status === 'late') return 'blocked'
  if (status === 'done') return 'done'
  return 'todo'
}

function dueToLocal(due: string): string {
  const match = due.match(/^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}:\d{2}))?/)
  if (!match) return ''
  return `${match[3]}-${match[2]}-${match[1]}T${match[4] || '18:00'}`
}

function localToDue(value: string): string {
  const [date, time] = value.split('T')
  if (!date) return ''
  const [year, month, day] = date.split('-')
  return time ? `${day}.${month}.${year} ${time.slice(0, 5)}` : `${day}.${month}.${year}`
}

function hoursOf(minutes?: number): number | null {
  if (!minutes) return null
  return Math.round((minutes / 60) * 10) / 10
}

function companyOf(dealId: string): string {
  return deals.find((deal) => deal.id === dealId)?.company ?? (dealId ? `клиент #${dealId}` : 'без клиента')
}

function fromBoard(task: BoardTask): Panel {
  return {
    key: task.id,
    liveId: null,
    title: task.title,
    description: task.description ?? '',
    apiStatus: apiStatusOf(task.status),
    priority: task.priority ?? (task.urgent ? 'urgent' : 'medium'),
    dueLocal: dueToLocal(task.due),
    assigneeId: task.managerId,
    assigneeLabel: managerById(task.managerId).name,
    leadId: task.dealId,
    company: companyOf(task.dealId),
    creatorName: task.creatorName ?? 'Соколов',
    createdAt: task.createdAt ?? '2026-11-20T10:00',
    timeHours: hoursOf(task.timeSpentMinutes),
    estimatedMinutes: task.estimatedMinutes ?? null,
    groups: (task.checklist ?? []).map((group) => ({
      id: group.id,
      title: group.title,
      items: group.items.map((item) => ({ id: item.id, text: item.text, isDone: item.isDone })),
    })),
    comments: (task.comments ?? []).map((note) => ({ ...note })),
    people: (task.participants ?? []).map((item) => ({
      id: item.managerId,
      name: managerById(item.managerId).name,
      role: item.role,
    })),
    files: (task.attachments ?? []).map((file) => ({ ...file })),
  }
}

function fromLive(task: UserTask, detail?: TaskDetail): Panel {
  const groups = detail?.checklists?.length
    ? detail.checklists
    : detail?.checklist?.length
      ? [{ id: 0, title: 'Чек-лист', items: detail.checklist }]
      : []
  return {
    key: `live-${task.id}`,
    liveId: task.id,
    title: task.title,
    description: detail?.description ?? task.description ?? '',
    apiStatus: task.status,
    priority: task.priority,
    dueLocal: task.due_date ? task.due_date.slice(0, 16) : '',
    assigneeId: task.assignee_id == null ? '' : String(task.assignee_id),
    assigneeLabel: task.assignee_name || 'Без исполнителя',
    leadId: task.client_id ? String(task.client_id) : '',
    company: task.client_id ? `клиент #${task.client_id}` : 'без клиента',
    creatorName: detail?.creator_name || '',
    createdAt: task.created_at,
    timeHours: hoursOf(detail?.time_spent_minutes ?? task.time_spent_minutes),
    estimatedMinutes: detail?.estimated_minutes ?? task.estimated_minutes ?? null,
    groups: groups.map((group) => ({
      id: String(group.id),
      title: group.title,
      items: group.items.map((item) => ({ id: String(item.id), text: item.text, isDone: item.is_done })),
    })),
    comments: (detail?.comments ?? []).map((note) => ({
      id: String(note.id),
      content: note.content,
      createdAt: note.created_at || '',
      authorName: note.author_name || 'Неизвестно',
    })),
    people: (detail?.participants ?? []).map((item) => ({
      id: String(item.user_id),
      name: item.name,
      role: item.role,
    })),
    files: (detail?.attachments ?? []).map((file) => ({
      id: String(file.file_id),
      name: file.original_name,
      sizeBytes: file.size_bytes,
    })),
  }
}

function writeBoard(current: Panel) {
  const task = crm.tasks.find((item) => item.id === current.key)
  if (!task) return
  task.title = current.title
  task.description = current.description
  task.priority = current.priority
  task.urgent = current.priority === 'urgent'
  task.status = boardStatus(current.apiStatus)
  if (current.dueLocal) task.due = localToDue(current.dueLocal)
  if (managers.some((item) => item.id === current.assigneeId)) {
    task.managerId = current.assigneeId as ManagerId
    current.assigneeLabel = managerById(task.managerId).name
  }
  task.timeSpentMinutes = Math.round((current.timeHours ?? 0) * 60)
  task.estimatedMinutes = current.estimatedMinutes
  task.creatorName = current.creatorName
  task.createdAt = current.createdAt
  task.checklist = current.groups.map((group) => ({
    id: group.id,
    title: group.title,
    items: group.items.map((item, index) => ({ id: item.id, text: item.text, isDone: item.isDone, position: index })),
  }))
  task.comments = current.comments.map((note) => ({ ...note }))
  task.participants = current.people.flatMap((item) => (
    managers.some((person) => person.id === item.id)
      ? [{ managerId: item.id as ManagerId, role: item.role }]
      : []
  ))
  task.attachments = current.files.map((file) => ({ ...file }))
}

async function writeLive(current: Panel, field: Partial<UserTask>) {
  const row = liveTasks.value.find((item) => item.id === current.liveId)
  if (row) Object.assign(row, field)
  try {
    await tasksApi.update(current.liveId as number, field)
    error.value = ''
  } catch {
    error.value = 'Не удалось сохранить'
  }
}

function sync(field?: Partial<UserTask>) {
  const current = panel.value
  if (!current) return
  if (current.liveId) {
    if (field) void writeLive(current, field)
    return
  }
  writeBoard(current)
}

watch(
  () => crm.openTaskId,
  async (id) => {
    window.clearTimeout(holdTimer)
    confirmDelete.value = false
    showInvite.value = false
    renamingId.value = null
    editingId.value = null
    error.value = ''
    if (!id) {
      holdTimer = window.setTimeout(() => {
        if (!crm.openTaskId) {
          panel.value = null
          held.value = null
        }
      }, 220)
      return
    }
    if (!mock && id.startsWith('live-')) {
      const liveId = Number(id.slice(5))
      const row = liveTasks.value.find((item) => item.id === liveId)
      loading.value = !row
      if (row) {
        panel.value = fromLive(row)
        held.value = panel.value
      }
      try {
        const { data } = await tasksApi.detail(liveId)
        const next = fromLive(data, data)
        panel.value = next
        held.value = next
      } catch {
        if (!panel.value) error.value = 'Не удалось открыть задачу'
      } finally {
        loading.value = false
      }
      return
    }
    const task = crm.tasks.find((item) => item.id === id)
    panel.value = task ? fromBoard(task) : null
    held.value = panel.value
    loading.value = false
  },
  { immediate: true },
)

const age = computed(() => {
  const current = shown.value
  if (!current?.createdAt) return { full: '', days: 0, old: false }
  const start = new Date(current.createdAt)
  const days = Math.max(0, Math.floor((Date.parse('2026-11-28T12:00:00') - start.getTime()) / 86400000))
  const stamp = start.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
  return { full: days ? `${stamp} · ${days} дн.` : stamp, days, old: days > 30 && current.apiStatus !== 'done' }
})

const dueText = computed(() => (shown.value?.dueLocal ? localToDue(shown.value.dueLocal) : ''))
const dueTone = computed(() => {
  const day = shown.value?.dueLocal.slice(0, 10) ?? ''
  if (!day || shown.value?.apiStatus === 'done') return ''
  if (day < '2026-11-28') return 'overdue'
  if (day === '2026-11-28') return 'today'
  return ''
})

const progress = computed(() => {
  const items = shown.value?.groups.flatMap((group) => group.items) ?? []
  if (!items.length) return null
  const done = items.filter((item) => item.isDone).length
  return { done, total: items.length, pct: Math.round((done / items.length) * 100) }
})

const linked = computed(() => Boolean(shown.value?.leadId && crm.deals.some((deal) => deal.id === shown.value?.leadId)))

const inviteCandidates = computed(() => {
  const current = panel.value
  if (!current || current.liveId) return []
  const taken = new Set([current.assigneeId, ...current.people.map((item) => item.id)])
  return managers.filter((item) => !taken.has(item.id))
})

const mentionCandidates = computed(() => {
  const query = mentionQuery.value.trim().toLowerCase()
  return managers
    .filter((item) => !query || item.name.toLowerCase().includes(query) || item.full.toLowerCase().includes(query))
    .slice(0, 6)
})

function setStatus(value: string) {
  const current = panel.value
  if (!current || !(value in STATUS_LABELS)) return
  current.apiStatus = value as ApiStatus
  sync({ status: current.apiStatus })
}

function setPriority(value: string) {
  const current = panel.value
  if (!current || !(value in PRIORITY_LABELS)) return
  current.priority = value as TaskPriority
  sync({ priority: current.priority })
}

function setAssignee(value: string) {
  const current = panel.value
  if (!current || current.liveId) return
  current.assigneeId = value
  sync()
}

function setDue(value: string) {
  const current = panel.value
  if (!current) return
  current.dueLocal = value
  sync({ due_date: value || undefined })
}

function setTitle(value: string) {
  const current = panel.value
  if (!current) return
  current.title = value
  sync({ title: value })
}

function saveDesc() {
  const current = panel.value
  if (!current) return
  sync({ description: current.description })
}

async function saveTime() {
  const current = panel.value
  if (!current) return
  const minutes = Math.round((current.timeHours ?? 0) * 60)
  if (current.liveId) {
    try {
      await tasksApi.setTime(current.liveId, minutes)
      error.value = ''
    } catch {
      error.value = 'Не удалось сохранить время'
    }
    return
  }
  sync()
}

function toggleItem(item: Item) {
  item.isDone = !item.isDone
  const current = panel.value
  sync()
  if (current?.liveId && Number(item.id)) {
    void tasksApi.updateChecklist(current.liveId, Number(item.id), { is_done: item.isDone }).catch(() => {
      item.isDone = !item.isDone
      error.value = 'Не удалось отметить'
    })
  }
}

async function addItem(group: Group) {
  const text = (newItem.value[group.id] ?? '').trim()
  const current = panel.value
  if (!text || !current) return
  if (current.liveId) {
    try {
      const { data } = await tasksApi.addChecklist(current.liveId, text, Number(group.id) || undefined)
      group.items.push({ id: String(data.id), text, isDone: false })
      newItem.value[group.id] = ''
    } catch {
      error.value = 'Не удалось добавить пункт'
    }
    return
  }
  group.items.push({ id: `i-${Date.now()}`, text, isDone: false })
  newItem.value[group.id] = ''
  sync()
}

async function addGroup() {
  const current = panel.value
  if (!current) return
  if (current.liveId) {
    try {
      const { data } = await tasksApi.createChecklistGroup(current.liveId, 'Новый чек-лист')
      current.groups.push({ id: String(data.id), title: data.title || 'Новый чек-лист', items: [] })
      renamingId.value = String(data.id)
      renamingTitle.value = data.title || 'Новый чек-лист'
    } catch {
      error.value = 'Не удалось создать чек-лист'
    }
    return
  }
  const id = `g-${Date.now()}`
  current.groups.push({ id, title: 'Новый чек-лист', items: [] })
  renamingId.value = id
  renamingTitle.value = 'Новый чек-лист'
  sync()
}

async function saveGroupTitle(group: Group) {
  const title = renamingTitle.value.trim()
  renamingId.value = null
  if (!title || title === group.title) return
  group.title = title
  const current = panel.value
  if (current?.liveId && Number(group.id)) {
    try {
      await tasksApi.renameChecklistGroup(current.liveId, Number(group.id), title)
    } catch {
      error.value = 'Не удалось переименовать'
    }
    return
  }
  sync()
}

async function removeGroup(group: Group) {
  const current = panel.value
  if (!current) return
  current.groups = current.groups.filter((item) => item.id !== group.id)
  if (current.liveId && Number(group.id)) {
    try {
      await tasksApi.deleteChecklistGroup(current.liveId, Number(group.id))
    } catch {
      error.value = 'Не удалось удалить чек-лист'
    }
    return
  }
  sync()
}

function startEdit(item: Item) {
  editingId.value = item.id
  editingText.value = item.text
}

async function saveItem(item: Item) {
  const text = editingText.value.trim()
  editingId.value = null
  if (!text || text === item.text) return
  item.text = text
  const current = panel.value
  if (current?.liveId && Number(item.id)) {
    try {
      await tasksApi.updateChecklist(current.liveId, Number(item.id), { text })
    } catch {
      error.value = 'Не удалось изменить пункт'
    }
    return
  }
  sync()
}

async function removeItem(group: Group, itemId: string) {
  group.items = group.items.filter((item) => item.id !== itemId)
  const current = panel.value
  if (current?.liveId && Number(itemId)) {
    try {
      await tasksApi.deleteChecklist(current.liveId, Number(itemId))
    } catch {
      error.value = 'Не удалось удалить пункт'
    }
    return
  }
  sync()
}

function onCommentTyping() {
  const area = commentRef.value
  if (!area) return
  const before = newComment.value.slice(0, area.selectionStart)
  const at = before.lastIndexOf('@')
  if (at < 0 || before.length - at > 24 || /\s/.test(before.slice(at + 1))) {
    mentionQuery.value = ''
    mentionStart.value = -1
    return
  }
  mentionQuery.value = before.slice(at + 1)
  mentionStart.value = at
}

function pickMention(name: string) {
  if (mentionStart.value < 0) return
  const before = newComment.value.slice(0, mentionStart.value)
  const after = newComment.value.slice(mentionStart.value + 1 + mentionQuery.value.length)
  newComment.value = `${before}@${name} ${after}`
  mentionQuery.value = ''
  mentionStart.value = -1
}

async function sendComment() {
  const content = newComment.value.trim()
  const current = panel.value
  if (!content || !current) return
  if (current.liveId) {
    try {
      await tasksApi.addComment(current.liveId, content)
      const { data } = await tasksApi.detail(current.liveId)
      current.comments = fromLive(data, data).comments
      newComment.value = ''
      error.value = ''
    } catch {
      error.value = 'Не удалось отправить комментарий'
    }
    return
  }
  current.comments.push({
    id: `c-${Date.now()}`,
    content,
    createdAt: '2026-11-28T12:00',
    authorName: 'Соколов',
  })
  newComment.value = ''
  sync()
}

function invite(id: string, name: string) {
  const current = panel.value
  if (!current) return
  current.people.push({ id, name, role: inviteRole.value })
  showInvite.value = false
  if (current.liveId && Number(id)) {
    void tasksApi.addParticipant(current.liveId, Number(id), inviteRole.value).catch(() => {
      error.value = 'Не удалось добавить участника'
    })
    return
  }
  sync()
}

function kick(person: Person) {
  const current = panel.value
  if (!current) return
  current.people = current.people.filter((item) => !(item.id === person.id && item.role === person.role))
  if (current.liveId && Number(person.id)) {
    void tasksApi.removeParticipant(current.liveId, Number(person.id), person.role).catch(() => {
      error.value = 'Не удалось убрать участника'
    })
    return
  }
  sync()
}

function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const current = panel.value
  const file = input.files?.[0]
  input.value = ''
  if (!file || !current || current.liveId) return
  current.files.push({ id: `f-${Date.now()}`, name: file.name, sizeBytes: file.size })
  sync()
}

async function removeTask() {
  const current = panel.value
  if (!current) return
  if (current.liveId) {
    try {
      await tasksApi.remove(current.liveId)
      liveTasks.value = liveTasks.value.filter((item) => item.id !== current.liveId)
    } catch {
      error.value = 'Не удалось удалить задачу'
      return
    }
  } else {
    const index = crm.tasks.findIndex((item) => item.id === current.key)
    if (index >= 0) crm.tasks.splice(index, 1)
  }
  confirmDelete.value = false
  closeTask()
}

function openLinked() {
  const id = panel.value?.leadId
  if (!id || !crm.deals.some((deal) => deal.id === id)) return
  closeTask()
  openLead(id)
}

function parts(text: string): Array<{ kind: 'text' | 'mention' | 'tag'; text: string }> {
  const re = /(@[А-Яа-яЁёA-Za-z]+(?:\s+[А-Яа-яЁёA-Za-z]+)?)|(#[\wа-яёА-ЯЁ-]+)/g
  const out: Array<{ kind: 'text' | 'mention' | 'tag'; text: string }> = []
  let last = 0
  for (const match of text.matchAll(re)) {
    const index = match.index ?? 0
    if (index > last) out.push({ kind: 'text', text: text.slice(last, index) })
    const token = match[0]
    out.push({ kind: token.startsWith('@') ? 'mention' : 'tag', text: token })
    last = index + token.length
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) })
  if (!out.length) out.push({ kind: 'text', text })
  return out
}

function when(iso: string): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function kb(size: number): string {
  return `${Math.max(1, Math.round(size / 1024))} KB`
}

function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !crm.openTaskId) return
  event.preventDefault()
  event.stopImmediatePropagation()
  if (confirmDelete.value) {
    confirmDelete.value = false
    return
  }
  if (showInvite.value) {
    showInvite.value = false
    return
  }
  if (renamingId.value) {
    renamingId.value = null
    return
  }
  if (editingId.value) {
    editingId.value = null
    return
  }
  closeTask()
}

onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => {
  window.clearTimeout(holdTimer)
  window.removeEventListener('keydown', onKey, true)
})
</script>

<template>
  <OverlayBackdrop :open="open" :z="44" @close="closeTask">
    <motion.section
      v-if="shown"
      class="sheet"
      role="dialog"
      aria-modal="true"
      :aria-label="shown.title || 'Задача'"
      :layout-id="`task-${shown.key}`"
      :crossfade="false"
      :initial="{ opacity: 0 }"
      :animate="{ opacity: 1 }"
      :exit="{ opacity: 0 }"
      :transition="sheetTransition"
      @click.stop
    >
      <header class="head">
        <div class="titles">
          <input class="title" :value="shown.title" aria-label="Название задачи" @change="setTitle(inputValue($event))" />
          <p class="meta">
            <span>№{{ shown.key.replace(/^live-/, '') }}</span>
            <span v-if="shown.creatorName">· постановщик: {{ shown.creatorName }}</span>
            <span v-if="age.full" :class="{ old: age.old }">· поставлена: {{ age.full }}</span>
            <span v-if="dueText" :class="dueTone">{{ dueTone === 'overdue' ? 'просрочено · ' : '' }}{{ dueText }}</span>
          </p>
        </div>
        <div class="head-actions">
          <button type="button" class="icon-btn" aria-label="Удалить задачу" title="Удалить задачу" @click="confirmDelete = !confirmDelete"><Icon name="trash" /></button>
          <button type="button" class="icon-btn" aria-label="Закрыть" @click="closeTask"><Icon name="close" /></button>
        </div>
      </header>

      <div v-if="confirmDelete" class="confirm">
        <p>Удалить задачу? Чек-лист и комментарии удалятся вместе с ней.</p>
        <div class="confirm-actions">
          <button type="button" class="btn-primary" @click="removeTask">Удалить</button>
          <button type="button" class="btn-ghost" @click="confirmDelete = false">Отмена</button>
        </div>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
      <p v-if="loading" class="empty-box">Загрузка…</p>

      <div v-else class="body">
        <div class="grid">
          <label>
            <span>Статус</span>
            <span class="split">
              <select class="field" :value="shown.apiStatus" @change="setStatus(inputValue($event))">
                <option v-for="id in statusOrder" :key="id" :value="id">{{ STATUS_LABELS[id] }}</option>
              </select>
              <button v-if="shown.apiStatus !== 'done'" type="button" class="btn-primary slim" @click="setStatus('done')">✓ Закрыть</button>
              <button v-else type="button" class="btn-ghost slim" @click="setStatus('todo')">↺ В работу</button>
            </span>
          </label>
          <label>
            <span>Приоритет</span>
            <select class="field" :value="shown.priority" @change="setPriority(inputValue($event))">
              <option v-for="id in priorityOrder" :key="id" :value="id">{{ PRIORITY_LABELS[id] }}</option>
            </select>
          </label>
          <label>
            <span>Исполнитель</span>
            <select v-if="!shown.liveId" class="field" :value="shown.assigneeId" @change="setAssignee(inputValue($event))">
              <option v-for="person in managers" :key="person.id" :value="person.id">{{ person.name }}</option>
            </select>
            <span v-else class="value">{{ shown.assigneeLabel }}</span>
          </label>
          <label>
            <span>Крайний срок</span>
            <input class="field" type="datetime-local" :value="shown.dueLocal" @change="setDue(inputValue($event))" />
          </label>
          <label class="wide">
            <span>Лид</span>
            <span class="split">
              <span class="value">{{ shown.company }}<template v-if="shown.leadId"> · {{ shown.leadId }}</template></span>
              <button v-if="linked" type="button" class="btn-ghost slim" @click="openLinked">Открыть лид</button>
            </span>
          </label>
        </div>

        <label class="block">
          <span>Описание</span>
          <textarea v-model="shown.description" class="field area" rows="4" placeholder="Что нужно сделать…" @change="saveDesc"></textarea>
        </label>

        <div class="time">
          <label>
            <span>Затрачено времени (ч)</span>
            <input v-model.number="shown.timeHours" class="field" type="number" min="0" step="0.5" />
          </label>
          <button type="button" class="btn-ghost" @click="saveTime">Записать</button>
          <span v-if="shown.estimatedMinutes" class="note">план: {{ Math.round(shown.estimatedMinutes / 60) }} ч</span>
        </div>

        <section>
          <div class="section-head">
            <h2>Участники</h2>
            <button v-if="!shown.liveId" type="button" class="btn-ghost slim" @click="showInvite = !showInvite">＋ Пригласить</button>
          </div>
          <div class="chips">
            <span v-if="shown.assigneeLabel" class="chip blue"><UserAvatar v-if="isManager(shown.assigneeId)" :id="asManager(shown.assigneeId)" :size="18" /> {{ shown.assigneeLabel }} · отв.</span>
            <span v-for="person in shown.people" :key="`${person.id}-${person.role}`" class="chip gray">
              {{ person.name }} · {{ ROLE_LABELS[person.role] }}
              <button type="button" aria-label="Убрать" @click="kick(person)">×</button>
            </span>
          </div>
          <div v-if="showInvite" class="invite">
            <select v-model="inviteRole" class="field">
              <option value="accomplice">Соисполнитель</option>
              <option value="watcher">Наблюдатель</option>
            </select>
            <button v-for="person in inviteCandidates" :key="person.id" type="button" class="hit" @click="invite(person.id, person.name)">{{ person.name }}</button>
            <p v-if="inviteCandidates.length === 0" class="note">Все уже в задаче</p>
          </div>
        </section>

        <section>
          <h2>Вложения ({{ shown.files.length }})</h2>
          <ul class="files">
            <li v-for="file in shown.files" :key="file.id">
              <b>{{ file.name }}</b>
              <span>{{ kb(file.sizeBytes) }}</span>
            </li>
          </ul>
          <label v-if="!shown.liveId" class="btn-ghost slim file">
            + Прикрепить файл
            <input type="file" aria-label="Файл" @change="onFile" />
          </label>
        </section>

        <section>
          <div class="section-head">
            <h2>Чек-листы <span v-if="progress" class="note">{{ progress.done }}/{{ progress.total }}</span></h2>
            <button type="button" class="btn-ghost slim" @click="addGroup">＋ Чек-лист</button>
          </div>
          <div v-if="progress" class="bar"><span :style="{ width: `${progress.pct}%` }"></span></div>
          <article v-for="group in shown.groups" :key="group.id" class="group">
            <header>
              <input
                v-if="renamingId === group.id"
                v-model="renamingTitle"
                class="field"
                @keydown.enter.prevent="saveGroupTitle(group)"
                @keydown.esc.prevent="renamingId = null"
                @blur="saveGroupTitle(group)"
              />
              <button v-else type="button" class="group-title" @click="renamingId = group.id; renamingTitle = group.title">{{ group.title }}</button>
              <span class="note">{{ group.items.filter((item) => item.isDone).length }}/{{ group.items.length }}</span>
              <button type="button" class="text" aria-label="Удалить чек-лист" @click="removeGroup(group)">Удалить</button>
            </header>
            <ul>
              <li v-for="item in group.items" :key="item.id">
                <input type="checkbox" :checked="item.isDone" @change="toggleItem(item)" />
                <input
                  v-if="editingId === item.id"
                  v-model="editingText"
                  class="field"
                  @keydown.enter.prevent="saveItem(item)"
                  @keydown.esc.prevent="editingId = null"
                  @blur="saveItem(item)"
                />
                <button v-else type="button" class="item" :class="{ done: item.isDone }" @click="startEdit(item)">{{ item.text }}</button>
                <button type="button" class="text" @click="startEdit(item)">Изменить</button>
                <button type="button" class="text" @click="removeItem(group, item.id)">Удалить</button>
              </li>
            </ul>
            <input
              class="field"
              :value="newItem[group.id] || ''"
              placeholder="Добавить пункт…"
              @input="newItem[group.id] = inputValue($event)"
              @keydown.enter.prevent="addItem(group)"
            />
          </article>
        </section>

        <section class="comments">
          <h2>Комментарии ({{ shown.comments.length }})</h2>
          <article v-for="note in shown.comments" :key="note.id" class="comment">
            <header>
              <b>{{ note.authorName }}</b>
              <span>{{ when(note.createdAt) }}</span>
            </header>
            <p>
              <template v-for="(part, index) in parts(note.content)" :key="index">
                <span v-if="part.kind === 'mention'" class="mention">{{ part.text }}</span>
                <span v-else-if="part.kind === 'tag'" class="hash">{{ part.text }}</span>
                <span v-else>{{ part.text }}</span>
              </template>
            </p>
          </article>
          <p v-if="shown.comments.length === 0" class="note">Пока тихо.</p>
          <div class="composer">
            <textarea
              ref="commentRef"
              v-model="newComment"
              class="field"
              rows="2"
              placeholder="Комментарий… @ — упомянуть, # — тег"
              @input="onCommentTyping"
              @keydown.enter.exact.prevent="sendComment"
            ></textarea>
            <div v-if="mentionQuery !== '' && mentionCandidates.length" class="mentions">
              <button v-for="person in mentionCandidates" :key="person.id" type="button" @mousedown.prevent="pickMention(person.name)">
                <b>{{ person.name }}</b>
                <span>@{{ person.full }}</span>
              </button>
            </div>
            <button type="button" class="btn-primary" @click="sendComment">Отправить</button>
          </div>
        </section>
      </div>
    </motion.section>
  </OverlayBackdrop>
</template>

<style scoped>
.sheet {
  position: relative;
  z-index: 1;
  width: min(760px, 100%);
  height: min(860px, calc(100vh - 40px));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 28px;
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  box-shadow: var(--shadow);
  backdrop-filter: none;
  will-change: transform;
}
.head, .section-head, .time, .split, .confirm-actions, .composer, .chips, .files li, .group header, .group li {
  display: flex;
  align-items: center;
  gap: 8px;
}
.head {
  padding: 14px 16px;
  border-bottom: 1px solid var(--lead-line);
  background: var(--lead-bg);
}
.titles { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.title {
  width: 100%;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.03em;
}
.meta, .note, .group .note, .comment header span { color: var(--muted); font-size: 12px; }
.meta { display: flex; flex-wrap: wrap; gap: 6px; }
.old, .overdue { color: #b3453e; font-weight: 650; }
.today { color: #c56a12; font-weight: 650; }
.head-actions { margin-left: auto; display: flex; gap: 8px; }
.icon-btn {
  width: 36px; height: 36px; border-radius: 50%;
  border: 1px solid var(--line); background: var(--field); display: grid; place-items: center;
}
.icon-btn :deep(svg) { width: 16px; height: 16px; }
.confirm {
  margin: 0 16px;
  padding: 18px 18px 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
}
.confirm-actions { flex-wrap: wrap; gap: 12px; }
.error { margin: 8px 16px 0; color: #b3453e; }
.body { flex: 1; overflow: auto; padding: 16px; display: flex; flex-direction: column; gap: 18px; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; }
label, .block { display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: var(--muted); }
.wide { grid-column: 1 / -1; }
.split { align-items: center; }
.split .field, .split .value { flex: 1; min-width: 0; }
.value { color: var(--ink); font-size: 14px; }
.slim { padding: 8px 12px; white-space: nowrap; }
.area { min-height: 96px; resize: vertical; }
.time { align-items: flex-end; }
.time label { flex: 1; }
.section-head { justify-content: space-between; }
h2 { font-size: 13px; font-weight: 700; color: var(--muted); }
.chips { flex-wrap: wrap; }
.chip button { border: 0; background: transparent; color: inherit; margin-left: 4px; }
.invite { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; }
.hit { text-align: left; border: 0; background: var(--field); border-radius: 10px; padding: 8px 10px; }
.files { list-style: none; margin: 0; padding: 0; }
.files li { justify-content: space-between; padding: 8px 0; border-top: 1px solid var(--hairline); }
.file { position: relative; width: fit-content; }
.file input { position: absolute; inset: 0; opacity: 0; }
.bar { height: 6px; border-radius: 99px; background: var(--field); overflow: hidden; }
.bar span { display: block; height: 100%; background: #13b8a0; }
.group { border: 1px solid var(--lead-line); border-radius: 16px; padding: 8px 10px; display: flex; flex-direction: column; gap: 8px; }
.group header { justify-content: space-between; }
.group-title, .item, .text { border: 0; background: transparent; color: inherit; text-align: left; padding: 0; }
.group-title { font-weight: 700; flex: 1; }
.group ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.group li { align-items: center; }
.item { flex: 1; }
.item.done { text-decoration: line-through; color: var(--muted); }
.text { color: var(--muted); font-size: 12px; }
.comment { background: var(--field); border-radius: 14px; padding: 10px 12px; }
.comment header { display: flex; gap: 8px; align-items: baseline; }
.comment p { margin: 4px 0 0; white-space: pre-wrap; }
.mention, .hash { font-weight: 700; border-radius: 4px; padding: 0 3px; }
.mention { color: #1a4e86; background: #d9e7f8; }
.hash { color: #6d28a8; background: #efe4fb; }
.composer { align-items: flex-end; position: relative; }
.composer .field { flex: 1; resize: none; }
.mentions {
  position: absolute;
  left: 0; right: 92px; bottom: calc(100% + 6px);
  background: var(--lead-bg);
  border: 1px solid var(--lead-line);
  border-radius: 12px;
  box-shadow: var(--shadow);
  overflow: auto;
  max-height: 180px;
}
.mentions button { display: flex; width: 100%; gap: 8px; border: 0; background: transparent; text-align: left; padding: 8px 10px; }
@media (max-width: 860px) {
  .sheet { width: 100%; height: calc(100dvh - 16px); border-radius: 16px; }
  .grid { grid-template-columns: 1fr; }
  .head { align-items: flex-start; }
  .composer { flex-wrap: wrap; }
}
</style>
