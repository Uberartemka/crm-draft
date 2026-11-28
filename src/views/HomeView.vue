<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import CountUp from '../components/CountUp.vue'
import FlowChart from '../components/FlowChart.vue'
import Icon from '../components/Icon.vue'
import PillChart from '../components/PillChart.vue'
import SemiGauge from '../components/SemiGauge.vue'
import { activity, managerById, nextCall, ranges, statusText, teamFocus, type Activity, type RangeKey } from '../data/mock'
import { companyFactor } from '../data/company'
import { salesPeriods, salesSlices, type SalesPeriod } from '../data/sales'
import { crm, openLead, openSales, setSalesPeriod } from '../data/store'
import { leadLayout } from '../leadLayout'

const router = useRouter()
const range = ref<RangeKey>('d30')
const snap = computed(() => ranges[range.value])
const query = ref('')
const rows = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return activity
  return activity.filter((item) => `${item.title} ${item.source}`.toLowerCase().includes(q))
})

const cards = computed(() => [
  { key: 'leads', label: 'Всего лидов', value: snap.value.leads, trend: snap.value.trends.leads, solid: true, to: '/leads' },
  { key: 'working', label: 'В работе', value: snap.value.working, trend: snap.value.trends.working, solid: false, to: '/leads' },
  { key: 'closed', label: 'Закрыто', value: snap.value.closed, trend: snap.value.trends.closed, solid: false, to: '/leads' },
  { key: 'waiting', label: 'Ожидают', value: snap.value.waiting, trend: snap.value.trends.waiting, solid: false, to: '/calendar' },
])

const salesPoints = computed(() => salesSlices[crm.salesPeriod].points.map((point) => ({
  ...point,
  fact: Math.round(point.fact * companyFactor.value),
  plan: Math.round(point.plan * companyFactor.value),
})))

function onFlowClick(event: MouseEvent) {
  const target = event.target
  if (target instanceof Element && target.closest('button')) return
  openSales()
}

function onFlowKey(event: KeyboardEvent) {
  if (event.target !== event.currentTarget) return
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  openSales()
}

function pickPeriod(id: SalesPeriod) {
  setSalesPeriod(id)
}

function tone(status: Activity['status']): string {
  if (status === 'done') return 'teal'
  if (status === 'review') return 'pink'
  if (status === 'risk') return 'orange'
  return 'blue'
}
</script>

<template>
  <motion.div
    class="view"
    :initial="{ opacity: 0, y: 12 }"
    :animate="{ opacity: 1, y: 0 }"
    :exit="{ opacity: 0, y: -8 }"
    :transition="{ duration: 0.28, ease: 'easeOut' }"
  >
    <header class="page-head">
      <div>
        <h1>Главная</h1>
        <p class="note">Лиды, звонки и то, что просит внимания. Все цифры вымышлены.</p>
      </div>
      <div class="seg" role="group" aria-label="Период">
        <button type="button" :class="{ on: range === 'd7' }" @click="range = 'd7'">7 дней</button>
        <button type="button" :class="{ on: range === 'd30' }" @click="range = 'd30'">30 дней</button>
        <button type="button" :class="{ on: range === 'd90' }" @click="range = 'd90'">90 дней</button>
      </div>
    </header>

    <div class="kpis">
      <motion.article
        v-for="(card, index) in cards"
        :key="card.key"
        class="kpi"
        :class="card.solid ? 'solid' : 'glass'"
        :initial="{ opacity: 0, y: 16 }"
        :animate="{ opacity: 1, y: 0 }"
        :while-hover="{ y: -3 }"
        :transition="{ duration: 0.45, delay: index * 0.05, ease: 'easeOut' }"
      >
        <div class="kpi-top">
          <p>{{ card.label }}</p>
          <button type="button" class="corner" :aria-label="`Открыть ${card.label}`" @click="router.push(card.to)">
            <Icon name="arrow" />
          </button>
        </div>
        <p class="value"><CountUp :value="card.value" /></p>
        <p class="trend">{{ card.trend }}</p>
      </motion.article>
    </div>

    <div class="mid">
      <motion.section
        class="glass panel"
        :initial="{ opacity: 0, y: 16 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.45, delay: 0.18 }"
      >
        <header class="panel-hd">
          <h2>Активность</h2>
          <p class="note">сделки за {{ snap.label }}. Штрих — ещё не наступило.</p>
        </header>
        <PillChart :key="range" :bars="snap.bars" />
      </motion.section>

      <motion.section
        class="glass panel call-card"
        :layout-id="crm.openLeadId === 'L-2401' ? undefined : 'lead-L-2401'"
        :crossfade="false"
        :initial="{ opacity: 0, y: 16 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ opacity: { duration: 0.45, delay: 0.24 }, y: { duration: 0.45, delay: 0.24 }, layout: leadLayout.layout }"
        @click="openLead('L-2401')"
      >
        <h2>Следующий звонок</h2>
        <p class="call">{{ nextCall.company }}</p>
        <p class="note">{{ nextCall.when }}</p>
        <p>{{ nextCall.note }}</p>
        <button type="button" class="btn-primary" @click.stop="openLead('L-2401')">Открыть лид</button>
      </motion.section>

      <motion.section
        class="glass panel"
        :initial="{ opacity: 0, y: 16 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.45, delay: 0.3 }"
      >
        <h2>Команда</h2>
        <ul class="team">
          <li v-for="person in teamFocus" :key="person.id">
            <span class="ava" :style="{ background: '#d9e7f8', color: '#1a4e86' }">{{ managerById(person.id).initials }}</span>
            <span>
              <b>{{ managerById(person.id).name }}</b>
              <small>{{ person.deal }}</small>
            </span>
            <span class="chip" :class="person.tone">{{ person.status }}</span>
          </li>
        </ul>
      </motion.section>
    </div>

    <div class="low">
      <motion.section class="glass panel" :initial="{ opacity: 0, y: 16 }" :animate="{ opacity: 1, y: 0 }" :transition="{ delay: 0.34 }">
        <h2>Конверсия воронки</h2>
        <SemiGauge :key="range" :value="snap.conv" caption="от звонка до отгрузки" />
      </motion.section>
      <motion.section
        class="glass panel flow-card"
        tabindex="0"
        aria-label="Открыть статистику по продажам"
        :layout-id="crm.salesOpen ? undefined : 'sales-stats'"
        :crossfade="false"
        :while-hover="{ y: -3 }"
        :initial="{ opacity: 0, y: 16 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ opacity: { duration: 0.45, delay: 0.4 }, y: { duration: 0.25 }, layout: leadLayout.layout }"
        @click="onFlowClick"
        @keydown="onFlowKey"
      >
        <header class="panel-hd">
          <h2>Продажи</h2>
          <div class="seg" role="group" aria-label="Период продаж" @click.stop>
            <button
              v-for="item in salesPeriods"
              :key="item.id"
              type="button"
              :class="{ on: crm.salesPeriod === item.id }"
              @click="pickPeriod(item.id)"
            >{{ item.title }}</button>
          </div>
        </header>
        <FlowChart :points="salesPoints" chart-id="home" />
      </motion.section>
    </div>

    <motion.section class="glass panel table-card" :initial="{ opacity: 0, y: 16 }" :animate="{ opacity: 1, y: 0 }" :transition="{ delay: 0.46 }">
      <header class="panel-hd">
        <h2>Недавняя активность</h2>
        <input v-model="query" class="field search" type="search" placeholder="Поиск по ленте" aria-label="Поиск по ленте" />
      </header>
      <table>
        <thead>
          <tr><th>Событие</th><th>Источник</th><th>Статус</th><th>Время</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id" class="click" @click="openLead(row.dealId)">
            <td>{{ row.title }}</td>
            <td>{{ row.source }}</td>
            <td><span class="chip" :class="tone(row.status)">{{ statusText[row.status] }}</span></td>
            <td>{{ row.time }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="rows.length === 0" class="empty">В этой ленте ничего не нашлось.</p>
    </motion.section>
  </motion.div>
</template>

<style scoped>
.kpis, .mid, .low { display: grid; gap: 14px; margin-bottom: 14px; }
.kpis { grid-template-columns: 1.15fr 1fr 1fr 1fr; }
.mid { grid-template-columns: 1.35fr 0.85fr 0.95fr; }
.low { grid-template-columns: 0.82fr 1.18fr; }
.kpi, .panel { padding: 16px 16px 14px; border-radius: 26px; }
.kpi-top, .panel-hd, .team li { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.kpi-top p, .panel h2 { font-weight: 650; }
.value { margin: 14px 0 8px; font-size: 40px; font-weight: 650; letter-spacing: -0.04em; }
.trend { font-size: 13px; opacity: 0.8; }
.call { margin: 10px 0 4px; font-size: 20px; font-weight: 650; letter-spacing: -0.03em; }
.panel .btn-primary { margin-top: 14px; }
.team { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.team li { justify-content: flex-start; }
.team b, .team small { display: block; }
.team small { color: var(--muted); font-size: 12px; }
.team li span:nth-child(2) { flex: 1; min-width: 0; }
.ava { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; font-size: 11px; font-weight: 700; }
.flow-card { cursor: pointer; }
.flow-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.search { max-width: 240px; }
table { width: 100%; border-collapse: collapse; margin-top: 8px; }
th { text-align: left; font-size: 13px; font-weight: 600; color: var(--muted); padding: 0 8px 8px; }
td { padding: 11px 8px; border-top: 1px solid var(--hairline); }
.click { cursor: pointer; }
.call-card { cursor: pointer; }
.table-card { margin-top: 0; }
@media (max-width: 1360px) {
  .kpis, .mid, .low { grid-template-columns: 1fr 1fr; }
  .mid .panel:first-child { grid-column: 1 / -1; }
}
</style>
