import { reactive } from 'vue'
import type { DocType, Proposal, ProposalDeliveryDetails, ProposalInput, ProposalItem, ProposalItemInput } from '../port/proposals'
import { priceQuote } from '../utils/kpPricing'

export interface CatalogSku {
  id: number
  sku: string
  type: string
  brand: string
  d: number
  D: number
  B: number
  price: number
  purchase: number
}

export const catalog: CatalogSku[] = [
  { id: 1, sku: 'DEMO-6204', type: 'подшипник', brand: 'HHB', d: 20, D: 47, B: 14, price: 420, purchase: 260 },
  { id: 2, sku: 'DEMO-6305', type: 'подшипник', brand: 'HHB', d: 25, D: 62, B: 17, price: 680, purchase: 410 },
  { id: 3, sku: 'НУ-209', type: 'ролик', brand: 'FKD', d: 45, D: 85, B: 19, price: 1540, purchase: 980 },
  { id: 4, sku: 'САЛ-45', type: 'сальник', brand: 'Учебный', d: 45, D: 62, B: 8, price: 90, purchase: 40 },
]

function line(partial: Omit<ProposalItem, 'id'> & { id: number }): ProposalItem {
  return partial
}

const seed: Proposal[] = [
  {
    id: 1,
    seq_num: 1042,
    client_id: null,
    lead_id: 'L-2401',
    lead_name: 'ООО «Мок-Подшипник Север»',
    client_name: 'ООО «Мок-Подшипник Север»',
    title: 'КП от 2026-11-20',
    status: 'sent',
    email_sent: true,
    doc_type: 'kp',
    discount_global: 5,
    delivery_sum: 1200,
    seller_kind: 'ooo',
    delivery_method: 'самовывоз',
    delivery_term: '3–5 рабочих дней',
    payment_terms: 'prepay',
    transport_company: '',
    anonymous: false,
    public_token: 'demo-kp-1042',
    posted: false,
    created_at: '2026-11-20T10:00:00',
    total_amount: 0,
    items: [
      line({ id: 11, sku_id: 1, sku: 'DEMO-6204', type: 'подшипник', brand: 'HHB', qty: 40, price_base: 420, discount_item: 0, price_final: 420, purchase_price: 260 }),
      line({ id: 12, sku_id: 4, sku: 'САЛ-45', type: 'сальник', brand: 'Учебный', qty: 20, price_base: 90, discount_item: 0, price_final: 90, purchase_price: 40 }),
    ],
  },
  {
    id: 2,
    seq_num: 1043,
    client_id: null,
    lead_id: 'L-2401',
    lead_name: 'ООО «Мок-Подшипник Север»',
    client_name: 'ООО «Мок-Подшипник Север»',
    title: 'Счёт от 2026-11-26',
    status: 'draft',
    email_sent: false,
    doc_type: 'invoice',
    discount_global: 0,
    delivery_sum: 0,
    seller_kind: 'ooo',
    delivery_method: 'служба доставки',
    delivery_term: '5 рабочих дней',
    payment_terms: 'postpay',
    transport_company: '',
    anonymous: false,
    public_token: 'demo-inv-1043',
    posted: false,
    created_at: '2026-11-26T15:10:00',
    total_amount: 0,
    items: [
      line({ id: 21, sku_id: 2, sku: 'DEMO-6305', type: 'подшипник', brand: 'HHB', qty: 12, price_base: 680, discount_item: 0, price_final: 680, purchase_price: 410 }),
    ],
  },
]

function recompute(proposal: Proposal) {
  const quote = priceQuote(
    (proposal.items ?? []).map((item) => ({ qty: item.qty, priceFinal: item.price_final, purchase: item.purchase_price })),
    proposal.delivery_sum || 0,
    proposal.discount_global || 0,
  )
  proposal.total_amount = quote.clientTotal
}

for (const proposal of seed) recompute(proposal)

export const proposalBook = reactive({
  list: seed as Proposal[],
  nextId: 3,
  nextItem: 30,
  nextSeq: 1044,
})

export function proposalsForLead(leadId: string): Proposal[] {
  return proposalBook.list.filter((item) => String(item.lead_id ?? '') === leadId)
}

export function mockGet(id: number): Proposal | null {
  return proposalBook.list.find((item) => item.id === id) ?? null
}

export function mockCreate(data: ProposalInput & { lead_name?: string }): { proposal_id: number; seq_num: number } {
  const id = proposalBook.nextId++
  const seq = proposalBook.nextSeq++
  const proposal: Proposal = {
    id,
    seq_num: seq,
    client_id: data.client_id ?? null,
    lead_id: data.lead_id ?? null,
    lead_name: data.lead_name || '',
    client_name: data.manual_client_name || data.lead_name || '',
    manual_client_name: data.manual_client_name || '',
    manual_client_email: data.manual_client_email || '',
    manual_client_requisites: data.manual_client_requisites || '',
    anonymous: !!data.anonymous,
    title: data.title || `КП от ${new Date().toISOString().slice(0, 10)}`,
    status: 'draft',
    email_sent: false,
    doc_type: data.doc_type || 'invoice',
    discount_global: data.discount_global || 0,
    delivery_sum: 0,
    seller_kind: '',
    delivery_method: '',
    delivery_term: '3–5 рабочих дней',
    payment_terms: '',
    public_token: `demo-${id}`,
    posted: false,
    created_at: '2026-11-28T12:00:00',
    total_amount: 0,
    items: [],
  }
  proposalBook.list.unshift(proposal)
  return { proposal_id: id, seq_num: seq }
}

export function mockAddItem(proposalId: number, data: ProposalItemInput) {
  const proposal = mockGet(proposalId)
  if (!proposal) return
  const sku = catalog.find((item) => item.id === data.sku_id)
  const price = data.manual_price ?? sku?.price ?? 0
  const discount = data.discount_item || 0
  const item: ProposalItem = {
    id: proposalBook.nextItem++,
    sku_id: data.sku_id ?? null,
    sku: sku?.sku || '',
    type: sku?.type || '',
    brand: sku?.brand || '',
    qty: Math.max(1, data.qty || 1),
    price_base: price,
    discount_item: discount,
    price_final: price * (1 - discount / 100),
    purchase_price: sku?.purchase ?? null,
    manual_name: data.manual_name || '',
    nomen_guid: data.nomen_guid,
    article: sku?.sku,
  }
  proposal.items = [...(proposal.items ?? []), item]
  recompute(proposal)
}

export function mockUpdateItem(proposalId: number, itemId: number, data: ProposalItemInput) {
  const proposal = mockGet(proposalId)
  const item = proposal?.items?.find((row) => row.id === itemId)
  if (!proposal || !item) return
  item.qty = Math.max(1, data.qty || item.qty)
  if (data.manual_name?.trim()) item.manual_name = data.manual_name.trim().slice(0, 300)
  if (typeof data.discount_item === 'number') item.discount_item = data.discount_item
  if (typeof data.manual_price === 'number' && data.manual_price > 0) item.price_base = data.manual_price
  item.price_final = item.price_base * (1 - (item.discount_item || 0) / 100)
  recompute(proposal)
}

export function mockReorderItems(proposalId: number, items: ProposalItem[]) {
  const proposal = mockGet(proposalId)
  if (proposal) proposal.items = items
}

export function mockRemoveItem(proposalId: number, itemId: number) {
  const proposal = mockGet(proposalId)
  if (!proposal) return
  proposal.items = (proposal.items ?? []).filter((item) => item.id !== itemId)
  recompute(proposal)
}

export function mockSetDiscount(id: number, discount: number) {
  const proposal = mockGet(id)
  if (!proposal) return
  proposal.discount_global = Math.max(0, Math.min(100, discount))
  recompute(proposal)
}

export function mockSetDelivery(id: number, amount: number) {
  const proposal = mockGet(id)
  if (!proposal) return
  proposal.delivery_sum = Math.max(0, amount)
  recompute(proposal)
}

export function mockSetShip(id: number, data: ProposalDeliveryDetails & { seller_kind: string; delivery_method: string; delivery_term: string; payment_terms: string; transport_company: string }) {
  const proposal = mockGet(id)
  if (!proposal) return
  Object.assign(proposal, data)
}

export function mockSetClient(id: number, data: { lead_id: number | string | null; lead_name?: string; manual_client_name: string; manual_client_email: string; manual_client_requisites: string; anonymous: boolean }) {
  const proposal = mockGet(id)
  if (!proposal) return
  proposal.lead_id = data.lead_id
  proposal.lead_name = data.lead_name || proposal.lead_name
  proposal.manual_client_name = data.manual_client_name
  proposal.manual_client_email = data.manual_client_email
  proposal.manual_client_requisites = data.manual_client_requisites
  proposal.anonymous = data.anonymous
  proposal.client_name = data.anonymous ? 'Клиент' : (data.manual_client_name || data.lead_name || proposal.client_name)
}

export function mockSetPurchase(proposalId: number, itemId: number, purchase: number | null) {
  const item = mockGet(proposalId)?.items?.find((row) => row.id === itemId)
  if (item) item.purchase_price = purchase
}

export function mockSend(id: number) {
  const proposal = mockGet(id)
  if (!proposal) return
  proposal.status = 'sent'
  proposal.email_sent = true
}

export function mockPost(id: number): { number: string; already: boolean } {
  const proposal = mockGet(id)
  if (!proposal) return { number: '', already: false }
  const already = !!proposal.posted
  proposal.posted = true
  proposal.doc_type = proposal.doc_type === 'kp' ? 'both' : (proposal.doc_type || 'invoice')
  return { number: `СЧ-2026/${proposal.id}`, already }
}

export function mockShip(id: number): number {
  const proposal = mockGet(id)
  if (!proposal) return 0
  proposal.status = 'shipped'
  return proposal.items?.length ?? 0
}

export function mockSetDoc(id: number, doc: DocType) {
  const proposal = mockGet(id)
  if (proposal) proposal.doc_type = doc
}

export function mockRemove(id: number) {
  const index = proposalBook.list.findIndex((item) => item.id === id)
  if (index >= 0) proposalBook.list.splice(index, 1)
}
