<script setup lang="ts">
import { motion } from 'motion-v'
import EventCalendar from '../components/EventCalendar.vue'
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
        <p class="note">События и сроки задач. Пустая ячейка создаёт запись.</p>
      </div>
    </header>
    <EventCalendar />
  </motion.div>
</template>
