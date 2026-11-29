<script setup lang="ts">
import { FestiveFx } from 'festive-fx/vue'
import { motion } from 'motion-v'
import { computed, onMounted, ref, watch } from 'vue'
import { menuBus } from '../composables/contextMenu'
import { useOverlay } from '../composables/overlay'
import EventCard from './EventCard.vue'
import ExecutorPicker from './ExecutorPicker.vue'
import UserAvatar from './UserAvatar.vue'
import { holidayOn } from '../data/holidays'
import { themeForDate } from '../data/holidayThemes'
import { birthdayOn, profile, type ManagerId } from '../data/mock'
import { leadLayout } from '../leadLayout'
import { crm, openTask } from '../data/store'
import { agendaItems, executorOf, updateAgenda } from '../data/agenda'
import {
  addAgenda,
  agendaOn,
  ensureLiveAgenda,
  monthGrid,
  monthTitle,
  moveAgenda,
  shiftMonth,
  weekOf,
  type AgendaColor,
  type AgendaItem,
  type AgendaKind,
} from '../data/agenda'

type View = 'month' | 'week' | 'day'

const today = '2026-11-28'
const view = ref<View>('month')
const year = ref(2026)
const month = ref(10)
const cursor = ref(today)
const dragId = ref('')
let dragging: AgendaItem | null = null
const moreDate = ref('')
const dialog = ref(false)
useOverlay(() => Boolean(moreDate.value))
useOverlay(() => dialog.value)
const editing = ref<AgendaItem | null>(null)
const openId = ref<string | null>(null)
const opened = computed(() => agendaItems().find((item) => item.id === openId.value) ?? null)
const form = ref({
  title: '',
  time: '10:00',
  date: today,
  kind: 'call' as AgendaKind,
  leadId: '',
  taskId: '',
  color: 'blue' as AgendaColor,
  executorId: profile.id as ManagerId,
})

const colors: AgendaColor[] = ['blue', 'pink', 'violet', 'amber', 'green']
const hours = Array.from({ length: 14 }, (_, index) => index + 7)
const cells = computed(() => monthGrid(year.value, month.value))
const week = computed(() => weekOf(cursor.value))
const moreItems = computed(() => (moreDate.value ? agendaOn(moreDate.value) : []))

function shift(delta: number) {
  if (view.value === 'month') {
    const next = shiftMonth(year.value, month.value, delta)
    year.value = next.year
    month.value = next.month
    return
  }
  const [y, m, d] = cursor.value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  date.setUTCDate(date.getUTCDate() + delta * (view.value === 'week' ? 7 : 1))
  cursor.value = date.toISOString().slice(0, 10)
  year.value = date.getUTCFullYear()
  month.value = date.getUTCMonth()
}

function goToday() {
  year.value = 2026
  month.value = 10
  cursor.value = today
}

function visible(items: AgendaItem[]): AgendaItem[] {
  return items.slice(0, 3)
}

function extra(items: AgendaItem[]): number {
  return Math.max(0, items.length - 3)
}

function openCreate(date: string, time = '10:00') {
  editing.value = null
  form.value = { title: '', time, date, kind: 'call', leadId: '', taskId: '', color: 'blue', executorId: profile.id }
  dialog.value = true
  moreDate.value = ''
}

async function save() {
  const title = form.value.title.trim()
  if (!title) return
  const payload = {
    title,
    date: form.value.date,
    time: form.value.time,
    kind: form.value.kind,
    color: form.value.color,
    leadId: form.value.leadId || undefined,
    taskId: form.value.taskId || undefined,
    executorId: form.value.executorId,
  }
  if (editing.value) await updateAgenda(editing.value, payload)
  else await addAgenda(payload)
  editing.value = null
  dialog.value = false
}

function onChip(item: AgendaItem) {
  if (item.taskId && item.kind === 'task') {
    openTask(item.taskId)
    return
  }
  openId.value = item.id
}

function editItem(item: AgendaItem) {
  editing.value = item
  form.value = {
    title: item.title,
    time: item.time,
    date: item.date,
    kind: item.kind,
    leadId: item.leadId || '',
    taskId: item.taskId || '',
    color: item.color,
    executorId: executorOf(item),
  }
  openId.value = null
  dialog.value = true
}

function dragStart(item: AgendaItem, event: DragEvent) {
  dragging = item
  dragId.value = item.id
  event.dataTransfer?.setData('text/plain', item.id)
}

async function dropOn(date: string, time?: string) {
  const found = dragging
  dragging = null
  dragId.value = ''
  if (!found) return
  if (found.date === date && (!time || found.time === time)) return
  await moveAgenda(found, date, time || found.time)
}

function hourItems(date: string, hour: number): AgendaItem[] {
  return agendaOn(date).filter((item) => Number(item.time.slice(0, 2)) === hour)
}

function dayLabel(date: string): string {
  return `${['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][new Date(`${date}T00:00:00Z`).getUTCDay()]} ${date.slice(8)}`
}

function applyMenuBus() {
  if (!menuBus.n || !menuBus.kind) return
  if (menuBus.kind === 'day') openCreate(menuBus.value)
  if (menuBus.kind === 'event') openId.value = menuBus.value
  menuBus.kind = ''
}
watch(() => menuBus.n, applyMenuBus)
onMounted(() => {
  void ensureLiveAgenda()
  applyMenuBus()
})
</script>

<template>
  <FestiveFx
    class="board leaf-fx"
    effect="leaves"
    :density="0.45"
    :speed="0.55"
    :size="0.8"
    :wind="0.2"
    :ground="false"
    :z-index="1"
    :fullscreen="false"
    :interactive="false"
  >
    <header class="bar">
      <button type="button" class="btn-primary" @click="openCreate(cursor)">+ Новое событие</button>
      <button type="button" class="btn-ghost" @click="goToday">Сегодня</button>
      <div class="title">
        <button type="button" aria-label="Назад" @click="shift(-1)">‹</button>
        <strong>{{ monthTitle(year, month) }}</strong>
        <button type="button" aria-label="Вперёд" @click="shift(1)">›</button>
      </div>
      <select v-model="view" class="field view" aria-label="Вид календаря">
        <option value="month">Месяц</option>
        <option value="week">Неделя</option>
        <option value="day">День</option>
      </select>
    </header>

    <div v-if="view === 'month'" class="month">
      <div class="head">
        <span v-for="label in ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']" :key="label">{{ label }}</span>
      </div>
      <div class="cells">
        <div
          v-for="cell in cells"
          :key="cell.date"
          class="cell"
          data-ctx="day"
          :data-ctx-date="cell.date"
          :class="{ out: cell.outside, today: cell.date === today }"
          @click="openCreate(cell.date)"
          @dragover.prevent
          @drop.stop="dropOn(cell.date)"
        >
          <b>{{ cell.day }}</b>
          <small v-if="holidayOn(cell.date)" class="holiday">
            <span v-if="themeForDate(cell.date)">{{ themeForDate(cell.date)?.icon }} </span>{{ holidayOn(cell.date)?.name }}
          </small>
          <span v-if="birthdayOn(cell.date)" class="chip amber bday">🎂 День рождения: {{ birthdayOn(cell.date)?.name }}</span>
          <motion.button
            v-for="item in visible(agendaOn(cell.date))"
            :key="item.id"
            type="button"
            class="chip"
            :class="item.color"
            data-ctx="event"
            :data-ctx-id="item.id"
            draggable="true"
            :layout-id="item.kind === 'task' || openId === item.id ? undefined : `cal-event-${item.id}`"
            :transition="leadLayout"
            :crossfade="false"
            @click.stop="onChip(item)"
            @dragstart.stop="dragStart(item, $event)"
            @dragend="dragId = ''"
          ><UserAvatar :id="executorOf(item)" :size="16" /><span class="chip-text">{{ item.time }} {{ item.title }}</span></motion.button>
          <button v-if="extra(agendaOn(cell.date))" type="button" class="more" @click.stop="moreDate = cell.date">+{{ extra(agendaOn(cell.date)) }} ещё</button>
        </div>
      </div>
    </div>

    <div v-else class="sheet-view">
      <div class="hours" :style="{ gridTemplateColumns: `72px repeat(${view === 'day' ? 1 : 7}, 1fr)` }">
        <div class="corner"></div>
        <div v-for="day in (view === 'day' ? [cursor] : week)" :key="day" class="col-h" :class="{ today: day === today }">{{ dayLabel(day) }}</div>
        <div class="all">весь день</div>
        <div
          v-for="day in (view === 'day' ? [cursor] : week)"
          :key="`all-${day}`"
          class="slot"
          data-ctx="day"
          :data-ctx-date="day"
          @click="openCreate(day, '09:00')"
          @dragover.prevent
          @drop.stop="dropOn(day)"
        >
          <span v-if="birthdayOn(day)" class="chip amber bday">🎂 День рождения: {{ birthdayOn(day)?.name }}</span>
          <motion.button
            v-for="item in agendaOn(day).filter((row) => row.time === '00:00')"
            :key="item.id"
            type="button"
            class="chip"
            :class="item.color"
            data-ctx="event"
            :data-ctx-id="item.id"
            :layout-id="item.kind === 'task' || openId === item.id ? undefined : `cal-event-${item.id}`"
            :transition="leadLayout"
            :crossfade="false"
            @click.stop="onChip(item)"
          ><UserAvatar :id="executorOf(item)" :size="16" /><span class="chip-text">{{ item.title }}</span></motion.button>
        </div>
        <template v-for="hour in hours" :key="hour">
          <div class="tick">{{ hour }}:00</div>
          <div
            v-for="day in (view === 'day' ? [cursor] : week)"
            :key="`${day}-${hour}`"
            class="slot"
            data-ctx="day"
            :data-ctx-date="day"
            @click="openCreate(day, `${String(hour).padStart(2, '0')}:00`)"
            @dragover.prevent
            @drop.stop="dropOn(day, `${String(hour).padStart(2, '0')}:00`)"
          >
            <motion.button
              v-for="item in hourItems(day, hour)"
              :key="item.id"
              type="button"
              class="chip"
              :class="item.color"
              data-ctx="event"
              :data-ctx-id="item.id"
              draggable="true"
              :layout-id="item.kind === 'task' || openId === item.id ? undefined : `cal-event-${item.id}`"
              :transition="leadLayout"
              :crossfade="false"
              @click.stop="onChip(item)"
              @dragstart.stop="dragStart(item, $event)"
              @dragend="dragId = ''"
            ><UserAvatar :id="executorOf(item)" :size="16" /><span class="chip-text">{{ item.title }}</span></motion.button>
          </div>
        </template>
      </div>
    </div>

    <Teleport to="body">
    <div v-if="moreDate" class="modal" @click.self="moreDate = ''">
      <div class="dialog" role="dialog" aria-label="События дня">
        <h2>{{ moreDate.split('-').reverse().join('.') }}</h2>
        <motion.button
          v-for="item in moreItems"
          :key="item.id"
          type="button"
          class="chip wide"
          data-ctx="event"
          :data-ctx-id="item.id"
          :class="item.color"
          :layout-id="item.kind === 'task' || openId === item.id ? undefined : `cal-event-${item.id}`"
          :transition="leadLayout"
          :crossfade="false"
          @click="onChip(item)"
        ><UserAvatar :id="executorOf(item)" :size="16" /><span class="chip-text">{{ item.time }} {{ item.title }}</span></motion.button>
        <button type="button" class="btn-ghost" @click="moreDate = ''">Закрыть</button>
      </div>
    </div>
    </Teleport>

    <Teleport to="body">
    <div v-if="dialog" class="modal" @click.self="dialog = false">
      <form class="dialog" role="dialog" aria-label="Новое событие" @submit.prevent="save">
        <h2>{{ editing ? 'Изменить событие' : 'Новое событие' }}</h2>
        <label>Название<input v-model="form.title" class="field" required /></label>
        <label>Время<input v-model="form.time" class="field" type="time" /></label>
        <label>Дата<input v-model="form.date" class="field" type="date" /></label>
        <label>Тип
          <select v-model="form.kind" class="field">
            <option value="call">Звонок</option>
            <option value="meet">Встреча</option>
            <option value="event">Событие</option>
          </select>
        </label>
        <label>Исполнитель
          <ExecutorPicker v-model="form.executorId" />
        </label>
        <label>Лид
          <select v-model="form.leadId" class="field">
            <option value="">Без лида</option>
            <option v-for="deal in crm.deals" :key="deal.id" :value="deal.id">{{ deal.company }}</option>
          </select>
        </label>
        <label>Задача
          <select v-model="form.taskId" class="field">
            <option value="">Без задачи</option>
            <option v-for="task in crm.tasks" :key="task.id" :value="task.id">{{ task.title }}</option>
          </select>
        </label>
        <div class="colors">
          <button v-for="color in colors" :key="color" type="button" class="swatch" :class="[color, { on: form.color === color }]" @click="form.color = color"></button>
        </div>
        <div class="actions">
          <button type="button" class="btn-ghost" @click="dialog = false">Отмена</button>
          <button class="btn-primary" type="submit">Сохранить</button>
        </div>
      </form>
    </div>
    </Teleport>
    <EventCard :item="opened" @close="openId = null" @edit="editItem" />
  </FestiveFx>
</template>

<style scoped>
.board {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  background: var(--lead-bg);
  border: 1px solid var(--lead-line);
  border-radius: 20px;
  box-shadow: var(--shadow);
  padding: 12px;
}
.leaf-fx :deep(.festive-fx-canvas) {
  opacity: 0.5 !important;
  border-radius: inherit;
}
.bar, .title, .actions { display: flex; align-items: center; gap: 8px; }
.bar { flex-wrap: wrap; }
.title { margin: 0 auto; }
.title button { border: 0; background: transparent; font-size: 20px; }
.view { width: auto; }
.month, .sheet-view { overflow: auto; }
.head, .cells { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
.head span { text-align: center; color: var(--muted); font-size: 12px; padding: 8px 0; }
.cell {
  min-height: 108px;
  border-top: 1px solid var(--hairline);
  border-left: 1px solid var(--hairline);
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  text-align: left;
  cursor: pointer;
}
.cell.out { background: color-mix(in srgb, var(--field) 65%, transparent); color: var(--muted); }
.cell.today b { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--ink); color: #fff; }
.chip {
  display: flex;
  align-items: center;
  gap: 4px;
  border: 0;
  border-radius: 8px;
  padding: 3px 6px;
  text-align: left;
  font-size: 12px;
  font-weight: 650;
  cursor: grab;
  min-width: 0;
}
.chip-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chip.wide { width: 100%; cursor: pointer; }
.chip.blue { background: #d9e7f8; color: #1a4e86; }
.chip.pink { background: #f8e0e6; color: #8a3a4e; }
.chip.violet { background: #efe4fb; color: #6d28a8; }
.chip.amber { background: #fde7d4; color: #8a4e12; }
.chip.green { background: #d4f4ee; color: #0c6b5e; }
.more { border: 0; background: transparent; color: var(--muted); text-align: left; font-size: 12px; padding: 0; }
.holiday { color: #8a3a4e; font-size: 10px; line-height: 1.2; font-weight: 650; }
.bday { cursor: default; white-space: normal; }
.hours { display: grid; min-width: 760px; }
.col-h, .tick, .all, .corner { color: var(--muted); font-size: 12px; padding: 6px; }
.col-h.today { color: var(--ink); font-weight: 750; }
.slot { min-height: 36px; border-top: 1px solid var(--hairline); border-left: 1px solid var(--hairline); padding: 2px; }
.modal { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: transparent; padding: 16px; }
.dialog {
  width: min(440px, 100%);
  max-height: calc(100vh - 32px);
  overflow: auto;
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  border-radius: 20px;
  box-shadow: var(--shadow);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); }
.colors { display: flex; gap: 8px; }
.swatch { width: 22px; height: 22px; border-radius: 50%; border: 2px solid transparent; }
.swatch.on { border-color: var(--ink); }
.swatch.blue { background: #5694df; }
.swatch.pink { background: #e78c9d; }
.swatch.violet { background: #8b6fd6; }
.swatch.amber { background: #f19242; }
.swatch.green { background: #13d8bc; }
.actions { justify-content: flex-end; }
</style>
