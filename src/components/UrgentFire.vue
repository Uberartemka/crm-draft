<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { mountUrgentFire } from '../urgentFire'

const canvas = ref<HTMLCanvasElement | null>(null)
let stop = () => {}

onMounted(() => {
  if (canvas.value) stop = mountUrgentFire(canvas.value)
})

onBeforeUnmount(() => stop())
</script>

<template>
  <canvas ref="canvas" class="urgent-fire" aria-hidden="true" />
</template>

<style scoped>
.urgent-fire {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 0;
  image-rendering: pixelated;
}
.urgent-fire.is-fallback {
  background: linear-gradient(90deg, rgba(220, 38, 38, 0.22), rgba(185, 28, 28, 0.35));
}
:global([data-mode='light']) .urgent-fire.is-fallback {
  background: linear-gradient(90deg, rgba(245, 158, 11, 0.4), rgba(234, 88, 12, 0.55));
}
</style>
