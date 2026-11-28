<script setup lang="ts">
import { AnimatePresence, motion } from 'motion-v'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { formatRub } from '../data/format'
import { managerById, managerTone } from '../data/mock'
import {
  categoriesFor,
  managersFor,
  planPercent,
  salesPeriods,
  salesSlices,
  seriesTotal,
  type SalesPeriod,
} from '../data/sales'
import { closeSales, crm, setSalesPeriod } from '../data/store'
import { leadLayout } from '../leadLayout'
import FlowChart from './FlowChart.vue'
import Icon from './Icon.vue'

const veil = ref(false)
let veilTimer = 0
const slice = computed(() => salesSlices[crm.salesPeriod])
const fact = computed(() => seriesTotal(slice.value.points, 'fact'))
const plan = computed(() => seriesTotal(slice.value.points, 'plan'))
const share = computed(() => planPercent(fact.value, plan.value))
const average = computed(() => (slice.value.deals ? Math.round(fact.value / slice.value.deals) : 0))
const categories = computed(() => categoriesFor(slice.value))
const managers = computed(() => managersFor(slice.value))
const barMax = computed(() => Math.max(...categories.value.flatMap((item) => [item.fact, item.plan]), 1))

const sheetTransition = {
  opacity: { duration: 0.12, ease: 'easeOut' as const },
  layout: leadLayout.layout,
}

watch(
  () => crm.salesOpen,
  (open) => {
    window.clearTimeout(veilTimer)
    if (open) {
      veil.value = true
      return
    }
    veilTimer = window.setTimeout(() => {
      veil.value = false
    }, 180)
  },
)

function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !crm.salesOpen) return
  event.stopImmediatePropagation()
  closeSales()
}

function pick(id: SalesPeriod) {
  setSalesPeriod(id)
}

onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => {
  window.clearTimeout(veilTimer)
  window.removeEventListener('keydown', onKey, true)
})
</script>

<template>
  <div v-if="veil" class="blur" />
  <AnimatePresence>
    <motion.div
      v-if="crm.salesOpen"
      class="backdrop"
      :initial="{ opacity: 0 }"
      :animate="{ opacity: 1 }"
      :exit="{ opacity: 0 }"
      :transition="{ duration: 0.16, ease: 'easeOut' }"
      @click="closeSales"
    >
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
          <div class="seg" role="group" aria-label="Период">
            <button
              v-for="item in salesPeriods"
              :key="item.id"
              type="button"
              :class="{ on: crm.salesPeriod === item.id }"
              @click="pick(item.id)"
            >{{ item.title }}</button>
          </div>
          <button type="button" class="icon-btn" aria-label="Закрыть" @click="closeSales"><Icon name="close" /></button>
        </header>
        <div class="body">
          <div class="kpis">
            <article><span>Выручка факт</span><b>{{ formatRub(fact) }}</b></article>
            <article><span>План</span><b>{{ formatRub(plan) }}</b></article>
            <article><span>% выполнения</span><b>{{ share }}%</b></article>
            <article><span>Сделок</span><b>{{ slice.deals }}</b></article>
            <article><span>Средний чек</span><b>{{ formatRub(average) }}</b></article>
          </div>
          <FlowChart :points="slice.points" chart-id="sales" tall />
          <section>
            <h3>По отраслям</h3>
            <ul class="cats">
              <li v-for="item in categories" :key="item.name">
                <span class="name">{{ item.name }}</span>
                <span class="track">
                  <span class="fill" :style="{ width: `${(item.fact / barMax) * 100}%` }" />
                  <span class="mark" :style="{ left: `${(item.plan / barMax) * 100}%` }" />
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
                  <tr v-for="person in managers" :key="person.id">
                    <td>
                      <span class="who">
                        <i :style="{ background: managerTone[person.id].bg, color: managerTone[person.id].fg }">{{ managerById(person.id).initials }}</i>
                        {{ managerById(person.id).name }}
                      </span>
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
    </motion.div>
  </AnimatePresence>
</template>

<style scoped>
.blur {
  position: fixed;
  inset: 0;
  z-index: 45;
  pointer-events: none;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  transform: translateZ(0);
}
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 46;
  display: grid;
  place-items: center;
  padding: 20px;
  background: color-mix(in srgb, var(--bg-1) 28%, transparent);
  backdrop-filter: none;
}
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
.head h2 { font-size: 22px; font-weight: 700; letter-spacing: -0.03em; margin-right: auto; }
.icon-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid var(--line);
  background: var(--field);
  display: grid;
  place-items: center;
}
.icon-btn svg { width: 16px; height: 16px; }
.body { overflow: auto; padding: 16px 18px 24px; display: flex; flex-direction: column; gap: 18px; }
.kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
.kpis article {
  padding: 12px;
  border-radius: 16px;
  background: var(--lead-side);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.kpis span { color: var(--muted); font-size: 12px; }
.kpis b { font-size: 18px; letter-spacing: -0.03em; }
h3 { font-size: 16px; margin-bottom: 10px; }
.cats { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.cats li { display: grid; grid-template-columns: 140px minmax(0, 1fr) auto; gap: 12px; align-items: center; }
.track {
  position: relative;
  height: 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--muted) 16%, transparent);
}
.fill {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: inherit;
  background: var(--accent);
}
.mark {
  position: absolute;
  top: -3px;
  width: 2px;
  height: 16px;
  border-radius: 2px;
  background: #13b8a0;
}
.nums, .name { font-size: 13px; }
.nums { color: var(--muted); white-space: nowrap; }
.table-wrap { overflow-x: auto; }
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
@media (max-width: 860px) {
  .backdrop { padding: 8px; }
  .sheet { height: calc(100vh - 16px); border-radius: 20px; }
  .head { flex-wrap: wrap; align-items: flex-start; }
  .head h2 { width: calc(100% - 48px); }
  .kpis { grid-template-columns: 1fr 1fr; }
  .cats li { grid-template-columns: 1fr; gap: 6px; }
}
</style>
