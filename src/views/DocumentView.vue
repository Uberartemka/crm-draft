<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import DocumentSheet from '../components/DocumentSheet.vue'
import { acceptClientKp, copyDocumentLink, readDemoDocument } from '../data/documents'
import { presentProposal } from '../data/proposalPresentation'
import { mockGet } from '../data/proposals'
import { proposalsApi, type Proposal } from '../port/proposals'
import { isMockMode } from '../port/mode'
import { proposalClientUrl, type ClientDocKind } from '../utils/proposalLinks'

const route = useRoute()
const proposal = ref<Proposal | null>(null)
const error = ref('')
const acceptNote = ref('')
const copyNote = ref('')
const mock = isMockMode()

const kind = computed<ClientDocKind>(() => (route.query.doc === 'invoice' ? 'invoice' : 'kp'))
const serverUrl = computed(() => (
  proposal.value?.public_token ? proposalClientUrl(proposal.value.id, kind.value, proposal.value.public_token) : ''
))

async function load() {
  error.value = ''
  acceptNote.value = ''
  copyNote.value = ''
  const id = Number(route.params.id)
  if (!id) {
    proposal.value = null
    error.value = 'Документ не найден'
    return
  }
  if (mock) {
    const key = route.query.demoPreview
    proposal.value = typeof key === 'string' ? readDemoDocument(id, key) : mockGet(id)
    if (!proposal.value) error.value = 'В демо нет такого документа'
    return
  }
  try {
    const { data } = await proposalsApi.get(id)
    proposal.value = presentProposal(data)
  } catch {
    proposal.value = null
    error.value = 'Не удалось загрузить документ'
  }
}

function printSheet() {
  window.print()
}

async function copyLink() {
  if (!proposal.value) return
  try {
    await copyDocumentLink(proposal.value, kind.value)
    copyNote.value = mock ? 'Демо-ссылка скопирована. Доступна в этом браузере.' : 'Ссылка на серверный бланк скопирована'
  } catch {
    copyNote.value = 'Не удалось скопировать ссылку'
  }
}

async function accept() {
  if (!proposal.value) return
  const result = await acceptClientKp(proposal.value, true)
  acceptNote.value = result === 'failed' ? 'Не удалось принять' : 'КП принято'
}

watch(() => [route.params.id, route.query.doc, route.query.demoPreview], () => { void load() }, { immediate: true })
</script>

<template>
  <div class="page">
    <div class="doc-toolbar">
      <button type="button" class="btn-primary" @click="printSheet">Печать / PDF</button>
      <button v-if="proposal" type="button" class="btn-ghost" :disabled="!mock && !serverUrl" @click="copyLink">Копировать ссылку</button>
      <button
        v-if="proposal && kind === 'kp'"
        type="button"
        class="btn-ghost"
        :disabled="proposal.status === 'accepted'"
        @click="accept"
      >{{ proposal.status === 'accepted' ? 'КП принято' : 'Принять' }}</button>
      <a v-if="!mock && serverUrl" class="btn-ghost link" :href="serverUrl" target="_blank" rel="noopener">Страница на сервере</a>
    </div>
    <p v-if="copyNote" class="note" role="status">{{ copyNote }}</p>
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
