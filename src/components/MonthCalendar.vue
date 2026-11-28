<script setup lang="ts">
import { AnimatePresence, motion } from 'motion-v'
import { computed, ref, watch } from 'vue'
import { calendarEvents } from '../data/mock'

const props = defineProps<{ modelValue: string; compact?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const weekdays = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']
const monthNames = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']

function parse(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return new Date(2026, 10, 1)
  return new Date(year, month - 1, day)
}

const cursor = ref(new Date(parse(props.modelValue).getFullYear(), parse(props.modelValue).getMonth(), 1))
const dir = ref(1)

watch(
  () => props.modelValue,
  (value) => {
    const next = parse(value)
    if (next.getFullYear() !== cursor.value.getFullYear() || next.getMonth() !== cursor.value.getMonth()) {
      cursor.value = new Date(next.getFullYear(), next.getMonth(), 1)
    }
  },
)

const label = computed(() => `${monthNames[cursor.value.getMonth()]} ${cursor.value.getFullYear()}`)
const key = computed(() => `${cursor.value.getFullYear()}-${cursor.value.getMonth()}`)

const cells = computed(() => {
  const year = cursor.value.getFullYear()
  const month = cursor.value.getMonth()
  const lead = (new Date(year, month, 1).getDay() + 6) % 7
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
  return calendarEvents.some((item) => item.date === iso(day))
}

function shift(delta: number) {
  dir.value = delta
  cursor.value = new Date(cursor.value.getFullYear(), cursor.value.getMonth() + delta, 1)
}

function pick(day: number) {
  emit('update:modelValue', iso(day))
}
</script>

<template>
  <div class="month" :class="{ compact }">
    <div class="nav">
      <button type="button" class="btn-ghost" aria-label="Предыдущий месяц" @click="shift(-1)">←</button>
      <strong>{{ label }}</strong>
      <button type="button" class="btn-ghost" aria-label="Следующий месяц" @click="shift(1)">→</button>
    </div>
    <div class="week">
      <span v-for="day in weekdays" :key="day">{{ day }}</span>
    </div>
    <div class="viewport">
      <AnimatePresence :custom="dir" mode="popLayout">
        <motion.div
          :key="key"
          class="grid"
          :initial="{ x: dir * 36, opacity: 0 }"
          :animate="{ x: 0, opacity: 1 }"
          :exit="{ x: dir * -36, opacity: 0 }"
          :transition="{ type: 'spring', stiffness: 320, damping: 34 }"
        >
          <button
            v-for="(day, index) in cells"
            :key="`${key}-${index}`"
            type="button"
            class="cell"
            :class="{ mute: !day, on: day && iso(day) === modelValue, today: day && iso(day) === '2026-11-28' }"
            :disabled="!day"
            @click="day && pick(day)"
          >
            <span v-if="day">{{ day }}</span>
            <i v-if="day && eventsOn(day)" class="dot"></i>
          </button>
        </motion.div>
      </AnimatePresence>
    </div>
  </div>
</template>

<style scoped>
.nav { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; text-transform: capitalize; }
.week, .grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
.week { margin-bottom: 8px; color: var(--muted); font-size: 12px; text-align: center; }
.viewport { position: relative; min-height: 280px; }
.cell {
  min-height: 52px;
  border-radius: 12px;
  border: 1px solid transparent;
  background: var(--field);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 6px;
  gap: 4px;
}
.cell.mute { background: transparent; }
.cell.on { outline: 2px solid var(--accent); }
.cell.today span { color: var(--accent); font-weight: 800; }
.dot { width: 6px; height: 6px; border-radius: 50%; background: var(--accent); }
.compact .viewport { min-height: 220px; }
.compact .cell { min-height: 36px; padding: 4px; }
</style>
