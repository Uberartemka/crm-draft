<script setup lang="ts">
import { AnimatePresence, motion } from 'motion-v'
import { onBeforeUnmount, ref, watch } from 'vue'

const props = withDefaults(defineProps<{ open: boolean; z?: number; float?: boolean }>(), {
  z: 40,
  float: false,
})
const emit = defineEmits<{ close: [] }>()

const veil = ref(false)
let timer = 0

watch(
  () => props.open,
  (open) => {
    window.clearTimeout(timer)
    if (open) {
      veil.value = true
      return
    }
    timer = window.setTimeout(() => {
      veil.value = false
    }, 180)
  },
  { immediate: true },
)

onBeforeUnmount(() => window.clearTimeout(timer))
</script>

<template>
  <Teleport to="body">
    <div v-if="veil" class="blur" :style="{ zIndex: z }" />
  </Teleport>
  <Teleport to="body" :disabled="!float">
    <AnimatePresence>
      <motion.div
        v-if="open"
        class="dim"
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
.blur {
  position: fixed;
  inset: 0;
  pointer-events: none;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
.dim {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 20px;
  background: color-mix(in srgb, var(--bg-1) 28%, transparent);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
@media (max-width: 860px) {
  .dim { padding: 8px; }
}
</style>
