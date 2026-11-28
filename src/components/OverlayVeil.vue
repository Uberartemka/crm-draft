<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { overlayKind, overlayOpen } from '../composables/overlay'

const shown = ref(false)
const on = ref(false)
let frame = 0

watch(overlayOpen, async (open) => {
  window.cancelAnimationFrame(frame)
  if (open) {
    shown.value = true
    await nextTick()
    frame = requestAnimationFrame(() => {
      on.value = true
    })
    return
  }
  on.value = false
}, { immediate: true })

function finished(event: TransitionEvent) {
  if (event.propertyName !== 'opacity' || on.value) return
  shown.value = false
}

onBeforeUnmount(() => window.cancelAnimationFrame(frame))
</script>

<template>
  <Teleport to="body">
    <div
      v-if="shown"
      class="veil"
      :class="[overlayKind, { on }]"
      @transitionend="finished"
    />
  </Teleport>
</template>

<style scoped>
.veil {
  position: fixed;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  background: color-mix(in srgb, var(--bg-1) 28%, transparent);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  transition: opacity var(--overlay-duration) var(--overlay-ease);
}
.veil.on { opacity: 0.6; }
.veil.rail { z-index: 2; }
.veil.modal { z-index: 30; }
@media (prefers-reduced-motion: reduce) {
  .veil { transition: none; }
}
</style>
