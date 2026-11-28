<script setup lang="ts">
import { useOverlay } from '../composables/overlay'
import UserAvatar from './UserAvatar.vue'
import type { Notice } from '../data/mock'

const props = defineProps<{
  open: boolean
  today: Notice[]
  earlier: Notice[]
}>()
const emit = defineEmits<{ close: []; open: [Notice]; clear: [] }>()
useOverlay(() => props.open)
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="curtain" data-curtain>
      <button type="button" class="hit" aria-label="Закрыть уведомления" @click="emit('close')" />
      <section class="sheet" role="dialog" aria-label="Уведомления">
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
  animation: slide var(--overlay-duration) var(--overlay-ease);
}
@keyframes slide { from { transform: translateX(110%); } }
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
  .sheet { animation: none; }
}
</style>
