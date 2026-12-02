<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Deal } from '../../data/mock'
import Icon from '../Icon.vue'
import { NEW_FUNNEL, PARKED_STATUSES } from '../../port/types'
import { tasksApi } from '../../port/api'
import {
  leadCardApi,
  type ProdAttachment,
  type ProdComment,
  type ProdContact,
  type ProdShipment,
} from '../../port/leadCardApi'

const props = defineProps<{ section: string; deal: Deal | null }>()

const liveId = computed(() => {
  const id = props.deal?.id ?? ''
  return /^\d+$/.test(id) ? Number(id) : null
})

const note = ref('')
const inn = ref('')
const kpp = ref('')
const ogrn = ref('')
const site = ref('')
const address = ref('')
const okved = ref('')
const source = ref('')
const category = ref('')
const city = ref('')
const region = ref('')
const holding = ref('')
const need = ref('')
const status = ref('новый')
const requisites = ref('')
const bik = ref('')
const bankLine = ref('')
const contractOn = ref(false)
const contractSigned = ref(false)
const linked = ref(false)
const contacts = ref<Array<ProdContact | { id: string; name: string; position: string; phone: string }>>([])
const contactForm = ref({ name: '', position: '', phone: '' })
const editing = ref<number | string | null>(null)
const comments = ref<Array<{ id: string | number; author: string; at: string; text: string }>>([])
const commentText = ref('')
const files = ref<ProdAttachment[]>([])
const localFiles = ref<string[]>([])
const dragOver = ref(false)
const uploading = ref(false)
const shipments = ref<ProdShipment[]>([])
const tasks = ref<Array<{ id: number | string; title: string; status: string }>>([])
const taskTitle = ref('Позвонить по спецификации')
const calls = ref<Array<{ id: string; when: string; kind: string; line: string }>>([])
const callKind = ref<'outgoing' | 'incoming'>('outgoing')
const callSummary = ref('')
const callText = ref('')
const invite = ref('')
const cabinetLogin = ref('')
const requests = ref<string[]>([])
const apiNote = ref('')

function maps(kind: 'yandex' | '2gis') {
  const q = encodeURIComponent([props.deal?.company, address.value, city.value].filter(Boolean).join(' '))
  return kind === 'yandex'
    ? `https://yandex.ru/maps/?text=${q}`
    : `https://2gis.ru/search/${q}`
}

function fillDemo() {
  const deal = props.deal
  inn.value = '3666000000'
  kpp.value = '366601001'
  ogrn.value = '1023600000000'
  site.value = 'https://example.ru'
  address.value = 'г. Воронеж, ул. Промышленная, д. 1'
  okved.value = '46.69 — Торговля подшипниками'
  source.value = deal?.product ? 'заявка с сайта' : ''
  category.value = 'Производство'
  city.value = 'Воронеж'
  region.value = 'Воронежская область'
  holding.value = 'ЭКОНИВА'
  need.value = deal ? `Нужны ${deal.product}. Сумма в карточке учебная.` : ''
  status.value = 'целевой'
  requisites.value = 'р/с 40702810000000000001, банк учебный'
  contractOn.value = false
  contractSigned.value = false
  linked.value = false
  contacts.value = [
    { id: 'c1', name: 'Елена Волкова', position: 'Закупщик', phone: '+79001112036' },
  ]
  comments.value = [
    { id: 'h1', author: 'История', at: '24.11.2026', text: 'Изменил(а): потребность, город' },
    { id: 'm1', author: 'Сергей Никитин', at: '27.11.2026', text: 'Снабжение смотрит КП внутри.' },
  ]
  localFiles.value = ['спецификация-demo-6204.pdf']
  tasks.value = [{ id: 't-demo', title: 'Первый звонок по DEMO-6204', status: 'todo' }]
  calls.value = [{ id: 'call-1', when: '27.11.2026 15:15', kind: 'Исходящий', line: 'Зафиксировали следующий шаг по карточке.' }]
  invite.value = ''
  cabinetLogin.value = ''
  requests.value = []
  shipments.value = []
  apiNote.value = liveId.value ? '' : 'Демо без числового id: поля на месте, запросы к crmdot не уходят.'
}

async function loadLive(id: number) {
  apiNote.value = ''
  const [people, taskRows, contactRows, commentRows, fileRows, shipRows] = await Promise.all([
    leadCardApi.participants(id),
    tasksApi.list({ client_id: id }).then((r) => r.data).catch(() => null),
    leadCardApi.contacts(id),
    leadCardApi.comments(id),
    leadCardApi.attachments(id),
    leadCardApi.shipments(id),
  ])
  void people
  if (taskRows) tasks.value = taskRows.map((row) => ({ id: row.id, title: row.title, status: row.status }))
  if (contactRows) contacts.value = contactRows
  if (commentRows) {
    comments.value = commentRows.map((row: ProdComment) => ({
      id: row.id,
      author: row.author_name || 'Сотрудник',
      at: (row.created_at || '').slice(0, 16),
      text: row.content,
    }))
  }
  if (fileRows) files.value = fileRows
  if (shipRows) shipments.value = shipRows
  if (!contactRows && !commentRows) apiNote.value = 'Прод не ответил (сеть или 401). Показан учебный фолбэк.'
}

watch(() => props.deal?.id, () => {
  fillDemo()
  if (liveId.value) void loadLive(liveId.value)
}, { immediate: true })

async function saveField(field: string, value: unknown) {
  if (!liveId.value) return
  const ok = await leadCardApi.patch(liveId.value, { [field]: value })
  if (!ok) apiNote.value = 'PATCH /api/leads/{id} не прошёл. Значение осталось в карточке.'
}

async function moveStatus(next: string) {
  status.value = next
  if (!liveId.value) return
  const ok = await leadCardApi.status(liveId.value, next)
  if (!ok) apiNote.value = 'PUT /api/leads/{id}/status не прошёл.'
}

async function backToNew() {
  status.value = 'новый'
  if (!liveId.value) return
  const ok = await leadCardApi.returnToNew(liveId.value)
  if (!ok) apiNote.value = 'POST /api/leads/{id}/return-to-new не прошёл.'
}

async function addContact() {
  const body = { ...contactForm.value }
  if (!body.phone.trim()) return
  if (liveId.value) {
    const created = await leadCardApi.addContact(liveId.value, body)
    if (created) contacts.value = [...contacts.value, created]
    else apiNote.value = 'POST /api/leads/{id}/contacts не прошёл.'
  } else {
    contacts.value = [...contacts.value, { id: `c-${Date.now()}`, ...body }]
  }
  contactForm.value = { name: '', position: '', phone: '' }
}

async function removeContact(id: number | string) {
  contacts.value = contacts.value.filter((row) => row.id !== id)
  if (liveId.value && typeof id === 'number') await leadCardApi.deleteContact(liveId.value, id)
}

async function saveContact(row: { id: number | string; name: string; position: string; phone: string }) {
  editing.value = null
  if (liveId.value && typeof row.id === 'number') {
    await leadCardApi.patchContact(liveId.value, row.id, { name: row.name, position: row.position, phone: row.phone })
  }
}

async function addComment() {
  const text = commentText.value.trim()
  if (!text) return
  comments.value = [...comments.value, { id: `m-${Date.now()}`, author: 'Вы', at: 'сейчас', text }]
  commentText.value = ''
  if (liveId.value) {
    const ok = await leadCardApi.addComment(liveId.value, text)
    if (!ok) apiNote.value = 'POST /api/leads/{id}/comments не прошёл.'
  }
}

async function addTask() {
  const title = taskTitle.value.trim()
  if (!title || !liveId.value) {
    tasks.value = [{ id: `t-${Date.now()}`, title: title || 'Новая задача', status: 'todo' }, ...tasks.value]
    return
  }
  try {
    const { data } = await tasksApi.create({
      title,
      description: '',
      status: 'todo',
      priority: 'medium',
      client_id: liveId.value,
    })
    tasks.value = [{ id: data.id, title: data.title, status: data.status }, ...tasks.value]
  } catch {
    apiNote.value = 'POST /api/tasks не прошёл.'
    tasks.value = [{ id: `t-${Date.now()}`, title, status: 'todo' }, ...tasks.value]
  }
}

function logCall() {
  const line = callSummary.value.trim() || callText.value.trim()
  if (!line) return
  calls.value = [{
    id: `call-${Date.now()}`,
    when: 'сейчас',
    kind: callKind.value === 'incoming' ? 'Входящий' : 'Исходящий',
    line,
  }, ...calls.value]
  callSummary.value = ''
  callText.value = ''
  note.value = 'Журнал звонков в карточке есть. URL callsApi.listForLead в переданных файлах нет, поэтому запись остаётся в черновике.'
}

function issueInvite() {
  invite.value = `https://demo.crm/enter/${props.deal?.id ?? 'lead'}-${Math.random().toString(36).slice(2, 8)}`
  note.value = 'Ссылка кабинета собрана локально: cabinetApi.invite в переданных исходниках без URL.'
}

function previewFile(file: ProdAttachment) {
  const name = file.original_name.toLowerCase()
  const preview = /\.(pdf|doc|docx|png|jpe?g|webp)$/.test(name)
  const url = preview ? `${file.url}${file.url.includes('?') ? '&' : '?'}preview=pdf` : file.url
  window.open(url, '_blank', 'noopener')
}

function onDragLeave(event: DragEvent) {
  const next = event.relatedTarget
  const current = event.currentTarget
  if (next instanceof Node && current instanceof Node && current.contains(next)) return
  dragOver.value = false
}

async function uploadOne(file: File) {
  if (!liveId.value) {
    localFiles.value = [...localFiles.value, file.name]
    apiNote.value = 'Демо без числового id: файл в черновике, POST /api/files не уходит.'
    return
  }
  const uploaded = await leadCardApi.uploadFile(file)
  const fileId = Number(uploaded?.id ?? uploaded?.file_id)
  if (!uploaded || !Number.isFinite(fileId) || fileId <= 0) {
    localFiles.value = [...localFiles.value, file.name]
    apiNote.value = 'POST /api/files не прошёл. Файл остался в черновике.'
    return
  }
  const attached = await leadCardApi.attach(liveId.value, fileId)
  const fresh = await leadCardApi.attachments(liveId.value)
  if (fresh) files.value = fresh
  else {
    files.value = [...files.value, { file_id: fileId, original_name: file.name, url: '' }]
  }
  apiNote.value = attached ? '' : 'POST /api/leads/{id}/attachments не прошёл.'
}

async function ingest(list: File[]) {
  if (!list.length || uploading.value) return
  uploading.value = true
  dragOver.value = false
  try {
    for (const file of list) await uploadOne(file)
  } finally {
    uploading.value = false
  }
}

function onUpload(event: Event) {
  const input = event.target as HTMLInputElement
  const list = Array.from(input.files ?? [])
  input.value = ''
  void ingest(list)
}

function onDrop(event: DragEvent) {
  dragOver.value = false
  void ingest(Array.from(event.dataTransfer?.files ?? []))
}

const funnel = [...NEW_FUNNEL, ...PARKED_STATUSES]
</script>

<template>
  <p v-if="apiNote || note" class="banner">{{ apiNote || note }}</p>

  <template v-if="section === 'requisites'">
    <h2>Реквизиты и компания</h2>
    <div class="fields">
      <label class="field-row"><span class="field-label">ИНН</span><input v-model="inn" class="field mono" @change="saveField('inn', inn)" /></label>
      <label class="field-row"><span class="field-label">КПП</span><input v-model="kpp" class="field mono" @change="saveField('kpp', kpp)" /></label>
      <label class="field-row"><span class="field-label">ОГРН</span><input v-model="ogrn" class="field mono" /></label>
      <label class="field-row"><span class="field-label">Сайт</span><input v-model="site" class="field" @change="saveField('contacts', site)" /></label>
      <label class="field-row"><span class="field-label">Адрес</span><input v-model="address" class="field" /></label>
      <div class="field-row">
        <span class="field-label">Карты</span>
        <span class="inline">
          <a class="btn-ghost" :href="maps('yandex')" target="_blank" rel="noopener">Яндекс.Карты</a>
          <a class="btn-ghost" :href="maps('2gis')" target="_blank" rel="noopener">2ГИС</a>
        </span>
      </div>
      <label class="field-row"><span class="field-label">ОКВЭД</span><input v-model="okved" class="field" /></label>
      <label class="field-row"><span class="field-label">Отрасль</span><input v-model="category" class="field" @change="saveField('category', category)" /></label>
      <label class="field-row"><span class="field-label">Источник</span><input v-model="source" class="field" @change="saveField('query', source)" /></label>
      <label class="field-row"><span class="field-label">Город</span><input v-model="city" class="field" @change="saveField('city', city)" /></label>
      <label class="field-row"><span class="field-label">Регион</span><input v-model="region" class="field" @change="saveField('region', region)" /></label>
      <label class="field-row"><span class="field-label">Холдинг</span><input v-model="holding" class="field" @change="saveField('holding', holding)" /></label>
      <label class="field-row"><span class="field-label">Потребность</span><textarea v-model="need" rows="3" @change="saveField('need_description', need)" /></label>
      <div class="field-row">
        <span class="field-label">Этап</span>
        <span class="inline">
          <button v-for="item in funnel" :key="item" type="button" class="chip-btn" :class="{ on: status === item }" @click="moveStatus(item)">{{ item }}</button>
          <button type="button" class="btn-ghost" @click="backToNew">Вернуть в новые</button>
        </span>
      </div>
    </div>
    <p class="hint">Подсказки ЕГРЮЛ вызываются из карточки через dadataApi.party. URL этого клиента в переданных файлах нет, поэтому ИНН и КПП пишутся PATCH-ом.</p>
  </template>

  <template v-else-if="section === 'work'">
    <h2>Работа, задачи и встречи</h2>
    <div class="inline">
      <input v-model="taskTitle" class="field" aria-label="Задача" />
      <button type="button" class="btn-primary" @click="addTask">Поставить задачу</button>
    </div>
    <ul class="rows">
      <li v-for="task in tasks" :key="task.id"><b>{{ task.title }}</b><span class="note">{{ task.status }}</span></li>
    </ul>
    <p class="hint">Список: GET /api/tasks?client_id=. Создание: POST /api/tasks. Соисполнители: GET/POST/DELETE /api/leads/{id}/participants.</p>
  </template>

  <template v-else-if="section === 'contacts'">
    <h2>Контакты</h2>
    <ul class="rows">
      <li v-for="row in contacts" :key="row.id">
        <template v-if="editing === row.id">
          <input v-model="row.name" class="field" />
          <input v-model="row.position" class="field" />
          <input v-model="row.phone" class="field" />
          <button type="button" class="btn-primary" @click="saveContact(row)">Сохранить</button>
        </template>
        <template v-else>
          <b>{{ row.name || 'Без имени' }}</b>
          <span class="note">{{ row.position }} · {{ row.phone }}</span>
          <button type="button" class="btn-ghost" @click="editing = row.id">Править</button>
          <button type="button" class="btn-ghost" @click="removeContact(row.id)">Удалить</button>
        </template>
      </li>
    </ul>
    <div class="inline">
      <input v-model="contactForm.name" class="field" placeholder="Имя" aria-label="Имя контакта" />
      <input v-model="contactForm.position" class="field" placeholder="Должность" aria-label="Должность" />
      <input v-model="contactForm.phone" class="field" placeholder="Телефон" aria-label="Телефон" />
      <button type="button" class="btn-primary" @click="addContact">Добавить</button>
    </div>
  </template>

  <template v-else-if="section === 'onec'">
    <h2>1С</h2>
    <p class="hint">Контрагент, заказы и реализации. Кнопки linkOneC, ordersOneC и createShipmentOneC есть в продовом компоненте, но их URL нет в leads.py.</p>
    <div class="inline">
      <button type="button" class="btn-primary" :disabled="linked" @click="linked = true">{{ linked ? 'Связан с 1С' : 'Связать с 1С' }}</button>
    </div>
    <p v-if="!shipments.length" class="empty-box">Заказов и реализаций в 1С ещё нет</p>
    <ul v-else class="rows">
      <li v-for="row in shipments" :key="row.id"><b>{{ row.supplier_name || 'Реализация' }}</b><span class="note">{{ row.comment }}</span></li>
    </ul>
  </template>

  <template v-else-if="section === 'contract'">
    <h2>Договоры и банк</h2>
    <label class="check"><input v-model="contractOn" type="checkbox" @change="saveField('is_contract', contractOn)" /> Договор</label>
    <button type="button" class="chip-btn" :class="{ on: contractSigned }" @click="contractSigned = !contractSigned; saveField('contract_signed', contractSigned)">{{ contractSigned ? 'Подписан' : 'Не подписан' }}</button>
    <button type="button" class="btn-ghost" @click="liveId && leadCardApi.contractTask(liveId)">Задача на договор</button>
    <label class="field-row"><span class="field-label">БИК</span><input v-model="bik" class="field mono" placeholder="9 цифр" @change="bankLine = bik ? `БИК ${bik}` : bankLine" /></label>
    <p v-if="bankLine" class="note">{{ bankLine }}. Подсказки банка идут через dadataApi.bank; URL в переданных файлах нет.</p>
    <textarea v-model="requisites" rows="4" placeholder="Реквизиты контрагента…" @change="saveField('contract_requisites', requisites)" />
  </template>

  <template v-else-if="section === 'cabinet'">
    <h2>Личный кабинет</h2>
    <p class="hint">Одноразовая ссылка. Клиент сам задаёт пароль и попадает в оборудование, дефектовку и заявки.</p>
    <button type="button" class="btn-primary" @click="issueInvite">{{ invite ? 'Новая ссылка' : 'Ссылка для входа' }}</button>
    <p v-if="cabinetLogin" class="note">Вход: {{ cabinetLogin }}</p>
    <input v-if="invite" class="field" readonly :value="invite" aria-label="Ссылка кабинета" />
    <p class="empty-box">{{ requests.length ? requests.join(', ') : 'Заявки из кабинета: пока нет' }}</p>
  </template>

  <template v-else-if="section === 'calls'">
    <h2>Звонки и расшифровки</h2>
    <div class="seg">
      <button type="button" :class="{ on: callKind === 'outgoing' }" @click="callKind = 'outgoing'">Исходящий</button>
      <button type="button" :class="{ on: callKind === 'incoming' }" @click="callKind = 'incoming'">Входящий</button>
    </div>
    <input v-model="callSummary" class="field" placeholder="Одно предложение" aria-label="Суть звонка" />
    <textarea v-model="callText" rows="3" placeholder="Расшифровка" />
    <button type="button" class="btn-primary" @click="logCall">Записать звонок</button>
    <ul class="rows">
      <li v-for="row in calls" :key="row.id"><b>{{ row.kind }}</b><span class="note">{{ row.when }} · {{ row.line }}</span></li>
    </ul>
  </template>

  <template v-else-if="section === 'files'">
    <h2>Файлы и вложения</h2>
    <label
      class="drop"
      :class="{ over: dragOver, busy: uploading }"
      @dragenter.prevent="dragOver = true"
      @dragover.prevent="dragOver = true"
      @dragleave="onDragLeave"
      @drop.prevent="onDrop"
    >
      <Icon name="clip" />
      <span>{{ uploading ? 'Загрузка…' : 'Перетащите файл' }}</span>
      <input type="file" multiple :disabled="uploading" @change="onUpload" />
    </label>
    <ul class="rows">
      <li v-for="name in localFiles" :key="name"><b>{{ name }}</b></li>
      <li v-for="file in files" :key="file.file_id">
        <button type="button" class="btn-ghost" @click="previewFile(file)">{{ file.original_name }}</button>
        <button type="button" class="btn-ghost" @click="leadCardApi.detach(liveId || 0, file.file_id)">Открепить</button>
      </li>
    </ul>
    <p class="hint">Список и открепление: /api/leads/{id}/attachments. Для .doc, PDF и картинок к ссылке добавляется preview=pdf.</p>
  </template>

  <template v-else-if="section === 'comments'">
    <h2>Комментарии и история</h2>
    <ul class="rows">
      <li v-for="row in comments" :key="row.id"><b>{{ row.author }}</b><span class="note">{{ row.at }}</span><p>{{ row.text }}</p></li>
    </ul>
    <div class="inline">
      <input v-model="commentText" class="field" placeholder="Комментарий по лиду…" aria-label="Комментарий" @keydown.enter.prevent="addComment" />
      <button type="button" class="btn-primary" @click="addComment">Отправить</button>
    </div>
  </template>
</template>

<style scoped>
h2 { margin-bottom: 12px; }
.fields { display: flex; flex-direction: column; gap: 14px; }
.field-row { display: grid; grid-template-columns: 140px minmax(0, 1fr); gap: 12px; align-items: start; }
.inline { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.hint, .note { color: var(--muted); font-size: 12px; }
.banner { margin: 0 0 12px; padding: 10px 12px; border-radius: 12px; background: var(--field); }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
textarea, .field { width: 100%; }
.check { display: flex; gap: 8px; align-items: center; margin: 8px 0; }
.drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 148px;
  margin: 0 0 14px;
  padding: 20px;
  border-radius: 18px;
  border: 1px dashed var(--line);
  background: var(--field);
  color: var(--muted);
  cursor: pointer;
  position: relative;
  text-align: center;
}
.drop svg { width: 28px; height: 28px; }
.drop.over {
  border-color: var(--accent);
  outline: 2px solid var(--accent);
  color: var(--ink);
}
.drop.busy { opacity: 0.7; }
.drop input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
</style>
