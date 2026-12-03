<script setup lang="ts">
import { motion } from 'motion-v'
import { onBeforeUnmount, useAttrs } from 'vue'
import { liftStyle, type DragPoint, type LiftBox } from '../kanbanDrag'

defineOptions({ inheritAttrs: false })

const props = defineProps<{ lifted: boolean; box: LiftBox | null }>()
const emit = defineEmits<{
  lift: [box: LiftBox]
  move: [info: DragPoint]
  drop: [info: DragPoint]
}>()

const attrs = useAttrs()

/** Movement before a press becomes a drag. A click or double-click stays below this. */
const THRESHOLD = 6

type Session = {
  pointerId: number
  startX: number
  startY: number
  origin: LiftBox
  active: boolean
}

let session: Session | null = null
let suppressClick = false

function selection() {
  window.getSelection()?.removeAllRanges()
}

function armDrag() {
  document.body.classList.add('kanban-dragging')
  selection()
}

function disarmDrag() {
  document.body.classList.remove('kanban-dragging')
  selection()
}

function onSelectStart(event: Event) {
  if (session?.active) event.preventDefault()
}

function onNativeDragStart(event: Event) {
  if (session) event.preventDefault()
}

function onPointerMove(event: PointerEvent) {
  if (!session || event.pointerId !== session.pointerId) return
  if ((event.buttons & 1) === 0) {
    finish(event, false)
    return
  }
  const dx = event.clientX - session.startX
  const dy = event.clientY - session.startY
  if (!session.active) {
    if (Math.hypot(dx, dy) < THRESHOLD) return
    session.active = true
    armDrag()
    emit('lift', session.origin)
  }
  event.preventDefault()
  selection()
  const box: LiftBox = {
    left: session.origin.left + dx,
    top: session.origin.top + dy,
    width: session.origin.width,
    height: session.origin.height,
  }
  emit('move', {
    point: { x: event.clientX, y: event.clientY },
    offset: { x: dx, y: dy },
    box,
  })
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') finish(null, true)
}

function finish(event: PointerEvent | null, cancelled: boolean) {
  const current = session
  if (!current) return
  if (event && event.pointerId !== current.pointerId) return
  session = null
  removeListeners()
  disarmDrag()
  if (!current.active) return
  suppressClick = true
  const dx = event ? event.clientX - current.startX : 0
  const dy = event ? event.clientY - current.startY : 0
  emit('drop', {
    point: {
      x: event?.clientX ?? current.startX,
      y: event?.clientY ?? current.startY,
    },
    offset: cancelled ? { x: 0, y: 0 } : { x: dx, y: dy },
    cancelled,
    box: {
      left: current.origin.left + (cancelled ? 0 : dx),
      top: current.origin.top + (cancelled ? 0 : dy),
      width: current.origin.width,
      height: current.origin.height,
    },
  })
}

function onPointerUp(event: PointerEvent) {
  finish(event, false)
}

function onBlur() {
  finish(null, true)
}

function addListeners() {
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
  window.addEventListener('selectstart', onSelectStart)
  window.addEventListener('dragstart', onNativeDragStart)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('blur', onBlur)
}

function removeListeners() {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
  window.removeEventListener('selectstart', onSelectStart)
  window.removeEventListener('dragstart', onNativeDragStart)
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('blur', onBlur)
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0 || session) return
  const target = event.target
  if (target instanceof Element && target.closest('button, a, input, textarea, select, label')) return
  const el = event.currentTarget
  if (!(el instanceof HTMLElement)) return
  const rect = el.getBoundingClientRect()
  session = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    origin: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
    active: false,
  }
  addListeners()
}

function onClickCapture(event: MouseEvent) {
  if (!suppressClick) return
  suppressClick = false
  event.preventDefault()
  event.stopPropagation()
}

onBeforeUnmount(() => {
  if (!session) return
  session = null
  removeListeners()
  disarmDrag()
})
</script>

<template>
  <Teleport to="body" :disabled="!lifted">
    <motion.article
      v-bind="attrs"
      class="kanban-lift"
      :layout="!lifted"
      :class="{ lifted }"
      :style="lifted ? liftStyle(props.box) : undefined"
      @pointerdown="onPointerDown"
      @click.capture="onClickCapture"
      @dragstart.prevent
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
  user-select: none;
  -webkit-user-select: none;
}
.kanban-lift.on { outline: 2px solid var(--accent); }
.lifted {
  z-index: 1000;
  background: var(--lead-bg);
  box-shadow: 0 22px 48px rgba(16, 24, 32, 0.28);
  cursor: grabbing;
}
</style>

<style>
body.kanban-dragging,
body.kanban-dragging * {
  user-select: none !important;
  -webkit-user-select: none !important;
}
body.kanban-dragging {
  cursor: grabbing !important;
}
</style>
