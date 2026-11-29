<script setup lang="ts">
import { createFx, type FxController } from 'festive-fx'
import { FestiveFx } from 'festive-fx/vue'
import { defineExpose, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { isFireworksDay, isoDate, useCalendarShow } from '../calendarFx'

const { effects, tod, speed, clock, burstInterval } = useCalendarShow()
const host = ref<HTMLElement | null>(null)
const bursting = ref(false)
let fireworks: FxController | null = null
const timers: number[] = []

function clearTimers() {
  for (const id of timers) {
    window.clearTimeout(id)
    window.clearInterval(id)
  }
  timers.length = 0
}

function salvo() {
  if (!fireworks || bursting.value) return
  bursting.value = true
  for (const gap of [0, 800, 1600, 2500, 3600, 4800, 6000]) {
    timers.push(window.setTimeout(() => fireworks?.burst(), gap))
  }
  timers.push(window.setTimeout(() => {
    bursting.value = false
  }, 8000))
}

function arm() {
  clearTimers()
  bursting.value = false
  if (!fireworks || !isFireworksDay(clock.value)) return
  const every = burstInterval.value
  timers.push(window.setTimeout(() => {
    salvo()
    timers.push(window.setInterval(salvo, every))
  }, 3000))
}

onMounted(() => {
  const target = host.value
  if (!target) return
  fireworks = createFx({
    target,
    effect: 'fireworks',
    density: 0,
    ground: false,
    speed: speed.value,
    respectReducedMotion: false,
    zIndex: 7,
    fullscreen: false,
    interactive: false,
  })
  fireworks.canvas?.classList.add('fx-fireworks')
  arm()
})

watch(
  () => `${isoDate(clock.value)}|${burstInterval.value}|${isFireworksDay(clock.value)}`,
  () => {
    if (fireworks) arm()
  },
)
watch(speed, (value) => fireworks?.update({ speed: value }))

onBeforeUnmount(() => {
  clearTimers()
  fireworks?.destroy()
  fireworks = null
})

defineExpose({ burst: salvo })
</script>

<template>
  <div ref="host" class="cal-root">
    <FestiveFx
      :key="effects.join(',')"
      class="cal-fx"
      :class="`tod-${tod}`"
      :effect="effects"
      :density="1.15"
      :speed="speed"
      :size="1.15"
      :wind="0.22"
      :ground="false"
      :z-index="6"
      :fullscreen="false"
      :interactive="false"
      :respect-reduced-motion="false"
    >
      <div class="stage" :data-fx="effects.join(',')" :data-tod="tod" :data-burst="bursting ? '1' : '0'">
        <slot />
        <div v-if="tod === 'night'" class="night" aria-hidden="true" />
      </div>
    </FestiveFx>
  </div>
</template>

<style scoped>
.cal-root { position: relative; display: flex; flex-direction: column; min-width: 0; min-height: 0; flex: 1; }
.cal-fx { flex: 1; display: flex; flex-direction: column; min-height: 0; }
.stage { position: relative; z-index: 1; display: flex; flex-direction: column; gap: inherit; min-height: inherit; min-width: 0; flex: 1; }
.night {
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
  background: rgba(3, 8, 18, 0.34);
  border-radius: inherit;
}
</style>
