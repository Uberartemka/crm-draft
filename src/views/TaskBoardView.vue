<script setup lang="ts">
import { motion } from 'motion-v'
import { onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import FireIcon from '../components/FireIcon.vue'
import Icon from '../components/Icon.vue'
import UrgentFire from '../components/UrgentFire.vue'
import { deals, managerById, taskColumns, type TaskKind, type TaskStatus } from '../data/mock'
import { crm, openLead, openTask, toggleTaskUrgent } from '../data/store'
import { leadLayout } from '../leadLayout'
import { tasksApi } from '../port/api'
import { ensureLive, liveTasks, taskColumn } from '../port/live'
import { isMockMode } from '../port/mode'
import { markScrolling } from '../kanbanScroll'

const route = useRoute()
const kindIcon: Record<TaskKind, 'phone' | 'cal' | 'file' | 'bill'> = {
  call: 'phone',
  meet: 'cal',
  quote: 'file',
  invoice: 'bill',
}
const kindLabel: Record<TaskKind, string> = {
  call: 'Звонок',
  meet: 'Встреча',
  quote: 'КП',
  invoice: 'Счёт',
}

const mock = isMockMode()

function cards(status: TaskStatus) {
  if (!mock) {
    return liveTasks.value
      .filter((task) => taskColumn(task) === status)
      .map((task) => ({
        id: `live-${task.id}`,
        liveId: task.id,
        title: task.title,
        kind: 'call' as TaskKind,
        status,
        dealId: '',
        due: (task.due_date || '').slice(0, 10),
        managerId: 'kol' as const,
        urgent: task.priority === 'urgent',
        companyName: task.assignee_name || (task.client_id ? `клиент #${task.client_id}` : 'без клиента'),
      }))
  }
  return crm.tasks
    .filter((task) => task.status === status)
    .map((task) => ({ ...task, liveId: 0, companyName: '' }))
}

function onFire(task: { id: string; liveId: number; urgent: boolean }) {
  if (!mock && task.liveId) {
    const next = task.urgent ? 'medium' : 'urgent'
    const row = liveTasks.value.find((item) => item.id === task.liveId)
    if (row) row.priority = next
    void tasksApi.update(task.liveId, { priority: next })
    return
  }
  toggleTaskUrgent(task.id)
}

onMounted(() => {
  if (!mock) void ensureLive()
})

function company(dealId: string): string {
  return deals.find((deal) => deal.id === dealId)?.company ?? dealId
}

watch(
  () => route.query.deal,
  (id) => {
    if (typeof id === 'string') openLead(id)
  },
  { immediate: true },
)
</script>

<template>
  <motion.div
    class="view"
    :initial="{ opacity: 0, y: 12 }"
    :animate="{ opacity: 1, y: 0 }"
    :exit="{ opacity: 0, y: -8 }"
    :transition="{ duration: 0.28 }"
  >
    <header class="page-head">
      <div>
        <h1>Задачи</h1>
        <p class="note">Доска задач. Карточка открывает задачу.</p>
      </div>
    </header>
    <div class="board">
      <section v-for="column in taskColumns" :key="column.id" class="col glass kanban-col">
        <header>
          <h2>{{ column.title }}</h2>
          <span>{{ cards(column.id).length }}</span>
        </header>
        <div class="kanban-scroll" @scroll="markScrolling">
          <motion.article
            v-for="task in cards(column.id)"
            :key="task.id"
            layout
            :layout-id="crm.openTaskId === task.id ? undefined : `task-${task.id}`"
            :crossfade="false"
            :transition="leadLayout"
            class="task"
            data-ctx="task"
            :data-ctx-id="task.id"
            :class="{ on: crm.openTaskId === task.id }"
            tabindex="0"
            @click="openTask(task.id)"
            @keydown.enter.prevent="openTask(task.id)"
          >
            <UrgentFire v-if="task.urgent" />
            <span class="kind"><Icon :name="kindIcon[task.kind]" /> {{ kindLabel[task.kind] }}</span>
            <span class="title">
              <b>{{ task.title }}</b>
              <button
                type="button"
                class="fire"
                :class="{ on: task.urgent }"
                :title="task.urgent ? 'Снять срочность' : 'Срочная'"
                :aria-label="task.urgent ? 'Снять срочность' : 'Срочная'"
                @click.stop="onFire(task)"
              ><FireIcon :lit="task.urgent" /></button>
            </span>
            <span class="meta">{{ task.companyName || company(task.dealId) }}</span>
            <span class="row">
              <span>до {{ task.due }}</span>
              <span>{{ managerById(task.managerId).name }}</span>
            </span>
          </motion.article>
        </div>
      </section>
    </div>
  </motion.div>
</template>

<style scoped>
.view {
  height: calc(100dvh - 208px);
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.page-head { flex: none; }
.board {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(4, minmax(220px, 1fr));
  gap: 12px;
  align-items: stretch;
  overflow-x: auto;
  overflow-y: hidden;
}
.col {
  padding: 12px 8px 12px 12px;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-radius: 24px;
  overflow: hidden;
}
.col header { display: flex; justify-content: space-between; gap: 8px; flex: none; }
.col h2 { font-size: 15px; font-weight: 700; }
.col header span { color: var(--muted); }
.kanban-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 4px;
}
.task {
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
  cursor: pointer;
}
.task > :not(canvas) { position: relative; z-index: 1; }
.task.on { outline: 2px solid var(--accent); }
.title {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 28px;
  align-items: start;
  column-gap: 8px;
}
.title b { min-width: 0; overflow-wrap: break-word; }
.fire {
  width: 28px;
  height: 22px;
  display: grid;
  place-items: center;
  justify-self: center;
  border: 0;
  background: transparent;
  opacity: 1;
  color: var(--muted);
  padding: 0;
  --flame-hot: #f59e0b;
  --flame-deep: #ea580c;
}
.fire:hover { color: color-mix(in srgb, var(--muted) 45%, var(--ink)); }
.fire.on { opacity: 1; color: #c2410c; }
:global([data-mode='dark']) .fire.on {
  --flame-hot: #fde047;
  --flame-deep: #f97316;
  color: #f59e0b;
}
.fire:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.kind { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); font-size: 12px; }
.kind svg { width: 14px; height: 14px; }
.meta, .row { color: var(--muted); font-size: 12px; }
.row { display: flex; justify-content: space-between; gap: 8px; }
@media (max-width: 900px) {
  .view { height: calc(100dvh - 188px); }
  .board { grid-template-columns: repeat(4, minmax(240px, 78vw)); }
}
</style>
