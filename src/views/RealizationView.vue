<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import OverlayBackdrop from '../components/OverlayBackdrop.vue'
import { leadLayout } from '../leadLayout'
import { showDocument } from '../data/documents'
import { api } from '../port/client'
import { isMockMode } from '../port/mode'
import { proposalsApi, type Proposal } from '../port/proposals'
import { proposalClientUrl } from '../utils/proposalLinks'
import { openLead } from '../data/store'

interface Line { name: string; article: string; qty: number; price: number; line_sum: number }
interface Order {
  id: number
  lead_id: string
  number: string
  customer_name: string
  comment: string
  total: number
  paid: boolean
  status: 'new' | 'awaiting_shipment' | 'shipped'
  kind: 'kp' | 'invoice' | 'both'
  responsible: string
  created_at: string
  items: Line[]
  source?: string
  invoice_issued?: boolean
  posted_1c?: boolean
  shipped_out?: boolean
}

const router = useRouter()
const orders = ref<Order[]>([])
const error = ref('')
const query = ref('')
const manager = ref('')
const company = ref('')
const status = ref('')
const dateFrom = ref('')
const dateTo = ref('')
const amountDir = ref<'desc' | 'asc'>('desc')
const page = ref(1)
const openId = ref<number | null>(null)
const pageSize = 8

const mockRows: Order[] = [
  { id: 1, lead_id: 'L-2401', number: 'РЛ-8101', customer_name: 'ООО «Мок-Подшипник Север»', comment: 'DEMO-6204, 40 шт', total: 16800, paid: true, status: 'shipped', kind: 'both', responsible: 'Соколов', created_at: '2026-11-18', source: 'proposal', invoice_issued: true, posted_1c: true, shipped_out: true, items: [{ name: 'DEMO-6204 2RS', article: 'DEMO-6204', qty: 40, price: 420, line_sum: 16800 }] },
  { id: 2, lead_id: 'L-2402', number: 'РЛ-8102', customer_name: 'АО «Выдуманный Вал»', comment: 'Ролики, ждём склад', total: 18480, paid: false, status: 'awaiting_shipment', kind: 'invoice', responsible: 'Лебедев', created_at: '2026-11-22', invoice_issued: true, posted_1c: true, shipped_out: false, items: [{ name: 'Ролик мок-NU209', article: 'НУ-209', qty: 12, price: 1540, line_sum: 18480 }] },
  { id: 3, lead_id: 'L-2403', number: 'РЛ-8103', customer_name: 'ООО «Демо-Привод 17»', comment: 'Сальники, учебный счёт', total: 9000, paid: false, status: 'new', kind: 'kp', responsible: 'Никитин', created_at: '2026-11-25', invoice_issued: false, posted_1c: false, shipped_out: false, items: [{ name: 'Сальник учебный 45×62', article: 'САЛ-45', qty: 100, price: 90, line_sum: 9000 }] },
  { id: 4, lead_id: 'L-2425', number: 'РЛ-8104', customer_name: 'ООО «Тестовая Опора»', comment: 'Втулки, частично оплачено', total: 25200, paid: true, status: 'awaiting_shipment', kind: 'both', responsible: 'Морозова', created_at: '2026-11-12', source: 'proposal', invoice_issued: true, posted_1c: false, shipped_out: false, items: [{ name: 'Втулка «Облако-30»', article: 'ВТ-30', qty: 12, price: 2100, line_sum: 25200 }] },
  { id: 5, lead_id: 'L-2410', number: 'РЛ-8105', customer_name: 'ООО «Мок-Подшипник Север»', comment: 'Повторный счёт', total: 6720, paid: false, status: 'new', kind: 'invoice', responsible: 'Соколов', created_at: '2026-11-26', invoice_issued: true, posted_1c: false, shipped_out: false, items: [{ name: 'DEMO-6204 2RS', article: 'DEMO-6204', qty: 16, price: 420, line_sum: 6720 }] },
  { id: 6, lead_id: 'L-2407', number: 'РЛ-8106', customer_name: 'АО «Выдуманный Вал»', comment: 'Ролики на конвейер', total: 36960, paid: true, status: 'shipped', kind: 'invoice', responsible: 'Лебедев', created_at: '2026-10-30', invoice_issued: true, posted_1c: true, shipped_out: true, items: [{ name: 'Ролик мок-NU209', article: 'НУ-209', qty: 24, price: 1540, line_sum: 36960 }] },
]

const managers = computed(() => [...new Set(orders.value.map((row) => row.responsible))].sort((a, b) => a.localeCompare(b, 'ru')))
const companies = computed(() => [...new Set(orders.value.map((row) => row.customer_name))].sort((a, b) => a.localeCompare(b, 'ru')))
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  const rows = orders.value.filter((row) => {
    if (manager.value && row.responsible !== manager.value) return false
    if (company.value && row.customer_name !== company.value) return false
    if (status.value && row.status !== status.value) return false
    if (dateFrom.value && row.created_at < dateFrom.value) return false
    if (dateTo.value && row.created_at > dateTo.value) return false
    if (q && !`${row.number} ${row.customer_name} ${row.comment}`.toLowerCase().includes(q)) return false
    return true
  })
  return rows.sort((a, b) => (amountDir.value === 'desc' ? b.total - a.total : a.total - b.total))
})
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)))
const visible = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const opened = computed(() => orders.value.find((row) => row.id === openId.value) ?? null)
const summary = computed(() => ({
  count: filtered.value.length,
  sum: filtered.value.reduce((sum, row) => sum + row.total, 0),
  shipped: filtered.value.filter((row) => row.status === 'shipped').length,
}))

function money(value: number): string {
  return `${value.toLocaleString('ru-RU')} ₽`
}
function statusText(value: string): string {
  if (value === 'shipped') return 'отгружен'
  if (value === 'awaiting_shipment') return 'ожидает отгрузки'
  if (value === 'new') return 'новый'
  return value
}
function togglePaid(row: Order) {
  row.paid = !row.paid
  if (!isMockMode()) void api.patch(`/api/manager-orders/${row.id}`, { paid: row.paid })
}
function orderProposal(row: Order, kind: 'kp' | 'invoice'): Proposal {
  return {
    id: 8000 + row.id,
    seq_num: 8000 + row.id,
    client_id: null,
    lead_id: row.lead_id,
    client_name: row.customer_name,
    lead_name: row.customer_name,
    title: row.number,
    status: 'sent',
    email_sent: true,
    doc_type: kind,
    discount_global: 0,
    delivery_sum: 0,
    seller_kind: 'ooo',
    delivery_method: 'самовывоз',
    delivery_term: '3–5 рабочих дней',
    payment_terms: 'prepay',
    public_token: `demo-order-${row.id}`,
    created_at: `${row.created_at}T10:00:00`,
    total_amount: row.total,
    items: row.items.map((line, index) => ({
      id: row.id * 100 + index,
      sku_id: null,
      sku: line.article,
      type: '',
      brand: 'HHB',
      qty: line.qty,
      price_base: line.price,
      discount_item: 0,
      price_final: line.price,
    })),
  }
}

async function openDoc(row: Order, kind: 'kp' | 'invoice') {
  if (!isMockMode()) {
    try {
      const { data } = await proposalsApi.get(row.id)
      window.open(proposalClientUrl(row.id, kind, data.public_token), '_blank', 'noopener')
      openId.value = null
      return
    } catch {
      void router.push({ path: '/proposals', query: kind === 'kp' ? { draft: String(row.id), kp: '1' } : { draft: String(row.id), invoice: '1' } })
      return
    }
  }
  showDocument(orderProposal(row, kind), kind, `order-doc-${row.id}-${kind}`, false)
  openId.value = null
}

onMounted(async () => {
  if (isMockMode()) {
    orders.value = mockRows
    return
  }
  try {
    const { data } = await api.get<Order[]>('/api/manager-orders')
    orders.value = data
  } catch {
    error.value = 'Не удалось загрузить реализации'
  }
})
</script>

<template>
  <motion.div class="view" :initial="{ opacity: 0, y: 12 }" :animate="{ opacity: 1, y: 0 }" :transition="{ duration: 0.28 }">
    <header class="page-head">
      <div>
        <h1>Реализации</h1>
        <p class="note">Заказы менеджеров, счета и отгрузки. Цифры в демо вымышлены.</p>
      </div>
    </header>
    <p v-if="error" class="banner">{{ error }}</p>
    <div class="stats">
      <article class="glass stat"><span>Документов</span><b>{{ summary.count }}</b></article>
      <article class="glass stat"><span>Сумма</span><b>{{ money(summary.sum) }}</b></article>
      <article class="glass stat"><span>Отгружено</span><b>{{ summary.shipped }}</b></article>
    </div>
    <div class="filters">
      <input v-model="query" class="field" placeholder="Номер, клиент или комментарий" aria-label="Поиск" />
      <select v-model="manager" class="field" aria-label="Менеджер"><option value="">Все менеджеры</option><option v-for="name in managers" :key="name">{{ name }}</option></select>
      <select v-model="company" class="field" aria-label="Клиент"><option value="">Все клиенты</option><option v-for="name in companies" :key="name">{{ name }}</option></select>
      <select v-model="status" class="field" aria-label="Статус">
        <option value="">Все статусы</option>
        <option value="new">новый</option>
        <option value="awaiting_shipment">ожидает отгрузки</option>
        <option value="shipped">отгружен</option>
      </select>
      <input v-model="dateFrom" class="field" type="date" aria-label="Дата с" />
      <input v-model="dateTo" class="field" type="date" aria-label="Дата по" />
    </div>
    <section class="glass table-wrap">
      <table>
        <thead>
          <tr>
            <th>Клиент</th><th>Ответственный</th><th>Дата</th>
            <th><button type="button" class="sort" @click="amountDir = amountDir === 'desc' ? 'asc' : 'desc'">Сумма</button></th>
            <th>Документ</th><th>Статус</th><th>Отметки</th>
          </tr>
        </thead>
        <tbody>
          <motion.tr
            v-for="row in visible"
            :key="row.id"
            class="row"
            :layout-id="openId === row.id ? undefined : `order-${row.id}`"
            :transition="leadLayout"
            :crossfade="false"
            @click="openId = row.id"
          >
            <td><b>{{ row.customer_name }}</b><small>{{ row.number }}</small></td>
            <td>{{ row.responsible }}</td>
            <td>{{ row.created_at.split('-').reverse().join('.') }}</td>
            <td class="num">{{ money(row.total) }}</td>
            <td>
              <span v-if="row.kind === 'kp' || row.kind === 'both'" class="pill blue">КП</span>
              <span v-if="row.kind === 'invoice' || row.kind === 'both'" class="pill">Счёт</span>
            </td>
            <td>{{ statusText(row.status) }}</td>
            <td @click.stop>
              <label><input type="checkbox" :checked="row.paid" @change="togglePaid(row)" /> оплачен</label>
              <label><input type="checkbox" :checked="row.invoice_issued" disabled /> счёт выписан</label>
              <label><input type="checkbox" :checked="row.posted_1c" disabled /> в 1С</label>
              <label><input type="checkbox" :checked="row.shipped_out" disabled /> уехал</label>
            </td>
          </motion.tr>
        </tbody>
      </table>
      <p v-if="visible.length === 0" class="empty">Ничего не нашлось</p>
      <div class="pager">
        <button type="button" class="btn-ghost" :disabled="page <= 1" @click="page -= 1">Назад</button>
        <span>{{ page }} / {{ pageCount }}</span>
        <button type="button" class="btn-ghost" :disabled="page >= pageCount" @click="page += 1">Дальше</button>
      </div>
    </section>
    <OverlayBackdrop :open="Boolean(opened)" :z="42" @close="openId = null">
      <motion.section
        v-if="opened"
        class="sheet"
        role="dialog"
        :layout-id="`order-${opened.id}`"
        :crossfade="false"
        :transition="{ opacity: { duration: 0.12 }, layout: leadLayout.layout }"
        @click.stop
      >
        <header>
          <div>
            <h2>{{ opened.number }}</h2>
            <p>{{ opened.customer_name }} · {{ opened.responsible }}</p>
          </div>
          <button type="button" class="icon" aria-label="Закрыть" @click="openId = null">×</button>
        </header>
        <p>{{ opened.comment }}</p>
        <table>
          <thead><tr><th>Позиция</th><th>Артикул</th><th>Кол</th><th>Сумма</th></tr></thead>
          <tbody>
            <tr v-for="line in opened.items" :key="line.article"><td>{{ line.name }}</td><td>{{ line.article }}</td><td>{{ line.qty }}</td><td>{{ money(line.line_sum) }}</td></tr>
          </tbody>
        </table>
        <p class="sum">Итого {{ money(opened.total) }}</p>
        <footer>
          <button type="button" class="btn-ghost" @click="openId = null; openLead(opened.lead_id)">Открыть лид</button>
          <button v-if="opened.kind !== 'invoice'" type="button" class="btn-ghost" @click="openDoc(opened, 'kp')">КП</button>
          <button v-if="opened.kind !== 'kp'" type="button" class="btn-primary" @click="openDoc(opened, 'invoice')">Счёт</button>
        </footer>
      </motion.section>
    </OverlayBackdrop>
  </motion.div>
</template>

<style scoped>
.view { display: flex; flex-direction: column; gap: 14px; }
.stats, .filters, .pager, footer { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.stat { padding: 12px 16px; border-radius: 18px; min-width: 140px; display: flex; flex-direction: column; }
.stat span { color: var(--muted); font-size: 12px; }
.stat b { font-size: 22px; }
.filters .field { width: auto; min-width: 140px; }
.table-wrap { padding: 8px 12px 12px; border-radius: 24px; overflow: auto; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th, td { text-align: left; padding: 8px; border-bottom: 1px solid var(--hairline); vertical-align: top; }
td small { display: block; color: var(--muted); }
.num { text-align: right; font-variant-numeric: tabular-nums; }
.row { cursor: pointer; }
.sort { border: 0; background: transparent; color: var(--muted); font-weight: 700; }
.pill { display: inline-flex; margin-right: 4px; border-radius: 999px; padding: 2px 8px; background: var(--ink); color: #fff; font-size: 11px; }
.pill.blue { background: #d9e7f8; color: #1a4e86; }
label { display: flex; gap: 4px; align-items: center; font-size: 12px; }
.banner, .empty { color: var(--muted); }
.sheet {
  width: min(720px, 100%);
  max-height: min(760px, calc(100vh - 40px));
  overflow: auto;
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  border-radius: 28px;
  box-shadow: var(--shadow);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.sheet header { display: flex; justify-content: space-between; }
.icon { width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--line); background: var(--field); }
.sum { font-weight: 800; }
@media (max-width: 860px) {
  .sheet { width: 100%; height: calc(100dvh - 16px); max-height: none; border-radius: 16px; }
}
</style>
