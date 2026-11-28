<script setup lang="ts">
import { AnimatePresence, motion } from 'motion-v'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { managerById, managers, stages, type Deal, type StageId } from '../data/mock'
import { closeLead, crm, moveDeal, removeDeal } from '../data/store'
import Icon from './Icon.vue'

type SectionId = 'main' | 'contacts' | 'requisites' | 'calls' | 'tasks' | 'comments' | 'files' | 'portal'

const router = useRouter()
const deal = computed(() => crm.deals.find((item) => item.id === crm.openLeadId) ?? null)

const sections: Array<{ id: SectionId; label: string; icon: 'user' | 'phone' | 'file' | 'tasks' | 'chat' | 'clip' | 'key' | 'pin' }> = [
  { id: 'main', label: 'Основное', icon: 'user' },
  { id: 'contacts', label: 'Контакты', icon: 'phone' },
  { id: 'requisites', label: 'Реквизиты и 1С', icon: 'file' },
  { id: 'calls', label: 'Звонки', icon: 'phone' },
  { id: 'tasks', label: 'Задачи', icon: 'tasks' },
  { id: 'comments', label: 'Комментарии', icon: 'chat' },
  { id: 'files', label: 'Вложения', icon: 'clip' },
  { id: 'portal', label: 'Личный кабинет клиента', icon: 'key' },
]

const industries = ['Производство', 'СХП', 'Маслозавод', 'Торгующий', 'OEM', 'Сервис']
const holdings = ref(['Не в холдинге', 'РУСАГРО', 'ЭКОНИВА', 'Авангард-Агро'])
const people = ['Не назначен', ...managers.map((person) => person.name)]

const section = ref<SectionId>('main')
const working = ref('')
const official = ref('')
const owner = ref('Паринов')
const coowner = ref('Не назначен')
const extraContacts = ref('')
const industry = ref('Производство')
const city = ref('Воронеж')
const region = ref('Воронежская область')
const holding = ref('ЭКОНИВА')
const newHolding = ref(false)
const holdingDraft = ref('')
const need = ref('Подшипники DEMO-6204 и ролики мок-NU209 для учебной линии. Объём и срок пока ориентир.')
const contacts = ref<Array<{ id: string; name: string; role: string; phone: string }>>([])
const editingContact = ref<string | null>(null)
const inn = ref('9900000802')
const kpp = ref('990001001')
const counterpartyQuery = ref('')
const linked1c = ref(false)
const delivery = ref<'Самовывоз' | 'Доставка'>('Доставка')
const contractOn = ref(false)
const callDir = ref<'Исходящий' | 'Входящий'>('Исходящий')
const callSummary = ref('')
const callTranscript = ref('')
const audioName = ref('')
const calls = ref<Array<{ id: string; when: string; type: string; who: string; about: string; listen: boolean }>>([])
const tasks = ref<Array<{ id: string; title: string; due: string; who: string }>>([])
const taskDraft = ref('')
const comments = ref<Array<{ id: string; author: string; initials: string; at: string; text: string }>>([])
const commentDraft = ref('')
const files = ref<string[]>([])
const dragFile = ref(false)
const portalLink = ref('')
const portalNote = ref('')
const commKind = ref<'Встреча' | 'Звонок'>('Звонок')
const commAt = ref('2026-11-27T21:00')
const commEdit = ref(false)
const commOn = ref(true)
const transfer = ref<string>('call')
const saved = ref('')
const confirmDelete = ref(false)
const showShips = ref(false)

const suggestions = ['ООО «Мок-Подшипник Север»', 'АО «Выдуманный Вал»', 'ООО «Демо-Привод 17»', 'ЗАО «Облачный Сепаратор»']
const found = computed(() => {
  const q = counterpartyQuery.value.trim().toLowerCase()
  if (q.length < 2) return []
  return suggestions.filter((item) => item.toLowerCase().includes(q))
})

const numberLabel = computed(() => (deal.value?.id === 'L-2401' ? '802' : (deal.value?.id.replace(/\D/g, '') ?? '802')))
const overdue = computed(() => commOn.value && new Date(commAt.value).getTime() < new Date('2026-11-28T15:00').getTime())
const moveOptions = [...stages.map((item) => item.id), 'tender', 'later'] as const

function titleOf(id: string): string {
  if (id === 'tender') return 'Тендер'
  if (id === 'later') return 'Долгий ящик'
  return stages.find((item) => item.id === id)?.title ?? id
}

function seed(current: Deal) {
  section.value = 'main'
  working.value = current.company.replace(/^ООО |^АО |^ЗАО |^ИП /g, '').replace(/[«»]/g, '')
  official.value = current.company
  owner.value = current.id === 'L-2401' ? 'Паринов' : managerById(current.managerId).name
  coowner.value = 'Часовских'
  extraContacts.value = 'бухгалтерия, учебный добавочный 214'
  industry.value = 'Производство'
  city.value = 'Воронеж'
  region.value = 'Воронежская область'
  holding.value = 'ЭКОНИВА'
  need.value = `Нужны ${current.product}. Сумма в карточке учебная.`
  contacts.value = [
    { id: 'c1', name: 'Без имени', role: '', phone: '+7 (800) 250-10-36' },
    { id: 'c2', name: 'Андрей Викторович', role: 'Закупщик', phone: current.phone.replace(/(\d{3})(\d{2})(\d{2})$/, '($1) $2-$3').includes('(') ? current.phone : '+7 (900) 111-20-36' },
  ]
  inn.value = current.id === 'L-2401' ? '9900000802' : '9900001042'
  kpp.value = '990001001'
  counterpartyQuery.value = ''
  linked1c.value = false
  delivery.value = 'Доставка'
  contractOn.value = current.stage === 'invoice' || current.stage === 'ship'
  callDir.value = 'Исходящий'
  callSummary.value = ''
  callTranscript.value = ''
  audioName.value = ''
  calls.value = [
    { id: 'j1', when: '24.11.2026 11:20', type: 'Исходящий', who: 'Денис Паринов', about: 'Первый выход на снабжение, запросили спецификацию.', listen: false },
    { id: 'j2', when: '25.11.2026 16:05', type: 'Входящий', who: 'Денис Паринов', about: 'Уточнили количество DEMO-6204.', listen: false },
    { id: 'j3', when: '26.11.2026 10:40', type: 'Исходящий', who: 'Денис Паринов', about: 'клиент попросил перезвонить в четверг...', listen: true },
    { id: 'j4', when: '27.11.2026 15:15', type: 'Исходящий', who: 'Денис Паринов', about: 'Зафиксировали следующий шаг по карточке.', listen: false },
  ]
  tasks.value = [
    { id: 't1', title: 'Подготовить КП на DEMO-6204', due: '28.11.2026', who: 'Денис Паринов' },
    { id: 't2', title: 'Повторить звонок после обеда', due: '27.11.2026', who: 'Мария Часовских' },
  ]
  comments.value = [
    { id: 'm1', author: 'Мария Часовских', initials: 'МЧ', at: '17.11.2026, 09:12', text: 'телефон недоступен, оставила заявку на повторный дозвон.' },
    { id: 'm2', author: 'Денис Паринов', initials: 'ДП', at: '24.11.2026, 11:40', text: 'Дозвонился. Просит цену на учебную партию до конца недели.' },
    { id: 'm3', author: 'Денис Паринов', initials: 'ДП', at: '26.11.2026, 18:02', text: 'Снабжение не торопит, КП смотрят внутри.' },
    { id: 'm4', author: 'Денис Паринов', initials: 'ДП', at: '27.11.2026, 16:20', text: 'встреча 4 декабря в 10 утра' },
  ]
  files.value = []
  portalLink.value = ''
  portalNote.value = ''
  commKind.value = 'Звонок'
  commAt.value = '2026-11-27T21:00'
  commEdit.value = false
  commOn.value = true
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
  if (event.key === 'Escape' && deal.value) closeLead()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

function addHolding() {
  const name = holdingDraft.value.trim()
  if (!name) return
  holdings.value.push(name)
  holding.value = name
  holdingDraft.value = ''
  newHolding.value = false
}

function addContact() {
  contacts.value.push({ id: `c-${Date.now()}`, name: 'Новый контакт', role: 'Снабжение', phone: '+7 (900) 000-00-00' })
}

function recordCall() {
  if (!callSummary.value.trim()) return
  calls.value.unshift({
    id: `j-${Date.now()}`,
    when: '28.11.2026 16:10',
    type: callDir.value,
    who: 'Денис Паринов',
    about: callSummary.value.trim(),
    listen: Boolean(audioName.value),
  })
  callSummary.value = ''
  callTranscript.value = ''
  audioName.value = ''
}

function addTask(title?: string) {
  const text = (title ?? taskDraft.value).trim()
  if (!text) return
  tasks.value.unshift({ id: `t-${Date.now()}`, title: text, due: '04.12.2026', who: owner.value === 'Паринов' ? 'Денис Паринов' : owner.value })
  taskDraft.value = ''
}

function sendComment() {
  const text = commentDraft.value.trim()
  if (!text) return
  comments.value.push({ id: `m-${Date.now()}`, author: 'Алексей Колядин', initials: 'АК', at: '28.11.2026, сейчас', text })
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

function goCalendar() {
  closeLead()
  void router.push('/calendar')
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
  <AnimatePresence>
    <motion.div
      v-if="deal"
      class="backdrop"
      :initial="{ opacity: 0 }"
      :animate="{ opacity: 1 }"
      :exit="{ opacity: 0 }"
      @click="closeLead"
    >
      <motion.section
        class="sheet glass"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="`lead-title-${deal.id}`"
        :layout-id="`lead-${deal.id}`"
        :initial="{ opacity: 0, scale: 0.96, y: 18 }"
        :animate="{ opacity: 1, scale: 1, y: 0 }"
        :exit="{ opacity: 0, scale: 0.98, y: 12 }"
        :transition="{ type: 'spring', stiffness: 340, damping: 32 }"
        @click.stop
      >
        <header class="head">
          <div class="titles">
            <label>
              Рабочее название
              <input v-model="working" class="title" :id="`lead-title-${deal.id}`" />
            </label>
            <label>
              Официальное название — из DaData
              <input v-model="official" class="official" />
            </label>
            <p class="note">Лид №{{ numberLabel }} · создан 16.11.2026</p>
          </div>
          <label class="owner">
            Ответственный
            <select v-model="owner" class="field">
              <option v-for="person in people.slice(1)" :key="person">{{ person }}</option>
            </select>
          </label>
          <div class="head-actions">
            <button type="button" class="btn-ghost" @click="section = 'calls'"><Icon name="phone" /> Позвонить</button>
            <button type="button" class="btn-ghost" @click="showShips = !showShips">Реализации</button>
            <button type="button" class="icon-btn" aria-label="Удалить" @click="confirmDelete = !confirmDelete"><Icon name="trash" /></button>
            <button type="button" class="icon-btn" aria-label="Закрыть" @click="closeLead"><Icon name="close" /></button>
          </div>
        </header>
        <p v-if="confirmDelete" class="confirm">
          Удалить лид из черновика?
          <button type="button" class="btn-primary" @click="removeDeal(deal.id)">Удалить</button>
          <button type="button" class="btn-ghost" @click="confirmDelete = false">Отмена</button>
        </p>
        <ul v-if="showShips" class="ships">
          <li v-if="ships.length === 0">Реализаций пока нет. Счётчик «Отгрузка +0».</li>
          <li v-for="row in ships" :key="row.id">{{ row.id }} · учебная отгрузка</li>
        </ul>

        <div class="strip" :class="{ off: !commOn }">
          <strong>След. коммуникация</strong>
          <div v-if="commOn" class="seg">
            <button type="button" :class="{ on: commKind === 'Встреча' }" @click="commKind = 'Встреча'">Встреча</button>
            <button type="button" :class="{ on: commKind === 'Звонок' }" @click="commKind = 'Звонок'">Звонок</button>
          </div>
          <input v-if="commOn" v-model="commAt" class="field when" type="datetime-local" :disabled="!commEdit" />
          <button v-if="commOn" type="button" class="btn-ghost" @click="commEdit = !commEdit">Изменить</button>
          <button v-if="commOn" type="button" class="btn-ghost" @click="goCalendar">📅 в календаре</button>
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
                  <p class="hint">Кто ведёт лид и откуда потребность.</p>
                  <div class="grid">
                    <label>Ответственный<select v-model="owner" class="field"><option v-for="person in people.slice(1)" :key="person">{{ person }}</option></select></label>
                    <label>Соисполнитель<select v-model="coowner" class="field"><option v-for="person in people" :key="person">{{ person }}</option></select></label>
                    <label class="wide">Доп. контакты<input v-model="extraContacts" class="field" /></label>
                    <label>Отрасль<select v-model="industry" class="field"><option v-for="item in industries" :key="item">{{ item }}</option></select></label>
                    <label>Город<input v-model="city" class="field" /></label>
                    <label>Регион<input v-model="region" class="field" /></label>
                    <label>
                      Холдинг
                      <select v-model="holding" class="field"><option v-for="item in holdings" :key="item">{{ item }}</option></select>
                    </label>
                  </div>
                  <button type="button" class="btn-ghost add" @click="newHolding = !newHolding">Добавить новый холдинг</button>
                  <div v-if="newHolding" class="inline">
                    <input v-model="holdingDraft" class="field" placeholder="Название холдинга" />
                    <button type="button" class="btn-primary" @click="addHolding">Добавить</button>
                  </div>
                  <label class="stack">Потребность<textarea v-model="need" rows="4"></textarea></label>
                </template>

                <template v-else-if="section === 'contacts'">
                  <h2>Контакты</h2>
                  <p class="hint">Телефоны в моноширинном виде, как в боевой карточке.</p>
                  <ul class="rows">
                    <li v-for="contact in contacts" :key="contact.id">
                      <template v-if="editingContact === contact.id">
                        <input v-model="contact.name" class="field" />
                        <input v-model="contact.role" class="field" placeholder="Роль" />
                        <input v-model="contact.phone" class="field mono" />
                      </template>
                      <template v-else>
                        <b>{{ contact.name }}<span v-if="contact.role"> · {{ contact.role }}</span></b>
                        <span class="mono">{{ contact.phone }}</span>
                      </template>
                      <span class="row-actions">
                        <button type="button" @click="editingContact = editingContact === contact.id ? null : contact.id">Изм.</button>
                        <button type="button" @click="section = 'calls'">Звонок</button>
                        <button type="button" @click="contacts = contacts.filter((item) => item.id !== contact.id)">Удалить</button>
                      </span>
                    </li>
                  </ul>
                  <button type="button" class="btn-ghost add" @click="addContact">+ Добавить контакт</button>
                </template>

                <template v-else-if="section === 'requisites'">
                  <h2>Реквизиты и 1С</h2>
                  <p class="hint">Поиск контрагента как в DaData, связь с управлением торговлей.</p>
                  <label class="stack">Контрагент
                    <input v-model="counterpartyQuery" class="field" placeholder="ИНН или название" />
                  </label>
                  <ul v-if="found.length" class="suggest">
                    <li v-for="item in found" :key="item"><button type="button" @click="official = item; counterpartyQuery = item">{{ item }}</button></li>
                  </ul>
                  <div class="grid">
                    <label>ИНН<input v-model="inn" class="field mono" /></label>
                    <label>КПП<input v-model="kpp" class="field mono" /></label>
                  </div>
                  <div class="split-line">
                    <div>
                      <b>1С: Управление торговлей</b>
                      <p class="hint">{{ linked1c ? 'Карточка связана с учебной базой.' : 'Контрагент ещё не связан.' }}</p>
                    </div>
                    <button type="button" class="btn-primary" @click="linked1c = true">🔗 Связать с 1С</button>
                  </div>
                  <p class="field-label">Доставка</p>
                  <div class="seg">
                    <button type="button" :class="{ on: delivery === 'Самовывоз' }" @click="delivery = 'Самовывоз'">Самовывоз</button>
                    <button type="button" :class="{ on: delivery === 'Доставка' }" @click="delivery = 'Доставка'">Доставка</button>
                  </div>
                  <div class="split-line">
                    <div>
                      <b>Договор</b>
                      <p class="hint">Включить, если уже заводим договорную задачу.</p>
                    </div>
                    <button type="button" class="switch" :class="{ on: contractOn }" role="switch" :aria-checked="contractOn" @click="contractOn = !contractOn"><span></span></button>
                  </div>
                  <button type="button" class="btn-ghost add" @click="addTask('Задача на договор')">＋ Задача на договор</button>
                </template>

                <template v-else-if="section === 'calls'">
                  <h2>Звонки</h2>
                  <p class="hint">Новая запись и журнал. Разбор открывается в разделе «Анализ».</p>
                  <div class="composer">
                    <div class="seg">
                      <button type="button" :class="{ on: callDir === 'Исходящий' }" @click="callDir = 'Исходящий'">Исходящий</button>
                      <button type="button" :class="{ on: callDir === 'Входящий' }" @click="callDir = 'Входящий'">Входящий</button>
                    </div>
                    <label class="file-btn">Аудио<input type="file" accept="audio/*" @change="(event) => { const file = (event.target as HTMLInputElement).files?.[0]; audioName = file?.name ?? '' }" /></label>
                    <p v-if="audioName" class="note">{{ audioName }}</p>
                    <input v-model="callSummary" class="field" placeholder="Суть одним предложением" />
                    <textarea v-model="callTranscript" rows="3" placeholder="Расшифровка"></textarea>
                    <button type="button" class="btn-primary" :disabled="!callSummary.trim()" @click="recordCall">Записать</button>
                  </div>
                  <table>
                    <thead><tr><th>Когда</th><th>Тип</th><th>Кто</th><th>О чём</th></tr></thead>
                    <tbody>
                      <tr v-for="row in calls" :key="row.id">
                        <td>{{ row.when }}</td>
                        <td>{{ row.type }}</td>
                        <td>{{ row.who }}</td>
                        <td>
                          <span>{{ row.about }}</span>
                          <span v-if="row.listen" class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
                          <button v-if="row.listen" type="button" class="link">слушать</button>
                          <button type="button" class="ai" @click="goAnalysis">Разбор ИИ</button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </template>

                <template v-else-if="section === 'tasks'">
                  <div class="split-line">
                    <div>
                      <h2>Задачи по лиду</h2>
                      <p class="hint">Короткий список только по этой карточке.</p>
                    </div>
                  </div>
                  <div class="inline">
                    <input v-model="taskDraft" class="field" placeholder="Поставить задачу" @keydown.enter.prevent="addTask()" />
                    <button type="button" class="btn-primary" @click="addTask()">Поставить задачу</button>
                  </div>
                  <p v-if="tasks.length === 0" class="empty-box">По этому лиду задач пока нет.</p>
                  <ul v-else class="rows">
                    <li v-for="task in tasks" :key="task.id">
                      <b>{{ task.title }}</b>
                      <span class="note">{{ task.who }} · до {{ task.due }}</span>
                    </li>
                  </ul>
                </template>

                <template v-else-if="section === 'comments'">
                  <h2>Комментарии ({{ comments.length }})</h2>
                  <p class="hint">Лента по карточке, как внутренняя переписка.</p>
                  <ol class="thread">
                    <li v-for="item in comments" :key="item.id">
                      <span class="ava">{{ item.initials }}</span>
                      <div>
                        <b>{{ item.author }}</b>
                        <span class="note">{{ item.at }}</span>
                        <p>{{ item.text }}</p>
                      </div>
                    </li>
                  </ol>
                  <form class="inline" @submit.prevent="sendComment">
                    <input v-model="commentDraft" class="field" placeholder="Комментарий" />
                    <button class="btn-primary" type="submit" :disabled="!commentDraft.trim()">Отправить</button>
                  </form>
                </template>

                <template v-else-if="section === 'files'">
                  <h2>Вложения ({{ files.length }})</h2>
                  <p class="hint">Файлы остаются только в этом сеансе.</p>
                  <label class="drop" :class="{ over: dragFile }" @dragover.prevent="dragFile = true" @dragleave="dragFile = false" @drop.prevent="onDropFile">
                    Перетащите файл или нажмите, чтобы выбрать
                    <input type="file" multiple @change="onFile" />
                  </label>
                  <ul class="rows">
                    <li v-for="file in files" :key="file"><b>{{ file }}</b></li>
                  </ul>
                </template>

                <template v-else>
                  <h2>Личный кабинет клиента</h2>
                  <p class="hint">Одноразовая ссылка для входа. После первого открытия она сгорает.</p>
                  <button type="button" class="btn-primary" @click="makePortalLink">Ссылка для входа</button>
                  <p v-if="portalLink" class="mono link-box">{{ portalLink }}</p>
                  <div class="links">
                    <button type="button" class="btn-ghost" @click="portalNote = 'КСБРГ'">КСБРГ</button>
                    <button type="button" class="btn-ghost" @click="portalNote = 'HHB'">HHB</button>
                  </div>
                  <p v-if="portalNote" class="note">Демо-ссылка «{{ portalNote }}», внешний кабинет не подключён.</p>
                  <p class="empty-box">Заявки из кабинета: Пока нет</p>
                </template>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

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
    </motion.div>
  </AnimatePresence>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: color-mix(in srgb, var(--bg-1) 28%, transparent);
  backdrop-filter: blur(10px);
  display: grid;
  place-items: center;
  padding: 20px;
}
.sheet {
  width: min(1080px, 100%);
  height: min(860px, calc(100vh - 40px));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 28px;
}
.head, .strip, footer {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 14px 16px;
}
.head { align-items: flex-start; border-bottom: 1px solid var(--hairline); }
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
.ships { list-style: none; padding: 0; }
.strip {
  position: sticky;
  top: 0;
  z-index: 1;
  background: color-mix(in srgb, var(--field) 80%, transparent);
  border-bottom: 1px solid var(--hairline);
  flex-wrap: wrap;
}
.when { width: 210px; }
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
  border-right: 1px solid var(--hairline);
  padding: 12px;
  overflow: auto;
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
.pane { overflow: auto; padding: 18px 20px 28px; }
h2 { font-size: 22px; font-weight: 700; letter-spacing: -0.03em; }
.hint { color: var(--muted); margin: 4px 0 14px; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.wide { grid-column: 1 / -1; }
.stack { margin-top: 12px; }
textarea, .field { border-radius: 12px; border: 1px solid var(--line); background: var(--field); padding: 10px 12px; }
textarea { width: 100%; resize: vertical; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; letter-spacing: 0.01em; }
.add { margin-top: 10px; }
.rows, .thread, .suggest { list-style: none; margin: 0; padding: 0; }
.rows li, .thread li { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; padding: 10px 0; border-top: 1px solid var(--hairline); }
.row-actions button, .link { border: 0; background: transparent; color: var(--accent); font-weight: 700; }
.split-line { display: flex; justify-content: space-between; gap: 12px; align-items: center; margin: 14px 0; padding-top: 12px; border-top: 1px solid var(--hairline); }
.field-label { font-size: 12px; color: var(--muted); margin-bottom: 6px; }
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
footer { border-top: 1px solid var(--hairline); justify-content: space-between; }
.chip-btn {
  border: 1px solid var(--line);
  background: var(--field);
  border-radius: 999px;
  padding: 6px 10px;
}
.chip-btn.on { background: var(--accent); color: var(--accent-ink); border-color: transparent; }
@media (max-width: 860px) {
  .backdrop { padding: 8px; }
  .sheet { height: calc(100vh - 16px); border-radius: 20px; }
  .body { grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr); }
  .side { border-right: 0; border-bottom: 1px solid var(--hairline); padding: 8px; }
  .side nav { flex-direction: row; overflow-x: auto; }
  .side button { width: auto; white-space: nowrap; }
  .pane { min-height: 0; }
  .head { flex-direction: column; }
  .owner { width: 100%; }
  .grid { grid-template-columns: 1fr; }
  footer { align-items: flex-start; }
}
</style>
