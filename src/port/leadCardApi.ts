import { api } from './client'

/** Адреса и тела взяты из leads.py продовое карточки. Ошибка сети или 401 не бросается наружу. */

async function quiet<T>(run: () => Promise<T>): Promise<T | null> {
  try {
    return await run()
  } catch {
    return null
  }
}

export interface ProdContact {
  id: number
  name: string
  position: string
  phone: string
}

interface LeadCall {
  id: number
  lead_id: number | null
  direction: string
  user_name?: string
  created_at?: string
  call_date?: string
  status?: string
  analysis?: { summary?: string; next_step?: string } | null
  notes?: string
  transcript?: string
}

export interface ProdComment {
  id: number
  content: string
  created_at?: string
  author_name?: string
}

export interface ProdAttachment {
  file_id: number
  original_name: string
  mime_type?: string | null
  size_bytes?: number | null
  is_image?: boolean | null
  url: string
}

export interface ProdShipment {
  id: number
  amount?: number | null
  qty?: number | null
  comment?: string
  shipped_at?: string | null
  supplier_name?: string
  supplier_deadline?: string
}

export const leadCardApi = {
  calls: (id: number) =>
    quiet(() => api.get<LeadCall[]>(`/api/leads/${id}/calls`).then((r) => r.data)),
  patch: (id: number, body: Record<string, unknown>) =>
    quiet(() => api.patch(`/api/leads/${id}`, body).then((r) => r.data)),
  status: (id: number, status: string) =>
    quiet(() => api.put(`/api/leads/${id}/status`, { status }).then((r) => r.data)),
  assign: (id: number, userId: number) =>
    quiet(() => api.put(`/api/leads/${id}/assign`, { user_id: userId }).then((r) => r.data)),
  returnToNew: (id: number) =>
    quiet(() => api.post(`/api/leads/${id}/return-to-new`).then((r) => r.data)),
  contacts: (id: number) =>
    quiet(() => api.get<ProdContact[]>(`/api/leads/${id}/contacts`).then((r) => r.data)),
  addContact: (id: number, body: { name: string; position: string; phone: string }) =>
    quiet(() => api.post<ProdContact>(`/api/leads/${id}/contacts`, body).then((r) => r.data)),
  patchContact: (id: number, contactId: number, body: { name?: string; position?: string; phone?: string }) =>
    quiet(() => api.patch<ProdContact>(`/api/leads/${id}/contacts/${contactId}`, body).then((r) => r.data)),
  deleteContact: (id: number, contactId: number) =>
    quiet(() => api.delete(`/api/leads/${id}/contacts/${contactId}`).then((r) => r.data)),
  comments: (id: number) =>
    quiet(() => api.get<ProdComment[]>(`/api/leads/${id}/comments`).then((r) => r.data)),
  addComment: (id: number, content: string) =>
    quiet(() => api.post<ProdComment>(`/api/leads/${id}/comments`, { content }).then((r) => r.data)),
  deleteComment: (id: number, commentId: number) =>
    quiet(() => api.delete(`/api/leads/${id}/comments/${commentId}`).then((r) => r.data)),
  shipments: (id: number) =>
    quiet(() => api.get<ProdShipment[]>(`/api/leads/${id}/shipments`).then((r) => r.data)),
  addShipmentLog: (id: number, body: { amount?: number; qty?: number; comment?: string; shipped_at?: string; supplier_name?: string; supplier_deadline?: string }) =>
    quiet(() => api.post(`/api/leads/${id}/shipments`, body).then((r) => r.data)),
  deleteShipment: (id: number, shipmentId: number) =>
    quiet(() => api.delete(`/api/leads/${id}/shipments/${shipmentId}`).then((r) => r.data)),
  markShipment: (id: number) =>
    quiet(() => api.post(`/api/leads/${id}/shipment`).then((r) => r.data)),
  contractTask: (id: number) =>
    quiet(() => api.post(`/api/leads/${id}/contract-task`).then((r) => r.data)),
  uploadFile: (file: File) =>
    quiet(() => {
      const body = new FormData()
      body.append('file', file)
      return api.post<{ id?: number; file_id?: number }>('/api/files', body).then((r) => r.data)
    }),
  attachments: (id: number) =>
    quiet(() => api.get<ProdAttachment[]>(`/api/leads/${id}/attachments`).then((r) => r.data)),
  attach: (id: number, fileId: number) =>
    quiet(() => api.post(`/api/leads/${id}/attachments`, { file_id: fileId }).then((r) => r.data)),
  detach: (id: number, fileId: number) =>
    quiet(() => api.delete(`/api/leads/${id}/attachments/${fileId}`).then((r) => r.data)),
  forwardFile: (id: number, fileId: number, channelId: number, comment = '') =>
    quiet(() => api.post(`/api/leads/${id}/attachments/${fileId}/forward`, { channel_id: channelId, comment }).then((r) => r.data)),
  participants: (id: number) =>
    quiet(() => api.get(`/api/leads/${id}/participants`).then((r) => r.data)),
  invite: (id: number, userId: number, role: string) =>
    quiet(() => api.post(`/api/leads/${id}/participants`, { user_id: userId, role }).then((r) => r.data)),
  uninvite: (id: number, userId: number, role: string) =>
    quiet(() => api.delete(`/api/leads/${id}/participants/${userId}/${role}`).then((r) => r.data)),
}
