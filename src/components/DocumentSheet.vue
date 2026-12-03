<script setup lang="ts">
import { computed } from 'vue'
import { managerById } from '../data/mock'
import { crm } from '../data/store'
import type { Proposal } from '../port/proposals'
import type { ClientDocKind } from '../utils/proposalLinks'
import { proposalItemArticle, proposalItemTitle } from '../data/proposalPresentation'
import { priceQuote } from '../utils/kpPricing'
import { rublesWords } from '../utils/rublesWords'
import { includedVat, VAT_PERCENT } from '../utils/vat'

const props = defineProps<{ proposal: Proposal; kind: ClientDocKind }>()

const seller = computed(() => {
  if (props.proposal.seller_kind === 'ip') {
    return {
      name: 'ИП Соколов А.С.',
      legal: 'Индивидуальный предприниматель Соколов Андрей Сергеевич',
      details: 'ИНН 366600000001<br>г. Воронеж, ул. Промышленная, д. 1',
      sign: 'Индивидуальный предприниматель, подпись и расшифровка',
      accountant: false,
    }
  }
  return {
    name: 'CRM',
    legal: 'ООО «Учебная поставка»',
    details: 'ИНН 3666000000, КПП 366601001<br>г. Воронеж, ул. Промышленная, д. 1',
    sign: 'Руководитель, подпись и расшифровка',
    accountant: true,
  }
})

const buyer = computed(() => {
  if (props.proposal.anonymous) return { legal: 'Клиент', details: 'по запросу' }
  const legal = props.proposal.client_name || props.proposal.lead_name || props.proposal.manual_client_name || 'Покупатель'
  const details = props.proposal.manual_client_requisites || 'ИНН 7700000000'
  return { legal, details }
})

const priced = computed(() => priceQuote(
  (props.proposal.items ?? []).map((item) => ({ qty: item.qty, priceFinal: item.price_final, purchase: item.purchase_price })),
  Number(props.proposal.delivery_sum) || 0,
  props.proposal.discount_global || 0,
))

const lines = computed(() => (props.proposal.items ?? []).map((item, index) => ({
  name: proposalItemTitle(item),
  sku: proposalItemArticle(item),
  brand: item.brand,
  qty: item.qty,
  price: priced.value.lines[index]?.clientUnit || 0,
  sum: priced.value.lines[index]?.clientSum || 0,
})))

const total = computed(() => priced.value.clientTotal)
const vat = computed(() => includedVat(total.value))
const isKp = computed(() => props.kind === 'kp')

function stamp(iso: string | undefined, plusDays: number): string {
  const base = iso ? new Date(iso) : new Date('2026-11-28T12:00:00')
  if (Number.isNaN(base.getTime())) return '28.11.2026'
  base.setDate(base.getDate() + plusDays)
  return base.toLocaleDateString('ru-RU')
}

const issued = computed(() => stamp(props.proposal.created_at, 0))
const due = computed(() => stamp(props.proposal.created_at, 7))
const number = computed(() => (isKp.value ? `KP-${props.proposal.seq_num || props.proposal.id}` : `СЧ-2026/${props.proposal.id}`))
const title = computed(() => (isKp.value ? 'Коммерческое предложение' : 'Счёт на оплату'))

const pill = computed(() => {
  if (isKp.value) return props.proposal.status === 'accepted' ? 'Принято' : 'Предложение'
  if (props.proposal.status === 'sent') return 'Отправлен'
  if (props.proposal.status === 'shipped') return 'Отгружен'
  if (props.proposal.status === 'accepted') return 'Принято'
  return 'Ожидает оплаты'
})

const delivery = computed(() => {
  if (props.proposal.delivery_method === 'самовывоз') return 'Самовывоз'
  if (props.proposal.delivery_method === 'служба доставки') return 'Служба доставки'
  return 'по согласованию'
})
const term = computed(() => props.proposal.delivery_term || '3–5 рабочих дней')
const payment = computed(() => {
  if (props.proposal.payment_terms === 'postpay') return 'Постоплата'
  if (props.proposal.payment_terms === 'prepay') return 'Предоплата'
  return 'Предоплата 30% / постоплата'
})

const managerLine = computed(() => {
  const deal = crm.deals.find((item) => item.id === String(props.proposal.lead_id ?? ''))
  const person = deal ? managerById(deal.managerId) : managerById('kol')
  return `${person.full}, ${deal?.phone || '+7 (473) 200-00-00'}`
})

function money(value: number): string {
  return value.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
</script>

<template>
  <article class="a4-sheet">
    <header class="head">
      <div class="brand">
        <span class="logo" aria-hidden="true">CRM</span>
        <div>
          <b>{{ seller.name }}</b>
          <span>Подшипники для промышленности</span>
        </div>
      </div>
      <div class="title">
        <h1>{{ title }}</h1>
        <p>№ <b>{{ number }}</b> от <b>{{ issued }}</b></p>
      </div>
    </header>
    <div class="rule"></div>
    <section class="meta">
      <div>
        <div class="lbl">Поставщик</div>
        <h3>{{ seller.legal }}</h3>
        <p v-html="seller.details"></p>
      </div>
      <div>
        <div class="lbl">Покупатель</div>
        <h3>{{ buyer.legal }}</h3>
        <p>{{ buyer.details }}</p>
      </div>
      <div class="due">
        <div class="lbl">{{ isKp ? 'Действительно до' : 'Оплатить до' }}</div>
        <strong>{{ due }}</strong>
        <span class="pill">{{ pill }}</span>
      </div>
    </section>
    <table>
      <thead>
        <tr>
          <th>№</th>
          <th>Наименование</th>
          <th>Бренд</th>
          <th class="r">Кол-во</th>
          <th>Ед.</th>
          <th class="r">Цена, ₽</th>
          <th class="r">Сумма, ₽</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(line, index) in lines" :key="`${line.sku}-${index}`">
          <td>{{ index + 1 }}</td>
          <td class="nm"><b>{{ line.name }}</b><small v-if="line.sku">Арт. {{ line.sku }}</small></td>
          <td><span v-if="line.brand" class="tag">{{ line.brand }}</span></td>
          <td class="r">{{ line.qty }}</td>
          <td>шт</td>
          <td class="r">{{ money(line.price) }}</td>
          <td class="r sum">{{ money(line.sum) }}</td>
        </tr>
      </tbody>
    </table>
    <section class="low">
      <div>
        <div v-if="!isKp" class="pay">
          <div>
            <h4>Реквизиты для оплаты</h4>
            <dl>
              <dt>Получатель</dt><dd>{{ seller.legal }}</dd>
              <dt>Банк</dt><dd>ПАО «Примерный Банк»</dd>
              <dt>БИК</dt><dd>042007000</dd>
              <dt>Корр. счёт</dt><dd>30101810000000000000</dd>
              <dt>Расчётный счёт</dt><dd>40702810000000000000</dd>
            </dl>
          </div>
        </div>
        <div class="pay">
          <div>
            <h4>Условия поставки</h4>
            <dl>
              <dt>Срок поставки</dt><dd>{{ term }}</dd>
              <dt>Оплата</dt><dd>{{ payment }}</dd>
              <dt>Доставка</dt><dd>{{ delivery }}</dd>
              <template v-if="proposal.delivery_address"><dt>Адрес доставки</dt><dd>{{ proposal.delivery_address }}</dd></template>
              <template v-if="proposal.warranty_term"><dt>Гарантийный срок</dt><dd>{{ proposal.warranty_term }}</dd></template>
              <dt v-if="isKp">Менеджер</dt><dd v-if="isKp">{{ managerLine }}</dd>
            </dl>
            <template v-if="proposal.delivery_notes">
              <h5>Примечания</h5>
              <p class="delivery-notes">{{ proposal.delivery_notes }}</p>
            </template>
          </div>
        </div>
        <p class="note">
          {{ isKp
            ? `Предложение действительно до ${due}. Не является счётом на оплату.`
            : `Счёт действителен до ${due}. Оплата означает согласие с условиями поставки. Цены указаны в рублях.` }}
        </p>
      </div>
      <aside class="total">
        <div class="row"><span>Итого</span><b>{{ money(total) }} ₽</b></div>
        <div v-if="isKp" class="row vat"><span>В том числе НДС {{ VAT_PERCENT }}%</span><b>{{ money(vat) }} ₽</b></div>
        <div class="big">
          <span>Всего к оплате</span>
          <strong>{{ money(total) }} ₽</strong>
          <em>{{ rublesWords(total) }}</em>
        </div>
      </aside>
    </section>
    <section class="sign">
      <div><div class="line"></div><small>{{ seller.sign }}</small></div>
      <div v-if="seller.accountant"><div class="line"></div><small>Главный бухгалтер, подпись и расшифровка</small></div>
      <div v-else></div>
      <div class="stamp">М.П.</div>
    </section>
    <footer class="foot">
      <div><span>example.ru</span><span>+7 (473) 200-00-00</span><span>info@example.ru</span></div>
      <div>Страница 1 из 1</div>
    </footer>
  </article>
</template>

<style scoped>
.a4-sheet {
  width: 210mm;
  max-width: 100%;
  min-height: 297mm;
  background: #fff;
  color: #1c1e22;
  padding: 15mm 16mm 11mm;
  display: flex;
  flex-direction: column;
  font: 13px/1.5 Inter, "Segoe UI", Arial, sans-serif;
  font-variant-numeric: tabular-nums;
}
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; }
.brand { display: flex; gap: 12px; align-items: center; }
.logo {
  width: 44px; height: 44px; border-radius: 10px; display: grid; place-items: center;
  background: #1c1e22; color: #dcc08e; font-weight: 700; letter-spacing: -0.04em; font-size: 11px;
}
.brand b { display: block; font-size: 15px; font-weight: 600; }
.brand span { font-size: 11.5px; color: #6b7078; }
.title { text-align: right; }
.title h1 { margin: 0; font-size: 30px; font-weight: 300; letter-spacing: -0.03em; line-height: 1.1; }
.title p { margin: 6px 0 0; color: #6b7078; }
.title b { color: #1c1e22; }
.rule { height: 2px; margin: 16px 0 20px; background: linear-gradient(90deg, #b08d57 0, #b08d57 28%, #e3e5e8 28%); }
.meta { display: grid; grid-template-columns: 1fr 1fr 150px; gap: 24px; }
.lbl { font-size: 11.5px; color: #6b7078; margin-bottom: 4px; }
.meta h3 { margin: 0 0 3px; font-size: 14px; }
.meta p { margin: 0; font-size: 12px; color: #3d4148; }
.due { border-left: 2px solid #b08d57; padding-left: 12px; }
.due strong { display: block; font-size: 15px; margin-top: 2px; }
.pill { display: inline-block; margin-top: 8px; padding: 2px 10px; border-radius: 99px; background: #f6eedf; color: #8a6a38; font-size: 11.5px; font-weight: 600; }
table { width: 100%; border-collapse: collapse; margin-top: 22px; }
th { background: #f3f4f6; font-size: 11.5px; color: #6b7078; text-align: left; padding: 9px 10px; }
th:first-child { border-radius: 8px 0 0 8px; }
th:last-child { border-radius: 0 8px 8px 0; }
td { padding: 11px 10px; border-bottom: 1px solid #e3e5e8; vertical-align: top; }
td:first-child { color: #6b7078; }
.r { text-align: right; }
.nm b { display: block; font-weight: 500; }
.nm small { display: block; color: #6b7078; font-size: 11.5px; }
.tag { display: inline-block; padding: 1px 8px; border-radius: 5px; border: 1px solid #e3e5e8; color: #8a6a38; font-size: 11px; font-weight: 600; }
.sum { font-weight: 600; }
.low { display: grid; grid-template-columns: 1fr 262px; gap: 22px; margin-top: 22px; }
.pay { border: 1px solid #e3e5e8; border-radius: 12px; padding: 16px; }
.pay h4 { margin: 0 0 8px; font-size: 13px; }
.pay dl { display: grid; grid-template-columns: 110px 1fr; gap: 3px 10px; margin: 0; font-size: 12px; }
.pay dt { color: #6b7078; }
.pay p { margin: 8px 0 0; font-size: 12px; }
.total { border-radius: 14px; background: #1c1e22; color: #fff; padding: 18px 20px; }
.total .row { display: flex; justify-content: space-between; font-size: 12px; color: #b9bdc4; padding: 3px 0; }
.total .row b { color: #fff; font-weight: 500; }
.total .row.vat { margin-top: 8px; padding: 7px 10px; border-radius: 8px; background: rgba(212, 175, 55, 0.22); }
.total .row.vat span, .total .row.vat b { color: #dcc08e; font-weight: 700; }
.total .big { margin-top: 12px; padding-top: 12px; border-top: 1px solid rgba(255, 255, 255, 0.14); }
.total .big span { font-size: 12px; color: #b9bdc4; }
.total .big strong { display: block; font-size: 30px; color: #dcc08e; letter-spacing: -0.03em; line-height: 1.15; }
.total .big em { display: block; margin-top: 4px; font-style: normal; font-size: 11.5px; color: #b9bdc4; }
.note { margin-top: 16px; font-size: 11.5px; color: #6b7078; }
.sign { margin-top: auto; padding-top: 26px; display: grid; grid-template-columns: 1fr 1fr 96px; gap: 28px; align-items: end; }
.line { border-bottom: 1px solid #1c1e22; height: 34px; }
.sign small { display: block; margin-top: 5px; color: #6b7078; font-size: 11.5px; }
.stamp { width: 88px; height: 88px; border: 1.5px dashed #e3e5e8; border-radius: 50%; display: grid; place-items: center; color: #b5b9bf; justify-self: end; }
.foot { margin-top: 18px; padding-top: 10px; border-top: 1px solid #e3e5e8; display: flex; justify-content: space-between; font-size: 11px; color: #6b7078; }
.foot span + span { margin-left: 16px; }
@media (max-width: 760px) {
  .a4-sheet { padding: 20px; min-height: 0; }
  .head, .meta, .low { display: grid; grid-template-columns: 1fr; }
  .title { text-align: left; }
  table { display: block; overflow-x: auto; }
}
</style>

<style>
.pay + .pay { margin-top: 8px; }
.pay h5 { margin: 8px 0 2px; }
.pay dd, .delivery-notes { overflow-wrap: anywhere; }
.pay .delivery-notes { white-space: pre-wrap; margin: 0; }
@media print {
  @page { size: A4; margin: 0; }
  body * { visibility: hidden !important; }
  .a4-sheet, .a4-sheet * { visibility: visible !important; }
  .a4-sheet {
    position: absolute !important;
    left: 0 !important;
    top: 0 !important;
    width: 210mm !important;
    max-width: none !important;
    margin: 0 !important;
    box-shadow: none !important;
  }
  .doc-toolbar { display: none !important; }
}
</style>
