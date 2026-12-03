import { api } from './client'

export type DocType = 'kp' | 'invoice' | 'both'
export type ProposalStatus = 'draft' | 'sent' | 'shipped' | 'accepted' | string

export interface ProposalItem {
  id: number
  sku_id: number | null
  sku: string
  type: string
  brand: string
  qty: number
  price_base: number
  discount_item: number
  price_final: number
  nomen_guid?: string
  article?: string
  purchase_price?: number | null
  manual_name?: string
}

export interface ProposalDeliveryDetails {
  delivery_address?: string
  warranty_term?: string
  delivery_notes?: string
}

export interface Proposal extends ProposalDeliveryDetails {
  id: number
  client_id: number | null
  client_name?: string
  legal_name?: string
  lead_id?: number | string | null
  lead_name?: string
  manual_client_name?: string
  manual_client_email?: string
  manual_client_requisites?: string
  anonymous?: boolean
  public_token?: string
  title: string
  total_amount: number
  discount_global: number
  status: ProposalStatus
  email_sent: boolean
  created_at: string
  seq_num: number
  items?: ProposalItem[]
  doc_type?: DocType | string
  posted?: boolean
  delivery_sum?: number
  seller_kind?: string
  delivery_method?: string
  delivery_term?: string
  payment_terms?: '' | 'prepay' | 'postpay' | string
  transport_company?: string
  accepted?: boolean
}

export interface ProposalInput {
  client_id?: number | null
  lead_id?: number | null
  title?: string
  discount_global?: number
  manual_client_name?: string
  manual_client_email?: string
  manual_client_requisites?: string
  anonymous?: boolean
  doc_type?: DocType
}

export interface ProposalItemInput {
  sku_id?: number | null
  qty?: number
  discount_item?: number
  nomen_guid?: string
  manual_name?: string
  manual_price?: number
}

export interface LeadProposalRow {
  id: number
  seq_num: number
  status: string
  email_sent: boolean
  total_amount: number
  created_at: string | null
  accepted: boolean
  doc_type: string
  posted: boolean
}

export interface NomenclatureItem {
  guid: string
  name: string
  article?: string
  price: number | null
}

export const proposalsApi = {
  searchNomenclature: (search: string) =>
    api.get<NomenclatureItem[]>('/api/integrations/1c/nomen', { params: { search, limit: 12 } }),
  list: () => api.get<Proposal[]>('/api/proposals'),
  create: (data: ProposalInput) =>
    api.post<{ status: string; proposal_id: number; seq_num: number }>('/api/proposals', data),
  get: (id: number) => api.get<Proposal>(`/api/proposals/${id}`),
  delete: (id: number) => api.delete(`/api/proposals/${id}`),
  setDiscount: (id: number, discount_global: number) =>
    api.post(`/api/proposals/${id}/discount`, { discount_global }),
  setDelivery: (id: number, deliverySum: number) =>
    api.post(`/api/proposals/${id}/delivery`, { delivery_sum: deliverySum }),
  setShipmentChoice: (id: number, data: { seller_kind: string; delivery_method: string; transport_company: string; delivery_term: string; payment_terms: string }) =>
    api.post(`/api/proposals/${id}/shipment-choice`, data),
  setClient: (id: number, data: { lead_id: number | null; manual_client_name: string; manual_client_email: string; manual_client_requisites: string; anonymous: boolean }) =>
    api.put(`/api/proposals/${id}/client`, data),
  setPurchase: (proposalId: number, itemId: number, purchasePrice: number | null) =>
    api.put(`/api/proposals/${proposalId}/items/${itemId}/purchase`, { purchase_price: purchasePrice }),
  send: (id: number, data?: { recipient_email?: string; subject?: string }) =>
    api.post(`/api/proposals/${id}/send`, data || {}),
  addItem: (proposalId: number, data: ProposalItemInput) => api.post<{ item_id: number }>(`/api/proposals/${proposalId}/items`, data),
  updateItem: (proposalId: number, itemId: number, data: ProposalItemInput) =>
    api.put(`/api/proposals/${proposalId}/items/${itemId}`, data),
  removeItem: (proposalId: number, itemId: number) => api.delete(`/api/proposals/${proposalId}/items/${itemId}`),
  generatePdf: (proposalId: number, doc?: string) =>
    api.post<{ job_id: number; status: string }>(`/api/proposals/${proposalId}/pdf/generate`, null, { params: { doc } }),
  setDocType: (proposalId: number, doc: string) =>
    api.put(`/api/proposals/${proposalId}/doc-type`, null, { params: { doc } }),
  getPdfStatus: (proposalId: number) =>
    api.get<{ status: string; download_url?: string; error?: string }>(`/api/proposals/${proposalId}/pdf/status`),
  shipProposal: (id: number) =>
    api.post<{ status: string; items_shipped: number; lead_id: number }>(`/api/proposals/${id}/ship`),
  byLead: (leadId: number) => api.get<LeadProposalRow[]>(`/api/proposals/lead/${leadId}`),
  accept: (id: number, accepted: boolean) => api.post(`/api/proposals/${id}/accept`, { accepted }),
  post: (id: number) =>
    api.post<{ posted: boolean; already: boolean; shipment_id: number; number: string; order_number?: string; shipment_number?: string }>(`/api/proposals/${id}/post`),
}
