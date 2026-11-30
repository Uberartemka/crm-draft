<script setup lang="ts">
import { motion } from 'motion-v'
import { onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import FireIcon from '../components/FireIcon.vue'
import Icon from '../components/Icon.vue'
import KanbanCard from '../components/KanbanCard.vue'
import UrgentFire from '../components/UrgentFire.vue'
import { deals, managerById, taskColumns, type TaskKind, type TaskStatus } from '../data/mock'
import { crm, moveTask, openLead, openTask, toggleTaskUrgent } from '../data/store'
import { dropTarget, type DragPoint, type LiftBox } from '../kanbanDrag'
import { leadLayout } from '../leadLayout'
import { tasksApi } from '../port/api'
import { ensureLive, liveTasks, moveLiveTask, taskColumn } from '../port/live'
import type { UserTask } from '../port/types'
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
const liftedId = ref<string | null>(null)
const liftBox = ref<LiftBox | null>(null)
const hover = ref<TaskStatus | null>(null)
let skipClick = false

function onLift(id: string, event: PointerEvent) {
  const el = event.currentTarget
  if (!(el instanceof HTMLElement)) return
  const rect = el.getBoundingClientRect()
  liftBox.value = { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
  liftedId.value = id
}

function onMove(id: string, info: DragPoint) {
  hover.value = (dropTarget(info.point.x, info.point.y, id, 'taskId', 'column')?.column as TaskStatus | undefined) ?? null
}

function liveStatus(column: TaskStatus): UserTask['status'] {
  if (column === 'doing') return 'in_progress'
  if (column === 'late') return 'blocked'
  if (column === 'done') return 'done'
  return 'todo'
}

function onDrop(id: string, info: DragPoint) {
  const moved = Math.hypot(info.offset.x, info.offset.y) > 8
  const hit = dropTarget(info.point.x, info.point.y, id, 'taskId', 'column')
  hover.value = null
  liftedId.value = null
  liftBox.value = null
  if (!moved) return
  skipClick = true
  if (!hit) return
  const status = hit.column as TaskStatus
  const beforeId = hit.beforeId === id ? null : hit.beforeId
  if (!mock && id.startsWith('live-')) {
    const before = beforeId?.startsWith('live-') ? Number(beforeId.slice(5)) : null
    void moveLiveTask(Number(id.slice(5)), liveStatus(status), before)
    return
  }
  moveTask(id, status, beforeId)
}

function onCardClick(id: string) {
  if (skipClick) {
    skipClick = false
    return
  }
  openTask(id)
}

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
        <p class="note">Доска задач. Карточку можно перетащить между колонками, щелчок открывает задачу.</p>
      </div>
    </header>
    <div class="board">
      <section v-for="column in taskColumns" :key="column.id" class="col glass kanban-col" :class="{ hot: hover === column.id }" :data-column="column.id">
        <header>
          <h2>{{ column.title }}</h2>
          <span>{{ cards(column.id).length }}</span>
        </header>
        <div class="kanban-scroll" @scroll="markScrolling">
          <template v-for="task in cards(column.id)" :key="task.id">
          <div v-if="liftedId === task.id" class="task placeholder" data-placeholder="1" :style="liftBox ? { height: `${liftBox.height}px` } : undefined"></div>
          <KanbanCard
            layout
            :layout-id="crm.openTaskId === task.id ? undefined : `task-${task.id}`"
            :crossfade="false"
            :transition="leadLayout"
            class="task"
            data-ctx="task"
            :data-ctx-id="task.id"
            :data-task-id="task.id"
            :class="{ on: crm.openTaskId === task.id }"
            :lifted="liftedId === task.id"
            :box="liftedId === task.id ? liftBox : null"
            tabindex="0"
            @lift="onLift(task.id, $event)"
            @move="(_event, info) => onMove(task.id, info)"
            @drop="(_event, info) => onDrop(task.id, info)"
            @click="onCardClick(task.id)"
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
          </KanbanCard>
          </template>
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
.col.hot { outline: 2px solid var(--accent); }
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
  cursor: grab;
  touch-action: none;
}
.task.placeholder {
  visibility: hidden;
  pointer-events: none;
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
