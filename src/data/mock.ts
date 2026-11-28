export const managers = [
  { id: 'kol', name: 'Колядин', full: 'Алексей Колядин', role: 'Старший менеджер', initials: 'АК' },
  { id: 'dun', name: 'Дунаев', full: 'Виктор Дунаев', role: 'Менеджер', initials: 'ВД' },
  { id: 'par', name: 'Паринов', full: 'Сергей Паринов', role: 'Менеджер', initials: 'СП' },
  { id: 'cha', name: 'Часовских', full: 'Марина Часовских', role: 'Менеджер', initials: 'МЧ' },
] as const

export type ManagerId = (typeof managers)[number]['id']

export const managerTone: Record<ManagerId, { bg: string; fg: string }> = {
  kol: { bg: '#d9e7f8', fg: '#1a4e86' },
  dun: { bg: '#d7f3ec', fg: '#0d6a5c' },
  par: { bg: '#fde7d4', fg: '#8a4c12' },
  cha: { bg: '#f8e1e7', fg: '#8a3d50' },
}

export function managerById(id: ManagerId) {
  const manager = managers.find((item) => item.id === id)
  if (!manager) throw new Error(`Нет менеджера ${id}`)
  return manager
}

export const profile = {
  id: 'kol' as ManagerId,
  name: 'Колядин',
  full: 'Алексей Колядин',
  role: 'Старший менеджер',
  email: 'a.kolyadin@demo.crm',
  phone: '+7 900 000-01-01',
  initials: 'АК',
}

export const stages = [
  { id: 'call', title: 'Звонок' },
  { id: 'meet', title: 'Встреча' },
  { id: 'quote', title: 'КП' },
  { id: 'invoice', title: 'Счёт' },
  { id: 'ship', title: 'Отгрузка' },
] as const

export type StageId = (typeof stages)[number]['id']

export interface Deal {
  id: string
  company: string
  managerId: ManagerId
  sum: number
  stage: StageId
  shipmentsPlus: number
  product: string
  contact: string
  phone: string
  next: string
  note: string
  coExecutorIds: ManagerId[]
  createdAt: string
  lastActivityAt: string
  park?: 'tender' | 'later' | null
}

export const deals: Deal[] = [
  { id: 'L-2401', company: 'ООО «Мок-Подшипник Север»', managerId: 'kol', coExecutorIds: ['cha', 'dun'], sum: 842000, stage: 'call', shipmentsPlus: 1, product: 'DEMO-6204 2RS, 40 шт', contact: 'Иван Моков', phone: '+7 900 000-10-21', next: 'Выставить учебный счёт сегодня', note: 'Действующий клиент, срок — среда.', createdAt: '2026-11-16', lastActivityAt: '2026-11-28T11:16' },
  { id: 'L-2402', company: 'АО «Выдуманный Вал»', managerId: 'dun', coExecutorIds: ['kol'], sum: 1260000, stage: 'call', shipmentsPlus: 0, product: 'Ролик мок-NU209, 12 шт', contact: 'Ольга Демова', phone: '+7 900 000-11-03', next: 'Сверить ячейку B-14 и перезвонить', note: 'Ждут дату склада, цифры вымышлены.', createdAt: '2026-11-18', lastActivityAt: '2026-11-28T09:20' },
  { id: 'L-2403', company: 'ООО «Демо-Привод 17»', managerId: 'par', coExecutorIds: ['cha'], sum: 356000, stage: 'call', shipmentsPlus: 0, product: 'Сальник учебный 45×62, 100 шт', contact: 'Пётр Выдумкин', phone: '+7 900 000-12-18', next: 'Подготовить КП до понедельника', note: 'Новый завод, в базе его не было.', createdAt: '2026-11-21', lastActivityAt: '2026-11-28T10:05' },
  { id: 'L-2413', company: 'ООО «Тихий Редуктор»', managerId: 'kol', coExecutorIds: ['par'], sum: 640000, stage: 'call', shipmentsPlus: 0, product: 'DEMO-6205 2RS, 18 шт', contact: 'Кирилл Тихий', phone: '+7 900 000-23-14', next: 'Первый звонок в понедельник', note: 'Заявка с сайта, цифры учебные.', createdAt: '2026-11-26', lastActivityAt: '2026-11-28T09:40' },
  { id: 'L-2407', company: 'ООО «Нереальный Конвейер»', managerId: 'par', coExecutorIds: ['kol', 'dun'], sum: 1540000, stage: 'meet', shipmentsPlus: 1, product: 'Ролик мок-NU209, 24 шт', contact: 'Светлана Образцова', phone: '+7 900 000-16-09', next: 'Подключить старшего к следующей встрече', note: 'Недовольны прошлым учебным сроком.', createdAt: '2026-11-10', lastActivityAt: '2026-11-28T09:41' },
  { id: 'L-2408', company: 'АО «Пример-Механика»', managerId: 'cha', coExecutorIds: ['par'], sum: 920000, stage: 'meet', shipmentsPlus: 0, product: 'Сальник учебный 45×62, 60 шт', contact: 'Никита Черновиков', phone: '+7 900 000-17-30', next: 'Встреча на следующей неделе', note: 'Холодный контакт, интерес есть.', createdAt: '2026-11-22', lastActivityAt: '2026-11-27T15:00' },
  { id: 'L-2415', company: 'ООО «Полевой Подшипник»', managerId: 'dun', coExecutorIds: ['kol'], sum: 410000, stage: 'meet', shipmentsPlus: 0, product: 'Сальник учебный 50×70, 40 шт', contact: 'Роман Полевой', phone: '+7 900 000-25-19', next: 'Выезд на следующей неделе', note: 'Хозяйство под Воронежем, всё вымышлено.', createdAt: '2026-11-20', lastActivityAt: '2026-11-27T13:05' },
  { id: 'L-2425', company: 'ООО «Тестовая Опора»', managerId: 'dun', coExecutorIds: ['cha'], sum: 890000, stage: 'quote', shipmentsPlus: 1, product: 'Втулка «Облако-30», 12 шт', contact: 'Алина Фиктивная', phone: '+7 900 000-14-02', next: 'Согласовать КП внутри их снабжения', note: 'Бюджет называют ориентиром.', createdAt: '2026-11-14', lastActivityAt: '2026-11-26T12:20' },
  { id: 'L-2426', company: 'ИП «Фиктивные Шарики»', managerId: 'kol', coExecutorIds: ['par'], sum: 1340000, stage: 'quote', shipmentsPlus: 0, product: 'DEMO-6204 2RS, 50 шт', contact: 'Глеб Тестов', phone: '+7 900 000-15-77', next: 'Отложить счёт до 4 декабря', note: 'КП уже согласовано устно.', createdAt: '2026-11-08', lastActivityAt: '2026-11-26T16:30' },
  { id: 'L-2414', company: 'АО «Северный Шкив»', managerId: 'cha', coExecutorIds: ['dun'], sum: 980000, stage: 'quote', shipmentsPlus: 0, product: 'Ролик мок-NU210, 8 шт', contact: 'Елена Северная', phone: '+7 900 000-24-55', next: 'Ждут правки в КП', note: 'Сравнивают с учебным аналогом.', createdAt: '2026-11-12', lastActivityAt: '2026-11-25T16:10' },
  { id: 'L-2409', company: 'ООО «Учебный Склад-9»', managerId: 'kol', coExecutorIds: ['dun', 'cha'], sum: 3100000, stage: 'invoice', shipmentsPlus: 2, product: 'Втулка «Облако-30», 20 шт', contact: 'Мария Условная', phone: '+7 900 000-18-11', next: 'Дождаться подписи на договоре Д-2026-2409', note: 'Договор на согласовании.', createdAt: '2026-11-05', lastActivityAt: '2026-11-27T18:00' },
  { id: 'L-2410', company: 'ООО «Сказка о Подшипнике»', managerId: 'dun', coExecutorIds: ['kol'], sum: 470000, stage: 'invoice', shipmentsPlus: 1, product: 'DEMO-6204 2RS, 16 шт', contact: 'Иван Моков', phone: '+7 900 000-19-04', next: 'Отправить счёт повторно', note: 'Первое письмо ушло в учебный ящик.', createdAt: '2026-11-19', lastActivityAt: '2026-11-25T11:00' },
  { id: 'L-2411', company: 'АО «Радужный Демо-Вал»', managerId: 'par', coExecutorIds: ['cha'], sum: 760000, stage: 'ship', shipmentsPlus: 3, product: 'Ролик мок-NU209, 10 шт', contact: 'Ольга Демова', phone: '+7 900 000-20-15', next: 'Закрыть три дополнительные отгрузки', note: 'Основная партия уже уехала.', createdAt: '2026-10-28', lastActivityAt: '2026-11-24T14:40' },
  { id: 'L-2412', company: 'ООО «Песочный Мок»', managerId: 'cha', coExecutorIds: ['par', 'dun'], sum: 255000, stage: 'ship', shipmentsPlus: 1, product: 'Сальник учебный 45×62, 30 шт', contact: 'Пётр Выдумкин', phone: '+7 900 000-21-08', next: 'Подтвердить получение', note: 'Клиент просил пометку «демо».', createdAt: '2026-11-03', lastActivityAt: '2026-11-22T10:15' },
  { id: 'L-2420', company: 'ООО «Черновик Маш»', managerId: 'cha', coExecutorIds: ['kol'], sum: 1120000, stage: 'ship', shipmentsPlus: 1, product: 'Втулка «Облако-30», 6 шт', contact: 'Светлана Образцова', phone: '+7 900 000-22-40', next: 'Ждать строку в учебном приходе', note: 'Поставщик ещё не подтвердил.', createdAt: '2026-11-11', lastActivityAt: '2026-11-21T09:00' },
]

export type RangeKey = 'd7' | 'd30' | 'd90'

export interface BarPoint {
  label: string
  value: number
  hatch?: boolean
}

export interface RangeSnapshot {
  label: string
  leads: number
  working: number
  closed: number
  waiting: number
  trends: { leads: string; working: string; closed: string; waiting: string }
  conv: number
  bars: BarPoint[]
}

export const ranges: Record<RangeKey, RangeSnapshot> = {
  d7: {
    label: '7 дней',
    leads: 18,
    working: 11,
    closed: 4,
    waiting: 3,
    trends: { leads: '+3 к прошлой неделе', working: '+1', closed: '+2', waiting: '−1' },
    conv: 0.22,
    bars: [
      { label: 'пн', value: 12 },
      { label: 'вт', value: 18 },
      { label: 'ср', value: 15 },
      { label: 'чт', value: 21 },
      { label: 'пт', value: 17 },
      { label: 'сб', value: 19 },
      { label: 'вс', value: 8, hatch: true },
    ],
  },
  d30: {
    label: '30 дней',
    leads: 47,
    working: 28,
    closed: 12,
    waiting: 7,
    trends: { leads: '+8 к октябрю', working: '+4', closed: '+3', waiting: '+1' },
    conv: 0.31,
    bars: [
      { label: '1–7', value: 64 },
      { label: '8–14', value: 71 },
      { label: '15–21', value: 58 },
      { label: '22–28', value: 80 },
      { label: 'прогноз', value: 36, hatch: true },
    ],
  },
  d90: {
    label: '90 дней',
    leads: 126,
    working: 54,
    closed: 41,
    waiting: 15,
    trends: { leads: '+14% к лету', working: '+6', closed: '+9', waiting: '−2' },
    conv: 0.38,
    bars: [
      { label: 'сен', value: 88 },
      { label: 'окт', value: 104 },
      { label: 'ноя', value: 116 },
      { label: 'дек', value: 48, hatch: true },
    ],
  },
}

export interface Activity {
  id: string
  title: string
  source: string
  status: 'done' | 'review' | 'plan' | 'risk'
  time: string
  dealId: string
}

export const activity: Activity[] = [
  { id: 'a1', dealId: 'L-2401', title: 'Счёт по DEMO-6204 отмечен к отправке', source: 'Колядин', status: 'plan', time: '11:16' },
  { id: 'a2', dealId: 'L-2401', title: 'Разбор звонка Tele2 готов', source: 'Tele2', status: 'review', time: '10:44' },
  { id: 'a3', dealId: 'L-2403', title: 'КП для «Демо-Привод 17» собрано', source: 'Паринов', status: 'done', time: '10:05' },
  { id: 'a4', dealId: 'L-2407', title: 'Клиент недоволен сроком роликов', source: 'Паринов', status: 'risk', time: '09:41' },
  { id: 'a5', dealId: 'L-2402', title: 'Ячейка B-14 сверена, 40 шт на месте', source: 'Часовских', status: 'done', time: '09:20' },
  { id: 'a6', dealId: 'L-2409', title: 'Договор Д-2026-2409 ждёт подпись', source: 'Колядин', status: 'plan', time: 'вчера' },
]

export const statusText: Record<Activity['status'], string> = {
  done: 'Готово',
  review: 'Нужен разбор',
  plan: 'В плане',
  risk: 'Риск',
}

export interface AnalyzedCall {
  id: string
  at: string
  day: string
  company: string
  managerId: ManagerId
  phone: string
  duration: string
  direction: 'in' | 'out'
  kind: 'new' | 'existing'
  score: number
  sentiment: 'good' | 'neutral' | 'risk'
  summary: string
  next: string
  missed?: boolean
}

export const calls: AnalyzedCall[] = [
  { id: 'C-881', at: '09:12', day: '28.11', company: 'ООО «Мок-Подшипник Север»', managerId: 'kol', phone: '+7 900 000-10-21', duration: '06:40', direction: 'out', kind: 'existing', score: 8.4, sentiment: 'good', summary: 'Уточнили остаток DEMO-6204. Клиент действующий, просит 40 штук к среде.', next: 'Выставить счёт сегодня' },
  { id: 'C-882', at: '09:41', day: '28.11', company: 'АО «Выдуманный Вал»', managerId: 'dun', phone: '+7 900 000-11-03', duration: '03:12', direction: 'in', kind: 'existing', score: 7.2, sentiment: 'neutral', summary: 'Сверяют срок по роликам мок-NU209. Точную дату склада не назвали.', next: 'Перезвонить после ячейки B-14' },
  { id: 'C-883', at: '10:05', day: '28.11', company: 'ООО «Демо-Привод 17»', managerId: 'par', phone: '+7 900 000-12-18', duration: '11:02', direction: 'out', kind: 'new', score: 8.8, sentiment: 'good', summary: 'Первый контакт. Нужны учебные сальники, около 100 штук. Запрос целевой.', next: 'КП до понедельника' },
  { id: 'C-884', at: '10:28', day: '28.11', company: 'ЗАО «Облачный Сепаратор»', managerId: 'cha', phone: '+7 900 000-13-44', duration: '02:05', direction: 'in', kind: 'existing', score: 6.4, sentiment: 'neutral', summary: 'Спросили статус втулок «Облако-30». Новую сумму не называли.', next: 'Написать, когда поставщик подтвердит' },
  { id: 'C-887', at: '15:02', day: '27.11', company: 'ООО «Нереальный Конвейер»', managerId: 'par', phone: '+7 900 000-16-09', duration: '01:48', direction: 'in', kind: 'existing', score: 5.5, sentiment: 'risk', summary: 'Недовольны сроком прошлой отгрузки. Следующий шаг проговорён слабо.', next: 'Назначить встречу со старшим' },
  { id: 'C-880', at: '08:16', day: '28.11', company: 'ИП «Образец Деталь»', managerId: 'dun', phone: '+7 900 000-30-02', duration: '00:12', direction: 'in', kind: 'new', score: 0, sentiment: 'risk', summary: 'Пропущенный входящий. В демо-разборе карточку ещё не открывали.', next: 'Перезвонить сегодня', missed: true },
]

export const callBars: BarPoint[] = [
  { label: 'пн', value: 9 },
  { label: 'вт', value: 14 },
  { label: 'ср', value: 11 },
  { label: 'чт', value: 16 },
  { label: 'пт', value: 12 },
  { label: 'сб', value: 8 },
  { label: 'вс', value: 4, hatch: true },
]

export const objections = [
  { name: 'Срок поставки', value: 28 },
  { name: 'Цена', value: 21 },
  { name: 'Аналог уже стоит', value: 14 },
  { name: 'Отсрочка платежа', value: 9 },
  { name: 'Нет на складе', value: 7 },
]

export const sentimentText = {
  good: 'Позитивный',
  neutral: 'Нейтральный',
  risk: 'Риск',
} as const

export interface CalEvent {
  id: string
  date: string
  time: string
  title: string
  kind: 'call' | 'meet'
  managerId: ManagerId
}

export const calendarEvents: CalEvent[] = [
  { id: 'e1', date: '2026-11-24', time: '11:00', title: 'Встреча · АО «Пример-Механика»', kind: 'meet', managerId: 'cha' },
  { id: 'e2', date: '2026-11-26', time: '16:30', title: 'Звонок · ИП «Фиктивные Шарики»', kind: 'call', managerId: 'kol' },
  { id: 'e3', date: '2026-11-28', time: '15:40', title: 'Звонок · ООО «Мок-Подшипник Север»', kind: 'call', managerId: 'kol' },
  { id: 'e4', date: '2026-11-28', time: '17:10', title: 'Встреча · ООО «Демо-Привод 17»', kind: 'meet', managerId: 'par' },
  { id: 'e5', date: '2026-12-02', time: '10:00', title: 'Встреча · АО «Пример-Механика»', kind: 'meet', managerId: 'cha' },
  { id: 'e6', date: '2026-12-04', time: '12:20', title: 'Повторный звонок · ООО «Тестовая Опора»', kind: 'call', managerId: 'kol' },
  { id: 'e7', date: '2026-10-29', time: '09:30', title: 'Звонок · ЗАО «Облачный Сепаратор»', kind: 'call', managerId: 'cha' },
]

export const nextCall = {
  company: 'ООО «Мок-Подшипник Север»',
  when: 'сегодня, 15:40',
  note: 'Уточнить счёт на DEMO-6204, 40 штук.',
}

export const teamFocus: Array<{ id: ManagerId; deal: string; status: string; tone: 'blue' | 'orange' | 'teal' | 'pink' }> = [
  { id: 'kol', deal: 'Мок-Подшипник Север', status: 'В работе', tone: 'blue' },
  { id: 'dun', deal: 'Выдуманный Вал', status: 'Ждёт клиента', tone: 'orange' },
  { id: 'par', deal: 'Демо-Привод 17', status: 'Новый', tone: 'teal' },
  { id: 'cha', deal: 'Облачный Сепаратор', status: 'Риск', tone: 'pink' },
]

export type NoticeKind = 'lead' | 'missed' | 'task' | 'analysis'

export interface Notice {
  id: string
  kind: NoticeKind
  title: string
  text: string
  time: string
  group: 'today' | 'earlier'
  read: boolean
  to: string
}

export const notices: Notice[] = [
  { id: 'n1', kind: 'lead', title: 'Новый лид', text: 'ООО «Песочный Мок» просит сальники. Карточка учебная.', time: '12 мин', group: 'today', read: false, to: '/tasks?deal=L-2412' },
  { id: 'n2', kind: 'missed', title: 'Пропущенный звонок', text: 'Tele2 · +7 900 000-30-02, ИП «Образец Деталь».', time: '34 мин', group: 'today', read: false, to: '/analysis' },
  { id: 'n3', kind: 'task', title: 'Задача на сегодня', text: 'Выставить счёт на DEMO-6204, 40 шт.', time: 'час назад', group: 'today', read: false, to: '/tasks?deal=L-2401' },
  { id: 'n4', kind: 'analysis', title: 'Разбор готов', text: 'Звонок в «Нереальный Конвейер», оценка 5,5. Есть риск.', time: 'вчера', group: 'earlier', read: false, to: '/analysis' },
  { id: 'n5', kind: 'lead', title: 'Лид без движения', text: 'АО «Выдуманный Вал» всё ещё на этапе «Звонок».', time: 'вчера', group: 'earlier', read: true, to: '/tasks?deal=L-2402' },
]

export interface AttentionItem {
  title: string
  meta: string
  to: string
}

export function attentionItems(openCallDeals: Array<{ id: string; company: string }>): AttentionItem[] {
  const items: AttentionItem[] = []
  for (const call of calls) {
    if (call.missed) items.push({ title: `Пропущенный звонок · ${call.company}`, meta: 'нужен перезвон', to: '/analysis' })
    else if (call.score > 0 && call.score < 6.5) items.push({ title: `Слабый разбор · ${call.company}`, meta: `оценка ${call.score}`, to: '/analysis' })
  }
  for (const deal of openCallDeals) {
    items.push({ title: deal.company, meta: 'нужен звонок', to: `/tasks?deal=${deal.id}` })
  }
  items.push({ title: 'Звонок в 15:40 · Мок-Подшипник Север', meta: 'календарь', to: '/calendar' })
  return items
}
