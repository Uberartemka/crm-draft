<script setup lang="ts">
import { motion } from 'motion-v'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { acceptClientKp, closeDocument, documentDesk } from '../data/documents'
import { leadLayout } from '../leadLayout'
import { proposalClientUrl } from '../utils/proposalLinks'
import { isMockMode } from '../port/mode'
import DocumentSheet from './DocumentSheet.vue'
import OverlayBackdrop from './OverlayBackdrop.vue'

const acceptState = ref('')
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
        <button type="button" class="btn-primary" @click="printSheet">Печать / PDF</button>
        <button
          v-if="documentDesk.kind === 'kp' && !documentDesk.previewOnly"
          type="button"
          class="btn-ghost"
          :disabled="documentDesk.proposal.status === 'accepted'"
          @click="accept"
        >{{ documentDesk.proposal.status === 'accepted' ? 'КП принято' : (acceptState || 'Принять') }}</button>
        <span v-if="documentDesk.previewOnly" class="note">Локальный предпросмотр</span>
        <a
          v-if="!mock && !documentDesk.previewOnly"
          class="btn-ghost link"
          :href="proposalClientUrl(documentDesk.proposal.id, documentDesk.kind, documentDesk.proposal.public_token)"
          target="_blank"
          rel="noopener"
        >Страница на сервере</a>
        <button type="button" class="icon" aria-label="Закрыть" @click="closeDocument">×</button>
      </div>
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
.doc-toolbar { display: flex; justify-content: flex-end; gap: 8px; align-items: center; }
.scroll { overflow: auto; border-radius: 12px; box-shadow: 0 18px 48px rgba(28, 30, 34, 0.18); }
.link { text-decoration: none; display: inline-flex; align-items: center; }
.icon { width: 36px; height: 36px; border: 0; border-radius: 10px; background: #fff; font-size: 22px; }
.warn { margin: 0; color: #8a6a38; text-align: right; }
@media (max-width: 860px) {
  .frame { width: 100%; height: calc(100vh - 16px); max-height: none; }
}
</style>
