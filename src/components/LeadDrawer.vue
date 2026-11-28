<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, watch } from 'vue'
import Icon from './Icon.vue'
import { formatRub } from '../data/format'
import {
  activeColumns,
  managerById,
  managers,
  managerTone,
  newColumns,
  parkingColumns,
  stageTitle,
  type Lead,
  type ManagerId,
  type Stage,
} from '../data/mock'
import { setStage, showToast } from '../data/store'

const props = defineProps<{
  lead: Lead | null
  creating: boolean
}>()

const emit = defineEmits<{ close: [] }>()

const draft = reactive({
  company: '',
  managerId: 'kol' as ManagerId,
  sum: '',
  stage: 'call' as Stage,
})

const stages = computed(() => {
  if (props.creating || props.lead?.board === 'new') return [...newColumns, ...parkingColumns]
  return activeColumns
})

watch(
  () => props.creating,
  (on) => {
    if (!on) return
    draft.company = ''
    draft.managerId = 'kol'
    draft.sum = ''
    draft.stage = 'call'
  },
  { immediate: true },
)

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

function changeStage(event: Event) {
  if (!props.lead) return
  const value = (event.target as HTMLSelectElement).value as Stage
  setStage(props.lead.id, value)
}

function save() {
  if (!draft.company.trim()) return
  showToast('В этом черновике лид не сохраняется')
  emit('close')
}

function missingFile() {
  showToast('Файл демонстрационный, скачивание не подключено')
}
</script>

<template>
  <div class="backdrop" @click="emit('close')">
    <aside class="drawer glass glass-strong" role="dialog" aria-modal="true" aria-labelledby="lead-title" @click.stop>
      <header class="head">
        <div>
          <p class="note">{{ creating ? 'Новая карточка' : lead?.id }}</p>
          <h2 id="lead-title">{{ creating ? 'Новый лид' : lead?.company }}</h2>
        </div>
        <button type="button" class="icon-btn" aria-label="Закрыть" @click="emit('close')">
          <Icon name="close" />
        </button>
      </header>

      <form v-if="creating" class="form" @submit.prevent="save">
        <p class="note">Форма для черновика. Запись в базу не выполняется.</p>
        <label>
          Компания
          <input v-model="draft.company" class="field" placeholder="ООО «Учебный пример»" />
        </label>
        <label>
          Менеджер
          <select v-model="draft.managerId" class="field">
            <option v-for="person in managers" :key="person.id" :value="person.id">
              {{ person.name }}
            </option>
          </select>
        </label>
        <label>
          Сумма, ₽
          <input v-model="draft.sum" class="field" inputmode="numeric" placeholder="150 000" />
        </label>
        <label>
          Этап
          <select v-model="draft.stage" class="field">
            <option v-for="stage in stages" :key="stage.id" :value="stage.id">{{ stage.title }}</option>
          </select>
        </label>
        <button class="btn-primary" type="submit" :disabled="!draft.company.trim()">Сохранить</button>
      </form>

      <template v-else-if="lead">
        <dl class="meta">
          <div>
            <dt>Менеджер</dt>
            <dd>
              <i :style="{ background: managerTone[lead.managerId].chart }"></i>
              {{ managerById(lead.managerId).name }}
            </dd>
          </div>
          <div>
            <dt>Сумма</dt>
            <dd class="num">{{ formatRub(lead.sum) }}</dd>
          </div>
          <div>
            <dt>Этап</dt>
            <dd>
              <select class="field" :value="lead.stage" @change="changeStage">
                <option v-for="stage in stages" :key="stage.id" :value="stage.id">{{ stage.title }}</option>
              </select>
            </dd>
          </div>
          <div>
            <dt>Счётчик</dt>
            <dd>Отгрузка +{{ lead.shipmentsPlus }}</dd>
          </div>
          <div>
            <dt>Контакт</dt>
            <dd>{{ lead.contact }}</dd>
          </div>
          <div>
            <dt>Телефон</dt>
            <dd>{{ lead.phone }}</dd>
          </div>
          <div>
            <dt>Учебный ИНН</dt>
            <dd>{{ lead.inn }}</dd>
          </div>
          <div>
            <dt>Позиция</dt>
            <dd>{{ lead.product }}</dd>
          </div>
        </dl>

        <section>
          <h3>Комментарии</h3>
          <ul class="thread">
            <li v-for="comment in lead.comments" :key="comment.id">
              <b>{{ comment.author }}</b>
              <span>{{ comment.at }}</span>
              <p>{{ comment.text }}</p>
            </li>
          </ul>
        </section>

        <section>
          <h3>Вложения</h3>
          <ul class="files">
            <li v-for="file in lead.attachments" :key="file.name">
              <button type="button" @click="missingFile">
                <span>{{ file.name }}</span>
                <small>{{ file.size }}</small>
              </button>
            </li>
          </ul>
        </section>

        <section>
          <h3>Договор</h3>
          <p v-if="!lead.contract" class="empty">Договора в карточке ещё нет.</p>
          <div v-else class="contract">
            <b>{{ lead.contract.number }}</b>
            <span>от {{ lead.contract.date }}</span>
            <span class="chip" :class="lead.contract.status === 'Подписан' ? 'teal' : 'orange'">{{ lead.contract.status }}</span>
          </div>
        </section>

        <section>
          <h3>Отгрузки</h3>
          <p v-if="lead.shipments.length === 0" class="empty">Дополнительных отгрузок нет. Счётчик «Отгрузка +0».</p>
          <table v-else class="data">
            <thead>
              <tr>
                <th>Номер</th>
                <th>Дата</th>
                <th>Статус</th>
                <th class="r">Сумма</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in lead.shipments" :key="row.id">
                <td>{{ row.id }}</td>
                <td>{{ row.date }}</td>
                <td>{{ row.status }}</td>
                <td class="r">{{ formatRub(row.sum) }}</td>
              </tr>
            </tbody>
          </table>
        </section>
        <p class="note foot">Этап «{{ stageTitle(lead.stage) }}» меняется только в этом сеансе.</p>
      </template>
    </aside>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 30;
  background: rgba(206, 224, 234, 0.28);
  display: flex;
  justify-content: flex-end;
  padding: 16px;
}

.drawer {
  width: min(440px, 100%);
  overflow: auto;
  padding: 18px 18px 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.head,
.contract,
.files button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.head h2 {
  font-size: 22px;
  font-weight: 500;
  line-height: 1.25;
}

.icon-btn {
  width: 36px;
  height: 36px;
  flex: 0 0 auto;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.8);
  background: rgba(255, 255, 255, 0.45);
  display: grid;
  place-items: center;
}

.icon-btn svg {
  width: 16px;
  height: 16px;
}

.form,
.meta,
.thread,
.files {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.form label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: var(--muted);
}

.meta {
  margin: 0;
}

.meta div {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  gap: 8px;
  align-items: center;
}

.meta dt {
  color: var(--muted);
  font-size: 13px;
}

.meta dd {
  margin: 0;
}

.meta i {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 6px;
  border-radius: 50%;
}

h3 {
  margin-bottom: 8px;
  font-size: 15px;
  font-weight: 500;
}

.thread {
  list-style: none;
  margin: 0;
  padding: 0;
}

.thread li {
  padding: 10px 0;
  border-top: 1px solid rgba(70, 100, 130, 0.12);
}

.thread b {
  font-weight: 500;
  margin-right: 8px;
}

.thread span,
.files small,
.contract span {
  color: var(--muted);
  font-size: 12.5px;
}

.files {
  list-style: none;
  margin: 0;
  padding: 0;
}

.files button {
  width: 100%;
  text-align: left;
  border: 0;
  background: rgba(255, 255, 255, 0.4);
  border-radius: 12px;
  padding: 10px 12px;
}

.contract {
  justify-content: flex-start;
  padding: 12px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.4);
}

.foot {
  margin-top: auto;
}
</style>
