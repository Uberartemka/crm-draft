<script setup lang="ts">
import { motion } from 'motion-v'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import CountUp from '../components/CountUp.vue'
import { formatRub, formatScore } from '../data/format'
import { calls, managerTone, profile } from '../data/mock'
import { crm, noticeVisible, setSetting, type Settings } from '../data/store'
import { logout, session } from '../port/session'
import { accent, accents, applyTheme, mode, modes } from '../theme'

const mine = computed(() => crm.deals.filter((deal) => deal.managerId === profile.id))
const myCalls = computed(() => calls.filter((call) => call.managerId === profile.id && !call.missed))
const revenue = computed(() => mine.value.reduce((sum, deal) => sum + deal.sum, 0))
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
        <span class="ava" :style="{ background: managerTone.kol.bg, color: managerTone.kol.fg }">{{ session.demo ? (session.demoEmail || 'ДЕ').slice(0, 2).toUpperCase() : profile.initials }}</span>
        <div>
          <h2>{{ session.demo ? (session.demoEmail || 'Демо') : profile.full }}</h2>
          <p>{{ session.demo ? 'демо' : profile.role }}</p>
          <p class="note">{{ session.demo ? (session.demoEmail || 'без почты') : profile.email }} · {{ profile.phone }}</p>
        </div>
        <button type="button" class="leave" @click="signOut">Выйти</button>
      </section>
      <div class="stats">
        <article class="glass kpi"><p>Мои сделки</p><b><CountUp :value="mine.length" /></b></article>
        <article class="glass kpi"><p>Мои звонки</p><b><CountUp :value="myCalls.length" /></b></article>
        <article class="glass kpi"><p>Оценка</p><b>{{ formatScore(avg) }}</b></article>
        <article class="solid kpi"><p>Сумма сделок</p><b>{{ formatRub(revenue) }}</b></article>
      </div>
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
        <p class="note">Как у Fernly: сначала свет или ночь, потом акцент, который перекрашивает кнопки, графики и карточку.</p>
        <div class="choices">
          <button
            v-for="item in modes"
            :key="item.id"
            type="button"
            class="choice"
            :class="{ on: mode === item.id }"
            @click="applyTheme(item.id, accent)"
          >
            <b>{{ item.name }}</b>
            <small>{{ item.hint }}</small>
          </button>
        </div>
        <div class="swatches">
          <button
            v-for="item in accents"
            :key="item.id"
            type="button"
            class="swatch"
            :class="{ on: accent === item.id }"
            @click="applyTheme(mode, item.id)"
          >
            <i :style="{ background: item.swatch }"></i>
            <span>{{ item.name }}</span>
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
.stats { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.split { grid-template-columns: 1fr 1fr; margin-bottom: 14px; }
.profile, .panel, .kpi { padding: 16px; border-radius: 26px; }
.profile { display: flex; gap: 14px; align-items: center; }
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
  .top, .split, .stats { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 720px) {
  .profile { flex-wrap: wrap; }
  .leave { margin-left: 0; }
}
</style>
