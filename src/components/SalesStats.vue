<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { formatRub } from '../data/format'
import { managerById, managerTone, managers, type ManagerId } from '../data/mock'
import {
  categoriesFor,
  defaultMonthPlan,
  formatPlanMonth,
  managersFor,
  monthKey,
  monthsForRange,
  planPercent,
  seriesTotal,
  spreadPlan,
  statsRanges,
  statsSlice,
  type MonthPlan,
  type StatsRange,
} from '../data/sales'
import { companyFactor } from '../data/company'
import { closeSales, crm } from '../data/store'
import { leadLayout } from '../leadLayout'
import FlowChart from './FlowChart.vue'
import Icon from './Icon.vue'
import OverlayBackdrop from './OverlayBackdrop.vue'

const range = ref<StatsRange>('month')
const focus = ref<ManagerId | null>(null)
const body = ref<HTMLElement | null>(null)
const planOpen = ref(false)
const planYear = ref(2026)
const planMonth = ref(10)
const draftOverall = ref(0)
const draftManagers = reactive<Record<ManagerId, number>>({ kol: 0, dun: 0, par: 0, cha: 0 })
const saved = ref<Record<string, MonthPlan>>({})

const base = computed(() => {
  const slice = statsSlice(range.value)
  const scale = companyFactor.value
  return {
    ...slice,
    points: slice.points.map((point) => ({
      ...point,
      fact: Math.round(point.fact * scale),
      plan: Math.round(point.plan * scale),
    })),
  }
})
const baseFact = computed(() => seriesTotal(base.value.points, 'fact'))
const basePlan = computed(() => seriesTotal(base.value.points, 'plan'))

function planFor(year: number, month: number): MonthPlan {
  const savedPlan = saved.value[monthKey(year, month)]
  if (savedPlan) return savedPlan
  const plan = defaultMonthPlan(year, month)
  const scale = companyFactor.value
  const managers = {} as MonthPlan['managers']
  for (const [id, amount] of Object.entries(plan.managers)) managers[id as keyof MonthPlan['managers']] = Math.round(amount * scale)
  return { overall: Math.round(plan.overall * scale), managers }
}

const rangeMonths = computed(() => monthsForRange(range.value))
const planTotal = computed(() => rangeMonths.value.reduce((sum, item) => sum + planFor(item.year, item.month).overall, 0))
const share = computed(() => planPercent(baseFact.value, planTotal.value))
const average = computed(() => (base.value.deals ? Math.round(baseFact.value / base.value.deals) : 0))
const categories = computed(() => {
  const scale = basePlan.value ? planTotal.value / basePlan.value : 1
  return categoriesFor(base.value).map((item) => ({ ...item, plan: Math.round(item.plan * scale) }))
})
const barMaxCats = computed(() => Math.max(...categories.value.flatMap((item) => [item.fact, item.plan]), 1))
const people = computed(() =>
  managersFor(base.value).map((person) => ({
    ...person,
    plan: rangeMonths.value.reduce((sum, item) => sum + (planFor(item.year, item.month).managers[person.id] ?? 0), 0),
  })),
)
const barMaxPeople = computed(() => Math.max(...people.value.flatMap((item) => [item.fact, item.plan]), 1))

const chartPoints = computed(() => {
  const points = range.value === 'year'
    ? base.value.points.map((point, index) => ({ ...point, plan: planFor(2026, index).overall }))
    : spreadPlan(base.value.points, planTotal.value)
  const person = people.value.find((item) => item.id === focus.value)
  if (!person || !baseFact.value || !planTotal.value) return points
  const factShare = person.fact / baseFact.value
  const planShare = person.plan / planTotal.value
  return points.map((point) => ({
    ...point,
    fact: Math.round(point.fact * factShare),
    plan: Math.round(point.plan * planShare),
  }))
})

const sheetTransition = {
  opacity: { duration: 0.12, ease: 'easeOut' as const },
  layout: leadLayout.layout,
}

function pick(id: StatsRange) {
  range.value = id
}

function toggleManager(id: ManagerId) {
  focus.value = focus.value === id ? null : id
}

function showAll() {
  focus.value = null
  body.value?.scrollTo({ top: 0 })
}

function loadPlanDraft() {
  const plan = planFor(planYear.value, planMonth.value)
  draftOverall.value = plan.overall
  for (const person of managers) draftManagers[person.id] = plan.managers[person.id] ?? 0
}

function openPlan() {
  planYear.value = 2026
  planMonth.value = 10
  loadPlanDraft()
  planOpen.value = true
}

function shiftPlanMonth(delta: number) {
  const next = new Date(Date.UTC(planYear.value, planMonth.value + delta, 1))
  planYear.value = next.getUTCFullYear()
  planMonth.value = next.getUTCMonth()
  loadPlanDraft()
}

function savePlan() {
  const managersPlan = {} as Record<ManagerId, number>
  for (const person of managers) managersPlan[person.id] = Math.max(0, Math.round(Number(draftManagers[person.id]) || 0))
  saved.value = {
    ...saved.value,
    [monthKey(planYear.value, planMonth.value)]: {
      overall: Math.max(0, Math.round(Number(draftOverall.value) || 0)),
      managers: managersPlan,
    },
  }
  planOpen.value = false
}

function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !crm.salesOpen) return
  event.stopImmediatePropagation()
  if (planOpen.value) {
    planOpen.value = false
    return
  }
  closeSales()
}

watch(
  () => crm.salesOpen,
  (open) => {
    if (!open) planOpen.value = false
  },
)

onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <OverlayBackdrop :open="crm.salesOpen" :z="48" @close="closeSales">
    <motion.section
      class="sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sales-title"
      layout-id="sales-stats"
      :crossfade="false"
      :initial="{ opacity: 0 }"
      :animate="{ opacity: 1 }"
      :exit="{ opacity: 0 }"
      :transition="sheetTransition"
      @click.stop
    >
      <header class="head">
        <h2 id="sales-title">Статистика по продажам</h2>
        <div class="head-tools">
          <button type="button" class="mode" :class="{ on: !focus }" @click="showAll">Статистика по продажам</button>
          <button type="button" class="mode" @click="openPlan">Поставить план</button>
          <div class="seg" role="group" aria-label="Период">
            <button
              v-for="item in statsRanges"
              :key="item.id"
              type="button"
              :class="{ on: range === item.id }"
              @click="pick(item.id)"
            >{{ item.title }}</button>
          </div>
        </div>
        <button type="button" class="icon-btn" aria-label="Закрыть" @click="closeSales"><Icon name="close" /></button>
      </header>
      <div ref="body" class="body">
        <div class="kpis">
          <article><span>Выручка факт</span><b>{{ formatRub(baseFact) }}</b></article>
          <article><span>План</span><b>{{ formatRub(planTotal) }}</b></article>
          <article><span>% выполнения</span><b>{{ share }}%</b></article>
          <article><span>Сделок</span><b>{{ base.deals }}</b></article>
          <article><span>Средний чек</span><b>{{ formatRub(average) }}</b></article>
        </div>
        <FlowChart :points="chartPoints" chart-id="sales" tall />
        <section>
          <div class="mgr-head">
            <h3>По менеджерам</h3>
            <button type="button" class="mode" :class="{ on: !focus }" @click="focus = null">Все</button>
          </div>
          <div class="mgrs">
            <button
              v-for="person in people"
              :key="person.id"
              type="button"
              class="mgr"
              :class="{ on: focus === person.id }"
              @click="toggleManager(person.id)"
            >
              <span class="who">
                <i :style="{ background: managerTone[person.id].bg, color: managerTone[person.id].fg }">{{ managerById(person.id).initials }}</i>
                {{ managerById(person.id).name }}
              </span>
              <span class="gbars" :aria-label="`${planPercent(person.fact, person.plan)}% плана`">
                <span class="gbar"><i class="fact" :style="{ width: `${(person.fact / barMaxPeople) * 100}%` }" /></span>
                <span class="gbar"><i class="plan" :style="{ width: `${(person.plan / barMaxPeople) * 100}%` }" /></span>
              </span>
              <b>{{ planPercent(person.fact, person.plan) }}%</b>
            </button>
          </div>
        </section>
        <section>
          <h3>По отраслям</h3>
          <ul class="cats">
            <li v-for="item in categories" :key="item.name">
              <span class="name">{{ item.name }}</span>
              <span class="track">
                <span class="fill" :style="{ width: `${(item.fact / barMaxCats) * 100}%` }" />
                <span class="mark" :style="{ left: `${(item.plan / barMaxCats) * 100}%` }" />
              </span>
              <span class="nums">{{ formatRub(item.fact) }} · {{ planPercent(item.fact, item.plan) }}%</span>
            </li>
          </ul>
        </section>
        <section>
          <h3>Менеджеры</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>Менеджер</th><th>Факт</th><th>План</th><th>%</th><th>Сделок</th></tr>
              </thead>
              <tbody>
                <tr v-for="person in people" :key="person.id">
                  <td>
                    <RouterLink class="who" :to="{path:'/reports/managers',query:{manager:person.id}}" @click="closeSales()">
                      <i :style="{ background: managerTone[person.id].bg, color: managerTone[person.id].fg }">{{ managerById(person.id).initials }}</i>
                      {{ managerById(person.id).name }}
                    </RouterLink>
                  </td>
                  <td>{{ formatRub(person.fact) }}</td>
                  <td>{{ formatRub(person.plan) }}</td>
                  <td>{{ planPercent(person.fact, person.plan) }}%</td>
                  <td>{{ person.deals }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </motion.section>
  </OverlayBackdrop>

  <OverlayBackdrop :open="planOpen" :z="56" float @close="planOpen = false">
    <form class="plan" @click.stop @submit.prevent="savePlan">
      <h2>Поставить план</h2>
      <div class="month-pick">
        <button type="button" aria-label="Предыдущий месяц" @click="shiftPlanMonth(-1)">‹</button>
        <span>{{ formatPlanMonth(planYear, planMonth) }}</span>
        <button type="button" aria-label="Следующий месяц" @click="shiftPlanMonth(1)">›</button>
      </div>
      <label>План на месяц
        <input v-model.number="draftOverall" type="number" min="0" step="1000" />
      </label>
      <label v-for="person in managers" :key="person.id">{{ person.name }}
        <input v-model.number="draftManagers[person.id]" type="number" min="0" step="1000" />
      </label>
      <div class="plan-actions">
        <button type="button" class="btn-ghost" @click="planOpen = false">Отмена</button>
        <button type="submit" class="btn-primary">Сохранить</button>
      </div>
    </form>
  </OverlayBackdrop>
</template>

<style scoped>
.sheet {
  position: relative;
  z-index: 1;
  width: min(1040px, 100%);
  height: min(860px, calc(100vh - 40px));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 28px;
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  box-shadow: var(--shadow);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  will-change: transform;
}
.head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 18px;
  border-bottom: 1px solid var(--lead-line);
  background: var(--lead-bg);
}
.head h2 { font-size: 22px; font-weight: 700; letter-spacing: -0.03em; }
.head-tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-left: auto; }
.mode {
  border: 1px solid var(--line);
  background: var(--field);
  color: var(--ink);
  border-radius: 999px;
  padding: 7px 12px;
  font-weight: 650;
}
.mode.on { background: var(--dock-on); border-color: transparent; }
.icon-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid var(--line);
  background: var(--field);
  display: grid;
  place-items: center;
  flex: 0 0 auto;
}
.icon-btn svg { width: 16px; height: 16px; }
.body { overflow: auto; padding: 16px 18px 24px; display: flex; flex-direction: column; gap: 18px; }
.kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
.kpis article, .plan label {
  padding: 12px;
  border-radius: 16px;
  background: var(--lead-side);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.kpis span, .plan label, .period { color: var(--muted); font-size: 12px; }
.kpis b { font-size: 18px; letter-spacing: -0.03em; }
h3 { font-size: 16px; margin: 0; }
.mgr-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
.mgrs { display: flex; flex-direction: column; gap: 8px; }
.mgr {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr) 52px;
  gap: 12px;
  align-items: center;
  width: 100%;
  text-align: left;
  color: inherit;
  padding: 10px 12px;
  border-radius: 18px;
  border: 1px solid var(--line);
  background: linear-gradient(180deg, var(--glass-top), var(--glass-bot));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28);
}
.mgr.on { outline: 2px solid var(--accent); }
.gbars { display: flex; flex-direction: column; gap: 6px; }
.gbar {
  display: block;
  height: 8px;
  border-radius: 999px;
  background: color-mix(in srgb, currentColor 12%, transparent);
  overflow: hidden;
}
.gbar i { display: block; height: 100%; border-radius: inherit; }
.gbar i.fact { background: var(--accent); }
.gbar i.plan { background: #13b8a0; }
.cats { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.cats li { display: grid; grid-template-columns: 140px minmax(0, 1fr) auto; gap: 12px; align-items: center; }
.track {
  position: relative;
  height: 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--muted) 16%, transparent);
}
.fill { position: absolute; inset: 0 auto 0 0; border-radius: inherit; background: var(--accent); }
.mark { position: absolute; top: -3px; width: 2px; height: 16px; border-radius: 2px; background: #13b8a0; }
.nums, .name { font-size: 13px; }
.nums { color: var(--muted); white-space: nowrap; }
.table-wrap { overflow-x: auto; margin-top: 10px; }
table { width: 100%; border-collapse: collapse; min-width: 560px; }
th { text-align: left; font-size: 12px; color: var(--muted); font-weight: 600; padding: 0 8px 8px; }
td { padding: 10px 8px; border-top: 1px solid var(--hairline); }
.who { display: inline-flex; align-items: center; gap: 8px; }
.who i {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-style: normal;
  font-size: 11px;
  font-weight: 800;
}
.plan {
  width: min(440px, 100%);
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  border-radius: 24px;
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  box-shadow: var(--shadow);
  backdrop-filter: none;
}
.plan h2 { font-size: 20px; }
.month-pick { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-weight: 700; }
.month-pick button {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid var(--lead-line);
  background: var(--lead-bg);
  color: inherit;
}
.plan input {
  border-radius: 12px;
  border: 1px solid var(--lead-line);
  background: var(--lead-bg);
  color: inherit;
  padding: 10px 12px;
}
.plan-actions { display: flex; justify-content: flex-end; gap: 8px; }
@media (max-width: 860px) {
  .sheet { height: calc(100vh - 16px); border-radius: 20px; }
  .head { flex-wrap: wrap; align-items: flex-start; }
  .head-tools { margin-left: 0; }
  .kpis { grid-template-columns: 1fr 1fr; }
  .mgr, .cats li { grid-template-columns: 1fr; gap: 6px; }
}
</style>
