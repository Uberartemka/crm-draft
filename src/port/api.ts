import { api } from './client'
import type { AppNotification, EmployeePlan, Lead, LeadComment, LeadContact, TaskDetail, User, UserTask } from './types'

/** Повторяет src/api/auth.ts боевого фронта. */
export const authApi = {
  login: (username: string, password: string) =>
    api.post<{ token: string; user: User }>('/api/auth/login', { username, password }),
  me: () => api.get<User>('/api/auth/me'),
  logout: () => api.post('/api/auth/logout'),
}

/** Повторяет методы src/api/leads.ts, которыми пользуются экраны черновика. */
export const leadsApi = {
  list: (params?: { query?: string; region?: string; status?: string; assigned_to?: number }) =>
    api.get<Lead[]>('/api/leads', { params }),
  get: (id: number) => api.get<Lead>(`/api/leads/${id}`),
  updateStatus: (id: number, status: string) => api.put(`/api/leads/${id}/status`, { status }),
  assign: (id: number, userId: number) => api.put(`/api/leads/${id}/assign`, { user_id: userId }),
  listComments: (id: number) => api.get<LeadComment[]>(`/api/leads/${id}/comments`),
  addComment: (id: number, content: string) => api.post<LeadComment>(`/api/leads/${id}/comments`, { content }),
  listContacts: (id: number) => api.get<LeadContact[]>(`/api/leads/${id}/contacts`),
  listAttachments: (id: number) =>
    api.get<Array<{ file_id: number; original_name: string }>>(`/api/leads/${id}/attachments`),
}

export const usersApi = {
  list: () => api.get<User[]>('/api/users'),
}

export const tasksApi = {
  list: (params?: { status?: string; client_id?: number }) => api.get<UserTask[]>('/api/tasks', { params }),
  create: (data: Partial<UserTask>) => api.post<UserTask>('/api/tasks', data),
  update: (id: number, data: Partial<UserTask>) => api.patch<UserTask>(`/api/tasks/${id}`, data),
  remove: (id: number) => api.delete(`/api/tasks/${id}`),
  detail: (id: number) => api.get<TaskDetail>(`/api/tasks/${id}/detail`),
  addChecklist: (id: number, text: string, checklistId?: number) =>
    api.post<{ id: number }>(`/api/tasks/${id}/checklist`, { text, checklist_id: checklistId ?? null }),
  updateChecklist: (id: number, itemId: number, data: { is_done?: boolean; text?: string; checklist_id?: number; position?: number }) =>
    api.patch(`/api/tasks/${id}/checklist/${itemId}`, data),
  createChecklistGroup: (id: number, title: string) =>
    api.post<{ id: number; title: string; items: [] }>(`/api/tasks/${id}/checklists`, { title }),
  renameChecklistGroup: (id: number, checklistId: number, title: string) =>
    api.patch(`/api/tasks/${id}/checklists/${checklistId}`, { title }),
  deleteChecklistGroup: (id: number, checklistId: number) =>
    api.delete(`/api/tasks/${id}/checklists/${checklistId}`),
  deleteChecklist: (id: number, itemId: number) => api.delete(`/api/tasks/${id}/checklist/${itemId}`),
  addComment: (id: number, content: string) => api.post(`/api/tasks/${id}/comments`, { content, file_id: null }),
  addParticipant: (id: number, userId: number, role: 'accomplice' | 'watcher') =>
    api.post(`/api/tasks/${id}/participants`, { user_id: userId, role }),
  removeParticipant: (id: number, userId: number, role: 'accomplice' | 'watcher') =>
    api.delete(`/api/tasks/${id}/participants/${userId}/${role}`),
  setTime: (id: number, minutes: number) => api.put(`/api/tasks/${id}/time`, { minutes }),
}

export const notificationsApi = {
  list: (unreadOnly = false) =>
    api.get<AppNotification[]>('/api/notifications', { params: { unread_only: unreadOnly } }),
  markRead: (id: number) => api.post(`/api/notifications/${id}/read`),
  markAllRead: () => api.post('/api/notifications/read-all'),
}

/** Боевые планы — цели по звонкам и регистрациям, не рублёвая «выручка». */
export const plansApi = {
  list: () => api.get<EmployeePlan[]>('/api/plans'),
}

export const kpiPlansApi = {
  get: (params: { month: number; year: number }) => api.get('/api/kpi-plans', { params }),
}

export const todayApi = {
  plan: () => api.get('/api/today/plan'),
  activity: () => api.get('/api/today/activity'),
}

export interface ApiCalendarEvent {
  id: number
  title: string
  description?: string | null
  kind: string
  start: string
  end?: string | null
  all_day?: boolean
  location?: string | null
  color?: string | null
  lead_id?: number | null
  assigned_name?: string | null
}

export interface ApiCalendarInput {
  title: string
  description?: string
  kind: string
  start: string
  end?: string | null
  all_day?: boolean
  color?: string
  lead_id?: number | null
  client_id?: number | null
  location?: string
  done?: boolean
  assigned_to?: number | null
  cancelled?: boolean
}

export const calendarApi = {
  list: () => api.get<ApiCalendarEvent[]>('/api/events'),
  create: (data: ApiCalendarInput) => api.post<ApiCalendarEvent>('/api/events', data),
  update: (id: number, data: ApiCalendarInput) => api.patch<ApiCalendarEvent>(`/api/events/${id}`, data),
  remove: (id: number) => api.delete(`/api/events/${id}`),
}
