import { reactive } from 'vue'
import { managerById } from './mock'
import { mockGet } from './proposals'
import { crm, pushNotice } from './store'
import { proposalsApi, type Proposal } from '../port/proposals'
import { api } from '../port/client'
import { isMockMode } from '../port/mode'
import { proposalClientUrl, type ClientDocKind } from '../utils/proposalLinks'

export const documentDesk = reactive({
  open: false,
  kind: 'kp' as ClientDocKind,
  layoutId: '',
  persist: false,
  previewOnly: false,
  proposal: null as Proposal | null,
})

const told = new Set<string>()

export function closeDocument(): void {
  documentDesk.open = false
}

export function showDocument(proposal: Proposal, kind: ClientDocKind, layoutId = '', persist = false, previewOnly = false): void {
  documentDesk.proposal = proposal
  documentDesk.kind = kind
  documentDesk.layoutId = layoutId
  documentDesk.persist = persist
  documentDesk.previewOnly = previewOnly
  documentDesk.open = true
}

/** Демо открывает бланк здесь. Живой режим — публичный URL с уже выданным токеном. */
export async function openLinkedDocument(id: number, kind: ClientDocKind, layoutId = ''): Promise<void> {
  if (!isMockMode()) {
    const { data } = await proposalsApi.get(id)
    window.open(proposalClientUrl(id, kind, data.public_token), '_blank', 'noopener')
    return
  }
  const proposal = mockGet(id)
  if (proposal) showDocument(proposal, kind, layoutId, true)
}

export async function acceptClientKp(proposal: Proposal, persist: boolean): Promise<'accepted' | 'already' | 'failed'> {
  if (proposal.status === 'accepted') return 'already'
  if (!isMockMode()) {
    try {
      await api.post(`/api/kp/${proposal.id}/accept`, null, { params: { t: proposal.public_token || '' } })
      proposal.status = 'accepted'
      return 'accepted'
    } catch {
      return 'failed'
    }
  }
  proposal.status = 'accepted'
  if (persist) {
    const stored = mockGet(proposal.id)
    if (stored) stored.status = 'accepted'
  }
  const name = proposal.anonymous ? 'Клиент' : (proposal.client_name || proposal.lead_name || proposal.manual_client_name || 'клиент')
  const seq = proposal.seq_num || proposal.id
  const key = `${proposal.id}:${seq}`
  if (!told.has(key)) {
    told.add(key)
    const deal = crm.deals.find((item) => item.id === String(proposal.lead_id ?? ''))
    const manager = deal ? managerById(deal.managerId).full : 'ответственный менеджер'
    pushNotice({
      kind: 'lead',
      title: `КП KP-${seq} принято клиентом ${name}`,
      text: `Для ${manager}`,
      to: deal ? `/leads?deal=${deal.id}` : '/proposals',
    })
  }
  return 'accepted'
}
