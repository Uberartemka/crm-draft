<script setup lang="ts">
import { motion } from 'motion-v'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { acceptClientKp, closeDocument, copyDocumentLink, documentDesk } from '../data/documents'
import { leadLayout } from '../leadLayout'
import { proposalClientUrl } from '../utils/proposalLinks'
import { isMockMode } from '../port/mode'
import DocumentSheet from './DocumentSheet.vue'
import OverlayBackdrop from './OverlayBackdrop.vue'

const acceptState = ref('')
const copyState = ref('')

watch(() => [documentDesk.open, documentDesk.kind], () => {
  copyState.value = ''
  acceptState.value = ''
})
const mock = isMockMode()

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape' && documentDesk.open) closeDocument()
}

async function accept() {
  const proposal = documentDesk.proposal
  if (!proposal || documentDesk.kind !== 'kp') return
  const result = await acceptClientKp(proposal, documentDesk.persist)
  acceptState.value = result === 'failed' ? 'Не удалось. Ещё раз' : result === 'already' ? 'КП принято' : 'КП принято'
}

async function copyLink() {
  const proposal = documentDesk.proposal
  if (!proposal) return
  try {
    await copyDocumentLink(proposal, documentDesk.kind)
    copyState.value = mock ? 'Демо-ссылка скопирована. Доступна в этом браузере.' : 'Ссылка на серверный бланк скопирована'
  } catch {
    copyState.value = 'Не удалось скопировать ссылку'
  }
}

function printSheet() {
  window.print()
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <OverlayBackdrop :open="documentDesk.open" :z="70" @close="closeDocument">
    <motion.section
      v-if="documentDesk.open && documentDesk.proposal"
      class="frame"
      role="dialog"
      aria-label="Документ"
      :layout-id="documentDesk.layoutId || undefined"
      :crossfade="false"
      :transition="{ opacity: { duration: 0.12 }, layout: leadLayout.layout }"
      @click.stop
    >
      <div class="doc-toolbar">
        <div v-if="documentDesk.variants.length > 1" class="variants" role="group" aria-label="Бланк комплекта">
          <button v-for="kind in documentDesk.variants" :key="kind" type="button" class="btn-ghost"
            :aria-pressed="documentDesk.kind === kind" @click="documentDesk.kind = kind">{{ kind === 'kp' ? 'КП' : 'Счёт' }}</button>
        </div>
        <button type="button" class="btn-primary" @click="printSheet">Печать / PDF</button>
        <button type="button" class="btn-ghost" :disabled="!mock && !documentDesk.proposal.public_token" @click="copyLink">Копировать ссылку</button>
        <button
          v-if="documentDesk.kind === 'kp' && !documentDesk.previewOnly"
          type="button"
          class="btn-ghost"
          :disabled="documentDesk.proposal.status === 'accepted'"
          @click="accept"
        >{{ documentDesk.proposal.status === 'accepted' ? 'КП принято' : (acceptState || 'Принять') }}</button>
        <span v-if="documentDesk.previewOnly" class="note">Локальный предпросмотр</span>
        <a
          v-if="!mock && documentDesk.proposal.public_token"
          class="btn-ghost link"
          :href="proposalClientUrl(documentDesk.proposal.id, documentDesk.kind, documentDesk.proposal.public_token)"
          target="_blank"
          rel="noopener"
        >Страница на сервере</a>
        <button type="button" class="icon" aria-label="Закрыть" @click="closeDocument">×</button>
      </div>
      <p v-if="copyState" class="note" role="status">{{ copyState }}</p>
      <p v-if="acceptState === 'Не удалось. Ещё раз'" class="warn">{{ acceptState }}</p>
      <div class="scroll">
        <DocumentSheet :proposal="documentDesk.proposal" :kind="documentDesk.kind" />
      </div>
    </motion.section>
  </OverlayBackdrop>
</template>

<style scoped>
.frame {
  width: min(920px, 100%);
  max-height: calc(100vh - 32px);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.doc-toolbar { display: flex; justify-content: flex-end; gap: 8px; align-items: center; flex-wrap: wrap; }
.variants { display: flex; gap: 4px; margin-right: auto; }
.variants [aria-pressed="true"] { background: var(--accent); color: var(--accent-ink); }
.scroll { overflow: auto; border-radius: 12px; box-shadow: 0 18px 48px rgba(28, 30, 34, 0.18); }
.link { text-decoration: none; display: inline-flex; align-items: center; }
.icon { width: 36px; height: 36px; border: 0; border-radius: 10px; background: #fff; font-size: 22px; }
.warn { margin: 0; color: #8a6a38; text-align: right; }
@media (max-width: 860px) {
  .frame { width: 100%; height: calc(100vh - 16px); max-height: none; }
}
</style>
