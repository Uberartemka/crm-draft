<script setup lang="ts">
defineProps<{
  name: 'dash' | 'funnel' | 'leads' | 'calls' | 'orders' | 'stock' | 'tasks' | 'chat' | 'bell' | 'search' | 'close'
}>()
</script>

<template>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <template v-if="name === 'dash'">
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
    </template>
    <template v-else-if="name === 'funnel'">
      <path d="M4 6.5h16" />
      <path d="M7 12h10" />
      <path d="M10 17.5h4" />
    </template>
    <template v-else-if="name === 'leads'">
      <rect x="3.5" y="4" width="6" height="16" rx="1.4" />
      <rect x="14.5" y="4" width="6" height="10" rx="1.4" />
    </template>
    <template v-else-if="name === 'calls'">
      <path d="M8 4.5h2.8l1.2 3-1.8 1.1a9.5 9.5 0 0 0 4.2 4.2l1.1-1.8 3 1.2V15a1.5 1.5 0 0 1-1.5 1.5A12.5 12.5 0 0 1 6.5 6 1.5 1.5 0 0 1 8 4.5z" />
    </template>
    <template v-else-if="name === 'orders'">
      <path d="M7 3.5h7l4.5 4.5V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z" />
      <path d="M14 3.5V8h4.5" />
    </template>
    <template v-else-if="name === 'stock'">
      <path d="M3.5 8 12 4.5 20.5 8 12 11.5 3.5 8z" />
      <path d="M3.5 8v8L12 19.5 20.5 16V8" />
      <path d="M12 11.5V19.5" />
    </template>
    <template v-else-if="name === 'tasks'">
      <rect x="5" y="4" width="14" height="16" rx="2" />
      <path d="M8.5 12.2 11 14.6 15.8 9.5" />
    </template>
    <template v-else-if="name === 'chat'">
      <path d="M5 6.5h14v8.5H9.2L5 18.2V6.5z" />
    </template>
    <template v-else-if="name === 'bell'">
      <path d="M6 16.5h12l-1.2-2V10.2a4.8 4.8 0 0 0-9.6 0v4.3z" />
      <path d="M10 18.2a2 2 0 0 0 4 0" />
    </template>
    <template v-else-if="name === 'search'">
      <circle cx="11" cy="11" r="5.2" />
      <path d="M15.2 15.2 20 20" />
    </template>
    <template v-else>
      <path d="M7 7l10 10M17 7 7 17" />
    </template>
  </svg>
</template>
