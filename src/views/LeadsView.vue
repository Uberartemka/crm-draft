<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LeadDrawer from '../components/LeadDrawer.vue'
import { formatRub } from '../data/format'
import {
  activeColumns,
  managerById,
  managerTone,
  newColumns,
  parkingColumns,
  type Board,
  type Stage,
} from '../data/mock'
import { crm } from '../data/store'

const route = useRoute()
const router = useRouter()
const board = ref<Board>('new')
const selectedId = ref<string | null>(null)
const creating = ref(false)

const selected = computed(() => crm.leads.find((lead) => lead.id === selectedId.value) ?? null)
const columns = computed(() => (board.value === 'new' ? newColumns : activeColumns))

function cards(stage: Stage) {
  return crm.leads.filter((lead) => lead.board === board.value && lead.stage === stage)
}

const newCount = computed(() => crm.leads.filter((lead) => lead.board === 'new').length)
const activeCount = computed(() => crm.leads.filter((lead) => lead.board === 'active').length)

function open(id: string) {
  creating.value = false
  selectedId.value = id
}

function close() {
  selectedId.value = null
  creating.value = false
  if (route.query.lead) void router.replace('/leads')
}

watch(
  () => route.query.lead,
  (id) => {
    if (typeof id !== 'string') return
    const lead = crm.leads.find((item) => item.id === id)
    if (!lead) return
    board.value = lead.board
    creating.value = false
    selectedId.value = lead.id
  },
  { immediate: true },
)
</script>

<template>
  <section>
    <div class="toolbar">
      <p class="lede">Две доски: новые обращения и действующая база. Карточка открывается по клику, этап можно сменить в ней.</p>
      <div class="actions">
        <div class="seg" role="group" aria-label="Доска">
          <button type="button" data-board="new" :class="{ on: board === 'new' }" @click="board = 'new'">Новые · {{ newCount }}</button>
          <button type="button" data-board="active" :class="{ on: board === 'active' }" @click="board = 'active'">Действующие · {{ activeCount }}</button>
        </div>
        <button type="button" class="btn-primary" @click="creating = true; selectedId = null">Новый лид</button>
      </div>
    </div>

    <div class="scroll">
      <div class="board" :class="{ wide: board === 'active' }">
        <section v-for="column in columns" :key="column.id" class="col glass">
          <header>
            <h2>{{ column.title }}</h2>
            <span>{{ cards(column.id).length }}</span>
          </header>
          <button
            v-for="lead in cards(column.id)"
            :key="lead.id"
            type="button"
            class="card glass lift"
            :data-lead="lead.id"
            @click="open(lead.id)"
          >
            <span class="cid">{{ lead.id }}</span>
            <span class="co">{{ lead.company }}</span>
            <span class="row">
              <span class="who">
                <i :style="{ background: managerTone[lead.managerId].chart }"></i>
                {{ managerById(lead.managerId).name }}
              </span>
              <span class="sum">{{ formatRub(lead.sum) }}</span>
            </span>
            <span class="ship" :class="{ on: lead.shipmentsPlus > 0 }">Отгрузка +{{ lead.shipmentsPlus }}</span>
          </button>
        </section>
      </div>
    </div>

    <div v-if="board === 'new'" class="park">
      <h2>Парковка</h2>
      <p class="note">Лиды вне активной воронки: тендер, долгий ящик и отказ.</p>
      <div class="lanes">
        <section v-for="column in parkingColumns" :key="column.id" class="col glass quiet">
          <header>
            <h2>{{ column.title }}</h2>
            <span>{{ cards(column.id).length }}</span>
          </header>
          <button
            v-for="lead in cards(column.id)"
            :key="lead.id"
            type="button"
            class="card glass lift"
            :data-lead="lead.id"
            @click="open(lead.id)"
          >
            <span class="cid">{{ lead.id }}</span>
            <span class="co">{{ lead.company }}</span>
            <span class="row">
              <span class="who">
                <i :style="{ background: managerTone[lead.managerId].chart }"></i>
                {{ managerById(lead.managerId).name }}
              </span>
              <span class="sum">{{ formatRub(lead.sum) }}</span>
            </span>
            <span class="ship">Отгрузка +{{ lead.shipmentsPlus }}</span>
          </button>
        </section>
      </div>
    </div>

    <LeadDrawer v-if="creating || selected" :lead="selected" :creating="creating" @close="close" />
  </section>
</template>

<style scoped>
.actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.scroll {
  overflow-x: auto;
  padding-bottom: 6px;
}

.board {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.board.wide {
  grid-template-columns: repeat(7, minmax(0, 1fr));
}

.col {
  min-width: 0;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.col header,
.row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.col h2 {
  font-size: 14px;
  font-weight: 500;
  line-height: 1.3;
  min-height: 2.6em;
}

.col header span {
  color: var(--muted);
  font-size: 13px;
}

.card {
  border-radius: 16px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  text-align: left;
}

.cid,
.who {
  color: var(--muted);
  font-size: 12.5px;
}

.co {
  font-weight: 500;
  line-height: 1.3;
}

.who {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.who i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.sum {
  font-weight: 500;
  white-space: nowrap;
}

.ship {
  align-self: flex-start;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.45);
  color: var(--muted);
  font-size: 12.5px;
}

.ship.on {
  background: rgba(19, 216, 188, 0.18);
  color: #0c6b5e;
}

.park {
  margin-top: 16px;
}

.park h2 {
  font-size: 16px;
  font-weight: 500;
}

.lanes {
  margin-top: 10px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.board.wide .row {
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}

.lanes .col {
  max-width: none;
}

@media (max-width: 1360px) {
  .board.wide {
    grid-template-columns: repeat(7, minmax(172px, 1fr));
  }
}

@media (max-width: 1100px) {
  .lanes {
    grid-template-columns: 1fr;
  }
}
</style>
