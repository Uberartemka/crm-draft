<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, nextTick, ref } from 'vue'
import { useRouter } from 'vue-router'
import CountUp from '../components/CountUp.vue'
import { formatRub, formatScore } from '../data/format'
import { calls, profile } from '../data/mock'
import { mockOrders } from '../data/orders'
import { crm, noticeVisible, setSetting, type Settings } from '../data/store'
import { logout, session } from '../port/session'
import { clearAvatar, saveAvatar } from '../data/avatar'
import UserAvatar from '../components/UserAvatar.vue'
import { applyTheme, mode, modes } from '../theme'

const mine = computed(() => crm.deals.filter((deal) => deal.managerId === profile.id))
const myCalls = computed(() => calls.filter((call) => call.managerId === profile.id && !call.missed))
const revenue = computed(() => mine.value.reduce((sum, deal) => sum + deal.sum, 0))
const newMoney = computed(() => {
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth() + 1
  return mine.value.reduce((sum, deal) => {
    const [createdYear, createdMonth] = deal.createdAt.split('-').map(Number)
    if (createdYear !== year || createdMonth !== month) return sum
    return sum + deal.sum
  }, 0)
})
/** Демо-константа. Реальный процент придёт из 1С, расчёта здесь нет. */
const marginPct: number | null = 20
const orderCount = mockOrders.length
const avg = computed(() => {
  if (!myCalls.value.length) return 0
  return myCalls.value.reduce((sum, call) => sum + call.score, 0) / myCalls.value.length
})
const unread = computed(() => crm.notices.filter((item) => noticeVisible(item) && !item.read).length)
const router = useRouter()

async function signOut() {
  await logout()
  await router.push('/login')
}

const cropUrl = ref('')
const zoom = ref(1)
const avatarError = ref('')
const cropper = ref<HTMLCanvasElement | null>(null)
let sourceImage: HTMLImageElement | null = null

function readAvatar(file: File) {
  avatarError.value = ''
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    avatarError.value = 'Нужен JPG, PNG или WebP'
    return
  }
  if (file.size > 5 * 1024 * 1024) {
    avatarError.value = 'Файл больше 5 МБ'
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    const image = new Image()
    image.onload = () => {
      sourceImage = image
      cropUrl.value = String(reader.result)
      void nextTick(() => drawCrop())
    }
    image.src = String(reader.result)
  }
  reader.readAsDataURL(file)
}

function onAvatarFile(event: Event) {
  const input = event.target
  if (input instanceof HTMLInputElement && input.files?.[0]) readAvatar(input.files[0])
}

function onAvatarDrop(event: DragEvent) {
  const file = event.dataTransfer?.files?.[0]
  if (file) readAvatar(file)
}

function drawCrop() {
  const canvas = cropper.value
  const image = sourceImage
  if (!canvas || !image) return
  const size = 240
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, size, size)
  ctx.save()
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
  ctx.clip()
  const scale = Math.max(size / image.width, size / image.height) * zoom.value
  const width = image.width * scale
  const height = image.height * scale
  ctx.drawImage(image, (size - width) / 2, (size - height) / 2, width, height)
  ctx.restore()
}

function saveCrop() {
  const canvas = cropper.value
  if (!canvas) return
  saveAvatar('kol', canvas.toDataURL('image/jpeg', 0.9))
  cropUrl.value = ''
  sourceImage = null
}

function cancelCrop() {
  cropUrl.value = ''
  sourceImage = null
}

const toggles: Array<{ key: keyof Settings; label: string; hint: string }> = [
  { key: 'lead', label: 'Новые лиды', hint: 'показывать в колокольчике' },
  { key: 'missed', label: 'Пропущенные звонки', hint: 'Tele2, демо-журнал' },
  { key: 'task', label: 'Задачи на сегодня', hint: 'срок и следующий шаг' },
  { key: 'analysis', label: 'Готовый разбор', hint: 'когда оценка уже есть' },
]
</script>

<template>
  <motion.div
    class="view"
    :initial="{ opacity: 0, y: 12 }"
    :animate="{ opacity: 1, y: 0 }"
    :exit="{ opacity: 0, y: -8 }"
    :transition="{ duration: 0.28 }"
  >
    <header class="page-head">
      <div>
        <h1>Личный кабинет</h1>
        <p class="note">Профиль менеджера, свои сделки и живые настройки. Тема запоминается в браузере.</p>
      </div>
    </header>

    <div class="top">
      <section class="glass profile">
        <UserAvatar id="kol" :size="64" />
        <div>
          <h2>{{ session.demo ? (session.demoEmail || 'Демо') : profile.full }}</h2>
          <p>{{ session.demo ? 'демо' : profile.role }}</p>
          <p class="note">{{ session.demo ? (session.demoEmail || 'без почты') : profile.email }} · {{ profile.phone }}</p>
        </div>
        <button type="button" class="leave" @click="signOut">Выйти</button>
        <div class="avatar-box" @dragover.prevent @drop.prevent="onAvatarDrop">
          <p>Фото профиля</p>
          <label class="btn-ghost">Загрузить<input type="file" accept="image/jpeg,image/png,image/webp" hidden @change="onAvatarFile" /></label>
          <button type="button" class="btn-ghost" @click="clearAvatar('kol')">Удалить фото</button>
          <p v-if="avatarError" class="warn">{{ avatarError }}</p>
          <div v-if="cropUrl" class="crop">
            <canvas ref="cropper" width="240" height="240"></canvas>
            <label>Масштаб <input v-model.number="zoom" type="range" min="1" max="2.4" step="0.05" @input="drawCrop" /></label>
            <button type="button" class="btn-primary" @click="saveCrop">Сохранить</button>
            <button type="button" class="btn-ghost" @click="cancelCrop">Отмена</button>
          </div>
        </div>
      </section>
      <div class="stats">
        <article class="glass kpi"><p>Мои сделки</p><b><CountUp :value="mine.length" /></b></article>
        <article class="glass kpi"><p>Мои звонки</p><b><CountUp :value="myCalls.length" /></b></article>
        <article class="glass kpi"><p>Оценка</p><b>{{ formatScore(avg) }}</b></article>
      </div>
      <section class="deal-metrics">
        <article class="solid kpi">
          <p>Сумма сделок</p>
          <b>{{ formatRub(revenue) }}</b>
        </article>
        <div class="metrics">
          <article class="glass kpi">
            <p>Новые деньги</p>
            <b>{{ formatRub(newMoney) }}</b>
          </article>
          <article class="glass kpi">
            <p>Средняя маржинальность</p>
            <b>{{ marginPct == null ? '—' : `${marginPct}%` }}</b>
            <small>демо, данные из 1С позже</small>
          </article>
          <article class="glass kpi">
            <p>Количество заказов</p>
            <b><CountUp :value="orderCount" /></b>
          </article>
        </div>
      </section>
    </div>

    <div class="split">
      <section class="glass panel">
        <h2>Мои лиды</h2>
        <ul>
          <li v-for="deal in mine" :key="deal.id">
            <span>{{ deal.company }}</span>
            <b>{{ formatRub(deal.sum) }}</b>
          </li>
        </ul>
      </section>
      <section class="glass panel">
        <h2>Мои звонки</h2>
        <ul>
          <li v-for="call in myCalls" :key="call.id">
            <span>{{ call.company }}</span>
            <b>{{ formatScore(call.score) }}</b>
          </li>
        </ul>
      </section>
    </div>

    <div class="split">
      <section class="glass panel">
        <h2>Тема</h2>
        <p class="note">Светлая или ночная. Акцент один — лес, он перекрашивает кнопки, графики и карточку.</p>
        <div class="choices">
          <button
            v-for="item in modes"
            :key="item.id"
            type="button"
            class="choice"
            :class="{ on: mode === item.id }"
            @click="applyTheme(item.id)"
          >
            <b>{{ item.name }}</b>
            <small>{{ item.hint }}</small>
          </button>
        </div>
      </section>
      <section class="glass panel">
        <h2>Уведомления</h2>
        <p class="note">Сейчас непрочитанных в колокольчике: {{ unread }}.</p>
        <ul class="toggles">
          <li v-for="item in toggles" :key="item.key">
            <span>
              <b>{{ item.label }}</b>
              <small>{{ item.hint }}</small>
            </span>
            <button
              type="button"
              class="switch"
              role="switch"
              :aria-checked="crm.settings[item.key]"
              :class="{ on: crm.settings[item.key] }"
              :aria-label="item.label"
              @click="setSetting(item.key, !crm.settings[item.key])"
            >
              <span></span>
            </button>
          </li>
        </ul>
      </section>
    </div>
  </motion.div>
</template>

<style scoped>
.top, .split, .stats { display: grid; gap: 14px; }
.top { grid-template-columns: 0.9fr 1.4fr; margin-bottom: 14px; }
.stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.deal-metrics {
  grid-column: 1 / -1;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.kpi small { display: block; margin-top: 6px; font-size: 12px; }
.split { grid-template-columns: 1fr 1fr; margin-bottom: 14px; }
.profile, .panel, .kpi { padding: 16px; border-radius: 26px; }
.profile { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; }
.avatar-box { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; width: 100%; }
.crop { display: flex; flex-direction: column; gap: 8px; }
.crop canvas { width: 160px; height: 160px; border-radius: 50%; background: var(--field); }
.warn { color: #9a3d3d; width: 100%; }
.leave {
  margin-left: auto;
  flex: 0 0 auto;
  border: 1px solid var(--line);
  background: color-mix(in srgb, var(--field) 82%, transparent);
  color: var(--ink);
  border-radius: 999px;
  padding: 10px 18px;
  font-weight: 700;
  backdrop-filter: blur(10px);
}
.ava { width: 64px; height: 64px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 20px; }
h2 { font-weight: 700; }
.kpi p { color: var(--muted); font-size: 13px; }
.solid.kpi p { color: color-mix(in srgb, var(--solid-ink) 75%, transparent); }
.kpi b { display: block; margin-top: 8px; font-size: 26px; letter-spacing: -0.03em; }
ul { list-style: none; margin: 10px 0 0; padding: 0; }
li { display: flex; justify-content: space-between; gap: 10px; padding: 8px 0; border-top: 1px solid var(--hairline); }
.choices, .swatches { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
.choice, .swatch {
  text-align: left;
  border-radius: 16px;
  border: 1px solid var(--line);
  background: var(--field);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.choice.on, .swatch.on { outline: 2px solid var(--accent); }
.swatch i { width: 18px; height: 18px; border-radius: 50%; }
small { color: var(--muted); }
.toggles li { align-items: center; }
.toggles b, .toggles small { display: block; }
@media (max-width: 1100px) {
  .top, .split, .stats, .metrics { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 720px) {
  .metrics { grid-template-columns: 1fr; }
  .profile { flex-wrap: wrap; }
  .leave { margin-left: 0; }
}
</style>
