<script setup lang="ts">
import { AnimatePresence, motion } from 'motion-v'
import { useOverlay } from '../composables/overlay'

const props = withDefaults(defineProps<{ open: boolean; z?: number; float?: boolean; fill?: boolean }>(), {
  z: 40,
  float: false,
  fill: false,
})
const emit = defineEmits<{ close: [] }>()
useOverlay(() => props.open)
</script>

<template>
  <Teleport to="body" :disabled="!float">
    <AnimatePresence>
      <motion.div
        v-if="open"
        class="dim"
        :class="{ fill }"
        :style="{ zIndex: z + 1 }"
        :initial="{ opacity: 0 }"
        :animate="{ opacity: 1 }"
        :exit="{ opacity: 0 }"
        :transition="{ duration: 0.16, ease: 'easeOut' }"
        @click="emit('close')"
      >
        <slot />
      </motion.div>
    </AnimatePresence>
  </Teleport>
</template>

<style scoped>
.dim {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 20px;
  background: transparent;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.dim.fill {
  display: flex;
  padding: 12px;
}
.dim.fill :slotted(*) {
  flex: 1 1 auto;
  align-self: stretch;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
@media (max-width: 860px) {
  .dim { padding: 8px; }
  .dim.fill { padding: 8px; }
}
</style>
