<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { demoLeadTitle, saveDemoLeadEdit } from '../data/demoLeadEdits'
import { leadCardApi } from '../port/leadCardApi'
import { formatDay, leadNumber } from '../data/format'
import { managerById, stages, type Deal } from '../data/mock'
import { closeLead, crm, moveDeal, removeDeal } from '../data/store'
import { liveLeadColumns, liveLeads, moveLiveLead } from '../port/live'
import type { Lead } from '../port/types'
import { isMockMode } from '../port/mode'
import Icon from './Icon.vue'
import UserAvatar from './UserAvatar.vue'
import MonthCalendar from './MonthCalendar.vue'
import LeadTaskReminder from './lead/LeadTaskReminder.vue'
import LeadProdPane from './lead/LeadProdPane.vue'
import OverlayBackdrop from './OverlayBackdrop.vue'

type SectionId = 'main' | 'activity' | 'requisites' | 'contacts' | 'realizations' | 'contract' | 'cabinet' | 'calls'

const deal = computed(() => crm.deals.find((item) => item.id === crm.openLeadId) ?? null)
const currentLead = computed(() => deal.value ?? (isMockMode()
  ? null
  : liveLeads.value.find((item) => String(item.id) === crm.openLeadId) ?? null))

const sections: Array<{ id: SectionId; label: string; icon: 'home' | 'user' | 'phone' | 'file' | 'tasks' | 'chat' | 'clip' | 'bill' | 'pin' | 'leads' | 'cal' | 'users' }> = [
  { id: 'main', label: 'Основное', icon: 'home' },
  { id: 'activity', label: 'Взаимодействие', icon: 'users' },
  { id: 'realizations', label: 'Реализации', icon: 'leads' },
  { id: 'contract', label: 'Документы', icon: 'bill' },
  { id: 'cabinet', label: 'Кабинет', icon: 'user' },
  { id: 'calls', label: 'Звонки', icon: 'phone' },
  { id: 'requisites', label: 'Реквизиты', icon: 'file' },
  { id: 'contacts', label: 'Контакты', icon: 'user' },
]

const section = ref<SectionId>('main')
const paneBody = ref<HTMLElement | null>(null)
watch(section, () => {
  pickerOpen.value = false
  if (paneBody.value) paneBody.value.scrollTop = 0
})
const working = ref('')
const nameError = ref('')
const savingName = ref(false)
const coOpen = ref(false)
const extraContacts = ref('')
const need = ref('')
const industry = ref('Производство')
const city = ref('Воронеж')
const region = ref('Воронежская область')
const holding = ref('ЭКОНИВА')
const contacts = ref<Array<{ id: string; name: string; role: string; phone: string; email: string }>>([])
const inn = ref('9900000802')
const kpp = ref('990001001')
const counterpartyQuery = ref('')
const linked1c = ref(false)
const delivery = ref<'Самовывоз' | 'Доставка'>('Доставка')
const contractOn = ref(false)
const calls = ref<Array<{ id: string; when: string; type: string; who: string; about: string; listen: boolean }>>([])
const commentDraft = ref('')
const commKind = ref<'Встреча' | 'Звонок'>('Звонок')
const commAt = ref('2026-11-27T21:00')
const commOn = ref(true)
const pickerOpen = ref(false)
const callFilter = ref<'all' | 'in' | 'out'>('all')
const confirmDelete = ref(false)
const held = ref<Deal | Lead | null>(null)
let holdTimer = 0
const shown = computed(() => currentLead.value ?? held.value)
const shownDeal = computed(() => shown.value && 'stage' in shown.value ? shown.value : null)
const shownLive = computed(() => shown.value && 'status' in shown.value ? shown.value : null)
const assignee = computed(() => shownDeal.value ? managerById(shownDeal.value.managerId).full : shownLive.value?.assigned_name)
const stageId = computed(() => shownLive.value?.status ?? shownDeal.value?.stage ?? '')
const stageOptions = computed(() => shownLive.value ? liveLeadColumns : stages)
const stageLabel = computed(() => stageOptions.value.find((option) => option.id === stageId.value)?.title ?? stageId.value)
const stageControl = ref<HTMLElement | null>(null)
const stageButton = ref<HTMLButtonElement | null>(null)
const stageMenu = ref<HTMLElement | null>(null)
const stageOpen = ref(false)
const stageMenuOffset = ref(0)
const stageError = ref('')
const savingStage = ref(false)

function stageItems() {
  return Array.from(stageMenu.value?.querySelectorAll<HTMLButtonElement>('button') ?? [])
}

function positionStageMenu() {
  const control = stageControl.value
  const sheet = control?.closest('.sheet')
  if (!control || !sheet) return
  const bounds = sheet.getBoundingClientRect()
  const left = control.getBoundingClientRect().left
  stageMenuOffset.value = Math.max(bounds.left + 8, Math.min(left, bounds.right - 216)) - left
}

async function openStageMenu() {
  if (stageOpen.value || savingStage.value) return
  positionStageMenu()
  stageOpen.value = true
  await nextTick()
  if (!stageOpen.value) return
  const items = stageItems()
  const selected = items.find((item) => item.getAttribute('aria-checked') === 'true')
  const initial = selected ?? items[0]
  initial?.focus()
}

function dismissStageMenu(restoreFocus = false) {
  if (!stageOpen.value) return
  stageOpen.value = false
  if (restoreFocus) stageButton.value?.focus()
}

function onStagePointer(event: PointerEvent) {
  if (event.target instanceof Node && !stageControl.value?.contains(event.target)) dismissStageMenu()
}

function onStageFocusOut(event: FocusEvent) {
  if (event.relatedTarget instanceof Node && !stageControl.value?.contains(event.relatedTarget)) dismissStageMenu()
}

function onStageMenuKey(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    dismissStageMenu(true)
    return
  }

  const items = stageItems()
  const index = items.indexOf(document.activeElement as HTMLButtonElement)
  const last = items.length - 1
  const targets: Record<string, number> = {
    ArrowDown: index === last ? 0 : index + 1,
    ArrowUp: index <= 0 ? last : index - 1,
    Home: 0,
    End: last,
  }
  const target = items[targets[event.key] ?? -1]
  if (!target) return
  event.preventDefault()
  target.focus()
}

async function changeStage(next: string) {
  dismissStageMenu(true)
  const active = currentLead.value
  if (!active || next === stageId.value || savingStage.value) return

  stageError.value = ''
  if ('stage' in active) {
    const stage = stages.find((option) => option.id === next)
    if (stage) moveDeal(active.id, stage.id, null)
    return
  }

  savingStage.value = true
  try {
    await moveLiveLead(String(active.id), next)
  } catch {
    if (currentLead.value?.id === active.id) stageError.value = 'Не удалось сохранить этап. Попробуйте ещё раз.'
  } finally {
    savingStage.value = false
  }
}

watch(currentLead, (value) => {
  window.clearTimeout(holdTimer)
  stageError.value = ''
  nameError.value = ''
  dismissStageMenu()
  if (value) {
    held.value = value
    return
  }
  holdTimer = window.setTimeout(() => {
    if (!currentLead.value) held.value = null
  }, 220)
})

const numberLabel = computed(() => (shown.value ? leadNumber(String(shown.value.id)) : ''))
const createdLabel = computed(() => {
  const date = shownDeal.value?.createdAt ?? shownLive.value?.created_at
  return date ? formatDay(date) : ''
})
const sheetTransition = {
  opacity: { duration: 0.12, ease: 'easeOut' as const },
}
const overdue = computed(() => {
  const reference = shownDeal.value ? new Date('2026-11-28T15:00').getTime() : Date.now()
  return commOn.value && new Date(commAt.value).getTime() < reference
})
const commDate = computed(() => commAt.value.slice(0, 10))
const commLabel = computed(() => {
  const [date, time] = commAt.value.split('T')
  if (!date) return 'Дата'
  const [year, month, day] = date.split('-')
  return `${day}.${month}.${year}${time ? `, ${time.slice(0, 5)}` : ''}`
})
function seed(current: Deal) {
  section.value = 'main'
  working.value = demoLeadTitle(current.id, current.company)
  coOpen.value = false
  extraContacts.value = 'бухгалтерия, учебный добавочный 214'
  need.value = `Нужны ${current.product}. Сумма в карточке учебная.`
  industry.value = 'Производство'
  city.value = 'Воронеж'
  region.value = 'Воронежская область'
  holding.value = 'ЭКОНИВА'
  contacts.value = [
    { id: 'c1', name: 'Без имени', role: '', phone: '+7 (800) 250-10-36', email: '' },
    { id: 'c2', name: 'Елена Волкова', role: 'Закупщик', phone: '+7 (900) 111-20-36', email: 'e.volkova@example.ru' },
  ]
  inn.value = current.id === 'L-2401' ? '9900000802' : '9900001042'
  kpp.value = '990001001'
  counterpartyQuery.value = ''
  linked1c.value = false
  delivery.value = 'Доставка'
  contractOn.value = current.stage === 'invoice' || current.stage === 'ship'
  calls.value = [
    { id: 'j1', when: '24.11.2026 11:20', type: 'Исходящий', who: 'Сергей Никитин', about: 'Первый выход на снабжение, запросили спецификацию.', listen: false },
    { id: 'j2', when: '25.11.2026 16:05', type: 'Входящий', who: 'Сергей Никитин', about: 'Уточнили количество DEMO-6204.', listen: false },
    { id: 'j3', when: '26.11.2026 10:40', type: 'Исходящий', who: 'Сергей Никитин', about: 'клиент попросил перезвонить в четверг...', listen: true },
    { id: 'j4', when: '27.11.2026 15:15', type: 'Исходящий', who: 'Сергей Никитин', about: 'Зафиксировали следующий шаг по карточке.', listen: false },
  ]
  commKind.value = 'Звонок'
  commAt.value = '2026-11-27T21:00'
  commOn.value = true
  pickerOpen.value = false
  callFilter.value = 'all'
  confirmDelete.value = false
  commentDraft.value = ''
}

watch(currentLead, (value) => {
  if (!value) return
  if ('stage' in value) {
    seed(value)
    return
  }
  section.value = 'main'
  commAt.value = value.next_communication_at || ''
  commKind.value = value.next_communication_kind === 'meeting' ? 'Встреча' : 'Звонок'
  commOn.value = Boolean(value.next_communication_at)
  pickerOpen.value = false
  working.value = value.name
  confirmDelete.value = false
}, { immediate: true })


function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !currentLead.value) return
  if (stageOpen.value) {
    dismissStageMenu(true)
    return
  }
  if (coOpen.value) {
    coOpen.value = false
    return
  }
  if (pickerOpen.value) {
    pickerOpen.value = false
    return
  }
  closeLead()
}

function setCommDate(iso: string) {
  const time = commAt.value.split('T')[1]?.slice(0, 5) || '21:00'
  commAt.value = `${iso}T${time}`
  pickerOpen.value = false
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.addEventListener('resize', positionStageMenu)
  document.addEventListener('pointerdown', onStagePointer, true)
})
onBeforeUnmount(() => {
  window.clearTimeout(holdTimer)
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('resize', positionStageMenu)
  document.removeEventListener('pointerdown', onStagePointer, true)
})

const preferredTitle = computed(() => {
  const live = shownLive.value
  const demo = shownDeal.value
  return live?.name ?? (demo ? demoLeadTitle(demo.id, demo.company) : '')
})
watch(preferredTitle, (value) => { working.value = value })

async function saveTitle() {
  const lead = currentLead.value
  if (!lead || savingName.value) return
  const name = working.value.trim()
  const previous = preferredTitle.value
  nameError.value = ''
  if (!name || name === previous) {
    working.value = previous
    if (!name) nameError.value = 'Введите название лида'
    return
  }
  savingName.value = true
  try {
    if ('stage' in lead) {
      if (!saveDemoLeadEdit(lead.id, 'name', name)) throw new Error('Storage unavailable')
      lead.company = name
    } else {
      const result = await leadCardApi.patch(lead.id, { name })
      if (result == null) throw new Error('Lead update failed')
      lead.name = name
    }
    if (currentLead.value === lead) working.value = name
  } catch {
    if (currentLead.value === lead) {
      working.value = previous
      nameError.value = 'Не удалось сохранить название. Попробуйте ещё раз.'
    }
  } finally {
    savingName.value = false
  }
}

</script>

<template>
  <OverlayBackdrop :open="Boolean(currentLead)" :z="40" fill @close="closeLead">
      <motion.section
        v-if="shown"
        class="sheet"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="`lead-title-${shown.id}`"
        :initial="{ opacity: 0 }"
        :animate="{ opacity: 1 }"
        :exit="{ opacity: 0 }"
        :transition="sheetTransition"
        @click.stop="pickerOpen = false; coOpen = false"
      >
        <header class="head">
          <div class="titles">
            <div class="title-line">
              <input v-model="working" class="title" :readonly="savingName" @change="saveTitle" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()" :id="`lead-title-${shown.id}`" aria-label="Название лида" />
              <div v-if="stageId" ref="stageControl" class="lead-stage" @focusout="onStageFocusOut">
                <button
                  ref="stageButton"
                  class="stage-trigger"
                  type="button"
                  aria-haspopup="menu"
                  :aria-expanded="stageOpen"
                  :aria-controls="stageOpen ? `lead-stage-menu-${shown.id}` : undefined"
                  :aria-disabled="savingStage || undefined"
                  @click="stageOpen ? dismissStageMenu(true) : openStageMenu()"
                  @keydown.down.prevent="openStageMenu"
                >
                  <span class="stage-caption">Этап</span>
                  <span class="stage-name">{{ stageLabel }}</span>
                  <span class="stage-chevron" aria-hidden="true"></span>
                </button>
                <Transition name="stage-menu">
                  <div
                    v-if="stageOpen"
                    :id="`lead-stage-menu-${shown.id}`"
                    ref="stageMenu"
                    class="stage-menu"
                    role="menu"
                    aria-label="Этап воронки"
                    :style="{ left: `${stageMenuOffset}px` }"
                    @keydown="onStageMenuKey"
                  >
                    <button
                      v-for="option in stageOptions"
                      :key="option.id"
                      type="button"
                      role="menuitemradio"
                      tabindex="-1"
                      :aria-checked="option.id === stageId"
                      @click="changeStage(option.id)"
                    >
                      <span>{{ option.title }}</span>
                      <span v-if="option.id === stageId" class="stage-check" aria-hidden="true">✓</span>
                    </button>
                  </div>
                </Transition>
              </div>
              <span v-if="assignee" class="assignee">
                <UserAvatar v-if="shownDeal" :id="shownDeal.managerId" :size="32" />
                <span>{{ assignee }}</span>
              </span>
            </div>
            <p v-if="nameError" class="stage-error" role="alert">{{ nameError }}</p>
            <p v-if="stageError" class="stage-error" role="alert">{{ stageError }}</p>
            <p class="note">Лид №{{ numberLabel }} <template v-if="createdLabel"> · создан {{ createdLabel }}</template></p>
          </div>
          <div class="head-actions">
            <button type="button" class="btn-ghost" @click="section = 'calls'"><Icon name="phone" /> Позвонить</button>
            <button type="button" class="btn-ghost" @click="section = 'realizations'">Реализации</button>
            <button v-if="shownDeal" type="button" class="icon-btn" aria-label="Удалить" @click="confirmDelete = !confirmDelete"><Icon name="trash" /></button>
            <button type="button" class="icon-btn" aria-label="Закрыть" @click="closeLead"><Icon name="close" /></button>
          </div>
        </header>
        <div v-if="confirmDelete" class="confirm">
          <p>Удалить лид из черновика?</p>
          <div class="confirm-actions">
            <button type="button" class="btn-primary" @click="shownDeal && removeDeal(shownDeal.id)">Удалить</button>
            <button type="button" class="btn-ghost" @click="confirmDelete = false">Отмена</button>
          </div>
        </div>
        <div id="lead-notifications" class="lead-notifications" aria-label="Уведомления карточки">
          <LeadTaskReminder />
        </div>

        <div class="body">
          <aside class="side">
            <p class="side-label">Карточка</p>
            <nav>
              <button
                v-for="item in sections"
                :key="item.id"
                type="button"
                :class="{ on: section === item.id }"
                @click="section = item.id"
              >
                <Icon :name="item.icon" />
                <span>{{ item.label }}</span>
                <em v-if="item.id === 'calls'">{{ calls.length }}</em>
              </button>
            </nav>
          </aside>
          <div class="pane">
            <div ref="paneBody" class="pane-body" :class="{ 'activity-pane': section === 'activity' }">
              <LeadProdPane :section="section" :deal="shownDeal" :live-lead="shownLive" @open-section="section = $event">
                <template #communication>
                  <div class="strip" :class="{ off: !commOn }" @click.stop>
                    <strong>Следующая коммуникация</strong>
                    <div v-if="commOn" class="seg">
                      <button type="button" :class="{ on: commKind === 'Встреча' }" @click="commKind = 'Встреча'">Встреча</button>
                      <button type="button" :class="{ on: commKind === 'Звонок' }" @click="commKind = 'Звонок'">Звонок</button>
                    </div>
                    <div v-if="commOn" class="when-wrap">
                      <button
                        type="button"
                        class="when-btn"
                        :aria-expanded="pickerOpen"
                        aria-haspopup="dialog"
                        @click="pickerOpen = !pickerOpen"
                      >{{ commLabel }}</button>
                      <div v-if="pickerOpen" class="picker" role="dialog" aria-label="Календарь" @click.stop>
                        <MonthCalendar compact :model-value="commDate" @update:model-value="setCommDate" />
                      </div>
                    </div>
                    <span v-if="overdue" class="late">просрочено</span>
                    <button v-if="commOn" type="button" class="btn-ghost" @click="commOn = false">снять</button>
                    <button v-else type="button" class="btn-ghost" @click="commOn = true">Назначить</button>
                  </div>
                </template>
              </LeadProdPane>
            </div>
          </div>
        </div>

      </motion.section>
  </OverlayBackdrop>
</template>

<style scoped>
.sheet {
  position: relative;
  z-index: 1;
  flex: 1 1 auto;
  align-self: stretch;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 28px;
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  box-shadow: var(--shadow);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.head, .strip {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 14px 16px;
}
.head { background: var(--lead-bg); }
.head { align-items: center; border-bottom: 1px solid var(--lead-line); }
.head:has(.stage-menu) { position: relative; z-index: 6; }
.head-actions { margin-left: auto; }
.titles { flex: 1; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.title-line { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 12px; min-width: 0; }
.title-line .title { flex: 0 1 auto; width: auto; min-width: 8ch; max-width: min(520px, 58%); field-sizing: content; text-overflow: ellipsis; }
.lead-stage { position: relative; max-width: 100%; min-width: 0; }
.stage-trigger {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  max-width: 100%;
  padding: 5px 10px;
  border: 1px solid color-mix(in srgb, var(--accent) 26%, var(--lead-bg));
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 12%, var(--lead-bg));
  color: var(--ink);
  font-size: 12px;
  font-weight: 700;
  text-align: left;
}
.stage-trigger:hover, .stage-trigger[aria-expanded='true'] {
  background: color-mix(in srgb, var(--accent) 20%, var(--lead-bg));
}
.stage-trigger[aria-disabled='true'] { cursor: progress; }
.stage-caption { color: var(--muted); font-weight: 600; }
.stage-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.stage-chevron {
  width: 6px;
  height: 6px;
  flex: none;
  margin: -3px 2px 0 1px;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: rotate(45deg);
}
.stage-menu {
  position: absolute;
  z-index: 5;
  top: calc(100% + 5px);
  width: 208px;
  max-height: min(310px, 60dvh);
  overflow-y: auto;
  padding: 4px;
  border: 1px solid var(--lead-line);
  border-radius: 14px;
  background: var(--lead-bg);
  box-shadow: var(--shadow);
}
.stage-menu button {
  box-sizing: border-box;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 36px;
  padding: 5px 9px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--ink);
  font-size: 13px;
  text-align: left;
}
.stage-menu button[aria-checked='true'] {
  background: color-mix(in srgb, var(--accent) 12%, var(--lead-bg));
  font-weight: 700;
}
.stage-menu button:hover { background: var(--lead-side); }
.stage-trigger:focus-visible, .stage-menu button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.stage-check { color: var(--accent); }
.stage-menu-enter-active, .stage-menu-leave-active { transition: opacity 120ms ease-out, transform 120ms ease-out; }
.stage-menu-enter-from, .stage-menu-leave-to { opacity: 0; transform: translateY(-3px); }
.stage-menu-leave-active { pointer-events: none; }
@media (prefers-reduced-motion: reduce) {
  .stage-menu-enter-active, .stage-menu-leave-active { transition: none; }
}
.stage-error { color: var(--ink); font-size: 12px; }
.assignee { display: inline-flex; align-items: center; gap: 8px; flex: 0 0 auto; font-size: 14px; font-weight: 600; color: var(--ink); }
.titles label, .owner, .stack { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); }
.title, .official {
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--ink);
}
.title { font-size: 22px; font-weight: 700; letter-spacing: -0.03em; }
.official { font-size: 14px; }
.owner { width: 180px; }
.head-actions, .row-actions, .links, .inline, .save { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.head-actions .btn-ghost, .icon-btn { display: inline-flex; align-items: center; gap: 6px; }
.icon-btn {
  width: 36px; height: 36px; border-radius: 50%;
  border: 1px solid var(--line); background: var(--field); display: grid; place-items: center;
}
.icon-btn svg, .side svg, .btn-ghost svg { width: 16px; height: 16px; }
.confirm { margin: 0 16px 8px; }
.confirm {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 18px 18px 16px;
}
.confirm-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}
.strip {
  position: relative;
  max-width: 100%;
  padding: 4px 0;
  column-gap: 8px;
  flex-wrap: wrap;
}
.when-wrap { display: inline-flex; }
.when-btn {
  border: 0;
  background: transparent;
  border-radius: 10px;
  padding: 6px 8px;
  cursor: pointer;
  font: inherit;
  white-space: nowrap;
}
.when-btn:hover,
.when-btn:focus-visible { background: var(--lead-side); }
.picker {
  position: absolute;
  z-index: 5;
  top: calc(100% + 8px);
  right: 0;
  width: min(320px, 100%);
  padding: 12px;
  border-radius: 16px;
  background: var(--lead-bg);
  border: 1px solid var(--lead-line);
  box-shadow: var(--shadow);
}
.fields { display: flex; flex-direction: column; gap: 14px; }
.field-row {
  display: grid;
  grid-template-columns: 160px minmax(0, 1fr);
  column-gap: 16px;
  align-items: start;
}
.field-label { font-size: 12px; color: var(--muted); padding-top: 10px; }
.fields .field, .fields textarea, .field-row textarea, .field-row .field { width: 100%; }
.multi { position: relative; }
.multi-box {
  min-height: 42px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  padding: 6px;
  border-radius: 12px;
  border: 1px solid var(--lead-line);
  background: var(--lead-bg);
  cursor: pointer;
}
.person-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 6px 2px 2px;
  border-radius: 999px;
  background: var(--lead-side);
  font-size: 13px;
}
.person-chip i {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 10px;
  font-style: normal;
  font-weight: 700;
}
.person-chip button { border: 0; background: transparent; padding: 0 2px; line-height: 1; }
.multi-list {
  position: absolute;
  z-index: 4;
  left: 0;
  right: 0;
  top: calc(100% + 6px);
  margin: 0;
  padding: 6px;
  list-style: none;
  border-radius: 14px;
  background: var(--lead-bg);
  border: 1px solid var(--lead-line);
  box-shadow: var(--shadow);
}
.multi-list button {
  width: 100%;
  display: flex;
  gap: 8px;
  align-items: center;
  border: 0;
  background: transparent;
  border-radius: 10px;
  padding: 8px;
  text-align: left;
}
.multi-list button.focus, .multi-list button:hover { background: var(--lead-side); }
.mark { width: 16px; color: var(--accent); font-weight: 700; }
.contact-grid {
  width: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(150px, 1fr) minmax(0, 1.2fr) auto;
  column-gap: 16px;
  row-gap: 12px;
  align-items: center;
}
.contact-grid .field-label { padding-top: 0; }
.task-add { margin-top: 18px; }
.fire {
  width: 32px;
  height: 24px;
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
.with-icon { display: flex; align-items: center; gap: 8px; }
.clip {
  width: 14px;
  height: 14px;
  flex: 0 0 auto;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.clip-lg { width: 16px; height: 16px; }
.value-line { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.phone-list { list-style: none; margin: 0; padding: 0; }
.phone-row {
  display: grid;
  grid-template-columns: 220px 180px auto;
  align-items: center;
  gap: 12px;
  padding: 4px 0;
}
.phone, .plain {
  font-family: inherit;
  font-variant-numeric: normal;
  font-feature-settings: normal;
}
.plain { border: 0; background: transparent; padding: 0; width: 100%; font: inherit; color: inherit; }
.call-filter { margin: 12px 0; }
.call-filter svg, .call-dir svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.call-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.call-row {
  display: grid;
  grid-template-columns: 88px minmax(72px, 150px) 20px minmax(0, 1fr);
  gap: 10px;
  align-items: center;
  white-space: nowrap;
  min-width: 0;
}
.call-when, .call-who, .call-about { white-space: nowrap; }
.call-who, .call-about {
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.call-about {
  border: 0;
  background: none;
  padding: 0;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.call-dir { display: grid; place-items: center; }
.call-dir.in { color: #0c8f78; }
.call-dir.out { color: var(--accent); }
.call-dir.miss { color: #ff4829; }
.late {
  background: #ff4829;
  color: white;
  border-radius: 999px;
  padding: 3px 8px;
  font-size: 12px;
  font-weight: 700;
}
.body { flex: 1; min-height: 0; display: grid; grid-template-columns: 232px 1fr; }
.side {
  border-right: 1px solid var(--lead-line);
  padding: 12px;
  overflow: auto;
  background: var(--lead-side);
}
.side-label { margin: 4px 8px 8px; font-size: 12px; color: var(--muted); }
.side nav { display: flex; flex-direction: column; gap: 2px; }
.side button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  text-align: left;
  border: 0;
  background: transparent;
  border-radius: 12px;
  padding: 8px;
  color: var(--ink);
}
.side button.on { background: var(--dock-on); font-weight: 700; }
.side em {
  margin-left: auto;
  font-style: normal;
  font-size: 12px;
  color: var(--muted);
}
.pane { overflow: hidden; padding: 20px; background: var(--lead-bg); display: flex; flex-direction: column; min-height: 0; }
.lead-notifications { display: grid; gap: 6px; flex: none; max-height: min(29dvh, 240px); overflow: auto; padding: 6px 16px; border-bottom: 1px solid var(--lead-line); }
.lead-notifications:empty { display: none; }
.pane-body.activity-pane { overflow: clip; }
.pane-body { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; }
h2 { font-size: 22px; font-weight: 700; letter-spacing: -0.03em; }
.hint { color: var(--muted); margin: 4px 0 14px; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.wide { grid-column: 1 / -1; }
.stack { margin-top: 12px; }
textarea, .field { border-radius: 12px; border: 1px solid var(--line); background: var(--field); padding: 10px 12px; }
textarea { width: 100%; resize: vertical; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; letter-spacing: 0.01em; }
.add { margin-top: 10px; }
.rows, .thread { list-style: none; margin: 0; padding: 0; }
.rows li, .thread li { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; padding: 10px 0; border-top: 1px solid var(--hairline); }
.rows li.task-row {
  position: relative;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, max-content) 32px;
  align-items: center;
  column-gap: 12px;
  cursor: pointer;
}
.rows li.task-row > :not(canvas) { position: relative; z-index: 1; }
.rows li.task-row b {
  grid-column: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rows li.task-row .note { grid-column: 2; text-align: right; white-space: nowrap; }
.rows li.task-row .fire { grid-column: 3; }
.rows li.file-row { justify-content: flex-start; }
.row-actions button, .link { border: 0; background: transparent; color: var(--accent); font-weight: 700; }
.split-line { display: flex; justify-content: space-between; gap: 12px; align-items: center; margin: 14px 0; padding-top: 12px; border-top: 1px solid var(--hairline); }
.composer { display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px; }
.file-btn { position: relative; overflow: hidden; align-self: flex-start; border: 1px solid var(--line); background: var(--field); border-radius: 999px; padding: 8px 12px; }
.file-btn input { position: absolute; inset: 0; opacity: 0; }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; font-size: 12px; color: var(--muted); padding-bottom: 6px; }
td { padding: 10px 8px 10px 0; border-top: 1px solid var(--hairline); vertical-align: top; }
.wave { display: inline-flex; align-items: flex-end; gap: 2px; height: 16px; margin: 0 6px; }
.wave i { width: 3px; border-radius: 2px; background: var(--accent); display: block; }
.wave i:nth-child(1) { height: 6px; }
.wave i:nth-child(2) { height: 12px; }
.wave i:nth-child(3) { height: 8px; }
.wave i:nth-child(4) { height: 14px; }
.wave i:nth-child(5) { height: 7px; }
.wave i:nth-child(6) { height: 11px; }
.wave i:nth-child(7) { height: 5px; }
.ai { margin-left: 8px; border: 0; border-radius: 999px; padding: 3px 8px; background: color-mix(in srgb, var(--accent) 16%, white); color: var(--accent); font-weight: 700; }
.empty-box { margin-top: 12px; padding: 16px; border-radius: 16px; background: var(--field); color: var(--muted); }
.docs-actions { margin-top: 0; padding-top: 16px; }
.comment-form { margin-top: 16px; }
.thread { margin-top: 12px; }
.thread p { margin: 4px 0 0; }
.thread li { align-items: flex-start; justify-content: flex-start; }
.ava { width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; background: #d9e7f8; color: #1a4e86; font-size: 12px; font-weight: 800; flex: 0 0 auto; }
.drop {
  display: grid;
  place-items: center;
  min-height: 140px;
  border-radius: 18px;
  border: 1px dashed var(--line);
  background: var(--field);
  text-align: center;
  position: relative;
  color: var(--muted);
}
.drop.over { outline: 2px solid var(--accent); }
.drop input { position: absolute; inset: 0; opacity: 0; }
footer { border-top: 1px solid var(--lead-line); justify-content: flex-end; }
.chip-btn {
  border: 1px solid var(--line);
  background: var(--field);
  border-radius: 999px;
  padding: 6px 10px;
}
.chip-btn.on { background: var(--accent); color: var(--accent-ink); border-color: transparent; }
@media (max-width: 860px) {
  .sheet { border-radius: 20px; }
  .lead-notifications { max-height: min(18dvh, 120px); padding-inline: 10px; }
  .pane:has(.activity-pane) { padding-block: 10px; }
  .body { grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr); }
  .side { border-right: 0; border-bottom: 1px solid var(--hairline); padding: 8px; }
  .side nav { flex-direction: row; overflow-x: auto; }
  .side button { width: auto; white-space: nowrap; }
  .pane { min-height: 0; }
  .head { flex-direction: column; align-items: stretch; }
  .head-actions { margin-left: 0; }
  .field-row { grid-template-columns: 1fr; row-gap: 6px; }
  .field-label { padding-top: 0; }
  .contact-grid { grid-template-columns: minmax(0, 1fr); }
}
.owner-line { display: flex; gap: 8px; align-items: center; }
</style>
