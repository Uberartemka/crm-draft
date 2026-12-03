<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import DocumentSheet from '../components/DocumentSheet.vue'
import { acceptClientKp } from '../data/documents'
import { mockGet } from '../data/proposals'
import { proposalsApi, type Proposal } from '../port/proposals'
import { isMockMode } from '../port/mode'
import { proposalClientUrl, type ClientDocKind } from '../utils/proposalLinks'

const route = useRoute()
const proposal = ref<Proposal | null>(null)
const error = ref('')
const acceptNote = ref('')
const mock = isMockMode()

const kind = computed<ClientDocKind>(() => (route.query.doc === 'invoice' ? 'invoice' : 'kp'))
const serverUrl = computed(() => (
  proposal.value ? proposalClientUrl(proposal.value.id, kind.value, proposal.value.public_token) : ''
))

async function load() {
  error.value = ''
  acceptNote.value = ''
  const id = Number(route.params.id)
  if (!id) {
    proposal.value = null
    error.value = 'Документ не найден'
    return
  }
  if (mock) {
    proposal.value = mockGet(id)
    if (!proposal.value) error.value = 'В демо нет такого документа'
    return
  }
  try {
    const { data } = await proposalsApi.get(id)
    proposal.value = data
  } catch {
    proposal.value = null
    error.value = 'Не удалось загрузить документ'
  }
}

function printSheet() {
  window.print()
}

async function accept() {
  if (!proposal.value) return
  const result = await acceptClientKp(proposal.value, true)
  acceptNote.value = result === 'failed' ? 'Не удалось принять' : 'КП принято'
}

watch(() => [route.params.id, route.query.doc], () => { void load() }, { immediate: true })
</script>

<template>
  <div class="page">
    <div class="doc-toolbar">
      <button type="button" class="btn-primary" @click="printSheet">Печать / PDF</button>
      <button
        v-if="proposal && kind === 'kp'"
        type="button"
        class="btn-ghost"
        :disabled="proposal.status === 'accepted'"
        @click="accept"
      >{{ proposal.status === 'accepted' ? 'КП принято' : 'Принять' }}</button>
      <a v-if="!mock && serverUrl" class="btn-ghost link" :href="serverUrl" target="_blank" rel="noopener">Страница на сервере</a>
    </div>
    <p v-if="acceptNote" class="note">{{ acceptNote }}</p>
    <p v-if="error" class="note">{{ error }}</p>
    <DocumentSheet v-if="proposal" :proposal="proposal" :kind="kind" />
  </div>
</template>

<style scoped>
.page { display: flex; flex-direction: column; align-items: center; gap: 12px; padding-bottom: 24px; }
.doc-toolbar { width: min(210mm, 100%); display: flex; justify-content: flex-end; gap: 8px; }
.link { text-decoration: none; display: inline-flex; align-items: center; }
.note { margin: 0; color: var(--muted); }
</style>
