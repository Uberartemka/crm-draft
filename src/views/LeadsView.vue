<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, ref } from 'vue'
import { formatDay, leadNumber, relativeActivity } from '../data/format'
import { managerById, managerTone, managers, stages, type ManagerId, type StageId } from '../data/mock'
import { crm, openLead } from '../data/store'
import { leadLayout } from '../leadLayout'

const query = ref('')
const stageId = ref<'all' | StageId>('all')
const managerId = ref<'all' | ManagerId>('all')
const view = ref<'table' | 'grid'>('table')

const stageTone: Record<StageId, { bg: string; fg: string }> = {
  call: { bg: '#5694DF', fg: '#ffffff' },
  meet: { bg: '#13D8BC', fg: '#08352e' },
  quote: { bg: '#4390D6', fg: '#ffffff' },
  invoice: { bg: '#F19242', fg: '#3d2208' },
  ship: { bg: '#E78C9D', fg: '#4a2030' },
}

const rows = computed(() => {
  const q = query.value.trim().toLowerCase()
  return crm.deals.filter((deal) => {
    if (stageId.value !== 'all' && deal.stage !== stageId.value) return false
    if (managerId.value !== 'all' && deal.managerId !== managerId.value) return false
    if (!q) return true
    const person = managerById(deal.managerId)
    return [deal.company, deal.id, leadNumber(deal.id), person.name, person.full].some((part) => part.toLowerCase().includes(q))
  })
})

function stageTitle(id: StageId): string {
  return stages.find((item) => item.id === id)?.title ?? id
}

function sourceId(id: string): string | undefined {
  return crm.openLeadId === id ? undefined : `lead-${id}`
}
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
        <h1>Лиды</h1>
        <p class="note">{{ rows.length }} из {{ crm.deals.length }}</p>
      </div>
      <div class="seg" role="group" aria-label="Вид списка">
        <button type="button" :class="{ on: view === 'table' }" @click="view = 'table'">Таблица</button>
        <button type="button" :class="{ on: view === 'grid' }" @click="view = 'grid'">Карточки</button>
      </div>
    </header>

    <div class="toolbar">
      <input v-model="query" type="search" aria-label="Поиск лида" placeholder="Название или номер" />
      <select v-model="stageId" aria-label="Стадия">
        <option value="all">Все стадии</option>
        <option v-for="item in stages" :key="item.id" :value="item.id">{{ item.title }}</option>
      </select>
      <select v-model="managerId" aria-label="Ответственный">
        <option value="all">Все ответственные</option>
        <option v-for="person in managers" :key="person.id" :value="person.id">{{ person.name }}</option>
      </select>
    </div>

    <p v-if="rows.length === 0" class="empty glass">По этому фильтру лидов нет.</p>

    <div v-else-if="view === 'table'" class="glass table" role="table">
      <div class="thead" role="row">
        <span>Лид</span>
        <span>№</span>
        <span>Ответственный</span>
        <span>Создан</span>
        <span>Стадия</span>
        <span>Активность</span>
      </div>
      <motion.div
        v-for="deal in rows"
        :key="deal.id"
        class="trow"
        role="row"
        tabindex="0"
        :layout-id="sourceId(deal.id)"
        :crossfade="false"
        :transition="leadLayout"
        @click="openLead(deal.id)"
        @keydown.enter.prevent="openLead(deal.id)"
      >
        <b class="company">{{ deal.company }}</b>
        <span class="num">{{ leadNumber(deal.id) }}</span>
        <span class="who">
          <i :style="{ background: managerTone[deal.managerId].bg, color: managerTone[deal.managerId].fg }">{{ managerById(deal.managerId).initials }}</i>
          {{ managerById(deal.managerId).name }}
        </span>
        <span>{{ formatDay(deal.createdAt) }}</span>
        <span class="pill" :style="{ background: stageTone[deal.stage].bg, color: stageTone[deal.stage].fg }">{{ stageTitle(deal.stage) }}</span>
        <span class="when">{{ relativeActivity(deal.lastActivityAt) }}</span>
      </motion.div>
    </div>

    <div v-else class="cards">
      <motion.article
        v-for="deal in rows"
        :key="deal.id"
        class="card"
        tabindex="0"
        :layout-id="sourceId(deal.id)"
        :crossfade="false"
        :transition="leadLayout"
        @click="openLead(deal.id)"
        @keydown.enter.prevent="openLead(deal.id)"
      >
        <header>
          <b>{{ deal.company }}</b>
          <span class="num">№ {{ leadNumber(deal.id) }}</span>
        </header>
        <span class="who">
          <i :style="{ background: managerTone[deal.managerId].bg, color: managerTone[deal.managerId].fg }">{{ managerById(deal.managerId).initials }}</i>
          {{ managerById(deal.managerId).name }}
        </span>
        <span class="pill" :style="{ background: stageTone[deal.stage].bg, color: stageTone[deal.stage].fg }">{{ stageTitle(deal.stage) }}</span>
        <p class="meta">Создан {{ formatDay(deal.createdAt) }}</p>
        <p class="meta">{{ relativeActivity(deal.lastActivityAt) }}</p>
      </motion.article>
    </div>
  </motion.div>
</template>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 14px;
}
.toolbar input,
.toolbar select {
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--field);
  padding: 10px 12px;
  color: inherit;
}
.toolbar input { flex: 1; min-width: 200px; }
.toolbar select { min-width: 160px; }
.empty { padding: 28px; border-radius: 24px; color: var(--muted); }
.table { border-radius: 24px; overflow: auto; }
.thead, .trow {
  display: grid;
  grid-template-columns: minmax(200px, 1.7fr) 72px minmax(150px, 1fr) 110px 110px minmax(130px, 0.9fr);
  gap: 12px;
  align-items: center;
  padding: 12px 16px;
  min-width: 820px;
}
.thead { color: var(--muted); font-size: 12px; }
.trow {
  border-top: 1px solid var(--hairline);
  cursor: pointer;
  color: inherit;
  will-change: transform;
}
.trow:hover, .trow:focus-visible { background: color-mix(in srgb, var(--field) 75%, transparent); }
.company { font-weight: 700; }
.num, .when, .meta { color: var(--muted); }
.who { display: flex; align-items: center; gap: 8px; min-width: 0; }
.who i {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-style: normal;
  font-size: 11px;
  font-weight: 800;
  flex: 0 0 auto;
}
.pill {
  justify-self: start;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
}
.card {
  border-radius: 22px;
  padding: 14px;
  background: var(--field);
  border: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  cursor: pointer;
  color: inherit;
  will-change: transform;
}
.card header { display: flex; justify-content: space-between; gap: 8px; width: 100%; }
.card header b { text-align: left; }
.card:hover, .card:focus-visible { outline: 2px solid color-mix(in srgb, var(--accent) 45%, transparent); }
@media (max-width: 720px) {
  .page-head { flex-direction: column; align-items: stretch; }
}
</style>
