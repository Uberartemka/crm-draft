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
  background: linear-gradient(90deg, rgba(218, 58, 0, 0.16), rgba(218, 58, 0, 0.28));
}
</style>
