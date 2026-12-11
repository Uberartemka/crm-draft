import { activity, calendarEvents, calls, managers, type AnalyzedCall, type Deal, type ManagerId } from './mock.ts'
import { stockRow, type StockItem } from './warehouse.ts'

// Historical demo shipment terms: customer slot in the six-client demo workspace,
// actual unit selling price and unit cost in the shipment document.
const terms: Record<string, [number, number, number | null]> = {
  'LT-120': [0, 6200, 4250],
  'LT-045': [1, 8100, 5620],
  'LT-210': [2, 3890, 2480],
  'LT-032': [0, 2750, 1720],
  'TL-160': [5, 13800, 9150],
  'TL-270': [1, 7200, 4660],
  'TL-042': [3, 4800, 3100],
  'TL-018': [4, 720, 470],
  'ST-140': [2, 14900, 11500],
  'ST-048': [5, 1580, 1020],
  'ST-065': [4, 18900, 14450],
  'ST-024': [0, 480, null],
  'PK-060': [4, 2400, 1600],
  'PK-110': [1, 8400, 5340],
  'PK-030': [5, 5770, 4020],
  'PK-012': [3, 590, null],
}
const priorShipments = [3, 0, 1, 2, 4, 0]
export interface Sale {
  id: string
  date: string
  customer: Deal
  sku: string
  product: string
  brand: string
  qty: number
  price: number
  cost: number | null
  revenue: number
  profit: number | null
  ordinal: number
}
export function shipmentJournal(stock: StockItem[], portfolio: Deal[]): Sale[] {
  const rows: Sale[] = []
  for (const item of stock) {
    const term = terms[item.sku]
    if (!term) continue
    const [buyer, price, cost] = term
    const customer = portfolio[buyer]
    if (!customer) continue
    item.movements.forEach((move, index) => {
      if (move >= 0) return
      const qty = -move,
        date = '2026-11-' + (23 + index)
      rows.push({
        id: 'ДО-' + date.slice(-2) + '-' + item.sku,
        date,
        customer,
        sku: item.sku,
        product: item.name,
        brand: item.brand,
        qty,
        price,
        cost,
        revenue: qty * price,
        profit: cost == null ? null : qty * (price - cost),
        ordinal: 0,
      })
    })
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  const counts = new Map(portfolio.map((deal, i) => [deal.id, priorShipments[i] ?? 0]))
  for (const row of rows) {
    row.ordinal = (counts.get(row.customer.id) ?? 0) + 1
    counts.set(row.customer.id, row.ordinal)
  }
  return rows
}

export function salesSummary(rows: Sale[]) {
  const covered = rows.filter((r) => r.profit != null)
  const revenue = rows.reduce((n, r) => n + r.revenue, 0)
  const coveredRevenue = covered.reduce((n, r) => n + r.revenue, 0)
  const profit = covered.length ? covered.reduce((n, r) => n + r.profit!, 0) : null
  return {
    revenue,
    profit,
    covered: covered.length,
    count: rows.length,
    margin: coveredRevenue && profit != null ? (100 * profit) / coveredRevenue : null,
    newMoney: rows.reduce((n, r) => n + (r.ordinal <= 3 ? r.revenue : 0), 0),
  }
}
export function salesGroups(rows: Sale[], by: 'brand' | 'customer') {
  const groups = new Map<string, Sale[]>()
  for (const row of rows) {
    const key = by === 'brand' ? row.brand : row.customer.id
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(row)
  }
  return [...groups]
    .map(([key, lines]) => ({
      key,
      label: by === 'brand' ? key : lines[0]!.customer.company,
      lines,
      ...salesSummary(lines),
    }))
    .sort((a, b) => b.revenue - a.revenue || a.label.localeCompare(b.label, 'ru'))
}
export type SalesGroup = ReturnType<typeof salesGroups>[number]

export function repeatOffer(stock: StockItem[], sales: Sale[]) {
  type Offer = { sale: Sale; available: number; quantity: number; value: number; age: number }
  let best: Offer | null = null
  const bySku = new Map(stock.map((item) => [item.sku, stockRow(item, 'available', 180)]))
  // Use each customer's latest purchase of the same SKU. The reserve may include any lot.
  const seen = new Set<string>()
  for (const sale of [...sales].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))) {
    const key = sale.customer.id + '/' + sale.sku
    if (seen.has(key)) continue
    seen.add(key)
    const item = bySku.get(sale.sku)
    if (!item || item.age == null) continue
    const available = Math.min(item.available, Math.max(0, item.aged - item.reserved))
    const quantity = Math.min(available, sale.qty),
      value = quantity * sale.price
    if (quantity > 0 && (!best || value > best.value)) best = { sale, available, quantity, value, age: item.age }
  }
  return best
}

const coaching = {
  next: {
    label: 'Закрепить следующий шаг',
    action: 'В конце разговора договориться, кто и когда вернётся с ответом.',
  },
  terms: {
    label: 'Уточнить условия покупки',
    action: 'До предложения уточнить объём, допустимую цену и сроки клиента.',
  },
  date: {
    label: 'Подтвердить срок',
    action: 'Назвать проверенный срок или сразу согласовать время обратного звонка.',
  },
} as const
const reviewFindings: Record<string, keyof typeof coaching> = {
  'C-882': 'date',
  'C-884': 'date',
  'C-887': 'next',
  'C-888': 'next',
  'C-889': 'terms',
  'C-890': 'terms',
}
export function callMetrics(journal: AnalyzedCall[]) {
  const reviewed = journal.filter((c) => !c.missed && Number.isFinite(c.score))
  const themes = new Map<keyof typeof coaching, AnalyzedCall[]>()
  for (const call of reviewed) {
    const topic = reviewFindings[call.id]
    if (!topic) continue
    if (!themes.has(topic)) themes.set(topic, [])
    themes.get(topic)!.push(call)
  }
  const top = [...themes].sort(
    (a, b) =>
      b[1].length - a[1].length || Math.min(...a[1].map((c) => c.score)) - Math.min(...b[1].map((c) => c.score)),
  )[0]
  return {
    reviewed,
    missed: journal.filter((c) => c.missed).length,
    score: reviewed.length ? reviewed.reduce((n, c) => n + c.score, 0) / reviewed.length : null,
    growth: top ? { ...coaching[top[0]], calls: top[1] } : null,
  }
}
export const callDate = (c: AnalyzedCall) => '2026-' + c.day.slice(3, 5) + '-' + c.day.slice(0, 2)
export function personalCalls(id: ManagerId, portfolio: Deal[], workspace: string, start: string, end: string) {
  const ids = new Set(portfolio.map((d) => d.id))
  return calls.filter(
    (c) =>
      c.managerId === id &&
      callDate(c) >= start &&
      callDate(c) <= end &&
      (c.leadId ? ids.has(c.leadId) : workspace === 'sever'),
  )
}

export interface FeedEvent {
  id: string
  date: string
  time: string
  kind: 'call' | 'sale' | 'note' | 'meeting'
  title: string
  customer: string
  leadId?: string
  call?: AnalyzedCall
  sale?: Sale
  detail?: string
}
export function personalFeed(
  manager: ManagerId,
  portfolio: Deal[],
  sales: Sale[],
  journal: AnalyzedCall[],
  start: string,
  end: string,
): FeedEvent[] {
  const events: FeedEvent[] = [
    ...sales.map((s) => ({
      id: s.id,
      date: s.date,
      time: '',
      kind: 'sale' as const,
      title: 'Проведена отгрузка',
      customer: s.customer.company,
      leadId: s.customer.id,
      sale: s,
    })),
    ...journal.map((c) => ({
      id: c.id,
      date: callDate(c),
      time: c.at,
      kind: 'call' as const,
      title: c.missed ? 'Пропущен звонок' : 'Разобран звонок',
      customer: c.company,
      leadId: c.leadId,
      call: c,
    })),
  ]
  for (const event of calendarEvents) {
    if (event.managerId !== manager || event.kind !== 'meet') continue
    const deal = portfolio.find((d) => (event.leadId ? d.id === event.leadId : event.title.includes(d.company)))
    if (deal)
      events.push({
        id: event.id,
        date: event.date,
        time: event.time,
        kind: 'meeting',
        title: 'Встреча в календаре',
        customer: deal.company,
        leadId: deal.id,
        detail: event.description || event.title,
      })
  }
  const author = managers.find((m) => m.id === manager)!.name
  for (const event of activity) {
    const deal = portfolio.find((d) => d.id === event.dealId)
    if (event.source !== author || !deal) continue
    const yesterday = event.time === 'вчера'
    events.push({
      id: event.id,
      date: yesterday ? '2026-11-27' : '2026-11-28',
      time: yesterday ? '' : event.time,
      kind: 'note',
      title: event.title,
      customer: deal.company,
      leadId: deal.id,
      detail: 'Запись в ленте клиента',
    })
  }
  return events
    .filter((e) => e.date >= start && e.date <= end)
    .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time) || a.id.localeCompare(b.id))
}
