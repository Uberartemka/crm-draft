<script setup lang="ts">
import { LUCIDE_FLAME } from '../lucideFlame'

defineProps<{ lit?: boolean }>()
</script>

<template>
  <!-- Lucide flame, ISC. https://github.com/lucide-icons/lucide/blob/main/icons/flame.svg -->
  <svg class="flame" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      :d="LUCIDE_FLAME"
      :fill="lit ? '#EF4444' : 'none'"
      :stroke="lit ? 'none' : 'currentColor'"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
</template>

<style scoped>
.flame { width: 20px; height: 20px; display: block; overflow: visible; }
</style>
