<script setup lang="ts">
import { computed } from 'vue'
import { applyTheme, mode } from '../theme'

let serial = 0
const maskId = `sun-moon-${++serial}`
const dark = computed(() => mode.value === 'dark')

function toggle() {
  applyTheme(dark.value ? 'light' : 'dark')
}
</script>

<template>
  <button
    type="button"
    class="toggle"
    :class="{ dark }"
    :aria-pressed="dark"
    :aria-label="dark ? 'Включить светлую тему' : 'Включить тёмную тему'"
    @click="toggle"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <mask :id="maskId">
        <rect width="24" height="24" fill="#fff" />
        <circle class="bite" cx="25" cy="-1" r="6.5" fill="#000" />
      </mask>
      <g class="rays" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
        <line x1="12" y1="1.4" x2="12" y2="3.6" />
        <line x1="12" y1="20.4" x2="12" y2="22.6" />
        <line x1="1.4" y1="12" x2="3.6" y2="12" />
        <line x1="20.4" y1="12" x2="22.6" y2="12" />
        <line x1="4.5" y1="4.5" x2="6.1" y2="6.1" />
        <line x1="17.9" y1="17.9" x2="19.5" y2="19.5" />
        <line x1="17.9" y1="6.1" x2="19.5" y2="4.5" />
        <line x1="4.5" y1="19.5" x2="6.1" y2="17.9" />
      </g>
      <circle class="disc" cx="12" cy="12" r="4.6" fill="currentColor" :mask="`url(#${maskId})`" />
    </svg>
  </button>
</template>

<style scoped>
.toggle {
  width: 40px;
  height: 40px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid var(--line);
  background: var(--field);
  color: var(--ink);
  display: grid;
  place-items: center;
  cursor: pointer;
}
.toggle:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.toggle svg { width: 22px; height: 22px; display: block; }
.rays {
  transform-box: view-box;
  transform-origin: 12px 12px;
  transition: transform 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 360ms cubic-bezier(0.22, 1, 0.36, 1);
}
.bite {
  cx: 25;
  cy: -1;
  transition: cx 360ms cubic-bezier(0.22, 1, 0.36, 1), cy 360ms cubic-bezier(0.22, 1, 0.36, 1);
}
.toggle.dark .rays {
  opacity: 0;
  transform: scale(0.35) rotate(-30deg);
}
.toggle.dark .bite { cx: 16.5; cy: 7.5; }
@media (prefers-reduced-motion: reduce) {
  .rays, .bite { transition: none; }
}
</style>
