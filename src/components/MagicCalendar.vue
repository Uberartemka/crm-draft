<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, onMounted, ref } from 'vue'
import SeasonParticles from './SeasonParticles.vue'
import { agendaOn, ensureLiveAgenda, longDate, monthGrid, monthTitle, shiftMonth, weekdayLabels, type AgendaItem } from '../data/agenda'
import { holidayOn } from '../data/holidays'
import { openTask } from '../data/store'

const today = '2026-11-28'
const year = ref(2026)
const month = ref(10)
const selected = ref(today)

const cells = computed(() => monthGrid(year.value, month.value))
const selectedItems = computed(() => agendaOn(selected.value))
const headline = computed(() => selectedItems.value[0])
const selectedHoliday = computed(() => holidayOn(selected.value))

function dots(date: string): string[] {
  return [...new Set(agendaOn(date).map((item) => item.color))].slice(0, 3)
}

function shift(delta: number) {
  const next = shiftMonth(year.value, month.value, delta)
  year.value = next.year
  month.value = next.month
}

function goToday() {
  year.value = 2026
  month.value = 10
  selected.value = today
}

function pick(date: string, outside: boolean) {
  selected.value = date
  if (!outside) return
  const [y, m] = date.split('-').map(Number)
  year.value = y
  month.value = m - 1
}

function openItem(item: AgendaItem) {
  if (item.taskId) openTask(item.taskId)
}

function onKey(event: KeyboardEvent) {
  const [y, m, d] = selected.value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  if (event.key === 'ArrowRight') date.setUTCDate(date.getUTCDate() + 1)
  else if (event.key === 'ArrowLeft') date.setUTCDate(date.getUTCDate() - 1)
  else if (event.key === 'ArrowDown') date.setUTCDate(date.getUTCDate() + 7)
  else if (event.key === 'ArrowUp') date.setUTCDate(date.getUTCDate() - 7)
  else if (event.key === 'PageDown') {
    shift(1)
    return
  } else if (event.key === 'PageUp') {
    shift(-1)
    return
  } else return
  event.preventDefault()
  const iso = date.toISOString().slice(0, 10)
  year.value = date.getUTCFullYear()
  month.value = date.getUTCMonth()
  selected.value = iso
}

onMounted(() => { void ensureLiveAgenda() })
</script>

<template>
  <div class="magic" @keydown="onKey">
    <SeasonParticles :month="month" />
    <header>
      <h2>{{ monthTitle(year, month).split(' ')[0] }} <span>{{ year }}</span></h2>
      <div class="nav">
        <button v-if="selected !== today" type="button" class="today" @click="goToday">Сегодня</button>
        <button type="button" aria-label="Предыдущий месяц" @click="shift(-1)">‹</button>
        <button type="button" aria-label="Следующий месяц" @click="shift(1)">›</button>
      </div>
    </header>
    <div class="week" aria-hidden="true">
      <span v-for="label in weekdayLabels" :key="label">{{ label }}</span>
    </div>
    <div class="grid" role="grid">
      <motion.button
        v-for="cell in cells"
        :key="cell.date"
        type="button"
        class="day"
        :class="{ out: cell.outside, today: cell.date === today, on: cell.date === selected }"
        role="gridcell"
        :aria-selected="cell.date === selected"
        :while-hover="{ scale: 1.08 }"
        :transition="{ type: 'spring', bounce: 0.2, duration: 0.25 }"
        @click="pick(cell.date, cell.outside)"
      >
        <motion.span v-if="cell.date === selected" class="blob" layout-id="magic-day" />
        <span class="num">{{ cell.day }}</span>
        <span class="dots">
          <i v-if="holidayOn(cell.date)" class="holiday" :title="holidayOn(cell.date)?.name"></i>
          <i v-for="color in dots(cell.date)" :key="color" :class="color"></i>
        </span>
      </motion.button>
    </div>
    <footer>
      <b :class="{ feast: selectedHoliday }">{{ selected.slice(8) }}</b>
      <div>
        <p>{{ longDate(selected) }}</p>
        <p v-if="selectedHoliday" class="feast-name">{{ selectedHoliday.transfer ? '↻' : '★' }} {{ selectedHoliday.name }}</p>
        <button v-if="headline?.taskId" type="button" class="event" @click="openItem(headline)">{{ headline.title }}</button>
        <p v-else-if="headline" class="event static">{{ headline.title }}</p>
        <p v-else class="quiet">На этот день ничего нет</p>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.magic { position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.magic > :not(canvas) { position: relative; z-index: 1; }
header, .nav, footer { display: flex; align-items: center; gap: 8px; }
header { justify-content: space-between; }
h2 { font-size: 22px; letter-spacing: -0.03em; }
h2 span { color: var(--muted); font-weight: 650; }
.nav button { border: 0; background: transparent; color: var(--ink); font-size: 18px; padding: 0 4px; }
.today { color: var(--accent) !important; font-size: 13px !important; font-weight: 700; }
.week, .grid { display: grid; grid-template-columns: repeat(7, 1fr); }
.week span { text-align: center; color: var(--muted); font-size: 11px; text-transform: uppercase; }
.day {
  position: relative;
  border: 0;
  background: transparent;
  color: inherit;
  min-height: 36px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 2px 0;
}
.day.out { opacity: 0.35; }
.day.today:not(.on) .num { color: var(--accent); font-weight: 750; }
.num { position: relative; z-index: 1; font-size: 13px; font-variant-numeric: tabular-nums; }
.day.on .num { color: #fff; font-weight: 700; }
.blob {
  position: absolute;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--ink);
  top: 2px;
}
.day.today.on .blob { background: var(--accent); }
.dots { display: flex; gap: 2px; height: 4px; position: relative; z-index: 1; }
.dots i { width: 4px; height: 4px; border-radius: 50%; }
.dots .blue { background: #5694df; }
.dots .pink { background: #e78c9d; }
.dots .violet { background: #8b6fd6; }
.dots .amber { background: #f19242; }
.dots .green { background: #13d8bc; }
.dots .holiday { background: #d23b3b; width: 5px; height: 5px; }
.feast, .feast-name { color: #1f8a4c; }
.feast-name { font-weight: 750; font-size: 13px; }
footer { border-top: 1px solid var(--hairline); padding-top: 10px; align-items: flex-start; }
footer b { font-size: 36px; line-height: 1; letter-spacing: -0.04em; }
footer p { margin: 0; color: var(--muted); font-size: 12px; }
.event { border: 0; background: transparent; padding: 0; text-align: left; font-weight: 750; color: var(--ink); }
.event.static { font-weight: 750; color: var(--ink); }
.quiet { color: var(--muted); }
</style>
