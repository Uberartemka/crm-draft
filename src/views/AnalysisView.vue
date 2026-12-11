<script setup lang="ts">
import { motion } from 'motion-v'
import { computed } from 'vue'
import PillChart from '../components/PillChart.vue'
import SemiGauge from '../components/SemiGauge.vue'
import { formatScore } from '../data/format'
import { callBars, calls, managerById, objections, sentimentText } from '../data/mock'

const scored = calls.filter((call) => !call.missed)
const average = scored.reduce((sum, call) => sum + call.score, 0) / scored.length
const fresh = calls.filter((call) => call.kind === 'new').length
const known = calls.length - fresh
const maxTopic = Math.max(...objections.map((item) => item.value))

const split = computed(() => [
  { label: 'Новые', value: fresh, width: (fresh / calls.length) * 100 },
  { label: 'Действующие', value: known, width: (known / calls.length) * 100 },
])

function tone(sentiment: 'good' | 'neutral' | 'risk'): string {
  if (sentiment === 'good') return 'teal'
  if (sentiment === 'risk') return 'pink'
  return 'blue'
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
        <h1>Анализ звонков</h1>
        <p class="note">Журнал Tele2 и демо-разбор: оценка, новый или действующий клиент, короткий итог.</p>
      </div>
      <RouterLink class="btn-ghost" to="/reports/managers">Отчёт по менеджеру</RouterLink>
    </header>
    <div class="grid">
      <section class="glass panel">
        <h2>Звонки по дням</h2>
        <PillChart :bars="callBars" />
      </section>
      <section class="glass panel">
        <h2>Качество</h2>
        <SemiGauge :value="average / 10" :caption="`средняя оценка ${formatScore(average)} из 10`" />
      </section>
      <section class="glass panel">
        <h2>Новые и действующие</h2>
        <div class="stack">
          <motion.span
            v-for="(part, index) in split"
            :key="part.label"
            class="part"
            :class="index === 0 ? 'new' : 'old'"
            :initial="{ width: 0 }"
            :animate="{ width: `${part.width}%` }"
            :transition="{ type: 'spring', stiffness: 180, damping: 24, delay: 0.1 }"
          />
        </div>
        <p class="legend"><i class="new"></i> Новые · {{ fresh }} <i class="old"></i> Действующие · {{ known }}</p>
      </section>
      <section class="glass panel">
        <h2>Частые возражения</h2>
        <ul class="topics">
          <li v-for="topic in objections" :key="topic.name">
            <span>{{ topic.name }}</span>
            <span class="track"><motion.span :initial="{ scaleX: 0 }" :animate="{ scaleX: topic.value / maxTopic }" :transition="{ type: 'spring', stiffness: 220, damping: 24 }" /></span>
            <b>{{ topic.value }}</b>
          </li>
        </ul>
      </section>
    </div>
    <section class="glass panel list">
      <h2>Последние разборы</h2>
      <article v-for="call in calls" :key="call.id">
        <div>
          <b>{{ call.company }}</b>
          <p>{{ call.summary }}</p>
          <p class="note">{{ call.day }} {{ call.at }} · {{ managerById(call.managerId).name }} · {{ call.phone }} · {{ call.kind === 'new' ? 'новый' : 'действующий' }}</p>
        </div>
        <div class="side">
          <span class="chip" :class="tone(call.sentiment)">{{ call.missed ? 'Пропущен' : sentimentText[call.sentiment] }}</span>
          <strong v-if="!call.missed">{{ formatScore(call.score) }}</strong>
          <small>{{ call.next }}</small>
        </div>
      </article>
    </section>
  </motion.div>
</template>

<style scoped>
.grid { display: grid; grid-template-columns: 1.3fr 0.8fr; gap: 14px; }
.panel { padding: 16px; border-radius: 26px; }
.panel h2 { margin-bottom: 8px; font-weight: 700; }
.stack { display: flex; height: 18px; border-radius: 999px; overflow: hidden; background: var(--field); margin: 18px 0 10px; }
.part { display: block; height: 100%; transform-origin: left center; }
.part.new, i.new { background: var(--accent); }
.part.old, i.old { background: var(--bar); }
.legend { display: flex; gap: 8px; align-items: center; color: var(--muted); font-size: 13px; }
.legend i { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.topics { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.topics li { display: grid; grid-template-columns: 140px 1fr auto; gap: 8px; align-items: center; font-size: 13px; }
.track { height: 8px; border-radius: 999px; background: var(--field); overflow: hidden; }
.track span { display: block; height: 100%; background: var(--accent); transform-origin: left center; border-radius: inherit; }
.list { margin-top: 14px; display: flex; flex-direction: column; gap: 12px; }
.list article { display: flex; justify-content: space-between; gap: 16px; padding-top: 12px; border-top: 1px solid var(--hairline); }
.side { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; min-width: 180px; }
.side small { color: var(--muted); text-align: right; }
@media (max-width: 1100px) { .grid { grid-template-columns: 1fr; } }
</style>
