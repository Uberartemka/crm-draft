import type { ManagerId } from './mock'

export type SalesPeriod = 'week' | 'month' | 'quarter' | 'year'

export interface SalesPoint {
  label: string
  fact: number
  plan: number
  tip?: string
}

export interface SalesSlice {
  id: SalesPeriod
  title: string
  deals: number
  points: SalesPoint[]
}

export const salesPeriods: Array<{ id: SalesPeriod; title: string }> = [
  { id: 'week', title: 'Неделя' },
  { id: 'month', title: 'Месяц' },
  { id: 'quarter', title: 'Квартал' },
  { id: 'year', title: 'Год' },
]

export const salesSlices: Record<SalesPeriod, SalesSlice> = {
  week: {
    id: 'week',
    title: 'Неделя',
    deals: 11,
    points: [
      { label: 'пн', fact: 186000, plan: 200000 },
      { label: 'вт', fact: 242000, plan: 210000 },
      { label: 'ср', fact: 198000, plan: 210000 },
      { label: 'чт', fact: 310000, plan: 250000 },
      { label: 'пт', fact: 276000, plan: 250000 },
      { label: 'сб', fact: 94000, plan: 110000 },
      { label: 'вс', fact: 72000, plan: 80000 },
    ],
  },
  month: {
    id: 'month',
    title: 'Месяц',
    deals: 36,
    points: [],
  },
  quarter: {
    id: 'quarter',
    title: 'Квартал',
    deals: 98,
    points: [
      { label: 'сен', fact: 3400000, plan: 3600000 },
      { label: 'окт', fact: 3860000, plan: 3800000 },
      { label: 'ноя', fact: 4200000, plan: 4000000 },
    ],
  },
  year: {
    id: 'year',
    title: 'Год',
    deals: 312,
    points: [
      { label: 'янв', fact: 2100000, plan: 2400000 },
      { label: 'фев', fact: 2300000, plan: 2400000 },
      { label: 'мар', fact: 2680000, plan: 2600000 },
      { label: 'апр', fact: 2540000, plan: 2700000 },
      { label: 'май', fact: 2910000, plan: 2800000 },
      { label: 'июн', fact: 3050000, plan: 2900000 },
      { label: 'июл', fact: 2480000, plan: 2700000 },
      { label: 'авг', fact: 2720000, plan: 2800000 },
      { label: 'сен', fact: 3400000, plan: 3600000 },
      { label: 'окт', fact: 3860000, plan: 3800000 },
      { label: 'ноя', fact: 4200000, plan: 4000000 },
      { label: 'дек', fact: 3100000, plan: 3400000 },
    ],
  },
}

const categoryMix = [
  { name: 'Производство', fact: 0.3, plan: 0.262 },
  { name: 'СХП', fact: 0.2, plan: 0.214 },
  { name: 'Маслозавод', fact: 0.15, plan: 0.167 },
  { name: 'Торгующий', fact: 0.14, plan: 0.131 },
  { name: 'OEM', fact: 0.12, plan: 0.124 },
  { name: 'Сервис', fact: 0.09, plan: 0.102 },
]

const managerMix: Array<{ id: ManagerId; fact: number; plan: number; deals: number }> = [
  { id: 'kol', fact: 0.34, plan: 0.3, deals: 0.31 },
  { id: 'dun', fact: 0.27, plan: 0.28, deals: 0.26 },
  { id: 'par', fact: 0.23, plan: 0.24, deals: 0.24 },
  { id: 'cha', fact: 0.16, plan: 0.18, deals: 0.19 },
]

const monthWeeks = [
  { start: 1, fact: 980_000, plan: 1_000_000 },
  { start: 8, fact: 1_120_000, plan: 1_050_000 },
  { start: 15, fact: 860_000, plan: 1_050_000 },
  { start: 22, fact: 1_240_000, plan: 1_100_000 },
]

function buildMonthDays(): SalesPoint[] {
  const points: SalesPoint[] = []
  monthWeeks.forEach((week, weekIndex) => {
    const factWeights: number[] = []
    const planWeights: number[] = []
    for (let day = 0; day < 7; day += 1) {
      const date = new Date(Date.UTC(2026, 10, week.start + day))
      const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6 ? 0.45 : 1
      factWeights.push((0.62 + unit(80 + weekIndex * 17 + day * 3) * 0.7) * weekend)
      planWeights.push(0.85 + unit(240 + weekIndex * 17 + day * 5) * 0.25)
    }
    const facts = spread(factWeights, week.fact)
    const plans = spread(planWeights, week.plan)
    facts.forEach((fact, day) => {
      const date = new Date(Date.UTC(2026, 10, week.start + day))
      const index = points.length
      const short = `${pad2(date.getUTCDate())}.${pad2(date.getUTCMonth() + 1)}`
      points.push({
        label: index % 3 === 0 || index === 27 ? String(date.getUTCDate()) : '',
        tip: `${short}.2026`,
        fact,
        plan: plans[day] ?? 0,
      })
    })
  })
  return points
}

salesSlices.month.points = buildMonthDays()

export function seriesTotal(points: SalesPoint[], key: 'fact' | 'plan'): number {
  return points.reduce((sum, point) => sum + point[key], 0)
}

export function planPercent(fact: number, plan: number): number {
  if (plan <= 0) return 0
  return Math.round((fact / plan) * 100)
}

export function categoriesFor(slice: SalesSlice) {
  const fact = seriesTotal(slice.points, 'fact')
  const plan = seriesTotal(slice.points, 'plan')
  return categoryMix.map((item) => ({
    name: item.name,
    fact: Math.round(fact * item.fact),
    plan: Math.round(plan * item.plan),
  }))
}

export type StatsRange = 'month' | 'quarter' | 'year'

export const statsRanges: Array<{ id: StatsRange; title: string }> = [
  { id: 'month', title: 'Последний месяц' },
  { id: 'quarter', title: 'Последний квартал' },
  { id: 'year', title: 'Последний год' },
]

const statsEnd = Date.UTC(2026, 10, 28)

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function dayAt(indexFromStart: number, total: number): Date {
  return new Date(statsEnd - (total - 1 - indexFromStart) * 86_400_000)
}

function unit(seed: number): number {
  const raw = Math.sin(seed * 12.9898) * 43758.5453
  return raw - Math.floor(raw)
}

function spread(weights: number[], total: number): number[] {
  const sum = weights.reduce((acc, item) => acc + item, 0) || 1
  const values = weights.map((item) => Math.round((item / sum) * total))
  values[values.length - 1] += total - values.reduce((acc, item) => acc + item, 0)
  return values
}

function dailyPoints(days: number, seed: number, factTotal: number, planTotal: number, step: number): SalesPoint[] {
  const factWeights: number[] = []
  const planWeights: number[] = []
  for (let index = 0; index < days; index += 1) {
    const date = dayAt(index, days)
    const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6 ? 0.42 : 1
    factWeights.push((0.62 + unit(seed + index * 3) * 0.7) * weekend)
    planWeights.push(0.82 + unit(seed + 400 + index * 5) * 0.3)
  }
  const facts = spread(factWeights, factTotal)
  const plans = spread(planWeights, planTotal)
  return facts.map((fact, index) => {
    const date = dayAt(index, days)
    const short = `${pad2(date.getUTCDate())}.${pad2(date.getUTCMonth() + 1)}`
    return {
      label: index % step === 0 || index === days - 1 ? short : '',
      tip: `${short}.${date.getUTCFullYear()}`,
      fact,
      plan: plans[index] ?? 0,
    }
  })
}

export function statsSlice(range: StatsRange): SalesSlice {
  if (range === 'year') {
    const year = salesSlices.year
    return { ...year, points: year.points.map((point) => ({ ...point })) }
  }
  if (range === 'month') {
    return { id: 'month', title: 'Последний месяц', deals: 36, points: dailyPoints(30, 28, 4_200_000, 4_200_000, 5) }
  }
  return { id: 'quarter', title: 'Последний квартал', deals: 98, points: dailyPoints(90, 90, 11_460_000, 11_400_000, 14) }
}

export function managersFor(slice: SalesSlice) {
  const fact = seriesTotal(slice.points, 'fact')
  const plan = seriesTotal(slice.points, 'plan')
  return managerMix.map((item) => ({
    id: item.id,
    fact: Math.round(fact * item.fact),
    plan: Math.round(plan * item.plan),
    deals: Math.max(1, Math.round(slice.deals * item.deals)),
  }))
}

export interface MonthPlan {
  overall: number
  managers: Record<ManagerId, number>
}

const monthTitles = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']

export function monthKey(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}`
}

export function formatPlanMonth(year: number, month: number): string {
  return `${monthTitles[month] ?? ''} ${year}`
}

export function defaultMonthPlan(_year: number, month: number): MonthPlan {
  const overall = salesSlices.year.points[month]?.plan ?? 0
  const managers = {} as Record<ManagerId, number>
  let assigned = 0
  managerMix.forEach((item, index) => {
    if (index === managerMix.length - 1) {
      managers[item.id] = overall - assigned
      return
    }
    const value = Math.round(overall * item.plan)
    managers[item.id] = value
    assigned += value
  })
  return { overall, managers }
}

export function monthsForRange(range: StatsRange): Array<{ year: number; month: number }> {
  if (range === 'month') return [{ year: 2026, month: 10 }]
  if (range === 'quarter') return [8, 9, 10].map((month) => ({ year: 2026, month }))
  return Array.from({ length: 12 }, (_, month) => ({ year: 2026, month }))
}

export function spreadPlan(points: SalesPoint[], total: number): SalesPoint[] {
  const weights = points.map((point) => (point.plan > 0 ? point.plan : 1))
  const values = spread(weights, total)
  return points.map((point, index) => ({ ...point, plan: values[index] ?? 0 }))
}
