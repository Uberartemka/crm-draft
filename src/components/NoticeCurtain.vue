<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { popOverlay, pushOverlay } from '../composables/overlay'
import UserAvatar from './UserAvatar.vue'
import type { Notice } from '../data/mock'

const props = defineProps<{
  open: boolean
  today: Notice[]
  earlier: Notice[]
}>()
const emit = defineEmits<{ close: []; open: [Notice]; clear: [] }>()
let overlayId = 0

function showVeil() {
  if (!overlayId) overlayId = pushOverlay('modal')
}

function hideVeil() {
  if (!overlayId) return
  popOverlay(overlayId)
  overlayId = 0
}

const shown = ref(false)
const ready = ref(false)
const on = ref(false)
const sheetRef = ref<HTMLElement | null>(null)
const origin = ref({ x: 210, y: -28, reach: 980 })
let frame = 0

function prefersMotion() {
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function measure() {
  const sheet = sheetRef.value
  const bell = document.querySelector('button[aria-label="Уведомления"]')
  if (!sheet || !(bell instanceof HTMLElement)) return
  const panel = sheet.getBoundingClientRect()
  const button = bell.getBoundingClientRect()
  const x = button.left + button.width / 2 - panel.left
  const y = button.top + button.height / 2 - panel.top
  const reach = Math.ceil(Math.hypot(Math.max(x, panel.width - x), Math.max(y, panel.height - y)) + 28)
  origin.value = { x, y, reach }
}

watch(() => props.open, async (open) => {
  window.cancelAnimationFrame(frame)
  if (open) {
    shown.value = true
    ready.value = false
    on.value = false
    await nextTick()
    measure()
    await nextTick()
    sheetRef.value?.getBoundingClientRect()
    ready.value = true
    await nextTick()
    sheetRef.value?.getBoundingClientRect()
    showVeil()
    if (!prefersMotion()) {
      on.value = true
      return
    }
    await nextTick()
    frame = requestAnimationFrame(() => {
      on.value = true
    })
    return
  }
  on.value = false
  hideVeil()
  if (!prefersMotion()) {
    shown.value = false
    ready.value = false
  }
}, { immediate: true })

function finished(event: TransitionEvent) {
  if (event.propertyName !== 'clip-path' || on.value) return
  shown.value = false
  ready.value = false
}

onBeforeUnmount(() => {
  window.cancelAnimationFrame(frame)
  hideVeil()
})
</script>

<template>
  <Teleport to="body">
    <div v-if="shown" class="curtain" data-curtain>
      <button type="button" class="hit" aria-label="Закрыть уведомления" @click="emit('close')" />
      <section
        ref="sheetRef"
        class="sheet"
        :class="{ ready, on }"
        role="dialog"
        aria-label="Уведомления"
        :style="{ clipPath: on ? `circle(${origin.reach}px at ${origin.x}px ${origin.y}px)` : `circle(0px at ${origin.x}px ${origin.y}px)` }"
        @transitionend="finished"
      >
        <button type="button" class="grab" aria-label="Свернуть" @click="emit('close')"><i></i></button>
        <header>
          <h2>Уведомления</h2>
          <button type="button" class="link" @click.stop="emit('clear')">Очистить всё</button>
        </header>
        <div class="body">
          <p v-if="!today.length && !earlier.length" class="empty">Пока тихо</p>
          <template v-if="today.length">
            <p class="label">Сегодня</p>
            <button v-for="item in today" :key="item.id" type="button" class="row" :class="{ read: item.read }" @click="emit('open', item)">
              <UserAvatar v-if="item.actorId" :id="item.actorId" :size="40" />
              <span>
                <b>{{ item.title }}</b>
                <small>{{ item.text }}</small>
                <small class="time">{{ item.time }}</small>
              </span>
            </button>
          </template>
          <template v-if="earlier.length">
            <p class="label">Раньше</p>
            <button v-for="item in earlier" :key="item.id" type="button" class="row" :class="{ read: item.read }" @click="emit('open', item)">
              <UserAvatar v-if="item.actorId" :id="item.actorId" :size="40" />
              <span>
                <b>{{ item.title }}</b>
                <small>{{ item.text }}</small>
                <small class="time">{{ item.time }}</small>
              </span>
            </button>
          </template>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.curtain { position: fixed; inset: 0; z-index: 50; }
.hit { position: absolute; inset: 0; z-index: 0; border: 0; background: transparent; }
.sheet {
  position: absolute;
  z-index: 1;
  top: 76px;
  right: 16px;
  left: auto;
  width: min(400px, calc(100vw - 32px));
  height: min(72vh, 680px);
  max-height: calc(100vh - 92px);
  display: flex;
  flex-direction: column;
  border-radius: 24px;
  background: color-mix(in srgb, var(--lead-bg) 88%, transparent);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  box-shadow: var(--shadow);
}
.sheet.ready { transition: clip-path var(--overlay-duration) var(--overlay-ease); }
.sheet > * {
  opacity: 0;
  transform: translateX(-16px);
}
.sheet.ready > * {
  transition:
    opacity var(--overlay-duration) var(--overlay-ease),
    transform var(--overlay-duration) var(--overlay-ease);
}
.sheet.on > * { opacity: 1; transform: none; }
.grab { border: 0; background: transparent; padding: 8px 0 0; }
.grab i { display: block; width: 36px; height: 4px; margin: 0 auto; border-radius: 99px; background: color-mix(in srgb, var(--muted) 55%, transparent); }
header { display: flex; align-items: center; gap: 12px; padding: 4px 22px 8px; }
h2 { font-size: 20px; }
.link { margin-left: auto; border: 0; background: transparent; color: var(--accent); font-weight: 700; }
.body { overflow: auto; padding: 0 14px 16px; }
.label { margin: 8px 8px 4px; color: var(--muted); font-size: 12px; }
.row {
  width: 100%;
  display: flex;
  gap: 12px;
  text-align: left;
  border: 0;
  border-radius: 20px;
  background: var(--lead-bg);
  color: var(--ink);
  padding: 12px 14px;
  margin-bottom: 8px;
  box-shadow: 0 1px 0 var(--hairline);
}
.row.read { opacity: 0.6; }
.row b, .row small { display: block; }
.row small { color: var(--muted); margin-top: 2px; }
.time { font-size: 12px; }
.empty { text-align: center; color: var(--muted); padding: 24px; }
@media (prefers-reduced-motion: reduce) {
  .sheet.ready, .sheet.ready > * { transition: none; }
}
</style>
