import { reactive, watch } from 'vue'
import { managers, type ManagerId } from './mock'
import { crm, pushNotice } from './store'
import { proposalsForLead } from './proposals'
import { SAMPLE_NOTE, SAMPLE_PDF, SAMPLE_PNG } from './chatSamples'

export const ME: ManagerId = 'kol'
export const MAX_TEXT = 4000
export const MAX_FILE = 200 * 1024 * 1024
export const MAX_GROUP = 100
const KEY = 'ks-chat-demo-v3'
const LEGACY_KEYS = ['ks-chat-demo-v1', 'ks-chat-demo-v2']

export type ChatKind = 'channel' | 'dm' | 'lead' | 'group'
export type Role = 'owner' | 'admin' | 'member'
export type Delivery = 'sending' | 'sent' | 'delivered' | 'read' | 'failed'

export interface ChatFile {
  id: string
  name: string
  mime: string
  size: number
  dataUrl?: string
  snippet?: string
  pages?: number
}

export interface Reaction {
  emoji: string
  userIds: ManagerId[]
}

export interface ChatMessage {
  id: string
  chatId: string
  authorId: ManagerId
  text: string
  createdAt: string
  editedAt?: string
  deleted?: boolean
  replyTo?: string
  reactions: Reaction[]
  files: ChatFile[]
  pinned?: boolean
  delivery: Delivery
  forwardedFrom?: { name: string; chatId: string }
  leadId?: string
  proposalId?: number
  proposalLabel?: string
}

export interface Conversation {
  id: string
  kind: ChatKind
  title: string
  leadId?: string
  memberIds: ManagerId[]
  roles: Partial<Record<ManagerId, Role>>
  pinned: boolean
  pinnedAt?: string
  archived: boolean
  muted: boolean
  closed?: boolean
  avatar?: string
  lastRead: Partial<Record<ManagerId, string>>
}

interface Persisted {
  chats: Conversation[]
  messages: ChatMessage[]
}

function seed(): Persisted {
  const all = managers.map((person) => person.id)
  const chats: Conversation[] = [
    { id: 'general', kind: 'channel', title: 'Общий', memberIds: all, roles: { kol: 'owner' }, pinned: true, pinnedAt: '2026-11-20T08:00:00', archived: false, muted: false, lastRead: { kol: '2026-11-28T09:10:00' } },
    { id: 'sales', kind: 'channel', title: 'Продажи', memberIds: all, roles: { kol: 'admin', cha: 'member' }, pinned: false, archived: false, muted: false, lastRead: { kol: '2026-11-27T16:00:00' } },
    { id: 'warehouse', kind: 'channel', title: 'Склад/Реализация', memberIds: all, roles: { dun: 'admin' }, pinned: false, archived: false, muted: false, lastRead: { kol: '2026-11-28T08:40:00' } },
    { id: 'dm-cha', kind: 'dm', title: 'Ольга Морозова', memberIds: ['kol', 'cha'], roles: {}, pinned: false, archived: false, muted: false, lastRead: { kol: '2026-11-28T09:00:00' } },
    { id: 'dm-dun', kind: 'dm', title: 'Дмитрий Лебедев', memberIds: ['kol', 'dun'], roles: {}, pinned: true, pinnedAt: '2026-11-27T09:00:00', archived: false, muted: false, lastRead: { kol: '2026-11-28T11:00:00' } },
    { id: 'lead-L-2401', kind: 'lead', title: 'Чат · Мок-Подшипник Север', leadId: 'L-2401', memberIds: all, roles: { kol: 'admin' }, pinned: false, archived: false, muted: false, lastRead: { kol: '2026-11-28T09:20:00' } },
    { id: 'group-supply', kind: 'group', title: 'Снабжение учебное', memberIds: ['kol', 'cha', 'par'], roles: { kol: 'owner', cha: 'admin', par: 'member' }, pinned: false, archived: false, muted: false, lastRead: {} },
  ]
  const messages: ChatMessage[] = [
    msg('general', 'cha', 'Доброе утро. Клиент ждёт счёт на DEMO-6204.', '2026-11-28T09:12:00', { reactions: [{ emoji: '👍', userIds: ['kol', 'dun'] }], leadId: 'L-2401' }),
    msg('general', 'kol', 'Вижу карточку, выставлю учебный счёт до обеда. @Ольга Морозова', '2026-11-28T09:18:00', { delivery: 'read' }),
    msg('general', 'dun', '@Андрей Соколов склад просит не обещать NU209 раньше вторника.', '2026-11-28T09:41:00', {
      replyTo: 'general-cha-2026-11-28T09:12:00',
      files: [{ id: 'f-gen', name: 'остаток-учебный.pdf', mime: 'application/pdf', size: 584, dataUrl: SAMPLE_PDF, pages: 1 }],
    }),
    msg('general', 'cha', 'Фото ячейки, учебное.', '2026-11-28T09:44:00', {
      files: [{ id: 'f-img', name: 'ячейка.png', mime: 'image/png', size: 619, dataUrl: SAMPLE_PNG }],
    }),
    msg('general', 'kol', 'Спецификация к счёту.', '2026-11-28T09:46:00', {
      delivery: 'read',
      files: [{ id: 'f-doc', name: 'спецификация.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 24800, snippet: SAMPLE_NOTE }],
    }),
    msg('sales', 'par', '«Демо-Привод 17» просит КП на сальники.', '2026-11-27T16:05:00', { leadId: 'L-2403' }),
    msg('sales', 'cha', 'Черновик уже в лиде, скидку не ставила.', '2026-11-27T16:22:00', { replyTo: 'sales-par-2026-11-27T16:05:00' }),
    msg('warehouse', 'dun', 'Ячейка B-14: 40 шт DEMO-6204 на месте. Цифры учебные.', '2026-11-28T08:50:00', {
      pinned: true,
      files: [{ id: 'f-vega', name: 'Счёт № 245 ООО Вега.pdf', mime: 'application/pdf', size: 90200, pages: 1 }],
    }),
    msg('dm-cha', 'cha', 'Могу забрать звонок по «Нереальному Конвейеру», если ты на встрече.', '2026-11-28T10:02:00'),
    msg('dm-dun', 'dun', 'Отгрузку РЛ-8102 держим до подтверждения склада.', '2026-11-28T11:05:00', { files: [{ id: 'f1', name: 'остаток-учебный.pdf', mime: 'application/pdf', size: 184320 }] }),
    msg('lead-L-2401', 'cha', 'Клиент подтвердил 40 штук. Просит счёт на учебный ящик.', '2026-11-28T09:20:00'),
    msg('lead-L-2401', 'kol', 'Позицию DEMO-6204 беру из каталога, доставка самовывоз.', '2026-11-28T09:28:00', { delivery: 'read', proposalId: 1, proposalLabel: 'KP-1042' }),
    msg('group-supply', 'par', 'Сверяю учебные аналоги на неделю.', '2026-11-28T12:10:00'),
  ]
  return { chats, messages }
}

/** Drop ticket hashtags (#L2401, #L-2401, glued or spaced). Mentions and «Лид L-2401» cards stay. */
export function stripStrayTags(text: string): string {
  return text
    .replace(/#\s*L\s*[-‐‑‒–—]?\s*\d+/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([,.;:!?])/g, '$1')
    .trim()
}

function msg(chatId: string, authorId: ManagerId, text: string, createdAt: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: extra.id || `${chatId}-${authorId}-${createdAt}`,
    chatId,
    authorId,
    text: stripStrayTags(text),
    createdAt,
    reactions: [],
    files: [],
    delivery: authorId === ME ? 'read' : 'delivered',
    ...extra,
  }
}

function keepThumb(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((item) => {
    const ids = new Set<ManagerId>()
    for (const reaction of item.reactions || []) {
      if (reaction.emoji !== '👍') continue
      for (const user of reaction.userIds) ids.add(user)
    }
    return {
      ...item,
      reactions: ids.size ? [{ emoji: '👍', userIds: [...ids] }] : [],
      delivery: item.delivery === 'failed' ? 'sent' : item.delivery,
    }
  })
}

function storedChatRaw(): string | null {
  const current = localStorage.getItem(KEY)
  if (current) return current
  const seen = new Set<string>(LEGACY_KEYS)
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index)
    if (key && key.startsWith('ks-chat-demo') && key !== KEY) seen.add(key)
  }
  for (const key of seen) {
    const raw = localStorage.getItem(key)
    if (raw) return raw
  }
  return null
}

function dropLegacyChatKeys(): void {
  const drop: string[] = []
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index)
    if (key && key.startsWith('ks-chat-demo') && key !== KEY) drop.push(key)
  }
  for (const key of drop) localStorage.removeItem(key)
}

function load(): Persisted {
  try {
    const raw = storedChatRaw()
    if (!raw) return seed()
    const parsed = JSON.parse(raw) as Persisted & { offline?: boolean }
    if (!parsed.chats?.length || !parsed.messages?.length) return seed()
    parsed.messages = keepThumb(parsed.messages).map((item) => ({ ...item, text: stripStrayTags(item.text || '') }))
    dropLegacyChatKeys()
    return { chats: parsed.chats, messages: parsed.messages }
  } catch {
    return seed()
  }
}

const initial = load()
try {
  localStorage.setItem(KEY, JSON.stringify({ chats: initial.chats, messages: initial.messages }))
} catch {
  /* ignore quota */
}

export const chatState = reactive({
  chats: initial.chats,
  messages: initial.messages,
  typing: {} as Record<string, ManagerId[]>,
  offline: false,
  activeId: 'general',
  selectMode: false,
  selected: [] as string[],
  replyToId: '',
  forwardOpen: false,
})

watch(
  () => ({ chats: chatState.chats, messages: chatState.messages }),
  (value) => {
    try { localStorage.setItem(KEY, JSON.stringify(value)) } catch { /* квота */ }
  },
  { deep: true },
)

export function personName(id: ManagerId): string {
  return managers.find((item) => item.id === id)?.full || id
}

export function chatById(id: string): Conversation | undefined {
  return chatState.chats.find((item) => item.id === id)
}

export function canAccess(chat: Conversation, user: ManagerId = ME): boolean {
  if (chat.memberIds.includes(user)) return true
  if (user === 'kol') return true
  if (chat.kind === 'lead' && chat.leadId) {
    const deal = crm.deals.find((item) => item.id === chat.leadId)
    if (!deal) return false
    return deal.managerId === user || deal.coExecutorIds.includes(user)
  }
  return false
}

export function visibleChats(): Conversation[] {
  return chatState.chats.filter((item) => !item.archived && !item.closed && canAccess(item))
}

export function closeChat(id: string): void {
  const chat = chatById(id)
  if (!chat) return
  chat.closed = true
  chat.pinned = false
  chat.pinnedAt = undefined
}

export function reopenChat(id: string): void {
  const chat = chatById(id)
  if (chat) chat.closed = false
}

export function dmWith(peer: ManagerId): Conversation | undefined {
  return chatState.chats.find((chat) => chat.kind === 'dm' && chat.memberIds.length === 2 && chat.memberIds.includes(ME) && chat.memberIds.includes(peer))
}

export function lastActivity(chat: Conversation): string {
  const rows = chatState.messages.filter((item) => item.chatId === chat.id && !item.deleted)
  return rows.reduce((max, item) => (item.createdAt > max ? item.createdAt : max), '')
}

export function toggleChatPin(id: string): void {
  const chat = chatById(id)
  if (!chat) return
  chat.pinned = !chat.pinned
  chat.pinnedAt = chat.pinned ? new Date().toISOString() : undefined
}

export function ensureDm(peer: ManagerId): Conversation {
  const found = dmWith(peer)
  if (found) return found
  const person = managers.find((item) => item.id === peer)
  const chat: Conversation = {
    id: `dm-${peer}`,
    kind: 'dm',
    title: person?.full || peer,
    memberIds: [ME, peer],
    roles: {},
    pinned: false,
    archived: false,
    muted: false,
    lastRead: {},
  }
  chatState.chats.push(chat)
  return chat
}

export function messagesOf(chatId: string): ChatMessage[] {
  return chatState.messages.filter((item) => item.chatId === chatId).slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export function unreadCount(chat: Conversation): number {
  const seen = chat.lastRead[ME] || ''
  return messagesOf(chat.id).filter((item) => item.authorId !== ME && !item.deleted && item.createdAt > seen).length
}

export function totalUnread(): number {
  return visibleChats().reduce((sum, chat) => sum + (chat.muted ? 0 : unreadCount(chat)), 0)
}

export function markChatRead(chatId: string): void {
  const chat = chatById(chatId)
  if (!chat) return
  const rows = messagesOf(chatId)
  const last = rows[rows.length - 1]
  chat.lastRead[ME] = last?.createdAt || new Date().toISOString()
  for (const item of rows) {
    if (item.authorId === ME && item.delivery !== 'failed') item.delivery = 'read'
  }
}

function notify(chat: Conversation, text: string, mention: boolean): void {
  if (chat.muted && !mention) return
  pushNotice({
    kind: 'lead',
    title: mention ? `Вас упомянули в «${chat.title}»` : chat.title,
    text,
    to: `/chat/${chat.id}`,
  })
}

const replies = [
  'Принял, гляну карточку после обеда.',
  'Склад ответил: учебный остаток на месте.',
  'Добавлю это в КП, без реальных цен.',
  'Хорошо, отмечу в лиде.',
]

function peerFor(chat: Conversation): ManagerId {
  return chat.memberIds.find((id) => id !== ME) || 'cha'
}

function scheduleReply(chatId: string): void {
  const chat = chatById(chatId)
  if (!chat || chatState.offline) return
  const peer = peerFor(chat)
  chatState.typing[chatId] = [peer]
  window.setTimeout(() => {
    chatState.typing[chatId] = []
    const at = new Date().toISOString()
    reopenChat(chatId)
    chatState.messages.push(msg(chatId, peer, replies[Math.floor(Math.random() * replies.length)] || replies[0], at, { id: `reply-${at}` }))
    const mention = false
    if (chatId !== chatState.activeId) notify(chat, 'Новое сообщение', mention)
  }, 2600)
}

export function sendMessage(chatId: string, text: string, extra: Partial<ChatMessage> = {}, simulate = true): ChatMessage | null {
  let targetId = chatId
  if (targetId.startsWith('draft:')) {
    const chat = ensureDm(targetId.slice(6) as ManagerId)
    targetId = chat.id
    chatState.activeId = chat.id
  }
  const body = stripStrayTags(text.trim())
  if (!body && !(extra.files && extra.files.length) && !extra.proposalId && !extra.leadId) return null
  if (body.length > MAX_TEXT) return null
  const at = new Date().toISOString()
  reopenChat(targetId)
  const message = msg(targetId, ME, body.slice(0, MAX_TEXT), at, {
    id: `local-${Date.now()}`,
    delivery: chatState.offline ? 'failed' : 'sending',
    ...extra,
  })
  chatState.messages.push(message)
  if (!chatState.offline) {
    window.setTimeout(() => { message.delivery = 'sent' }, 250)
    window.setTimeout(() => { if (message.delivery === 'sent') message.delivery = 'delivered' }, 700)
    if (simulate) scheduleReply(targetId)
  }
  return message
}

export function retryMessage(id: string): void {
  const message = chatState.messages.find((item) => item.id === id)
  if (!message || chatState.offline) return
  message.delivery = 'sent'
  window.setTimeout(() => { message.delivery = 'delivered' }, 400)
}

export function editMessage(id: string, text: string): void {
  const message = chatState.messages.find((item) => item.id === id)
  if (!message || message.authorId !== ME || message.deleted) return
  message.text = stripStrayTags(text.trim()).slice(0, MAX_TEXT)
  message.editedAt = new Date().toISOString()
}

export function canDeleteMessage(message: ChatMessage, user: ManagerId = ME): boolean {
  if (message.authorId === user) return true
  const chat = chatById(message.chatId)
  const role = chat?.roles[user]
  return role === 'owner' || role === 'admin'
}

export function deleteMessage(id: string): void {
  const message = chatState.messages.find((item) => item.id === id)
  if (!message || !canDeleteMessage(message)) return
  message.deleted = true
  message.text = ''
  message.files = []
}

export function beginSelect(id: string): void {
  chatState.selectMode = true
  if (!chatState.selected.includes(id)) chatState.selected = [...chatState.selected, id]
}

export function cancelSelect(): void {
  chatState.selectMode = false
  chatState.selected = []
}

export function toggleReaction(id: string, emoji: string, user: ManagerId = ME): void {
  if (emoji !== '👍') return
  const message = chatState.messages.find((item) => item.id === id)
  if (!message || message.deleted) return
  const found = message.reactions.find((item) => item.emoji === emoji)
  if (!found) {
    message.reactions.push({ emoji, userIds: [user] })
    return
  }
  found.userIds = found.userIds.includes(user) ? found.userIds.filter((item) => item !== user) : [...found.userIds, user]
  if (!found.userIds.length) message.reactions = message.reactions.filter((item) => item !== found)
}

export function pinMessage(id: string): void {
  const message = chatState.messages.find((item) => item.id === id)
  if (message && !message.deleted) message.pinned = !message.pinned
}

export function forwardMessages(ids: string[], targetId: string, comment: string): boolean {
  const target = chatById(targetId)
  if (!target || !canAccess(target)) return false
  const ordered = ids
    .map((id) => chatState.messages.find((item) => item.id === id))
    .filter((item): item is ChatMessage => Boolean(item))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  for (const source of ordered) {
    const from = source && chatById(source.chatId)
    if (!source || source.deleted || !from || !canAccess(from)) continue
    sendMessage(targetId, source.text, {
      files: source.files.map((file) => ({ ...file, id: `${file.id}-fwd` })),
      forwardedFrom: { name: personName(source.authorId), chatId: source.chatId },
      leadId: source.leadId,
      proposalId: source.proposalId,
      proposalLabel: source.proposalLabel,
    }, false)
  }
  if (comment.trim()) sendMessage(targetId, comment.trim(), {}, false)
  return true
}

export function ensureLeadChat(leadId: string, title: string): Conversation {
  const id = `lead-${leadId}`
  const found = chatById(id)
  if (found) return found
  const chat: Conversation = {
    id,
    kind: 'lead',
    title: `Чат · ${title}`,
    leadId,
    memberIds: managers.map((item) => item.id),
    roles: { kol: 'admin' },
    pinned: false,
    archived: false,
    muted: false,
    lastRead: {},
  }
  chatState.chats.push(chat)
  sendMessage(id, `Открыл обсуждение по «${title}». Цифры учебные.`, { authorId: 'par' } as Partial<ChatMessage>, false)
  const seeded = chatState.messages[chatState.messages.length - 1]
  if (seeded) seeded.authorId = 'par'
  return chat
}

export function createGroup(title: string, memberIds: ManagerId[]): Conversation | null {
  const members = [...new Set([ME, ...memberIds])].slice(0, MAX_GROUP)
  if (!title.trim() || members.length < 2) return null
  const id = `group-${Date.now()}`
  const roles: Conversation['roles'] = { kol: 'owner' }
  const chat: Conversation = { id, kind: 'group', title: title.trim(), memberIds: members, roles, pinned: false, archived: false, muted: false, lastRead: {} }
  chatState.chats.push(chat)
  return chat
}

export function patchChat(id: string, patch: Partial<Conversation>): void {
  const chat = chatById(id)
  if (!chat) return
  Object.assign(chat, patch)
}

export function addMember(id: string, user: ManagerId): void {
  const chat = chatById(id)
  if (!chat || chat.memberIds.includes(user) || chat.memberIds.length >= MAX_GROUP) return
  chat.memberIds.push(user)
  chat.roles[user] = 'member'
}

export function removeMember(id: string, user: ManagerId): void {
  const chat = chatById(id)
  if (!chat || chat.roles[user] === 'owner') return
  chat.memberIds = chat.memberIds.filter((item) => item !== user)
  delete chat.roles[user]
}

export function setRole(id: string, user: ManagerId, role: Role): void {
  const chat = chatById(id)
  if (!chat || role === 'owner') return
  chat.roles[user] = role
}

export function leaveChat(id: string): void {
  const chat = chatById(id)
  if (!chat || chat.kind === 'dm' || chat.kind === 'channel') return
  const at = new Date().toISOString()
  chatState.messages.push(msg(id, ME, `${personName(ME)} покинул чат`, at, { id: `leave-${Date.now()}` }))
  chat.memberIds = chat.memberIds.filter((item) => item !== ME)
  delete chat.roles[ME]
  chat.closed = true
  chat.pinned = false
  chat.pinnedAt = undefined
}

export function invitePerson(chatId: string, user: ManagerId): Conversation | null {
  const chat = chatById(chatId)
  if (!chat || user === ME || chat.memberIds.includes(user)) return chat ?? null
  if (chat.kind === 'dm') {
    const peers = chat.memberIds.filter((item) => item !== ME)
    const title = peers.map((item) => personName(item).split(' ')[0]).join(', ') || 'Группа'
    return createGroup(title, [...peers, user])
  }
  addMember(chat.id, user)
  return chat
}

export function deleteChat(id: string): void {
  const chat = chatById(id)
  if (!chat || chat.roles[ME] !== 'owner') return
  chatState.chats = chatState.chats.filter((item) => item.id !== id)
  chatState.messages = chatState.messages.filter((item) => item.chatId !== id)
}

export interface SearchFilters {
  author?: ManagerId | ''
  from?: string
  to?: string
  files?: boolean
  lead?: string
}

export function foldRu(value: string): string {
  return value.toLowerCase().replace(/ё/g, 'е')
}

export interface NameHit {
  key: string
  title: string
  subtitle: string
  chatId?: string
  peerId?: ManagerId
}

export interface MessageHit {
  id: string
  chatId: string
  chatTitle: string
  snippet: string
  time: string
}

export interface FileHit {
  id: string
  messageId: string
  chatId: string
  chatTitle: string
  name: string
  mime: string
  time: string
}

export function searchDirectory(query: string): { level: 1; names: NameHit[] } | { level: 2; messages: MessageHit[] } | { level: 3; files: FileHit[] } | null {
  const q = foldRu(query.trim())
  if (!q) return null
  const names: NameHit[] = []
  const seenPeople = new Set<ManagerId>()
  for (const chat of visibleChats()) {
    if (!foldRu(chat.title).includes(q)) continue
    const peer = chat.kind === 'dm' ? chat.memberIds.find((id) => id !== ME) : undefined
    if (peer) seenPeople.add(peer)
    const last = [...chatState.messages].reverse().find((item) => item.chatId === chat.id && !item.deleted)
    names.push({ key: chat.id, title: chat.title, subtitle: last?.text || chat.kind, chatId: chat.id, peerId: peer })
  }
  for (const person of managers) {
    if (person.id === ME || seenPeople.has(person.id)) continue
    if (!foldRu(person.full).includes(q) && !foldRu(person.role).includes(q)) continue
    names.push({ key: `person-${person.id}`, title: person.full, subtitle: person.role, peerId: person.id })
  }
  if (names.length) return { level: 1, names }
  const messages: MessageHit[] = []
  for (const item of chatState.messages) {
    if (item.deleted || !foldRu(item.text).includes(q)) continue
    const chat = chatById(item.chatId)
    if (!chat || !canAccess(chat)) continue
    messages.push({ id: item.id, chatId: item.chatId, chatTitle: chat.title, snippet: item.text, time: item.createdAt.slice(11, 16) })
  }
  if (messages.length) return { level: 2, messages }
  const files: FileHit[] = []
  for (const item of chatState.messages) {
    const chat = chatById(item.chatId)
    if (!chat || !canAccess(chat)) continue
    for (const file of item.files) {
      if (!foldRu(file.name).includes(q)) continue
      files.push({ id: file.id, messageId: item.id, chatId: item.chatId, chatTitle: chat.title, name: file.name, mime: file.mime, time: item.createdAt.slice(0, 10) })
    }
  }
  return { level: 3, files }
}

export function searchMessages(query: string, filters: SearchFilters = {}, chatId?: string): ChatMessage[] {
  const q = query.trim().toLowerCase()
  return chatState.messages.filter((item) => {
    if (item.deleted) return false
    if (chatId && item.chatId !== chatId) return false
    const chat = chatById(item.chatId)
    if (!chat || !canAccess(chat)) return false
    if (filters.author && item.authorId !== filters.author) return false
    if (filters.files && item.files.length === 0) return false
    if (filters.lead && item.leadId !== filters.lead && !item.text.includes(filters.lead)) return false
    if (filters.from && item.createdAt.slice(0, 10) < filters.from) return false
    if (filters.to && item.createdAt.slice(0, 10) > filters.to) return false
    if (q && !item.text.toLowerCase().includes(q) && !item.files.some((file) => file.name.toLowerCase().includes(q))) return false
    return Boolean(q || filters.author || filters.files || filters.lead || filters.from || filters.to)
  })
}

export function shareProposal(chatId: string, proposalId: number, label: string, leadId?: string): void {
  sendMessage(chatId, `Делюсь документом ${label}`, { proposalId, proposalLabel: label, leadId }, false)
}

export function proposalPreview(id: number): { label: string; total: string; lead: string } | null {
  const rows = chatState.chats.flatMap((chat) => (chat.leadId ? proposalsForLead(chat.leadId) : []))
  const found = rows.find((item) => item.id === id) || proposalsForLead('L-2401').find((item) => item.id === id)
  if (!found) return { label: `Документ #${id}`, total: '', lead: '' }
  return { label: found.doc_type === 'invoice' ? `СЧ-2026/${found.id}` : `KP-${found.seq_num}`, total: `${Math.round(found.total_amount).toLocaleString('ru-RU')} ₽`, lead: found.client_name || '' }
}

export function addTaskFromMessage(message: ChatMessage): void {
  const chat = chatById(message.chatId)
  const title = message.text.slice(0, 80) || 'Задача из чата'
  crm.tasks.unshift({
    id: `chat-${Date.now()}`,
    title,
    kind: 'call',
    status: 'todo',
    dealId: chat?.leadId || message.leadId || 'L-2401',
    due: '2026-12-02',
    managerId: ME,
    urgent: false,
    description: `Из чата «${chat?.title || ''}»`,
  })
  pushNotice({ kind: 'task', title: 'Задача из чата', text: title, to: '/tasks' })
}
