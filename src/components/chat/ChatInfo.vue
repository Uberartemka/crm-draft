<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useOverlay } from '../../composables/overlay'
import Icon from '../Icon.vue'
import UserAvatar from '../UserAvatar.vue'
import FilePreview from './FilePreview.vue'
import { managers, type ManagerId } from '../../data/mock'
import { ME, messagesOf, personName, type ChatFile, type Conversation } from '../../port/chat'

const props = defineProps<{ chat: Conversation }>()
useOverlay(() => true)
const emit = defineEmits<{
  close: []
  write: []
  search: []
  mute: []
  dm: [id: ManagerId]
  invited: [id: string]
  left: []
  open: [url: string]
}>()

const media = ref<'home' | 'photo' | 'video' | 'file' | 'link'>('home')
const inviting = ref(false)
const confirmLeave = ref(false)
const inviteQuery = ref('')
const shared = ref('')

const directory: Record<ManagerId, { dept: string; phone: string; email: string; user: string }> = {
  kol: { dept: 'Продажи', phone: '+7 900 000-01-01', email: 'a.sokolov@example.ru', user: 'sokolov' },
  dun: { dept: 'Склад', phone: '+7 900 000-01-02', email: 'd.lebedev@example.ru', user: 'lebedev' },
  par: { dept: 'Продажи', phone: '+7 900 000-01-03', email: 's.nikitin@example.ru', user: 'nikitin' },
  cha: { dept: 'Сопровождение', phone: '+7 900 000-01-04', email: 'o.morozova@example.ru', user: 'morozova' },
}

const peerId = computed(() => props.chat.kind === 'dm' ? props.chat.memberIds.find((id) => id !== ME) : undefined)
const card = computed(() => peerId.value ? directory[peerId.value] : undefined)
const isDm = computed(() => props.chat.kind === 'dm')
const rows = computed(() => messagesOf(props.chat.id).filter((item) => !item.deleted))

function plural(n: number, one: string, few: string, many: string): string {
  const n10 = n % 10
  const n100 = n % 100
  const word = n10 === 1 && n100 !== 11 ? one : n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14) ? few : many
  return `${n} ${word}`
}

const countLine = computed(() => plural(props.chat.memberIds.length, 'участник', 'участника', 'участников'))

const status = computed(() => {
  if (!isDm.value) return countLine.value
  const peer = peerId.value
  const last = [...rows.value].reverse().find((item) => item.authorId === peer)
  if (!last || !peer) return 'в сети недавно'
  const date = new Date(last.createdAt)
  const time = date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
  const verb = peer === 'cha' ? 'была' : 'был'
  const today = date.toDateString() === new Date().toDateString()
  return today ? `${verb} сегодня в ${time}` : `${verb} ${date.toLocaleDateString('ru-RU')} в ${time}`
})

interface StoredFile extends ChatFile {
  at: string
  authorId: ManagerId
  messageId: string
}

const files = computed(() => rows.value.flatMap((item) => item.files.map((file) => ({ ...file, at: item.createdAt, authorId: item.authorId, messageId: item.id }))))
const photos = computed(() => files.value.filter((file) => file.mime.startsWith('image/')).reverse())
const videos = computed(() => files.value.filter((file) => file.mime.startsWith('video/')).reverse())
const docs = computed(() => files.value.filter((file) => !file.mime.startsWith('image/') && !file.mime.startsWith('video/')).reverse())
const links = computed(() => rows.value.flatMap((item) => {
  const found = item.text.match(/https?:\/\/\S+/g) || []
  return found.map((url) => ({ url, at: item.createdAt, authorId: item.authorId, id: `${item.id}-${url}` }))
}).reverse())

const mediaRows = computed(() => [
  { id: 'photo' as const, icon: 'clip' as const, label: plural(photos.value.length, 'фото', 'фото', 'фото'), count: photos.value.length },
  { id: 'video' as const, icon: 'play' as const, label: plural(videos.value.length, 'видео', 'видео', 'видео'), count: videos.value.length },
  { id: 'file' as const, icon: 'file' as const, label: plural(docs.value.length, 'файл', 'файла', 'файлов'), count: docs.value.length },
  { id: 'link' as const, icon: 'arrow' as const, label: plural(links.value.length, 'ссылка', 'ссылки', 'ссылок'), count: links.value.length },
].filter((row) => row.count > 0))

const invitees = computed(() => {
  const q = inviteQuery.value.trim().toLowerCase()
  return managers.filter((person) => person.id !== ME && !props.chat.memberIds.includes(person.id) && (!q || person.full.toLowerCase().includes(q) || person.role.toLowerCase().includes(q)))
})

function clock(value: string): string {
  return new Date(value).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function openLink(url: string) {
  window.open(url, '_blank', 'noopener')
}
function openFile(file: StoredFile) {
  if (file.dataUrl) {
    const link = document.createElement('a')
    link.href = file.dataUrl
    link.download = file.name
    link.click()
    return
  }
  shared.value = file.name
}

function shareContact() {
  const who = card.value
  const text = who ? `${props.chat.title}\n${who.phone}\n${who.email}` : props.chat.title
  void navigator.clipboard?.writeText(text)
  shared.value = 'Контакт скопирован'
}

function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (confirmLeave.value) {
    confirmLeave.value = false
    event.stopImmediatePropagation()
    return
  }
  if (inviting.value || media.value !== 'home') {
    inviting.value = false
    media.value = 'home'
    event.stopImmediatePropagation()
    return
  }
  event.stopImmediatePropagation()
  emit('close')
}

onMounted(() => window.addEventListener('keydown', onKey, true))
onUnmounted(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <aside class="panel glass" role="dialog" aria-label="О чате" @click.stop>
      <template v-if="media === 'home' && !inviting">
        <div class="hero">
          <UserAvatar v-if="peerId" :id="peerId" :size="80" />
          <span v-else class="mark">{{ chat.title.slice(0, 1) }}</span>
          <b>{{ chat.title }}</b>
          <small>{{ status }}</small>
        </div>
        <div class="tiles">
          <button v-if="isDm" type="button" class="tile" @click="emit('write')"><Icon name="chat" />Написать</button>
          <button v-else type="button" class="tile" @click="inviting = true"><Icon name="users" />Пригласить</button>
          <button type="button" class="tile" @click="emit('mute')"><Icon name="bell" />{{ chat.muted ? 'Звук' : 'Без звука' }}</button>
          <button type="button" class="tile" @click="emit('search')"><Icon name="search" />Ещё</button>
        </div>
        <dl class="facts">
          <template v-if="card">
            <div><dt>Должность</dt><dd>{{ managers.find((item) => item.id === peerId)?.role }}</dd></div>
            <div><dt>Отдел</dt><dd>{{ card.dept }}</dd></div>
            <div><dt>Мобильный</dt><dd>{{ card.phone }}</dd></div>
            <div><dt>Почта</dt><dd>{{ card.email }}</dd></div>
            <div><dt>Имя</dt><dd>@{{ card.user }}</dd></div>
          </template>
          <div v-else><dt>Описание</dt><dd>Учебный чат «{{ chat.title }}». Имена и цифры вымышлены.</dd></div>
        </dl>
        <div class="band"></div>
        <p v-if="mediaRows.length === 0" class="empty">Общих фото и файлов пока нет</p>
        <button v-for="row in mediaRows" :key="row.id" type="button" class="line" @click="media = row.id">
          <Icon :name="row.icon" />
          <span>{{ row.label }}</span>
        </button>
        <div class="band"></div>
        <template v-if="isDm">
          <button type="button" class="line" @click="shareContact"><Icon name="user" /><span>Поделиться контактом</span></button>
          <p v-if="shared" class="empty">{{ shared }}</p>
        </template>
        <template v-else>
          <button type="button" class="line" @click="inviting = true"><Icon name="users" /><span>Пригласить</span></button>
          <button v-for="id in chat.memberIds" :key="id" type="button" class="line person" @click="id !== ME && emit('dm', id)">
            <UserAvatar :id="id" :size="28" />
            <span>{{ personName(id) }}<small v-if="id === ME"> вы</small></span>
          </button>
          <button v-if="!confirmLeave" type="button" class="line danger" @click="confirmLeave = true"><Icon name="arrow" /><span>Покинуть чат</span></button>
          <div v-else class="confirm">
            <p>Покинуть чат? История для остальных сохранится.</p>
            <button type="button" class="btn-primary" @click="emit('left')">Покинуть</button>
            <button type="button" class="btn-ghost" @click="confirmLeave = false">Остаться</button>
          </div>
        </template>
      </template>

      <template v-else-if="inviting">
        <button type="button" class="back" @click="inviting = false">← Назад</button>
        <h2>Пригласить</h2>
        <input v-model="inviteQuery" class="field" placeholder="Поиск сотрудника" aria-label="Поиск сотрудника" />
        <button v-for="person in invitees" :key="person.id" type="button" class="line person" @click="emit('invited', person.id)">
          <UserAvatar :id="person.id" :size="28" />
          <span>{{ person.full }}<small>{{ person.role }}</small></span>
        </button>
        <p v-if="invitees.length === 0" class="empty">Некого добавить</p>
      </template>

      <template v-else>
        <button type="button" class="back" @click="media = 'home'">← Назад</button>
        <h2>{{ media === 'photo' ? 'Фото' : media === 'video' ? 'Видео' : media === 'file' ? 'Файлы' : 'Ссылки' }}</h2>
        <div v-if="media === 'photo'" class="grid">
          <button v-for="file in photos" :key="file.id" type="button" @click="file.dataUrl && emit('open', file.dataUrl)">
            <img v-if="file.dataUrl" :src="file.dataUrl" alt="" />
          </button>
        </div>
        <p v-if="media === 'video'" class="empty">Видео в этом чате нет</p>
        <div v-if="media === 'file'" class="stack">
          <article v-for="file in docs" :key="file.id">
            <FilePreview :file="file" @open="emit('open', $event)" />
            <small>{{ personName(file.authorId) }} · {{ clock(file.at) }}</small>
            <button type="button" class="btn-ghost tiny" @click="openFile(file)">Открыть</button>
          </article>
        </div>
        <button v-for="link in links" v-show="media === 'link'" :key="link.id" type="button" class="line" @click="openLink(link.url)">
          <span>{{ link.url }}</span>
        </button>
      </template>
      <p v-if="shared && shared.startsWith('data:')" class="sr">{{ shared }}</p>
    </aside>
  </div>
</template>

<style scoped>
.backdrop { position: fixed; inset: 0; z-index: 40; background: transparent; }
.panel {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(390px, 100%);
  overflow: auto;
  padding: 28px 18px 36px;
  border-radius: 28px 0 0 28px;
  animation: slide-in 260ms cubic-bezier(0.22, 1, 0.36, 1);
}
.hero { display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; margin-bottom: 18px; }
.hero b { font-size: 20px; font-weight: 650; }
.hero small, .empty, .line small, article small { color: var(--muted); }
.mark { width: 80px; height: 80px; border-radius: 50%; display: grid; place-items: center; background: #d9e7f8; color: #1a4e86; font-weight: 800; font-size: 28px; }
.tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 18px; }
.tile {
  border: 1px solid var(--hairline);
  background: color-mix(in srgb, var(--lead-bg) 55%, transparent);
  border-radius: 16px;
  min-height: 64px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 650;
}
.tile :deep(svg) { width: 18px; height: 18px; }
.facts { display: flex; flex-direction: column; gap: 12px; margin: 0 0 8px; }
.facts div { display: flex; flex-direction: column; gap: 2px; }
.facts dt { color: var(--muted); font-size: 12px; }
.facts dd { margin: 0; font-weight: 650; }
.band { height: 8px; margin: 14px -18px; background: color-mix(in srgb, var(--ink) 6%, transparent); }
.line {
  width: 100%;
  min-height: 40px;
  display: flex;
  align-items: center;
  gap: 12px;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  padding: 4px 0;
  font-weight: 650;
}
.line :deep(svg) { width: 18px; height: 18px; flex: 0 0 auto; }
.line.person span { display: flex; flex-direction: column; }
.line.person small { font-weight: 500; }
.danger { color: #9a3d3d; }
.confirm { display: flex; flex-direction: column; gap: 8px; padding: 8px 0 12px; }
.back { border: 0; background: transparent; color: var(--accent); font-weight: 700; margin-bottom: 8px; }
h2 { margin: 0 0 10px; font-size: 18px; }
.field { width: 100%; border-radius: 14px; border: 1px solid var(--line); background: var(--field); color: inherit; padding: 8px 10px; font: inherit; margin-bottom: 8px; }
.grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
.grid img, .grid button { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 8px; border: 0; padding: 0; background: var(--field); }
.stack { display: flex; flex-direction: column; gap: 12px; }
.stack article { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
.empty { font-size: 13px; }
.sr { display: none; }
@keyframes slide-in { from { transform: translateX(28px); } }
@media (prefers-reduced-motion: reduce) { .panel { animation: none; } }
</style>
