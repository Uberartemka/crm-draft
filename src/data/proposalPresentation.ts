import { session } from '../port/session'
import type { Proposal, ProposalDeliveryDetails, ProposalItem } from '../port/proposals'

interface Presentation {
  order?: number[]
  articles?: Record<string, string>
  delivery?: ProposalDeliveryDetails
}

function storageKey(id: number): string | null {
  const userId = session.user?.id
  return userId && session.token ? `crm-proposal-layout:${userId}:${id}` : null
}

function read(key: string): Presentation {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}') as Presentation | null
    return {
      order: Array.isArray(value?.order) ? value.order : undefined,
      articles: value?.articles && typeof value.articles === 'object' ? value.articles : undefined,
      delivery: value?.delivery && typeof value.delivery === 'object' ? value.delivery : undefined,
    }
  } catch {
    return {}
  }
}

function update(id: number, change: (previous: Presentation) => Presentation): boolean {
  const key = storageKey(id)
  if (!key) return false
  try {
    localStorage.setItem(key, JSON.stringify(change(read(key))))
    return true
  } catch {
    return false
  }
}

export function rememberProposalArticle(id: number, itemId: number, article: string): boolean {
  return update(id, (previous) => ({ ...previous, articles: { ...previous.articles, [itemId]: article } }))
}

export function rememberProposalOrder(id: number, order: number[]): boolean {
  return update(id, (previous) => ({ ...previous, order }))
}

export function rememberProposalDelivery(id: number, delivery: ProposalDeliveryDetails): boolean {
  return update(id, (previous) => ({ ...previous, delivery }))
}

export function orderProposalItems(items: ProposalItem[], order: readonly number[]): ProposalItem[] {
  const rank = new Map(order.map((id, index) => [id, index]))
  return [...items].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || a.id - b.id)
}

export function presentProposal(proposal: Proposal): Proposal {
  const key = storageKey(proposal.id)
  if (!key) return proposal
  const { order, articles, delivery } = read(key)
  const items = (proposal.items ?? []).map((item) => ({
    ...item,
    article: item.article || articles?.[item.id],
  }))
  return {
    ...proposal,
    delivery_address: proposal.delivery_address ?? delivery?.delivery_address,
    warranty_term: proposal.warranty_term ?? delivery?.warranty_term,
    delivery_notes: proposal.delivery_notes ?? delivery?.delivery_notes,
    items: orderProposalItems(items, order ?? []),
  }
}

export function proposalItemTitle(item: ProposalItem): string {
  return item.manual_name || item.type || item.sku || 'Позиция'
}

export function proposalItemArticle(item: ProposalItem): string {
  return item.article || (item.sku_id != null ? item.sku : '') || ''
}
