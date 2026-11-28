<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { formatRub } from '../data/format'
import { managerById, stages, type StageId } from '../data/mock'
import { crm, moveDeal, openLead } from '../data/store'
import { isMockMode } from '../port/mode'
import { ensureLive, liveLeadColumns, liveLeads, moveLiveLead } from '../port/live'
import { markScrolling } from '../kanbanScroll'
import { leadLayout } from '../leadLayout'

const route = useRoute()
const board = ref<HTMLElement | null>(null)
const hover = ref<StageId | null>(null)
let skipClick = false

const mock = isMockMode()
const columns = computed(() => (mock ? stages.map((item) => ({ id: item.id, title: item.title })) : liveLeadColumns))

function cards(stage: string) {
  return crm.deals.filter((deal) => deal.stage === stage)
}

function liveCards(status: string) {
  return liveLeads.value.filter((lead) => lead.status === status)
}

onMounted(() => {
  if (!mock) void ensureLive()
})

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
    openLead(id)
    return
  }
  skipClick = true
  if (!mock) {
    const target = stageAt(info.point.x, info.point.y, id)
    if (target) void moveLiveLead(id, target.stage)
    return
  }
  const target = stageAt(info.point.x, info.point.y, id)
  if (!target) return
  moveDeal(id, target.stage, target.beforeId === id ? null : target.beforeId)
}

function onCardClick(id: string) {
  if (skipClick) {
    skipClick = false
    return
  }
  openLead(id)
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
        <h1>Лиды</h1>
        <p class="note">Доска сделок по воронке. Карточку можно перетащить между колонками.</p>
      </div>
    </header>
    <div ref="board" class="board">
      <section
        v-for="stage in columns"
        :key="stage.id"
        class="col glass kanban-col"
        :class="{ hot: hover === stage.id }"
        :data-stage="stage.id"
      >
        <header>
          <h2>{{ stage.title }}</h2>
          <span>{{ mock ? cards(stage.id).length : liveCards(stage.id).length }}</span>
        </header>
        <div class="kanban-scroll" @scroll="markScrolling">
        <template v-if="!mock">
          <button
            v-for="lead in liveCards(stage.id)"
            :key="lead.id"
            type="button"
            class="deal live"
            @click="openLead(String(lead.id))"
          >
            <span class="id">#{{ lead.id }}</span>
            <b>{{ lead.name }}</b>
            <span class="meta">{{ lead.assigned_name || 'не назначен' }}</span>
            <span class="meta">{{ lead.city || lead.region || lead.status }}</span>
          </button>
          <p v-if="liveCards(stage.id).length === 0" class="meta">Пусто</p>
        </template>
        <template v-else>
        <motion.article
          v-for="deal in cards(stage.id)"
          :key="deal.id"
          layout
          :layout-id="crm.openLeadId === deal.id ? undefined : `lead-${deal.id}`"
          :crossfade="false"
          :transition="leadLayout"
          drag
          :drag-constraints="board || undefined"
          :drag-snap-to-origin="true"
          :drag-momentum="false"
          :drag-elastic="0.16"
          :while-drag="{ scale: 1.04, zIndex: 40 }"
          class="deal"
          data-ctx="lead"
          :data-ctx-id="deal.id"
          :data-deal-id="deal.id"
          :on-drag="dragMove(deal.id)"
          :on-drag-end="dragStop(deal.id)"
          @click="onCardClick(deal.id)"
        >
          <span class="id">{{ deal.id }}</span>
          <b>{{ deal.company }}</b>
          <span class="meta">{{ managerById(deal.managerId).name }}</span>
          <span class="sum">{{ formatRub(deal.sum) }}</span>
          <span class="ship" :class="{ on: deal.shipmentsPlus > 0 }">Отгрузка +{{ deal.shipmentsPlus }}</span>
        </motion.article>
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
  grid-template-columns: repeat(5, minmax(220px, 1fr));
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
.kanban-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 4px;
}
.col.hot { outline: 2px solid var(--accent); }
.col header { display: flex; justify-content: space-between; gap: 8px; flex: none; }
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
  will-change: transform;
}
.deal:active { cursor: grabbing; }
.deal.live { cursor: pointer; width: 100%; text-align: left; color: inherit; }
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
@media (max-width: 900px) {
  .view { height: calc(100dvh - 188px); }
  .board { grid-template-columns: repeat(5, minmax(240px, 78vw)); }
}
</style>
