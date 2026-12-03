/** Контракты, снятые с src/types боевого репозитория. Не выдуманы. */

export type Role = 'admin' | 'manager' | 'sales_head' | 'client' | 'employee' | 'warehouse'

export interface User {
  id: number
  username: string
  name: string
  role: Role
  client_id?: number | null
  avatar_file_id?: number | null
  avatar_url?: string | null
}

/** Воронка новых лидов из backend/services/lead_funnel.py, не из памяти. */
export const NEW_FUNNEL = ['новый', 'целевой', 'встреча', 'договор', 'отгружен'] as const
export const PARKED_STATUSES = ['отказ', 'тендер', 'долгий ящик'] as const

export interface Lead {
  id: number
  name: string
  category?: string
  city?: string
  contacts?: string
  need_description?: string
  query?: string
  region?: string
  status: string
  assigned_to?: number | null
  assigned_name?: string
  call_count: number
  created_at?: string
  is_contract?: boolean
  contract_signed?: boolean
  contract_requisites?: string
  holding?: string
  reject_reason?: string
  shipments?: number
  next_communication_at?: string | null
  next_communication_kind?: 'meeting' | 'call' | null
  active_stage?: string | null
  inn?: string
  legal_name?: string
  kpp?: string
}

export interface LeadComment {
  id: number
  content: string
  created_at: string | null
  author_id: number | null
  author_name: string | null
}

export interface LeadContact {
  id: number
  name: string
  position: string
  phone: string
}

export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'blocked'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'

export interface UserTask {
  id: number
  title: string
  description?: string
  status: TaskStatus
  priority: TaskPriority
  due_date?: string
  estimated_minutes?: number
  time_spent_minutes?: number
  assignee_id?: number | null
  assignee_name?: string
  is_contract?: boolean
  client_id?: number
  tags: string[]
  created_at: string
  updated_at: string
  checklist_total?: number
  checklist_done?: number
  creator_name?: string | null
}

export interface TaskChecklistItem {
  id: number
  text: string
  is_done: boolean
  position: number
}

export interface TaskChecklistGroup {
  id: number
  title: string
  items: TaskChecklistItem[]
}

export interface TaskComment {
  id: number
  content: string
  created_at: string | null
  author_id: number | null
  author_name: string | null
}

export interface TaskParticipant {
  user_id: number
  role: 'accomplice' | 'watcher'
  name: string
}

export interface TaskAttachment {
  file_id: number
  original_name: string
  mime_type: string
  size_bytes: number
  url: string
}

export interface TaskDetail extends UserTask {
  checklist: TaskChecklistItem[]
  checklists?: TaskChecklistGroup[]
  comments: TaskComment[]
  participants: TaskParticipant[]
  attachments?: TaskAttachment[]
}

export interface AppNotification {
  id: number
  kind: string
  title: string
  body: string
  link_id: number | null
  is_read: boolean
  created_at: string | null
}

export interface EmployeePlan {
  id: number
  user_id: number
  user_name: string
  month: number
  year: number
  calls_target: number
  registrations_target: number
}
