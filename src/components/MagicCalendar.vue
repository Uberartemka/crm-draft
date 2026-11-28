<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, onMounted, ref } from 'vue'
import SeasonParticles from './SeasonParticles.vue'
import { agendaOn, ensureLiveAgenda, executorOf, longDate, monthGrid, monthTitle, shiftMonth, weekdayLabels, type AgendaItem } from '../data/agenda'
import UserAvatar from './UserAvatar.vue'
import { holidayOn } from '../data/holidays'
import { themeForDate, type DecorMark } from '../data/holidayThemes'
import { birthdayOn } from '../data/mock'
import { openTask } from '../data/store'

const today = '2026-11-28'
const year = ref(2026)
const month = ref(10)
const selected = ref(today)

const cells = computed(() => monthGrid(year.value, month.value))
const selectedItems = computed(() => agendaOn(selected.value))
const headline = computed(() => selectedItems.value[0])
const selectedHoliday = computed(() => holidayOn(selected.value))
const selectedBirthday = computed(() => birthdayOn(selected.value))
const festiveEffect = computed(() => {
  if (selectedBirthday.value) return 'balloons' as const
  return themeForDate(selected.value)?.effect
})

function decorFor(date: string): DecorMark[] {
  const theme = themeForDate(date)
  if (!theme) return []
  if (date === selected.value) return theme.decor
  if (theme.effect === 'flags' && month.value === 5 && date.slice(5) === '06-12') return theme.decor
  return []
}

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
    <SeasonParticles :month="month" :effect="festiveEffect" />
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
        data-ctx="day"
        :data-ctx-date="cell.date"
        :class="{ out: cell.outside, today: cell.date === today, on: cell.date === selected }"
        role="gridcell"
        :aria-selected="cell.date === selected"
        :while-hover="{ scale: 1.08 }"
        :transition="{ type: 'spring', bounce: 0.2, duration: 0.25 }"
        @click="pick(cell.date, cell.outside)"
      >
        <motion.span v-if="cell.date === selected" class="blob" layout-id="magic-day" />
        <span v-if="decorFor(cell.date).length" class="garland" aria-hidden="true">
          <template v-for="(mark, index) in decorFor(cell.date)" :key="`${cell.date}-${mark}-${index}`">
            <svg v-if="mark === 'flag'" class="flag" viewBox="0 0 18 12"><path fill="#fff" d="M0 0h18v4H0z" /><path fill="#1d4ed8" d="M0 4h18v4H0z" /><path fill="#dc2626" d="M0 8h18v4H0z" /></svg>
            <i v-else class="mark">{{ mark === 'tree' ? '🎄' : mark === 'spark' ? '✨' : mark === 'star' ? '★' : mark === 'tulip' || mark === 'flower' ? '🌷' : mark === 'blin' ? '🥞' : mark === 'sun' ? '☀' : mark === 'ribbon' || mark === 'carnation' ? '🎗' : '•' }}</i>
          </template>
        </span>
        <span class="num">{{ cell.day }}</span>
        <span class="dots">
          <i v-if="holidayOn(cell.date)" class="holiday" :title="holidayOn(cell.date)?.name"></i>
          <i v-if="birthdayOn(cell.date)" class="bday" title="День рождения">🎂</i>
          <i v-for="color in dots(cell.date)" :key="color" :class="color"></i>
        </span>
      </motion.button>
    </div>
    <footer>
      <b :class="{ feast: selectedHoliday }">{{ selected.slice(8) }}</b>
      <div>
        <p>{{ longDate(selected) }}</p>
        <template v-if="selectedBirthday">
          <p class="greet">С днём рождения, {{ selectedBirthday.name }}! 🎉</p>
          <div class="cake" aria-hidden="true"><span></span><span></span><span></span><i></i></div>
        </template>
        <p v-else-if="selectedHoliday" class="feast-name">{{ selectedHoliday.transfer ? '↻' : (themeForDate(selected)?.icon || '★') }} {{ selectedHoliday.name }}</p>
        <button v-if="headline?.taskId" type="button" class="event" @click="openItem(headline)"><UserAvatar :id="executorOf(headline)" :size="16" /><span>{{ headline.title }}</span></button>
        <p v-else-if="headline" class="event static"><UserAvatar :id="executorOf(headline)" :size="16" /><span>{{ headline.title }}</span></p>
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
.dots .bday { width: auto; height: auto; background: transparent; font-size: 9px; line-height: 1; }
.garland { position: absolute; inset: -2px 0 auto; display: flex; justify-content: center; gap: 1px; z-index: 2; pointer-events: none; }
.flag { width: 11px; height: 8px; transform-origin: left center; animation: wave 1.15s ease-in-out infinite; }
.mark { font-size: 8px; line-height: 1; font-style: normal; }
.greet { color: #9a3d62; font-weight: 750; }
.cake { position: relative; width: 54px; height: 28px; margin-top: 4px; }
.cake i { position: absolute; left: 4px; right: 4px; bottom: 0; height: 16px; border-radius: 4px 4px 8px 8px; background: linear-gradient(#f3c7d8, #e39ab4); }
.cake span { position: absolute; bottom: 16px; width: 2px; height: 8px; background: #f6e27a; }
.cake span::after { content: ''; position: absolute; left: -2px; top: -5px; width: 6px; height: 6px; border-radius: 50%; background: #f59e0b; animation: flicker 0.45s ease-in-out infinite; }
.cake span:nth-child(1) { left: 12px; }
.cake span:nth-child(2) { left: 26px; animation-delay: 0.15s; }
.cake span:nth-child(3) { left: 40px; animation-delay: 0.28s; }
@keyframes wave { 50% { transform: rotate(-10deg) skewX(-8deg); } }
@keyframes flicker { 50% { transform: scale(0.7); opacity: 0.7; } }
@media (prefers-reduced-motion: reduce) {
  .flag, .cake span::after { animation: none; }
}
.feast, .feast-name { color: #1f8a4c; }
.feast-name { font-weight: 750; font-size: 13px; }
footer { border-top: 1px solid var(--hairline); padding-top: 10px; align-items: flex-start; }
footer b { font-size: 36px; line-height: 1; letter-spacing: -0.04em; }
footer p { margin: 0; color: var(--muted); font-size: 12px; }
.event { display: flex; align-items: center; gap: 6px; border: 0; background: transparent; padding: 0; text-align: left; font-weight: 750; color: var(--ink); }
.event.static { font-weight: 750; color: var(--ink); }
.quiet { color: var(--muted); }
</style>
