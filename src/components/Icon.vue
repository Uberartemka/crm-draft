<script setup lang="ts">
defineProps<{
  name: 'home' | 'tasks' | 'cal' | 'chart' | 'user' | 'bell' | 'search' | 'arrow' | 'close' | 'play' | 'pause'
}>()
</script>

<template>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <template v-if="name === 'home'">
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
    </template>
    <template v-else-if="name === 'tasks'">
      <rect x="5" y="4" width="14" height="16" rx="2" />
      <path d="M8.5 12.2 11 14.6 15.8 9.5" />
    </template>
    <template v-else-if="name === 'cal'">
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3.5v3M16 3.5v3M4 9.5h16" />
    </template>
    <template v-else-if="name === 'chart'">
      <path d="M5 19V10M10 19V5M15 19v-6M20 19V8" />
    </template>
    <template v-else-if="name === 'user'">
      <circle cx="12" cy="8" r="3" />
      <path d="M5.5 19.2c1.4-2.6 3.6-3.7 6.5-3.7s5.1 1.1 6.5 3.7" />
    </template>
    <template v-else-if="name === 'bell'">
      <path d="M6 16.5h12l-1.2-2V10.2a4.8 4.8 0 0 0-9.6 0v4.3z" />
      <path d="M10 18.2a2 2 0 0 0 4 0" />
    </template>
    <template v-else-if="name === 'search'">
      <circle cx="11" cy="11" r="5.2" />
      <path d="m15.2 15.2 4.8 4.8" />
    </template>
    <template v-else-if="name === 'arrow'">
      <path d="M8 16 16 8M9 8h7v7" />
    </template>
    <template v-else-if="name === 'play'">
      <path d="M8 6.5v11l9-5.5-9-5.5z" />
    </template>
    <template v-else-if="name === 'pause'">
      <path d="M9 6.5v11M15 6.5v11" />
    </template>
    <template v-else>
      <path d="M7 7l10 10M17 7 7 17" />
    </template>
  </svg>
</template>
