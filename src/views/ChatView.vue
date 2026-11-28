<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ChatPane from '../components/chat/ChatPane.vue'
import { chatState, connectChatSocket, hydrateLive } from '../port/chat'

const route = useRoute()
const router = useRouter()
let stop = () => {}

watch(() => route.params.id, (id) => {
  if (typeof id !== 'string' || !id) {
    chatState.activeId = ''
    return
  }
  chatState.activeId = id.startsWith('draft-') ? `draft:${id.slice('draft-'.length)}` : id
}, { immediate: true })

function open(id: string) {
  chatState.activeId = id
  void router.push(`/chat/${id}`)
}

onMounted(() => {
  void hydrateLive()
  stop = connectChatSocket(() => {})
})
onBeforeUnmount(() => stop())
</script>

<template>
  <ChatPane mode="page" @open="open" />
</template>
