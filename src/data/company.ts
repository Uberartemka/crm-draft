import { computed, ref } from 'vue'
import { boardTasks, deals } from './mock'
import { crm } from './store'

export const companies = [
  { id: 'sever', name: 'Пример: Север-Трейд' },
  { id: 'val', name: 'Пример: Выдуманный Вал' },
  { id: 'privod', name: 'Пример: Демо-Привод' },
  { id: 'opora', name: 'Пример: Тестовая Опора' },
] as const

export type CompanyId = (typeof companies)[number]['id']

const KEY = 'ks-company'
const factors: Record<CompanyId, number> = {
  sever: 1,
  val: 0.62,
  privod: 1.28,
  opora: 0.44,
}

function savedId(): CompanyId {
  const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)
  return companies.some((item) => item.id === raw) ? (raw as CompanyId) : companies[0].id
}

export const companyId = ref<CompanyId>(savedId())
export const currentCompany = computed(() => companies.find((item) => item.id === companyId.value) ?? companies[0])
export const companyFactor = computed(() => factors[companyId.value])

const sourceDeals = structuredClone(deals)
const sourceTasks = structuredClone(boardTasks)

export function companyDeals(id: CompanyId) {
  const index = companies.findIndex((item) => item.id === id)
  return sourceDeals.filter((_, item) => item % companies.length === index)
}

export function applyCompany(id: CompanyId): void {
  companyId.value = id
  localStorage.setItem(KEY, id)
  const index = companies.findIndex((item) => item.id === id)
  const chosen = companyDeals(id)
  const ids = new Set(chosen.map((deal) => deal.id))
  crm.deals.splice(0, crm.deals.length, ...chosen)
  const tasks = sourceTasks.filter((task) => ids.has(task.dealId))
  crm.tasks.splice(0, crm.tasks.length, ...(tasks.length ? tasks : sourceTasks.filter((_, item) => item % companies.length === index)))
}

applyCompany(companyId.value)
