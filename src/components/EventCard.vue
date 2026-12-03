<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { duplicateAgenda, executorOf, longDate, removeAgenda, type AgendaItem } from '../data/agenda'
import { managerById } from '../data/mock'
import UserAvatar from './UserAvatar.vue'
import { crm, openLead, openTask } from '../data/store'
import { leadLayout } from '../leadLayout'
import OverlayBackdrop from './OverlayBackdrop.vue'

const props = defineProps<{ item: AgendaItem | null }>()
const emit = defineEmits<{ close: []; edit: [AgendaItem] }>()

const held = ref<AgendaItem | null>(null)
const confirmDelete = ref(false)
let timer = 0
const shown = computed(() => props.item ?? held.value)
const executor = computed(() => (shown.value ? managerById(executorOf(shown.value)) : null))
const deal = computed(() => crm.deals.find((row) => row.id === shown.value?.leadId) ?? null)
const task = computed(() => crm.tasks.find((row) => row.id === shown.value?.taskId) ?? null)
const kindLabel: Record<string, string> = { call: 'Звонок', meet: 'Встреча', event: 'Событие', task: 'Задача' }

watch(() => props.item, (value) => {
  window.clearTimeout(timer)
  confirmDelete.value = false
  if (value) {
    held.value = value
    return
  }
  timer = window.setTimeout(() => {
    if (!props.item) held.value = null
  }, 220)
})

function when(item: AgendaItem): string {
  if (item.allDay) {
    return item.endDate && item.endDate !== item.date
      ? `${item.date.split('-').reverse().join('.')} – ${item.endDate.split('-').reverse().join('.')}, весь день`
      : `${longDate(item.date)}, весь день`
  }
  const end = item.endTime || ''
  const span = item.endDate && item.endDate !== item.date
    ? `${item.date.split('-').reverse().join('.')} ${item.time} – ${item.endDate.split('-').reverse().join('.')} ${end}`
    : `${longDate(item.date)}, ${item.time}${end ? `–${end}` : ''}`
  return span
}

function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !props.item) return
  event.preventDefault()
  event.stopImmediatePropagation()
  if (confirmDelete.value) {
    confirmDelete.value = false
    return
  }
  emit('close')
}

async function remove() {
  if (!shown.value) return
  await removeAgenda(shown.value)
  confirmDelete.value = false
  emit('close')
}

async function copy() {
  if (!shown.value) return
  await duplicateAgenda(shown.value)
  emit('close')
}

function openLinkedLead() {
  if (!deal.value) return
  emit('close')
  openLead(deal.value.id)
}

function openLinkedTask() {
  if (!task.value) return
  emit('close')
  openTask(task.value.id)
}

onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => {
  window.clearTimeout(timer)
  window.removeEventListener('keydown', onKey, true)
})

const sheetTransition = {
  opacity: { duration: 0.12, ease: 'easeOut' as const },
  layout: leadLayout.layout,
}
</script>

<template>
  <OverlayBackdrop :open="Boolean(item)" :z="42" @close="emit('close')">
    <motion.section
      v-if="shown"
      class="sheet"
      role="dialog"
      aria-modal="true"
      :aria-label="shown.title"
      :layout-id="`cal-event-${shown.id}`"
      :crossfade="false"
      :initial="{ opacity: 0 }"
      :animate="{ opacity: 1 }"
      :exit="{ opacity: 0 }"
      :transition="sheetTransition"
      @click.stop
    >
      <header>
        <div>
          <span class="badge" :class="shown.color">{{ kindLabel[shown.kind] || shown.kind }}</span>
          <h2>{{ shown.title }}</h2>
          <p>{{ when(shown) }}</p>
        </div>
        <button type="button" class="icon" aria-label="Закрыть" @click="emit('close')">×</button>
      </header>
      <div v-if="confirmDelete" class="confirm">
        <p>Удалить событие из календаря?</p>
        <div>
          <button type="button" class="btn-primary" @click="remove">Удалить</button>
          <button type="button" class="btn-ghost" @click="confirmDelete = false">Отмена</button>
        </div>
      </div>
      <dl>
        <div v-if="executor"><dt>Исполнитель</dt><dd class="who"><UserAvatar :id="executor.id" :size="22" /> {{ executor.full }}</dd></div>
        <div v-if="shown.location"><dt>Место</dt><dd>{{ shown.location }}</dd></div>
        <div v-if="shown.description"><dt>Описание</dt><dd>{{ shown.description }}</dd></div>
        <div v-if="shown.participants?.length"><dt>Участники</dt><dd>{{ shown.participants.join(', ') }}</dd></div>
        <div v-if="deal"><dt>Лид</dt><dd><button type="button" class="link" @click="openLinkedLead">{{ deal.company }}</button></dd></div>
        <div v-if="task"><dt>Задача</dt><dd><button type="button" class="link" @click="openLinkedTask">{{ task.title }}</button></dd></div>
      </dl>
      <footer>
        <button type="button" class="btn-ghost" @click="emit('edit', shown)">Изменить</button>
        <button type="button" class="btn-ghost" @click="copy">Дублировать</button>
        <button type="button" class="btn-primary" @click="confirmDelete = true">Удалить</button>
      </footer>
    </motion.section>
  </OverlayBackdrop>
</template>

<style scoped>
.sheet {
  position: relative;
  z-index: 1;
  width: min(560px, 100%);
  max-height: min(720px, calc(100vh - 40px));
  overflow: auto;
  border-radius: 28px;
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  box-shadow: var(--shadow);
  backdrop-filter: none;
  will-change: transform;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
header, footer, .confirm div { display: flex; gap: 8px; align-items: flex-start; }
header { justify-content: space-between; }
h2 { margin: 6px 0 4px; font-size: 22px; }
header p, dt { color: var(--muted); font-size: 13px; }
.icon { border: 1px solid var(--line); background: var(--field); width: 36px; height: 36px; border-radius: 50%; }
.badge { display: inline-flex; border-radius: 999px; padding: 3px 8px; font-size: 12px; font-weight: 700; }
.badge.blue { background: #d9e7f8; color: #1a4e86; }
.badge.pink { background: #f8e0e6; color: #8a3a4e; }
.badge.violet { background: #efe4fb; color: #6d28a8; }
.badge.amber { background: #fde7d4; color: #8a4e12; }
.badge.green { background: #d4f4ee; color: #0c6b5e; }
dl { margin: 0; display: flex; flex-direction: column; gap: 10px; }
dd { margin: 2px 0 0; }
.who { display: flex; align-items: center; gap: 8px; font-weight: 650; }
.link { border: 0; background: transparent; color: var(--accent); font-weight: 700; padding: 0; }
.confirm { padding: 12px 0; display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
footer { flex-wrap: wrap; }
@media (max-width: 860px) {
  .sheet { width: 100%; height: calc(100dvh - 16px); max-height: none; border-radius: 16px; }
}
</style>
