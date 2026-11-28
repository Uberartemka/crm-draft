<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CloudBackground from './components/CloudBackground.vue'
import Icon from './components/Icon.vue'
import { managerById, notices, orders, stock } from './data/mock'
import { crm } from './data/store'

const route = useRoute()
const router = useRouter()

const nav = [
  {
    label: 'Обзор',
    items: [
      { to: '/dashboard', name: 'Дашборд', icon: 'dash' as const },
      { to: '/funnel', name: 'Воронка', icon: 'funnel' as const },
    ],
  },
  {
    label: 'Продажи',
    items: [
      { to: '/leads', name: 'Лиды', icon: 'leads' as const },
      { to: '/calls', name: 'Анализ звонков', icon: 'calls' as const },
      { to: '/orders', name: 'Заказы', icon: 'orders' as const },
    ],
  },
  {
    label: 'Офис',
    items: [
      { to: '/warehouse', name: 'Склад', icon: 'stock' as const },
      { to: '/tasks', name: 'Задачи', icon: 'tasks' as const },
      { to: '/chat', name: 'Чат', icon: 'chat' as const },
    ],
  },
]

const me = managerById('kol')
const title = computed(() => route.meta.title ?? 'CRM')
const query = ref('')
const searchOpen = ref(false)
const notesOpen = ref(false)
const searchRef = ref<HTMLElement | null>(null)
const bellRef = ref<HTMLElement | null>(null)

interface Hit {
  kind: string
  title: string
  meta: string
  to: string
}

const hits = computed<Hit[]>(() => {
  const q = query.value.trim().toLowerCase()
  if (q.length < 2) return []
  const found: Hit[] = []
  for (const lead of crm.leads) {
    if (lead.company.toLowerCase().includes(q) || lead.id.toLowerCase().includes(q)) {
      found.push({ kind: 'Лид', title: lead.company, meta: lead.id, to: `/leads?lead=${lead.id}` })
    }
  }
  for (const order of orders) {
    if (order.company.toLowerCase().includes(q) || order.id.toLowerCase().includes(q)) {
      found.push({ kind: 'Заказ', title: `${order.id} · ${order.company}`, meta: 'заказ', to: `/orders?id=${order.id}` })
    }
  }
  for (const item of stock) {
    if (item.sku.toLowerCase().includes(q) || item.name.toLowerCase().includes(q)) {
      found.push({ kind: 'Склад', title: item.name, meta: item.sku, to: `/warehouse?q=${encodeURIComponent(item.sku)}` })
    }
  }
  return found.slice(0, 8)
})

watch(query, (value) => {
  searchOpen.value = value.trim().length >= 2
})

watch(
  () => route.fullPath,
  () => {
    notesOpen.value = false
  },
)

watch(
  title,
  (value) => {
    document.title = `${value} — Компонент Сервис`
  },
  { immediate: true },
)

function onDocClick(event: MouseEvent) {
  const target = event.target
  if (!(target instanceof Node)) return
  if (searchRef.value && !searchRef.value.contains(target)) searchOpen.value = false
  if (bellRef.value && !bellRef.value.contains(target)) notesOpen.value = false
}

function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  searchOpen.value = false
  notesOpen.value = false
}

onMounted(() => {
  document.addEventListener('click', onDocClick)
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  window.removeEventListener('keydown', onKey)
})

async function openHit(hit: Hit) {
  searchOpen.value = false
  query.value = ''
  await router.push(hit.to)
}

async function openNote(to: string) {
  notesOpen.value = false
  await router.push(to)
}

function onSearchKey(event: KeyboardEvent) {
  if (event.key === 'Enter' && hits.value[0]) {
    void openHit(hits.value[0])
  }
}
</script>

<template>
  <div class="app">
    <a class="skip" href="#content">К содержанию</a>
    <CloudBackground />
    <div class="shell">
      <aside class="side glass">
        <div class="brand">
          <span class="mark prism">КС</span>
          <span>
            <strong>Компонент Сервис</strong>
            <small>внутренняя CRM</small>
          </span>
        </div>
        <nav aria-label="Разделы">
          <div v-for="group in nav" :key="group.label">
            <p class="group">{{ group.label }}</p>
            <ul class="menu">
              <li v-for="item in group.items" :key="item.to">
                <RouterLink :to="item.to" class="nav" active-class="active">
                  <Icon :name="item.icon" />
                  <span>{{ item.name }}</span>
                </RouterLink>
              </li>
            </ul>
          </div>
        </nav>
        <p class="side-foot">Черновик интерфейса. Компании, звонки и суммы вымышлены и не относятся к реальным клиентам.</p>
      </aside>

      <div class="main">
        <header class="top glass">
          <h1>{{ title }}</h1>
          <div ref="searchRef" class="search">
            <Icon name="search" />
            <input
              v-model="query"
              type="search"
              placeholder="Поиск по лидам, заказам, складу"
              aria-label="Поиск по демо-данным"
              autocomplete="off"
              @focus="searchOpen = query.trim().length >= 2"
              @keydown="onSearchKey"
            />
            <div v-if="searchOpen" class="results glass">
              <p v-if="hits.length === 0" class="empty">Ничего не нашлось в демо-данных.</p>
              <button v-for="hit in hits" :key="hit.to + hit.title" type="button" class="hit" @click="openHit(hit)">
                <b>{{ hit.title }}</b>
                <small>{{ hit.kind }} · {{ hit.meta }}</small>
              </button>
            </div>
          </div>
          <div ref="bellRef" class="bell">
            <button type="button" class="icon-btn" aria-label="Уведомления" @click="notesOpen = !notesOpen">
              <Icon name="bell" />
              <span class="badge">{{ notices.length }}</span>
            </button>
            <div v-if="notesOpen" class="notes glass">
              <p class="notes-title">Уведомления</p>
              <button v-for="note in notices" :key="note.id" type="button" class="hit" @click="openNote(note.to)">
                <b>{{ note.title }}</b>
                <small>{{ note.text }}</small>
                <small>{{ note.time }}</small>
              </button>
            </div>
          </div>
          <div class="user">
            <span class="ava" aria-hidden="true">{{ me.initials }}</span>
            <span class="who">
              <strong>{{ me.name }}</strong>
              <small>{{ me.role }}</small>
            </span>
          </div>
        </header>
        <main id="content" class="page">
          <RouterView v-slot="{ Component }">
            <Transition name="fade">
              <component :is="Component" :key="route.path" />
            </Transition>
          </RouterView>
        </main>
      </div>
    </div>
    <div v-if="crm.toast" class="toast glass" role="status">{{ crm.toast }}</div>
  </div>
</template>

<style scoped>
.app {
  min-height: 100vh;
}

.shell {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: 252px minmax(0, 1fr);
  gap: 16px;
  padding: 16px;
  min-height: 100vh;
}

.side {
  position: sticky;
  top: 16px;
  height: calc(100vh - 32px);
  display: flex;
  flex-direction: column;
  padding: 16px 12px 14px;
  overflow: auto;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 8px 8px;
}

.brand strong,
.brand small {
  display: block;
}

.brand strong {
  font-weight: 500;
  font-size: 14.5px;
}

.brand small,
.side-foot,
.group {
  color: var(--muted);
}

.brand small {
  font-size: 12px;
}

.mark {
  width: 42px;
  height: 42px;
  border-radius: 14px;
  display: grid;
  place-items: center;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.8);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9);
}

.group {
  margin: 16px 10px 6px;
  font-size: 12px;
}

.menu {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nav {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  border-radius: 12px;
  color: var(--ink-soft);
  text-decoration: none;
}

.nav svg {
  width: 18px;
  height: 18px;
}

.nav:hover {
  background: rgba(255, 255, 255, 0.4);
}

.nav.active {
  background: rgba(255, 255, 255, 0.7);
  color: var(--ink);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.95),
    0 8px 18px rgba(120, 150, 170, 0.1);
}

.side-foot {
  margin-top: auto;
  padding: 12px 8px 2px;
  font-size: 12px;
  line-height: 1.4;
}

.main {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.top {
  position: sticky;
  top: 16px;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  overflow: visible;
}

h1 {
  font-size: 22px;
  font-weight: 500;
  white-space: nowrap;
}

.search {
  position: relative;
  flex: 1;
  min-width: 0;
}

.search svg {
  position: absolute;
  left: 12px;
  top: 50%;
  width: 16px;
  height: 16px;
  transform: translateY(-50%);
  color: var(--muted);
}

.search input {
  width: 100%;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.78);
  background: rgba(255, 255, 255, 0.38);
  padding: 9px 14px 9px 36px;
}

.results,
.notes {
  position: absolute;
  top: calc(100% + 8px);
  z-index: 6;
  padding: 8px;
}

.results {
  left: 0;
  right: 0;
}

.bell {
  position: relative;
}

.notes {
  right: 0;
  width: 320px;
}

.notes-title {
  padding: 6px 10px 4px;
  font-size: 13px;
  color: var(--muted);
}

.hit {
  width: 100%;
  text-align: left;
  border: 0;
  background: transparent;
  border-radius: 12px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.hit:hover {
  background: rgba(255, 255, 255, 0.55);
}

.hit b {
  font-weight: 500;
}

.hit small {
  color: var(--muted);
  font-size: 12.5px;
}

.icon-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.78);
  background: rgba(255, 255, 255, 0.4);
  display: grid;
  place-items: center;
  position: relative;
}

.icon-btn svg {
  width: 18px;
  height: 18px;
}

.badge {
  position: absolute;
  top: -3px;
  right: -3px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--accent);
  color: white;
  font-size: 10px;
  line-height: 16px;
  font-weight: 600;
}

.user {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-right: 4px;
}

.ava {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 12.5px;
  font-weight: 600;
  background: #d9e7f8;
  color: #1a4e86;
}

.who {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}

.who strong {
  font-weight: 500;
  font-size: 14px;
}

.who small {
  color: var(--muted);
  font-size: 12px;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.18s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@media (max-width: 1360px) {
  .shell {
    grid-template-columns: 220px minmax(0, 1fr);
    gap: 12px;
    padding: 12px;
  }

  .side {
    top: 12px;
    height: calc(100vh - 24px);
  }

  .top {
    top: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .fade-enter-active,
  .fade-leave-active {
    transition: none;
  }
}
</style>
