<script setup lang="ts">
import { motion } from 'motion-v'
import CountUp from './CountUp.vue'

defineProps<{ value: number; caption: string }>()
</script>

<template>
  <div class="gauge">
    <svg viewBox="0 0 200 118" role="img" :aria-label="caption">
      <path
        d="M20 100 A80 80 0 0 1 180 100"
        fill="none"
        stroke="var(--track)"
        stroke-width="14"
        stroke-linecap="round"
      />
      <motion.path
        d="M20 100 A80 80 0 0 1 180 100"
        fill="none"
        stroke="var(--accent)"
        stroke-width="14"
        stroke-linecap="round"
        :initial="{ pathLength: 0 }"
        :animate="{ pathLength: value }"
        :transition="{ duration: 1.05, ease: 'easeOut' }"
      />
    </svg>
    <p class="num"><CountUp :value="Math.round(value * 100)" />%</p>
    <p class="note">{{ caption }}</p>
  </div>
</template>

<style scoped>
.gauge {
  position: relative;
  text-align: center;
}

svg {
  width: 100%;
  height: 132px;
}

.num {
  margin-top: -28px;
  font-size: 32px;
  font-weight: 600;
  letter-spacing: -0.03em;
}

.note {
  color: var(--muted);
  font-size: 13px;
}
</style>
