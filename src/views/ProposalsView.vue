<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { motion } from 'motion-v'
import { crm } from '../data/store'
import {
  catalog,
  mockAddItem,
  mockCreate,
  mockGet,
  mockPost,
  mockRemoveItem,
  mockSend,
  mockSetClient,
  mockSetDelivery,
  mockSetDiscount,
  mockSetDoc,
  mockSetPurchase,
  mockSetShip,
  mockShip,
  mockUpdateItem,
  proposalBook,
} from '../data/proposals'
import { proposalsApi, type DocType, type Proposal, type ProposalItem } from '../port/proposals'
import { isMockMode } from '../port/mode'
import { priceQuote } from '../utils/kpPricing'
import { proposalClientUrl, type ClientDocKind } from '../utils/proposalLinks'
import { includedVat, VAT_PERCENT } from '../utils/vat'

const route = useRoute()
const mock = isMockMode()
const docType = ref<DocType>('invoice')
const currentId = ref<number | null>(null)
const current = ref<Proposal | null>(null)
const useManual = ref(false)
const anonymous = ref(false)
const manual = ref({ name: '', email: '', requisites: '' })
const leadId = ref('')
const discount = ref(0)
const deliveryDraft = ref('')
const manualItem = ref({ name: '', price: 0, qty: 1 })
const catalogQuery = ref('')
const notice = ref('')
const error = ref('')
const shipOpen = ref(false)
const sellerKind = ref<'ooo' | 'ip'>('ooo')
const shipMethod = ref<'' | 'самовывоз' | 'служба доставки'>('')
const deliveryTerm = ref('3–5 рабочих дней')
const paymentTerms = ref<'' | 'prepay' | 'postpay'>('')
const busy = ref(false)

const deals = computed(() => crm.deals)
const filteredCatalog = computed(() => {
  const query = catalogQuery.value.trim().toLowerCase()
  return catalog.filter((item) => !query || `${item.sku} ${item.type} ${item.brand}`.toLowerCase().includes(query))
})
const items = computed(() => [...(current.value?.items ?? [])].sort((a, b) => a.id - b.id))
const priced = computed(() => priceQuote(
  items.value.map((item) => ({ qty: item.qty, priceFinal: item.price_final, purchase: item.purchase_price })),
  Number(current.value?.delivery_sum) || 0,
  current.value?.discount_global || discount.value || 0,
))
const subtotal = computed(() => items.value.reduce((sum, item) => sum + item.qty * item.price_base, 0))
const vat = computed(() => includedVat(priced.value.clientTotal))
const showVat = computed(() => docType.value === 'kp' || docType.value === 'both')
const heading = computed(() => (docType.value === 'kp' ? 'Коммерческое предложение' : docType.value === 'both' ? 'Счёт и КП' : 'Счёт на оплату'))
const history = ref<Proposal[]>([])
const historyRows = computed(() => (mock ? proposalBook.list : history.value))
const shipSummary = computed(() => {
  const proposal = current.value
  if (!proposal?.delivery_method) return ''
  const who = proposal.seller_kind === 'ip' ? 'ИП' : proposal.seller_kind === 'ooo' ? 'ООО' : ''
  const how = proposal.delivery_method === 'самовывоз' ? 'самовывоз' : 'служба доставки'
  const pay = proposal.payment_terms === 'prepay' ? 'предоплата' : proposal.payment_terms === 'postpay' ? 'постоплата' : ''
  return [who, how, proposal.delivery_term, pay].filter(Boolean).join(' · ')
})

function money(value: number): string {
  return value.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function statusText(status: string): string {
  if (status === 'sent') return 'Отправлено'
  if (status === 'draft') return 'Черновик'
  if (status === 'shipped') return 'Отгружено'
  if (status === 'accepted') return 'Принято'
  return status
}

function docNumber(proposal: Proposal): string {
  if (proposal.doc_type === 'invoice') return `СЧ-2026/${proposal.id}`
  return `KP-${proposal.seq_num || proposal.id}`
}

function lineTitle(item: ProposalItem): string {
  return item.manual_name || item.sku || 'позиция'
}

function inputValue(event: Event): string {
  return (event.target as HTMLInputElement).value
}

function setDocType(event: Event) {
  const value = inputValue(event)
  docType.value = value === 'kp' || value === 'both' ? value : 'invoice'
}

async function loadHistory() {
  if (mock) return
  const { data } = await proposalsApi.list()
  history.value = data
}

function applyCurrent(proposal: Proposal | null) {
  current.value = proposal
  if (!proposal) return
  const kind = proposal.doc_type
  docType.value = kind === 'kp' || kind === 'both' || kind === 'invoice' ? kind : 'invoice'
  discount.value = proposal.discount_global || 0
  deliveryDraft.value = proposal.delivery_sum ? String(proposal.delivery_sum) : ''
  anonymous.value = !!proposal.anonymous
  manual.value = {
    name: proposal.manual_client_name || '',
    email: proposal.manual_client_email || '',
    requisites: proposal.manual_client_requisites || '',
  }
  useManual.value = !!(manual.value.name || manual.value.email || manual.value.requisites)
  leadId.value = proposal.lead_id == null ? '' : String(proposal.lead_id)
}

async function refresh() {
  if (!currentId.value) return
  if (mock) {
    applyCurrent(mockGet(currentId.value))
    return
  }
  const { data } = await proposalsApi.get(currentId.value)
  applyCurrent(data)
  await loadHistory()
}

async function createProposal() {
  const deal = deals.value.find((item) => item.id === leadId.value)
  const payload = {
    client_id: null,
    lead_id: /^\d+$/.test(leadId.value) ? Number(leadId.value) : null,
    title: `${docType.value === 'kp' ? 'КП' : 'Счёт'} от 2026-11-28`,
    discount_global: discount.value,
    manual_client_name: useManual.value ? manual.value.name : '',
    manual_client_email: useManual.value ? manual.value.email : '',
    manual_client_requisites: useManual.value ? manual.value.requisites : '',
    anonymous: anonymous.value,
    doc_type: docType.value,
    lead_name: deal?.company || '',
  }
  busy.value = true
  error.value = ''
  try {
    if (mock) {
      const created = mockCreate(payload)
      currentId.value = created.proposal_id
      if (deal) mockSetClient(created.proposal_id, { ...payload, lead_id: deal.id, lead_name: deal.company })
      notice.value = `Документ KP-${created.seq_num} создан`
    } else {
      const { data } = await proposalsApi.create(payload)
      currentId.value = data.proposal_id
      notice.value = `Документ #${data.seq_num ?? data.proposal_id} создан`
    }
    await refresh()
  } catch {
    error.value = 'Не удалось создать документ'
  } finally {
    busy.value = false
  }
}

async function ensure() {
  if (!currentId.value) await createProposal()
}

async function addSku(skuId: number) {
  await ensure()
  if (!currentId.value) return
  const sku = catalog.find((item) => item.id === skuId)
  if (!sku) return
  if (mock) mockAddItem(currentId.value, { sku_id: sku.id, qty: 1, discount_item: 0 })
  else await proposalsApi.addItem(currentId.value, { sku_id: sku.id, qty: 1, discount_item: 0 })
  await refresh()
}

async function addManual() {
  const name = manualItem.value.name.trim()
  if (!name) {
    error.value = 'Введите название позиции'
    return
  }
  await ensure()
  if (!currentId.value) return
  const data = { sku_id: null, qty: manualItem.value.qty || 1, discount_item: 0, manual_name: name, manual_price: manualItem.value.price }
  if (mock) mockAddItem(currentId.value, data)
  else await proposalsApi.addItem(currentId.value, data)
  manualItem.value = { name: '', price: 0, qty: 1 }
  await refresh()
}

async function changeQty(item: ProposalItem, qty: number) {
  if (!currentId.value) return
  const data = { sku_id: item.sku_id, qty: Math.max(1, qty), discount_item: item.discount_item, manual_name: item.manual_name, manual_price: item.price_base }
  if (mock) mockUpdateItem(currentId.value, item.id, data)
  else await proposalsApi.updateItem(currentId.value, item.id, data)
  await refresh()
}

async function changeDiscount(item: ProposalItem, value: number) {
  if (!currentId.value) return
  const discountItem = Math.max(0, Math.min(100, value))
  const data = { sku_id: item.sku_id, qty: item.qty, discount_item: discountItem, manual_name: item.manual_name, manual_price: item.price_base }
  if (mock) mockUpdateItem(currentId.value, item.id, data)
  else await proposalsApi.updateItem(currentId.value, item.id, data)
  await refresh()
}

async function changePurchase(item: ProposalItem, raw: string) {
  if (!currentId.value) return
  const text = raw.trim().replace(',', '.')
  const purchase = text === '' ? null : Number(text)
  if (text !== '' && Number.isNaN(purchase)) return
  if (mock) mockSetPurchase(currentId.value, item.id, purchase)
  else await proposalsApi.setPurchase(currentId.value, item.id, purchase)
  await refresh()
}

async function removeLine(itemId: number) {
  if (!currentId.value) return
  if (mock) mockRemoveItem(currentId.value, itemId)
  else await proposalsApi.removeItem(currentId.value, itemId)
  await refresh()
}

async function applyDiscount() {
  if (!currentId.value) return
  if (mock) mockSetDiscount(currentId.value, discount.value)
  else await proposalsApi.setDiscount(currentId.value, discount.value)
  await refresh()
}

async function applyDelivery() {
  if (!currentId.value) {
    error.value = 'Сначала создайте документ'
    return
  }
  const amount = deliveryDraft.value.trim() === '' ? 0 : Number(deliveryDraft.value.replace(',', '.'))
  if (Number.isNaN(amount) || amount < 0) {
    error.value = 'Укажите сумму доставки'
    return
  }
  if (mock) mockSetDelivery(currentId.value, amount)
  else await proposalsApi.setDelivery(currentId.value, amount)
  await refresh()
}

function openShip() {
  const proposal = current.value
  sellerKind.value = proposal?.seller_kind === 'ip' ? 'ip' : 'ooo'
  shipMethod.value = proposal?.delivery_method === 'самовывоз' ? 'самовывоз' : proposal?.delivery_method ? 'служба доставки' : ''
  deliveryTerm.value = proposal?.delivery_term || '3–5 рабочих дней'
  paymentTerms.value = proposal?.payment_terms === 'postpay' ? 'postpay' : proposal?.payment_terms === 'prepay' ? 'prepay' : ''
  shipOpen.value = true
}

async function confirmShip() {
  if (!currentId.value) return
  if (!shipMethod.value || !paymentTerms.value) {
    error.value = 'Выберите доставку и оплату'
    return
  }
  const data = {
    seller_kind: sellerKind.value,
    delivery_method: shipMethod.value,
    transport_company: '',
    delivery_term: deliveryTerm.value.trim(),
    payment_terms: paymentTerms.value,
  }
  if (mock) mockSetShip(currentId.value, data)
  else await proposalsApi.setShipmentChoice(currentId.value, data)
  shipOpen.value = false
  await refresh()
}

async function rememberDoc() {
  if (!currentId.value) return
  if (mock) mockSetDoc(currentId.value, docType.value)
  else await proposalsApi.setDocType(currentId.value, docType.value)
}

async function sendEmail() {
  if (!currentId.value) return
  const email = manual.value.email.trim()
  if (mock) mockSend(currentId.value)
  else await proposalsApi.send(currentId.value, { recipient_email: email || undefined, subject: heading.value })
  notice.value = email ? `Отправлено на ${email}` : 'Документ отмечен отправленным'
  await refresh()
}

async function postInvoice() {
  if (!currentId.value) return
  if (mock) {
    const result = mockPost(currentId.value)
    notice.value = result.already ? `${result.number} уже проведён` : `${result.number} проведён`
  } else {
    const { data } = await proposalsApi.post(currentId.value)
    notice.value = data.already ? `${data.number} уже проведён` : `${data.number} проведён`
  }
  await refresh()
}

async function shipDocument() {
  if (!currentId.value || !current.value?.email_sent) return
  if (mock) {
    const count = mockShip(currentId.value)
    notice.value = `Отгружено позиций: ${count}`
  } else {
    const { data } = await proposalsApi.shipProposal(currentId.value)
    notice.value = `Отгружено позиций: ${data.items_shipped}`
  }
  await refresh()
}

function openClient(kind: ClientDocKind) {
  if (!currentId.value || !current.value) return
  if (!current.value.seller_kind || !current.value.delivery_method) {
    openShip()
    error.value = 'Сначала выберите юрлицо и доставку'
    return
  }
  if (!mock) {
    window.open(proposalClientUrl(currentId.value, kind, current.value.public_token), '_blank', 'noopener')
    return
  }
  const sheet = document.getElementById('doc-sheet')
  if (sheet) sheet.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

async function copyClient(kind: ClientDocKind) {
  if (!currentId.value || !current.value) return
  const url = proposalClientUrl(currentId.value, kind, current.value.public_token)
  try {
    await navigator.clipboard.writeText(url)
    notice.value = kind === 'invoice' ? 'Ссылка на счёт скопирована' : 'Ссылка на КП скопирована'
  } catch {
    error.value = 'Не удалось скопировать ссылку'
  }
}

async function downloadPdf() {
  if (!currentId.value) return
  if (mock) {
    window.print()
    return
  }
  busy.value = true
  try {
    const kind = docType.value === 'kp' ? 'kp' : 'invoice'
    await proposalsApi.generatePdf(currentId.value, kind)
    const started = Date.now()
    while (Date.now() - started < 15000) {
      const { data } = await proposalsApi.getPdfStatus(currentId.value)
      if (data.status === 'ready' && data.download_url) {
        window.open(data.download_url, '_blank')
        return
      }
      if (data.status === 'failed') {
        error.value = data.error || 'Ошибка генерации PDF'
        return
      }
      await new Promise((resolve) => window.setTimeout(resolve, 2000))
    }
    error.value = 'PDF не успел подготовиться'
  } catch {
    error.value = 'Ошибка генерации PDF'
  } finally {
    busy.value = false
  }
}

function reset() {
  currentId.value = null
  current.value = null
  discount.value = 0
  deliveryDraft.value = ''
  notice.value = ''
  error.value = ''
}

async function openDraft(id: number) {
  currentId.value = id
  if (mock) applyCurrent(mockGet(id))
  else {
    const { data } = await proposalsApi.get(id)
    applyCurrent(data)
  }
  notice.value = current.value ? `Открыт ${docNumber(current.value)}` : ''
}

watch(docType, () => { void rememberDoc() })

onMounted(() => { void loadHistory() })

watch(
  () => route.query.draft,
  (value) => {
    const id = Number(value)
    if (id) void openDraft(id)
  },
  { immediate: true },
)

watch(
  () => route.query.lead,
  (value) => {
    if (typeof value === 'string' && value) leadId.value = value
  },
  { immediate: true },
)

watch(
  () => [route.query.doc, route.query.invoice, route.query.kp],
  () => {
    if (route.query.invoice === '1') docType.value = 'invoice'
    else if (route.query.kp === '1' || route.query.doc === 'kp') docType.value = 'kp'
    else if (route.query.doc === 'both') docType.value = 'both'
    else if (route.query.doc === 'invoice') docType.value = 'invoice'
  },
  { immediate: true },
)
</script>

<template>
  <motion.div class="view" :initial="{ opacity: 0, y: 12 }" :animate="{ opacity: 1, y: 0 }" :transition="{ duration: 0.28 }">
    <header class="page-head">
      <div>
        <h1>{{ heading }}</h1>
        <p class="note">{{ current ? docNumber(current) : 'Новый документ' }} · нумерация KP и СЧ, как в бланке</p>
      </div>
      <div class="tools">
        <select class="field slim" :value="docType" aria-label="Тип документа" @change="setDocType">
          <option value="invoice">Счёт</option>
          <option value="kp">КП</option>
          <option value="both">Счёт + КП</option>
        </select>
        <button type="button" class="btn-ghost" @click="reset">Новый</button>
        <button type="button" class="btn-primary" :disabled="!currentId" @click="sendEmail">Отправить</button>
      </div>
    </header>

    <p v-if="notice" class="banner">{{ notice }}</p>
    <p v-if="error" class="banner bad">{{ error }}</p>

    <section class="glass panel">
      <div class="row">
        <div class="seg">
          <button type="button" :class="{ on: !useManual }" @click="useManual = false">Из лидов</button>
          <button type="button" :class="{ on: useManual }" @click="useManual = true">Вручную</button>
        </div>
        <label class="check"><input v-model="anonymous" type="checkbox" /> Обезличенное</label>
        <label class="grow">
          <span>Email получателя</span>
          <input v-model="manual.email" class="field" type="email" />
        </label>
      </div>
      <div class="grid">
        <label v-if="!useManual">
          <span>Компания из лидов</span>
          <select v-model="leadId" class="field">
            <option value="">Без лида</option>
            <option v-for="deal in deals" :key="deal.id" :value="deal.id">{{ deal.company }}</option>
          </select>
        </label>
        <template v-else>
          <label>
            <span>Название компании</span>
            <input v-model="manual.name" class="field" />
          </label>
          <label class="wide">
            <span>Реквизиты</span>
            <textarea v-model="manual.requisites" class="field" rows="3"></textarea>
          </label>
        </template>
        <label>
          <span>Глобальная скидка, %</span>
          <span class="split">
            <input v-model.number="discount" class="field" type="number" min="0" max="100" />
            <button type="button" class="btn-ghost" @click="applyDiscount">Применить</button>
          </span>
        </label>
        <label>
          <span>Доставка клиенту, ₽</span>
          <span class="split">
            <input v-model="deliveryDraft" class="field" inputmode="decimal" />
            <button type="button" class="btn-primary" @click="applyDelivery">В цены</button>
          </span>
        </label>
        <label>
          <span>Юрлицо и доставка</span>
          <button type="button" class="field choice" @click="openShip">{{ shipSummary || 'Выбрать…' }}</button>
        </label>
      </div>
      <div class="row">
        <button type="button" class="btn-ghost" :disabled="!currentId" @click="openClient('invoice')">Открыть счёт</button>
        <button type="button" class="btn-ghost" :disabled="!currentId" @click="copyClient('invoice')">Ссылка счёта</button>
        <button type="button" class="btn-ghost" :disabled="!currentId" @click="openClient('kp')">Открыть КП</button>
        <button type="button" class="btn-ghost" :disabled="!currentId" @click="copyClient('kp')">Ссылка КП</button>
        <button type="button" class="btn-ghost" :disabled="!currentId || busy" @click="downloadPdf">{{ busy ? 'Генерация…' : 'Скачать PDF' }}</button>
        <button v-if="docType !== 'kp'" type="button" class="btn-primary" :disabled="!currentId || current?.posted" @click="postInvoice">{{ current?.posted ? 'Проведён' : 'Провести' }}</button>
        <button v-if="current?.email_sent && current?.lead_id && current?.status !== 'shipped'" type="button" class="btn-ghost" @click="shipDocument">Отгрузить</button>
      </div>
    </section>

    <div class="split-grid">
      <section class="glass panel">
        <h2>Каталог позиций</h2>
        <input v-model="catalogQuery" class="field" placeholder="Артикул, тип или бренд" aria-label="Поиск по каталогу" />
        <div class="scroll">
          <table>
            <thead>
              <tr><th>Артикул</th><th>Тип</th><th>d×D×B</th><th>Бренд</th><th>Цена</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-for="sku in filteredCatalog" :key="sku.id">
                <td>{{ sku.sku }}</td>
                <td>{{ sku.type }}</td>
                <td>{{ sku.d }}×{{ sku.D }}×{{ sku.B }}</td>
                <td>{{ sku.brand }}</td>
                <td class="num">{{ sku.price.toLocaleString('ru-RU') }} ₽</td>
                <td><button type="button" class="btn-primary tiny" @click="addSku(sku.id)">+</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="glass panel">
        <h2>Текущий {{ docType === 'kp' ? 'КП' : docType === 'both' ? 'счёт + КП' : 'счёт' }} <span v-if="current">{{ docNumber(current) }}</span></h2>
        <div class="manual">
          <input v-model="manualItem.name" class="field" placeholder="Название позиции" aria-label="Название позиции" />
          <input v-model.number="manualItem.price" class="field" type="number" min="0" step="0.01" aria-label="Цена" />
          <input v-model.number="manualItem.qty" class="field" type="number" min="1" aria-label="Количество" />
          <button type="button" class="btn-primary" @click="addManual">Добавить</button>
        </div>
        <table>
          <thead>
            <tr><th>Позиция</th><th>Кол</th><th>Скидка</th><th>Цена</th><th>Закупка</th><th></th></tr>
          </thead>
          <tbody>
            <tr v-if="items.length === 0"><td colspan="6" class="empty">Позиций пока нет</td></tr>
            <tr v-for="(item, index) in items" :key="item.id">
              <td>{{ lineTitle(item) }}<small v-if="item.sku">{{ item.sku }}</small></td>
              <td><input class="tiny-input" type="number" min="1" :value="item.qty" @change="changeQty(item, Number(inputValue($event)))" /></td>
              <td><input class="tiny-input" type="number" min="0" max="100" :value="item.discount_item" @change="changeDiscount(item, Number(inputValue($event)))" /></td>
              <td class="num">{{ money(priced.lines[index]?.clientUnit || 0) }}</td>
              <td><input class="tiny-input" :value="item.purchase_price ?? ''" @change="changePurchase(item, inputValue($event))" /></td>
              <td><button type="button" class="text" @click="removeLine(item.id)">✕</button></td>
            </tr>
          </tbody>
        </table>
        <dl class="totals">
          <div><dt>Сумма без скидки</dt><dd>{{ Math.round(subtotal).toLocaleString('ru-RU') }} ₽</dd></div>
          <div><dt>Глобальная скидка</dt><dd>{{ current?.discount_global || 0 }}%</dd></div>
          <div v-if="(current?.delivery_sum || 0) > 0"><dt>Доставка в ценах</dt><dd>{{ money(current?.delivery_sum || 0) }} ₽</dd></div>
          <div class="grand"><dt>Итого</dt><dd>{{ money(priced.clientTotal) }} ₽</dd></div>
          <div v-if="showVat"><dt>В том числе НДС {{ VAT_PERCENT }}%</dt><dd>{{ money(vat) }} ₽</dd></div>
          <div><dt>Маржа без доставки</dt><dd>{{ priced.margin == null ? '—' : `${money(priced.margin)} ₽` }}</dd></div>
        </dl>
      </section>
    </div>

    <section id="doc-sheet" class="sheet">
      <header>
        <div>
          <strong>Компонент Сервис</strong>
          <p>{{ docType === 'kp' ? 'Коммерческое предложение' : 'Счёт на оплату' }}</p>
        </div>
        <div>
          <b>{{ current ? docNumber(current) : '—' }}</b>
          <p>28.11.2026</p>
        </div>
      </header>
      <p>Клиент: {{ anonymous ? 'Клиент' : (useManual ? manual.name : (deals.find((deal) => deal.id === leadId)?.company || current?.client_name || '—')) }}</p>
      <table>
        <thead><tr><th>Позиция</th><th>Кол</th><th>Цена</th><th>Сумма</th></tr></thead>
        <tbody>
          <tr v-for="(item, index) in items" :key="item.id">
            <td>{{ lineTitle(item) }}</td>
            <td>{{ item.qty }}</td>
            <td>{{ money(priced.lines[index]?.clientUnit || 0) }}</td>
            <td>{{ money(priced.lines[index]?.clientSum || 0) }}</td>
          </tr>
        </tbody>
      </table>
      <p class="grand-line">Итого: {{ money(priced.clientTotal) }} ₽</p>
      <p v-if="showVat">В том числе НДС {{ VAT_PERCENT }}%: {{ money(vat) }} ₽</p>
      <p v-else>Счёт без отдельной строки НДС. Сумма к оплате уже включает налог, если он есть в цене.</p>
      <button type="button" class="btn-ghost" @click="downloadPdf">Печать</button>
    </section>

    <section class="glass panel">
      <h2>История КП</h2>
      <table>
        <thead>
          <tr><th>№</th><th>Клиент</th><th>Дата</th><th>Сумма</th><th>Статус</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="proposal in historyRows" :key="proposal.id">
            <td>{{ docNumber(proposal) }}</td>
            <td>{{ proposal.client_name || '—' }}</td>
            <td>{{ (proposal.created_at || '').slice(0, 10) }}</td>
            <td class="num">{{ Math.round(proposal.total_amount).toLocaleString('ru-RU') }} ₽</td>
            <td>{{ statusText(proposal.status) }}<template v-if="proposal.posted"> · проведён</template></td>
            <td><button type="button" class="btn-ghost tiny" @click="openDraft(proposal.id)">Открыть</button></td>
          </tr>
        </tbody>
      </table>
    </section>

    <div v-if="shipOpen" class="modal" @click.self="shipOpen = false">
      <div class="dialog" role="dialog" aria-label="Юрлицо и доставка">
        <h2>Кто выставляет и как везём</h2>
        <div class="seg">
          <button type="button" :class="{ on: sellerKind === 'ooo' }" @click="sellerKind = 'ooo'">ООО</button>
          <button type="button" :class="{ on: sellerKind === 'ip' }" @click="sellerKind = 'ip'">ИП</button>
        </div>
        <div class="seg">
          <button type="button" :class="{ on: shipMethod === 'самовывоз' }" @click="shipMethod = 'самовывоз'">Самовывоз</button>
          <button type="button" :class="{ on: shipMethod === 'служба доставки' }" @click="shipMethod = 'служба доставки'">Служба доставки</button>
        </div>
        <label>
          <span>Срок поставки</span>
          <input v-model="deliveryTerm" class="field" maxlength="200" />
        </label>
        <div class="seg">
          <button type="button" :class="{ on: paymentTerms === 'prepay' }" @click="paymentTerms = 'prepay'">Предоплата</button>
          <button type="button" :class="{ on: paymentTerms === 'postpay' }" @click="paymentTerms = 'postpay'">Постоплата</button>
        </div>
        <div class="row">
          <button type="button" class="btn-ghost" @click="shipOpen = false">Отмена</button>
          <button type="button" class="btn-primary" @click="confirmShip">В бланк</button>
        </div>
      </div>
    </div>
  </motion.div>
</template>

<style scoped>
.view { display: flex; flex-direction: column; gap: 14px; }
.page-head, .row, .split, .tools { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.page-head { justify-content: space-between; }
.tools { margin-left: auto; }
.grow { flex: 1; min-width: 180px; display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); }
.slim { width: auto; }
.panel { padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.grid, .split-grid { display: grid; gap: 12px; }
.grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.split-grid { grid-template-columns: 1.1fr 0.9fr; }
label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); }
.wide { grid-column: 1 / -1; }
.choice { text-align: left; cursor: pointer; }
.check { flex-direction: row; align-items: center; gap: 6px; }
.banner { margin: 0; padding: 10px 12px; border-radius: 12px; background: var(--lead-bg); border: 1px solid var(--lead-line); }
.banner.bad { color: #b3453e; }
h2 { font-size: 16px; }
.scroll { overflow: auto; max-height: 320px; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid var(--hairline); vertical-align: top; }
th { color: var(--muted); font-size: 11px; font-weight: 700; }
.num { text-align: right; font-variant-numeric: tabular-nums; }
.manual { display: grid; grid-template-columns: 1fr 110px 72px auto; gap: 8px; }
.tiny { padding: 4px 8px; }
.tiny-input { width: 64px; border-radius: 8px; border: 1px solid var(--line); background: var(--field); padding: 4px; }
.text { border: 0; background: transparent; color: var(--muted); }
td small { display: block; color: var(--muted); }
.empty { color: var(--muted); text-align: center; }
.totals { margin: 0; }
.totals div, .grand-line { display: flex; justify-content: space-between; gap: 12px; padding: 4px 0; }
.grand, .grand-line { font-weight: 800; }
.sheet {
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  border-radius: 20px;
  box-shadow: var(--shadow);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.sheet header { display: flex; justify-content: space-between; gap: 12px; }
.modal { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: color-mix(in srgb, var(--bg-1) 28%, transparent); padding: 16px; }
.dialog {
  width: min(420px, 100%);
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  border-radius: 20px;
  box-shadow: var(--shadow);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
@media (max-width: 980px) {
  .grid, .split-grid, .manual { grid-template-columns: 1fr; }
}
</style>
