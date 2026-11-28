<script setup lang="ts">
import { AnimatePresence, motion } from 'motion-v'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DealDrawer from '../components/DealDrawer.vue'
import { formatRub } from '../data/format'
import { managerById, stages, type StageId } from '../data/mock'
import { crm, moveDeal } from '../data/store'

const route = useRoute()
const router = useRouter()
const board = ref<HTMLElement | null>(null)
const hover = ref<StageId | null>(null)
const selectedId = ref<string | null>(null)
const selected = computed(() => crm.deals.find((deal) => deal.id === selectedId.value) ?? null)

function cards(stage: StageId) {
  return crm.deals.filter((deal) => deal.stage === stage)
}

interface DragInfo {
  point: { x: number; y: number }
  offset: { x: number; y: number }
}

function stageAt(x: number, y: number, selfId: string): { stage: StageId; beforeId: string | null } | null {
  const stack = document.elementsFromPoint(x, y)
  let stage: StageId | null = null
  let beforeId: string | null = null
  for (const node of stack) {
    if (!(node instanceof HTMLElement)) continue
    if (node.dataset.dealId === selfId) continue
    if (!beforeId && node.dataset.dealId) beforeId = node.dataset.dealId
    const host = node.closest('[data-stage]')
    if (host instanceof HTMLElement && host.dataset.stage) {
      stage = host.dataset.stage as StageId
      break
    }
  }
  if (!stage) return null
  return { stage, beforeId }
}

function dragMove(id: string) {
  return (_event: PointerEvent, info: DragInfo) => onDrag(id, info)
}

function dragStop(id: string) {
  return (_event: PointerEvent, info: DragInfo) => onDragEnd(id, info)
}

function onDrag(id: string, info: DragInfo) {
  hover.value = stageAt(info.point.x, info.point.y, id)?.stage ?? null
}

function onDragEnd(id: string, info: DragInfo) {
  const moved = Math.hypot(info.offset.x, info.offset.y) > 8
  hover.value = null
  if (!moved) {
    open(id)
    return
  }
  const target = stageAt(info.point.x, info.point.y, id)
  if (!target) return
  moveDeal(id, target.stage, target.beforeId === id ? null : target.beforeId)
}

function open(id: string) {
  selectedId.value = id
  void router.replace({ path: '/tasks', query: { deal: id } })
}

function close() {
  selectedId.value = null
  void router.replace('/tasks')
}

function onStage(stage: StageId) {
  if (!selected.value) return
  moveDeal(selected.value.id, stage, null)
}

watch(
  () => route.query.deal,
  (id) => {
    selectedId.value = typeof id === 'string' ? id : null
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
        <p class="note">Доска сделок по воронке. Карточку можно перетащить между колонками.</p>
      </div>
    </header>
    <div ref="board" class="board">
      <section
        v-for="stage in stages"
        :key="stage.id"
        class="col glass"
        :class="{ hot: hover === stage.id }"
        :data-stage="stage.id"
      >
        <header>
          <h2>{{ stage.title }}</h2>
          <span>{{ cards(stage.id).length }}</span>
        </header>
        <motion.article
          v-for="deal in cards(stage.id)"
          :key="deal.id"
          layout
          :layout-id="deal.id"
          drag
          :drag-constraints="board || undefined"
          :drag-snap-to-origin="true"
          :drag-momentum="false"
          :drag-elastic="0.16"
          :while-drag="{ scale: 1.04, zIndex: 40 }"
          class="deal"
          :data-deal-id="deal.id"
          :on-drag="dragMove(deal.id)"
          :on-drag-end="dragStop(deal.id)"
        >
          <span class="id">{{ deal.id }}</span>
          <b>{{ deal.company }}</b>
          <span class="meta">{{ managerById(deal.managerId).name }}</span>
          <span class="sum">{{ formatRub(deal.sum) }}</span>
          <span class="ship" :class="{ on: deal.shipmentsPlus > 0 }">Отгрузка +{{ deal.shipmentsPlus }}</span>
        </motion.article>
      </section>
    </div>
    <AnimatePresence>
      <DealDrawer v-if="selected" :key="selected.id" :deal="selected" @close="close" @stage="onStage" />
    </AnimatePresence>
  </motion.div>
</template>

<style scoped>
.board {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
  align-items: start;
}
.col {
  padding: 12px;
  min-height: 280px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-radius: 24px;
}
.col.hot { outline: 2px solid var(--accent); }
.col header { display: flex; justify-content: space-between; gap: 8px; }
.col h2 { font-size: 15px; font-weight: 700; }
.col header span { color: var(--muted); }
.deal {
  position: relative;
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
.deal:active { cursor: grabbing; }
.id, .meta { color: var(--muted); font-size: 12px; }
.sum { font-weight: 700; }
.ship {
  align-self: flex-start;
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--muted) 12%, transparent);
  color: var(--muted);
  font-size: 12px;
}
.ship.on { background: color-mix(in srgb, var(--accent) 16%, white); color: var(--accent); }
@media (max-width: 1360px) {
  .board { grid-template-columns: repeat(5, minmax(180px, 1fr)); overflow-x: auto; }
}
</style>
