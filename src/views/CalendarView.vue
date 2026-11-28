<script setup lang="ts">
import { AnimatePresence, motion } from 'motion-v'
import { computed, ref } from 'vue'
import { calendarEvents, managerById } from '../data/mock'

const cursor = ref(new Date(2026, 10, 1))
const dir = ref(1)
const selected = ref('2026-11-28')
const weekdays = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']
const monthNames = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']

const label = computed(() => `${monthNames[cursor.value.getMonth()]} ${cursor.value.getFullYear()}`)
const key = computed(() => `${cursor.value.getFullYear()}-${cursor.value.getMonth()}`)

const cells = computed(() => {
  const year = cursor.value.getFullYear()
  const month = cursor.value.getMonth()
  const first = new Date(year, month, 1)
  const lead = (first.getDay() + 6) % 7
  const count = new Date(year, month + 1, 0).getDate()
  const days: Array<number | null> = []
  for (let index = 0; index < lead; index += 1) days.push(null)
  for (let day = 1; day <= count; day += 1) days.push(day)
  while (days.length % 7) days.push(null)
  return days
})

function iso(day: number): string {
  const month = String(cursor.value.getMonth() + 1).padStart(2, '0')
  return `${cursor.value.getFullYear()}-${month}-${String(day).padStart(2, '0')}`
}

function eventsOn(day: number) {
  return calendarEvents.filter((item) => item.date === iso(day))
}

const dayEvents = computed(() => calendarEvents.filter((item) => item.date === selected.value))

function shift(delta: number) {
  dir.value = delta
  const next = new Date(cursor.value.getFullYear(), cursor.value.getMonth() + delta, 1)
  cursor.value = next
  const month = String(next.getMonth() + 1).padStart(2, '0')
  const probe = `${next.getFullYear()}-${month}-01`
  if (!selected.value.startsWith(`${next.getFullYear()}-${month}`)) selected.value = probe
}

function isToday(day: number): boolean {
  return iso(day) === '2026-11-28'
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
        <h1>Календарь</h1>
        <p class="note">Звонки и встречи. Месяц листается.</p>
      </div>
      <div class="nav">
        <button type="button" class="btn-ghost" @click="shift(-1)">←</button>
        <strong>{{ label }}</strong>
        <button type="button" class="btn-ghost" @click="shift(1)">→</button>
      </div>
    </header>
    <div class="layout">
      <section class="glass panel">
        <div class="week">
          <span v-for="day in weekdays" :key="day">{{ day }}</span>
        </div>
        <div class="viewport">
          <AnimatePresence :custom="dir" mode="popLayout">
            <motion.div
              :key="key"
              class="grid"
              :initial="{ x: dir * 42, opacity: 0 }"
              :animate="{ x: 0, opacity: 1 }"
              :exit="{ x: dir * -42, opacity: 0 }"
              :transition="{ type: 'spring', stiffness: 320, damping: 34 }"
            >
              <button
                v-for="(day, index) in cells"
                :key="`${key}-${index}`"
                type="button"
                class="cell"
                :class="{ mute: !day, on: day && iso(day) === selected, today: day && isToday(day) }"
                :disabled="!day"
                @click="day && (selected = iso(day))"
              >
                <span v-if="day">{{ day }}</span>
                <i v-if="day && eventsOn(day).length" class="dot"></i>
              </button>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>
      <aside class="glass panel">
        <h2>{{ selected.split('-').reverse().join('.') }}</h2>
        <p v-if="dayEvents.length === 0" class="empty">На этот день звонков и встреч нет.</p>
        <ul>
          <li v-for="item in dayEvents" :key="item.id">
            <b>{{ item.time }}</b>
            <span>{{ item.title }}</span>
            <small>{{ managerById(item.managerId).name }} · {{ item.kind === 'call' ? 'звонок' : 'встреча' }}</small>
          </li>
        </ul>
      </aside>
    </div>
  </motion.div>
</template>

<style scoped>
.nav { display: flex; align-items: center; gap: 10px; text-transform: capitalize; }
.layout { display: grid; grid-template-columns: 1.5fr 0.7fr; gap: 14px; align-items: start; }
.panel { padding: 16px; border-radius: 26px; }
.week, .grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
.week { margin-bottom: 8px; color: var(--muted); font-size: 12px; text-align: center; }
.viewport { position: relative; min-height: 360px; }
.cell {
  min-height: 64px;
  border-radius: 16px;
  border: 1px solid transparent;
  background: var(--field);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 8px;
  gap: 6px;
}
.cell.mute { background: transparent; }
.cell.on { outline: 2px solid var(--accent); }
.cell.today span { color: var(--accent); font-weight: 800; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); }
ul { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
li { display: flex; flex-direction: column; gap: 2px; }
small { color: var(--muted); }
@media (max-width: 1100px) { .layout { grid-template-columns: 1fr; } }
</style>
