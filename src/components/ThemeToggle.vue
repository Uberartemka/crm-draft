<script setup lang="ts">
import { computed } from 'vue'
import { applyTheme, mode } from '../theme'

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
      <g class="sun">
        <circle cx="12" cy="12" r="4.2" fill="currentColor" />
        <g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <line x1="12" y1="1.1" x2="12" y2="3.7" />
          <line x1="12" y1="20.3" x2="12" y2="22.9" />
          <line x1="1.1" y1="12" x2="3.7" y2="12" />
          <line x1="20.3" y1="12" x2="22.9" y2="12" />
          <line x1="4.3" y1="4.3" x2="6.1" y2="6.1" />
          <line x1="17.9" y1="17.9" x2="19.7" y2="19.7" />
          <line x1="17.9" y1="6.1" x2="19.7" y2="4.3" />
          <line x1="4.3" y1="19.7" x2="6.1" y2="17.9" />
        </g>
      </g>
      <path class="moon" fill="currentColor" d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  </button>
</template>

<style scoped>
.toggle {
  width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--ink);
  display: grid;
  place-items: center;
  cursor: pointer;
}
.toggle:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.toggle svg { width: 26px; height: 26px; display: block; overflow: visible; }
.sun, .moon {
  transform-box: view-box;
  transform-origin: center;
  transition: opacity 1000ms ease, transform 1000ms ease;
}
.sun { opacity: 1; transform: scale(1) rotate(0deg); }
.moon { opacity: 0; transform: scale(0.45) rotate(-70deg); }
.toggle.dark .sun { opacity: 0; transform: scale(0.45) rotate(70deg); }
.toggle.dark .moon { opacity: 1; transform: scale(1) rotate(0deg); }
@media (prefers-reduced-motion: reduce) {
  .sun, .moon { transition: none; }
}
</style>
