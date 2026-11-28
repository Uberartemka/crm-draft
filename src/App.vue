<script setup lang="ts">
import { AnimatePresence, LayoutGroup, motion, MotionConfig } from 'motion-v'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CloudBackground from './components/CloudBackground.vue'
import Icon from './components/Icon.vue'
import LeadCard from './components/LeadCard.vue'
import SalesStats from './components/SalesStats.vue'
import { attentionItems, managerById, type Notice } from './data/mock'
import { applyCompany, companies, companyId, currentCompany, type CompanyId } from './data/company'
import { closeSales, crm, markAllRead, markRead, noticeVisible } from './data/store'
import { isMockMode } from './port/mode'
import { refreshNotices } from './port/live'
import { logout, session } from './port/session'
import { accent, accents, applyTheme, mode, modes } from './theme'

const route = useRoute()
const router = useRouter()
const me = managerById('kol')
const profileName = computed(() => (session.demo ? (session.demoEmail || 'Демо') : (session.user?.name || me.name)))
const profileInitials = computed(() => profileName.value.slice(0, 2).toUpperCase())
const profileRole = computed(() => (session.demo ? 'демо' : (session.user?.role || me.role)))
const query = ref('')
const searchOpen = ref(false)
const notesOpen = ref(false)
const themeOpen = ref(false)
const searchRef = ref<HTMLElement | null>(null)
const bellRef = ref<HTMLElement | null>(null)
const themeRef = ref<HTMLElement | null>(null)
const companyRef = ref<HTMLElement | null>(null)
const dockCompanyRef = ref<HTMLElement | null>(null)
const companyOpen = ref(false)

const nav = [
  { to: '/', name: 'Главная', icon: 'home' as const },
  { to: '/leads', name: 'Лиды', icon: 'leads' as const },
  { to: '/tasks', name: 'Задачи', icon: 'tasks' as const },
  { to: '/calendar', name: 'Календарь', icon: 'cal' as const },
  { to: '/analysis', name: 'Анализ', icon: 'chart' as const },
  { to: '/account', name: 'Кабинет', icon: 'user' as const },
]

const openDeals = computed(() => crm.deals.filter((deal) => deal.stage !== 'ship').length)
const openTasks = computed(() => crm.tasks.filter((task) => task.status !== 'done').length)
const visibleNotes = computed(() => crm.notices.filter(noticeVisible))
const unread = computed(() => visibleNotes.value.filter((item) => !item.read).length)
const todayNotes = computed(() => visibleNotes.value.filter((item) => item.group === 'today'))
const earlierNotes = computed(() => visibleNotes.value.filter((item) => item.group === 'earlier'))

const attention = computed(() => {
  const base = attentionItems(crm.deals.filter((deal) => deal.stage === 'call').map((deal) => ({ id: deal.id, company: deal.company })))
  const q = query.value.trim().toLowerCase()
  if (!q) return base.slice(0, 6)
  return base.filter((item) => item.title.toLowerCase().includes(q)).slice(0, 8)
})

watch(
  () => route.meta.title,
  (title) => {
    document.title = `${title ?? 'CRM'} — Компонент Сервис`
  },
  { immediate: true },
)

watch(
  () => route.path,
  () => closeSales(),
)

function onDocClick(event: MouseEvent) {
  const target = event.target
  if (!(target instanceof Node)) return
  if (searchRef.value && !searchRef.value.contains(target)) searchOpen.value = false
  if (bellRef.value && !bellRef.value.contains(target)) notesOpen.value = false
  if (themeRef.value && !themeRef.value.contains(target)) themeOpen.value = false
  const inCompany = (companyRef.value && companyRef.value.contains(target)) || (dockCompanyRef.value && dockCompanyRef.value.contains(target))
  if (!inCompany) companyOpen.value = false
}

function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  searchOpen.value = false
  notesOpen.value = false
  themeOpen.value = false
  companyOpen.value = false
}

onMounted(() => {
  document.addEventListener('click', onDocClick)
  window.addEventListener('keydown', onKey)
  if (!isMockMode()) {
    void refreshNotices().then((rows) => {
      crm.notices = rows.map((item) => ({
        id: item.id,
        kind: 'lead',
        title: item.title,
        text: item.text,
        time: '',
        group: 'today',
        read: item.read,
        to: item.to,
      }))
    }).catch(() => undefined)
  }
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  window.removeEventListener('keydown', onKey)
})

async function go(to: string) {
  searchOpen.value = false
  notesOpen.value = false
  query.value = ''
  await router.push(to)
}

function chooseCompany(id: CompanyId) {
  applyCompany(id)
  companyOpen.value = false
}

async function signOut() {
  await logout()
  await router.push('/login')
}

async function openNote(notice: Notice) {
  markRead(notice.id)
  notesOpen.value = false
  await router.push(notice.to)
}
</script>

<template>
  <MotionConfig reduced-motion="user">
    <router-view v-if="route.path === '/login'" />
    <div v-else class="app">
      <CloudBackground />
      <header class="top glass">
        <RouterLink to="/" class="brand">
          <span class="mark">КС</span>
          <span>
            <strong>Компонент Сервис</strong>
            <small>внутренняя CRM</small>
          </span>
        </RouterLink>
        <div ref="companyRef" class="company menu">
          <button type="button" class="company-btn" aria-haspopup="listbox" :aria-expanded="companyOpen" @click="companyOpen = !companyOpen">
            <span>{{ currentCompany.name }}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          <AnimatePresence>
            <motion.div
              v-if="companyOpen"
              class="pop opaque company-pop"
              role="listbox"
              aria-label="Компания"
              :initial="{ opacity: 0, y: -8 }"
              :animate="{ opacity: 1, y: 0 }"
              :exit="{ opacity: 0, y: -6 }"
            >
              <button
                v-for="item in companies"
                :key="item.id"
                type="button"
                class="hit company-hit"
                role="option"
                :aria-selected="item.id === companyId"
                :class="{ on: item.id === companyId }"
                @click="chooseCompany(item.id)"
              >
                <span class="check">{{ item.id === companyId ? '✓' : '' }}</span>
                <b>{{ item.name }}</b>
              </button>
            </motion.div>
          </AnimatePresence>
        </div>
        <div ref="searchRef" class="search">
          <Icon name="search" />
          <input
            v-model="query"
            type="search"
            placeholder="Покажи, что требует внимания"
            aria-label="Что требует внимания"
            @focus="searchOpen = true"
            @keydown.enter.prevent="attention[0] && go(attention[0].to)"
          />
          <AnimatePresence>
            <motion.div
              v-if="searchOpen"
              class="pop opaque"
              :initial="{ opacity: 0, y: -8, scale: 0.98 }"
              :animate="{ opacity: 1, y: 0, scale: 1 }"
              :exit="{ opacity: 0, y: -6, scale: 0.98 }"
              :transition="{ duration: 0.2 }"
            >
              <p v-if="attention.length === 0" class="empty">По этому запросу внимание не требуется.</p>
              <button v-for="item in attention" :key="item.to + item.title" type="button" class="hit" @click="go(item.to)">
                <b>{{ item.title }}</b>
                <small>{{ item.meta }}</small>
              </button>
            </motion.div>
          </AnimatePresence>
        </div>
        <div class="tools">
          <div ref="themeRef" class="menu">
            <button type="button" class="icon-btn" aria-label="Тема" @click="themeOpen = !themeOpen">
              <i class="theme-dot" :style="{ background: accents.find((item) => item.id === accent)?.swatch }"></i>
            </button>
            <AnimatePresence>
              <motion.div
                v-if="themeOpen"
                class="pop glass theme-pop"
                :initial="{ opacity: 0, y: -8 }"
                :animate="{ opacity: 1, y: 0 }"
                :exit="{ opacity: 0, y: -6 }"
              >
                <p class="label">Свет</p>
                <button v-for="item in modes" :key="item.id" type="button" class="hit" :class="{ on: mode === item.id }" @click="applyTheme(item.id, accent)">
                  <b>{{ item.name }}</b>
                </button>
                <p class="label">Акцент</p>
                <button v-for="item in accents" :key="item.id" type="button" class="hit" :class="{ on: accent === item.id }" @click="applyTheme(mode, item.id)">
                  <i :style="{ background: item.swatch }"></i>
                  <b>{{ item.name }}</b>
                </button>
              </motion.div>
            </AnimatePresence>
          </div>
          <div ref="bellRef" class="menu">
            <button type="button" class="icon-btn" aria-label="Уведомления" @click="notesOpen = !notesOpen">
              <Icon name="bell" />
              <i v-if="unread" class="dot"></i>
            </button>
            <AnimatePresence>
              <motion.div
                v-if="notesOpen"
                class="pop opaque notes"
                :initial="{ opacity: 0, y: -8, scale: 0.98 }"
                :animate="{ opacity: 1, y: 0, scale: 1 }"
                :exit="{ opacity: 0, y: -6 }"
              >
                <header>
                  <b>Уведомления</b>
                  <button type="button" class="link" @click="markAllRead">Прочитать все</button>
                </header>
                <p v-if="visibleNotes.length === 0" class="empty">Категории выключены в кабинете.</p>
                <template v-if="todayNotes.length">
                  <p class="label">Сегодня</p>
                  <button v-for="item in todayNotes" :key="item.id" type="button" class="hit" :class="{ read: item.read }" @click="openNote(item)">
                    <b>{{ item.title }}</b>
                    <small>{{ item.text }}</small>
                    <small>{{ item.time }}</small>
                  </button>
                </template>
                <template v-if="earlierNotes.length">
                  <p class="label">Раньше</p>
                  <button v-for="item in earlierNotes" :key="item.id" type="button" class="hit" :class="{ read: item.read }" @click="openNote(item)">
                    <b>{{ item.title }}</b>
                    <small>{{ item.text }}</small>
                    <small>{{ item.time }}</small>
                  </button>
                </template>
              </motion.div>
            </AnimatePresence>
          </div>
          <RouterLink to="/account" class="user">
            <span class="ava">{{ profileInitials }}</span>
            <span>
              <strong>{{ profileName }}</strong>
              <small>{{ profileRole }}</small>
            </span>
          </RouterLink>
          <button type="button" class="link sign-out" @click="signOut">Выйти</button>
        </div>
      </header>

      <nav class="rail glass" aria-label="Разделы">
        <RouterLink v-for="item in nav" :key="item.to" :to="item.to" class="rail-btn" exact-active-class="on" :aria-label="item.name">
          <Icon :name="item.icon" />
          <span v-if="item.to === '/leads'" class="badge">{{ openDeals }}</span>
          <span v-else-if="item.to === '/tasks'" class="badge">{{ openTasks }}</span>
        </RouterLink>
      </nav>

      <LayoutGroup>
        <main class="stage">
          <router-view v-slot="{ Component }">
            <AnimatePresence mode="wait">
              <component :is="Component" v-if="Component" :key="route.path" />
            </AnimatePresence>
          </router-view>
        </main>
        <LeadCard />
        <SalesStats />
      </LayoutGroup>

      <nav class="dock glass" aria-label="Переключение видов">
        <div ref="dockCompanyRef" class="dock-company menu">
          <button type="button" class="dock-btn" :aria-expanded="companyOpen" @click="companyOpen = !companyOpen">
            {{ currentCompany.name }}
          </button>
          <AnimatePresence>
            <motion.div
              v-if="companyOpen"
              class="pop opaque dock-pop"
              role="listbox"
              aria-label="Компания"
              :initial="{ opacity: 0, y: 8 }"
              :animate="{ opacity: 1, y: 0 }"
              :exit="{ opacity: 0, y: 6 }"
            >
              <button
                v-for="item in companies"
                :key="item.id"
                type="button"
                class="hit company-hit"
                role="option"
                :aria-selected="item.id === companyId"
                :class="{ on: item.id === companyId }"
                @click="chooseCompany(item.id)"
              >
                <span class="check">{{ item.id === companyId ? '✓' : '' }}</span>
                <b>{{ item.name }}</b>
              </button>
            </motion.div>
          </AnimatePresence>
        </div>
        <RouterLink v-for="item in nav" :key="item.to" :to="item.to" class="dock-btn" exact-active-class="on">
          <Icon :name="item.icon" />
          <span>{{ item.name }}</span>
          <i v-if="item.to === '/leads'">{{ openDeals }}</i>
          <i v-else-if="item.to === '/tasks'">{{ openTasks }}</i>
        </RouterLink>
      </nav>
    </div>
  </MotionConfig>
</template>

<style scoped>
.app { min-height: 100vh; }
.top {
  position: fixed;
  z-index: 8;
  top: 14px;
  left: 16px;
  right: 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border-radius: 999px;
}
.brand, .user { display: flex; align-items: center; gap: 8px; color: inherit; text-decoration: none; }
.brand strong, .brand small, .user strong, .user small { display: block; }
.brand small, .user small { color: var(--muted); font-size: 12px; }
.brand strong, .user strong { font-weight: 700; font-size: 14px; }
.mark, .ava {
  width: 36px; height: 36px; border-radius: 50%;
  display: grid; place-items: center; font-weight: 800; font-size: 13px;
  background: var(--field);
}
.search { position: relative; flex: 1; min-width: 0; }
.search svg { position: absolute; left: 14px; top: 50%; width: 16px; height: 16px; transform: translateY(-50%); color: var(--muted); }
.search input {
  width: 100%;
  border: 0;
  border-radius: 999px;
  background: var(--field);
  padding: 10px 14px 10px 38px;
}
.tools { display: flex; align-items: center; gap: 8px; }
.menu { position: relative; }
.icon-btn {
  width: 40px; height: 40px; border-radius: 50%;
  border: 1px solid var(--line); background: var(--field);
  display: grid; place-items: center; position: relative;
}
.icon-btn svg, .rail-btn svg, .dock-btn svg { width: 18px; height: 18px; }
.theme-dot { width: 14px; height: 14px; border-radius: 50%; display: block; }
.dot { position: absolute; top: 8px; right: 8px; width: 8px; height: 8px; border-radius: 50%; background: #ff4829; }
.pop { position: absolute; top: calc(100% + 8px); z-index: 9; padding: 8px; min-width: 280px; border-radius: 20px; }
.opaque {
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  box-shadow: var(--shadow);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.search .pop { left: 0; right: 0; }
.notes, .theme-pop { right: 0; width: 340px; }
.notes header, .hit { display: flex; gap: 8px; }
.notes header { justify-content: space-between; align-items: center; padding: 6px 8px; }
.link { border: 0; background: transparent; color: var(--accent); font-weight: 700; }
.label { padding: 8px 8px 2px; color: var(--muted); font-size: 12px; }
.hit {
  width: 100%;
  text-align: left;
  border: 0;
  background: transparent;
  border-radius: 12px;
  padding: 8px;
  flex-direction: column;
  align-items: flex-start;
}
.hit.on, .hit:hover { background: var(--field); }
.hit.read { opacity: 0.55; }
.hit small { color: var(--muted); }
.hit i { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
.rail {
  position: fixed;
  z-index: 7;
  left: 16px;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  border-radius: 999px;
}
.rail-btn, .dock-btn {
  position: relative;
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  color: var(--muted);
  text-decoration: none;
}
.rail-btn.on, .dock-btn.on { background: var(--dock-on); color: var(--ink); }
.badge, .dock-btn i {
  position: absolute;
  top: 2px;
  right: 0;
  min-width: 16px;
  height: 16px;
  border-radius: 999px;
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 10px;
  font-style: normal;
  font-weight: 800;
  display: grid;
  place-items: center;
}
.stage { position: relative; z-index: 1; padding: 96px 28px 112px 92px; }
.dock {
  position: fixed;
  z-index: 7;
  left: 50%;
  bottom: 16px;
  transform: translateX(-50%);
  display: flex;
  gap: 4px;
  max-width: calc(100vw - 24px);
  overflow-x: auto;
  padding: 6px;
  border-radius: 999px;
}
.dock-btn { width: auto; height: auto; grid-auto-flow: column; gap: 6px; padding: 8px 12px; border-radius: 999px; font-size: 13px; font-weight: 650; flex: 0 0 auto; }
.dock-btn i { position: static; }
.company-btn, .dock-company .dock-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 240px;
  border: 0;
  background: var(--field);
  color: inherit;
  border-radius: 999px;
  padding: 8px 12px;
  font-weight: 650;
}
.company-btn span, .dock-company .dock-btn { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.company-btn svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
.company-pop { left: 0; min-width: 260px; }
.company-hit { flex-direction: row; align-items: center; }
.check { width: 16px; color: var(--accent); font-weight: 800; }
.sign-out { padding: 0 4px; }
.dock-company { display: none; position: relative; }
.dock-pop { right: 0; bottom: calc(100% + 8px); top: auto; width: 260px; }
@media (max-width: 900px) {
  .company { display: none; }
  .dock-company { display: block; }
  .brand strong, .brand small { display: none; }
}
</style>
