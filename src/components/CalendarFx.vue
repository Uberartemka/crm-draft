<script setup lang="ts">
import { createFx, type FxController } from 'festive-fx'
import { FestiveFx } from 'festive-fx/vue'
import { computed, defineExpose, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { isFireworksDay, useCalendarShow, type FxName } from '../calendarFx'

const SEEN_KEY = 'ks-home-fx-seen'
const { effects, tod, speed, clock, forced } = useCalendarShow()
const host = ref<HTMLElement | null>(null)
const ambient = ref<{ stop: () => void } | null>(null)
const phase = ref<'idle' | 'play' | 'drain'>('idle')
const bursting = ref(false)
let fireworks: FxController | null = null
const timers: number[] = []

const shown = computed(() => {
  const list: FxName[] = effects.value.filter((name) => name !== 'fireworks')
  if ((phase.value !== 'idle' && isFireworksDay(clock.value)) || effects.value.includes('fireworks')) list.push('fireworks')
  return list
})

function clearTimers() {
  for (const id of timers) window.clearTimeout(id)
  timers.length = 0
}

function salvo() {
  if (!fireworks || bursting.value) return
  bursting.value = true
  for (const gap of [0, 700, 1400, 2200, 3200, 4300, 5400]) {
    timers.push(window.setTimeout(() => fireworks?.burst(), gap))
  }
  timers.push(window.setTimeout(() => {
    bursting.value = false
  }, 7500))
}

function beginAmbient() {
  if (!forced.value && sessionStorage.getItem(SEEN_KEY) === '1') return
  sessionStorage.setItem(SEEN_KEY, '1')
  phase.value = 'play'
  timers.push(window.setTimeout(() => {
    ambient.value?.stop()
    phase.value = 'drain'
    timers.push(window.setTimeout(() => {
      phase.value = 'idle'
    }, 2400))
  }, 10000))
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
  beginAmbient()
})

watch(speed, (value) => fireworks?.update({ speed: value }))

onBeforeUnmount(() => {
  clearTimers()
  fireworks?.destroy()
  fireworks = null
})

defineExpose({ burst: salvo })
</script>

<template>
  <div ref="host" class="cal-root" :class="{ drain: phase === 'drain' }" :data-phase="phase">
    <FestiveFx
      v-if="phase !== 'idle'"
      ref="ambient"
      :key="shown.join(',')"
      class="cal-fx"
      :effect="shown"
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
      <div class="stage" :data-fx="shown.join(',')" :data-tod="tod" :data-burst="bursting ? '1' : '0'" :data-phase="phase">
        <slot />
      </div>
    </FestiveFx>
    <div v-else class="stage quiet" :data-fx="''" :data-tod="tod" :data-burst="bursting ? '1' : '0'" :data-phase="phase">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.cal-root { position: relative; display: flex; flex-direction: column; min-width: 0; min-height: 0; flex: 1; overflow: hidden; background-color: var(--calendar-bg); background-image: none; }
.cal-fx { flex: 1; display: flex; flex-direction: column; min-height: 0; background-color: var(--calendar-bg); background-image: none; }
.stage { position: relative; z-index: 1; display: flex; flex-direction: column; gap: inherit; min-height: inherit; min-width: 0; flex: 1; background-color: var(--calendar-bg); background-image: none; }
.cal-root :deep(canvas) { background-color: transparent; background-image: none; border: 0; }
.cal-root.drain :deep(canvas.festive-fx-canvas:not(.fx-fireworks)) {
  transition: transform 2.2s linear;
  transform: translateY(120%);
}
</style>
