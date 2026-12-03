<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { showDocument } from '../../data/documents'
import { formatDay, formatRub } from '../../data/format'
import { mockOrders, orderProposal, type Order } from '../../data/orders'
import { presentProposal } from '../../data/proposalPresentation'
import { proposalBook } from '../../data/proposals'
import { api } from '../../port/client'
import type { ProdShipment } from '../../port/leadCardApi'
import { proposalsApi, type LeadProposalRow, type Proposal } from '../../port/proposals'
import type { ClientDocKind } from '../../utils/proposalLinks'
import ProposalsView from '../../views/ProposalsView.vue'

const props = defineProps<{ leadId: string; leadName: string; liveId: number | null; shipments: ProdShipment[] }>()
const orders = ref<Order[]>([])
const leadProposals = ref<LeadProposalRow[]>([])
const loading = ref(false)
const error = ref('')
const builder = ref<{ draftId?: number } | null>(null)
const leadContext = computed(() => ({ id: props.leadId, name: props.leadName }))
const demoProposals = computed(() => props.liveId === null
  ? proposalBook.list.filter((proposal) => String(proposal.lead_id) === props.leadId)
  : [])
const unlistedProposals = computed(() => leadProposals.value.filter((proposal) =>
  !orders.value.some((order) => order.source === 'proposal' && order.id === proposal.id)))

async function loadOrders() {
  if (props.liveId === null) {
    orders.value = mockOrders.filter((order) => order.lead_id === props.leadId)
    return
  }
  loading.value = true
  error.value = ''
  try {
    const [orderResult, proposalResult] = await Promise.allSettled([
      api.get<Order[]>('/api/manager-orders', { params: { lead_id: props.liveId } }),
      proposalsApi.byLead(props.liveId),
    ])
    if (proposalResult.status === 'fulfilled' && Array.isArray(proposalResult.value.data)) {
      leadProposals.value = proposalResult.value.data
    }
    if (orderResult.status === 'rejected') throw orderResult.reason
    orders.value = orderResult.value.data.filter((order) => String(order.lead_id) === props.leadId)
  } catch {
    error.value = 'Не удалось загрузить реализации.'
  } finally {
    loading.value = false
  }
}

function closeBuilder() {
  builder.value = null
  void loadOrders()
}

function dateLabel(value?: string | null) {
  return value && /^\d{4}-\d{2}-\d{2}/.test(value) ? formatDay(value) : value || 'Дата не указана'
}

function statusLabel(status: string) {
  if (status === 'shipped') return 'Отгружен'
  if (status === 'awaiting_shipment') return 'Ожидает отгрузки'
  if (status === 'new') return 'Новый'
  return status
}

function documents(kind: string | undefined): ClientDocKind[] {
  if (kind === 'both') return ['kp', 'invoice']
  if (kind === 'kp' || kind === 'invoice') return [kind]
  return []
}

function documentTitle(kind: ClientDocKind) {
  return kind === 'kp' ? 'КП' : 'счёт'
}

function openProposal(proposal: Proposal, kind: ClientDocKind) {
  showDocument(proposal, kind, `lead-order-${proposal.id}-${kind}`, false)
}

async function openOrderDocument(row: Order, kind: ClientDocKind) {
  error.value = ''
  try {
    if (props.liveId === null) openProposal(orderProposal(row, kind), kind)
    else {
      const { data } = await proposalsApi.get(row.id)
      if (String(data.lead_id) !== props.leadId) throw new Error('Unexpected lead')
      openProposal(presentProposal(data), kind)
    }
  } catch {
    error.value = 'Не удалось открыть документ.'
  }
}

onMounted(loadOrders)
</script>

<template>
  <ProposalsView v-if="builder" :lead-context="leadContext" :draft-id="builder.draftId" @close="closeBuilder" />
  <section v-else class="realizations">
    <header class="realizations-head">
      <div>
        <h2>Реализации</h2>
        <p class="note">{{ leadName }}</p>
      </div>
      <button type="button" class="btn-primary" @click="builder = {}">Оформить заказ</button>
    </header>

    <div v-if="error" class="load-error" role="alert">
      <span>{{ error }}</span>
      <button type="button" class="btn-ghost" @click="loadOrders">Обновить список</button>
    </div>
    <p v-else-if="loading" class="note" role="status">Загружаем реализации…</p>
    <p v-else-if="!orders.length && !demoProposals.length && !unlistedProposals.length" class="note">Реализаций пока нет</p>

    <details v-for="row in orders" :key="`${row.source ?? 'order'}-${row.id}`" class="order">
      <summary>
        <strong>{{ row.number }}</strong>
        <span>{{ dateLabel(row.created_at) }}</span>
        <span>{{ statusLabel(row.status) }}</span>
        <strong>{{ formatRub(row.total) }}</strong>
      </summary>
      <div class="order-body">
        <p v-if="row.comment" class="note">{{ row.comment }}</p>
        <p class="note">{{ row.paid ? 'Оплачен' : 'Оплата не отмечена' }}<template v-if="row.posted_1c"> · Проведён в 1С</template></p>
        <ul v-if="row.items?.length" class="order-lines">
          <li v-for="(line, index) in row.items" :key="index">
            <span>{{ line.name || line.article }}</span>
            <span>{{ line.qty }} × {{ formatRub(line.price) }}</span>
          </li>
        </ul>
        <div v-if="liveId === null || row.source === 'proposal'" class="actions">
          <button v-for="kind in documents(row.kind)" :key="kind" type="button" class="btn-ghost" @click="openOrderDocument(row, kind)">Открыть {{ documentTitle(kind) }}</button>
          <button v-if="liveId !== null" type="button" class="btn-ghost" @click="builder = { draftId: row.id }">В бланк</button>
        </div>
      </div>
    </details>

    <details v-for="proposal in demoProposals" :key="`proposal-${proposal.id}-demo`" class="order">
      <summary>
        <strong>{{ proposal.title }}</strong>
        <span>{{ dateLabel(proposal.created_at) }}</span>
        <span>{{ proposal.email_sent ? 'Отправлен в демо' : 'Черновик' }}</span>
        <strong>{{ formatRub(proposal.total_amount) }}</strong>
      </summary>
      <div class="order-body actions">
        <button v-for="kind in documents(proposal.doc_type)" :key="kind" type="button" class="btn-ghost" @click="openProposal(proposal, kind)">Открыть {{ documentTitle(kind) }}</button>
        <button type="button" class="btn-ghost" @click="builder = { draftId: proposal.id }">В бланк</button>
      </div>
    </details>

    <details v-for="proposal in unlistedProposals" :key="`saved-proposal-${proposal.id}`" class="order">
      <summary>
        <strong>{{ proposal.doc_type === 'invoice' ? 'Счёт' : proposal.doc_type === 'both' ? 'Счёт + КП' : 'КП' }} №{{ proposal.seq_num || proposal.id }}</strong>
        <span>{{ dateLabel(proposal.created_at) }}</span>
        <span>{{ proposal.email_sent ? 'Отправлен' : 'Черновик' }}</span>
        <strong>{{ formatRub(proposal.total_amount) }}</strong>
      </summary>
      <div class="order-body actions">
        <button type="button" class="btn-ghost" @click="builder = { draftId: proposal.id }">В бланк</button>
      </div>
    </details>

    <section v-if="shipments.length" class="shipment-log">
      <h3>Журнал отгрузок</h3>
      <ul class="order-lines">
        <li v-for="row in shipments" :key="row.id">
          <span>{{ dateLabel(row.shipped_at) }}<template v-if="row.supplier_name"> · {{ row.supplier_name }}</template><template v-if="row.comment"> · {{ row.comment }}</template></span>
          <span>{{ row.amount == null ? '—' : formatRub(row.amount) }}</span>
        </li>
      </ul>
    </section>
  </section>
</template>

<style scoped>
.realizations { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.realizations-head, .actions, .load-error { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.realizations-head { justify-content: space-between; }
.realizations-head h2, .realizations p, .shipment-log h3 { margin: 0; }
.order, .shipment-log { border: 1px solid var(--lead-line); border-radius: 14px; background: var(--lead-side); }
.order summary { padding: 10px 12px; cursor: pointer; }
.order summary > span, .order summary > strong { display: inline-block; margin-inline-end: 12px; overflow-wrap: anywhere; }
.order summary > span { color: var(--muted); font-size: 13px; }
.order-body, .shipment-log { padding: 10px 12px; }
.order-body { display: flex; flex-direction: column; gap: 8px; }
.order-body.actions { flex-direction: row; }
.order-lines { list-style: none; margin: 0; padding: 0; }
.order-lines li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; padding: 5px 0; overflow-wrap: anywhere; }
</style>
