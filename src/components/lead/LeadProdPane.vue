<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { openContextMenu } from '../../composables/contextMenu'
import { demoLeadTitle, readDemoLeadEdits, saveDemoLeadEdit } from '../../data/demoLeadEdits'
import { formatRub } from '../../data/format'
import { managerById, managers, profile, stages, type Deal } from '../../data/mock'
import { notifyLeadChange } from '../../services/leadNotifications'
import { reminderNotes, syncLeadTasks, trackedLeadTasks, type LeadReminderTask, type ReminderAssigneeId } from '../../services/leadTaskReminders'
import type { Lead, TaskPriority, User, UserTask } from '../../port/types'
import Icon from '../Icon.vue'
import LeadRealizations from './LeadRealizations.vue'
import OverlayBackdrop from '../OverlayBackdrop.vue'
import { tasksApi, usersApi } from '../../port/api'
import { session } from '../../port/session'
import {
  leadCardApi,
  type ProdAttachment,
  type ProdComment,
  type ProdContact,
  type ProdShipment,
} from '../../port/leadCardApi'

const props = defineProps<{ section: string; deal: Deal | null; liveLead: Lead | null }>()
const emit = defineEmits<{ 'open-section': [id: 'contract'] }>()

const liveId = computed(() => props.liveLead?.id ?? null)
const taskLeadId = computed(() => props.deal?.id ?? (liveId.value === null ? null : String(liveId.value)))

const note = ref('')
const workingName = ref('')
const legalName = ref('')
const inn = ref('')
const kpp = ref('')
const ogrn = ref('')
const site = ref('')
const address = ref('')
const okved = ref('')
const source = ref('')
const category = ref('')
const city = ref('')
const region = ref('')
const holding = ref('')
const need = ref('')
const leadPriorities = [
  { id: 'high', label: 'Высокий' },
  { id: 'medium', label: 'Средний' },
  { id: 'low', label: 'Низкий' },
] as const
const priority = ref<(typeof leadPriorities)[number]['id']>('medium')
const priorityId = useId()
const important = ref('')
type ActivityKind = HistoryKind | 'invoice' | 'proposal' | 'shipment' | 'message'
interface ActivityReply { id: string; kind: ActivityKind; author: string; text: string }
const meetingOutcomes = ['Успешно', 'Неуспешно', 'Не состоялась'] as const
type MeetingOutcome = (typeof meetingOutcomes)[number]
interface ActivityItem {
  id: string
  kind: ActivityKind
  at: string
  author: string
  text: string
  replyTo?: ActivityReply
  meetingOutcome?: MeetingOutcome
}
const activity = ref<ActivityItem[]>([])
const activityDraft = ref('')
const activityFilters = { all: 'Все', call: 'Звонки', meeting: 'Встречи', message: 'Комментарии' } as const
const activityFilter = ref<keyof typeof activityFilters>('all')
const sendingComment = ref(false)
const commentError = ref('')
let activityScope = 0
const activityReply = ref<ActivityReply | null>(null)
const meetingOutcome = ref<MeetingOutcome | ''>('')
const activityInput = ref<HTMLTextAreaElement | null>(null)
const activityFeed = ref<HTMLElement | null>(null)
const activityId = useId()
const swipeX = ref<Record<string, number>>({})
let swipeStart: { id: string; x: number; y: number; pointerId: number } | null = null
const activityLabel: Record<ActivityKind, string> = {
  meeting: 'Встреча',
  call: 'Звонок',
  invoice: 'Счёт',
  proposal: 'КП',
  shipment: 'Отгрузка',
  message: 'Сообщение',
  comment: 'Комментарий',
  task: 'Задача',
  status: 'Статус',
  change: 'Изменение карточки',
  file: 'Файл',
  contract: 'Договор',
}
const requisites = ref('')
const bik = ref('')
const bankLine = ref('')
const contractOn = ref(false)
const contractSigned = ref(false)
const contacts = ref<Array<ProdContact | { id: string; name: string; position: string; phone: string }>>([])
const contactForm = ref({ name: '', position: '', phone: '' })
const editing = ref<number | string | null>(null)
const comments = ref<Array<{ id: string | number; author: string; at: string; text: string }>>([])
const files = ref<ProdAttachment[]>([])
const localFiles = ref<string[]>([])
const dragOver = ref(false)
const uploading = ref(false)
const shipments = ref<ProdShipment[]>([])
const tasks = ref<LeadReminderTask[]>([])
const taskOpen = ref(false)
const taskTitle = ref('')
const taskDescription = ref('')
const taskAssignee = ref<ReminderAssigneeId | ''>('')
const taskCos = ref<ReminderAssigneeId[]>([])
const staff = ref<User[]>([])
const taskBusy = ref(false)
const taskError = ref('')
const taskMessage = ref('')
const contractMaker = 'Юлия Кутищева'
const contractTaskTitle = 'Создать договор'
const taskPeople = computed(() => liveId.value === null
  ? [...managers.map((person) => ({ id: person.id, name: person.full })), { id: 'demo-contract-maker' as const, name: contractMaker }]
  : staff.value)
const hasContract = computed(() => contractOn.value || contractSigned.value || contractFiles.value.length > 0)
const hasContractTask = computed(() => tasks.value.some((task) => task.isContract && !['done', 'cancelled'].includes(task.status)))
const taskDue = ref('')
const taskPriority = ref<TaskPriority>('medium')
const priorityOptions: Array<{ id: TaskPriority; label: string }> = [
  { id: 'low', label: 'Низкий' },
  { id: 'medium', label: 'Средний' },
  { id: 'high', label: 'Высокий' },
  { id: 'urgent', label: 'Срочный' },
]
interface ContractDoc {
  id: string
  name: string
  number: string
  date: string
  url: string
  fileId: number | null
}
const contractFiles = ref<ContractDoc[]>([])
const contractQuery = ref('')
const contractDrag = ref(false)
const contractUploading = ref(false)
const visibleContracts = computed(() => {
  const query = contractQuery.value.trim().toLowerCase()
  if (!query) return contractFiles.value
  return contractFiles.value.filter((row) =>
    [row.name, row.number, row.date].some((part) => part.toLowerCase().includes(query)),
  )
})
const calls = ref<Array<{ id: string; when: string; kind: string; line: string }>>([])
const callKind = ref<'outgoing' | 'incoming'>('outgoing')
const callSummary = ref('')
const callText = ref('')
const callQuery = ref('')
const visibleCalls = computed(() => {
  const query = callQuery.value.trim().toLocaleLowerCase('ru')
  return calls.value.filter((call) => `${call.kind} ${call.when} ${call.line}`.toLocaleLowerCase('ru').includes(query))
})
const catalogOptions = [
  { id: 'wholesale', label: 'Оптовая' },
  { id: 'retail', label: 'Розничная' },
  { id: 'vip', label: 'VIP' },
] as const
type CatalogPriceType = (typeof catalogOptions)[number]['id']
const catalogFieldId = useId()
const catalogPriceType = ref<CatalogPriceType | ''>('')
const invite = ref<{ url: string; priceType: CatalogPriceType } | null>(null)
const inviteCatalog = computed(() => catalogOptions.find((option) => option.id === invite.value?.priceType)?.label)
const cabinetLogin = ref('')
const requests = ref<string[]>([])
const apiNote = ref('')
const fieldSaveError = ref<{ field: string; value: string | boolean; message: string } | null>(null)

function maps(kind: 'yandex' | '2gis') {
  const q = encodeURIComponent([props.deal?.company, address.value, city.value].filter(Boolean).join(' '))
  return kind === 'yandex'
    ? `https://yandex.ru/maps/?text=${q}`
    : `https://2gis.ru/search/${q}`
}

type HistoryKind = 'call' | 'comment' | 'task' | 'meeting' | 'status' | 'change' | 'file' | 'contract'
interface HistoryItem {
  id: string
  kind: HistoryKind
  at: string
  sort: number
  author: string
  text: string
}
const sessionEvents = ref<HistoryItem[]>([])

interface PartyHit {
  value: string
  legal_name: string
  short_name: string
  inn: string
  kpp: string
  ogrn: string
  address: string
  city: string
  okved: string
  industry: string
  site: string
  director: string
  director_post: string
  status: string
}
const partyHits = ref<PartyHit[]>([])
const partyAnchor = ref<'inn' | 'legal' | ''>('')
const dadataToast = ref('')
let partyTimer = 0
let toastTimer = 0
let taskMessageTimer = 0
const confirmationDuration = 4200

function showTaskMessage(text: string, transient = false) {
  window.clearTimeout(taskMessageTimer)
  taskMessage.value = text
  if (transient) {
    taskMessageTimer = window.setTimeout(() => { taskMessage.value = '' }, confirmationDuration)
  }
}

function showDadataToast(text: string) {
  dadataToast.value = text
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    dadataToast.value = ''
  }, confirmationDuration)
}

function closePartyHits(event: MouseEvent) {
  const target = event.target
  if (!(target instanceof Node)) return
  if ((target as Element).closest?.('[data-dadata-root]')) return
  partyHits.value = []
}

async function fetchParty(query: string, anchor: 'inn' | 'legal') {
  partyAnchor.value = anchor
  try {
    const response = await fetch(`/api/dadata/party?q=${encodeURIComponent(query)}`)
    const body = await response.json().catch(() => ({}))
    if (!response.ok) {
      partyHits.value = []
      showDadataToast(typeof body.detail === 'string' ? body.detail : 'DaData не ответила')
      return
    }
    partyHits.value = Array.isArray(body) ? body : []
    if (!partyHits.value.length) showDadataToast('DaData ничего не нашла')
  } catch {
    partyHits.value = []
    showDadataToast('DaData недоступна')
  }
}

function scheduleParty(query: string, anchor: 'inn' | 'legal') {
  window.clearTimeout(partyTimer)
  const text = query.trim()
  if (text.length < 2 || text.length > 120) {
    partyHits.value = []
    return
  }
  partyTimer = window.setTimeout(() => {
    void fetchParty(text, anchor)
  }, 400)
}

function onInnInput() {
  const digits = inn.value.replace(/\D/g, '')
  if (digits.length === 10 || digits.length === 12) scheduleParty(digits, 'inn')
  else partyHits.value = partyAnchor.value === 'inn' ? [] : partyHits.value
}

function onLegalInput() {
  scheduleParty(legalName.value, 'legal')
}

function applyParty(party: PartyHit) {
  if (party.legal_name) legalName.value = party.legal_name
  if (party.inn) inn.value = party.inn
  if (party.kpp) kpp.value = party.kpp
  if (party.ogrn) ogrn.value = party.ogrn
  if (party.address) address.value = party.address
  if (party.okved) okved.value = party.okved
  if (party.industry) category.value = party.industry
  if (party.city) city.value = party.city
  if (party.site) site.value = party.site
  partyHits.value = []
  const title = party.legal_name || party.value || party.inn
  pushHistory('change', `DaData: ${title}`)
  tell('Реквизиты из DaData', title)
  if (!liveId.value) return
  const body: Record<string, string> = {}
  if (party.inn) body.inn = party.inn
  if (party.kpp) body.kpp = party.kpp
  if (party.legal_name) body.legal_name = party.legal_name
  if (party.industry) body.category = party.industry
  if (party.city) body.city = party.city
  if (party.site) body.contacts = party.site
  void leadCardApi.patch(liveId.value, body)
}

onMounted(() => window.addEventListener('mousedown', closePartyHits))
onBeforeUnmount(() => {
  window.removeEventListener('mousedown', closePartyHits)
  window.clearTimeout(partyTimer)
  window.clearTimeout(toastTimer)
  window.clearTimeout(taskMessageTimer)
})

function fillDemo() {
  const deal = props.deal
  workingName.value = deal ? demoLeadTitle(deal.id, deal.company) : ''
  legalName.value = ''
  inn.value = '3666000000'
  kpp.value = '366601001'
  ogrn.value = '1023600000000'
  site.value = 'https://example.ru'
  address.value = 'г. Воронеж, ул. Промышленная, д. 1'
  okved.value = '46.69 — Торговля подшипниками'
  source.value = deal?.product ? 'заявка с сайта' : ''
  category.value = 'Производство'
  city.value = 'Воронеж'
  region.value = 'Воронежская область'
  holding.value = 'ЭКОНИВА'
  need.value = deal ? `Нужны ${deal.product}. Сумма в карточке учебная.` : ''
  priority.value = deal?.id === 'L-2401' ? 'high' : 'medium'
  important.value = 'Снабжение сравнивает с прошлым поставщиком. Срок раньше четверга не обещать.'
  activity.value = [
    { id: 'act-ship', kind: 'shipment', at: '20.11.2026, 14:10', author: 'Сергей Никитин', text: 'Отгрузка DEMO-6204, 40 шт. Реализация РЛ-8100.' },
    { id: 'act-kp', kind: 'proposal', at: '25.11.2026, 11:05', author: 'Андрей Соколов', text: 'Отправлено КП №КП-2401 на учебную партию.' },
    { id: 'act-bill', kind: 'invoice', at: '26.11.2026, 17:40', author: 'Андрей Соколов', text: 'Отправлен счёт №СЧ-2401 на 842 000 ₽.' },
    { id: 'act-call', kind: 'call', at: '27.11.2026, 15:15', author: 'Сергей Никитин', text: 'Исходящий звонок: зафиксировали следующий шаг по карточке.' },
    { id: 'act-meet', kind: 'meeting', at: '27.11.2026, 16:20', author: 'Сергей Никитин', text: 'Встреча 4 декабря в 10:00, офис клиента.' },
    { id: 'act-reply', kind: 'message', at: '27.11.2026, 16:28', author: 'Андрей Соколов', text: 'Подтверждаю встречу, возьму спецификацию с собой.', replyTo: { id: 'act-meet', kind: 'meeting', author: 'Сергей Никитин', text: 'Встреча 4 декабря в 10:00, офис клиента.' } },
  ]
  activityDraft.value = ''
  resetActivityReply()
  swipeX.value = {}
  swipeStart = null
  requisites.value = 'р/с 40702810000000000001, банк учебный'
  contractOn.value = false
  contractSigned.value = false
  contacts.value = [
    { id: 'c1', name: 'Елена Волкова', position: 'Закупщик', phone: '+79001112036' },
  ]
  comments.value = [
    { id: 'm1', author: 'Сергей Никитин', at: '27.11.2026', text: 'Снабжение смотрит КП внутри.' },
  ]
  localFiles.value = ['спецификация-demo-6204.pdf']
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const pad = (value: number) => String(value).padStart(2, '0')
  const overdueDue = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`
  tasks.value = deal
    ? [{ id: 't-demo', title: 'Первый звонок по DEMO-6204', status: 'todo', due: overdueDue, assigneeId: deal.managerId }]
    : []
  contractFiles.value = deal?.id === 'L-2401' ? [
    { id: 'd1', name: 'Договор поставки №14-26.pdf', number: '14-26', date: '12.03.2026', url: '', fileId: null },
    { id: 'd2', name: 'Допсоглашение №2.docx', number: '2', date: '04.11.2026', url: '', fileId: null },
  ] : []
  contractQuery.value = ''
  sessionEvents.value = [
    { id: 'h1', kind: 'change', sort: Date.parse('2026-11-24'), author: 'История', at: '24.11.2026', text: 'Изменил(а): потребность, город' },
    { id: 'hx-status', kind: 'status', at: '24.11.2026, 11:40', sort: Date.parse('2026-11-24T11:40:00'), author: 'Сергей Никитин', text: 'Этап: новый → целевой' },
    { id: 'hx-meet', kind: 'meeting', at: '27.11.2026, 16:20', sort: Date.parse('2026-11-27T16:20:00'), author: 'Сергей Никитин', text: 'Встреча 4 декабря, 10:00' },
  ]
  callQuery.value = ''
  calls.value = [{ id: 'call-1', when: '27.11.2026, 15:15', kind: 'Исходящий', line: 'Зафиксировали следующий шаг по карточке.' }]
  invite.value = null
  catalogPriceType.value = ''
  cabinetLogin.value = ''
  requests.value = []
  shipments.value = []
  apiNote.value = ''
  publishTasks()
}

function mergeComments(rows: ProdComment[]) {
  const byId = new Map(comments.value.map((comment) => [comment.id, comment]))
  for (const row of rows) {
    byId.set(row.id, { id: row.id, author: row.author_name || 'Сотрудник', at: row.created_at || '', text: row.content })
  }
  comments.value = [...byId.values()]
}

async function loadLive(id: number) {
  const scope = activityScope
  const token = session.token
  const userId = session.user?.id
  apiNote.value = ''
  const [people, taskRows, contactRows, commentRows, fileRows, shipRows] = await Promise.all([
    leadCardApi.participants(id),
    tasksApi.list({ client_id: id }).then((r) => r.data).catch(() => null),
    leadCardApi.contacts(id),
    leadCardApi.comments(id),
    leadCardApi.attachments(id),
    leadCardApi.shipments(id),
  ])
  if (activityScope !== scope || liveId.value !== id || token !== session.token || userId !== session.user?.id) return
  void people
  if (taskRows) tasks.value = taskRows.map(toLeadReminderTask)
  if (contactRows) contacts.value = contactRows
  if (commentRows) {
    mergeComments(commentRows)
  }
  if (fileRows) applyAttachments(id, fileRows)
  if (shipRows) shipments.value = shipRows
  if (!contactRows && !commentRows) apiNote.value = 'Прод не ответил (сеть или 401). Показан учебный фолбэк.'
  publishTasks()
}

watch([() => props.deal?.id, liveId, () => liveId.value ? session.token : null, () => liveId.value ? session.user?.id : null], () => {
  activityScope++
  activityFilter.value = 'all'
  sendingComment.value = false
  commentError.value = ''
  taskOpen.value = false
  taskError.value = ''
  showTaskMessage('')
  fieldSaveError.value = null
  staff.value = []
  fillDemo()
  if (props.deal) restoreDemoFields(props.deal.id)
  const lead = props.liveLead
  if (!lead) return
  activity.value = []
  sessionEvents.value = []
  comments.value = []
  workingName.value = lead.name
  legalName.value = lead.legal_name || ''
  inn.value = lead.inn || ''
  site.value = lead.contacts || ''
  category.value = lead.category || ''
  city.value = lead.city || ''
  region.value = lead.region || ''
  holding.value = lead.holding || ''
  need.value = lead.need_description || ''
  contractOn.value = Boolean(lead.is_contract)
  contractSigned.value = Boolean(lead.contract_signed)
  requisites.value = lead.contract_requisites || ''
  contractFiles.value = []
  void loadLive(lead.id)
}, { immediate: true })

const actualStage = computed(() => props.liveLead?.status ?? stages.find((stage) => stage.id === props.deal?.stage)?.title)
watch([taskLeadId, actualStage], ([lead, stage], [lastLead, previous]) => {
  if (!lead || lead !== lastLead || !stage || !previous || stage === previous) return
  pushHistory('status', `Этап: ${previous} → ${stage}`)
  tell('Смена этапа', stage)
})

const fieldTitle: Record<string, string> = {
  name: 'рабочее название', legal_name: 'официальное название',
  inn: 'ИНН', kpp: 'КПП', contacts: 'сайт', category: 'отрасль', query: 'источник',
  city: 'город', region: 'регион', holding: 'холдинг', need_description: 'потребность',
  is_contract: 'договор', contract_signed: 'подпись договора', contract_requisites: 'реквизиты',
}

function restoreDemoFields(id: string) {
  const draft = readDemoLeadEdits(id)
  const fields = {
    name: workingName, legal_name: legalName, inn, kpp, contacts: site, category, query: source,
    city, region, holding, need_description: need, contract_requisites: requisites, important,
  }
  for (const [key, target] of Object.entries(fields)) {
    const value = draft[key]
    if (typeof value === 'string') target.value = value
  }
  if (typeof draft.is_contract === 'boolean') contractOn.value = draft.is_contract
  if (typeof draft.contract_signed === 'boolean') contractSigned.value = draft.contract_signed
  if (draft.priority === 'low' || draft.priority === 'medium' || draft.priority === 'high') priority.value = draft.priority
}

watch(() => props.liveLead?.name ?? props.deal?.company, (name) => {
  if (props.deal && name) workingName.value = demoLeadTitle(props.deal.id, name)
  else if (name) workingName.value = name
})

async function saveField(field: string, value: string | boolean) {
  const lead = props.liveLead
  const deal = props.deal
  const id = taskLeadId.value
  if (!id) return
  const label = fieldTitle[field] || (field === 'important' ? 'важно знать' : 'приоритет')
  if (fieldSaveError.value?.field === field) fieldSaveError.value = null
  const saved = lead ? (await leadCardApi.patch(lead.id, { [field]: value })) != null
    : saveDemoLeadEdit(id, field, value)
  if (taskLeadId.value !== id) return
  if (!saved) {
    fieldSaveError.value = { field, value, message: `Не удалось сохранить поле «${label}»` }
    return
  }
  if (lead) Object.assign(lead, { [field]: value })
  if (deal && field === 'name' && typeof value === 'string' && value.trim()) deal.company = value.trim()
  pushHistory('change', `Изменил(а): ${label}`)
  tell(`Карточка: ${label}`, String(value ?? ''))
}

async function addContact() {
  const body = { ...contactForm.value }
  if (!body.phone.trim()) return
  if (liveId.value) {
    const created = await leadCardApi.addContact(liveId.value, body)
    if (created) contacts.value = [...contacts.value, created]
    else apiNote.value = 'POST /api/leads/{id}/contacts не прошёл.'
  } else {
    contacts.value = [...contacts.value, { id: `c-${Date.now()}`, ...body }]
  }
  const label = body.name || body.phone
  pushHistory('change', `Контакт: ${label}`)
  tell('Контакт', label)
  contactForm.value = { name: '', position: '', phone: '' }
}

async function removeContact(id: number | string) {
  const row = contacts.value.find((item) => item.id === id)
  contacts.value = contacts.value.filter((item) => item.id !== id)
  pushHistory('change', `Контакт удалён: ${row?.name || id}`)
  tell('Контакт удалён', row?.name || String(id))
  if (liveId.value && typeof id === 'number') await leadCardApi.deleteContact(liveId.value, id)
}

async function saveContact(row: { id: number | string; name: string; position: string; phone: string }) {
  editing.value = null
  pushHistory('change', `Контакт: ${row.name}`)
  tell('Контакт', row.name)
  if (liveId.value && typeof row.id === 'number') {
    await leadCardApi.patchContact(liveId.value, row.id, { name: row.name, position: row.position, phone: row.phone })
  }
}

async function loadStaff(): Promise<User[]> {
  const { data } = await usersApi.list()
  return data.filter((person) => Number.isSafeInteger(person.id) && person.id > 0 && person.role !== 'client')
}

async function openTaskForm() {
  taskTitle.value = ''
  taskDescription.value = ''
  taskAssignee.value = ''
  taskCos.value = []
  taskDue.value = ''
  taskPriority.value = 'medium'
  taskError.value = ''
  taskOpen.value = true
  const id = liveId.value
  const token = session.token
  if (id === null) return
  taskBusy.value = true
  try {
    const people = await loadStaff()
    if (liveId.value === id && session.token === token) staff.value = people
  } catch {
    if (liveId.value === id && session.token === token) taskError.value = 'Не удалось загрузить сотрудников'
  } finally {
    taskBusy.value = false
  }
}

function toggleTaskCo(id: ReminderAssigneeId) {
  if (taskAssignee.value === id) return
  taskCos.value = taskCos.value.includes(id)
    ? taskCos.value.filter((item) => item !== id)
    : [...taskCos.value, id]
}

watch(taskAssignee, (id) => {
  if (!id) return
  taskCos.value = taskCos.value.filter((item) => item !== id)
})

function toLeadReminderTask(row: UserTask): LeadReminderTask {
  return { id: row.id, title: row.title, status: row.status, due: row.due_date, assigneeId: row.assignee_id ?? null, assigneeName: row.assignee_name, isContract: row.is_contract }
}

function rememberTask(task: LeadReminderTask) {
  tasks.value = [task, ...tasks.value]
  taskOpen.value = false
  tell('Новая задача', task.title)
}

function publishTasks() {
  const id = taskLeadId.value
  if (!id) return
  syncLeadTasks(id, props.deal?.company ?? props.liveLead?.name ?? '', tasks.value)
}

watch(tasks, publishTasks, { deep: true })
watch(trackedLeadTasks, () => {
  if (!taskLeadId.value) return
  for (const row of trackedLeadTasks) {
    if (row.leadId !== taskLeadId.value) continue
    const local = tasks.value.find((task) => String(task.id) === row.id)
    if (!local) continue
    if (local.status !== row.status) local.status = row.status
    if ((local.due || '') !== row.due) local.due = row.due
  }
}, { deep: true })

const seenReminderNotes = new Set<string>()
watch(reminderNotes, (list) => {
  if (!taskLeadId.value) return
  for (const row of list) {
    if (row.leadId !== taskLeadId.value || seenReminderNotes.has(row.id)) continue
    seenReminderNotes.add(row.id)
    pushHistory('task', row.text)
  }
})

async function submitTask() {
  const title = taskTitle.value.trim()
  if (!title || taskBusy.value) return
  const id = liveId.value
  const token = session.token
  const assignee = taskAssignee.value
  const due = taskDue.value
  if (id === null) {
    rememberTask({
      id: `t-${crypto.randomUUID()}`, title, status: 'todo', due, assigneeId: assignee || null,
      assigneeName: taskPeople.value.find((person) => person.id === assignee)?.name,
    })
    showTaskMessage('Задача создана в демо')
    return
  }
  if (assignee !== '' && (typeof assignee !== 'number' || !staff.value.some((person) => person.id === assignee))) {
    taskError.value = 'Выберите ответственного из списка сотрудников'
    return
  }
  taskBusy.value = true
  taskError.value = ''
  const coIds = taskCos.value.filter((person): person is number => typeof person === 'number')
  const sameContext = () => liveId.value === id && session.token === token
  try {
    const { data } = await tasksApi.create({
      title, description: taskDescription.value.trim(), status: 'todo', priority: taskPriority.value,
      due_date: due || undefined, client_id: id, assignee_id: assignee || null,
    })
    const added = await Promise.allSettled(coIds.map((person) => tasksApi.addParticipant(data.id, person, 'accomplice')))
    if (!sameContext()) return
    rememberTask(toLeadReminderTask(data))
    showTaskMessage(added.some((result) => result.status === 'rejected')
      ? 'Задача создана. Не удалось добавить всех соисполнителей.'
      : 'Задача создана')
  } catch {
    if (sameContext()) taskError.value = 'Не удалось создать задачу'
  } finally {
    taskBusy.value = false
  }
}

function identifyContractMaker(people: User[]): User | undefined {
  const matches = people.filter((person) => {
    const name = person.name.toLocaleLowerCase('ru').trim().split(/\s+/)
    return (name.length === 2 || name.length === 3) && name.includes('юлия') && name.includes('кутищева')
      && ['admin', 'manager', 'sales_head', 'employee'].includes(person.role)
  })
  return matches.length === 1 ? matches[0] : undefined
}

async function createContractTask() {
  if (hasContract.value || hasContractTask.value || taskBusy.value) return
  const id = liveId.value
  if (id === null) {
    rememberTask({ id: `contract-${crypto.randomUUID()}`, title: contractTaskTitle, status: 'todo',
      assigneeId: 'demo-contract-maker', assigneeName: contractMaker, isContract: true })
    showTaskMessage(`Демо-задача назначена: ${contractMaker}`, true)
    return
  }
  taskBusy.value = true
  showTaskMessage('')
  const token = session.token
  const sameContext = () => liveId.value === id && session.token === token
  try {
    const [people, { data: existing }] = await Promise.all([loadStaff(), tasksApi.list({ client_id: id })])
    if (!sameContext() || hasContract.value || hasContractTask.value) return
    if (existing.some((task) => task.is_contract && !['done', 'cancelled'].includes(task.status))) {
      tasks.value = existing.map(toLeadReminderTask)
      showTaskMessage('Задача на договор уже создана')
      return
    }
    const maker = identifyContractMaker(people)
    if (!maker) {
      showTaskMessage('Не удалось однозначно найти Юлию Кутищеву. Задача не создана.')
      return
    }
    const { data } = await tasksApi.create({
      title: contractTaskTitle, description: requisites.value, status: 'todo', priority: 'medium',
      client_id: id, assignee_id: maker.id, is_contract: true,
    })
    if (!sameContext()) return
    rememberTask({ ...toLeadReminderTask(data), isContract: true })
    if (data.assignee_id === maker.id) showTaskMessage(`Задача назначена: ${maker.name}`, true)
    else showTaskMessage('Сервер не подтвердил назначение Юлии Кутищевой')
  } catch {
    if (sameContext()) showTaskMessage('Не удалось создать задачу на договор')
  } finally {
    taskBusy.value = false
  }
}

function logCall() {
  const line = callSummary.value.trim() || callText.value.trim()
  if (!line) return
  calls.value = [{
    id: `call-${Date.now()}`,
    when: nowLabel(),
    kind: callKind.value === 'incoming' ? 'Входящий' : 'Исходящий',
    line,
  }, ...calls.value]
  callSummary.value = ''
  callText.value = ''
  tell('Звонок', line)
  note.value = 'Журнал звонков в карточке есть. URL callsApi.listForLead в переданных файлах нет, поэтому запись остаётся в черновике.'
}

function issueInvite() {
  const leadId = taskLeadId.value
  const priceType = catalogPriceType.value
  if (!leadId || !priceType) return
  invite.value = {
    url: `https://demo.crm/enter/${encodeURIComponent(leadId)}-${Math.random().toString(36).slice(2, 8)}`,
    priceType,
  }
  catalogPriceType.value = ''
}

function previewFile(file: ProdAttachment) {
  const name = file.original_name.toLowerCase()
  const preview = /\.(pdf|doc|docx|png|jpe?g|webp)$/.test(name)
  const url = preview ? `${file.url}${file.url.includes('?') ? '&' : '?'}preview=pdf` : file.url
  window.open(url, '_blank', 'noopener')
}

function onDragLeave(event: DragEvent) {
  const next = event.relatedTarget
  const current = event.currentTarget
  if (next instanceof Node && current instanceof Node && current.contains(next)) return
  dragOver.value = false
}

function contractFileKey(id: number) {
  return `crm-lead-contract-files:${session.user?.id ?? 'staff'}:${id}`
}

function readContractFiles(id: number): number[] {
  try {
    const values = JSON.parse(localStorage.getItem(contractFileKey(id)) || '[]')
    return Array.isArray(values) ? values.filter((value) => Number.isSafeInteger(value)) : []
  } catch {
    return []
  }
}

function saveContractFiles(id: number, values: number[]) {
  try {
    localStorage.setItem(contractFileKey(id), JSON.stringify(values))
  } catch {
    apiNote.value = 'Браузер не сохранил метку договора. Вложение осталось прикреплено.'
  }
}

function applyAttachments(id: number, list: ProdAttachment[]) {
  const tagged = new Set(readContractFiles(id))
  files.value = list.filter((row) => !tagged.has(row.file_id))
  const drafts = contractFiles.value.filter((row) => row.fileId === null)
  contractFiles.value = [
    ...list.filter((row) => tagged.has(row.file_id)).map((row) => contractFromName(row.original_name, row.url, row.file_id)),
    ...drafts,
  ]
}

async function detachFile(file: ProdAttachment) {
  const id = liveId.value
  if (id === null) return
  const removed = await leadCardApi.detach(id, file.file_id)
  if (liveId.value !== id) return
  if (removed == null) {
    apiNote.value = 'Не удалось открепить документ'
    return
  }
  files.value = files.value.filter((row) => row.file_id !== file.file_id)
  pushHistory('file', `Откреплён документ ${file.original_name}`)
}

async function uploadOne(file: File) {
  const id = liveId.value
  tell('Файл', file.name)
  if (id === null) {
    localFiles.value = [...localFiles.value, file.name]
    return
  }
  const uploaded = await leadCardApi.uploadFile(file)
  if (id !== liveId.value) return
  const fileId = Number(uploaded?.id ?? uploaded?.file_id)
  if (!Number.isSafeInteger(fileId) || fileId <= 0) {
    apiNote.value = 'Не удалось загрузить документ'
    return
  }
  const attached = await leadCardApi.attach(id, fileId)
  if (id !== liveId.value) return
  if (attached == null) {
    apiNote.value = 'Не удалось прикрепить документ'
    return
  }
  const fresh = await leadCardApi.attachments(id)
  if (fresh && id === liveId.value) applyAttachments(id, fresh)
}

async function ingest(list: File[]) {
  if (!list.length || uploading.value) return
  uploading.value = true
  dragOver.value = false
  const lead = taskLeadId.value
  const token = session.token
  try {
    for (const file of list) {
      if (taskLeadId.value !== lead || session.token !== token) break
      await uploadOne(file)
    }
  } finally {
    uploading.value = false
  }
}

function onUpload(event: Event) {
  const input = event.target as HTMLInputElement
  const list = Array.from(input.files ?? [])
  input.value = ''
  void ingest(list)
}

function onDrop(event: DragEvent) {
  dragOver.value = false
  void ingest(Array.from(event.dataTransfer?.files ?? []))
}

function todayLabel() {
  const now = new Date()
  return `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()}`
}

function contractFromName(name: string, url = '', fileId: number | null = null): ContractDoc {
  const number = name.match(/№\s*([0-9]+(?:[-/][0-9]+)?)/)?.[1] ?? 'б/н'
  return { id: fileId === null ? `d-${crypto.randomUUID()}` : `file-${fileId}`, name, number, date: fileId === null ? todayLabel() : '', url, fileId }
}

function previewContract(row: ContractDoc) {
  if (row.url) {
    const preview = /\.(pdf|doc|docx|png|jpe?g|webp)$/i.test(row.name)
    const url = preview ? `${row.url}${row.url.includes('?') ? '&' : '?'}preview=pdf` : row.url
    window.open(url, '_blank', 'noopener')
    return
  }
  const blob = new Blob([`${row.name}\n№ ${row.number} от ${row.date}\n`], { type: 'text/plain;charset=utf-8' })
  window.open(URL.createObjectURL(blob), '_blank', 'noopener')
}

function downloadContract(row: ContractDoc) {
  const link = document.createElement('a')
  link.download = row.name
  if (row.url) {
    link.href = row.url
    link.target = '_blank'
    link.rel = 'noopener'
  } else {
    const blob = new Blob([`${row.name}\n№ ${row.number} от ${row.date}\n`], { type: 'text/plain;charset=utf-8' })
    link.href = URL.createObjectURL(blob)
  }
  link.click()
}

async function removeContract(row: ContractDoc) {
  const id = liveId.value
  if (id !== null && row.fileId !== null) {
    const removed = await leadCardApi.detach(id, row.fileId)
    if (liveId.value !== id) return
    if (removed == null) {
      apiNote.value = 'Не удалось открепить договор'
      return
    }
    saveContractFiles(id, readContractFiles(id).filter((fileId) => fileId !== row.fileId))
  }
  contractFiles.value = contractFiles.value.filter((item) => item.id !== row.id)
  pushHistory('file', `Откреплён договор ${row.name}`)
  tell('Договор откреплён', row.name)
}

async function uploadContract(file: File) {
  const id = liveId.value
  if (id === null) {
    contractFiles.value = [contractFromName(file.name), ...contractFiles.value]
    tell('Договор', file.name)
    return
  }
  const uploaded = await leadCardApi.uploadFile(file)
  if (liveId.value !== id) return
  const fileId = Number(uploaded?.id ?? uploaded?.file_id)
  if (!Number.isSafeInteger(fileId) || fileId <= 0) {
    apiNote.value = 'Не удалось загрузить договор'
    return
  }
  const attached = await leadCardApi.attach(id, fileId)
  if (liveId.value !== id) return
  if (attached == null) {
    apiNote.value = 'Не удалось прикрепить договор'
    return
  }
  saveContractFiles(id, [...readContractFiles(id), fileId])
  const fresh = await leadCardApi.attachments(id)
  if (liveId.value !== id) return
  const row = fresh?.find((item) => item.file_id === fileId)
  contractFiles.value = [contractFromName(file.name, row?.url, fileId), ...contractFiles.value]
  pushHistory('file', `Прикреплён договор ${file.name}`)
}

async function ingestContracts(list: File[]) {
  if (!list.length || contractUploading.value) return
  contractUploading.value = true
  contractDrag.value = false
  const lead = taskLeadId.value
  const token = session.token
  try {
    for (const file of list) {
      if (taskLeadId.value !== lead || session.token !== token) break
      await uploadContract(file)
    }
  } finally {
    contractUploading.value = false
  }
}

function onContractUpload(event: Event) {
  const input = event.target as HTMLInputElement
  const list = Array.from(input.files ?? [])
  input.value = ''
  void ingestContracts(list)
}

function onContractLeave(event: DragEvent) {
  const next = event.relatedTarget
  const current = event.currentTarget
  if (next instanceof Node && current instanceof Node && current.contains(next)) return
  contractDrag.value = false
}

function onContractDrop(event: DragEvent) {
  contractDrag.value = false
  void ingestContracts(Array.from(event.dataTransfer?.files ?? []))
}


function eventTime(at: string, fallback = 0): number {
  const match = at.match(/(\d{2})\.(\d{2})\.(\d{4})(?:(?:,|\s)+(\d{2}):(\d{2}))?/)
  if (!match) return fallback
  return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]), Number(match[4] || 0), Number(match[5] || 0)).getTime()
}

function nowLabel(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}, ${pad(now.getHours())}:${pad(now.getMinutes())}`
}

function pushHistory(kind: HistoryKind, text: string) {
  const at = nowLabel()
  sessionEvents.value = [{ id: `hx-${crypto.randomUUID()}`, kind, at, sort: Date.now(), author: activityAuthor.value, text }, ...sessionEvents.value]
}

function tell(title: string, body: string) {
  const deal = props.deal
  if (!deal) return
  notifyLeadChange({
    leadId: deal.id,
    live: Boolean(liveId.value),
    assignee: { id: deal.managerId, name: managerById(deal.managerId).full },
    title,
    body,
  })
}

const timeline = computed<HistoryItem[]>(() => {
  const rows: HistoryItem[] = []
  tasks.value.forEach((row, index) => {
    rows.push({ id: `task-${row.id}`, kind: 'task', at: 'в работе', sort: 1_680_000_000_000 - index, author: profile.full, text: row.title })
  })
  localFiles.value.forEach((name, index) => {
    rows.push({ id: `file-${name}`, kind: 'file', at: 'в карточке', sort: 1_670_000_000_000 - index, author: profile.full, text: name })
  })
  files.value.forEach((row) => {
    rows.push({ id: `att-${row.file_id}`, kind: 'file', at: 'вложение', sort: row.file_id, author: profile.full, text: row.original_name })
  })
  contractFiles.value.forEach((row, index) => {
    rows.push({ id: `contract-${row.id}`, kind: 'contract', at: row.date, sort: eventTime(row.date, 1_660_000_000_000 - index), author: profile.full, text: `№ ${row.number}. ${row.name}` })
  })
  return rows.sort((a, b) => b.sort - a.sort)
})

const shipmentCount = computed(() => liveId.value ? shipments.value.length : props.deal?.shipmentsPlus ?? 0)
const shipmentSum = computed(() => liveId.value
  ? shipments.value.reduce((total, shipment) => total + (shipment.amount ?? 0), 0)
  : shipmentCount.value > 0 ? props.deal?.sum ?? 0 : 0)
const avgCheck = computed(() => (shipmentCount.value ? Math.round(shipmentSum.value / shipmentCount.value) : 0))
const currentContract = computed(() => contractFiles.value[0] ?? null)
const lastTouch = computed(() => {
  const call = calls.value[0]
  return call ? `${call.when} · ${call.kind}` : 'Пока нет'
})

const activityAuthor = computed(() => liveId.value ? session.user?.name || 'Менеджер' : profile.full)

const activityRows = computed<ActivityItem[]>(() => {
  const rows = [...activity.value, ...sessionEvents.value.filter((item) => item.id !== 'hx-meet'), ...timeline.value]
  rows.push(...calls.value.filter((call) => call.id !== 'call-1').map((call): ActivityItem => ({
    id: call.id, kind: 'call', author: activityAuthor.value, at: call.when, text: `${call.kind} · ${call.line}`,
  })))
  rows.push(...comments.value.map((comment): ActivityItem => ({
    id: `comment-${comment.id}`, kind: 'message', at: comment.at, author: comment.author, text: comment.text,
  })))
  if (liveId.value) {
    rows.push(...shipments.value.map((shipment): ActivityItem => ({
      id: `shipment-${shipment.id}`,
      kind: 'shipment',
      at: shipment.shipped_at ?? '',
      author: '',
      text: [shipment.amount != null ? formatRub(shipment.amount) : '', shipment.comment].filter(Boolean).join(' · ') || 'Отгрузка зарегистрирована',
    })))
  }
  return rows.sort((a, b) => eventTime(a.at, Date.parse(a.at) || 0) - eventTime(b.at, Date.parse(b.at) || 0))
})

const visibleActivityRows = computed(() => activityFilter.value === 'all'
  ? activityRows.value
  : activityRows.value.filter((row) => row.kind === activityFilter.value || (activityFilter.value === 'message' && row.kind === 'comment')))

const meetingResults = computed(() => {
  const results = new Map<string, MeetingOutcome>()
  for (const item of activity.value) {
    if (item.replyTo?.kind === 'meeting' && item.meetingOutcome) results.set(item.replyTo.id, item.meetingOutcome)
  }
  return results
})

function resetActivityReply() {
  activityReply.value = null
  meetingOutcome.value = ''
}

async function focusActivityItem(id: string) {
  if (!visibleActivityRows.value.some((row) => row.id === id)) {
    activityFilter.value = 'all'
    await nextTick()
  }
  const target = document.getElementById(`${activityId}-${id}`)
  target?.scrollIntoView({ block: 'nearest' })
  target?.focus({ preventScroll: true })
}

function beginReply(item: ActivityItem) {
  if (sendingComment.value) return
  activityReply.value = { id: item.id, kind: item.kind, author: item.author, text: item.text }
  meetingOutcome.value = ''
  void nextTick(() => activityInput.value?.focus({ preventScroll: true }))
}

function cancelActivityReply() {
  const target = activityReply.value?.id
  resetActivityReply()
  if (!target) return
  void nextTick(() => {
    const row = document.getElementById(`${activityId}-${target}`)
    const focusTarget = row?.querySelector<HTMLButtonElement>('.event-reply') ?? row
    focusTarget?.focus({ preventScroll: true })
  })
}

function onActivityReply(item: ActivityItem) {
  beginReply(item)
}

function onActivityMenu(item: ActivityItem, event: MouseEvent) {
  event.preventDefault()
  const node = event.currentTarget
  if (!(node instanceof HTMLElement)) return
  openContextMenu(event.clientX, event.clientY, [
    { id: 'reply', label: item.kind === 'message' ? 'Ответить' : 'Комментировать', run: () => beginReply(item) },
    { id: 'copy', label: 'Скопировать текст', run: () => void navigator.clipboard?.writeText(item.text) },
  ])
}

function onSwipeDown(item: ActivityItem, event: PointerEvent) {
  if (event.button !== 0) return
  swipeStart = { id: item.id, x: event.clientX, y: event.clientY, pointerId: event.pointerId }
}

function onSwipeMove(event: PointerEvent) {
  if (!swipeStart || event.pointerId !== swipeStart.pointerId) return
  const dx = event.clientX - swipeStart.x
  const dy = event.clientY - swipeStart.y
  if (Math.abs(dy) > Math.abs(dx) && Math.abs(dx) < 8) return
  swipeX.value = { ...swipeX.value, [swipeStart.id]: Math.max(0, Math.min(72, dx)) }
}

function onSwipeUp(item: ActivityItem, event: PointerEvent) {
  if (!swipeStart || event.pointerId !== swipeStart.pointerId) return
  const dx = swipeX.value[item.id] || 0
  swipeX.value = { ...swipeX.value, [item.id]: 0 }
  swipeStart = null
  if (dx >= 48) beginReply(item)
}

function clockOf(at: string) {
  const match = at.match(/(\d{2}:\d{2})/)
  return match ? match[1] : at
}

function isMine(item: ActivityItem) {
  return item.author === activityAuthor.value
}

async function sendActivity() {
  const text = activityDraft.value.trim()
  if (!text || sendingComment.value) return
  const id = liveId.value
  commentError.value = ''
  if (id !== null && !activityReply.value) {
    const scope = activityScope
    sendingComment.value = true
    const saved = await leadCardApi.addComment(id, text)
    if (activityScope !== scope) return
    sendingComment.value = false
    if (!saved) {
      commentError.value = 'Не удалось сохранить сообщение. Текст остался в поле ввода.'
      return
    }
    mergeComments([saved])
  } else {
    activity.value = [...activity.value, {
      id: `act-${crypto.randomUUID()}`,
      kind: 'message',
      at: nowLabel(),
      author: activityAuthor.value,
      text,
      replyTo: activityReply.value ? { ...activityReply.value } : undefined,
      meetingOutcome: activityReply.value?.kind === 'meeting' && meetingOutcome.value ? meetingOutcome.value : undefined,
    }]
  }
  activityDraft.value = ''
  resetActivityReply()
  tell('Сообщение во взаимодействии', text)
  void nextTick(() => {
    if (activityFeed.value) activityFeed.value.scrollTop = activityFeed.value.scrollHeight
  })
}

function onActivityKey(event: KeyboardEvent) {
  if (event.key === 'Escape' && activityReply.value) {
    event.preventDefault()
    event.stopPropagation()
    cancelActivityReply()
    return
  }
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    sendActivity()
  }
}

function statusLabel(status: string) {
  if (status === 'todo') return 'К выполнению'
  if (status === 'in_progress' || status === 'doing') return 'В работе'
  if (status === 'done') return 'Готово'
  if (status === 'cancelled') return 'Отменена'
  return status
}
</script>

<template>
  <Teleport defer to="#lead-notifications">
    <p v-if="note" class="banner" role="status">{{ note }}</p>
    <p v-if="apiNote" class="banner" role="alert">{{ apiNote }}</p>
    <div v-if="fieldSaveError" class="banner field-save-error" role="alert">
      <span>{{ fieldSaveError.message }}</span>
      <button type="button" class="btn-ghost" @click="saveField(fieldSaveError.field, fieldSaveError.value)">Повторить</button>
    </div>
    <p v-if="section === 'main' && taskMessage" class="banner" role="status">{{ taskMessage }}</p>
    <p v-if="dadataToast" class="banner" role="status">{{ dadataToast }}</p>
  </Teleport>

  <div v-if="section === 'main'" class="main-split">
    <header class="main-heading"><h2>Основное</h2><slot name="communication" /></header>
    <section class="main-col">
      <div class="cell">
        <span :id="priorityId" class="field-label">Приоритет</span>
        <div class="lead-priority" role="radiogroup" :aria-labelledby="priorityId" :data-priority="priority">
          <span class="lead-priority-indicator" aria-hidden="true"></span>
          <label v-for="option in leadPriorities" :key="option.id" class="lead-priority-option">
            <input v-model="priority" :name="priorityId" type="radio" :value="option.id" @change="!liveId && saveField('priority', option.id)" />
            <span>{{ option.label }}</span>
          </label>
        </div>
      </div>
      <label class="cell"><span class="field-label">Отрасль</span><input v-model="category" class="field" @change="saveField('category', category)" /></label>
      <label class="cell"><span class="field-label">Холдинг</span><input v-model="holding" class="field" @change="saveField('holding', holding)" /></label>
      <label class="cell"><span class="field-label">Сайт</span><input v-model="site" class="field" @change="saveField('contacts', site)" /></label>
      <label class="cell"><span class="field-label">Регион</span><input v-model="region" class="field" @change="saveField('region', region)" /></label>
      <label class="cell"><span class="field-label">Потребность</span><textarea v-model="need" class="field" rows="2" @change="saveField('need_description', need)" /></label>
      <label class="cell"><span class="field-label">Важно знать</span><textarea v-model="important" class="field" rows="2" @change="liveId ? pushHistory('change', 'Изменил(а): важно знать') : saveField('important', important)" /></label>
    </section>
    <aside class="side-col">
      <article class="summary">
        <h3>Договор</h3>
        <p class="note">{{ contractSigned ? 'Подписан' : hasContract ? 'На согласовании' : 'Нет договора' }}</p>
        <p v-if="currentContract"><b>№ {{ currentContract.number }}</b><template v-if="currentContract.date"> · {{ currentContract.date }}</template></p>
        <p v-else class="note">Номер и дата появятся после загрузки договора.</p>
        <button type="button" class="btn-ghost" @click="emit('open-section', 'contract')">К документам</button>
        <button v-if="!hasContract && !hasContractTask" type="button" class="btn-ghost" :disabled="taskBusy" @click="createContractTask">Создать задачу на договор</button>
      </article>
      <article class="summary">
        <h3>Краткая сводка</h3>
        <dl>
          <div><dt>Сумма отгрузок</dt><dd>{{ formatRub(shipmentSum) }}</dd></div>
          <div><dt>Количество отгрузок</dt><dd>{{ shipmentCount }}</dd></div>
          <div><dt>Средний чек</dt><dd>{{ formatRub(avgCheck) }}</dd></div>
          <div><dt>Последнее взаимодействие</dt><dd>{{ lastTouch }}</dd></div>
        </dl>
      </article>
      <section class="summary lead-tasks">
        <h3>Задачи по лиду</h3>
        <div class="chips">
          <button type="button" class="btn-primary" :disabled="taskBusy" @click="openTaskForm">Создать задачу</button>
        </div>
        <p v-if="!tasks.length" class="note">Задач по этому лиду пока нет</p>
        <article v-for="task in tasks" :key="task.id" class="card">
          <b>{{ task.title }}</b>
          <span class="note">{{ [task.assigneeName, statusLabel(task.status), task.due].filter(Boolean).join(' · ') }}</span>
        </article>
      </section>
    </aside>
  </div>

  <div v-else-if="section === 'activity'" class="activity">
    <div class="activity-head">
      <h2>Взаимодействие</h2>
      <fieldset class="activity-filters" aria-label="Тип записи">
        <label v-for="(label, value) in activityFilters" :key="value">
          <input v-model="activityFilter" type="radio" :name="activityId" :value="value" /><span>{{ label }}</span>
        </label>
      </fieldset>
    </div>
    <div ref="activityFeed" class="feed log">
      <p v-if="!visibleActivityRows.length" class="note" role="status">{{ activityFilter === 'all' ? 'Событий и сообщений пока нет.' : 'Пока нет записей этого типа.' }}</p>
      <div
        v-for="item in visibleActivityRows"
        :key="item.id"
        class="run"
        :class="{ mine: item.kind === 'message' && isMine(item), 'event-run': item.kind !== 'message' }"
      >
        <article
          v-if="item.kind !== 'message'"
          :id="`${activityId}-${item.id}`"
          class="activity-event"
          tabindex="-1"
          data-ctx="lead-activity"
          :data-ctx-id="item.id"
          :data-ctx-text="item.text"
          @contextmenu="onActivityMenu(item, $event)"
          @activity-reply="onActivityReply(item)"
        >
          <header class="event-meta">
            <h3>{{ activityLabel[item.kind] }}</h3>
            <time v-if="item.at">{{ item.at }}</time>
          </header>
          <p>{{ item.text }}</p>
          <footer class="event-footer">
            <span v-if="item.author" class="note">{{ item.author }}</span>
            <span v-if="meetingResults.has(item.id)" class="meeting-result">Результат — {{ meetingResults.get(item.id) }}</span>
            <button type="button" class="event-reply" :aria-label="`Комментировать событие «${activityLabel[item.kind]}»`" @click="beginReply(item)">Комментировать</button>
          </footer>
        </article>
        <div v-else class="swipe" :class="{ armed: (swipeX[item.id] || 0) > 24 }">
          <span class="swipe-icon" aria-hidden="true">↩</span>
          <article
            :id="`${activityId}-${item.id}`"
            class="bubble tail"
            tabindex="-1"
            :class="{ mine: isMine(item) }"
            :style="{ transform: `translateX(${swipeX[item.id] || 0}px)` }"
            data-ctx="lead-activity"
            :data-ctx-id="item.id"
            :data-ctx-text="item.text"
            @contextmenu="onActivityMenu(item, $event)"
            @activity-reply="onActivityReply(item)"
            @pointerdown="onSwipeDown(item, $event)"
            @pointermove="onSwipeMove"
            @pointerup="onSwipeUp(item, $event)"
            @pointercancel="onSwipeUp(item, $event)"
          >
            <div class="sheet">
              <header><b>{{ item.author }}</b></header>
              <button v-if="item.replyTo" type="button" class="quote" @click="focusActivityItem(item.replyTo.id)">
                <b>{{ activityLabel[item.replyTo.kind] }}<template v-if="item.replyTo.author"> · {{ item.replyTo.author }}</template></b>
                <span>{{ item.replyTo.text }}</span>
              </button>
              <p v-if="item.meetingOutcome" class="meeting-result">Результат — {{ item.meetingOutcome }}</p>
              <p class="copy">{{ item.text }}<span class="stamp">{{ clockOf(item.at) }}</span></p>
            </div>
          </article>
        </div>
      </div>
    </div>
    <form class="composer" @submit.prevent="sendActivity">
      <p v-if="activityReply" class="quote preview">
        <span class="reply-context" :title="activityReply.text">Ответ: {{ activityLabel[activityReply.kind] }} · {{ activityReply.text }}</span>
        <button type="button" aria-label="Отменить ответ" @click="cancelActivityReply">×</button>
      </p>
      <label v-if="activityReply?.kind === 'meeting'" class="meeting-outcome">
        <span>Результат встречи</span>
        <select v-model="meetingOutcome" aria-label="Результат встречи">
          <option value="">Без результата</option>
          <option v-for="outcome in meetingOutcomes" :key="outcome">{{ outcome }}</option>
        </select>
      </label>
      <p v-if="commentError" class="note" role="alert">{{ commentError }}</p>
      <div class="composer-line">
        <textarea :readonly="sendingComment" ref="activityInput" v-model="activityDraft" rows="1" placeholder="Сообщение, Enter — отправить" aria-label="Сообщение" @keydown="onActivityKey"></textarea>
        <button :disabled="sendingComment" class="btn-primary send" type="submit">Отправить</button>
      </div>
    </form>
  </div>

  <div v-else-if="section === 'requisites'" class="pane-grid">
    <h2 class="span-2">Реквизиты и компания</h2>
    <label class="cell">
      <span class="field-label">Рабочее название</span>
      <input
        v-model="workingName"
        class="field"
        placeholder="Рабочее название"
        title="Как менеджер называет клиента. В поиск попадает и оно, и официальное"
        aria-label="Рабочее название"
        @change="saveField('name', workingName)"
      />
    </label>
    <label class="cell suggest" data-dadata-root>
      <span class="field-label">Официальное название</span>
      <input
        v-model="legalName"
        class="field"
        placeholder="Официальное название — из DaData"
        title="Название из ЕГРЮЛ. DaData пишет сюда, рабочее название не меняет"
        aria-label="Официальное название"
        @input="onLegalInput"
        @change="saveField('legal_name', legalName)"
      />
      <ul v-if="partyHits.length && partyAnchor === 'legal'" class="suggest-list" role="listbox">
        <li v-for="(hit, index) in partyHits" :key="`${hit.inn}-${index}`">
          <button type="button" @click="applyParty(hit)">
            <b>{{ hit.short_name || hit.value || hit.legal_name }}</b>
            <span class="note">{{ hit.inn }}<template v-if="hit.address"> · {{ hit.address }}</template></span>
          </button>
        </li>
      </ul>
    </label>
    <label class="cell suggest" data-dadata-root>
      <span class="field-label">ИНН</span>
      <input v-model="inn" class="field mono" aria-label="ИНН" @input="onInnInput" @change="saveField('inn', inn)" />
      <ul v-if="partyHits.length && partyAnchor === 'inn'" class="suggest-list" role="listbox">
        <li v-for="(hit, index) in partyHits" :key="`${hit.inn}-inn-${index}`">
          <button type="button" @click="applyParty(hit)">
            <b>{{ hit.short_name || hit.value || hit.legal_name }}</b>
            <span class="note">{{ hit.inn }}<template v-if="hit.address"> · {{ hit.address }}</template></span>
          </button>
        </li>
      </ul>
    </label>
    <label class="cell"><span class="field-label">КПП</span><input v-model="kpp" class="field mono" @change="saveField('kpp', kpp)" /></label>
    <label class="cell"><span class="field-label">ОГРН</span><input v-model="ogrn" class="field mono" /></label>
    <label class="cell"><span class="field-label">Сайт</span><input v-model="site" class="field" @change="saveField('contacts', site)" /></label>
    <label class="cell span-2"><span class="field-label">Адрес</span><input v-model="address" class="field" /></label>
    <div class="cell span-2">
      <span class="field-label">Карты</span>
      <span class="chips">
        <a class="btn-ghost" :href="maps('yandex')" target="_blank" rel="noopener">Яндекс.Карты</a>
        <a class="btn-ghost" :href="maps('2gis')" target="_blank" rel="noopener">2ГИС</a>
      </span>
    </div>
    <label class="cell"><span class="field-label">ОКВЭД</span><input v-model="okved" class="field" /></label>
    <label class="cell"><span class="field-label">Отрасль</span><input v-model="category" class="field" @change="saveField('category', category)" /></label>
    <label class="cell"><span class="field-label">Источник</span><input v-model="source" class="field" @change="saveField('query', source)" /></label>
    <label class="cell"><span class="field-label">Город</span><input v-model="city" class="field" @change="saveField('city', city)" /></label>
    <label class="cell"><span class="field-label">Регион</span><input v-model="region" class="field" @change="saveField('region', region)" /></label>
    <label class="cell"><span class="field-label">Холдинг</span><input v-model="holding" class="field" @change="saveField('holding', holding)" /></label>
    <label class="cell span-2"><span class="field-label">Потребность</span><textarea v-model="need" class="field" rows="3" @change="saveField('need_description', need)" /></label>
  </div>

  <div v-else-if="section === 'contacts'" class="pane-grid">
    <h2 class="span-2">Контакты</h2>
    <article v-for="row in contacts" :key="row.id" class="card contact-card span-2">
      <template v-if="editing === row.id">
        <div class="pane-grid inner">
          <label class="cell"><span class="field-label">Имя</span><input v-model="row.name" class="field" /></label>
          <label class="cell"><span class="field-label">Должность</span><input v-model="row.position" class="field" /></label>
          <label class="cell"><span class="field-label">Телефон</span><input v-model="row.phone" class="field" /></label>
          <div class="cell">
            <span class="field-label" aria-hidden="true"></span>
            <button type="button" class="btn-primary stretch" @click="saveContact(row)">Сохранить</button>
          </div>
        </div>
      </template>
      <template v-else>
        <b>{{ row.name || 'Без имени' }}</b>
        <dl class="contact-details">
          <div v-if="row.position"><dt>Должность</dt><dd>{{ row.position }}</dd></div>
          <div v-if="row.phone"><dt>Телефон</dt><dd>{{ row.phone }}</dd></div>
        </dl>
        <span class="chips">
          <button type="button" class="btn-ghost" @click="editing = row.id">Править</button>
          <button type="button" class="btn-ghost" @click="removeContact(row.id)">Удалить</button>
        </span>
      </template>
    </article>
    <label class="cell"><span class="field-label">Имя</span><input v-model="contactForm.name" class="field" placeholder="Имя" aria-label="Имя контакта" /></label>
    <label class="cell"><span class="field-label">Должность</span><input v-model="contactForm.position" class="field" placeholder="Должность" aria-label="Должность" /></label>
    <label class="cell"><span class="field-label">Телефон</span><input v-model="contactForm.phone" class="field" placeholder="Телефон" aria-label="Телефон" /></label>
    <div class="cell">
      <span class="field-label" aria-hidden="true"></span>
      <button type="button" class="btn-primary stretch" @click="addContact">Добавить</button>
    </div>
  </div>

  <LeadRealizations
    v-else-if="section === 'realizations' && taskLeadId"
    :key="taskLeadId"
    :lead-id="taskLeadId"
    :lead-name="deal?.company ?? liveLead?.name ?? ''"
    :live-id="liveId"
    :shipments="shipments"
  />

  <div v-else-if="section === 'contract'" class="pane-grid">
    <h2 class="span-2">Документы</h2>
    <label class="cell check"><input v-model="contractOn" type="checkbox" @change="saveField('is_contract', contractOn)" /><span>Договор</span></label>
    <div class="cell">
      <span class="field-label">Подпись</span>
      <button type="button" class="chip-btn stretch" :class="{ on: contractSigned }" @click="contractSigned = !contractSigned; saveField('contract_signed', contractSigned)">{{ contractSigned ? 'Подписан' : 'Не подписан' }}</button>
    </div>
    <label class="cell"><span class="field-label">БИК</span><input v-model="bik" class="field mono" placeholder="9 цифр" @change="bankLine = bik ? `БИК ${bik}` : bankLine" /></label>
    <p v-if="bankLine" class="note span-2">{{ bankLine }}</p>
    <label class="cell span-2"><span class="field-label">Реквизиты</span><textarea v-model="requisites" class="field" rows="4" placeholder="Расчётный счёт и банк" @change="saveField('contract_requisites', requisites)" /></label>
    <h3 class="span-2 section-title">Файлы договоров</h3>
    <label
      class="drop span-2"
      :class="{ over: contractDrag, busy: contractUploading }"
      @dragenter.prevent="contractDrag = true"
      @dragover.prevent="contractDrag = true"
      @dragleave="onContractLeave"
      @drop.prevent="onContractDrop"
    >
      <Icon name="clip" />
      <span>{{ contractUploading ? 'Загрузка…' : 'Перетащите договор' }}</span>
      <input type="file" aria-label="Прикрепить договор" multiple :disabled="contractUploading" @change="onContractUpload" />
    </label>
    <label class="cell span-2">
      <span class="field-label">Поиск</span>
      <span class="search-box">
        <Icon name="search" />
        <input v-model="contractQuery" class="field" placeholder="Поиск по договорам…" aria-label="Поиск по договорам" />
      </span>
    </label>
    <p v-if="contractQuery.trim() && !visibleContracts.length" class="empty span-2">Ничего не найдено</p>
    <article v-for="row in visibleContracts" :key="row.id" class="card span-2">
      <div class="who">
        <b>{{ row.name }}</b>
        <span class="note">№ {{ row.number }}<template v-if="row.date"> · {{ row.date }}</template></span>
      </div>
      <span class="chips">
        <button type="button" class="btn-ghost" @click="previewContract(row)">Открыть</button>
        <button type="button" class="btn-ghost" @click="downloadContract(row)">Скачать</button>
        <button type="button" class="btn-ghost" @click="removeContract(row)">Удалить</button>
      </span>
    </article>
    <h3 class="span-2 section-title">Вложения клиента</h3>
    <label
      class="drop span-2"
      :class="{ over: dragOver, busy: uploading }"
      @dragenter.prevent="dragOver = true"
      @dragover.prevent="dragOver = true"
      @dragleave="onDragLeave"
      @drop.prevent="onDrop"
    >
      <Icon name="clip" />
      <span>{{ uploading ? 'Загрузка…' : 'Перетащите файл' }}</span>
      <input type="file" aria-label="Прикрепить документ" multiple :disabled="uploading" @change="onUpload" />
    </label>
    <article v-for="name in localFiles" :key="name" class="card span-2"><b>{{ name }}</b></article>
    <article v-for="file in files" :key="file.file_id" class="card span-2">
      <button type="button" class="link" @click="previewFile(file)">{{ file.original_name }}</button>
      <button type="button" class="btn-ghost" @click="detachFile(file)">Открепить</button>
    </article>
    <p class="hint span-2">Документы .doc, PDF и изображения открываются с предпросмотром.</p>
  </div>

  <div v-else-if="section === 'cabinet'" class="pane-grid">
    <h2 class="span-2">Личный кабинет</h2>
    <p class="hint span-2">Выберите тип цен для каталога. Демо-ссылка хранится в открытой карточке и не даёт доступа к кабинету или ценам 1С.</p>
    <fieldset class="catalog-choice cell span-2">
      <legend class="field-label">Тип цен каталога</legend>
      <div class="chips">
        <label v-for="option in catalogOptions" :key="option.id" class="catalog-option">
          <input v-model="catalogPriceType" type="radio" :name="catalogFieldId" :value="option.id" />
          <span>{{ option.label }}</span>
        </label>
      </div>
    </fieldset>
    <div class="cell">
      <span class="field-label">Вход</span>
      <button type="button" class="btn-primary stretch catalog-create" :disabled="!catalogPriceType" @click="issueInvite">{{ invite ? 'Создать новую демо-ссылку' : 'Создать демо-ссылку' }}</button>
    </div>
    <label class="cell"><span class="field-label">Ссылка</span><input class="field" readonly :value="invite?.url || 'Ссылка ещё не создана'" aria-label="Ссылка кабинета" /></label>
    <p v-if="inviteCatalog" class="note span-2" role="status">Тип цен для созданной ссылки — {{ inviteCatalog }}</p>
    <p v-if="cabinetLogin" class="note span-2">Вход: {{ cabinetLogin }}</p>
    <p class="empty span-2">{{ requests.length ? requests.join(', ') : 'Заявок из кабинета пока нет' }}</p>
  </div>

  <div v-else-if="section === 'calls'" class="pane-grid">
    <h2 class="span-2">Звонки и расшифровки</h2>
    <div class="cell">
      <span class="field-label">Направление</span>
      <div class="seg">
        <button type="button" :class="{ on: callKind === 'outgoing' }" @click="callKind = 'outgoing'">Исходящий</button>
        <button type="button" :class="{ on: callKind === 'incoming' }" @click="callKind = 'incoming'">Входящий</button>
      </div>
    </div>
    <label class="cell"><span class="field-label">Суть</span><input v-model="callSummary" class="field" placeholder="Одно предложение" aria-label="Суть звонка" /></label>
    <label class="cell span-2"><span class="field-label">Расшифровка</span><textarea v-model="callText" class="field" rows="3" placeholder="Расшифровка" /></label>
    <div class="cell span-2">
      <span class="field-label" aria-hidden="true"></span>
      <span class="chips"><button type="button" class="btn-primary" @click="logCall">Записать звонок</button></span>
    </div>
    <label class="cell span-2"><span class="field-label">Поиск по звонкам</span><input v-model="callQuery" class="field" /></label>
    <p v-if="!visibleCalls.length" class="note span-2">Звонки не найдены</p>
    <article v-for="row in visibleCalls" :key="row.id" class="card span-2">
      <div class="who"><b>{{ row.kind }}</b><span class="note">{{ row.when }}</span></div>
      <span class="note">{{ row.line }}</span>
    </article>
  </div>

  <OverlayBackdrop :open="taskOpen" :z="80" float @close="taskOpen = false">
    <form class="task-sheet" @click.stop @submit.prevent="submitTask">
      <header class="task-head">
        <h2>Новая задача</h2>
        <button type="button" class="icon-x" aria-label="Закрыть" @click="taskOpen = false"><Icon name="close" /></button>
      </header>
      <div class="task-grid">
        <label class="cell span-2"><span class="field-label">Название задачи</span><input v-model="taskTitle" class="field" required aria-label="Название задачи" /></label>
        <label class="cell span-2"><span class="field-label">Описание</span><textarea v-model="taskDescription" class="field" rows="3" aria-label="Описание" /></label>
        <label class="cell">
          <span class="field-label">Исполнитель</span>
          <select v-model="taskAssignee" class="field" aria-label="Исполнитель">
            <option value="">Не назначен</option>
            <option v-for="person in taskPeople" :key="person.id" :value="person.id">{{ person.name }}</option>
          </select>
        </label>
        <div class="cell">
          <span class="field-label">Соисполнители</span>
          <span class="chips">
            <button
              v-for="person in taskPeople"
              :key="person.id"
              type="button"
              class="chip-btn"
              :class="{ on: taskCos.includes(person.id) }"
              :disabled="taskAssignee === person.id"
              @click="toggleTaskCo(person.id)"
            >{{ person.name }}</button>
          </span>
        </div>
        <label class="cell"><span class="field-label">Срок</span><input v-model="taskDue" class="field" type="date" aria-label="Срок" /></label>
        <label class="cell">
          <span class="field-label">Приоритет</span>
          <select v-model="taskPriority" class="field" aria-label="Приоритет">
            <option v-for="item in priorityOptions" :key="item.id" :value="item.id">{{ item.label }}</option>
          </select>
        </label>
        <label class="cell span-2">
          <span class="field-label">Привязка</span>
          <input class="field" readonly :value="`Лид ${taskLeadId ?? '—'} · ${deal?.company ?? liveLead?.name ?? 'без названия'}`" aria-label="Лид" />
        </label>
      </div>
      <p v-if="taskError" class="note" role="alert">{{ taskError }}</p>
      <footer class="task-actions">
        <button type="button" class="btn-ghost" @click="taskOpen = false">Отмена</button>
        <button type="submit" class="btn-primary" :disabled="taskBusy">Поставить задачу</button>
      </footer>
    </form>
  </OverlayBackdrop>
</template>

<style scoped>
.pane-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  align-items: end;
}
.pane-grid > * { min-width: 0; }
.span-2 { grid-column: 1 / -1; }
.inner { grid-column: 1 / -1; }
h2 {
  margin: 0;
  align-self: stretch;
  justify-self: start;
  grid-column: 1 / -1;
  width: 100%;
  text-align: left;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.03em;
}
.main-split { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(260px, 0.8fr); gap: 16px; align-items: start; }
.main-heading { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; min-width: 0; }
.main-heading h2 { width: auto; align-self: center; }
.main-col, .side-col { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.main-col { gap: 4px; }
.main-col textarea.field { height: 52px; min-height: 52px; padding: 6px 12px; }
.summary {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 16px;
  border: 1px solid var(--lead-line);
  background: var(--lead-side);
}
.summary h3 { margin: 0; font-size: 16px; }
.summary dl { display: flex; flex-direction: column; gap: 10px; margin: 0; }
.summary dl div { display: flex; justify-content: space-between; gap: 12px; }
.summary dt { color: var(--muted); font-size: 13px; }
.summary dd { margin: 0; font-weight: 700; text-align: right; }
.activity { flex: 1 1 0; min-height: 0; min-width: 0; overflow: clip; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: 8px; }
.activity-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 16px; }
.activity-head h2 { width: auto; }
.activity-filters { display: flex; flex-wrap: wrap; min-width: 0; margin: 0; padding: 2px; border: 1px solid var(--lead-line); border-radius: 12px; }
.activity-filters label { position: relative; cursor: pointer; }
.activity-filters input { position: absolute; opacity: 0; width: 1px; height: 1px; }
.activity-filters span { display: block; padding: 5px 8px; font-size: 13px; border-radius: 9px; }
.activity-filters input:checked + span { background: var(--lead-side); font-weight: 700; }
.activity-filters input:focus-visible + span { outline: 2px solid var(--accent); outline-offset: -2px; }
.feed.log { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; align-items: stretch; gap: 0; padding: 4px 2px 8px; background: transparent; }
.run { display: flex; flex-direction: column; align-items: flex-start; align-self: flex-start; width: max-content; max-width: 78%; gap: 3px; margin-top: 8px; }
.run.event-run { align-self: flex-start; width: min(100%, 560px); max-width: 100%; align-items: stretch; }
.activity-event {
  padding: 9px 12px;
  background: var(--lead-side);
  border: 1px solid var(--lead-line);
  border-left: 3px solid var(--accent);
  border-radius: 10px;
}
.activity-event:focus, .bubble:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.event-meta, .event-footer { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; }
.event-meta { justify-content: space-between; }
.event-meta h3 { margin: 0; font-size: 13px; }
.event-meta time { color: var(--muted); font-size: 11px; }
.activity-event > p { margin: 4px 0; overflow-wrap: anywhere; }
.event-footer .note { margin: 0; font-size: 12px; }
.event-reply { margin-left: auto; border: 0; border-radius: 8px; padding: 5px 7px; background: transparent; color: var(--ink); font-size: 12px; font-weight: 700; }
.event-reply:hover, .event-reply:focus-visible { background: color-mix(in srgb, var(--accent) 14%, var(--lead-bg)); }
.meeting-result { margin: 0; font-size: 12px; font-weight: 700; }
.meeting-outcome { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; font-size: 13px; }
.meeting-outcome select { max-width: 100%; padding: 5px; border: 1px solid var(--lead-line); border-radius: 8px; background: var(--lead-bg); color: var(--ink); }
.run.mine { align-self: flex-end; align-items: flex-end; }
.swipe { min-width: 0; max-width: 100%; position: relative; display: flex; align-items: center; }
.swipe-icon {
  position: absolute;
  left: 0;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--lead-side);
  color: var(--accent);
  font-weight: 700;
  opacity: 0;
  transform: scale(0.8);
}
.swipe.armed .swipe-icon { opacity: 1; transform: scale(1); }
.bubble { display: flex; align-items: flex-end; width: fit-content; max-width: 100%; min-width: 0; transition: transform 0.16s ease; touch-action: pan-y; }
.bubble .sheet { background: var(--lead-side); color: var(--ink); border: 0; border-radius: 15px 15px 15px 5px; padding: 6px 9px 4px; width: fit-content; max-width: 100%; }
.bubble.mine .sheet { background: color-mix(in srgb, #3d8fd1 24%, var(--lead-bg)); color: var(--ink); border-radius: 15px 15px 5px 15px; }
.bubble header { display: flex; gap: 8px; }
.bubble header b { color: var(--ink); font-size: 13px; }
.bubble .quote { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; margin: 2px 0 4px; padding: 1px 0 1px 8px; border: 0; border-left: 3px solid #3d8fd1; background: transparent; color: inherit; text-align: left; max-width: 100%; }
.bubble .quote b { color: var(--ink); font-size: 13px; }
.bubble .quote span { font-size: 13px; opacity: 0.82; max-width: min(280px, 55vw); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bubble p.copy { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.stamp { float: right; margin: 4px 0 0 8px; color: var(--muted); font-size: 11px; line-height: 14px; }
.activity .composer { flex: none; min-width: 0; border-top: 1px solid var(--hairline); padding-top: 8px; display: flex; flex-direction: column; gap: 6px; margin-top: auto; }
.activity .composer .quote.preview { display: flex; align-items: center; gap: 8px; margin: 0; padding: 0 0 0 8px; border-left: 3px solid #3d8fd1; color: var(--ink); font-size: 13px; }
.reply-context { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.activity .composer .quote.preview button { flex: none; margin-left: auto; border: 0; background: transparent; font-size: 18px; color: var(--muted); }
.composer-line { display: flex; align-items: flex-end; gap: 8px; }
.composer-line textarea { flex: 1 1 auto; width: auto; min-width: 0; min-height: 44px; height: 44px; resize: none; border-radius: 14px; border: 1px solid var(--line); background: var(--field); padding: 11px 12px; }
.composer-line .send { flex: 0 0 auto; height: 44px; }
@media (max-width: 860px) {
  .main-split { grid-template-columns: minmax(0, 1fr); }
}
.cell { display: flex; flex-direction: column; gap: 6px; align-items: stretch; }
.suggest { position: relative; }
.suggest-list {
  position: absolute;
  z-index: 6;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  margin: 0;
  padding: 6px;
  list-style: none;
  border-radius: 12px;
  border: 1px solid var(--lead-line);
  background: var(--lead-bg);
  box-shadow: var(--shadow);
  max-height: 240px;
  overflow: auto;
}
.suggest-list button {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-items: flex-start;
  border: 0;
  background: transparent;
  border-radius: 10px;
  padding: 8px 10px;
  text-align: left;
}
.suggest-list button:hover { background: var(--lead-side); }
.toast {
  position: fixed;
  z-index: 80;
  right: 24px;
  bottom: 24px;
  max-width: 360px;
  margin: 0;
  padding: 12px 14px;
  border-radius: 16px;
  border: 1px solid var(--lead-line);
  background: var(--lead-bg);
  color: var(--ink);
  box-shadow: var(--shadow);
}
.field-label { min-height: 16px; font-size: 12px; line-height: 16px; color: var(--muted); }
.field, textarea.field {
  width: 100%;
  box-sizing: border-box;
  height: 42px;
  min-height: 42px;
  border-radius: 12px;
  border: 1px solid var(--lead-line);
  background: var(--lead-side);
  padding: 0 12px;
}
textarea.field { height: auto; min-height: 96px; padding: 10px 12px; resize: vertical; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.stretch { width: 100%; min-height: 42px; }
.btn-ghost {
  border-color: var(--lead-line);
  background: var(--lead-bg);
  min-height: 42px;
}
.catalog-choice { min-width: 0; margin: 0; padding: 0; border: 0; }
.catalog-choice legend { padding: 0; margin-bottom: 6px; }
.catalog-option {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 11px;
  border: 1px solid var(--lead-line);
  border-radius: 999px;
  cursor: pointer;
}
.catalog-option:has(input:checked) {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, var(--lead-bg));
}
.catalog-option:has(input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
.catalog-option input { margin: 0; accent-color: var(--accent); }
.catalog-create:disabled { opacity: 0.55; cursor: not-allowed; }
.lead-priority {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  width: min(100%, 300px);
  border: 1px solid var(--lead-line);
  border-radius: 16px;
  background: var(--lead-side);
}
.lead-priority-indicator {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 0;
  width: calc(100% / 3);
  pointer-events: none;
  transition: transform 200ms ease;
}
.lead-priority-indicator::before {
  content: '';
  position: absolute;
  inset: 0 3px;
  border-radius: 12px;
  background: color-mix(in srgb, #c58b36 26%, var(--lead-bg));
  transition: background-color 200ms ease;
}
.lead-priority[data-priority='medium'] .lead-priority-indicator { transform: translateX(100%); }
.lead-priority[data-priority='medium'] .lead-priority-indicator::before {
  background-color: color-mix(in srgb, var(--accent) 22%, var(--lead-bg));
}
.lead-priority[data-priority='low'] .lead-priority-indicator { transform: translateX(200%); }
.lead-priority[data-priority='low'] .lead-priority-indicator::before {
  background-color: color-mix(in srgb, var(--ink) 12%, var(--lead-bg));
}
.lead-priority-option { position: relative; min-width: 0; cursor: pointer; }
.lead-priority-option input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.lead-priority-option span {
  display: grid;
  min-height: 42px;
  place-items: center;
  border-radius: 14px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
}
.lead-priority-option input:checked + span { text-decoration: underline; text-underline-offset: 3px; }
.lead-priority-option input:focus-visible + span { outline: 2px solid var(--accent); outline-offset: -2px; }
@media (prefers-reduced-motion: reduce) {
  .lead-priority-indicator, .lead-priority-indicator::before { transition: none; }
}
.chips { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.chip-btn {
  min-height: 42px;
  border: 1px solid var(--lead-line);
  background: var(--lead-bg);
  border-radius: 999px;
  padding: 8px 12px;
}
.chip-btn.on { background: var(--accent); color: var(--accent-ink); border-color: transparent; }
.check {
  min-height: 42px;
  flex-direction: row;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 0 12px;
  border: 1px solid var(--lead-line);
  border-radius: 12px;
  background: var(--lead-side);
}
.banner, .empty, .card, .hint {
  border: 1px solid var(--lead-line);
  border-radius: 16px;
  background: var(--lead-side);
}
.banner, .empty, .hint { margin: 0; padding: 14px 16px; color: var(--muted); }
.banner { margin-bottom: 16px; color: var(--ink); }
.card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px 16px;
  align-items: center;
  padding: 12px 14px;
  align-self: stretch;
}
.field-save-error { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.badge {
  display: inline-flex;
  width: fit-content;
  margin-bottom: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--lead-line);
  background: var(--lead-bg);
  font-size: 12px;
  font-weight: 700;
}
.notice-log p { margin: 6px 0 0; }
.comment p { margin: 0; }
.who { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.who b, .card b { overflow: hidden; text-overflow: ellipsis; }
.note { color: var(--muted); font-size: 13px; }
.ship {
  grid-template-columns: repeat(12, minmax(0, 1fr));
}
.ship > :nth-child(1) { grid-column: span 2; }
.ship > :nth-child(2) { grid-column: span 4; }
.ship > :nth-child(3) { grid-column: span 4; }
.ship > :nth-child(4) { grid-column: span 2; text-align: right; }
.ship.head {
  padding: 0 14px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  min-height: 16px;
}
.sum { font-variant-numeric: tabular-nums; }
.seg { width: 100%; min-height: 42px; box-sizing: border-box; }
.seg button { flex: 1; }
.link {
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--accent);
  font-weight: 700;
  text-align: left;
}
.section-title {
  margin: 8px 0 0;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.search-box { position: relative; display: block; }
.search-box svg {
  position: absolute;
  left: 12px;
  top: 50%;
  width: 16px;
  height: 16px;
  transform: translateY(-50%);
  color: var(--muted);
  pointer-events: none;
}
.contact-card { grid-template-columns: minmax(0, 1fr); min-width: 0; overflow-wrap: anywhere; }
.contact-details { display: flex; flex-wrap: wrap; gap: 8px 24px; margin: 0; }
.contact-details dt { font-size: 12px; color: var(--muted); }
.contact-details dd { margin: 2px 0 0; }
.search-box .field { padding-left: 36px; }
.task-sheet {
  width: min(760px, calc(100vw - 48px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  border-radius: 28px;
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  box-shadow: var(--shadow);
}
.task-head, .task-actions { display: flex; align-items: center; gap: 12px; }
.task-head h2 { flex: 1; margin: 0; }
.task-actions { justify-content: flex-end; }
.task-actions .btn-primary,
.task-actions .btn-ghost { width: auto; flex: 0 0 auto; }
.icon-x { flex: 0 0 36px; }
.task-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  align-items: start;
}
@media (max-width: 600px) {
  .task-grid { grid-template-columns: minmax(0, 1fr); }
}
.icon-x {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid var(--lead-line);
  background: var(--lead-side);
  display: grid;
  place-items: center;
}
.icon-x svg { width: 16px; height: 16px; }
.chip-btn:disabled { opacity: 0.45; }
.drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 148px;
  padding: 20px;
  border-radius: 16px;
  border: 1.5px dashed var(--lead-line);
  background: var(--lead-side);
  color: var(--muted);
  cursor: pointer;
  position: relative;
  text-align: center;
}
.drop svg { width: 28px; height: 28px; }
.drop.over { border-color: var(--accent); outline: 2px solid var(--accent); color: var(--ink); }
.drop.busy { opacity: 0.7; }
.drop input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
@media (max-width: 860px) {
  .pane-grid { grid-template-columns: minmax(0, 1fr); }
  .pane-grid > .span-2, .inner { grid-column: auto; }
}
</style>
