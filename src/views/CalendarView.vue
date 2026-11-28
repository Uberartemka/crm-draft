<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, ref } from 'vue'
import MonthCalendar from '../components/MonthCalendar.vue'
import { calendarEvents, managerById } from '../data/mock'

const selected = ref('2026-11-28')
const dayEvents = computed(() => calendarEvents.filter((item) => item.date === selected.value))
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
    </header>
    <div class="layout">
      <section class="glass panel">
        <MonthCalendar v-model="selected" />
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
.layout { display: grid; grid-template-columns: 1.5fr 0.7fr; gap: 14px; align-items: start; }
.panel { padding: 16px; border-radius: 26px; }
ul { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
li { display: flex; flex-direction: column; gap: 2px; }
small { color: var(--muted); }
@media (max-width: 1100px) { .layout { grid-template-columns: 1fr; } }
</style>
