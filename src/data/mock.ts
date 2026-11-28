import { formatMl, formatRub, formatSignedPct } from './format'

export const managers = [
  { id: 'kol', name: 'Колядин', full: 'Алексей Колядин', role: 'Старший менеджер', initials: 'АК' },
  { id: 'dun', name: 'Дунаев', full: 'Виктор Дунаев', role: 'Менеджер', initials: 'ВД' },
  { id: 'par', name: 'Паринов', full: 'Сергей Паринов', role: 'Менеджер', initials: 'СП' },
  { id: 'cha', name: 'Часовских', full: 'Марина Часовских', role: 'Менеджер', initials: 'МЧ' },
] as const

export type ManagerId = (typeof managers)[number]['id']

export const managerTone: Record<ManagerId, { bg: string; fg: string; chart: string }> = {
  kol: { bg: '#d9e7f8', fg: '#1a4e86', chart: '#5694DF' },
  dun: { bg: '#d4f6f0', fg: '#0d6a5c', chart: '#3fbfb0' },
  par: { bg: '#fde7d4', fg: '#8a4c12', chart: '#F19242' },
  cha: { bg: '#f8e1e7', fg: '#8a3d50', chart: '#E78C9D' },
}

export function managerById(id: ManagerId) {
  const manager = managers.find((item) => item.id === id)
  if (!manager) throw new Error(`Нет менеджера ${id}`)
  return manager
}

export type Period = 'month' | 'quarter'

export const newColumns = [
  { id: 'call', title: 'Позвонить' },
  { id: 'target', title: 'Целевой' },
  { id: 'meet', title: 'Встреча' },
  { id: 'contract', title: 'Заключение договора' },
  { id: 'shipped', title: 'Отгружен' },
] as const

export const parkingColumns = [
  { id: 'tender', title: 'Тендер' },
  { id: 'later', title: 'Долгий ящик' },
  { id: 'reject', title: 'Отказ' },
] as const

export const activeColumns = [
  { id: 'base', title: 'База накопленная' },
  { id: 'interact', title: 'Взаимодействие' },
  { id: 'request', title: 'Заявка' },
  { id: 'quote', title: 'Согласование КП' },
  { id: 'supplier', title: 'Заказ поставщику' },
  { id: 'waiting', title: 'Ожидает отгрузки' },
  { id: 'progress', title: 'В работе' },
] as const

export type NewStage = (typeof newColumns)[number]['id'] | (typeof parkingColumns)[number]['id']
export type ActiveStage = (typeof activeColumns)[number]['id']
export type Stage = NewStage | ActiveStage
export type Board = 'new' | 'active'

export const newStageIds: Stage[] = [...newColumns, ...parkingColumns].map((item) => item.id)
export const activeStageIds: Stage[] = activeColumns.map((item) => item.id)

export function stageTitle(stage: Stage): string {
  const all = [...newColumns, ...parkingColumns, ...activeColumns]
  return all.find((item) => item.id === stage)?.title ?? stage
}

export interface Comment {
  id: string
  author: string
  text: string
  at: string
}

export interface Attachment {
  name: string
  size: string
}

export interface ContractInfo {
  number: string
  date: string
  status: string
}

export interface Shipment {
  id: string
  date: string
  sum: number
  status: string
}

export interface Lead {
  id: string
  company: string
  inn: string
  contact: string
  phone: string
  managerId: ManagerId
  sum: number
  shipmentsPlus: number
  stage: Stage
  board: Board
  product: string
  comments: Comment[]
  attachments: Attachment[]
  contract: ContractInfo | null
  shipments: Shipment[]
}

const contacts = [
  'Иван Моков',
  'Ольга Демова',
  'Пётр Выдумкин',
  'Светлана Образцова',
  'Никита Черновиков',
  'Алина Фиктивная',
  'Глеб Тестов',
  'Мария Условная',
]

const notes = [
  'Созвон короткий: снабжение просит не торопить решение.',
  'В базе это вымышленный контрагент, живых документов нет.',
  'Следующий шаг записан только в этом черновике.',
  'Срок назвали ориентиром, склад ничего не обещал.',
  'Просили пометку «демо» на счёте — так и оставим.',
  'Интерес есть, бюджета в этом месяце нет.',
  'Договор смотрит их условный юрист, правок пока нет.',
  'Отказ вежливый. Карточку не стираем, чтобы видеть историю.',
]

const contractStages = new Set<Stage>(['contract', 'shipped', 'quote', 'supplier', 'waiting', 'progress'])

interface Spec {
  id: string
  company: string
  managerId: ManagerId
  sum: number
  plus: number
  stage: Stage
  board: Board
  product: string
}

const specs: Spec[] = [
  { id: 'L-2401', company: 'ООО «Мок-Подшипник Север»', managerId: 'kol', sum: 842000, plus: 1, stage: 'call', board: 'new', product: 'DEMO-6204 2RS, 40 шт' },
  { id: 'L-2402', company: 'АО «Выдуманный Вал»', managerId: 'dun', sum: 1260000, plus: 0, stage: 'call', board: 'new', product: 'Ролик мок-NU209, 12 шт' },
  { id: 'L-2403', company: 'ООО «Демо-Привод 17»', managerId: 'par', sum: 356000, plus: 0, stage: 'call', board: 'new', product: 'Сальник учебный 45×62, 100 шт' },
  { id: 'L-2404', company: 'ЗАО «Облачный Сепаратор»', managerId: 'cha', sum: 2100000, plus: 2, stage: 'target', board: 'new', product: 'Втулка «Облако-30», 8 шт' },
  { id: 'L-2405', company: 'ООО «Тестовая Опора»', managerId: 'kol', sum: 640000, plus: 0, stage: 'target', board: 'new', product: 'Опора демо-UCF206, 6 шт' },
  { id: 'L-2406', company: 'ИП «Фиктивные Шарики»', managerId: 'dun', sum: 188000, plus: 0, stage: 'target', board: 'new', product: 'DEMO-6204 2RS, 8 шт' },
  { id: 'L-2407', company: 'ООО «Нереальный Конвейер»', managerId: 'par', sum: 1540000, plus: 1, stage: 'meet', board: 'new', product: 'Ролик мок-NU209, 24 шт' },
  { id: 'L-2408', company: 'АО «Пример-Механика»', managerId: 'cha', sum: 920000, plus: 0, stage: 'meet', board: 'new', product: 'Сальник учебный 45×62, 60 шт' },
  { id: 'L-2409', company: 'ООО «Учебный Склад-9»', managerId: 'kol', sum: 3100000, plus: 2, stage: 'contract', board: 'new', product: 'Втулка «Облако-30», 20 шт' },
  { id: 'L-2410', company: 'ООО «Сказка о Подшипнике»', managerId: 'dun', sum: 470000, plus: 1, stage: 'contract', board: 'new', product: 'DEMO-6204 2RS, 16 шт' },
  { id: 'L-2411', company: 'АО «Радужный Демо-Вал»', managerId: 'par', sum: 760000, plus: 3, stage: 'shipped', board: 'new', product: 'Ролик мок-NU209, 10 шт' },
  { id: 'L-2412', company: 'ООО «Песочный Мок»', managerId: 'cha', sum: 255000, plus: 1, stage: 'shipped', board: 'new', product: 'Сальник учебный 45×62, 30 шт' },
  { id: 'L-2413', company: 'ООО «Тихий Тестовый Цех»', managerId: 'kol', sum: 1890000, plus: 0, stage: 'tender', board: 'new', product: 'Опора демо-UCF206, 18 шт' },
  { id: 'L-2414', company: 'ЗАО «Кит-Демо Снаб»', managerId: 'dun', sum: 540000, plus: 0, stage: 'tender', board: 'new', product: 'DEMO-6204 2RS, 24 шт' },
  { id: 'L-2415', company: 'ООО «Воздушный Ролик»', managerId: 'par', sum: 980000, plus: 0, stage: 'later', board: 'new', product: 'Втулка «Облако-30», 4 шт' },
  { id: 'L-2416', company: 'ООО «Бутафорский Подшипник»', managerId: 'cha', sum: 150000, plus: 0, stage: 'later', board: 'new', product: 'Ролик мок-NU209, 4 шт' },
  { id: 'L-2417', company: 'АО «Легенда-Станко»', managerId: 'kol', sum: 430000, plus: 0, stage: 'reject', board: 'new', product: 'Сальник учебный 45×62, 20 шт' },
  { id: 'L-2418', company: 'ООО «Мнимый Редуктор»', managerId: 'dun', sum: 275000, plus: 0, stage: 'reject', board: 'new', product: 'DEMO-6204 2RS, 6 шт' },
  { id: 'L-2419', company: 'ИП «Образец Деталь»', managerId: 'par', sum: 690000, plus: 0, stage: 'base', board: 'active', product: 'Опора демо-UCF206, 4 шт' },
  { id: 'L-2420', company: 'ООО «Черновик Маш»', managerId: 'cha', sum: 1120000, plus: 1, stage: 'base', board: 'active', product: 'Втулка «Облако-30», 6 шт' },
  { id: 'L-2421', company: 'ООО «Мок-Подшипник Север»', managerId: 'dun', sum: 380000, plus: 0, stage: 'interact', board: 'active', product: 'Повтор DEMO-6204, 12 шт' },
  { id: 'L-2422', company: 'АО «Выдуманный Вал»', managerId: 'kol', sum: 2450000, plus: 2, stage: 'interact', board: 'active', product: 'Ролик мок-NU209, 30 шт' },
  { id: 'L-2423', company: 'ООО «Демо-Привод 17»', managerId: 'cha', sum: 510000, plus: 0, stage: 'request', board: 'active', product: 'Сальник учебный 45×62, 40 шт' },
  { id: 'L-2424', company: 'ЗАО «Облачный Сепаратор»', managerId: 'par', sum: 1760000, plus: 1, stage: 'request', board: 'active', product: 'Опора демо-UCF206, 10 шт' },
  { id: 'L-2425', company: 'ООО «Тестовая Опора»', managerId: 'dun', sum: 890000, plus: 1, stage: 'quote', board: 'active', product: 'Втулка «Облако-30», 12 шт' },
  { id: 'L-2426', company: 'ИП «Фиктивные Шарики»', managerId: 'kol', sum: 1340000, plus: 0, stage: 'quote', board: 'active', product: 'DEMO-6204 2RS, 50 шт' },
  { id: 'L-2427', company: 'ООО «Нереальный Конвейер»', managerId: 'cha', sum: 620000, plus: 2, stage: 'supplier', board: 'active', product: 'Ролик мок-NU209, 8 шт' },
  { id: 'L-2428', company: 'АО «Пример-Механика»', managerId: 'par', sum: 410000, plus: 1, stage: 'supplier', board: 'active', product: 'Сальник учебный 45×62, 24 шт' },
  { id: 'L-2429', company: 'ООО «Учебный Склад-9»', managerId: 'dun', sum: 980000, plus: 1, stage: 'waiting', board: 'active', product: 'Втулка «Облако-30», 5 шт' },
  { id: 'L-2430', company: 'ООО «Сказка о Подшипнике»', managerId: 'kol', sum: 1560000, plus: 3, stage: 'waiting', board: 'active', product: 'DEMO-6204 2RS, 70 шт' },
  { id: 'L-2431', company: 'АО «Радужный Демо-Вал»', managerId: 'cha', sum: 730000, plus: 2, stage: 'progress', board: 'active', product: 'Ролик мок-NU209, 6 шт' },
  { id: 'L-2432', company: 'ООО «Песочный Мок»', managerId: 'par', sum: 260000, plus: 1, stage: 'progress', board: 'active', product: 'Сальник учебный 45×62, 18 шт' },
]

function splitSum(total: number, parts: number): number[] {
  if (parts <= 0) return []
  const base = Math.floor(total / parts / 100) * 100
  const rows = Array.from({ length: parts }, () => base)
  rows[parts - 1] = total - base * (parts - 1)
  return rows
}

function buildLead(spec: Spec, index: number): Lead {
  const manager = managerById(spec.managerId)
  const other = managers[(managers.findIndex((item) => item.id === spec.managerId) + 1) % managers.length]!
  const parts = splitSum(spec.sum, spec.plus)
  const shipped = spec.stage === 'shipped'
  return {
    id: spec.id,
    company: spec.company,
    inn: `99${String(10000000 + index).padStart(8, '0')}`.slice(0, 10),
    contact: contacts[index % contacts.length]!,
    phone: `+7 900 000-${String(10 + (index % 80)).padStart(2, '0')}-${String(21 + (index % 60)).padStart(2, '0')}`,
    managerId: spec.managerId,
    sum: spec.sum,
    shipmentsPlus: spec.plus,
    stage: spec.stage,
    board: spec.board,
    product: spec.product,
    comments: [
      {
        id: `${spec.id}-a`,
        author: manager.name,
        text: `Запрос: ${spec.product}. Сумма в карточке учебная.`,
        at: '27.11.2026, 16:40',
      },
      {
        id: `${spec.id}-b`,
        author: other.name,
        text: notes[index % notes.length]!,
        at: '26.11.2026, 11:05',
      },
    ],
    attachments: contractStages.has(spec.stage)
      ? [
          { name: `КП_${spec.id}.pdf`, size: '240 КБ' },
          { name: 'Реквизиты_демо.docx', size: '38 КБ' },
        ]
      : [{ name: `Заметка_${spec.id}.pdf`, size: '96 КБ' }],
    contract: contractStages.has(spec.stage)
      ? {
          number: `Д-2026-${spec.id.slice(2)}`,
          date: '12.11.2026',
          status: spec.stage === 'contract' || spec.stage === 'quote' ? 'На согласовании' : 'Подписан',
        }
      : null,
    shipments: parts.map((sum, part) => ({
      id: `ОТ-${7800 + index * 3 + part}`,
      date: part === parts.length - 1 ? '28.11.2026' : '20.11.2026',
      sum,
      status: shipped || part < parts.length - 1 ? 'Отгружено' : 'Готовится',
    })),
  }
}

export const leads: Lead[] = specs.map(buildLead)

export interface TeamRow {
  id: ManagerId
  revenue: number
  margin: number
  leads: number
  load: number
}

export interface ClientRow {
  company: string
  managerId: ManagerId
  revenue: number
  marginPct: number
  last: string
}

export interface Kpi {
  label: string
  value: string
  hint: string
  tone: 'up' | 'down' | 'neutral'
}

export interface Snapshot {
  lede: string
  kpis: Kpi[]
  team: TeamRow[]
  clients: ClientRow[]
  segments: { name: string; value: number }[]
}

const monthTeam: TeamRow[] = [
  { id: 'kol', revenue: 5897600, margin: 1480704, leads: 14, load: 86 },
  { id: 'dun', revenue: 4976100, margin: 1249344, leads: 12, load: 74 },
  { id: 'par', revenue: 4238900, margin: 1064256, leads: 11, load: 81 },
  { id: 'cha', revenue: 3317400, margin: 832896, leads: 10, load: 69 },
]

const quarterTeam: TeamRow[] = [
  { id: 'kol', revenue: 11369600, margin: 2851200, leads: 14, load: 86 },
  { id: 'dun', revenue: 9593100, margin: 2405700, leads: 12, load: 74 },
  { id: 'par', revenue: 8171900, margin: 2049300, leads: 11, load: 81 },
  { id: 'cha', revenue: 6395400, margin: 1603800, leads: 10, load: 69 },
]

function loadLabel(team: TeamRow[]): string {
  const avg = team.reduce((sum, row) => sum + row.load, 0) / team.length
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(avg)}%`
}

function leadsInWork(team: TeamRow[]): number {
  return team.reduce((sum, row) => sum + row.leads, 0)
}

export const snapshot: Record<Period, Snapshot> = {
  month: {
    lede: 'Ноябрь 2026. Компании, звонки и суммы вымышлены — это черновик, не боевая база.',
    kpis: [
      { label: 'Выручка', value: formatMl(18.43), hint: `${formatSignedPct(5.9)} к плану`, tone: 'up' },
      { label: 'Маржа', value: formatMl(4.627, 2), hint: `${formatSignedPct(-1.6)} к плану`, tone: 'down' },
      { label: 'Средний чек', value: formatRub(184300), hint: '100 счетов за месяц', tone: 'neutral' },
      { label: 'Средняя маржа на отгрузку', value: formatRub(48200), hint: '96 отгрузок', tone: 'down' },
      { label: 'Лиды в работе', value: String(leadsInWork(monthTeam)), hint: '12 новых за неделю', tone: 'neutral' },
      { label: 'Загрузка менеджеров', value: loadLabel(monthTeam), hint: 'ориентир 75%', tone: 'up' },
    ],
    team: monthTeam,
    clients: [
      { company: 'ООО «Мок-Подшипник Север»', managerId: 'kol', revenue: 2840000, marginPct: 24, last: '20.11.2026' },
      { company: 'АО «Выдуманный Вал»', managerId: 'dun', revenue: 2150000, marginPct: 22, last: '18.11.2026' },
      { company: 'ООО «Демо-Привод 17»', managerId: 'par', revenue: 1760000, marginPct: 27, last: '27.11.2026' },
      { company: 'ЗАО «Облачный Сепаратор»', managerId: 'cha', revenue: 1420000, marginPct: 19, last: '21.11.2026' },
      { company: 'ООО «Тестовая Опора»', managerId: 'kol', revenue: 980000, marginPct: 25, last: '14.11.2026' },
      { company: 'ИП «Фиктивные Шарики»', managerId: 'dun', revenue: 760000, marginPct: 21, last: '11.11.2026' },
    ],
    segments: [
      { name: 'Новые', value: 22 },
      { name: 'Повторные', value: 61 },
      { name: 'Спящие', value: 17 },
    ],
  },
  quarter: {
    lede: 'IV квартал 2026, факт на 28 ноября. Цифры собраны для черновика и ни к кому не относятся.',
    kpis: [
      { label: 'Выручка', value: formatMl(35.53), hint: 'октябрь и ноябрь', tone: 'up' },
      { label: 'Маржа', value: formatMl(8.91, 2), hint: 'два месяца квартала', tone: 'neutral' },
      { label: 'Средний чек', value: formatRub(179400), hint: 'по закрытым счетам', tone: 'neutral' },
      { label: 'Средняя маржа на отгрузку', value: formatRub(46800), hint: 'октябрь и ноябрь', tone: 'down' },
      { label: 'Лиды в работе', value: String(leadsInWork(quarterTeam)), hint: 'срез на сегодня', tone: 'neutral' },
      { label: 'Загрузка менеджеров', value: loadLabel(quarterTeam), hint: 'ориентир 75%', tone: 'up' },
    ],
    team: quarterTeam,
    clients: [
      { company: 'ООО «Мок-Подшипник Север»', managerId: 'kol', revenue: 5120000, marginPct: 24, last: '20.11.2026' },
      { company: 'АО «Выдуманный Вал»', managerId: 'dun', revenue: 3980000, marginPct: 22, last: '18.11.2026' },
      { company: 'ООО «Демо-Привод 17»', managerId: 'par', revenue: 2740000, marginPct: 26, last: '27.11.2026' },
      { company: 'ЗАО «Облачный Сепаратор»', managerId: 'cha', revenue: 2610000, marginPct: 19, last: '21.11.2026' },
      { company: 'ООО «Учебный Склад-9»', managerId: 'kol', revenue: 2210000, marginPct: 23, last: '02.11.2026' },
      { company: 'АО «Радужный Демо-Вал»', managerId: 'par', revenue: 1640000, marginPct: 20, last: '28.10.2026' },
    ],
    segments: [
      { name: 'Новые', value: 18 },
      { name: 'Повторные', value: 67 },
      { name: 'Спящие', value: 15 },
    ],
  },
}

export const months = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'] as const
export const yearPlan = [12.2, 12.8, 13.4, 13.9, 14.6, 15.0, 15.2, 15.8, 16.1, 16.6, 17.4, 18.0]
export const yearFact: Array<number | null> = [11.6, 13.1, 12.9, 14.2, 14.1, 15.6, 14.8, 16.4, 15.5, 17.1, 18.43, null]
export const yearForecast: Array<number | null> = [null, null, null, null, null, null, null, null, null, null, 18.43, 17.6]

export const yearPlanTotal = yearPlan.reduce((sum, value) => sum + value, 0)
export const yearFactTotal = yearFact.reduce<number>((sum, value) => sum + (value ?? 0), 0)
export const yearGoal = yearFactTotal / yearPlanTotal

export interface FunnelStage {
  name: string
  count: number
}

export const funnels: Record<Period, FunnelStage[]> = {
  month: [
    { name: 'Звонок', count: 640 },
    { name: 'Встреча', count: 286 },
    { name: 'КП', count: 164 },
    { name: 'Счёт', count: 97 },
    { name: 'Отгрузка', count: 54 },
  ],
  quarter: [
    { name: 'Звонок', count: 1680 },
    { name: 'Встреча', count: 742 },
    { name: 'КП', count: 410 },
    { name: 'Счёт', count: 248 },
    { name: 'Отгрузка', count: 131 },
  ],
}

export const meetings: Record<Period, Record<ManagerId, number>> = {
  month: { kol: 86, dun: 74, par: 68, cha: 58 },
  quarter: { kol: 220, dun: 198, par: 176, cha: 148 },
}

for (const period of ['month', 'quarter'] as const) {
  const stages = funnels[period]
  for (let index = 1; index < stages.length; index += 1) {
    if (stages[index]!.count > stages[index - 1]!.count) {
      throw new Error('Воронка должна убывать')
    }
  }
  const held = Object.values(meetings[period]).reduce((sum, value) => sum + value, 0)
  if (held !== stages[1]!.count) {
    throw new Error('Сумма встреч не сходится с воронкой')
  }
}

export interface CallItem {
  id: string
  at: string
  managerId: ManagerId
  phone: string
  duration: string
  direction: 'in' | 'out'
  company: string
  kind: 'new' | 'existing'
  score: number
  summary: string
  next: string
}

export const calls: CallItem[] = [
  {
    id: 'C-881',
    at: '28.11.2026, 09:12',
    managerId: 'kol',
    phone: '+7 900 000-10-21',
    duration: '06:40',
    direction: 'out',
    company: 'ООО «Мок-Подшипник Север»',
    kind: 'existing',
    score: 8.4,
    summary: 'Колядин уточнил остаток DEMO-6204. Клиент действующий и просит 40 штук к среде. Договорились прислать учебный счёт сегодня.',
    next: 'Выставить счёт на 40 шт. DEMO-6204',
  },
  {
    id: 'C-882',
    at: '28.11.2026, 09:41',
    managerId: 'dun',
    phone: '+7 900 000-11-03',
    duration: '03:12',
    direction: 'in',
    company: 'АО «Выдуманный Вал»',
    kind: 'existing',
    score: 7.2,
    summary: 'Входящий по роликам мок-NU209. Клиент сверяет срок. Дунаев не назвал дату склада и пообещал перезвонить после ячейки B-14.',
    next: 'Перезвонить после сверки ячейки B-14',
  },
  {
    id: 'C-883',
    at: '28.11.2026, 10:05',
    managerId: 'par',
    phone: '+7 900 000-12-18',
    duration: '11:02',
    direction: 'out',
    company: 'ООО «Демо-Привод 17»',
    kind: 'new',
    score: 8.8,
    summary: 'Первый контакт. Завода в базе нет. Нужны сальники учебный 45×62, около 100 штук. Паринов квалифицировал запрос как целевой.',
    next: 'Подготовить КП до понедельника',
  },
  {
    id: 'C-884',
    at: '28.11.2026, 10:28',
    managerId: 'cha',
    phone: '+7 900 000-13-44',
    duration: '02:05',
    direction: 'in',
    company: 'ЗАО «Облачный Сепаратор»',
    kind: 'existing',
    score: 6.4,
    summary: 'Короткий входящий: спрашивали статус втулок «Облако-30». Часовских подтвердила, что заказ у поставщика, новую сумму не называли.',
    next: 'Написать в чат, когда поставщик подтвердит приход',
  },
  {
    id: 'C-885',
    at: '28.11.2026, 11:16',
    managerId: 'kol',
    phone: '+7 900 000-14-02',
    duration: '08:21',
    direction: 'in',
    company: 'ООО «Тестовая Опора»',
    kind: 'new',
    score: 7.6,
    summary: 'Новый снабженец ищет опоры демо-UCF206. Бюджет называет ориентировочно, решение не в этом месяце.',
    next: 'Поставить повторный звонок на 4 декабря',
  },
  {
    id: 'C-886',
    at: '27.11.2026, 16:48',
    managerId: 'dun',
    phone: '+7 900 000-15-77',
    duration: '04:33',
    direction: 'out',
    company: 'ИП «Фиктивные Шарики»',
    kind: 'existing',
    score: 8.1,
    summary: 'Напомнили про согласованное КП. Клиент действующий и просит отложить счёт до пятницы.',
    next: 'Отложить счёт до 4 декабря и отметить в карточке',
  },
  {
    id: 'C-887',
    at: '27.11.2026, 15:02',
    managerId: 'par',
    phone: '+7 900 000-16-09',
    duration: '01:48',
    direction: 'in',
    company: 'ООО «Нереальный Конвейер»',
    kind: 'existing',
    score: 5.5,
    summary: 'Клиент недоволен сроком прошлой учебной отгрузки. Разговор скомканный, следующий шаг проговорён слабо.',
    next: 'Старшему менеджеру подключиться и назначить встречу',
  },
  {
    id: 'C-888',
    at: '27.11.2026, 12:20',
    managerId: 'cha',
    phone: '+7 900 000-17-30',
    duration: '07:14',
    direction: 'out',
    company: 'АО «Пример-Механика»',
    kind: 'new',
    score: 9.0,
    summary: 'Холодный исходящий. Интерес к сальникам и роликам, контакт новый. Договорились о встрече на следующей неделе.',
    next: 'Поставить встречу и завести лид',
  },
]

export const callStats: Array<{ id: ManagerId; calls: number; score: number; minutes: number }> = [
  { id: 'kol', calls: 14, score: 8.1, minutes: 186 },
  { id: 'dun', calls: 11, score: 7.4, minutes: 142 },
  { id: 'par', calls: 9, score: 8.6, minutes: 121 },
  { id: 'cha', calls: 12, score: 7.9, minutes: 133 },
]

export type OrderStatus = 'Согласован' | 'В сборке' | 'Отгружен' | 'Ожидает оплату'

export interface OrderItem {
  id: string
  company: string
  managerId: ManagerId
  status: OrderStatus
  sum: number
  date: string
  sku: string
}

export const orders: OrderItem[] = [
  { id: 'З-5101', company: 'ООО «Мок-Подшипник Север»', managerId: 'kol', status: 'Согласован', sum: 842000, date: '28.11.2026', sku: 'DEMO-6204 2RS' },
  { id: 'З-5102', company: 'АО «Выдуманный Вал»', managerId: 'dun', status: 'В сборке', sum: 1260000, date: '27.11.2026', sku: 'мок-NU209' },
  { id: 'З-5103', company: 'ООО «Демо-Привод 17»', managerId: 'par', status: 'Ожидает оплату', sum: 356000, date: '26.11.2026', sku: 'сальник 45×62' },
  { id: 'З-5104', company: 'ЗАО «Облачный Сепаратор»', managerId: 'cha', status: 'Отгружен', sum: 2100000, date: '21.11.2026', sku: 'Облако-30' },
  { id: 'З-5105', company: 'ООО «Тестовая Опора»', managerId: 'kol', status: 'Согласован', sum: 640000, date: '25.11.2026', sku: 'демо-UCF206' },
  { id: 'З-5106', company: 'ООО «Учебный Склад-9»', managerId: 'dun', status: 'В сборке', sum: 980000, date: '24.11.2026', sku: 'втулка Облако-30' },
  { id: 'З-5107', company: 'АО «Радужный Демо-Вал»', managerId: 'par', status: 'Отгружен', sum: 760000, date: '18.11.2026', sku: 'мок-NU209' },
  { id: 'З-5108', company: 'ООО «Песочный Мок»', managerId: 'cha', status: 'Ожидает оплату', sum: 255000, date: '27.11.2026', sku: 'сальник 45×62' },
]

export function statusTone(status: OrderStatus): 'blue' | 'orange' | 'teal' | 'pink' {
  switch (status) {
    case 'Согласован':
      return 'blue'
    case 'В сборке':
      return 'orange'
    case 'Отгружен':
      return 'teal'
    case 'Ожидает оплату':
      return 'pink'
  }
}

export interface StockItem {
  sku: string
  name: string
  qty: number
  reserved: number
  cell: string
}

export const stock: StockItem[] = [
  { sku: 'DEMO-6204', name: 'Подшипник шариковый DEMO-6204 2RS', qty: 240, reserved: 40, cell: 'B-14' },
  { sku: 'МОК-NU209', name: 'Ролик мок-NU209', qty: 86, reserved: 12, cell: 'C-02' },
  { sku: 'УЧ-4562', name: 'Сальник учебный 45×62', qty: 420, reserved: 100, cell: 'A-08' },
  { sku: 'ОБЛ-30', name: 'Втулка «Облако-30»', qty: 18, reserved: 8, cell: 'D-11' },
  { sku: 'ДМО-UCF206', name: 'Опора демо-UCF206', qty: 7, reserved: 6, cell: 'E-03' },
  { sku: 'МОК-6205', name: 'Подшипник мок-6205 ZZ', qty: 0, reserved: 0, cell: 'B-19' },
  { sku: 'УЧ-НК12', name: 'Вкладыш учебный НК-12', qty: 64, reserved: 4, cell: 'A-02' },
  { sku: 'ДМО-СТ18', name: 'Стопорное кольцо «Черновик-18»', qty: 300, reserved: 20, cell: 'F-06' },
]

export function stockState(item: StockItem): 'ok' | 'low' | 'none' {
  if (item.qty <= 0) return 'none'
  if (item.qty - item.reserved < 12) return 'low'
  return 'ok'
}

export interface TaskItem {
  id: string
  title: string
  managerId: ManagerId
  due: string
  done: boolean
  tone: 'today' | 'soon' | 'calm' | 'done'
}

export const tasks: TaskItem[] = [
  { id: 'T-1', title: 'Выставить счёт на DEMO-6204, 40 шт', managerId: 'kol', due: '28.11.2026', done: false, tone: 'today' },
  { id: 'T-2', title: 'Сверить ячейку B-14 по роликам NU209', managerId: 'dun', due: '28.11.2026', done: false, tone: 'today' },
  { id: 'T-3', title: 'Собрать КП для ООО «Демо-Привод 17»', managerId: 'par', due: '01.12.2026', done: false, tone: 'soon' },
  { id: 'T-4', title: 'Повторный звонок в «Тестовую опору»', managerId: 'kol', due: '04.12.2026', done: false, tone: 'calm' },
  { id: 'T-5', title: 'Встреча с АО «Пример-Механика»', managerId: 'cha', due: '02.12.2026', done: false, tone: 'soon' },
  { id: 'T-6', title: 'Разобрать отказ АО «Легенда-Станко»', managerId: 'dun', due: '20.11.2026', done: true, tone: 'done' },
  { id: 'T-7', title: 'Обновить учебный остаток сальников', managerId: 'par', due: '03.12.2026', done: false, tone: 'calm' },
  { id: 'T-8', title: 'Закрыть отгрузку ОТ-7812 в карточке', managerId: 'cha', due: '28.11.2026', done: false, tone: 'today' },
]

export interface ChatMessage {
  id: string
  managerId: ManagerId
  text: string
  at: string
}

export const messages: ChatMessage[] = [
  { id: 'M-1', managerId: 'kol', text: 'Коллеги, это черновик чата. Боевая переписка сюда не приходит.', at: '09:18' },
  { id: 'M-2', managerId: 'dun', text: 'Принял. По «Выдуманному валу» КП ушло вчера, ждут счёт на ролики.', at: '09:22' },
  { id: 'M-3', managerId: 'par', text: '«Демо-Привод 17» — новый завод. Сальники, около ста штук. КП соберу до понедельника.', at: '09:31' },
  { id: 'M-4', managerId: 'cha', text: 'Склад написал: DEMO-6204, сорок штук лежат в B-14. Остаток учебный.', at: '09:44' },
  { id: 'M-5', managerId: 'kol', text: 'Часовских, по втулкам «Облако-30» напиши, как поставщик подтвердит приход.', at: '10:02' },
  { id: 'M-6', managerId: 'cha', text: 'Хорошо, отмечу в карточке, как только будет строка в приходе.', at: '10:06' },
]

export interface Notice {
  id: string
  title: string
  text: string
  to: string
  time: string
}

export const notices: Notice[] = [
  {
    id: 'N-1',
    title: 'Отгрузка закрыта',
    text: 'Дунаев отметил учебную отгрузку по ООО «Мок-Подшипник Север».',
    to: '/leads?lead=L-2401',
    time: '12 мин',
  },
  {
    id: 'N-2',
    title: 'Звонок Tele2',
    text: 'В журнале новый входящий +7 900 000-11-03. Разбор уже на месте.',
    to: '/calls',
    time: '34 мин',
  },
  {
    id: 'N-3',
    title: 'План ноября',
    text: 'Факт 18,4 млн ₽ при плане 17,4 млн ₽. Цифры демонстрационные.',
    to: '/dashboard',
    time: 'сегодня',
  },
]
