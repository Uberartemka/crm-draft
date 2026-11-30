<script setup lang="ts">
import { motion, useDragControls } from 'motion-v'
import { nextTick, useAttrs } from 'vue'
import { liftStyle, type DragPoint, type LiftBox } from '../kanbanDrag'

defineOptions({ inheritAttrs: false })

const props = defineProps<{ lifted: boolean; box: LiftBox | null }>()
const emit = defineEmits<{
  lift: [event: PointerEvent]
  move: [event: PointerEvent, info: DragPoint]
  drop: [event: PointerEvent, info: DragPoint]
}>()

const attrs = useAttrs()
const controls = useDragControls()

async function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return
  const target = event.target
  if (target instanceof Element && target.closest('button, a, input, textarea, select')) return
  emit('lift', event)
  await nextTick()
  controls.start(event)
}
</script>

<template>
  <Teleport to="body" :disabled="!lifted">
    <motion.article
      v-bind="attrs"
      class="kanban-lift"
      drag
      :drag-listener="false"
      :drag-controls="controls"
      :drag-momentum="false"
      :drag-snap-to-origin="true"
      :drag-elastic="0"
      :while-drag="{ scale: 1.03 }"
      :class="{ lifted }"
      :style="lifted ? liftStyle(props.box) : undefined"
      @pointerdown="onPointerDown"
      :on-drag="(event: PointerEvent, info: DragPoint) => emit('move', event, info)"
      :on-drag-end="(event: PointerEvent, info: DragPoint) => emit('drop', event, info)"
    >
      <slot />
    </motion.article>
  </Teleport>
</template>

<style scoped>
.kanban-lift {
  position: relative;
  overflow: hidden;
  text-align: left;
  color: inherit;
  border-radius: 18px;
  padding: 12px;
  background: var(--field);
  border: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: grab;
  touch-action: none;
}
.kanban-lift.on { outline: 2px solid var(--accent); }
.lifted {
  z-index: 1000;
  background: var(--lead-bg);
  box-shadow: 0 22px 48px rgba(16, 24, 32, 0.28);
  cursor: grabbing;
}
</style>
