import { reactive } from 'vue'
import { pushNotice } from '../data/store'

/**
 * В этом репозитории и в leads.py нет HTTP-отправки почты или Telegram.
 * Колокольчик CRM — единственный клиентский канал: список и прочтение
 * `/api/notifications`, а создание на сервере делает notify_users внутри мутаций.
 * Поэтому отправка здесь пишется в журнал и в колокольчик. Сеть не вызывается
 * и ошибка канала не роняет карточку.
 */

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
  actorId: string
  actorName: string
  assignee: LeadPerson | null
  coExecutors: LeadPerson[]
  title: string
  body: string
}): void {
  const seen = new Set<string>()
  const recipients: LeadPerson[] = []
  for (const person of [input.assignee, ...input.coExecutors]) {
    if (!person || seen.has(person.id) || person.id === input.actorId) continue
    if (person.name === input.actorName) continue
    seen.add(person.id)
    recipients.push(person)
  }
  const names = recipients.map((person) => person.name)
  const mode = input.live ? 'fallback' : 'demo'
  leadNoticeLog.unshift({
    id: `ln-${Date.now()}-${input.leadId}`,
    leadId: input.leadId,
    at: stamp(),
    title: input.title,
    body: input.body,
    recipients: names,
    channels: names.length ? [CHANNEL] : [],
    mode,
  })
  if (!names.length) return
  pushNotice({
    kind: 'lead',
    title: input.title,
    text: `${names.join(', ')} · ${CHANNEL}. ${input.body}`,
    to: '/leads',
  })
}
