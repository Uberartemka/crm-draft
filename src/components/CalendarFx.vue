<script setup lang="ts">
import { FestiveFx } from 'festive-fx/vue'
import { useCalendarShow } from '../calendarFx'

const { effects, tod, speed } = useCalendarShow()
</script>

<template>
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
    <div class="stage" :data-fx="effects.join(',')" :data-tod="tod">
      <slot />
      <div v-if="tod === 'night'" class="night" aria-hidden="true" />
    </div>
  </FestiveFx>
</template>

<style scoped>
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
