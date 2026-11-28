<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { contextMenu } from '../../composables/contextMenu'
import { useRoute, useRouter } from 'vue-router'
import UserAvatar from '../UserAvatar.vue'
import { managers, type ManagerId } from '../../data/mock'
import { openLead } from '../../data/store'
import {
  ME, MAX_FILE, MAX_TEXT, addMember, chatById, chatState, cancelSelect, createGroup, deleteChat,
  deleteMessage, ensureLeadChat, forwardMessages, leaveChat, markChatRead, messagesOf,
  patchChat, personName, proposalPreview, removeMember, retryMessage, searchMessages,
  sendMessage, setRole, toggleReaction, unreadCount, visibleChats, type ChatMessage, type Conversation,
} from '../../port/chat'

const props = defineProps<{ mode?: 'page' | 'drawer'; leadId?: string; leadTitle?: string }>()
const emit = defineEmits<{ open: [id: string] }>()
const route = useRoute()
const router = useRouter()
const draft = ref('')
const log = ref<HTMLElement | null>(null)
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
const searchOpen = ref(false)
const query = ref('')
const listQuery = ref('')
const filterAuthor = ref<ManagerId | ''>('')
const filterFrom = ref('')
const filterTo = ref('')
const filterFiles = ref(false)
const filterLead = ref('')
const groupOpen = ref(false)
const groupName = ref('')
const groupMembers = ref<ManagerId[]>(['cha'])
const lightbox = ref('')
const fileError = ref('')
const dropOver = ref(false)

const active = computed(() => chatById(props.leadId ? `lead-${props.leadId}` : chatState.activeId))
const rows = computed(() => active.value ? messagesOf(active.value.id) : [])
const chats = computed(() => {
  const q = listQuery.value.trim().toLowerCase()
  return visibleChats()
    .filter((item) => !q || item.title.toLowerCase().includes(q))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.id.localeCompare(a.id))
})
const hasThread = computed(() => props.mode === 'drawer' || typeof route.params.id === 'string')
const typingNames = computed(() => (chatState.typing[active.value?.id || ''] || []).map(personName).join(', '))
const replySource = computed(() => rows.value.find((item) => item.id === replyId.value))
const hits = computed(() => searchMessages(query.value, {
  author: filterAuthor.value,
  from: filterFrom.value,
  to: filterTo.value,
  files: filterFiles.value,
  lead: filterLead.value,
}, infoOpen.value ? undefined : (searchOpen.value && query.value.startsWith('/') ? undefined : undefined)))
const inChatHits = computed(() => active.value ? searchMessages(query.value, { author: filterAuthor.value, from: filterFrom.value, to: filterTo.value, files: filterFiles.value, lead: filterLead.value }, active.value.id) : [])
const mentionQuery = computed(() => {
  const match = draft.value.match(/(?:^|\s)@([^\n@]*)$/)
  return match ? match[1].trim().toLowerCase() : null
})
const mentionHits = computed(() => mentionQuery.value == null ? [] : managers.filter((person) => person.full.toLowerCase().includes(mentionQuery.value || '')).slice(0, 5))
const gallery = computed(() => rows.value.flatMap((item) => item.files.map((file) => ({ ...file, messageId: item.id }))))
const pinned = computed(() => rows.value.filter((item) => item.pinned && !item.deleted))
const firstUnread = computed(() => {
  const seen = active.value?.lastRead[ME] || ''
  return rows.value.find((item) => item.authorId !== ME && item.createdAt > seen)?.id || ''
})

function preview(chat: Conversation): string {
  const last = messagesOf(chat.id).filter((item) => !item.deleted).at(-1)
  if (!last) return 'Пока пусто'
  return last.text || last.files[0]?.name || 'Вложение'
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
function grouped(index: number): boolean {
  const current = rows.value[index]
  const prev = rows.value[index - 1]
  if (!prev || prev.authorId !== current.authorId || prev.deleted) return false
  return new Date(current.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60 * 1000
}
function chunks(text: string): Array<{ kind: 'text' | 'lead' | 'mention' | 'kp'; value: string }> {
  return text.split(/(#L-\d+|KP-\d+|@[А-ЯЁ][а-яё]+(?:\s[А-ЯЁ][а-яё]+)?)/g).filter(Boolean).map((value) => {
    if (value.startsWith('#L-')) return { kind: 'lead', value }
    if (value.startsWith('KP-')) return { kind: 'kp', value }
    if (value.startsWith('@')) return { kind: 'mention', value }
    return { kind: 'text', value }
  })
}
function deliveryLabel(message: ChatMessage): string {
  if (message.delivery === 'sending') return 'отправляется'
  if (message.delivery === 'sent') return 'отправлено'
  if (message.delivery === 'delivered') return 'доставлено'
  if (message.delivery === 'read') return 'прочитано'
  return 'не отправлено'
}
async function scrollTo(id?: string) {
  await nextTick()
  const node = id ? document.getElementById(`msg-${id}`) : log.value
  if (id && node) node.scrollIntoView({ block: 'center' })
  else if (log.value) log.value.scrollTop = log.value.scrollHeight
}
function choose(id: string) {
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
    searchOpen.value = false
    groupOpen.value = false
  }
}
function submit() {
  if (!active.value) return
  const text = draft.value
  const sent = sendMessage(active.value.id, text, { replyTo: replyId.value || undefined })
  if (!sent && text.trim().length > MAX_TEXT) fileError.value = `Не больше ${MAX_TEXT} символов`
  draft.value = ''
  replyId.value = ''
  void scrollTo()
}
function pickMention(name: string) {
  draft.value = draft.value.replace(/(?:^|\s)@[^\n]*$/, (full) => `${full.startsWith(' ') ? ' ' : ''}@${name} `)
}
function readFiles(list: FileList | File[]) {
  fileError.value = ''
  const files = [...list]
  for (const file of files) {
    if (file.size > MAX_FILE) {
      fileError.value = `${file.name}: файл больше 200 МБ`
      continue
    }
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' && file.type.startsWith('image/') ? reader.result : undefined
      if (active.value) sendMessage(active.value.id, file.name, { files: [{ id: `file-${Date.now()}`, name: file.name, mime: file.type || 'application/octet-stream', size: file.size, dataUrl }] }, false)
    }
    if (file.type.startsWith('image/') && file.size < 1_500_000) reader.readAsDataURL(file)
    else if (active.value) sendMessage(active.value.id, '', { files: [{ id: `file-${Date.now()}-${file.name}`, name: file.name, mime: file.type || 'application/octet-stream', size: file.size }] }, false)
  }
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
function openMessageMenu(event: MouseEvent) {
  const article = event.currentTarget instanceof HTMLElement ? event.currentTarget.closest('article') : null
  article?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: event.clientX, clientY: event.clientY }))
}
function like(message: ChatMessage) {
  if (message.deleted) return
  toggleReaction(message.id, '👍')
  popId.value = message.id
  window.setTimeout(() => {
    if (popId.value === message.id) popId.value = ''
  }, 280)
}
function onBubbleDown(event: MouseEvent) {
  if (event.detail > 1) event.preventDefault()
}
function toggleOne(id: string) {
  chatState.selected = chatState.selected.includes(id)
    ? chatState.selected.filter((item) => item !== id)
    : [...chatState.selected, id]
}
let selectAnchor = -1
function onBubbleClick(event: MouseEvent, message: ChatMessage, index: number) {
  if (event.detail > 1) return
  if (event.shiftKey && selectAnchor >= 0) {
    chatState.selectMode = true
    const start = Math.min(selectAnchor, index)
    const end = Math.max(selectAnchor, index)
    chatState.selected = rows.value.slice(start, end + 1).map((item) => item.id)
    return
  }
  if (event.metaKey || event.ctrlKey) {
    chatState.selectMode = true
    toggleOne(message.id)
    selectAnchor = index
    return
  }
  if (chatState.selectMode) {
    toggleOne(message.id)
    selectAnchor = index
  }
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
function onRole(id: ManagerId, event: Event) {
  const input = event.target
  if (!(input instanceof HTMLSelectElement) || !active.value) return
  const value = input.value
  if (value === 'admin' || value === 'member') setRole(active.value.id, id, value)
}
function onAddMember(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLSelectElement) || !active.value || !input.value) return
  addMember(active.value.id, input.value as ManagerId)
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

watch(active, (chat) => { if (chat) markChatRead(chat.id) })
function onWindowKey(event: KeyboardEvent) {
  if (event.key !== 'Escape' || contextMenu.open || !chatState.selectMode) return
  cancelSelect()
}
onMounted(() => {
  void scrollTo()
  window.addEventListener('keydown', onWindowKey)
})
onUnmounted(() => window.removeEventListener('keydown', onWindowKey))
</script>

<template>
  <div class="shell" :class="{ 'has-thread': hasThread, drawer: mode === 'drawer', over: dropOver }" @dragover.prevent="dropOver = true" @dragleave="dropOver = false" @drop.prevent="onDrop">
    <aside v-if="mode !== 'drawer'" class="list glass">
      <header>
        <b>Чаты</b>
        <button type="button" class="btn-ghost tiny" @click="groupOpen = true">Группа</button>
      </header>
      <input v-model="listQuery" class="field" placeholder="Поиск чатов" aria-label="Поиск чатов" />
      <button type="button" class="btn-ghost tiny" @click="searchOpen = true">Искать в сообщениях</button>
      <button v-for="chat in chats" :key="chat.id" type="button" class="row" :class="{ on: chat.id === active?.id }" @click="choose(chat.id)">
        <UserAvatar v-if="chat.kind === 'dm'" :id="chat.memberIds.find((id) => id !== ME) || ME" />
        <span v-else class="mark">{{ chat.title.slice(0, 1) }}</span>
        <span class="meta">
          <b>{{ chat.pinned ? '📌 ' : '' }}{{ chat.title }}</b>
          <small>{{ preview(chat) }}</small>
        </span>
        <i v-if="unreadCount(chat)">{{ unreadCount(chat) }}</i>
        <span v-if="chat.kind === 'dm'" class="presence" :class="{ on: (chat.memberIds.find((id) => id !== ME) === 'cha' || chat.memberIds.find((id) => id !== ME) === 'kol') }"></span>
      </button>
    </aside>

    <section v-if="active" class="main glass" :aria-label="active.title">
      <header class="bar">
        <button v-if="mode !== 'drawer'" type="button" class="back" @click="back">←</button>
        <div>
          <b>{{ active.title }}</b>
          <small>{{ typingNames ? `${typingNames} печатает…` : active.memberIds.map(personName).join(', ') }}</small>
        </div>
        <button v-if="devMode" type="button" class="btn-ghost tiny" :class="{ on: chatState.offline }" @click="chatState.offline = !chatState.offline">обрыв сети</button>
        <button type="button" class="btn-ghost tiny" @click="filesTab = !filesTab">{{ filesTab ? 'Лента' : 'Файлы' }}</button>
        <button type="button" class="btn-ghost tiny" @click="infoOpen = !infoOpen">Участники</button>
        <button type="button" class="btn-ghost tiny" @click="chatState.selectMode = !chatState.selectMode">Выбрать</button>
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
      <div v-else ref="log" class="log" role="log">
        <button v-if="firstUnread" type="button" class="jump" @click="scrollTo(firstUnread)">К непрочитанным</button>
        <template v-for="(message, index) in rows" :key="message.id">
          <p v-if="showDay(index)" class="day">{{ day(message.createdAt) }}</p>
          <p v-if="message.id === firstUnread" class="unread">Непрочитанные</p>
          <article
            :id="`msg-${message.id}`"
            class="bubble"
            :class="{ mine: message.authorId === ME, group: grouped(index) }"
            data-ctx="message"
            :data-ctx-id="message.id"
            @mousedown="onBubbleDown"
            @click="onBubbleClick($event, message, index)"
            @dblclick.prevent="like(message)"
          >
            <label v-if="chatState.selectMode" class="check" @click.stop><input type="checkbox" :checked="chatState.selected.includes(message.id)" @change="chatState.selected = chatState.selected.includes(message.id) ? chatState.selected.filter((id) => id !== message.id) : [...chatState.selected, message.id]" /></label>
            <UserAvatar v-if="!grouped(index)" :id="message.authorId" />
            <div>
              <header v-if="!grouped(index)">
                <b>{{ personName(message.authorId) }}</b>
                <time>{{ clock(message.createdAt) }}</time>
              </header>
              <button v-if="message.replyTo" type="button" class="quote" @click="scrollTo(message.replyTo)">{{ rows.find((item) => item.id === message.replyTo)?.text || 'Сообщение' }}</button>
              <p v-if="message.forwardedFrom" class="fwd">Переслано от {{ message.forwardedFrom.name }}</p>
              <p v-if="message.deleted" class="stub">Сообщение удалено</p>
              <p v-else>
                <template v-for="(part, partIndex) in chunks(message.text)" :key="partIndex">
                  <button v-if="part.kind === 'lead'" type="button" class="chip" @click="openLead(part.value.slice(1))">{{ part.value }}</button>
                  <button v-else-if="part.kind === 'kp'" type="button" class="chip" @click="router.push('/proposals')">{{ part.value }}</button>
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
              <div class="files">
                <button v-for="file in message.files" :key="file.id" type="button" @click="file.dataUrl ? lightbox = file.dataUrl : undefined">
                  <img v-if="file.dataUrl" :src="file.dataUrl" alt="" />
                  <span>{{ file.name }} · {{ sizeLabel(file.size) }}</span>
                </button>
              </div>
              <div v-if="thumb(message)" class="reactions">
                <span class="like" :class="{ pop: popId === message.id }" :title="thumb(message)?.userIds.map(personName).join(', ')">👍 {{ thumb(message)?.userIds.length }}</span>
              </div>
              <p v-if="message.authorId === ME" class="state">{{ deliveryLabel(message) }} <button v-if="message.delivery === 'failed'" type="button" @click="retryMessage(message.id)">Повторить</button></p>
              <button v-if="!message.deleted" type="button" class="more" aria-label="Действия" @click.stop="openMessageMenu($event)">⋯</button>
            </div>
          </article>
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
        <textarea v-model="draft" :maxlength="MAX_TEXT" rows="2" placeholder="Сообщение, @коллега, #L-2401. Enter — отправить" aria-label="Сообщение" @keydown="onKey" @paste="onPaste"></textarea>
        <div class="composer-tools">
          <label class="btn-ghost tiny">Файл<input type="file" multiple hidden @change="onFileInput" /></label>
          <button class="btn-primary" type="submit">Отправить</button>
          <button v-if="chatState.selectMode" type="button" class="btn-ghost" @click="forwardOpen = true">Переслать выбранные</button>
        </div>
      </form>
    </section>

    <aside v-if="infoOpen && active" class="info glass">
      <header><b>{{ active.title }}</b><button type="button" @click="infoOpen = false">×</button></header>
      <label>Название<input v-model="active.title" class="field" @change="patchChat(active.id, { title: active.title })" /></label>
      <p class="label">Участники</p>
      <div v-for="id in active.memberIds" :key="id" class="member">
        <UserAvatar :id="id" />
        <span>{{ personName(id) }}</span>
        <select v-if="active.kind === 'group' && active.roles[ME] === 'owner' && id !== ME" :value="active.roles[id] || 'member'" @change="onRole(id, $event)">
          <option value="admin">админ</option>
          <option value="member">участник</option>
        </select>
        <button v-if="active.kind === 'group' && id !== ME && active.roles[ME] !== 'member'" type="button" @click="removeMember(active.id, id)">убрать</button>
      </div>
      <label v-if="active.kind === 'group'">Добавить
        <select class="field" @change="onAddMember">
          <option value="">выбрать</option>
          <option v-for="person in managers" :key="person.id" :value="person.id">{{ person.full }}</option>
        </select>
      </label>
      <p class="label">Закреплённые</p>
      <button v-for="item in pinned" :key="item.id" type="button" class="pin" @click="scrollTo(item.id)">{{ item.text }}</button>
      <div class="stack">
        <button type="button" @click="patchChat(active.id, { muted: !active.muted })">{{ active.muted ? 'Снять мут' : 'Без звука' }}</button>
        <button type="button" @click="patchChat(active.id, { pinned: !active.pinned })">{{ active.pinned ? 'Открепить чат' : 'Закрепить чат' }}</button>
        <button v-if="active.kind === 'group'" type="button" @click="patchChat(active.id, { archived: !active.archived })">{{ active.archived ? 'Вернуть' : 'В архив' }}</button>
        <button v-if="active.kind === 'group' && active.roles[ME] !== 'owner'" type="button" @click="leaveChat(active.id)">Выйти из группы</button>
        <button v-if="active.roles[ME] === 'owner'" type="button" @click="deleteChat(active.id); infoOpen = false">Удалить группу</button>
      </div>
    </aside>

    <div v-if="searchOpen" class="modal" @click.self="searchOpen = false">
      <div class="dialog" role="dialog" aria-label="Поиск">
        <h2>Поиск</h2>
        <input v-model="query" class="field" placeholder="Текст" aria-label="Запрос" />
        <div class="filters">
          <select v-model="filterAuthor" class="field" aria-label="Автор"><option value="">Все</option><option v-for="person in managers" :key="person.id" :value="person.id">{{ person.full }}</option></select>
          <input v-model="filterFrom" class="field" type="date" aria-label="С даты" />
          <input v-model="filterTo" class="field" type="date" aria-label="По дату" />
          <label><input v-model="filterFiles" type="checkbox" /> с файлами</label>
          <input v-model="filterLead" class="field" placeholder="Лид L-2401" aria-label="Лид" />
        </div>
        <button v-for="item in (query || filterAuthor || filterFiles || filterLead ? hits : inChatHits)" :key="item.id" type="button" class="hit" @click="choose(item.chatId); searchOpen = false; scrollTo(item.id)">
          <b>{{ chatById(item.chatId)?.title }}</b>
          <span>{{ item.text }}</span>
        </button>
        <button type="button" class="btn-ghost" @click="searchOpen = false">Закрыть</button>
      </div>
    </div>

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

    <div v-if="groupOpen" class="modal" @click.self="groupOpen = false">
      <div class="dialog" role="dialog" aria-label="Новая группа">
        <h2>Новая группа</h2>
        <input v-model="groupName" class="field" placeholder="Название" aria-label="Название группы" />
        <label v-for="person in managers.filter((item) => item.id !== ME)" :key="person.id"><input type="checkbox" :checked="groupMembers.includes(person.id)" @change="toggleMember(person.id)" /> {{ person.full }}</label>
        <button type="button" class="btn-primary" @click="makeGroup">Создать</button>
        <button type="button" class="btn-ghost" @click="groupOpen = false">Отмена</button>
      </div>
    </div>

    <div v-if="lightbox" class="modal" @click="lightbox = ''">
      <img :src="lightbox" alt="Просмотр" class="light" />
    </div>
    <p v-if="dropOver" class="drop">Отпустите файлы</p>
  </div>
</template>

<style scoped>
.shell { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 12px; min-height: calc(100vh - 180px); position: relative; }
.shell.drawer { grid-template-columns: 1fr; min-height: 70vh; width: min(440px, 100%); }
.list, .main, .info { border-radius: 24px; padding: 12px; min-height: 0; display: flex; flex-direction: column; gap: 8px; }
.list header, .bar, .composer-tools, .filters, .member, .stack { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.list header, .bar { justify-content: space-between; }
.row, .hit, .pin { display: flex; gap: 8px; align-items: center; width: 100%; text-align: left; border: 0; background: transparent; color: inherit; border-radius: 14px; padding: 8px; }
.row.on { background: color-mix(in srgb, var(--accent) 14%, transparent); }
.meta { min-width: 0; display: flex; flex-direction: column; }
.meta small, .bar small, .empty, .state, .stub { color: var(--muted); }
.meta small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 180px; }
.row i { margin-left: auto; min-width: 18px; height: 18px; border-radius: 99px; background: #2c6eaf; color: white; font-style: normal; font-size: 11px; display: grid; place-items: center; }
.presence { width: 8px; height: 8px; border-radius: 50%; background: #b7b7b7; }
.presence.on { background: #1f9d55; }
.mark { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: #d9e7f8; color: #1a4e86; font-weight: 800; }
.main { min-width: 0; }
.log { flex: 1; overflow: auto; display: flex; flex-direction: column; gap: 8px; padding-bottom: 8px; }
.day, .unread, .jump { align-self: center; font-size: 12px; color: var(--muted); border: 0; background: color-mix(in srgb, var(--lead-bg) 80%, transparent); border-radius: 99px; padding: 2px 8px; }
.bubble { display: flex; gap: 8px; max-width: min(560px, 92%); position: relative; }
.bubble.mine { align-self: flex-end; flex-direction: row-reverse; }
.bubble.group { margin-top: -4px; }
.bubble > div { background: color-mix(in srgb, var(--field) 88%, white); border: 1px solid var(--hairline); border-radius: 16px 16px 16px 6px; padding: 8px 10px; }
.bubble.mine > div { background: color-mix(in srgb, #2c6eaf 16%, white); border-radius: 16px 16px 6px 16px; }
.bubble header { display: flex; gap: 8px; align-items: baseline; }
.bubble time, .fwd, .quote { color: var(--muted); font-size: 12px; }
.bubble p { margin: 0; white-space: pre-wrap; }
.chip, mark { background: transparent; color: #2c6eaf; font-weight: 750; border: 0; padding: 0; }
.card { display: flex; flex-direction: column; margin-top: 6px; border-radius: 12px; border: 1px solid var(--line); background: var(--lead-bg); padding: 8px; text-align: left; }
.reactions, .tools, .files { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 4px; }
.like { display: inline-flex; border: 1px solid var(--line); background: var(--lead-bg); border-radius: 99px; padding: 2px 8px; font-weight: 700; }
.like.pop { animation: like-pop 0.28s ease-out; }
@keyframes like-pop { 40% { transform: scale(1.35); } }
.files button { border: 1px solid var(--line); background: var(--lead-bg); border-radius: 99px; padding: 2px 6px; }
.select-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; border-radius: 18px; padding: 10px; }
.danger { color: #9a3d3d; }
@media (prefers-reduced-motion: reduce) { .like.pop { animation: none; } }
.files img, .gallery img { width: 120px; height: 80px; object-fit: cover; border-radius: 8px; }
.more { position: absolute; right: 6px; top: 2px; border: 0; background: transparent; color: var(--muted); }
.composer { border-top: 1px solid var(--hairline); padding-top: 8px; display: flex; flex-direction: column; gap: 6px; }
textarea, .field { width: 100%; border-radius: 14px; border: 1px solid var(--line); background: var(--field); color: inherit; padding: 8px 10px; font: inherit; }
.composer-tools { justify-content: flex-end; }
.info { position: absolute; right: 0; top: 0; bottom: 0; width: min(320px, 100%); z-index: 2; overflow: auto; }
.modal { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; background: color-mix(in srgb, var(--bg-1) 28%, transparent); padding: 16px; }
.dialog { width: min(460px, 100%); background: var(--lead-bg); color: var(--ink); border-radius: 20px; padding: 16px; display: flex; flex-direction: column; gap: 8px; border: 1px solid var(--lead-line); }
.light { max-width: min(90vw, 800px); max-height: 80vh; border-radius: 12px; }
.warn { color: #9a3d3d; }
.drop { position: absolute; inset: 12px; display: grid; place-items: center; border: 2px dashed #2c6eaf; border-radius: 20px; background: color-mix(in srgb, white 70%, transparent); }
.tiny { padding: 4px 8px; }
.back { display: none; border: 0; background: transparent; font-size: 18px; }
.gallery { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; overflow: auto; }
.file { border: 1px solid var(--line); background: var(--field); border-radius: 12px; padding: 8px; text-align: left; }
@media (max-width: 860px) {
  .shell { grid-template-columns: 1fr; min-height: calc(100vh - 150px); }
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
</style>
