<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import KanbanCard from '../components/KanbanCard.vue'
import { formatRub } from '../data/format'
import { managerById, stages, type StageId } from '../data/mock'
import { crm, moveDeal, openLead } from '../data/store'
import { dropTarget, type DragPoint, type LiftBox } from '../kanbanDrag'
import { isMockMode } from '../port/mode'
import { ensureLive, liveLeadColumns, liveLeads, moveLiveLead } from '../port/live'
import { markScrolling } from '../kanbanScroll'
import { leadLayout } from '../leadLayout'

const route = useRoute()
const hover = ref<StageId | null>(null)
const liftedId = ref<string | null>(null)
const liftBox = ref<LiftBox | null>(null)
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

function onLift(id: string, event: PointerEvent) {
  const el = event.currentTarget
  if (!(el instanceof HTMLElement)) return
  const rect = el.getBoundingClientRect()
  liftBox.value = { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
  liftedId.value = id
}

function stageAt(id: string, info: DragPoint) {
  const hit = dropTarget(info.point.x, info.point.y, id, 'dealId', 'stage')
  if (!hit) return null
  return { stage: hit.column as StageId, beforeId: hit.beforeId }
}

function onDrag(id: string, info: DragPoint) {
  hover.value = stageAt(id, info)?.stage ?? null
}

function onDragEnd(id: string, info: DragPoint) {
  const moved = Math.hypot(info.offset.x, info.offset.y) > 8
  const target = stageAt(id, info)
  hover.value = null
  liftedId.value = null
  liftBox.value = null
  if (!moved) {
    openLead(id)
    return
  }
  skipClick = true
  if (!target) return
  if (!mock) {
    void moveLiveLead(id, target.stage)
    return
  }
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
    <div class="board">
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
        <template v-for="deal in cards(stage.id)" :key="deal.id">
        <div v-if="liftedId === deal.id" class="deal placeholder" data-placeholder="1" :style="liftBox ? { height: `${liftBox.height}px` } : undefined"></div>
        <KanbanCard
          layout
          :layout-id="crm.openLeadId === deal.id ? undefined : `lead-${deal.id}`"
          :crossfade="false"
          :transition="leadLayout"
          class="deal"
          data-ctx="lead"
          :data-ctx-id="deal.id"
          :data-deal-id="deal.id"
          :lifted="liftedId === deal.id"
          :box="liftedId === deal.id ? liftBox : null"
          @lift="onLift(deal.id, $event)"
          @move="(_event, info) => onDrag(deal.id, info)"
          @drop="(_event, info) => onDragEnd(deal.id, info)"
          @click="onCardClick(deal.id)"
        >
          <span class="id">{{ deal.id }}</span>
          <b>{{ deal.company }}</b>
          <span class="meta">{{ managerById(deal.managerId).name }}</span>
          <span class="sum">{{ formatRub(deal.sum) }}</span>
          <span class="ship" :class="{ on: deal.shipmentsPlus > 0 }">Отгрузка +{{ deal.shipmentsPlus }}</span>
        </KanbanCard>
        </template>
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
.deal.placeholder { visibility: hidden; pointer-events: none; }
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
