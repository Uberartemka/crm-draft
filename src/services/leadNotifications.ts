import { reactive } from 'vue'
import { pushNotice } from '../data/store'
import { session } from '../port/session'
import { profile } from '../data/mock'

/** Локальный журнал черновика и колокольчик для известной демо-учётки. */

export interface LeadPerson {
  id: string
  name: string
}

export interface LeadNoticeEntry {
  id: string
  leadId: string
  at: string
  title: string
  body: string
  recipients: string[]
  channels: string[]
  mode: 'demo' | 'fallback'
}

export const leadNoticeLog = reactive<LeadNoticeEntry[]>([])

const CHANNEL = 'колокольчик'

function stamp(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}, ${pad(now.getHours())}:${pad(now.getMinutes())}`
}

export function notifyLeadChange(input: {
  leadId: string
  live: boolean
  assignee: LeadPerson | null
  title: string
  body: string
}): void {
  const names = input.assignee ? [input.assignee.name] : []
  const mode = input.live ? 'fallback' : 'demo'
  const deliverLocally = session.demo && session.demoEmail.trim().toLowerCase() === profile.email && input.assignee?.id === profile.id
  leadNoticeLog.unshift({
    id: `ln-${crypto.randomUUID()}`,
    leadId: input.leadId,
    at: stamp(),
    title: input.title,
    body: input.body,
    recipients: names,
    channels: deliverLocally ? [CHANNEL] : [],
    mode,
  })
  if (!deliverLocally) return
  pushNotice({
    kind: 'lead',
    title: input.title,
    text: `${names.join(', ')} · ${CHANNEL}. ${input.body}`,
    to: '/leads',
  })
}
