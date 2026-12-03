<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { crm, openLead } from '../../data/store'
import {
  cancelLeadTask,
  completeLeadTask,
  dueKind,
  shiftDue,
  snoozeLeadTask,
  trackedLeadTasks,
  type DueKind,
} from '../../services/leadTaskReminders'

const shownId = ref('')
const extendOpen = ref(false)
const manualDate = ref('')
let popTimer = 0
let pollTimer = 0

const current = computed(() => trackedLeadTasks.find((task) => task.id === shownId.value) ?? null)
const kind = computed<DueKind | null>(() => (current.value ? dueKind(current.value.due) : null))

function pick() {
  const leadId = crm.openLeadId
  if (!leadId) {
    shownId.value = ''
    return
  }
  const hit = trackedLeadTasks.find((task) => task.leadId === leadId && task.status !== 'done' && task.status !== 'cancelled' && dueKind(task.due))
  if (!hit) {
    shownId.value = ''
    extendOpen.value = false
    return
  }
  if (hit.id !== shownId.value) {
    extendOpen.value = false
    manualDate.value = hit.due.slice(0, 10)
  }
  shownId.value = hit.id
}

function arm() {
  window.clearTimeout(popTimer)
  popTimer = window.setTimeout(pick, 1200)
}

function applyDue(due: string) {
  if (!current.value || !due) return
  snoozeLeadTask(current.value.id, due)
  extendOpen.value = false
  shownId.value = ''
}

function finish() {
  if (!current.value) return
  completeLeadTask(current.value.id)
  shownId.value = ''
}

function cancel() {
  if (!current.value) return
  cancelLeadTask(current.value.id)
  shownId.value = ''
}

watch(() => crm.openLeadId, arm)
watch(trackedLeadTasks, () => {
  if (shownId.value) pick()
})

onMounted(() => {
  arm()
  pollTimer = window.setInterval(pick, 30_000)
})
onBeforeUnmount(() => {
  window.clearTimeout(popTimer)
  window.clearInterval(pollTimer)
})
</script>

<template>
  <aside v-if="current && kind" class="reminder" role="status" aria-label="Напоминание о задаче">
    <p class="badge" :class="kind">{{ kind === 'overdue' ? 'Просрочено' : 'Срок сегодня' }}</p>
    <h3>{{ current.title }}</h3>
    <p class="lead">{{ current.leadName }}</p>
    <button type="button" class="open" @click="openLead(current.leadId)">Открыть лид</button>
    <div v-if="extendOpen" class="extend">
      <div class="quick">
        <button type="button" @click="applyDue(shiftDue(1))">+1 день</button>
        <button type="button" @click="applyDue(shiftDue(3))">+3 дня</button>
        <button type="button" @click="applyDue(shiftDue(7))">+7 дней</button>
      </div>
      <label class="manual">
        <span>Новая дата</span>
        <input v-model="manualDate" type="date" aria-label="Новая дата" />
      </label>
      <button type="button" class="apply" @click="applyDue(manualDate)">Применить</button>
    </div>
    <div class="actions">
      <button type="button" class="ghost" @click="extendOpen = !extendOpen">Продлить</button>
      <button type="button" class="done" @click="finish">Пометить как выполненную</button>
      <button type="button" class="ghost" @click="cancel">Отменить</button>
    </div>
  </aside>
</template>

<style scoped>
.reminder {
  position: fixed;
  z-index: 90;
  right: 24px;
  bottom: 24px;
  width: min(380px, calc(100vw - 48px));
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-radius: 16px;
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  box-shadow: var(--shadow);
}
.badge {
  align-self: flex-start;
  margin: 0;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}
.badge.overdue { background: #ff4829; color: #fff; }
.badge.today { background: var(--accent); color: var(--accent-ink); }
h3 { margin: 0; font-size: 16px; letter-spacing: -0.02em; }
.lead { margin: 0; color: var(--muted); font-size: 13px; }
.open {
  align-self: flex-start;
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--accent);
  font-weight: 700;
}
.actions, .quick { display: flex; flex-wrap: wrap; gap: 8px; }
.actions button, .quick button, .apply {
  min-height: 42px;
  border-radius: 999px;
  padding: 8px 12px;
  font-weight: 600;
}
.ghost, .quick button, .apply {
  border: 1px solid var(--lead-line);
  background: var(--lead-bg);
}
.done { border: 0; background: var(--accent); color: var(--accent-ink); }
.extend {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 12px;
  background: var(--lead-side);
}
.manual { display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: var(--muted); }
.manual input {
  height: 42px;
  border-radius: 12px;
  border: 1px solid var(--lead-line);
  background: var(--lead-bg);
  padding: 0 12px;
  color: var(--ink);
}
</style>
