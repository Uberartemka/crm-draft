<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { companyDeals, companyId, companyFactor } from '../data/company'
import { managers, managerById, type AnalyzedCall, type ManagerId } from '../data/mock'
import { crm, openLead } from '../data/store'
import { companyStock, snapshotDate } from '../data/warehouse'
import { formatRub, formatPct, formatScore, formatDay } from '../data/format'
import {
  shipmentJournal,
  salesSummary,
  salesGroups,
  personalCalls,
  personalFeed,
  repeatOffer,
  callMetrics,
  type FeedEvent,
  type Sale,
} from '../data/managerReport'
import ManagerSalesRing from '../components/ManagerSalesRing.vue'
import CountUp from '../components/CountUp.vue'
import UserAvatar from '../components/UserAvatar.vue'
import StockReveal from '../components/StockReveal.vue'

const route = useRoute(),
  router = useRouter()
const manager = computed<ManagerId>({
  get: () => managers.find((p) => p.id === route.query.manager)?.id ?? 'kol',
  set: (id) => {
    void router.replace({ query: { ...route.query, manager: id } })
  },
})
const person = computed(() => managerById(manager.value))
const start = ref('2026-11-22'),
  customer = ref(''),
  kind = ref(''),
  page = ref(1)
const portfolio = computed(() => companyDeals(companyId.value))
const stock = computed(() => companyStock(companyFactor.value))
const ledger = computed(() => shipmentJournal(stock.value, portfolio.value))
const mySales = computed(() =>
  ledger.value.filter(
    (r) => r.customer.managerId === manager.value && r.date >= start.value && r.date <= snapshotDate,
  ),
)
const allCalls = computed(() =>
  personalCalls(manager.value, portfolio.value, companyId.value, start.value, snapshotDate),
)
const allEvents = computed(() =>
  personalFeed(manager.value, portfolio.value, mySales.value, allCalls.value, start.value, snapshotDate),
)
const customers = computed(() =>
  portfolio.value.filter((d) => d.managerId === manager.value || allEvents.value.some((e) => e.leadId === d.id)),
)
const sales = computed(() => mySales.value.filter((r) => !customer.value || r.customer.id === customer.value))
const journal = computed(() => allCalls.value.filter((c) => !customer.value || c.leadId === customer.value))
const report = computed(() => salesSummary(sales.value))
const quality = computed(() => callMetrics(journal.value))
const opportunity = computed(() => repeatOffer(stock.value, sales.value))
const events = computed(() =>
  allEvents.value.filter(
    (e) => (!kind.value || kind.value === e.kind) && (!customer.value || customer.value === e.leadId),
  ),
)
const pages = computed(() => Math.max(1, Math.ceil(events.value.length / 10)))
const visible = computed(() => events.value.slice((page.value - 1) * 10, page.value * 10))
const tabs = { call: 'Звонки', sale: 'Отгрузки', note: 'Записи', meeting: 'Встречи' }
const dealAvailable = (id: string) => crm.deals.some((d) => d.id === id)

type Detail =
  | { label: string; rows: Sale[] }
  | { label: string; calls: AnalyzedCall[] }
  | { label: string; event: FeedEvent }
const detail = ref<Detail | null>(null),
  dialog = ref<HTMLDialogElement>(),
  detailPage = ref(1)
const visibleSales = computed(() =>
  detail.value && 'rows' in detail.value
    ? detail.value.rows.slice((detailPage.value - 1) * 10, detailPage.value * 10)
    : [],
)
function show(value: Detail) {
  detail.value = value
  detailPage.value = 1
  if (!dialog.value?.open) dialog.value?.showModal()
}
function close() {
  dialog.value?.close()
  detail.value = null
}
function visit(id: string) {
  close()
  if (dealAvailable(id)) openLead(id)
}
function inspect(event: FeedEvent) {
  if (event.sale) show({ label: 'Отгрузка ' + event.sale.id, rows: [event.sale] })
  else if (event.call) show({ label: 'Разбор звонка', calls: [event.call] })
  else show({ label: event.title, event })
}
watch([manager, companyId], () => {
  customer.value = ''
  kind.value = ''
  close()
})
watch([start, customer], () => close())
watch(events, () => {
  page.value = 1
})
</script>
<template>
  <div class="report">
    <header class="head">
      <div>
        <p class="eyebrow">Менеджеры</p>
        <h1>Персональный отчёт</h1>
      </div>
      <div class="filters">
        <label
          >Сотрудник<select v-model="manager" aria-label="Сотрудник">
            <option v-for="m in managers" :key="m.id" :value="m.id">{{ m.full }}</option>
          </select></label
        >
        <label
          >Период<select v-model="start" aria-label="Период">
            <option value="2026-11-22">22–28 ноября</option>
            <option value="2026-11-26">26–28 ноября</option>
            <option value="2026-11-28">28 ноября</option>
          </select></label
        >
        <label
          >Клиент<select v-model="customer" aria-label="Клиент">
            <option value="">Все клиенты</option>
            <option v-for="c in customers" :key="c.id" :value="c.id">{{ c.company }}</option>
          </select></label
        >
      </div>
    </header>
    <div class="identity">
      <UserAvatar :id="manager" :size="40" />
      <div>
        <h2>{{ person.full }}</h2>
        <p>{{ person.role }} · Демонстрационные данные, ноябрь 2026</p>
      </div>
    </div>
    <div class="metrics">
      <button class="metric primary" @click="show({ label: 'Выручка по отгрузкам', rows: sales })">
        <span>Выручка по отгрузкам</span><strong><CountUp :value="report.revenue" /> ₽</strong
        ><small>Документов · {{ report.count }} ↗</small>
      </button>
      <button class="metric glass" @click="show({ label: 'Валовая прибыль и себестоимость', rows: sales })">
        <span>Валовая прибыль</span
        ><strong
          ><template v-if="report.profit != null"><CountUp :value="report.profit" /> ₽</template
          ><template v-else>—</template></strong
        ><small>С себестоимостью · {{ report.covered }} из {{ report.count }} ↗</small>
      </button>
      <button class="metric glass" @click="show({ label: 'Маржинальность отгрузок', rows: sales })">
        <span>Маржинальность</span
        ><strong
          ><template v-if="report.margin != null"><CountUp :value="report.margin" :digits="1" /> %</template
          ><template v-else>—</template></strong
        ><small>По строкам с себестоимостью ↗</small>
      </button>
      <button
        class="metric glass"
        @click="
          show({ label: 'Новые деньги · первые три отгрузки клиента', rows: sales.filter((s) => s.ordinal <= 3) })
        "
      >
        <span>Новые деньги</span><strong><CountUp :value="report.newMoney" /> ₽</strong
        ><small>Первые три отгрузки клиента ↗</small>
      </button>
      <button class="metric glass" @click="show({ label: 'Качество звонков', calls: quality.reviewed })">
        <span>Качество звонков</span
        ><strong
          >{{ quality.score == null ? '—' : formatScore(quality.score) }}<small class="scale"> / 10</small></strong
        ><small>Разобрано · {{ quality.reviewed.length }} ↗</small>
      </button>
    </div>

    <StockReveal class="glass opportunity" aria-label="Продажа из свободного остатка">
      <div>
        <p class="eyebrow">Без новой закупки</p>
        <h2>Что предложить со склада</h2>
        <template v-if="opportunity"
          ><p>
            <b>{{ opportunity.sale.product }}</b> · {{ opportunity.sale.brand }}. Клиент
            {{ opportunity.sale.customer.company }} уже покупал эту позицию {{ formatDay(opportunity.sale.date) }}.
          </p>
          <p>
            Возраст партии — {{ opportunity.age }} дн. По оценке FIFO свободно не менее
            {{ opportunity.available }} шт. из залежавшегося остатка.
          </p>
          <div class="actions">
            <RouterLink :to="{ path: '/warehouse', query: { sku: opportunity.sale.sku } }"
              >Проверить остаток ↗</RouterLink
            >
            <button
              v-if="dealAvailable(opportunity.sale.customer.id)"
              @click="visit(opportunity.sale.customer.id)"
            >
              Карточка клиента ↗
            </button>
          </div></template
        >
        <p v-else>
          Среди покупок этой выборки нет совпадений со свободным остатком возрастом от 180 дней вне эксклюзива.
        </p>
      </div>
      <div v-if="opportunity" class="offer-amount">
        <small>Потенциал повторного предложения</small><strong>{{ formatRub(opportunity.value) }}</strong>
        <small
          >{{ opportunity.quantity }} шт. × {{ formatRub(opportunity.sale.price) }} по цене прошлой покупки</small
        >
      </div>
    </StockReveal>
    <div class="pair">
      <ManagerSalesRing
        title="Продажи по брендам"
        :groups="salesGroups(sales, 'brand')"
        @select="(g) => show({ label: g.label + ' · отгрузки', rows: g.lines })"
      />
      <ManagerSalesRing
        title="Продажи по клиентам"
        :groups="salesGroups(sales, 'customer')"
        @select="(g) => show({ label: g.label + ' · отгрузки', rows: g.lines })"
      />
    </div>

    <div class="pair bottom">
      <section class="glass panel">
        <header>
          <h2>Качество звонков</h2>
          <button class="link" @click="show({ label: 'Звонки менеджера', calls: journal })">Все звонки ↗</button>
        </header>
        <div class="quality">
          <strong>{{ quality.score == null ? '—' : formatScore(quality.score) }}<small> / 10</small></strong
          ><span>Разобрано · {{ quality.reviewed.length }}<br />Пропущено · {{ quality.missed }}</span>
        </div>
        <template v-if="quality.growth"
          ><h3>Зона роста</h3>
          <b>{{ quality.growth.label }}</b>
          <p>{{ quality.growth.action }}</p>
          <button class="link" @click="show({ label: quality.growth.label, calls: quality.growth.calls })">
            Примеры в разборах · {{ quality.growth.calls.length }} ↗
          </button></template
        >
        <p v-else>
          {{
            quality.reviewed.length ? 'В этих разборах нет отмеченной зоны роста.' : 'За этот период разборов нет.'
          }}
        </p>
      </section>
      <section class="glass panel">
        <header>
          <h2>Лента активности</h2>
          <select v-model="kind" aria-label="Вид события">
            <option value="">Все события</option>
            <option v-for="(label, k) in tabs" :key="k" :value="k">{{ label }}</option>
          </select>
        </header>
        <p v-if="!events.length">Событий по выбранным условиям нет.</p>
        <ol v-else class="feed">
          <li v-for="event in visible" :key="event.id">
            <time :datetime="event.date"
              >{{ formatDay(event.date).slice(0, 5) }}<small>{{ event.time }}</small></time
            >
            <div>
              <button class="event" @click="inspect(event)">{{ event.title }} ↗</button>
              <button
                v-if="event.leadId && dealAvailable(event.leadId)"
                class="client"
                @click="visit(event.leadId)"
              >
                {{ event.customer }}</button
              ><small v-else>{{ event.customer }}</small>
            </div>
          </li>
        </ol>
        <div v-if="pages > 1" class="pager">
          <button :disabled="page === 1" @click="page--">Назад</button>{{ page }} / {{ pages
          }}<button :disabled="page === pages" @click="page++">Дальше</button>
        </div>
      </section>
    </div>

    <dialog ref="dialog" aria-labelledby="manager-detail-title" @close="detail = null">
      <template v-if="detail"
        ><header>
          <h2 id="manager-detail-title">{{ detail.label }}</h2>
          <button autofocus aria-label="Закрыть" @click="close">×</button>
        </header>
        <template v-if="'rows' in detail"
          ><p class="note">
            Продажа по цене строки документа. Прибыль равна сумме продажи за вычетом себестоимости проданных
            единиц. Маржа считается по выручке строк с известной себестоимостью.
          </p>
          <p v-if="!detail.rows.length">За этот период документов нет.</p>
          <article v-for="r in visibleSales" :key="r.id">
            <div class="entry-head">
              <b>{{ r.product }} · {{ r.brand }}</b
              ><strong>{{ formatRub(r.revenue) }}</strong>
            </div>
            <p>{{ r.id }} · {{ formatDay(r.date) }} · {{ r.ordinal }}-я отгрузка клиента</p>
            <button v-if="dealAvailable(r.customer.id)" class="link" @click="visit(r.customer.id)">
              {{ r.customer.company }} ↗</button
            ><span v-else>{{ r.customer.company }}</span>
            <p>
              {{ r.qty }} шт. × {{ formatRub(r.price) }} · Себестоимость за единицу
              {{ r.cost == null ? 'неизвестна' : formatRub(r.cost) }}
            </p>
            <p>
              Валовая прибыль · {{ r.profit == null ? 'Нет оценки' : formatRub(r.profit) }} · Маржа
              {{ r.profit == null ? '—' : formatPct((100 * r.profit) / r.revenue) }}
            </p>
          </article>
          <div v-if="detail.rows.length > 10" class="pager">
            <button :disabled="detailPage === 1" @click="detailPage--">Назад</button>{{ detailPage }} /
            {{ Math.ceil(detail.rows.length / 10)
            }}<button :disabled="detailPage * 10 >= detail.rows.length" @click="detailPage++">Дальше</button>
          </div>
        </template>
        <template v-else-if="'calls' in detail"
          ><p v-if="!detail.calls.length">Звонков за выбранный период нет.</p>
          <article v-for="c in detail.calls" :key="c.id">
            <div class="entry-head">
              <b>{{ c.company }}</b
              ><strong>{{ c.missed ? 'Пропущен' : formatScore(c.score) + ' / 10' }}</strong>
            </div>
            <p>
              {{ c.day }} · {{ c.at }} · {{ c.duration }} · {{ c.direction === 'in' ? 'Входящий' : 'Исходящий' }}
            </p>
            <p>{{ c.summary }}</p>
            <p><b>Следующий шаг.</b> {{ c.next }}</p>
            <button v-if="c.leadId && dealAvailable(c.leadId)" class="link" @click="visit(c.leadId)">
              Карточка клиента ↗
            </button>
          </article></template
        >
        <template v-else
          ><p>{{ detail.event.detail }}</p>
          <p>{{ formatDay(detail.event.date) }} {{ detail.event.time }}</p>
          <button v-if="detail.event.leadId" class="link" @click="visit(detail.event.leadId)">
            {{ detail.event.customer }} ↗
          </button></template
        >
      </template>
    </dialog>
  </div>
</template>
<style scoped>
.report {
  max-width: 1420px;
  margin: auto;
  display: grid;
  gap: 16px;
  color: var(--ink);
}
.report h1,
.report h2,
.report h3,
.report p {
  margin: 0;
}
.head,
.identity,
.panel header,
.entry-head,
.actions,
.pager,
.filters,
dialog header {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.head,
.panel header,
.entry-head,
dialog header {
  justify-content: space-between;
}
.head h1 {
  font-size: clamp(28px, 3vw, 46px);
  letter-spacing: -0.055em;
  line-height: 1.12;
}
.eyebrow,
.filters label,
.identity p,
.report small {
  font-size: 12px;
  color: var(--muted);
}
.eyebrow {
  font-weight: 700;
}
.filters label {
  display: grid;
  gap: 3px;
}
.report select,
.pager button {
  font: inherit;
  font-weight: 650;
  font-size: 13px;
  border: 1px solid var(--lead-line);
  border-radius: 11px;
  padding: 8px 10px;
  background: var(--lead-bg);
  color: var(--ink);
  max-width: 100%;
}
.identity h2 {
  font-size: 17px;
}
.metrics {
  display: grid;
  grid-template-columns: 1.15fr repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.metric,
.panel,
.opportunity {
  border-radius: 22px;
  padding: clamp(16px, 1.8vw, 26px);
  min-width: 0;
}
.metric {
  text-align: left;
  color: var(--ink);
  cursor: pointer;
  display: grid;
  gap: 5px;
  font: inherit;
}
.metric > span {
  font-size: 14px;
}
.metric .scale {
  font-size: 0.46em;
}
.metric strong,
.offer-amount strong,
.quality strong {
  font-size: clamp(21px, 2.4vw, 36px);
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.045em;
}
.primary {
  color: var(--solid-ink);
  background: var(--solid);
  border: 0;
}
.primary small {
  color: inherit;
  opacity: 0.85;
}
.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  align-items: stretch;
}
.opportunity {
  display: grid;
  grid-template-columns: 1.6fr 1fr;
  align-items: center;
  gap: 16px;
  border-inline-start: 4px solid var(--bar);
}
.opportunity h2,
.panel h2,
dialog h2 {
  font-size: 19px;
  letter-spacing: -0.035em;
}
.opportunity p,
.panel p,
dialog p {
  font-size: 13px;
  margin: 6px 0;
  line-height: 1.5;
}
.offer-amount {
  display: grid;
  gap: 4px;
  background: var(--field);
  border-radius: 15px;
  padding: 14px;
}
.actions {
  margin-top: 10px;
}
.actions a,
.actions button,
.link,
.client {
  background: none;
  border: none;
  padding: 0;
  color: var(--accent);
  font: inherit;
  font-size: 13px;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.quality {
  margin: 20px 0;
  display: flex;
  gap: 15px;
  align-items: center;
}
.quality span {
  font-size: 13px;
  color: var(--muted);
}
.quality small {
  font-size: 18px;
}
.panel h3 {
  margin: 12px 0 6px;
  font-size: 13px;
  color: var(--muted);
}
.panel > b {
  font-size: 17px;
}
.bottom {
  align-items: start;
}
.feed {
  list-style: none;
  padding: 0;
  margin: 10px 0;
}
.feed li {
  display: flex;
  gap: 12px;
  align-items: baseline;
  border-bottom: 1px solid var(--hairline);
  padding: 9px 0;
}
.feed time {
  min-width: 42px;
  font-size: 12px;
  color: var(--muted);
}
.feed small,
.client {
  display: block;
  font-size: 12px;
}
.event {
  text-align: left;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  border: 0;
  background: none;
  color: var(--ink);
  padding: 0;
  cursor: pointer;
}
.pager {
  justify-content: flex-end;
  font-size: 13px;
}
.pager button:disabled {
  opacity: 0.45;
}
.report dialog {
  position: fixed;
  inset: 0;
  margin: auto;
  max-height: 80dvh;
  width: min(560px, 92vw);
  box-sizing: border-box;
  overflow: auto;
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  border-radius: 20px;
  padding: 22px;
  box-shadow: var(--shadow);
}
dialog::backdrop {
  background: #15253852;
}
dialog header {
  flex-wrap: nowrap;
}
dialog header button {
  border: 0;
  border-radius: 50%;
  height: 34px;
  width: 34px;
  flex: none;
  background: var(--field);
  color: var(--ink);
  font-size: 22px;
  cursor: pointer;
}
dialog article {
  padding: 12px 0;
  border-top: 1px solid var(--lead-line);
}
dialog article p {
  color: var(--muted);
}
.report button:focus-visible,
.report a:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}
@media (max-width: 1050px) {
  .metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 750px) {
  .pair,
  .opportunity {
    grid-template-columns: minmax(0, 1fr);
  }
  .head {
    display: grid;
    min-width: 0;
  }
  .filters {
    min-width: 0;
  }
  .filters label {
    max-width: 100%;
  }
  .metrics {
    gap: 7px;
  }
  .metric {
    padding: 12px;
  }
  .report {
    gap: 10px;
  }
  .metric strong {
    font-size: clamp(16px, 4vw, 23px);
  }
  .metric:last-child {
    grid-column: 1/-1;
  }
  .identity {
    flex-wrap: nowrap;
  }
  .metric > span {
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  .entry-head {
    gap: 3px;
  }
  .filters select {
    max-width: 210px;
  }
}
</style>
