<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { contextMenu } from '../../composables/contextMenu'
import { useOverlay } from '../../composables/overlay'
import { useRoute, useRouter } from 'vue-router'
import UserAvatar from '../UserAvatar.vue'
import FilePreview from './FilePreview.vue'
import ChatInfo from './ChatInfo.vue'
import { managers, type ManagerId } from '../../data/mock'
import { mode as themeMode } from '../../theme'
import { openLead } from '../../data/store'
import {
  ME, MAX_FILE, MAX_TEXT, chatById, chatState, cancelSelect, closeChat, createGroup, deleteMessage,
  dmWith, ensureLeadChat, forwardMessages, invitePerson, lastActivity, leaveChat, markChatRead, messagesOf,
  personName, proposalPreview, reopenChat, retryMessage, searchDirectory, stripStrayTags, foldRu,
  sendMessage, toggleChatPin, toggleReaction, unreadCount, visibleChats, type ChatFile, type ChatMessage, type Conversation,
} from '../../port/chat'

const props = defineProps<{ mode?: 'page' | 'drawer'; leadId?: string; leadTitle?: string }>()
const emit = defineEmits<{ open: [id: string] }>()
const route = useRoute()
const router = useRouter()
const draft = ref('')
const log = ref<HTMLElement | null>(null)
const stickToBottom = ref(true)
let logWatch: MutationObserver | null = null
const replyId = ref('')
const forwardOpen = ref(false)
const popId = ref('')
const devMode = computed(() => {
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('dev') === '1' || localStorage.getItem('ks-dev') === '1'
})
const forwardComment = ref('')
const forwardTarget = ref('general')
const infoOpen = ref(false)
const filesTab = ref(false)
const listQuery = ref('')
const listNeedle = ref('')
const spotlight = ref('')
let listTimer = 0
watch(listQuery, (value) => {
  window.clearTimeout(listTimer)
  listTimer = window.setTimeout(() => { listNeedle.value = value }, 150)
})
const finder = computed(() => searchDirectory(listNeedle.value))
const groupOpen = ref(false)
const groupName = ref('')
const groupMembers = ref<ManagerId[]>(['cha'])
const lightbox = ref('')
useOverlay(() => forwardOpen.value)
useOverlay(() => groupOpen.value)
useOverlay(() => Boolean(lightbox.value))
const pending = ref<Array<ChatFile & { objectUrl?: string }>>([])
const fileError = ref('')
const dropOver = ref(false)

const active = computed(() => {
  if (props.leadId) return chatById(`lead-${props.leadId}`)
  if (chatState.activeId.startsWith('draft:')) {
    const peer = chatState.activeId.slice(6) as ManagerId
    const person = managers.find((item) => item.id === peer)
    return {
      id: chatState.activeId,
      kind: 'dm' as const,
      title: person?.full || peer,
      memberIds: [ME, peer] as ManagerId[],
      roles: {},
      pinned: false,
      archived: false,
      muted: false,
      lastRead: {},
    }
  }
  return chatById(chatState.activeId)
})
const rows = computed(() => active.value && !active.value.id.startsWith('draft:') ? messagesOf(active.value.id) : [])
interface ListRow {
  key: string
  title: string
  subtitle: string
  pinned: boolean
  pinnedAt: string
  activity: string
  unread: number
  chat?: Conversation
  peerId?: ManagerId
  mark: string
  avatarId?: ManagerId
}
const listRows = computed(() => {
  const q = listQuery.value.trim().toLowerCase()
  const covered = new Set<ManagerId>()
  const rowsOut: ListRow[] = visibleChats().map((chat) => {
    if (chat.kind === 'dm') {
      const peer = chat.memberIds.find((id) => id !== ME)
      if (peer) covered.add(peer)
    }
    return {
      key: chat.id,
      title: chat.title,
      subtitle: preview(chat),
      pinned: chat.pinned,
      pinnedAt: chat.pinnedAt || '',
      activity: lastActivity(chat),
      unread: unreadCount(chat),
      chat,
      mark: chat.title.slice(0, 1),
      avatarId: chat.kind === 'dm' ? chat.memberIds.find((id) => id !== ME) : undefined,
    }
  })
  for (const person of managers) {
    if (person.id === ME || covered.has(person.id)) continue
    rowsOut.push({
      key: `person-${person.id}`,
      title: person.full,
      subtitle: person.role,
      pinned: false,
      pinnedAt: '',
      activity: '',
      unread: 0,
      peerId: person.id,
      mark: person.initials.slice(0, 1),
      avatarId: person.id,
    })
  }
  const filtered = rowsOut.filter((row) => !q || `${row.title} ${row.subtitle}`.toLowerCase().includes(q))
  const pinned = filtered.filter((row) => row.pinned).sort((a, b) => a.pinnedAt.localeCompare(b.pinnedAt))
  const rest = filtered.filter((row) => !row.pinned).sort((a, b) => {
    if (a.activity !== b.activity) return b.activity.localeCompare(a.activity)
    return a.title.localeCompare(b.title, 'ru')
  })
  return [...pinned, ...rest]
})
const hasThread = computed(() => props.mode === 'drawer' || typeof route.params.id === 'string')
const typingNames = computed(() => (chatState.typing[active.value?.id || ''] || []).map(personName).join(', '))
const replySource = computed(() => rows.value.find((item) => item.id === replyId.value))
const mentionQuery = computed(() => {
  const match = draft.value.match(/(?:^|\s)@([^\n@]*)$/)
  return match ? match[1].trim().toLowerCase() : null
})
const mentionHits = computed(() => mentionQuery.value == null ? [] : managers.filter((person) => person.full.toLowerCase().includes(mentionQuery.value || '')).slice(0, 5))
const gallery = computed(() => rows.value.flatMap((item) => item.files.map((file) => ({ ...file, messageId: item.id }))))
const firstUnread = computed(() => {
  const seen = active.value?.lastRead[ME] || ''
  return rows.value.find((item) => item.authorId !== ME && item.createdAt > seen)?.id || ''
})

function preview(chat: Conversation): string {
  const last = messagesOf(chat.id).filter((item) => !item.deleted).at(-1)
  if (!last) {
    if (chat.kind === 'dm') {
      const peer = chat.memberIds.find((id) => id !== ME)
      return managers.find((item) => item.id === peer)?.role || 'Личный диалог'
    }
    return 'Нет сообщений'
  }
  return last.text || last.files[0]?.name || 'Вложение'
}
function hasNext(index: number): boolean {
  return grouped(index + 1)
}
function clock(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
}
function day(value: string): string {
  return new Date(value).toLocaleDateString('ru-RU')
}
function showDay(index: number): boolean {
  if (index === 0) return true
  return day(rows.value[index].createdAt) !== day(rows.value[index - 1].createdAt)
}
function quoted(id?: string) {
  if (!id) return null
  return rows.value.find((item) => item.id === id) || null
}
function quoteOf(id?: string) {
  const source = quoted(id)
  if (!source) return null
  return { name: personName(source.authorId), text: source.text || 'Сообщение' }
}
function grouped(index: number): boolean {
  const current = rows.value[index]
  const prev = rows.value[index - 1]
  if (!current || !prev || prev.authorId !== current.authorId || prev.deleted || showDay(index)) return false
  return new Date(current.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60 * 1000
}
const runs = computed(() => {
  const list: Array<{ mine: boolean; items: Array<{ message: (typeof rows.value)[number]; index: number }> }> = []
  rows.value.forEach((message, index) => {
    const last = list[list.length - 1]
    if (last && grouped(index)) last.items.push({ message, index })
    else list.push({ mine: message.authorId === ME, items: [{ message, index }] })
  })
  return list
})
function chunks(text: string): Array<{ kind: 'text' | 'mention' | 'kp'; value: string }> {
  return stripStrayTags(text).split(/(KP-\d+|@[А-ЯЁ][а-яё]+(?:\s[А-ЯЁ][а-яё]+)?)/g).filter(Boolean).map((value) => {
    if (value.startsWith('KP-')) return { kind: 'kp', value }
    if (value.startsWith('@')) return { kind: 'mention', value }
    return { kind: 'text', value }
  })
}
function atBottom(node: HTMLElement): boolean {
  return node.scrollHeight - node.scrollTop - node.clientHeight < 96
}
function pinBottom() {
  const node = log.value
  if (!node) return
  node.scrollTop = node.scrollHeight
}
function onLogScroll() {
  if (!log.value) return
  stickToBottom.value = atBottom(log.value)
}
async function scrollTo(id?: string) {
  await nextTick()
  if (!id) {
    pinBottom()
    return
  }
  document.getElementById(`msg-${id}`)?.scrollIntoView({ block: 'center' })
  stickToBottom.value = false
}
function choose(id: string) {
  reopenChat(id)
  chatState.activeId = id
  filesTab.value = false
  markChatRead(id)
  emit('open', id)
  void scrollTo(firstUnread.value || undefined)
}
function thumb(message: ChatMessage) {
  return message.reactions.find((item) => item.emoji === '👍')
}
function onKey(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    submit()
  }
  if (event.key === 'Escape') {
    if (chatState.selectMode) cancelSelect()
    forwardOpen.value = false
    groupOpen.value = false
  }
}
function submit() {
  if (!active.value) return
  const text = draft.value
  const files = pending.value.map(({ objectUrl: _objectUrl, ...file }) => file)
  const sent = sendMessage(active.value.id, text, { replyTo: replyId.value || undefined, files })
  if (!sent && text.trim().length > MAX_TEXT) fileError.value = `Не больше ${MAX_TEXT} символов`
  if (sent?.chatId.startsWith('dm-') && active.value.id.startsWith('draft:')) emit('open', sent.chatId)
  for (const file of pending.value) if (file.objectUrl) URL.revokeObjectURL(file.objectUrl)
  pending.value = []
  draft.value = ''
  replyId.value = ''
  void scrollTo()
}
function pickMention(name: string) {
  draft.value = draft.value.replace(/(?:^|\s)@[^\n]*$/, (full) => `${full.startsWith(' ') ? ' ' : ''}@${name} `)
}
function readFiles(list: FileList | File[]) {
  fileError.value = ''
  for (const file of [...list]) {
    if (file.size > MAX_FILE) {
      fileError.value = `${file.name}: файл больше 200 МБ`
      continue
    }
    const objectUrl = URL.createObjectURL(file)
    const entry: ChatFile & { objectUrl?: string } = {
      id: `file-${Date.now()}-${file.name}`,
      name: file.name,
      mime: file.type || 'application/octet-stream',
      size: file.size,
      objectUrl,
    }
    const ext = file.name.split('.').pop()?.toLowerCase() || ''
    if (['txt', 'md', 'csv'].includes(ext) || file.type.startsWith('text/')) {
      void file.text().then((text) => { entry.snippet = text.split(/\r?\n/).slice(0, 4).join('\n') })
    }
    const keep = file.type.startsWith('image/') || file.type === 'application/pdf' || ext === 'pdf'
    if (keep && file.size < 8_000_000) {
      const reader = new FileReader()
      reader.onload = () => { if (typeof reader.result === 'string') entry.dataUrl = reader.result }
      reader.readAsDataURL(file)
    }
    pending.value = [...pending.value, entry]
  }
}
function dropPending(id: string) {
  const file = pending.value.find((item) => item.id === id)
  if (file?.objectUrl) URL.revokeObjectURL(file.objectUrl)
  pending.value = pending.value.filter((item) => item.id !== id)
}
function onPaste(event: ClipboardEvent) {
  const files = event.clipboardData?.files
  if (files && files.length) {
    event.preventDefault()
    readFiles(files)
  }
}
function onDrop(event: DragEvent) {
  dropOver.value = false
  if (event.dataTransfer?.files?.length) readFiles(event.dataTransfer.files)
}
function like(message: ChatMessage) {
  if (message.deleted || chatState.selectMode) return
  toggleReaction(message.id, '👍')
  popId.value = message.id
  window.setTimeout(() => {
    if (popId.value === message.id) popId.value = ''
  }, 280)
}
function toggleOne(id: string) {
  chatState.selected = chatState.selected.includes(id)
    ? chatState.selected.filter((item) => item !== id)
    : [...chatState.selected, id]
}
interface DragState {
  pointerId: number
  index: number
  x: number
  y: number
  fromText: boolean
  moved: boolean
  painting: boolean
  snapshot: string[]
  pointerType: string
}
let drag: DragState | null = null
let scrollDir = 0
let lastPointerY = 0
let scrolling = false
function rowAt(clientY: number): number | null {
  const nodes = log.value?.querySelectorAll<HTMLElement>('.msg-row')
  if (!nodes) return null
  for (const node of nodes) {
    const rect = node.getBoundingClientRect()
    if (clientY >= rect.top && clientY <= rect.bottom) return Number(node.dataset.index)
  }
  let nearest = -1
  let best = Infinity
  nodes.forEach((node) => {
    const rect = node.getBoundingClientRect()
    const mid = (rect.top + rect.bottom) / 2
    const dist = Math.abs(clientY - mid)
    if (dist < best) {
      best = dist
      nearest = Number(node.dataset.index)
    }
  })
  return nearest >= 0 ? nearest : null
}
function paintRange() {
  if (!drag) return
  const current = rowAt(lastPointerY)
  if (current == null) return
  const start = Math.min(drag.index, current)
  const end = Math.max(drag.index, current)
  const next = new Set(drag.snapshot)
  for (let i = start; i <= end; i += 1) {
    const id = rows.value[i]?.id
    if (!id) continue
    if (drag.painting) next.add(id)
    else next.delete(id)
  }
  chatState.selected = [...next]
}
function scrollTick() {
  if (!scrollDir || !log.value || !drag?.moved) {
    scrolling = false
    return
  }
  log.value.scrollTop += scrollDir * 16
  paintRange()
  requestAnimationFrame(scrollTick)
}
function onLogDown(event: PointerEvent) {
  if (event.button !== 0) return
  const row = event.target instanceof Element ? event.target.closest('.msg-row') : null
  if (!(row instanceof HTMLElement)) return
  const target = event.target instanceof Element ? event.target : null
  if (target?.closest('a, input, textarea')) return
  if (target?.closest('button') && !target.closest('.tick')) return
  const index = Number(row.dataset.index)
  const fromText = Boolean(event.target instanceof Element && event.target.closest('.copy'))
  if (event.detail > 1) {
    event.preventDefault()
    return
  }
  if (fromText && !chatState.selectMode && event.pointerType === 'mouse') return
  const id = rows.value[index]?.id
  if (!id) return
  drag = {
    pointerId: event.pointerId,
    index,
    x: event.clientX,
    y: event.clientY,
    fromText,
    moved: false,
    painting: !chatState.selected.includes(id),
    snapshot: [...chatState.selected],
    pointerType: event.pointerType,
  }
  lastPointerY = event.clientY
  if (chatState.selectMode) event.preventDefault()
  ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
}
function onLogMove(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.pointerId) return
  lastPointerY = event.clientY
  const dist = Math.hypot(event.clientX - drag.x, event.clientY - drag.y)
  if (!drag.moved && dist < 8) return
  if (drag.pointerType !== 'mouse' && !chatState.selectMode) return
  drag.moved = true
  if (!chatState.selectMode) {
    chatState.selectMode = true
    drag.painting = true
    drag.snapshot = []
  }
  event.preventDefault()
  paintRange()
  const box = log.value?.getBoundingClientRect()
  if (!box) return
  if (event.clientY < box.top + 48) scrollDir = -1
  else if (event.clientY > box.bottom - 48) scrollDir = 1
  else scrollDir = 0
  if (scrollDir && !scrolling) {
    scrolling = true
    requestAnimationFrame(scrollTick)
  }
}
function onLogUp(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.pointerId) return
  const index = drag.index
  const moved = drag.moved
  const id = rows.value[index]?.id
  drag = null
  scrollDir = 0
  if (moved || !id || event.detail > 1) return
  if (!chatState.selectMode) return
  toggleOne(id)
}
function memberCount(n: number): string {
  const n10 = n % 10
  const n100 = n % 100
  const word = n10 === 1 && n100 !== 11 ? 'участник' : n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14) ? 'участника' : 'участников'
  return `${n} ${word}`
}
function hideChat(id?: string) {
  const target = id || active.value?.id || ''
  if (target && !target.startsWith('draft:')) closeChat(target)
  if (id && id !== active.value?.id) return
  infoOpen.value = false
  chatState.activeId = ''
  void router.push('/chat')
}
function onInvite(userId: string) {
  if (!active.value) return
  const next = invitePerson(active.value.id, userId as ManagerId)
  if (next && next.id !== active.value.id) {
    infoOpen.value = false
    choose(next.id)
  }
}
function onLeave() {
  if (!active.value) return
  leaveChat(active.value.id)
  infoOpen.value = false
  chatState.activeId = ''
  void router.push('/chat')
}
function partsOf(text: string): Array<{ hit: boolean; text: string }> {
  const q = foldRu(listNeedle.value.trim())
  const folded = foldRu(text)
  const index = q ? folded.indexOf(q) : -1
  if (index < 0) return [{ hit: false, text }]
  return [
    { hit: false, text: text.slice(0, index) },
    { hit: true, text: text.slice(index, index + q.length) },
    { hit: false, text: text.slice(index + q.length) },
  ].filter((part) => part.text)
}
function openFoundMessage(chatId: string, messageId: string) {
  spotlight.value = messageId
  choose(chatId)
  void scrollTo(messageId)
}
function openListRow(row: ListRow) {
  if (row.chat) {
    choose(row.chat.id)
    return
  }
  if (!row.peerId) return
  const existing = dmWith(row.peerId)
  if (existing) {
    choose(existing.id)
    return
  }
  chatState.activeId = `draft:${row.peerId}`
  emit('open', `draft-${row.peerId}`)
}
function copySelected() {
  const text = rows.value.filter((item) => chatState.selected.includes(item.id) && !item.deleted).map((item) => item.text).join('\n')
  void navigator.clipboard?.writeText(text)
}
function deleteOwnSelected() {
  for (const id of [...chatState.selected]) {
    const message = chatState.messages.find((item) => item.id === id)
    if (message?.authorId === ME) deleteMessage(id)
  }
  cancelSelect()
}
const ownSelected = computed(() => chatState.selected.some((id) => chatState.messages.find((item) => item.id === id)?.authorId === ME))
function doForward() {
  const ids = [...chatState.selected]
  if (forwardMessages(ids, forwardTarget.value, forwardComment.value)) {
    forwardOpen.value = false
    forwardComment.value = ''
    chatState.selected = []
    chatState.selectMode = false
    choose(forwardTarget.value)
  }
}
function makeGroup() {
  const chat = createGroup(groupName.value, groupMembers.value)
  groupOpen.value = false
  groupName.value = ''
  if (chat) choose(chat.id)
}
function toggleMember(id: ManagerId) {
  groupMembers.value = groupMembers.value.includes(id) ? groupMembers.value.filter((item) => item !== id) : [...groupMembers.value, id]
}
function back() {
  void router.push('/chat')
}
function sizeLabel(size: number): string {
  if (size > 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} МБ`
  return `${Math.max(1, Math.round(size / 1024))} КБ`
}
function onFileInput(event: Event) {
  const input = event.target
  if (input instanceof HTMLInputElement && input.files) readFiles(input.files)
}
watch(() => chatState.replyToId, (id) => {
  if (!id) return
  replyId.value = id
  chatState.replyToId = ''
})
watch(() => chatState.forwardOpen, (open) => {
  if (!open) return
  forwardOpen.value = true
  chatState.forwardOpen = false
})
watch(() => props.leadId, (id) => {
  if (id) {
    const chat = ensureLeadChat(id, props.leadTitle || id)
    chatState.activeId = chat.id
    markChatRead(chat.id)
  }
}, { immediate: true })

watch(active, async (chat) => {
  if (chat) markChatRead(chat.id)
  stickToBottom.value = true
  await nextTick()
  pinBottom()
})
watch(rows, async () => {
  await nextTick()
  if (stickToBottom.value) pinBottom()
})
function onWindowKey(event: KeyboardEvent) {
  if (event.key !== 'Escape' || contextMenu.open) return
  if (chatState.selectMode) {
    cancelSelect()
    return
  }
  if (forwardOpen.value) { forwardOpen.value = false; return }
  if (groupOpen.value) { groupOpen.value = false; return }
  if (active.value) hideChat()
}
onMounted(() => {
  void scrollTo()
  const node = log.value
  if (node) {
    logWatch = new MutationObserver(() => {
      if (stickToBottom.value) pinBottom()
    })
    logWatch.observe(node, { childList: true, subtree: true, attributes: true })
    node.addEventListener('load', () => {
      if (stickToBottom.value) pinBottom()
    }, true)
  }
  window.addEventListener('keydown', onWindowKey)
})
onUnmounted(() => {
  logWatch?.disconnect()
  window.removeEventListener('keydown', onWindowKey)
})
</script>

<template>
  <div class="shell" :class="{ 'has-thread': hasThread, drawer: mode === 'drawer', over: dropOver, night: themeMode === 'dark' }" @dragover.prevent="dropOver = true" @dragleave="dropOver = false" @drop.prevent="onDrop">
    <aside v-if="mode !== 'drawer'" class="list glass">
      <header>
        <b>Чаты</b>
        <button type="button" class="btn-ghost tiny" @click="groupOpen = true">Группа</button>
      </header>
      <input v-model="listQuery" class="field" placeholder="Поиск" aria-label="Поиск" title="Поиск" />
      <div class="roster">
      <template v-if="!finder">
      <button
        v-for="row in listRows"
        :key="row.key"
        type="button"
        class="row"
        :class="{ on: row.chat?.id === active?.id || (row.peerId && active?.id === `draft:${row.peerId}`) }"
        :data-ctx="row.chat ? 'chat' : 'person'"
        :data-ctx-id="row.chat?.id || row.peerId"
        @click="openListRow(row)"
      >
        <UserAvatar v-if="row.avatarId" :id="row.avatarId" />
        <span v-else class="mark">{{ row.mark }}</span>
        <span class="meta">
          <b>{{ row.title }}</b>
          <small>{{ row.subtitle }}</small>
        </span>
        <span class="row-side">
          <i v-if="row.unread">{{ row.unread }}</i>
          <button
            v-if="row.chat"
            type="button"
            class="pin-mark"
            :class="{ on: row.pinned }"
            :aria-label="row.pinned ? 'Открепить' : 'Закрепить'"
            @click.stop="toggleChatPin(row.chat.id)"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.2 1.6 6.4 4.4l-.3 2.2-2.3 2.3-.8-.8-1.2 1.2 2.6 1.3L2.2 13l1.8-2.2 1.3 2.6 1.2-1.2-.8-.8 2.3-2.3 2.2-.3 2.8-2.8-1.8-1.8Z" /></svg>
          </button>
        </span>
        <span v-if="row.chat" class="x-btn" aria-label="Закрыть чат" @click.stop="hideChat(row.chat.id)">×</span>
      </button>
      </template>
      <template v-else-if="finder.level === 1">
        <button v-for="hit in finder.names" :key="hit.key" type="button" class="row" @click="hit.chatId ? choose(hit.chatId) : openListRow({ key: hit.key, title: hit.title, subtitle: hit.subtitle, pinned: false, pinnedAt: '', activity: '', unread: 0, peerId: hit.peerId, mark: hit.title.slice(0, 1) })">
          <span class="meta"><b><template v-for="(part, index) in partsOf(hit.title)" :key="index"><mark v-if="part.hit">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></b><small>{{ hit.subtitle }}</small></span>
        </button>
      </template>
      <template v-else-if="finder.level === 2">
        <button v-for="hit in finder.messages" :key="hit.id" type="button" class="row" @click="openFoundMessage(hit.chatId, hit.id)">
          <span class="meta"><b>{{ hit.chatTitle }}</b><small><template v-for="(part, index) in partsOf(hit.snippet)" :key="index"><mark v-if="part.hit">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template> · {{ hit.time }}</small></span>
        </button>
      </template>
      <template v-else>
        <p v-if="!finder.files.length" class="empty">Ничего не нашли</p>
        <button v-for="hit in finder.files" :key="hit.id" type="button" class="row" @click="openFoundMessage(hit.chatId, hit.messageId)">
          <span class="meta"><b><template v-for="(part, index) in partsOf(hit.name)" :key="index"><mark v-if="part.hit">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></b><small>{{ hit.mime.includes('pdf') ? 'PDF' : 'Файл' }} · {{ hit.chatTitle }} · {{ hit.time }}</small></span>
        </button>
      </template>
      </div>
    </aside>

    <section v-if="active" class="main glass" :aria-label="active.title">
      <header class="bar">
        <button v-if="mode !== 'drawer'" type="button" class="back" @click="back">←</button>
        <button type="button" class="who" @click="infoOpen = true">
          <UserAvatar v-if="active.kind === 'dm'" :id="active.memberIds.find((id) => id !== ME) || ME" :size="36" />
          <span v-else class="mark">{{ active.title.slice(0, 1) }}</span>
          <span>
            <b>{{ active.title }}</b>
            <small v-if="active.kind !== 'dm'">{{ memberCount(active.memberIds.length) }}</small>
          </span>
        </button>
        <button v-if="devMode" type="button" class="btn-ghost tiny" :class="{ on: chatState.offline }" @click="chatState.offline = !chatState.offline">обрыв сети</button>
        <button type="button" class="closer" aria-label="Закрыть чат" @click="hideChat()">×</button>
      </header>
      <p v-if="fileError" class="warn">{{ fileError }}</p>
      <div v-if="filesTab" class="gallery">
        <p v-if="gallery.length === 0" class="empty">Файлов пока нет</p>
        <button v-for="file in gallery" :key="file.id" type="button" class="file" @click="file.dataUrl ? lightbox = file.dataUrl : scrollTo(file.messageId)">
          <img v-if="file.dataUrl" :src="file.dataUrl" alt="" />
          <span v-else>📄</span>
          <b>{{ file.name }}</b>
          <small>{{ sizeLabel(file.size) }} · {{ file.mime || 'файл' }}</small>
        </button>
      </div>
      <div v-else ref="log" class="log" role="log" @scroll="onLogScroll" @pointerdown="onLogDown" @pointermove="onLogMove" @pointerup="onLogUp" @pointercancel="onLogUp">
        <button v-if="firstUnread" type="button" class="jump" @click="scrollTo(firstUnread)">К непрочитанным</button>
        <template v-for="run in runs" :key="run.items[0].message.id">
          <p v-if="showDay(run.items[0].index)" class="day">{{ day(run.items[0].message.createdAt) }}</p>
          <div class="run" :class="{ mine: run.mine }">
          <template v-for="({ message, index }) in run.items" :key="message.id">
          <p v-if="message.id === firstUnread" class="unread">Непрочитанные</p>
          <div
            class="msg-row"
            :class="{ on: chatState.selected.includes(message.id), picking: chatState.selectMode }"
            :data-index="index"
            data-ctx="message"
            :data-ctx-id="message.id"
            @dblclick="like(message)"
          >
            <article
              :id="`msg-${message.id}`"
              class="bubble"
              :class="{ mine: message.authorId === ME, continued: grouped(index), tail: !hasNext(index), flash: spotlight === message.id }"
            >
              <UserAvatar v-if="!grouped(index) && message.authorId !== ME" :id="message.authorId" />
              <div class="sheet">
                <header v-if="!grouped(index) && message.authorId !== ME">
                  <b>{{ personName(message.authorId) }}</b>
                </header>
                <button v-if="quoteOf(message.replyTo)" type="button" class="quote" @click="scrollTo(message.replyTo || '')">
                  <b>{{ quoteOf(message.replyTo)?.name }}</b>
                  <span>{{ quoteOf(message.replyTo)?.text }}</span>
                </button>
                <p v-if="message.forwardedFrom" class="fwd">Переслано от {{ message.forwardedFrom.name }}</p>
                <p v-if="message.deleted" class="stub">Сообщение удалено</p>
                <p v-else-if="message.text" class="copy">
                  <template v-for="(part, partIndex) in chunks(message.text)" :key="partIndex">
                    <button v-if="part.kind === 'kp'" type="button" class="chip" @click="router.push('/proposals')">{{ part.value }}</button>
                    <mark v-else-if="part.kind === 'mention'">{{ part.value }}</mark>
                    <template v-else>{{ part.value }}</template>
                  </template>
                  <small v-if="message.editedAt"> изменено</small>
                </p>
                <button v-if="message.proposalId" type="button" class="card" @click="router.push('/proposals')">
                  <b>{{ message.proposalLabel || proposalPreview(message.proposalId)?.label }}</b>
                  <small>{{ proposalPreview(message.proposalId)?.total }} {{ proposalPreview(message.proposalId)?.lead }}</small>
                </button>
                <div v-if="message.leadId" class="card">
                  <b>Лид {{ message.leadId }}</b>
                  <button type="button" @click="openLead(message.leadId)">Открыть</button>
                </div>
                <div v-if="message.files.length" class="shots" :class="{ multi: message.files.filter((file) => file.mime.startsWith('image/')).length > 1 }">
                  <FilePreview v-for="file in message.files" :key="file.id" :file="file" :selecting="chatState.selectMode" @open="lightbox = $event" />
                </div>
                <div v-if="thumb(message)" class="reactions">
                  <span class="like" :class="{ pop: popId === message.id }" :title="thumb(message)?.userIds.map(personName).join(', ')">👍 {{ thumb(message)?.userIds.length }}</span>
                </div>
                <span class="stamp">
                  <span>{{ clock(message.createdAt) }}</span>
                  <svg v-if="message.authorId === ME && message.delivery === 'read'" class="checks read" viewBox="0 0 20 14" aria-label="Прочитано">
                    <path d="M1.4 7.2 4.6 10.4 10.6 3.6" />
                    <path d="M6.2 7.4 9.3 10.5 16.4 3.2" />
                  </svg>
                  <svg v-else-if="message.authorId === ME && (message.delivery === 'sent' || message.delivery === 'delivered')" class="checks" viewBox="0 0 16 14" aria-label="Отправлено">
                    <path d="M2.2 7.2 5.6 10.6 13.6 3.2" />
                  </svg>
                  <svg v-else-if="message.authorId === ME && message.delivery === 'sending'" class="checks" viewBox="0 0 14 14" aria-label="Отправляется">
                    <circle cx="7" cy="7" r="5" />
                    <path d="M7 4.2V7.2L9 8.4" />
                  </svg>
                  <button v-if="message.delivery === 'failed'" type="button" @click="retryMessage(message.id)">Повторить</button>
                </span>
              </div>
            </article>
            <button v-if="chatState.selectMode" type="button" class="tick" :class="{ on: chatState.selected.includes(message.id) }" :aria-pressed="chatState.selected.includes(message.id)" aria-label="Выделить">
              <svg v-if="chatState.selected.includes(message.id)" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.2 6.4 11 12.5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
            </button>
          </div>
          </template>
          </div>
        </template>
        <p v-if="typingNames" class="typing">{{ typingNames }} печатает…</p>
      </div>
      <div v-if="chatState.selectMode" class="select-bar glass" role="toolbar" aria-label="Выбранные сообщения">
        <b>Выбрано: {{ chatState.selected.length }}</b>
        <button type="button" class="btn-primary" @click="forwardOpen = true">Переслать</button>
        <button type="button" class="btn-ghost" @click="copySelected">Скопировать</button>
        <button type="button" class="btn-ghost danger" :disabled="!ownSelected" @click="deleteOwnSelected">Удалить</button>
        <button type="button" class="btn-ghost" @click="cancelSelect">Отмена</button>
      </div>
      <form v-else class="composer" @submit.prevent="submit">
        <p v-if="replySource" class="quote">Ответ: {{ replySource.text }} <button type="button" @click="replyId = ''">×</button></p>
        <div v-if="mentionHits.length" class="hints">
          <button v-for="person in mentionHits" :key="person.id" type="button" @click="pickMention(person.full)">@{{ person.full }}</button>
        </div>
        <div v-if="pending.length" class="tray">
          <div v-for="file in pending" :key="file.id" class="tray-item">
            <FilePreview :file="file.objectUrl && file.mime.startsWith('image/') ? { ...file, dataUrl: file.objectUrl } : file" @open="lightbox = $event" />
            <button type="button" class="tray-x" @click="dropPending(file.id)">×</button>
          </div>
        </div>
        <div class="composer-line">
          <label class="clip">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
            </svg>
            <span class="sr">Файл</span>
            <input type="file" multiple hidden @change="onFileInput" />
          </label>
          <textarea v-model="draft" :maxlength="MAX_TEXT" rows="1" placeholder="Сообщение, @коллега. Enter — отправить" aria-label="Сообщение" @keydown="onKey" @paste="onPaste"></textarea>
          <button class="btn-primary send" type="submit">Отправить</button>
        </div>
      </form>
    </section>

    <ChatInfo
      v-if="infoOpen && active && !active.id.startsWith('draft:')"
      :chat="active"
      @close="infoOpen = false"
      @write="infoOpen = false"
      @mute="active.muted = !active.muted"
      @dm="(id) => { infoOpen = false; const existing = dmWith(id); if (existing) choose(existing.id); else { chatState.activeId = `draft:${id}`; emit('open', `draft-${id}`) } }"
      @invited="onInvite"
      @left="onLeave"
      @open="lightbox = $event"
    />

    <Teleport to="body">
    <div v-if="forwardOpen" class="modal" @click.self="forwardOpen = false">
      <div class="dialog" role="dialog" aria-label="Переслать">
        <h2>Переслать</h2>
        <select v-model="forwardTarget" class="field" aria-label="Куда">
          <option v-for="chat in visibleChats()" :key="chat.id" :value="chat.id">{{ chat.title }}</option>
        </select>
        <textarea v-model="forwardComment" class="field" rows="2" placeholder="Комментарий" aria-label="Комментарий"></textarea>
        <button type="button" class="btn-primary" @click="doForward">Отправить</button>
        <button type="button" class="btn-ghost" @click="forwardOpen = false">Отмена</button>
      </div>
    </div>
    </Teleport>

    <Teleport to="body">
    <div v-if="groupOpen" class="modal" @click.self="groupOpen = false">
      <div class="dialog" role="dialog" aria-label="Новая группа">
        <h2>Новая группа</h2>
        <input v-model="groupName" class="field" placeholder="Название" aria-label="Название группы" />
        <label v-for="person in managers.filter((item) => item.id !== ME)" :key="person.id"><input type="checkbox" :checked="groupMembers.includes(person.id)" @change="toggleMember(person.id)" /> {{ person.full }}</label>
        <button type="button" class="btn-primary" @click="makeGroup">Создать</button>
        <button type="button" class="btn-ghost" @click="groupOpen = false">Отмена</button>
      </div>
    </div>
    </Teleport>

    <Teleport to="body">
    <div v-if="lightbox" class="modal" @click="lightbox = ''">
      <img :src="lightbox" alt="Просмотр" class="light" />
    </div>
    </Teleport>
    <p v-if="dropOver" class="drop">Отпустите файлы</p>
  </div>
</template>

<style scoped>
.shell { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 12px; height: calc(100dvh - 124px); min-height: 0; position: relative; }
.shell.drawer { grid-template-columns: 1fr; min-height: 70vh; width: min(440px, 100%); }
.list, .main, .info { border-radius: 24px; padding: 12px; min-height: 0; overflow: hidden; display: flex; flex-direction: column; gap: 8px; }
.list header, .bar, .composer-tools, .filters, .member, .stack { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.list header, .bar { justify-content: space-between; }
.roster { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 2px; }
.row, .hit { display: flex; flex-wrap: nowrap; gap: 8px; align-items: center; width: 100%; text-align: left; border: 0; background: transparent; color: inherit; border-radius: 14px; padding: 8px; }
.row.on { background: color-mix(in srgb, var(--accent) 14%, transparent); }
.meta { min-width: 0; display: flex; flex-direction: column; }
.meta small, .bar small, .empty, .state, .stub { color: var(--muted); }
.meta small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 180px; }
.row-side { margin-left: auto; display: flex; align-items: center; align-self: center; gap: 6px; flex: 0 0 auto; }
.pin-mark {
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  display: grid;
  place-items: center;
  opacity: 0;
}
.pin-mark svg { width: 14px; height: 14px; fill: currentColor; }
.pin-mark.on { opacity: 1; }
.row:hover .pin-mark, .pin-mark:focus-visible { opacity: 1; }
.row i { min-width: 18px; height: 18px; border-radius: 99px; background: #2c6eaf; color: white; font-style: normal; font-size: 11px; display: grid; place-items: center; }
.presence { width: 8px; height: 8px; border-radius: 50%; background: #b7b7b7; }
.presence.on { background: #1f9d55; }
.mark { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: #d9e7f8; color: #1a4e86; font-weight: 800; }
.main { min-width: 0; }
.log { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; align-items: stretch; gap: 0; padding: 4px 2px 8px; }
.day, .unread, .jump { align-self: center; font-size: 12px; color: var(--muted); border: 0; background: color-mix(in srgb, var(--lead-bg) 80%, transparent); border-radius: 99px; padding: 2px 8px; margin: 8px 0 4px; }
.msg-row { display: flex; align-items: flex-end; gap: 6px; width: fit-content; max-width: 100%; padding: 0; border-radius: 14px; }
.msg-row.picking { width: fit-content; }
.msg-row.on { background: color-mix(in srgb, var(--accent) 12%, transparent); }
.run { display: flex; flex-direction: column; align-items: flex-start; align-self: flex-start; width: max-content; max-width: 68%; gap: 3px; margin-top: 11px; }
.run.mine { align-self: flex-end; align-items: flex-end; }
.bubble { display: flex; gap: 8px; align-items: flex-end; max-width: 100%; width: fit-content; min-width: 0; }
.sheet { background: #f2f4f7; color: var(--ink); border: 0; border-radius: 15px; padding: 6px 9px 4px; overflow: hidden; min-width: 0; width: fit-content; max-width: 100%; }
.bubble.tail:not(.continued) .sheet { border-radius: 15px 15px 15px 5px; }
.bubble.mine.tail:not(.continued) .sheet { border-radius: 15px 15px 5px 15px; }
.bubble.continued:not(.tail) .sheet { border-radius: 5px 15px 15px 5px; }
.bubble.mine.continued:not(.tail) .sheet { border-radius: 15px 5px 5px 15px; }
.bubble.continued.tail .sheet { border-radius: 5px 15px 15px 5px; }
.bubble.mine.continued.tail .sheet { border-radius: 15px 5px 5px 15px; }
.bubble:not(.tail):not(.continued) .sheet { border-radius: 15px 15px 15px 5px; }
.bubble.mine:not(.tail):not(.continued) .sheet { border-radius: 15px 15px 5px 15px; }
.bubble.mine .sheet { background: #d4e8f8; color: #102033; }
.bubble.flash .sheet { outline: 2px solid var(--accent); }
.bubble header { display: flex; gap: 8px; align-items: baseline; }
.bubble header b { color: #2b5278; font-size: 13px; }
.bubble time, .fwd { color: var(--muted); font-size: 11px; }
.quote { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; margin: 2px 0 4px; padding: 1px 0 1px 8px; border: 0; border-left: 3px solid #3d8fd1; background: transparent; color: inherit; text-align: left; max-width: 100%; }
.quote b { color: #2b5278; font-size: 13px; }
.quote span { font-size: 13px; opacity: 0.82; max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bubble p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.chip, mark { background: transparent; color: #2c6eaf; font-weight: 750; border: 0; padding: 0; }
.card { display: flex; flex-direction: column; margin-top: 6px; border-radius: 12px; border: 1px solid var(--line); background: var(--lead-bg); padding: 8px; text-align: left; }
.stamp {
  float: right;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin: 4px 0 0 8px;
  color: var(--muted);
  font-size: 11px;
  line-height: 14px;
  white-space: nowrap;
}
.stamp button { border: 0; background: transparent; color: #b42318; font-size: 12px; line-height: 14px; padding: 0; }
.checks {
  width: 14px;
  height: 14px;
  flex: 0 0 auto;
  display: block;
  color: var(--muted);
}
.checks.read { color: var(--accent); }
.checks path, .checks circle {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.shots { display: flex; flex-direction: column; gap: 4px; margin-top: 4px; }
.shots.multi { display: grid; grid-template-columns: 1fr 1fr; }
.reactions, .tools { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 4px; clear: both; }
.tick { width: 20px; height: 20px; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--muted) 65%, transparent); background: transparent; color: white; display: grid; place-items: center; justify-self: center; padding: 0; }
.tick.on { background: var(--accent); border-color: var(--accent); }
.tick svg { width: 14px; height: 14px; }
.x-btn { opacity: 0; border: 0; background: transparent; }
.row:hover .x-btn, .x-btn:focus-visible { opacity: 1; }
.x-btn { color: var(--muted); font-size: 16px; }
.who { display: flex; align-items: center; gap: 8px; border: 0; background: transparent; color: inherit; text-align: left; min-width: 0; }
.who b, .who small { display: block; }
.who small { color: var(--muted); font-size: 12px; font-weight: 500; }
.closer { margin-left: auto; border: 0; background: transparent; font-size: 22px; line-height: 1; color: var(--muted); }
.tray { display: flex; gap: 8px; flex-wrap: wrap; }
.tray-item { position: relative; }
.tray-x { position: absolute; top: 2px; right: 2px; border: 0; border-radius: 50%; width: 20px; height: 20px; background: var(--lead-bg); }
.like { display: inline-flex; border: 1px solid var(--line); background: var(--lead-bg); border-radius: 99px; padding: 2px 8px; font-weight: 700; }
.like.pop { animation: like-pop 0.28s ease-out; }
@keyframes like-pop { 40% { transform: scale(1.35); } }
.files button { border: 1px solid var(--line); background: var(--lead-bg); border-radius: 99px; padding: 2px 6px; }
.select-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; border-radius: 18px; padding: 10px; }
.danger { color: #9a3d3d; }
@media (prefers-reduced-motion: reduce) { .like.pop { animation: none; } }
.files img, .gallery img { width: 120px; height: 80px; object-fit: cover; border-radius: 8px; }
.composer { border-top: 1px solid var(--hairline); padding-top: 8px; display: flex; flex-direction: column; gap: 6px; }
textarea, .field { width: 100%; border-radius: 14px; border: 1px solid var(--line); background: var(--field); color: var(--ink); padding: 8px 10px; font: inherit; }
textarea::placeholder { color: var(--muted); }
.composer-line { display: flex; align-items: flex-end; gap: 8px; }
.composer-line textarea {
  flex: 1 1 auto;
  width: auto;
  min-width: 0;
  min-height: 44px;
  max-height: 180px;
  height: 44px;
  resize: vertical;
  line-height: 1.4;
  padding: 11px 12px;
}
.clip, .send {
  flex: 0 0 auto;
  height: 44px;
  box-sizing: border-box;
}
.clip {
  width: 44px;
  position: relative;
  display: grid;
  place-items: center;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: var(--field);
  color: var(--ink);
  cursor: pointer;
}
.clip svg { width: 22px; height: 22px; }
.clip path { fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
.send { padding: 0 16px; display: inline-flex; align-items: center; justify-content: center; }
.sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); border: 0; }
.info { position: absolute; right: 0; top: 0; bottom: 0; width: min(320px, 100%); z-index: 2; overflow: auto; }
.modal { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; background: transparent; padding: 16px; }
.dialog { width: min(460px, 100%); background: var(--lead-bg); color: var(--ink); border-radius: 20px; padding: 16px; display: flex; flex-direction: column; gap: 8px; border: 1px solid var(--lead-line); }
.light { max-width: min(90vw, 800px); max-height: 80vh; border-radius: 12px; }
.warn { color: #9a3d3d; }
.drop { position: absolute; inset: 12px; display: grid; place-items: center; border: 2px dashed #2c6eaf; border-radius: 20px; background: color-mix(in srgb, white 70%, transparent); }
.tiny { padding: 4px 8px; }
.back { display: none; border: 0; background: transparent; font-size: 18px; }
.gallery { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; overflow: auto; }
.file { border: 1px solid var(--line); background: var(--field); border-radius: 12px; padding: 8px; text-align: left; }
@media (max-width: 860px) {
  .shell { grid-template-columns: 1fr; height: calc(100dvh - 110px); }
  .main { display: none; }
  .shell.has-thread .list { display: none; }
  .shell.has-thread .main { display: flex; }
  .back { display: inline-flex; }
  .tools { position: fixed; left: 0; right: 0; bottom: 0; z-index: 70; background: var(--lead-bg); border-radius: 18px 18px 0 0; padding: 12px; }
  .bubble:hover .tools { display: none; }
  .tools.sheet { display: flex; }
}
@media (prefers-reduced-motion: reduce) {
  .bubble, .modal { animation: none; }
}
.shell.night .sheet {
  background: #182533;
  color: #e8eef4;
  border-color: transparent;
}
.shell.night .bubble.mine .sheet {
  background: #2b5278;
  color: #f4f8fc;
}
.shell.night .bubble header b,
.shell.night .quote b { color: #6ab3f3; }
.shell.night .quote { border-left-color: #6ab3f3; }
.shell.night .stamp,
.shell.night .fwd,
.shell.night .quote,
.shell.night .stub,
.shell.night .day,
.shell.night .unread,
.shell.night .jump,
.shell.night .typing { color: #d5e0ea; }
.shell.night .bubble.mine .stamp,
.shell.night .bubble.mine .fwd,
.shell.night .bubble.mine .stub { color: rgba(244, 248, 252, 0.72); }
.shell.night .bubble.mine .quote,
.shell.night .bubble.mine .quote span { color: #f4f8fc; }
.shell.night .checks { color: #8ea4b8; }
.shell.night .bubble.mine .checks { color: rgba(244, 248, 252, 0.72); }
.shell.night .checks.read,
.shell.night .bubble.mine .checks.read { color: #7ec8ff; }
.shell.night .chip,
.shell.night .sheet mark { color: #9be0b4; }
.shell.night .card,
.shell.night .like,
.shell.night .file,
.shell.night :deep(.card) {
  background: #1a2636;
  color: #eef3f8;
  border-color: rgba(255, 255, 255, 0.18);
}
.shell.night .card small,
.shell.night :deep(.card small),
.shell.night :deep(.card pre) { color: #d5e0ea; }
.shell.night textarea,
.shell.night .field {
  background: #1a2636;
  color: #eef3f8;
  border-color: rgba(255, 255, 255, 0.22);
}
.shell.night textarea::placeholder { color: #d5e0ea; }
.shell.night .clip {
  background: #1a2636;
  color: #eef3f8;
  border-color: rgba(255, 255, 255, 0.22);
}
.shell.night .day,
.shell.night .unread,
.shell.night .jump { background: #1a2636; }
</style>
