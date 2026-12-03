<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, ref } from 'vue'
import UserAvatar from './UserAvatar.vue'
import { profile, type ManagerId } from '../data/mock'
import { crm, openLead } from '../data/store'
import { leadLayout } from '../leadLayout'

const TODAY = '2026-11-28'
const WINDOW = 30
const KEY = 'ks-feedback-v1'

interface Saved {
  note: string
}

const everyone = ref(false)
const draftId = ref('')
const draftNote = ref('')
const saved = ref<Record<string, Saved>>(read())

function read(): Record<string, Saved> {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? JSON.parse(raw) as Record<string, Saved> : {}
  } catch {
    return {}
  }
}

function write() {
  localStorage.setItem(KEY, JSON.stringify(saved.value))
}

function daysAgo(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number)
  const [ty, tm, td] = TODAY.split('-').map(Number)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(year, month - 1, day)) / 86400000)
}

function pretty(iso: string): string {
  const [year, month, day] = iso.split('-')
  return `${day}.${month}.${year}`
}

const due = computed(() => crm.deals
  .filter((deal) => deal.firstShipmentAt && daysAgo(deal.firstShipmentAt) >= 0 && daysAgo(deal.firstShipmentAt) < WINDOW)
  .filter((deal) => everyone.value || deal.managerId === profile.id)
  .map((deal) => ({
    ...deal,
    ago: daysAgo(deal.firstShipmentAt || TODAY),
    when: pretty(deal.firstShipmentAt || TODAY),
    done: Boolean(saved.value[deal.id]),
    note: saved.value[deal.id]?.note || '',
  }))
  .sort((a, b) => b.ago - a.ago))

const pending = computed(() => due.value.filter((row) => !row.done))
const finished = computed(() => due.value.filter((row) => row.done))

function tel(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}

function startNote(id: string) {
  draftId.value = id
  draftNote.value = saved.value[id]?.note || ''
}

function markDone(id: string) {
  saved.value = { ...saved.value, [id]: { note: draftNote.value.trim() } }
  draftId.value = ''
  draftNote.value = ''
  write()
}
</script>

<template>
  <div class="feedback">
    <header>
      <h2>Собрать обратную связь <b>{{ pending.length }}</b></h2>
      <button type="button" class="switch" :class="{ on: everyone }" :aria-pressed="everyone" @click="everyone = !everyone">Все менеджеры</button>
    </header>
    <p class="note">Первая отгрузка меньше месяца назад. Позвоните и соберите отзыв.</p>
    <p v-if="!pending.length && !finished.length" class="empty">Нет клиентов, которым пора собрать отзыв.</p>
    <ul v-else>
      <li v-for="row in pending" :key="row.id">
        <div class="client" role="button" tabindex="0" @click="openLead(row.id)" @keydown.enter.prevent="openLead(row.id)">
          <motion.div
            class="morph"
            :layout-id="row.id === 'L-2401' || crm.openLeadId === row.id ? undefined : `lead-${row.id}`"
            :crossfade="false"
            :transition="{ layout: leadLayout.layout }"
          >
            <b>{{ row.company }}</b>
            <small>{{ row.when }} · {{ row.ago === 0 ? 'сегодня' : `${row.ago} дн. назад` }}</small>
          </motion.div>
          <UserAvatar :id="row.managerId as ManagerId" :size="28" />
        </div>
        <div class="actions">
          <a class="call" :href="tel(row.phone)" @click.stop>Позвонить</a>
          <button type="button" @click.stop="startNote(row.id)">Отзыв собран</button>
        </div>
        <form v-if="draftId === row.id" class="note-form" @submit.prevent="markDone(row.id)">
          <input v-model="draftNote" class="field" placeholder="Коротко, что сказали (необязательно)" aria-label="Заметка об отзыве" />
          <button class="btn-primary" type="submit">Сохранить</button>
        </form>
      </li>
      <li v-for="row in finished" :key="row.id" class="done">
        <span>
          <b>{{ row.company }}</b>
          <small>Отзыв собран<template v-if="row.note"> · {{ row.note }}</template></small>
        </span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.feedback { display: flex; flex-direction: column; gap: 8px; min-height: 0; flex: 1; height: 100%; }
header { display: flex; flex-wrap: nowrap; align-items: center; justify-content: space-between; gap: 8px; position: relative; z-index: 2; }
h2 { display: flex; align-items: center; gap: 8px; flex: 1 1 auto; min-width: 0; margin: 0; font-size: 16px; white-space: nowrap; overflow: hidden; }
h2 b {
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 99px;
  background: var(--accent);
  color: var(--accent-ink, #fff);
  font-size: 12px;
  display: grid;
  place-items: center;
}
.switch {
  position: relative;
  z-index: 3;
  flex: 0 0 auto;
  width: max-content;
  min-width: max-content;
  white-space: nowrap;
  border: 1px solid var(--line);
  background: var(--field);
  color: var(--ink);
  border-radius: 99px;
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
}
.switch.on { background: color-mix(in srgb, var(--accent) 18%, var(--field)); }
.note, .empty, small { color: var(--muted); }
.note, .empty { margin: 0; font-size: 13px; }
ul { position: relative; z-index: 1; list-style: none; margin: 0; padding: 0; overflow: auto; display: flex; flex-direction: column; gap: 8px; min-height: 0; }
li { display: flex; flex-direction: column; gap: 6px; }
.client {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  text-align: left;
  border: 0;
  background: var(--field);
  color: var(--ink);
  border-radius: 14px;
  padding: 8px 10px;
  cursor: pointer;
}
.morph { min-width: 0; flex: 1; display: block; }
.client b, .done b { display: block; font-size: 13px; }
.client small, .done small { display: block; font-size: 12px; }
.actions { display: flex; gap: 8px; }
.actions a, .actions button, .note-form button {
  border: 0;
  background: transparent;
  color: var(--accent);
  font-weight: 700;
  font-size: 12px;
  padding: 0;
}
.note-form { display: flex; gap: 8px; }
.note-form .field { flex: 1; min-width: 0; }
.done { opacity: 0.65; padding: 0 4px; }
</style>
