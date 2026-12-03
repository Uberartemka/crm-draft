import { readDemoLeadEdits } from './demoLeadEdits'
import { reactive } from 'vue'
import { boardTasks, deals, notices, type BoardTask, type Notice, type NoticeKind, type StageId, type TaskStatus } from './mock'
import type { SalesPeriod } from './sales'

export interface Settings {
  lead: boolean
  missed: boolean
  task: boolean
  analysis: boolean
}

const SETTINGS_KEY = 'ks-settings'
const NOTICES_KEY = 'ks-notices-v1'

const defaultSettings: Settings = {
  lead: true,
  missed: true,
  task: true,
  analysis: true,
}

function loadNotices(): Notice[] {
  try {
    const raw = localStorage.getItem(NOTICES_KEY)
    if (raw) return JSON.parse(raw) as Notice[]
  } catch {
    /* seed below */
  }
  return structuredClone(notices)
}

function persistNotices(): void {
  localStorage.setItem(NOTICES_KEY, JSON.stringify(crm.notices))
}

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { ...defaultSettings }
    return { ...defaultSettings, ...(JSON.parse(raw) as Partial<Settings>) }
  } catch {
    return { ...defaultSettings }
  }
}

export const crm = reactive({
  deals: structuredClone(deals).map((deal) => {
    const name = readDemoLeadEdits(deal.id).name
    return typeof name === 'string' ? { ...deal, company: name } : deal
  }),
  notices: loadNotices(),
  tasks: structuredClone(boardTasks) as BoardTask[],
  settings: loadSettings(),
  trackerRunning: false,
  trackerSeconds: 1 * 3600 + 24 * 60 + 8,
  openLeadId: null as string | null,
  openTaskId: null as string | null,
  salesOpen: false,
  salesPeriod: 'month' as SalesPeriod,
})

export function openLead(id: string): void {
  crm.openLeadId = id
}

export function closeLead(): void {
  crm.openLeadId = null
}

export function openTask(id: string): void {
  crm.openTaskId = id
}

export function closeTask(): void {
  crm.openTaskId = null
}

export function openSales(): void {
  crm.salesOpen = true
}

export function closeSales(): void {
  crm.salesOpen = false
}

export function setSalesPeriod(period: SalesPeriod): void {
  crm.salesPeriod = period
}

export function toggleTaskUrgent(id: string): void {
  const task = crm.tasks.find((item) => item.id === id)
  if (!task) return
  const next = task.urgent ? 'medium' : 'urgent'
  task.urgent = next === 'urgent'
  task.priority = next
}

export function removeDeal(id: string): void {
  const index = crm.deals.findIndex((deal) => deal.id === id)
  if (index >= 0) crm.deals.splice(index, 1)
  if (crm.openLeadId === id) crm.openLeadId = null
}

const settingKey: Record<NoticeKind, keyof Settings> = {
  lead: 'lead',
  missed: 'missed',
  task: 'task',
  analysis: 'analysis',
}

export function noticeVisible(notice: Notice): boolean {
  return crm.settings[settingKey[notice.kind]]
}

export function setSetting(key: keyof Settings, value: boolean): void {
  crm.settings[key] = value
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(crm.settings))
}

export function pushNotice(notice: Pick<Notice, 'kind' | 'title' | 'text' | 'to'>): void {
  crm.notices.unshift({
    id: `n-${Date.now()}`,
    time: 'только что',
    group: 'today',
    read: false,
    ...notice,
  })
  persistNotices()
}

export function markRead(id: string): void {
  const notice = crm.notices.find((item) => item.id === id)
  if (notice) notice.read = true
  persistNotices()
}

export function markAllRead(): void {
  for (const notice of crm.notices) {
    if (noticeVisible(notice)) notice.read = true
  }
  persistNotices()
}

export function clearNotices(): void {
  crm.notices.splice(0, crm.notices.length)
  persistNotices()
}

export function moveDeal(id: string, stage: StageId, beforeId: string | null): void {
  const from = crm.deals.findIndex((deal) => deal.id === id)
  if (from < 0) return
  const [item] = crm.deals.splice(from, 1)
  if (!item) return
  item.stage = stage
  if (beforeId) {
    const index = crm.deals.findIndex((deal) => deal.id === beforeId)
    crm.deals.splice(index < 0 ? crm.deals.length : index, 0, item)
    return
  }
  const last = crm.deals.reduce((acc, deal, index) => (deal.stage === stage ? index : acc), -1)
  crm.deals.splice(last + 1, 0, item)
}

export function moveTask(id: string, status: TaskStatus, beforeId: string | null): void {
  const from = crm.tasks.findIndex((task) => task.id === id)
  if (from < 0) return
  const [item] = crm.tasks.splice(from, 1)
  if (!item) return
  item.status = status
  if (beforeId) {
    const index = crm.tasks.findIndex((task) => task.id === beforeId)
    crm.tasks.splice(index < 0 ? crm.tasks.length : index, 0, item)
    return
  }
  const last = crm.tasks.reduce((acc, task, index) => (task.status === status ? index : acc), -1)
  crm.tasks.splice(last + 1, 0, item)
}

let timer = 0

export function toggleTracker(): void {
  crm.trackerRunning = !crm.trackerRunning
  window.clearInterval(timer)
  if (crm.trackerRunning) {
    timer = window.setInterval(() => {
      crm.trackerSeconds += 1
    }, 1000)
  }
}
