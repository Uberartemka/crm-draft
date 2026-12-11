<script setup lang="ts">
defineProps<{
  name:
    | 'warehouse'
    | 'home'
    | 'tasks'
    | 'cal'
    | 'chart'
    | 'user'
    | 'bell'
    | 'search'
    | 'arrow'
    | 'close'
    | 'play'
    | 'pause'
    | 'phone'
    | 'users'
    | 'pin'
    | 'file'
    | 'chat'
    | 'clip'
    | 'key'
    | 'trash'
    | 'leads'
    | 'bill'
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
    <template v-else-if="name === 'warehouse'">
      <path d="M3 9 12 4l9 5v11H3zM7 20V11h10v9M7 14h10M7 17h10" />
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
    <template v-else-if="name === 'phone'">
      <path d="M8 4.5h2.6l1 2.6-1.6 1a8.5 8.5 0 0 0 4.3 4.3l1-1.6 2.6 1V18a1.4 1.4 0 0 1-1.5 1.4A13 13 0 0 1 4.6 6.4 1.4 1.4 0 0 1 6 5z" />
    </template>
    <template v-else-if="name === 'users'">
      <circle cx="9" cy="8" r="2.4" />
      <path d="M4.8 18c.8-2.2 2.4-3.2 4.2-3.2s3.4 1 4.2 3.2" />
      <circle cx="16" cy="9" r="2" />
      <path d="M15.2 14.8c1.6.3 2.8 1.3 3.5 3.2" />
    </template>
    <template v-else-if="name === 'pin'">
      <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z" />
      <circle cx="12" cy="11" r="1.6" />
    </template>
    <template v-else-if="name === 'file'">
      <path d="M7 3.5h7l4.5 4.5V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z" />
      <path d="M14 3.5V8h4.5" />
    </template>
    <template v-else-if="name === 'chat'">
      <path d="M5 6.5h14v8.5H9.2L5 18.2V6.5z" />
    </template>
    <template v-else-if="name === 'clip'">
      <path d="M8.5 12.5 14 7a3 3 0 0 1 4.2 4.2l-7.2 7.2a4 4 0 0 1-5.6-5.6l6.4-6.4" />
    </template>
    <template v-else-if="name === 'key'">
      <circle cx="8" cy="14" r="3.2" />
      <path d="M11 14h9l-2 2M17 14v2" />
    </template>
    <template v-else-if="name === 'trash'">
      <path d="M5 7h14M9 7V5h6v2M8 7l.7 12h6.6L16 7" />
    </template>
    <template v-else-if="name === 'bill'">
      <rect x="6" y="3.5" width="12" height="17" rx="1.5" />
      <path d="M9 8h6M9 12h6M9 16h4" />
    </template>
    <template v-else-if="name === 'leads'">
      <path d="M5 7h14M5 12h14M5 17h10" />
    </template>
    <template v-else-if="name === 'close'">
      <path d="M7 7l10 10M17 7 7 17" />
    </template>
    <template v-else>
      <path d="M7 7l10 10M17 7 7 17" />
    </template>
  </svg>
</template>
