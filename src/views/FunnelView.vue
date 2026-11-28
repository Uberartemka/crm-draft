<script setup lang="ts">
import { computed, ref } from 'vue'
import ChartBox from '../components/ChartBox.vue'
import { chartTooltip, motionOn, type EChartsCoreOption } from '../charts'
import { formatPct } from '../data/format'
import { funnels, managerById, managerTone, managers, meetings, type Period } from '../data/mock'

const period = ref<Period>('month')
const stages = computed(() => funnels[period.value])
const first = computed(() => stages.value[0]?.count ?? 1)
const last = computed(() => stages.value[stages.value.length - 1]?.count ?? 0)
const through = computed(() => (last.value / first.value) * 100)

function conversion(index: number): string {
  const current = stages.value[index]?.count ?? 0
  const next = stages.value[index + 1]?.count ?? 0
  if (!current) return '0%'
  return formatPct((next / current) * 100)
}

function width(count: number): string {
  const ratio = count / first.value
  return `${Math.max(46, Math.round(42 + ratio * 58))}%`
}

const axisText = { color: '#445266', fontFamily: 'Jost, sans-serif' }

const pieOption = computed<EChartsCoreOption>(() => ({
  animation: motionOn(),
  tooltip: { ...chartTooltip(), trigger: 'item' },
  legend: { bottom: 0, icon: 'circle', itemWidth: 8, itemHeight: 8, textStyle: axisText },
  series: [
    {
      type: 'pie',
      radius: ['54%', '76%'],
      center: ['50%', '44%'],
      label: { show: false },
      itemStyle: { borderColor: 'rgba(255,255,255,0.75)', borderWidth: 3, borderRadius: 6 },
      data: managers.map((person) => ({
        name: person.name,
        value: meetings[period.value][person.id],
        itemStyle: { color: managerTone[person.id].chart },
      })),
    },
  ],
}))

const held = computed(() => Object.values(meetings[period.value]).reduce((sum, value) => sum + value, 0))
</script>

<template>
  <section>
    <div class="toolbar">
      <p class="lede">
        Пять ступеней от звонка до отгрузки. Числа убывают на каждом шаге и собраны как учебный пример, не как выгрузка АТС.
      </p>
      <div class="seg" role="group" aria-label="Период">
        <button type="button" :class="{ on: period === 'month' }" @click="period = 'month'">Ноябрь</button>
        <button type="button" :class="{ on: period === 'quarter' }" @click="period = 'quarter'">Квартал</button>
      </div>
    </div>

    <div class="layout">
      <article class="glass panel">
        <header class="panel-hd">
          <h2>Воронка</h2>
          <p>сквозная конверсия {{ formatPct(through) }}</p>
        </header>
        <ol class="funnel">
          <li v-for="(stage, index) in stages" :key="stage.name">
            <div class="bar glass" :style="{ width: width(stage.count) }">
              <span class="count">{{ stage.count }}</span>
              <span>{{ stage.name }}</span>
            </div>
            <p v-if="index < stages.length - 1" class="conv">
              <strong>{{ conversion(index) }}</strong>
              <span>в «{{ stages[index + 1]?.name }}»</span>
            </p>
          </li>
        </ol>
      </article>

      <article class="glass panel">
        <header class="panel-hd">
          <h2>Проведённые встречи</h2>
          <p>{{ held }} · сходится с этапом «Встреча»</p>
        </header>
        <ChartBox :option="pieOption" height="300px" />
        <ul class="legend">
          <li v-for="person in managers" :key="person.id">
            <i :style="{ background: managerTone[person.id].chart }"></i>
            <span>{{ managerById(person.id).name }}</span>
            <b>{{ meetings[period][person.id] }}</b>
          </li>
        </ul>
      </article>
    </div>
  </section>
</template>

<style scoped>
.panel {
  padding: 16px;
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(300px, 0.8fr);
  gap: 16px;
  align-items: start;
}

.funnel {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
}

.funnel li {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 64px;
  padding: 12px 16px;
  border-radius: 18px;
}

.count {
  font-size: 22px;
  font-weight: 500;
}

.conv {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  margin: 0;
  padding: 7px 0 8px;
  color: var(--muted);
  font-size: 12.5px;
}

.conv strong {
  color: var(--ink-soft);
  font-weight: 500;
}

.legend {
  list-style: none;
  margin: 4px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.legend li {
  display: grid;
  grid-template-columns: 10px 1fr auto;
  gap: 8px;
  align-items: center;
}

.legend i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.legend b {
  font-weight: 500;
}

@media (max-width: 1180px) {
  .layout {
    grid-template-columns: 1fr;
  }
}
</style>
