<script setup lang="ts">
import { computed, ref } from 'vue'
import ChartBox from '../components/ChartBox.vue'
import { chartTooltip, motionOn, type EChartsCoreOption } from '../charts'
import { formatMl, formatMlNum, formatPct, formatRub, formatSignedNum } from '../data/format'
import {
  managerById,
  managerTone,
  months,
  snapshot,
  yearFact,
  yearFactTotal,
  yearForecast,
  yearGoal,
  yearPlan,
  yearPlanTotal,
  type Period,
} from '../data/mock'

const period = ref<Period>('month')
const tab = ref<'sales' | 'team' | 'clients' | 'plan'>('sales')
const current = computed(() => snapshot[period.value])
const goal = Math.round(yearGoal * 100)
const radius = 78
const arc = Math.PI * radius
const dash = `${yearGoal * arc} ${arc}`
const projected = yearFactTotal + (yearForecast[11] ?? 0)
const decemberGap = (yearForecast[11] ?? 0) - (yearPlan[11] ?? 0)

const axisText = { color: '#445266', fontFamily: 'Jost, sans-serif' }

const salesOption = computed<EChartsCoreOption>(() => {
  const from = period.value === 'quarter' ? 'окт' : 'ноя'
  const to = period.value === 'quarter' ? 'дек' : 'ноя'
  return {
    animation: motionOn(),
    textStyle: { fontFamily: 'Jost, sans-serif', color: '#445266' },
    tooltip: { ...chartTooltip(), trigger: 'axis' },
    legend: {
      top: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: axisText,
    },
    grid: { left: 4, right: 8, top: 36, bottom: 4, containLabel: true },
    xAxis: {
      type: 'category',
      data: [...months],
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: axisText,
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 22,
      name: 'млн ₽',
      nameTextStyle: axisText,
      axisLabel: { ...axisText, formatter: (value: number) => formatMlNum(value) },
      splitLine: { lineStyle: { color: 'rgba(80,110,140,0.12)' } },
    },
    series: [
      {
        name: 'Факт',
        type: 'bar',
        data: yearFact,
        barMaxWidth: 18,
        itemStyle: { color: '#5694DF', borderRadius: [7, 7, 0, 0] },
        markArea: {
          silent: true,
          itemStyle: { color: 'rgba(86,148,223,0.10)' },
          data: [[{ xAxis: from }, { xAxis: to }]],
        },
      },
      {
        name: 'План',
        type: 'line',
        data: yearPlan,
        symbol: 'circle',
        symbolSize: 7,
        lineStyle: { width: 2, color: '#4390D6' },
        itemStyle: { color: '#4390D6' },
      },
      {
        name: 'Прогноз',
        type: 'line',
        data: yearForecast,
        symbol: 'diamond',
        symbolSize: 8,
        connectNulls: false,
        lineStyle: { width: 2, type: 'dashed', color: '#F19242' },
        itemStyle: { color: '#F19242' },
      },
    ],
  }
})

const shareOption = computed<EChartsCoreOption>(() => ({
  animation: motionOn(),
  tooltip: {
    ...chartTooltip(),
    trigger: 'item',
    formatter: (raw: unknown) => {
      const item = raw as { name?: string; value?: number }
      return `${item.name ?? ''}<br/>${formatRub(item.value ?? 0)}`
    },
  },
  legend: { bottom: 0, icon: 'circle', itemWidth: 8, itemHeight: 8, textStyle: axisText },
  series: [
    {
      type: 'pie',
      radius: ['58%', '78%'],
      center: ['50%', '44%'],
      label: { show: false },
      itemStyle: { borderColor: 'rgba(255,255,255,0.75)', borderWidth: 3, borderRadius: 6 },
      data: current.value.team.map((row) => ({
        name: managerById(row.id).name,
        value: row.revenue,
        itemStyle: { color: managerTone[row.id].chart },
      })),
    },
  ],
}))

const teamOption = computed<EChartsCoreOption>(() => ({
  animation: motionOn(),
  tooltip: { ...chartTooltip(), trigger: 'axis' },
  grid: { left: 4, right: 8, top: 16, bottom: 4, containLabel: true },
  xAxis: {
    type: 'category',
    data: current.value.team.map((row) => managerById(row.id).name),
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: axisText,
  },
  yAxis: {
    type: 'value',
    name: 'млн ₽',
    nameTextStyle: axisText,
    axisLabel: { ...axisText, formatter: (value: number) => formatMlNum(value) },
    splitLine: { lineStyle: { color: 'rgba(80,110,140,0.12)' } },
  },
  series: [
    {
      type: 'bar',
      barMaxWidth: 42,
      data: current.value.team.map((row) => ({
        value: Number((row.revenue / 1_000_000).toFixed(2)),
        itemStyle: { color: managerTone[row.id].chart, borderRadius: [8, 8, 0, 0] },
      })),
    },
  ],
}))

const segmentOption = computed<EChartsCoreOption>(() => ({
  animation: motionOn(),
  tooltip: { ...chartTooltip(), trigger: 'item' },
  legend: { bottom: 0, icon: 'circle', itemWidth: 8, itemHeight: 8, textStyle: axisText },
  color: ['#5694DF', '#13D8BC', '#E78C9D'],
  series: [
    {
      type: 'pie',
      radius: ['56%', '76%'],
      center: ['50%', '44%'],
      label: { show: false },
      itemStyle: { borderColor: 'rgba(255,255,255,0.75)', borderWidth: 3, borderRadius: 6 },
      data: current.value.segments,
    },
  ],
}))

const planRows = months.map((month, index) => {
  const plan = yearPlan[index] ?? 0
  const fact = yearFact[index]
  const forecast = yearForecast[index]
  const basis = fact ?? forecast
  return {
    month,
    plan,
    fact,
    forecast,
    delta: basis == null ? null : basis - plan,
  }
})
</script>

<template>
  <section>
    <div class="toolbar">
      <p class="lede">{{ current.lede }}</p>
      <div class="seg" role="group" aria-label="Период">
        <button type="button" data-period="month" :class="{ on: period === 'month' }" @click="period = 'month'">Ноябрь</button>
        <button type="button" data-period="quarter" :class="{ on: period === 'quarter' }" @click="period = 'quarter'">Квартал</button>
      </div>
    </div>

    <div class="kpis">
      <article v-for="kpi in current.kpis" :key="kpi.label" class="kpi glass lift">
        <p class="label">{{ kpi.label }}</p>
        <p class="value">{{ kpi.value }}</p>
        <p class="hint" :class="kpi.tone">{{ kpi.hint }}</p>
      </article>
    </div>

    <div class="tabs" role="tablist">
      <button type="button" role="tab" data-tab="sales" :aria-selected="tab === 'sales'" :class="{ on: tab === 'sales' }" @click="tab = 'sales'">Продажи</button>
      <button type="button" role="tab" data-tab="team" :aria-selected="tab === 'team'" :class="{ on: tab === 'team' }" @click="tab = 'team'">Менеджеры</button>
      <button type="button" role="tab" data-tab="clients" :aria-selected="tab === 'clients'" :class="{ on: tab === 'clients' }" @click="tab = 'clients'">Клиенты</button>
      <button type="button" role="tab" data-tab="plan" :aria-selected="tab === 'plan'" :class="{ on: tab === 'plan' }" @click="tab = 'plan'">План и факт</button>
    </div>

    <div v-if="tab === 'sales'" class="sales">
      <article class="glass panel chart-card">
        <header class="panel-hd">
          <h2>План, факт и прогноз</h2>
          <p>2026, млн ₽. Подсветка — выбранный период.</p>
        </header>
        <ChartBox :option="salesOption" height="340px" />
      </article>
      <div class="stack">
        <article class="glass panel prism">
          <header class="panel-hd">
            <h2>Цель года</h2>
            <p>январь–ноябрь</p>
          </header>
          <svg class="gauge" viewBox="0 0 200 126" role="img" :aria-label="`Выполнение цели ${goal}%`">
            <path d="M20 108 A78 78 0 0 1 180 108" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="14" stroke-linecap="round" />
            <path
              d="M20 108 A78 78 0 0 1 180 108"
              fill="none"
              stroke="#5694DF"
              stroke-width="14"
              stroke-linecap="round"
              :stroke-dasharray="dash"
            />
            <text x="100" y="98" text-anchor="middle">{{ goal }}%</text>
          </svg>
          <p class="center">{{ formatMl(yearFactTotal) }} из {{ formatMl(yearPlanTotal) }}</p>
          <p class="note center">Факт к годовому плану. Декабрь ещё в прогнозе.</p>
        </article>
        <article class="glass panel">
          <header class="panel-hd">
            <h2>Доля менеджеров</h2>
            <p>выручка периода</p>
          </header>
          <ChartBox :option="shareOption" height="240px" />
        </article>
      </div>
    </div>

    <div v-else-if="tab === 'team'" class="block">
      <div class="team">
        <article v-for="row in current.team" :key="row.id" class="glass lift person">
          <header>
            <span class="ava" :style="{ background: managerTone[row.id].bg, color: managerTone[row.id].fg }">
              {{ managerById(row.id).initials }}
            </span>
            <span>
              <b>{{ managerById(row.id).name }}</b>
              <small>{{ managerById(row.id).role }}</small>
            </span>
          </header>
          <p class="money">{{ formatRub(row.revenue) }}</p>
          <p class="note">маржа {{ formatRub(row.margin) }} · лиды {{ row.leads }}</p>
          <div class="load" :aria-label="`Загрузка ${row.load}%`">
            <span :style="{ width: `${row.load}%`, background: managerTone[row.id].chart }"></span>
          </div>
          <p class="note">загрузка {{ row.load }}%</p>
        </article>
      </div>
      <article class="glass panel">
        <header class="panel-hd">
          <h2>Выручка по менеджерам</h2>
          <p>те же доли, что в карточках</p>
        </header>
        <ChartBox :option="teamOption" height="280px" />
      </article>
    </div>

    <div v-else-if="tab === 'clients'" class="split">
      <article class="glass panel">
        <header class="panel-hd">
          <h2>Крупные учебные клиенты</h2>
          <p>не вся выручка периода</p>
        </header>
        <table class="data">
          <thead>
            <tr>
              <th>Компания</th>
              <th>Менеджер</th>
              <th class="r">Выручка</th>
              <th class="r">Маржа</th>
              <th>Последняя отгрузка</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="client in current.clients" :key="client.company">
              <td>{{ client.company }}</td>
              <td>{{ managerById(client.managerId).name }}</td>
              <td class="r">{{ formatRub(client.revenue) }}</td>
              <td class="r">{{ formatPct(client.marginPct, 0) }}</td>
              <td>{{ client.last }}</td>
            </tr>
          </tbody>
        </table>
      </article>
      <article class="glass panel">
        <header class="panel-hd">
          <h2>База клиентов</h2>
          <p>доля карточек</p>
        </header>
        <ChartBox :option="segmentOption" height="280px" />
      </article>
    </div>

    <div v-else class="block">
      <article class="glass panel">
        <header class="panel-hd">
          <h2>План и факт по месяцам</h2>
          <p>млн ₽, 2026</p>
        </header>
        <ChartBox :option="salesOption" height="260px" />
        <table class="data plan">
          <thead>
            <tr>
              <th>Месяц</th>
              <th class="r">План</th>
              <th class="r">Факт</th>
              <th class="r">Прогноз</th>
              <th class="r">Отклонение</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in planRows" :key="row.month">
              <td>{{ row.month }}</td>
              <td class="r">{{ formatMlNum(row.plan) }}</td>
              <td class="r">{{ row.fact == null ? '—' : formatMlNum(row.fact) }}</td>
              <td class="r">{{ row.forecast == null ? '—' : formatMlNum(row.forecast) }}</td>
              <td class="r" :class="row.delta == null ? '' : row.delta >= 0 ? 'up' : 'down'">
                {{ row.delta == null ? '—' : formatSignedNum(row.delta) }}
              </td>
            </tr>
          </tbody>
        </table>
      </article>
      <p class="callout glass">
        Прогноз декабря {{ formatMl(yearForecast[11] ?? 0) }}, на {{ formatMlNum(Math.abs(decemberGap)) }} млн
        {{ decemberGap < 0 ? 'ниже' : 'выше' }} плана. Если месяц закроется так, год выйдет около
        {{ formatMl(projected) }} при плане {{ formatMl(yearPlanTotal) }}.
      </p>
    </div>
  </section>
</template>

<style scoped>
.panel {
  padding: 16px 16px 12px;
}

.sales,
.split {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(280px, 0.8fr);
  gap: 16px;
  align-items: start;
}

.stack,
.block {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.gauge {
  width: 100%;
  height: 150px;
}

.gauge text {
  font-family: 'Jost', sans-serif;
  font-size: 28px;
  font-weight: 500;
  fill: var(--ink);
}

.center {
  text-align: center;
}

.team {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.person {
  padding: 14px;
}

.person header {
  display: flex;
  align-items: center;
  gap: 10px;
}

.person b,
.person small {
  display: block;
}

.person b {
  font-weight: 500;
}

.ava {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 600;
}

.money {
  margin: 14px 0 4px;
  font-size: 20px;
  font-weight: 500;
}

.load {
  height: 8px;
  margin: 12px 0 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.55);
  overflow: hidden;
}

.load span {
  display: block;
  height: 100%;
  border-radius: inherit;
}

.plan {
  margin-top: 8px;
}

.up {
  color: #176b56;
}

.down {
  color: #8a4456;
}

.callout {
  padding: 14px 16px;
  color: var(--ink-soft);
}

@media (max-width: 1320px) {
  .team {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 1180px) {
  .sales,
  .split {
    grid-template-columns: 1fr;
  }
}
</style>
