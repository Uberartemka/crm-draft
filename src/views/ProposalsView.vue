<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useOverlay } from '../composables/overlay'
import { useRoute } from 'vue-router'
import { motion } from 'motion-v'
import { showDocument } from '../data/documents'
import { presentProposal, proposalItemArticle, proposalItemTitle, rememberProposalArticle, rememberProposalDelivery, rememberProposalOrder } from '../data/proposalPresentation'
import { crm } from '../data/store'
import {
  catalog,
  mockAddItem,
  mockCreate,
  mockGet,
  mockPost,
  mockRemoveItem,
  mockReorderItems,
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
import { proposalsApi, type DocType, type NomenclatureItem, type Proposal, type ProposalItem, type ProposalItemInput } from '../port/proposals'
import { isMockMode } from '../port/mode'
import { priceQuote } from '../utils/kpPricing'
import type { ClientDocKind } from '../utils/proposalLinks'
import { includedVat, VAT_PERCENT } from '../utils/vat'

const props = defineProps<{ leadContext?: { id: string; name: string }; draftId?: number }>()
const emit = defineEmits<{ close: [] }>()
const route = useRoute()
const mock = isMockMode()
const docType = ref<DocType>('invoice')
const currentId = ref<number | null>(null)
const current = ref<Proposal | null>(null)
const useManual = ref(false)
const anonymous = ref(false)
const manual = ref({ name: '', email: '', requisites: '' })
const leadId = ref(props.leadContext?.id ?? '')
const discount = ref(0)
const deliveryDraft = ref('')
const manualItem = ref({ name: '', price: 0, qty: 1 })
const catalogQuery = ref('')
const nomenclature = ref<NomenclatureItem[]>([])
const catalogStatus = ref('')
const draggedId = ref<number | null>(null)
const dropTarget = ref<{ id: number; after: boolean } | null>(null)
const notice = ref('')
const error = ref('')
const shipOpen = ref(false)
useOverlay(() => shipOpen.value)
const sellerKind = ref<'ooo' | 'ip'>('ooo')
const shipMethod = ref<'' | 'самовывоз' | 'служба доставки'>('')
const deliveryTerm = ref('3–5 рабочих дней')
const deliveryAddress = ref('')
const warrantyTerm = ref('')
const deliveryNotes = ref('')
const openAfterTerms = ref(false)
const paymentTerms = ref<'' | 'prepay' | 'postpay'>('')
const busy = ref(false)

const deals = computed(() => crm.deals)
const filteredCatalog = computed(() => {
  const query = catalogQuery.value.trim().toLowerCase()
  return catalog.filter((item) => !query || `${item.sku} ${item.type} ${item.brand}`.toLowerCase().includes(query))
})
const items = computed(() => current.value?.items ?? [])

watch(catalogQuery, (value, _, onCleanup) => {
  if (mock) return
  const query = value.trim()
  nomenclature.value = []
  catalogStatus.value = ''
  if (!query) return
  let outdated = false
  const timer = window.setTimeout(async () => {
    catalogStatus.value = 'Поиск в каталоге 1С…'
    try {
      const { data } = await proposalsApi.searchNomenclature(query)
      if (outdated) return
      nomenclature.value = data
      catalogStatus.value = data.length ? '' : 'Ничего не найдено'
    } catch {
      if (!outdated) catalogStatus.value = 'Каталог 1С недоступен'
    }
  }, 250)
  onCleanup(() => {
    outdated = true
    window.clearTimeout(timer)
  })
})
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
  return proposalItemTitle(item)
}

function inputValue(event: Event): string {
  return (event.target as HTMLInputElement).value
}

function setDocType(event: Event) {
  const value = inputValue(event)
  docType.value = value === 'kp' || value === 'both' ? value : 'invoice'
}

async function loadHistory() {
  if (mock || props.leadContext) return
  const { data } = await proposalsApi.list()
  history.value = data
}

function applyCurrent(proposal: Proposal | null) {
  current.value = proposal && !mock ? presentProposal(proposal) : proposal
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
  leadId.value = props.leadContext?.id ?? (proposal.lead_id == null ? '' : String(proposal.lead_id))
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
    lead_name: props.leadContext?.name ?? deal?.company ?? '',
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
  if (mock) mockAddItem(currentId.value, { sku_id: sku.id, qty: 1, discount_item: 0, manual_name: `${sku.type} ${sku.sku}`, nomen_guid: `demo-nomen-${sku.id}` })
  else await proposalsApi.addItem(currentId.value, { sku_id: sku.id, qty: 1, discount_item: 0 })
  await refresh()
}

async function addNomenclature(row: NomenclatureItem) {
  const price = row.price
  if (!row.guid || !row.name.trim() || typeof price !== 'number' || !Number.isFinite(price) || price <= 0 || busy.value) return
  await ensure()
  const id = currentId.value
  if (!id || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const { data } = await proposalsApi.addItem(id, {
      sku_id: null, nomen_guid: row.guid, qty: 1, discount_item: 0, manual_name: row.name, manual_price: price,
    })
    if (row.article && !rememberProposalArticle(id, data.item_id, row.article)) {
      error.value = 'Позиция добавлена. Браузер не сохранил артикул для предпросмотра.'
    }
    if (currentId.value === id) await refresh()
  } catch {
    error.value = 'Не удалось добавить позицию из 1С'
  } finally {
    busy.value = false
  }
}

async function saveLineEdit(item: ProposalItem, input: ProposalItemInput, message: string) {
  const id = currentId.value
  if (!id || busy.value) return false
  busy.value = true
  error.value = ''
  try {
    if (mock) mockUpdateItem(id, item.id, input)
    else await proposalsApi.updateItem(id, item.id, input)
    if (currentId.value === id) await refresh()
    return true
  } catch {
    error.value = message
    return false
  } finally {
    busy.value = false
  }
}

async function renameLine(item: ProposalItem, event: Event) {
  const field = event.target as HTMLInputElement
  const name = field.value.trim()
  const original = lineTitle(item)
  if (!item.nomen_guid || !name || name === original || busy.value) {
    field.value = original
    if (!name) error.value = 'Введите наименование позиции'
    return
  }
  const saved = await saveLineEdit(item, {
    qty: item.qty, discount_item: item.discount_item, manual_name: name,
  }, 'Не удалось сохранить наименование')
  field.value = saved ? name : original
}

function reorderLine(id: number, index: number) {
  const proposal = current.value
  if (!proposal || index < 0 || index >= items.value.length || busy.value) return
  const from = items.value.findIndex((item) => item.id === id)
  if (from < 0 || from === index) return
  const ordered = [...items.value]
  const [item] = ordered.splice(from, 1)
  if (!item) return
  ordered.splice(index, 0, item)
  if (mock) {
    mockReorderItems(proposal.id, ordered)
  } else {
    current.value = { ...proposal, items: ordered }
    if (!rememberProposalOrder(proposal.id, ordered.map((row) => row.id))) {
      error.value = 'Порядок изменён в открытой форме. Браузер не смог его сохранить.'
    } else {
      notice.value = 'Порядок сохранён для предпросмотра в этом браузере'
    }
  }
}

function startLineDrag(id: number, event: DragEvent) {
  if (!event.dataTransfer || busy.value) {
    event.preventDefault()
    return
  }
  draggedId.value = id
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', String(id))
}

function overLine(id: number, event: DragEvent) {
  if (draggedId.value === null) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect()
  dropTarget.value = { id, after: event.clientY >= bounds.top + bounds.height / 2 }
}

function endLineDrag() {
  draggedId.value = null
  dropTarget.value = null
}

function dropLine(id: number, event: DragEvent) {
  if (draggedId.value === null) return
  overLine(id, event)
  const from = items.value.findIndex((item) => item.id === draggedId.value)
  const target = items.value.findIndex((item) => item.id === id)
  const insertion = target + (dropTarget.value?.after ? 1 : 0)
  if (from >= 0 && target >= 0) reorderLine(draggedId.value, insertion - (from < insertion ? 1 : 0))
  endLineDrag()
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

function changeQty(item: ProposalItem, qty: number) {
  if (!Number.isFinite(qty)) return
  void saveLineEdit(item, { qty: Math.max(1, qty), discount_item: item.discount_item }, 'Не удалось сохранить количество')
}

function changeDiscount(item: ProposalItem, value: number) {
  if (!Number.isFinite(value)) return
  const discountItem = Math.max(0, Math.min(100, value))
  void saveLineEdit(item, { qty: item.qty, discount_item: discountItem }, 'Не удалось сохранить скидку')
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

async function applyPricing() {
  const id = currentId.value
  if (!id || busy.value) return
  const nextDiscount = Number(discount.value)
  const nextDelivery = Number(deliveryDraft.value.trim().replace(',', '.'))
  if (!Number.isFinite(nextDiscount) || nextDiscount < 0 || nextDiscount > 100 || !Number.isFinite(nextDelivery) || nextDelivery < 0) {
    error.value = 'Укажите скидку от 0 до 100% и неотрицательную сумму доставки'
    return
  }

  busy.value = true
  error.value = ''
  notice.value = ''
  let discountSaved = false
  let deliverySaved = false
  try {
    if (mock) {
      mockSetDiscount(id, nextDiscount)
      mockSetDelivery(id, nextDelivery)
      discountSaved = true
      deliverySaved = true
    } else {
      // Both routes recalculate the document total. Keep the writes in order.
      discountSaved = await proposalsApi.setDiscount(id, nextDiscount).then(() => true, () => false)
      deliverySaved = await proposalsApi.setDelivery(id, nextDelivery).then(() => true, () => false)
    }
    if (currentId.value !== id) return
    try {
      await refresh()
    } catch {
      error.value = 'Не удалось обновить расчёт после сохранения. Откройте документ заново.'
    }
    if (currentId.value !== id) return
    if (!discountSaved) discount.value = nextDiscount
    if (!deliverySaved) deliveryDraft.value = String(nextDelivery)
    const outcome = discountSaved && deliverySaved ? ''
      : discountSaved ? 'Скидка сохранена. Не удалось сохранить доставку.'
      : deliverySaved ? 'Доставка сохранена. Не удалось сохранить скидку.'
      : 'Не удалось сохранить скидку и доставку.'
    if (outcome) error.value = [outcome, error.value].filter(Boolean).join(' ')
    if (!error.value) notice.value = 'Скидка и доставка применены'
  } finally {
    busy.value = false
  }
}

function openShip(openDocument = false) {
  const proposal = current.value
  error.value = ''
  openAfterTerms.value = openDocument
  deliveryAddress.value = proposal?.delivery_address || ''
  warrantyTerm.value = proposal?.warranty_term || ''
  deliveryNotes.value = proposal?.delivery_notes || ''
  sellerKind.value = proposal?.seller_kind === 'ip' ? 'ip' : 'ooo'
  shipMethod.value = proposal?.delivery_method === 'самовывоз' ? 'самовывоз' : proposal?.delivery_method ? 'служба доставки' : ''
  deliveryTerm.value = proposal?.delivery_term || '3–5 рабочих дней'
  paymentTerms.value = proposal?.payment_terms === 'postpay' ? 'postpay' : proposal?.payment_terms === 'prepay' ? 'prepay' : ''
  shipOpen.value = true
}

async function confirmShip() {
  const id = currentId.value
  if (!id || busy.value) return
  if (!shipMethod.value || !paymentTerms.value) {
    error.value = 'Выберите доставку и оплату'
    return
  }
  const data = {
    seller_kind: sellerKind.value,
    delivery_method: shipMethod.value,
    transport_company: current.value?.transport_company || '',
    delivery_term: deliveryTerm.value.trim(),
    payment_terms: paymentTerms.value,
  }
  const details = {
    delivery_address: deliveryAddress.value.trim(),
    warranty_term: warrantyTerm.value.trim(),
    delivery_notes: deliveryNotes.value.trim(),
  }
  busy.value = true
  error.value = ''
  try {
    if (mock) mockSetShip(id, { ...data, ...details })
    else {
      await proposalsApi.setShipmentChoice(id, data)
      if (!rememberProposalDelivery(id, details)) {
        error.value = 'Не удалось сохранить дополнительные условия в браузере'
        return
      }
    }
    shipOpen.value = false
    await refresh()
    if (openAfterTerms.value) openCurrentBlank()
  } catch {
    error.value = 'Не удалось сохранить условия поставки'
  } finally {
    busy.value = false
  }
}

async function rememberDoc() {
  if (!currentId.value) return
  if (mock) mockSetDoc(currentId.value, docType.value)
  else await proposalsApi.setDocType(currentId.value, docType.value)
}

async function sendEmail() {
  if (!currentId.value) return
  if (busy.value) return
  const email = manual.value.email.trim()
  busy.value = true
  error.value = ''
  try {
    if (mock) mockSend(currentId.value)
    else await proposalsApi.send(currentId.value, { recipient_email: email || undefined, subject: heading.value })
    notice.value = mock ? 'Демо: документ отмечен отправленным' : email ? `Отправлено на ${email}` : 'Документ отмечен отправленным'
    await refresh()
  } catch {
    error.value = 'Не удалось отправить документ'
  } finally {
    busy.value = false
  }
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

function openCurrentBlank() {
  const proposal = current.value
  if (!proposal) return
  if (!proposal.seller_kind || !proposal.delivery_method) {
    openShip(true)
    return
  }
  const kind = docType.value === 'kp' ? 'kp' : 'invoice'
  const variants: ClientDocKind[] = docType.value === 'both' ? ['invoice', 'kp'] : []
  showDocument(proposal, kind, `order-blank-${proposal.id}`, mock, !mock, variants)
}

async function openHistory(id: number, kind: ClientDocKind) {
  try {
    const proposal = mock ? mockGet(id) : presentProposal((await proposalsApi.get(id)).data)
    if (proposal) showDocument(proposal, kind, `hist-${id}-${kind}`, mock, !mock)
  } catch {
    error.value = 'Не удалось открыть бланк'
  }
}

function reset() {
  currentId.value = null
  current.value = null
  discount.value = 0
  deliveryDraft.value = ''
  notice.value = ''
  error.value = ''
  endLineDrag()
  revealForm()
}

function revealForm() {
  window.scrollTo({ top: 0, left: 0 })
}

async function openDraft(id: number) {
  const proposal = mock ? mockGet(id) : (await proposalsApi.get(id)).data
  if (props.leadContext && String(proposal?.lead_id) !== props.leadContext.id) {
    throw new Error('Document belongs to another lead')
  }
  currentId.value = id
  applyCurrent(proposal)
  notice.value = current.value ? `Открыт ${docNumber(current.value)}` : ''
  revealForm()
}

watch(docType, () => { void rememberDoc() })

onMounted(() => {
  if (!props.leadContext) void loadHistory()
  else if (props.draftId) {
    void openDraft(props.draftId).catch(() => { error.value = 'Не удалось открыть документ' })
  }
})

watch(
  () => route.query.draft,
  (value) => {
    if (props.leadContext) return
    const id = Number(value)
    if (id) void openDraft(id)
  },
  { immediate: true },
)

watch(
  () => route.query.lead,
  (value) => {
    if (!props.leadContext && typeof value === 'string' && value) leadId.value = value
  },
  { immediate: true },
)

watch(
  () => [route.query.doc, route.query.invoice, route.query.kp],
  () => {
    if (props.leadContext) return
    if (route.query.invoice === '1') docType.value = 'invoice'
    else if (route.query.kp === '1' || route.query.doc === 'kp') docType.value = 'kp'
    else if (route.query.doc === 'both') docType.value = 'both'
    else if (route.query.doc === 'invoice') docType.value = 'invoice'
  },
  { immediate: true },
)
</script>

<template>
  <motion.div class="view" :class="{ embedded: leadContext }" :initial="{ opacity: 0, y: 12 }" :animate="{ opacity: 1, y: 0 }" :transition="{ duration: 0.28 }">
    <header class="page-head">
      <div>
        <h1>{{ heading }}</h1>
        <p class="note">{{ current ? docNumber(current) : 'Новый документ' }}<template v-if="leadContext"> · {{ leadContext.name }}</template></p>
      </div>
      <div class="tools">
        <button v-if="leadContext" type="button" class="btn-ghost" @click="emit('close')">К реализациям</button>
        <select class="field slim" :value="docType" aria-label="Тип документа" @change="setDocType">
          <option value="invoice">Счёт</option>
          <option value="kp">КП</option>
          <option value="both">Счёт + КП</option>
        </select>
        <button v-if="currentId" type="button" class="btn-ghost" @click="reset">Новый</button>
        <button v-if="!leadContext" type="button" class="btn-ghost" :disabled="!currentId || busy" @click="sendEmail">Отправить</button>
        <button type="button" class="btn-primary" :disabled="!currentId || busy" @click="openCurrentBlank">Открыть бланк</button>
      </div>
    </header>

    <p v-if="notice" class="banner">{{ notice }}</p>
    <p v-if="error" class="banner bad">{{ error }}</p>

    <section class="form-panel panel">
      <h2>Данные документа</h2>
      <div v-if="!leadContext" class="row">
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
      <div v-if="!leadContext" class="grid">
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
      </div>
      <div class="grid document-terms" :class="{ 'embedded-terms': leadContext }">
        <label>
          <span>Глобальная скидка, %</span>
          <input v-model.number="discount" class="field" type="number" min="0" max="100" :readonly="busy" />
        </label>
        <label>
          <span>Доставка клиенту, ₽</span>
          <input v-model="deliveryDraft" class="field" inputmode="decimal" :readonly="busy" />
        </label>
        <label>
          <span>Юрлицо и доставка</span>
          <button type="button" class="field choice" :disabled="!currentId || busy" @click="openShip()">{{ shipSummary || 'Указать условия' }}</button>
        </label>
        <button type="button" class="btn-ghost apply-pricing" :disabled="!currentId || busy" @click="applyPricing">Применить</button>
      </div>
    </section>
    <section class="form-panel panel">
      <h2>Позиции документа</h2>
      <div class="item-source">
        <h3>{{ mock ? 'Демо-каталог' : 'Каталог 1С' }}</h3>
        <input v-model="catalogQuery" class="field" placeholder="Артикул или название" aria-label="Поиск по каталогу" />
        <div v-if="mock" class="scroll">
          <table class="demo-catalog-table">
            <thead><tr><th>Артикул</th><th>Тип</th><th>d×D×B</th><th>Бренд</th><th>Цена</th><th></th></tr></thead>
            <tbody>
              <tr v-for="sku in filteredCatalog" :key="sku.id" class="catalog-result" @click="addSku(sku.id)">
                <td>{{ sku.sku }}</td><td>{{ sku.type }}</td><td>{{ sku.d }}×{{ sku.D }}×{{ sku.B }}</td><td>{{ sku.brand }}</td>
                <td class="num">{{ money(sku.price) }} ₽</td>
                <td><button type="button" class="btn-ghost add-position" :aria-label="`Добавить ${sku.sku}`" @click.stop="addSku(sku.id)"><span aria-hidden="true">+</span> Добавить</button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else-if="catalogStatus" class="note" role="status">{{ catalogStatus }}</p>
        <ul v-else-if="nomenclature.length" class="nomen-list">
          <li v-for="row in nomenclature" :key="row.guid" :class="{ 'catalog-result': row.price && !busy }" @click="addNomenclature(row)">
            <div><strong>{{ row.name }}</strong><small v-if="row.article">{{ row.article }}</small></div>
            <span>{{ row.price ? `${money(row.price)} ₽` : 'Нет цены' }}</span>
            <button type="button" class="btn-ghost add-position" :disabled="!row.price || busy" :aria-label="`Добавить ${row.name}`" @click.stop="addNomenclature(row)"><span aria-hidden="true">+</span> Добавить</button>
          </li>
        </ul>
      </div>

      <div class="item-source">
        <h3>Ручная позиция</h3>
        <div class="manual">
          <input v-model="manualItem.name" class="field" placeholder="Название позиции" aria-label="Название позиции" />
          <input v-model.number="manualItem.price" class="field" type="number" min="0" step="0.01" aria-label="Цена" />
          <input v-model.number="manualItem.qty" class="field" type="number" min="1" aria-label="Количество" />
          <button type="button" class="btn-primary" @click="addManual">Добавить</button>
        </div>
      </div>
      <div class="item-source">
        <h3>Добавленные позиции</h3>
        <p v-if="items.length > 1" class="note">Перетащите строку за маркер или используйте кнопки вверх и вниз.<template v-if="!mock"> Порядок сохраняется в этом браузере для локального предпросмотра.</template></p>
        <div class="line-scroll">
        <table class="line-table">
          <thead>
            <tr><th>Порядок</th><th>Позиция</th><th>Кол-во</th><th>Скидка</th><th>Цена</th><th>Закупка</th><th></th></tr>
          </thead>
          <tbody>
            <tr v-if="items.length === 0"><td colspan="7" class="empty">Позиций пока нет</td></tr>
            <tr
              v-for="(item, index) in items"
              :key="item.id"
              :class="{ 'drop-before': dropTarget?.id === item.id && !dropTarget.after, 'drop-after': dropTarget?.id === item.id && dropTarget.after }"
              @dragover="overLine(item.id, $event)"
              @drop="dropLine(item.id, $event)"
            >
              <td>
                <div class="line-order">
                  <span class="drag-handle" aria-hidden="true" :draggable="items.length > 1" @dragstart="startLineDrag(item.id, $event)" @dragend="endLineDrag">⠿</span>
                  <button type="button" class="text" :aria-label="`Выше — ${lineTitle(item)}`" :disabled="index === 0 || busy" @click="reorderLine(item.id, index - 1)">↑</button>
                  <button type="button" class="text" :aria-label="`Ниже — ${lineTitle(item)}`" :disabled="index === items.length - 1 || busy" @click="reorderLine(item.id, index + 1)">↓</button>
                </div>
              </td>
              <td class="line-name">
                <input
                  v-if="item.nomen_guid"
                  class="field"
                  maxlength="300"
                  :aria-label="`Наименование в документе — ${proposalItemArticle(item) || index + 1}`"
                  :value="lineTitle(item)"
                  :readonly="busy"
                  @change="renameLine(item, $event)"
                  @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
                />
                <span v-else>{{ lineTitle(item) }}</span>
                <small v-if="proposalItemArticle(item)">{{ proposalItemArticle(item) }}</small>
              </td>
              <td><input class="tiny-input" type="number" min="1" :value="item.qty" :readonly="busy" @change="changeQty(item, Number(inputValue($event)))" /></td>
              <td><input class="tiny-input" type="number" min="0" max="100" :value="item.discount_item" :readonly="busy" @change="changeDiscount(item, Number(inputValue($event)))" /></td>
              <td class="num">{{ money(priced.lines[index]?.clientUnit || 0) }}</td>
              <td><input class="tiny-input" :value="item.purchase_price ?? ''" @change="changePurchase(item, inputValue($event))" /></td>
              <td><button type="button" class="text" @click="removeLine(item.id)">✕</button></td>
            </tr>
          </tbody>
        </table>
        </div>
      </div>
      <footer class="order-totals">
        <h3>Итоги документа</h3>
        <dl class="totals">
          <div><dt>Сумма без скидки</dt><dd>{{ Math.round(subtotal).toLocaleString('ru-RU') }} ₽</dd></div>
          <div><dt>Глобальная скидка</dt><dd>{{ current?.discount_global || 0 }}%</dd></div>
          <div v-if="(current?.delivery_sum || 0) > 0"><dt>Доставка в ценах</dt><dd>{{ money(current?.delivery_sum || 0) }} ₽</dd></div>
          <div class="grand"><dt>Итого</dt><dd>{{ money(priced.clientTotal) }} ₽</dd></div>
          <div v-if="showVat"><dt>В том числе НДС {{ VAT_PERCENT }}%</dt><dd>{{ money(vat) }} ₽</dd></div>
          <div><dt>Маржа без доставки</dt><dd>{{ priced.margin == null ? '—' : `${money(priced.margin)} ₽` }}</dd></div>
        </dl>
        <div v-if="currentId && (docType !== 'kp' || current?.email_sent)" class="row operations">
          <button v-if="docType !== 'kp'" type="button" class="btn-ghost" :disabled="current?.posted" @click="postInvoice">{{ current?.posted ? 'Проведён' : 'Провести' }}</button>
          <button v-if="current?.email_sent && current?.lead_id && current?.status !== 'shipped'" type="button" class="btn-ghost" @click="shipDocument">Отгрузить</button>
        </div>
      </footer>
    </section>

    <section v-if="!leadContext" class="glass panel">
      <h2>История КП</h2>
      <table>
        <thead>
          <tr><th>№</th><th>Клиент</th><th>Дата</th><th>Сумма</th><th>Статус</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="proposal in historyRows" :key="proposal.id" data-ctx="proposal" :data-ctx-id="String(proposal.id)">
            <td>{{ docNumber(proposal) }}</td>
            <td>{{ proposal.client_name || '—' }}</td>
            <td>{{ (proposal.created_at || '').slice(0, 10) }}</td>
            <td class="num">{{ Math.round(proposal.total_amount).toLocaleString('ru-RU') }} ₽</td>
            <td>{{ statusText(proposal.status) }}<template v-if="proposal.posted"> · проведён</template></td>
            <td class="acts">
              <button type="button" class="btn-ghost tiny" @click="openDraft(proposal.id)">В бланк</button>
              <button v-if="proposal.doc_type !== 'invoice'" type="button" class="btn-ghost tiny" @click="openHistory(proposal.id, 'kp')">Открыть КП</button>
              <button v-if="proposal.doc_type !== 'kp'" type="button" class="btn-ghost tiny" @click="openHistory(proposal.id, 'invoice')">Открыть счёт</button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>

    <Teleport to="body">
    <div v-if="shipOpen" class="modal" @click.self="shipOpen = false">
      <div class="dialog" role="dialog" aria-label="Условия поставки">
        <h2>Условия поставки</h2>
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
        <label>Адрес доставки<input v-model="deliveryAddress" class="field" maxlength="300" /></label>
        <label>Гарантийный срок<input v-model="warrantyTerm" class="field" maxlength="100" /></label>
        <label>Примечания<textarea v-model="deliveryNotes" class="field" rows="3" maxlength="2000" /></label>
        <p v-if="!mock" class="note">Адрес, гарантия и примечания сохраняются в этом браузере и видны в локальном бланке.</p>
        <p v-if="error" class="banner bad" role="alert">{{ error }}</p>
        <div class="row">
          <button type="button" class="btn-ghost" :disabled="busy" @click="shipOpen = false">Отмена</button>
          <button type="button" class="btn-primary" :disabled="busy" @click="confirmShip">{{ openAfterTerms ? 'Сохранить и открыть бланк' : 'Сохранить условия' }}</button>
        </div>
      </div>
    </div>
    </Teleport>
  </motion.div>
</template>

<style scoped>
.embedded { min-width: 0; }
.embedded .page-head { flex-wrap: wrap; }
.view { display: flex; flex-direction: column; gap: 10px; }
.page-head, .row, .split, .tools { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.page-head { justify-content: space-between; }
.tools { margin-left: auto; }
.grow { flex: 1; min-width: 180px; display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); }
.slim { width: auto; }
.form-panel { min-width: 0; border: 1px solid var(--lead-line); border-radius: 16px; background: var(--lead-bg); }
.form-panel h2, .item-source h3 { margin: 0; }
.item-source { min-width: 0; display: grid; gap: 6px; padding: 9px 0 0; border-top: 1px solid var(--lead-line); }
.document-terms { align-items: end; }
.apply-pricing { justify-self: start; }
.embedded-terms { border-top: 0; padding-top: 0; }
.document-terms:not(.embedded-terms), .order-totals { border-top: 1px solid var(--lead-line); padding-top: 9px; }
.order-totals h3 { margin: 0 0 5px; font-size: 14px; }
.operations { margin-top: 6px; }
.choice { overflow-wrap: anywhere; }
.dialog textarea { resize: vertical; }
.item-source h3 { font-size: 14px; }
.item-source .note { margin: 0; }
.nomen-list { list-style: none; padding: 0; margin: 0; }
.nomen-list li { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding: 8px 0; border-bottom: 1px solid var(--lead-line); }
.nomen-list small { display: block; color: var(--muted); }
.line-scroll { overflow-x: auto; }
.line-table { min-width: 660px; }
.line-name { width: 48%; }
.line-name input { width: 100%; }
.line-order { display: inline-flex; align-items: center; white-space: nowrap; }
.drag-handle { cursor: grab; padding: 5px 4px; font-size: 18px; color: var(--muted); }
.line-order button { padding: 6px 4px; }
.line-order button:disabled, .nomen-list button:disabled { opacity: 0.45; cursor: default; }
.drop-before td { box-shadow: inset 0 2px var(--accent); }
.drop-after td { box-shadow: inset 0 -2px var(--accent); }
.panel { padding: 12px; display: flex; flex-direction: column; gap: 9px; }
.grid { display: grid; gap: 12px; }
.grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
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
.catalog-result { cursor: pointer; }
.catalog-result:hover, .catalog-result:focus-within { background: color-mix(in srgb, var(--accent) 9%, var(--lead-bg)); }
.add-position { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; min-width: 44px; padding: 8px 12px; white-space: nowrap; }
.add-position span { font-size: 16px; line-height: 1; }
.tiny-input { width: 64px; border-radius: 8px; border: 1px solid var(--line); background: var(--field); padding: 4px; }
.text { border: 0; background: transparent; color: var(--muted); }
td small { display: block; color: var(--muted); }
.empty { color: var(--muted); text-align: center; }
.totals { margin: 0; }
.totals div, .grand-line { display: flex; justify-content: space-between; gap: 12px; padding: 4px 0; }
.grand, .grand-line { font-weight: 800; }
.acts { display: flex; gap: 6px; flex-wrap: wrap; }
.modal { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: transparent; padding: 16px; }
.dialog {
  width: min(460px, 100%);
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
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
@media (max-width: 560px) {
  .demo-catalog-table th:nth-child(n+2):nth-child(-n+4),
  .demo-catalog-table td:nth-child(n+2):nth-child(-n+4) { display: none; }
  .demo-catalog-table th, .demo-catalog-table td { padding-inline: 3px; }
  .add-position { padding-inline: 8px; }
}
@media (max-width: 980px) {
  .grid, .manual { grid-template-columns: 1fr; }
}
</style>
