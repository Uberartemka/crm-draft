<script setup lang="ts">
import { computed, useId } from 'vue'
import { mode } from '../theme'

defineProps<{ lit?: boolean }>()

const grad = useId()
const glint = useId()
const hot = computed(() => (mode.value === 'dark' ? '#FDE047' : '#F59E0B'))
const deep = computed(() => (mode.value === 'dark' ? '#F97316' : '#EA580C'))
</script>

<template>
  <svg class="flame" viewBox="0 0 24 24" aria-hidden="true">
    <defs>
      <linearGradient :id="grad" x1="12" y1="1" x2="12" y2="23" gradientUnits="userSpaceOnUse">
        <stop offset="0%" :stop-color="hot" />
        <stop offset="100%" :stop-color="deep" />
      </linearGradient>
      <linearGradient :id="glint" x1="11" y1="8" x2="13" y2="18" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fff" stop-opacity="0.7" />
        <stop offset="70%" stop-color="#fff" stop-opacity="0" />
      </linearGradient>
    </defs>
    <path
      d="M12 1.6c.2 2.8-1.2 4.6-2.6 6.2C7.6 9.8 6.4 11.4 6.4 14c0 3.6 2.5 6.4 5.6 6.4s5.6-2.8 5.6-6.4c0-1.6-.6-3-1.5-4.2.2 1.8-.2 3.2-1.2 4.2-.6-2.4-1.6-4.2-3.3-6.6.2 2.2-.2 3.8-1.2 5.2-.8-1.2-1.2-2.4-1.2-3.6C9.6 7.4 10.8 4.6 12 1.6Z"
      :fill="lit ? `url(#${grad})` : 'none'"
      :stroke="lit ? 'none' : 'currentColor'"
      stroke-width="1.6"
      stroke-linejoin="round"
    />
    <path v-if="lit" d="M12 9.2c.6 1.6-.4 2.8-1.4 3.8-.5 1.4.2 2.8 1.4 2.8 1.4 0 2.2-1.2 2.2-2.6 0-1.2-.6-2.2-1.2-3-.2 1.2-.6 2-.1 1Z" :fill="`url(#${glint})`" />
  </svg>
</template>

<style scoped>
.flame { width: 20px; height: 20px; display: block; overflow: visible; }
</style>
