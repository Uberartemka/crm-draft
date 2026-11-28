import type { ManagerId } from './mock'

export type SalesPeriod = 'week' | 'month' | 'quarter' | 'year'

export interface SalesPoint {
  label: string
  fact: number
  plan: number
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
    points: [
      { label: '1–7', fact: 980000, plan: 1000000 },
      { label: '8–14', fact: 1120000, plan: 1050000 },
      { label: '15–21', fact: 860000, plan: 1050000 },
      { label: '22–28', fact: 1240000, plan: 1100000 },
    ],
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
