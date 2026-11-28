<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { managerById, managerTone } from '../data/mock'
import { crm, sendMessage } from '../data/store'

const text = ref('')
const log = ref<HTMLElement | null>(null)

async function submit() {
  if (!text.value.trim()) return
  sendMessage(text.value)
  text.value = ''
  await nextTick()
  if (log.value) log.value.scrollTop = log.value.scrollHeight
}
</script>

<template>
  <section class="glass room">
    <header class="panel-hd">
      <div>
        <h2>Отдел продаж</h2>
        <p>Колядин, Дунаев, Паринов, Часовских · учебный канал</p>
      </div>
    </header>
    <div ref="log" class="log">
      <p class="day">28 ноября</p>
      <article v-for="message in crm.messages" :key="message.id" class="msg" :class="{ mine: message.managerId === 'kol' }">
        <p class="who">
          <i :style="{ background: managerTone[message.managerId].chart }"></i>
          {{ managerById(message.managerId).name }}
          <span>{{ message.at }}</span>
        </p>
        <p class="bubble">{{ message.text }}</p>
      </article>
    </div>
    <form @submit.prevent="submit">
      <input v-model="text" class="field" placeholder="Написать в отдел продаж" aria-label="Сообщение" />
      <button class="btn-primary" type="submit" :disabled="!text.trim()">Отправить</button>
    </form>
  </section>
</template>

<style scoped>
.room {
  min-height: calc(100vh - 148px);
  padding: 16px;
  display: flex;
  flex-direction: column;
}

.log {
  flex: 1;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 6px 2px 12px;
}

.day {
  align-self: center;
  color: var(--muted);
  font-size: 12.5px;
}

.msg {
  max-width: min(640px, 86%);
}

.msg.mine {
  align-self: flex-end;
}

.who {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
  color: var(--muted);
  font-size: 12.5px;
}

.who i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.bubble {
  padding: 10px 12px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.48);
  border: 1px solid rgba(255, 255, 255, 0.75);
}

.mine .bubble {
  background: rgba(255, 255, 255, 0.68);
}

form {
  display: flex;
  gap: 10px;
  margin-top: 8px;
}

.field {
  flex: 1;
}
</style>
