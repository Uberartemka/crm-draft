<script setup lang="ts">
import { managerById } from '../data/mock'
import { crm, toggleTask } from '../data/store'

function toneLabel(done: boolean, tone: string): string {
  if (done) return 'Готово'
  if (tone === 'today') return 'Сегодня'
  if (tone === 'soon') return 'Скоро'
  return 'В плане'
}

function toneClass(done: boolean, tone: string): string {
  if (done) return 'teal'
  if (tone === 'today') return 'pink'
  if (tone === 'soon') return 'orange'
  return 'gray'
}
</script>

<template>
  <section>
    <div class="toolbar">
      <p class="lede">Короткий список отдела на ближайшие дни. Галочка меняет состояние только в этом сеансе.</p>
    </div>
    <ul class="list">
      <li v-for="task in crm.tasks" :key="task.id" class="glass lift" :class="{ done: task.done }">
        <label>
          <input type="checkbox" :checked="task.done" @change="toggleTask(task.id)" />
          <span>
            <b>{{ task.title }}</b>
            <small>{{ managerById(task.managerId).name }} · до {{ task.due }}</small>
          </span>
        </label>
        <span class="chip" :class="toneClass(task.done, task.tone)">{{ toneLabel(task.done, task.tone) }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
}

label {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  cursor: pointer;
}

input {
  width: 18px;
  height: 18px;
  margin-top: 2px;
  accent-color: #5694df;
}

b,
small {
  display: block;
}

b {
  font-weight: 500;
}

small {
  color: var(--muted);
  font-size: 13px;
}

.done b {
  color: var(--muted);
  text-decoration: line-through;
}
</style>
