<script setup lang="ts">
import { AnimatePresence, motion } from 'motion-v'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { formatDay, leadNumber } from '../data/format'
import { managerById, managerTone, managers, stages, type Deal, type ManagerId, type StageId } from '../data/mock'
import { openLinkedDocument } from '../data/documents'
import { ensureLeadChat, shareProposal } from '../port/chat'
import { proposalsForLead } from '../data/proposals'
import { closeLead, crm, moveDeal, openTask, removeDeal, toggleTaskUrgent } from '../data/store'
import { proposalsApi, type LeadProposalRow } from '../port/proposals'
import { leadsApi } from '../port/api'
import { isMockMode } from '../port/mode'
import { leadLayout } from '../leadLayout'
import ChatPane from './chat/ChatPane.vue'
import FireIcon from './FireIcon.vue'
import Icon from './Icon.vue'
import UserAvatar from './UserAvatar.vue'
import MonthCalendar from './MonthCalendar.vue'
import OverlayBackdrop from './OverlayBackdrop.vue'
import UrgentFire from './UrgentFire.vue'

type SectionId = 'main' | 'contacts' | 'requisites' | 'calls' | 'tasks' | 'docs' | 'comments' | 'files' | 'portal'

const router = useRouter()
const deal = computed(() => crm.deals.find((item) => item.id === crm.openLeadId) ?? null)

const sections: Array<{ id: SectionId; label: string; icon: 'user' | 'phone' | 'file' | 'tasks' | 'chat' | 'clip' | 'key' | 'pin' | 'bill' }> = [
  { id: 'main', label: 'Основное', icon: 'user' },
  { id: 'contacts', label: 'Контакты', icon: 'phone' },
  { id: 'requisites', label: 'Реквизиты и 1С', icon: 'file' },
  { id: 'calls', label: 'Звонки', icon: 'phone' },
  { id: 'tasks', label: 'Задачи', icon: 'tasks' },
  { id: 'docs', label: 'КП и счета', icon: 'bill' },
  { id: 'comments', label: 'Комментарии', icon: 'chat' },
  { id: 'files', label: 'Вложения', icon: 'clip' },
  { id: 'portal', label: 'Личный кабинет клиента', icon: 'key' },
]

const industries = ['Производство', 'СХП', 'Маслозавод', 'Торгующий', 'OEM', 'Сервис']
const holdings = ['Не в холдинге', 'РУСАГРО', 'ЭКОНИВА', 'Авангард-Агро']
const people = ['Не назначен', ...managers.map((person) => person.name)]

const section = ref<SectionId>('main')
const chatOpen = ref(false)
const working = ref('')
const official = ref('')
const owner = ref('Никитин')
const ownerId = computed(() => managers.find((person) => person.name === owner.value)?.id)
const coowners = ref<ManagerId[]>([])
const coOpen = ref(false)
const coFocus = ref(0)
const extraContacts = ref('')
const need = ref('')
const industry = ref('Производство')
const city = ref('Воронеж')
const region = ref('Воронежская область')
const holding = ref('ЭКОНИВА')
const contacts = ref<Array<{ id: string; name: string; role: string; phone: string; email: string }>>([])
const editingContact = ref<string | null>(null)
const inn = ref('9900000802')
const kpp = ref('990001001')
const counterpartyQuery = ref('')
const linked1c = ref(false)
const delivery = ref<'Самовывоз' | 'Доставка'>('Доставка')
const contractOn = ref(false)
const calls = ref<Array<{ id: string; when: string; type: string; who: string; about: string; listen: boolean }>>([])
const taskDraft = ref('')
const liveDocs = ref<LeadProposalRow[]>([])
const leadDocs = computed(() => (shown.value ? proposalsForLead(shown.value.id) : []))

function openProposal(query: Record<string, string>) {
  const id = shown.value?.id
  if (!id) return
  closeLead()
  void router.push({ path: '/proposals', query: { lead: id, ...query } })
}

function docTitle(row: { id: number; seq_num?: number; doc_type?: string }): string {
  return row.doc_type === 'invoice' ? `СЧ-2026/${row.id}` : `KP-${row.seq_num || row.id}`
}

function shareDoc(row: { id: number; seq_num?: number; doc_type?: string }) {
  const deal = shown.value
  if (!deal) return
  const chat = ensureLeadChat(deal.id, deal.company)
  shareProposal(chat.id, row.id, docTitle(row), deal.id)
  chatOpen.value = true
}

watch(section, () => {
  const id = shown.value?.id
  if (section.value !== 'docs' || !id || isMockMode() || !/^\d+$/.test(id)) {
    liveDocs.value = []
    return
  }
  void proposalsApi.byLead(Number(id)).then((response) => {
    liveDocs.value = response.data
  }).catch(() => {
    liveDocs.value = []
  })
})

const leadTasks = computed(() =>
  crm.tasks.filter((task) => task.dealId === shown.value?.id),
)
const comments = ref<Array<{ id: string; author: string; initials: string; at: string; text: string }>>([])
const commentDraft = ref('')
const files = ref<string[]>([])
const dragFile = ref(false)
const portalLink = ref('')
const portalNote = ref('')
const commKind = ref<'Встреча' | 'Звонок'>('Звонок')
const commAt = ref('2026-11-27T21:00')
const commOn = ref(true)
const pickerOpen = ref(false)
const callFilter = ref<'all' | 'in' | 'out'>('all')
const transfer = ref<string>('call')
const saved = ref('')
const confirmDelete = ref(false)
const showShips = ref(false)
const held = ref<Deal | null>(null)
let holdTimer = 0
const shown = computed(() => deal.value ?? held.value)

watch(deal, (value) => {
  window.clearTimeout(holdTimer)
  if (value) {
    held.value = value
    return
  }
  holdTimer = window.setTimeout(() => {
    if (!deal.value) held.value = null
  }, 220)
})

const numberLabel = computed(() => (shown.value ? leadNumber(shown.value.id) : ''))
const createdLabel = computed(() => (shown.value ? formatDay(shown.value.createdAt) : ''))
const sheetTransition = {
  opacity: { duration: 0.12, ease: 'easeOut' as const },
  layout: leadLayout.layout,
}
const overdue = computed(() => commOn.value && new Date(commAt.value).getTime() < new Date('2026-11-28T15:00').getTime())
const commDate = computed(() => commAt.value.slice(0, 10))
const commLabel = computed(() => {
  const [date, time] = commAt.value.split('T')
  if (!date) return 'Дата'
  const [year, month, day] = date.split('-')
  return `${day}.${month}.${year}${time ? `, ${time.slice(0, 5)}` : ''}`
})
const visibleCalls = computed(() =>
  calls.value.filter((row) => {
    if (callFilter.value === 'in') return row.type === 'Входящий'
    if (callFilter.value === 'out') return row.type === 'Исходящий'
    return true
  }),
)
const moveOptions = [...stages.map((item) => item.id), 'tender', 'later'] as const

function titleOf(id: string): string {
  if (id === 'tender') return 'Тендер'
  if (id === 'later') return 'Долгий ящик'
  return stages.find((item) => item.id === id)?.title ?? id
}

function seed(current: Deal) {
  if (!isMockMode() && /^\d+$/.test(current.id)) {
    void seedLive(Number(current.id))
    return
  }
  section.value = 'main'
  working.value = current.company.replace(/^ООО |^АО |^ЗАО |^ИП /g, '').replace(/[«»]/g, '')
  official.value = current.company
  owner.value = current.id === 'L-2401' ? 'Никитин' : managerById(current.managerId).name
  coowners.value = [...current.coExecutorIds]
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
  comments.value = [
    { id: 'm1', author: 'Ольга Морозова', initials: 'ОМ', at: '17.11.2026, 09:12', text: 'телефон недоступен, оставила заявку на повторный дозвон.' },
    { id: 'm2', author: 'Сергей Никитин', initials: 'СН', at: '24.11.2026, 11:40', text: 'Дозвонился. Просит цену на учебную партию до конца недели.' },
    { id: 'm3', author: 'Сергей Никитин', initials: 'СН', at: '26.11.2026, 18:02', text: 'Снабжение не торопит, КП смотрят внутри.' },
    { id: 'm4', author: 'Сергей Никитин', initials: 'СН', at: '27.11.2026, 16:20', text: 'встреча 4 декабря в 10 утра' },
  ]
  files.value = ['спецификация-demo-6204.pdf', 'счёт-учебный.xlsx']
  portalLink.value = ''
  portalNote.value = ''
  commKind.value = 'Звонок'
  commAt.value = '2026-11-27T21:00'
  commOn.value = true
  pickerOpen.value = false
  callFilter.value = 'all'
  transfer.value = current.park ?? current.stage
  saved.value = ''
  confirmDelete.value = false
  showShips.value = false
  taskDraft.value = ''
  commentDraft.value = ''
}

watch(deal, (value) => {
  if (value) seed(value)
}, { immediate: true })

function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !deal.value) return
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

function toggleCo(id: ManagerId) {
  coowners.value = coowners.value.includes(id)
    ? coowners.value.filter((item) => item !== id)
    : [...coowners.value, id]
}

function onCoKey(event: KeyboardEvent) {
  if (!coOpen.value && (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault()
    coOpen.value = true
    return
  }
  if (!coOpen.value) return
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    coFocus.value = (coFocus.value + 1) % managers.length
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    coFocus.value = (coFocus.value + managers.length - 1) % managers.length
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    const person = managers[coFocus.value]
    if (person) toggleCo(person.id)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    coOpen.value = false
  }
}

function setCommDate(iso: string) {
  const time = commAt.value.split('T')[1]?.slice(0, 5) || '21:00'
  commAt.value = `${iso}T${time}`
  pickerOpen.value = false
}

function shortWhen(when: string): string {
  const [date, time] = when.split(' ')
  const [day, month] = (date ?? '').split('.')
  return `${day}.${month} ${time ?? ''}`.trim()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  window.clearTimeout(holdTimer)
  window.removeEventListener('keydown', onKey)
})

async function seedLive(id: number) {
  section.value = 'main'
  const { data } = await leadsApi.get(id)
  working.value = data.name
  official.value = data.legal_name || data.name
  need.value = data.need_description || ''
  city.value = data.city || ''
  region.value = data.region || ''
  if (data.holding) holding.value = data.holding
  inn.value = data.inn || ''
  kpp.value = data.kpp || ''
  const [contactsRes, commentsRes, filesRes] = await Promise.all([
    leadsApi.listContacts(id),
    leadsApi.listComments(id),
    leadsApi.listAttachments(id),
  ])
  contacts.value = contactsRes.data.map((item) => ({
    id: String(item.id),
    name: item.name,
    role: item.position,
    phone: item.phone,
    email: '',
  }))
  comments.value = commentsRes.data.map((item) => ({
    id: String(item.id),
    author: item.author_name || '',
    initials: (item.author_name || '?').slice(0, 2),
    at: item.created_at || '',
    text: item.content,
  }))
  files.value = filesRes.data.map((item) => item.original_name)
}

function addContact() {
  contacts.value.push({ id: `c-${Date.now()}`, name: 'Новый контакт', role: 'Снабжение', phone: '+7 (900) 000-00-00', email: '' })
}

function addTask(title?: string) {
  const text = (title ?? taskDraft.value).trim()
  const current = shown.value
  if (!text || !current) return
  const manager = managers.find((person) => person.name === owner.value)
  crm.tasks.unshift({
    id: `t-${Date.now()}`,
    title: text,
    kind: 'call',
    status: 'todo',
    dealId: current.id,
    due: '04.12.2026',
    managerId: manager?.id ?? 'kol',
    urgent: false,
  })
  taskDraft.value = ''
}

function sendComment() {
  const text = commentDraft.value.trim()
  if (!text) return
  comments.value.push({ id: `m-${Date.now()}`, author: 'Андрей Соколов', initials: 'АС', at: '28.11.2026, сейчас', text })
  commentDraft.value = ''
}

function onFile(event: Event) {
  const list = (event.target as HTMLInputElement).files
  if (!list) return
  for (const file of list) files.value.push(file.name)
}

function onDropFile(event: DragEvent) {
  dragFile.value = false
  const list = event.dataTransfer?.files
  if (!list) return
  for (const file of list) files.value.push(file.name)
}

function makePortalLink() {
  portalLink.value = `https://demo.crm/enter/${numberLabel.value}-${Math.random().toString(36).slice(2, 8)}`
}

function save() {
  const current = deal.value
  if (!current) return
  current.company = official.value.trim() || current.company
  current.coExecutorIds = [...coowners.value]
  const chosen = managers.find((person) => person.name === owner.value)
  if (chosen) current.managerId = chosen.id
  if (transfer.value === 'tender' || transfer.value === 'later') {
    current.park = transfer.value
  } else {
    current.park = null
    moveDeal(current.id, transfer.value as StageId, null)
  }
  saved.value = 'Сохранено в этом черновике'
  window.setTimeout(() => {
    saved.value = ''
  }, 2200)
}

function goAnalysis() {
  closeLead()
  void router.push('/analysis')
}

const ships = computed(() => {
  const current = deal.value
  if (!current || current.shipmentsPlus <= 0) return []
  return Array.from({ length: current.shipmentsPlus }, (_, index) => ({
    id: `РЛ-${8100 + index}`,
    sum: Math.round(current.sum / current.shipmentsPlus),
  }))
})
</script>

<template>
  <OverlayBackdrop :open="Boolean(deal)" :z="40" @close="closeLead">
      <motion.section
        v-if="shown"
        class="sheet"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="`lead-title-${shown.id}`"
        :layout-id="`lead-${shown.id}`"
        :crossfade="false"
        :initial="{ opacity: 0 }"
        :animate="{ opacity: 1 }"
        :exit="{ opacity: 0 }"
        :transition="sheetTransition"
        @click.stop="pickerOpen = false; coOpen = false"
      >
        <header class="head">
          <div class="titles">
            <input v-model="working" class="title" :id="`lead-title-${shown.id}`" aria-label="Название лида" />
            <p class="note">Лид №{{ numberLabel }} · создан {{ createdLabel }}</p>
          </div>
          <div class="head-actions">
            <button type="button" class="btn-ghost" @click="section = 'calls'"><Icon name="phone" /> Позвонить</button>
            <button type="button" class="btn-ghost" @click="chatOpen = !chatOpen"><Icon name="chat" /> Чат</button>
            <button type="button" class="btn-ghost" @click="showShips = !showShips">Реализации</button>
            <button type="button" class="icon-btn" aria-label="Удалить" @click="confirmDelete = !confirmDelete"><Icon name="trash" /></button>
            <button type="button" class="icon-btn" aria-label="Закрыть" @click="closeLead"><Icon name="close" /></button>
          </div>
        </header>
        <div v-if="confirmDelete" class="confirm">
          <p>Удалить лид из черновика?</p>
          <div class="confirm-actions">
            <button type="button" class="btn-primary" @click="shown && removeDeal(shown.id)">Удалить</button>
            <button type="button" class="btn-ghost" @click="confirmDelete = false">Отмена</button>
          </div>
        </div>
        <ul v-if="showShips" class="ships">
          <li v-if="ships.length === 0">Реализаций пока нет. Счётчик «Отгрузка +0».</li>
          <li v-for="row in ships" :key="row.id">{{ row.id }} · учебная отгрузка</li>
        </ul>

        <div class="strip" :class="{ off: !commOn }" @click.stop>
          <strong>След. коммуникация</strong>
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
              <MonthCalendar :model-value="commDate" @update:model-value="setCommDate" />
            </div>
          </div>
          <span v-if="overdue" class="late">просрочено на 18 ч</span>
          <button v-if="commOn" type="button" class="btn-ghost" @click="commOn = false">снять</button>
          <button v-else type="button" class="btn-ghost" @click="commOn = true">Назначить</button>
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
                <em v-else-if="item.id === 'comments'">{{ comments.length }}</em>
                <em v-else-if="item.id === 'files'">{{ files.length }}</em>
              </button>
            </nav>
          </aside>
          <div class="pane">
            <AnimatePresence mode="wait">
              <motion.div
                :key="section"
                :initial="{ opacity: 0, x: 14 }"
                :animate="{ opacity: 1, x: 0 }"
                :exit="{ opacity: 0, x: -10 }"
                :transition="{ duration: 0.22 }"
              >
                <template v-if="section === 'main'">
                  <h2>Основное</h2>
                  <div class="fields">
                    <div class="field-row">
                      <span class="field-label">Ответственный</span>
                      <span class="owner-line">
                        <UserAvatar v-if="ownerId" :id="ownerId" :size="28" />
                        <select v-model="owner" class="field"><option v-for="person in people.slice(1)" :key="person">{{ person }}</option></select>
                      </span>
                    </div>
                    <div class="field-row">
                      <span class="field-label">Соисполнитель</span>
                      <div class="multi" @click.stop>
                        <div
                          class="multi-box"
                          role="combobox"
                          tabindex="0"
                          aria-label="Соисполнитель"
                          aria-haspopup="listbox"
                          :aria-expanded="coOpen"
                          @click="coOpen = !coOpen"
                          @keydown="onCoKey"
                        >
                          <span v-for="id in coowners" :key="id" class="person-chip">
                            <i :style="{ background: managerTone[id].bg, color: managerTone[id].fg }">{{ managerById(id).initials }}</i>
                            {{ managerById(id).name }}
                            <button type="button" :aria-label="`Убрать ${managerById(id).name}`" @click.stop="toggleCo(id)">×</button>
                          </span>
                        </div>
                        <ul v-if="coOpen" class="multi-list" role="listbox" aria-multiselectable="true" aria-label="Сотрудники">
                          <li v-for="(person, index) in managers" :key="person.id" role="option" :aria-selected="coowners.includes(person.id)">
                            <button
                              type="button"
                              :class="{ on: coowners.includes(person.id), focus: coFocus === index }"
                              @click="toggleCo(person.id)"
                            >
                              <span class="mark">{{ coowners.includes(person.id) ? '✓' : '' }}</span>
                              {{ person.full }}
                            </button>
                          </li>
                        </ul>
                      </div>
                    </div>
                    <div class="field-row">
                      <span class="field-label">Доп. контакты</span>
                      <input v-model="extraContacts" class="field" />
                    </div>
                    <div class="field-row">
                      <span class="field-label">Отрасль</span>
                      <select v-model="industry" class="field"><option v-for="item in industries" :key="item">{{ item }}</option></select>
                    </div>
                    <div class="field-row">
                      <span class="field-label">Город</span>
                      <input v-model="city" class="field" />
                    </div>
                    <div class="field-row">
                      <span class="field-label">Регион</span>
                      <input v-model="region" class="field" />
                    </div>
                    <div class="field-row">
                      <span class="field-label">Холдинг</span>
                      <select v-model="holding" class="field"><option v-for="item in holdings" :key="item">{{ item }}</option></select>
                    </div>
                  </div>
                  <div class="field-row">
                    <span class="field-label">Потребность</span>
                    <textarea v-model="need" rows="4"></textarea>
                  </div>
                </template>

                <template v-else-if="section === 'contacts'">
                  <h2>Контакты</h2>
                  <div class="contact-grid">
                    <span class="field-label">Имя</span>
                    <span class="field-label">Телефон</span>
                    <span class="field-label">Почта</span>
                    <span></span>
                    <template v-for="contact in contacts" :key="contact.id">
                      <span class="who">
                        <template v-if="editingContact === contact.id">
                          <input v-model="contact.name" class="plain" aria-label="Имя" />
                          <input v-model="contact.role" class="plain" aria-label="Роль" />
                        </template>
                        <template v-else>{{ contact.name }}<span v-if="contact.role"> · {{ contact.role }}</span></template>
                      </span>
                      <input v-if="editingContact === contact.id" v-model="contact.phone" class="plain phone" aria-label="Телефон" />
                      <span v-else class="phone">{{ contact.phone }}</span>
                      <input v-if="editingContact === contact.id" v-model="contact.email" class="plain" aria-label="Почта" />
                      <span v-else>{{ contact.email }}</span>
                      <span class="row-actions">
                        <button type="button" @click="editingContact = editingContact === contact.id ? null : contact.id">Изм.</button>
                        <button type="button" @click="section = 'calls'">Звонок</button>
                        <button type="button" @click="contacts = contacts.filter((item) => item.id !== contact.id)">Удалить</button>
                      </span>
                    </template>
                  </div>
                  <button type="button" class="btn-ghost add" @click="addContact">+ Добавить контакт</button>
                </template>

                <template v-else-if="section === 'requisites'">
                  <h2>Реквизиты и 1С</h2>
                  <div class="fields">
                    <div class="field-row">
                      <span class="field-label">Контрагент</span>
                      <input v-model="counterpartyQuery" class="field" aria-label="Контрагент" />
                    </div>
                    <div class="field-row">
                      <span class="field-label">ИНН</span>
                      <input v-model="inn" class="field mono" />
                    </div>
                    <div class="field-row">
                      <span class="field-label">КПП</span>
                      <input v-model="kpp" class="field mono" />
                    </div>
                    <div class="field-row">
                      <span class="field-label">1С</span>
                      <span class="value-line">
                        <span>Управление торговлей</span>
                        <button type="button" class="btn-primary" @click="linked1c = true">Связать с 1С</button>
                      </span>
                    </div>
                    <div class="field-row">
                      <span class="field-label">Доставка</span>
                      <div class="seg">
                        <button type="button" :class="{ on: delivery === 'Самовывоз' }" @click="delivery = 'Самовывоз'">Самовывоз</button>
                        <button type="button" :class="{ on: delivery === 'Доставка' }" @click="delivery = 'Доставка'">Доставка</button>
                      </div>
                    </div>
                    <div class="field-row">
                      <span class="field-label">Договор</span>
                      <button type="button" class="switch" :class="{ on: contractOn }" role="switch" :aria-checked="contractOn" @click="contractOn = !contractOn"><span></span></button>
                    </div>
                  </div>
                  <button type="button" class="btn-ghost add" @click="addTask('Задача на договор')">＋ Задача на договор</button>
                </template>

                <template v-else-if="section === 'calls'">
                  <h2>Звонки</h2>
                  <div class="seg call-filter" role="group" aria-label="Фильтр звонков">
                    <button type="button" :class="{ on: callFilter === 'all' }" @click="callFilter = 'all'">Все</button>
                    <button type="button" :class="{ on: callFilter === 'in' }" aria-label="Входящие" title="Входящие" @click="callFilter = 'in'">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3v5h5" /><path d="m21 3-5 5" /><path d="M22 16.9v2a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.7A2 2 0 0 1 4.1 2h2a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L7.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" /></svg>
                    </button>
                    <button type="button" :class="{ on: callFilter === 'out' }" aria-label="Исходящие" title="Исходящие" @click="callFilter = 'out'">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 8V3h-5" /><path d="m16 8 6-6" /><path d="M22 16.9v2a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.7A2 2 0 0 1 4.1 2h2a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L7.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" /></svg>
                    </button>
                  </div>
                  <ul class="call-list">
                    <li v-for="row in visibleCalls" :key="row.id" class="call-row">
                      <span class="call-when">{{ shortWhen(row.when) }}</span>
                      <span class="call-who" :title="row.who">{{ row.who }}</span>
                      <span
                        class="call-dir"
                        :class="row.type === 'Входящий' ? 'in' : row.type === 'Пропущенный' ? 'miss' : 'out'"
                        :title="row.type"
                        :aria-label="row.type"
                      >
                        <svg v-if="row.type === 'Входящий' || row.type === 'Пропущенный'" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3v5h5" /><path d="m21 3-5 5" /><path d="M22 16.9v2a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.7A2 2 0 0 1 4.1 2h2a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L7.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" /></svg>
                        <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M22 8V3h-5" /><path d="m16 8 6-6" /><path d="M22 16.9v2a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.7A2 2 0 0 1 4.1 2h2a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L7.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" /></svg>
                      </span>
                      <button type="button" class="call-about" :title="row.about" @click="goAnalysis">{{ row.about }}</button>
                    </li>
                  </ul>
                </template>

                <template v-else-if="section === 'tasks'">
                  <h2>Задачи по лиду</h2>
                  <p v-if="leadTasks.length === 0" class="empty-box">По этому лиду задач пока нет.</p>
                  <ul v-else class="rows">
                    <li v-for="task in leadTasks" :key="task.id" class="task-row" @click="openTask(task.id)">
                      <UrgentFire v-if="task.urgent" />
                      <b>{{ task.title }}</b>
                      <button
                        type="button"
                        class="fire"
                        :class="{ on: task.urgent }"
                        :title="task.urgent ? 'Снять срочность' : 'Срочная'"
                        :aria-label="task.urgent ? 'Снять срочность' : 'Срочная'"
                        @click.stop="toggleTaskUrgent(task.id)"
                      ><FireIcon :lit="task.urgent" /></button>
                      <span class="note">{{ managerById(task.managerId).name }} · до {{ task.due }}</span>
                    </li>
                  </ul>
                  <form class="task-add inline" @submit.prevent="addTask()">
                    <input v-model="taskDraft" class="field" aria-label="Задача" />
                    <button type="submit" class="btn-primary">Поставить задачу</button>
                  </form>
                </template>

                <template v-else-if="section === 'docs'">
                  <h2>КП и счета</h2>
                  <p v-if="leadDocs.length === 0 && liveDocs.length === 0" class="empty-box">По этому лиду документов пока нет.</p>
                  <ul v-else class="rows">
                    <li v-for="doc in leadDocs" :key="doc.id">
                      <b>{{ docTitle(doc) }}</b>
                      <span class="note">{{ doc.status === 'sent' ? 'Отправлено' : doc.status === 'draft' ? 'Черновик' : doc.status }} · {{ Math.round(doc.total_amount).toLocaleString('ru-RU') }} ₽</span>
                      <button v-if="doc.doc_type !== 'invoice'" type="button" class="btn-ghost" @click="openLinkedDocument(doc.id, 'kp', `lead-doc-${doc.id}-kp`)">Открыть КП</button>
                      <button v-if="doc.doc_type !== 'kp'" type="button" class="btn-ghost" @click="openLinkedDocument(doc.id, 'invoice', `lead-doc-${doc.id}-invoice`)">Открыть счёт</button>
                      <button type="button" class="btn-ghost" @click="shareDoc(doc)">В чат</button>
                    </li>
                    <li v-for="doc in liveDocs" :key="`live-${doc.id}`">
                      <b>{{ docTitle(doc) }}</b>
                      <span class="note">{{ doc.status }} · {{ Math.round(doc.total_amount).toLocaleString('ru-RU') }} ₽</span>
                      <button v-if="doc.doc_type !== 'invoice'" type="button" class="btn-ghost" @click="openLinkedDocument(doc.id, 'kp', `lead-doc-${doc.id}-kp`)">Открыть КП</button>
                      <button v-if="doc.doc_type !== 'kp'" type="button" class="btn-ghost" @click="openLinkedDocument(doc.id, 'invoice', `lead-doc-${doc.id}-invoice`)">Открыть счёт</button>
                      <button type="button" class="btn-ghost" @click="shareDoc(doc)">В чат</button>
                    </li>
                  </ul>
                  <div class="inline">
                    <button type="button" class="btn-primary" @click="openProposal({ doc: 'kp' })">Новое КП</button>
                    <button type="button" class="btn-ghost" @click="openProposal({ doc: 'invoice' })">Новый счёт</button>
                  </div>
                </template>

                <template v-else-if="section === 'comments'">
                  <h2>Комментарии</h2>
                  <form class="inline" @submit.prevent="sendComment">
                    <input v-model="commentDraft" class="field" aria-label="Комментарий" />
                    <button class="btn-primary" type="submit" :disabled="!commentDraft.trim()">Отправить</button>
                  </form>
                </template>

                <template v-else-if="section === 'files'">
                  <h2 class="with-icon">
                    <svg class="clip clip-lg" viewBox="0 0 24 24" aria-hidden="true"><path d="M21.4 11.1 12.1 20.4a5 5 0 0 1-7.1-7.1l9.2-9.2a3.5 3.5 0 0 1 5 5L9.9 18.4a2 2 0 0 1-2.8-2.8l8.5-8.5" /></svg>
                    Вложения ({{ files.length }})
                  </h2>
                  <label class="drop" :class="{ over: dragFile }" @dragover.prevent="dragFile = true" @dragleave="dragFile = false" @drop.prevent="onDropFile">
                    <input type="file" multiple aria-label="Файл" @change="onFile" />
                  </label>
                  <ul class="rows">
                    <li v-for="file in files" :key="file" class="file-row">
                      <svg class="clip" viewBox="0 0 24 24" aria-hidden="true"><path d="M21.4 11.1 12.1 20.4a5 5 0 0 1-7.1-7.1l9.2-9.2a3.5 3.5 0 0 1 5 5L9.9 18.4a2 2 0 0 1-2.8-2.8l8.5-8.5" /></svg>
                      <b>{{ file }}</b>
                    </li>
                  </ul>
                </template>

                <template v-else>
                  <div class="stack-blocks">
                    <h2>Личный кабинет клиента</h2>
                    <div>
                      <button type="button" class="btn-primary" @click="makePortalLink">Ссылка для входа</button>
                      <p v-if="portalLink" class="link-box">{{ portalLink }}</p>
                    </div>
                    <div class="links">
                      <button type="button" class="btn-ghost" @click="portalNote = 'Портал'">Портал</button>
                      <button type="button" class="btn-ghost" @click="portalNote = 'HHB'">HHB</button>
                    </div>
                    <p v-if="portalNote">{{ portalNote }}</p>
                    <p class="empty-box">Заявки из кабинета: Пока нет</p>
                  </div>
                </template>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <aside v-if="chatOpen && shown" class="lead-chat" aria-label="Чат по лиду">
          <header class="chat-head">
            <b>Чат по лиду</b>
            <button type="button" class="icon-btn" aria-label="Закрыть чат" @click="chatOpen = false">×</button>
          </header>
          <ChatPane mode="drawer" :lead-id="shown.id" :lead-title="shown.company" />
        </aside>

        <footer>
          <div class="move">
            <span>Перенести</span>
            <button
              v-for="item in moveOptions"
              :key="item"
              type="button"
              class="chip-btn"
              :class="{ on: transfer === item }"
              @click="transfer = item"
            >{{ titleOf(item) }}</button>
          </div>
          <div class="save">
            <span v-if="saved" class="note">{{ saved }}</span>
            <button type="button" class="btn-primary" @click="save">Сохранить</button>
          </div>
        </footer>
      </motion.section>
  </OverlayBackdrop>
</template>

<style scoped>
.sheet {
  position: relative;
  z-index: 1;
  width: min(1080px, 100%);
  height: min(860px, calc(100vh - 40px));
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
  will-change: transform;
}
.head, .strip, footer {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 14px 16px;
}
.head, footer { background: var(--lead-bg); }
.head { align-items: center; border-bottom: 1px solid var(--lead-line); }
.head-actions { margin-left: auto; }
.titles { flex: 1; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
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
.head-actions, .row-actions, .links, .inline, .save, .move { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.head-actions .btn-ghost, .icon-btn { display: inline-flex; align-items: center; gap: 6px; }
.icon-btn {
  width: 36px; height: 36px; border-radius: 50%;
  border: 1px solid var(--line); background: var(--field); display: grid; place-items: center;
}
.icon-btn svg, .side svg, .btn-ghost svg { width: 16px; height: 16px; }
.confirm, .ships { margin: 0 16px 8px; }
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
.ships { list-style: none; padding: 0; }
.strip {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--lead-bg);
  border-bottom: 1px solid var(--lead-line);
  flex-wrap: wrap;
}
.when-wrap { position: relative; }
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
  left: 0;
  width: 320px;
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
.stack-blocks { display: flex; flex-direction: column; gap: 18px; }
.stack-blocks .link-box { margin-top: 10px; }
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
.call-filter { margin: 0 0 12px; }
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
.pane { overflow: auto; padding: 18px 20px 28px; background: var(--lead-bg); }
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
.link-box { margin-top: 10px; padding: 10px; border-radius: 12px; background: var(--field); }
footer { border-top: 1px solid var(--lead-line); justify-content: space-between; }
.chip-btn {
  border: 1px solid var(--line);
  background: var(--field);
  border-radius: 999px;
  padding: 6px 10px;
}
.chip-btn.on { background: var(--accent); color: var(--accent-ink); border-color: transparent; }
@media (max-width: 860px) {
  .sheet { height: calc(100vh - 16px); border-radius: 20px; }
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
  footer { align-items: flex-start; }
  .lead-chat { width: 100%; }
}
.owner-line { display: flex; gap: 8px; align-items: center; }
.lead-chat {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(440px, 100%);
  z-index: 6;
  background: var(--lead-bg);
  border-left: 1px solid var(--lead-line);
  box-shadow: var(--shadow);
  display: flex;
  flex-direction: column;
  padding: 10px;
  overflow: auto;
}
.chat-head { display: flex; justify-content: space-between; align-items: center; }
</style>
