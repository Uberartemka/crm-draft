import { api } from './client'
import type { AppNotification, EmployeePlan, Lead, LeadComment, LeadContact, User, UserTask } from './types'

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

export const tasksApi = {
  list: (params?: { status?: string }) => api.get<UserTask[]>('/api/tasks', { params }),
  update: (id: number, data: Partial<UserTask>) => api.patch<UserTask>(`/api/tasks/${id}`, data),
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

export const calendarApi = {
  list: () => api.get('/api/events'),
}
