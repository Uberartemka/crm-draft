<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import UserAvatar from './UserAvatar.vue'
import { managers, managerById, type ManagerId } from '../data/mock'

const model = defineModel<ManagerId>({ required: true })
const open = ref(false)
const query = ref('')
const focus = ref(0)
const root = ref<HTMLElement | null>(null)
const search = ref<HTMLInputElement | null>(null)

const current = computed(() => managerById(model.value))
const filtered = computed(() => {
  const text = query.value.trim().toLowerCase()
  if (!text) return managers
  return managers.filter((person) => person.full.toLowerCase().includes(text) || person.name.toLowerCase().includes(text))
})

function pick(id: ManagerId) {
  model.value = id
  open.value = false
  query.value = ''
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    focus.value = Math.min(focus.value + 1, Math.max(filtered.value.length - 1, 0))
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    focus.value = Math.max(focus.value - 1, 0)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const person = filtered.value[focus.value]
    if (person) pick(person.id)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    open.value = false
  }
}

function onPointer(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) open.value = false
}

watch(open, async (value) => {
  if (!value) return
  query.value = ''
  focus.value = Math.max(filtered.value.findIndex((person) => person.id === model.value), 0)
  await nextTick()
  search.value?.focus()
})

watch(query, () => { focus.value = 0 })

onMounted(() => document.addEventListener('pointerdown', onPointer))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointer))
</script>

<template>
  <div ref="root" class="picker">
    <button
      type="button"
      class="box"
      role="combobox"
      aria-label="Исполнитель"
      aria-haspopup="listbox"
      :aria-expanded="open"
      @click="open = !open"
    >
      <UserAvatar :id="model" :size="22" />
      <span>{{ current.full }}</span>
    </button>
    <div v-if="open" class="menu">
      <input
        ref="search"
        v-model="query"
        class="field"
        type="search"
        placeholder="Найти сотрудника"
        aria-label="Найти исполнителя"
        @keydown="onKey"
      />
      <ul role="listbox" aria-label="Исполнители">
        <li v-for="(person, index) in filtered" :key="person.id" role="presentation">
          <button
            type="button"
            class="option"
            role="option"
            :class="{ on: person.id === model, focus: index === focus }"
            :aria-selected="person.id === model"
            @mouseenter="focus = index"
            @click="pick(person.id)"
          >
            <UserAvatar :id="person.id" :size="22" />
            <span>{{ person.full }}</span>
          </button>
        </li>
        <li v-if="!filtered.length" class="empty">Никого не нашли</li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.picker { position: relative; }
.box, .option {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  text-align: left;
  color: var(--ink);
  font-weight: 650;
}
.box {
  border: 1px solid var(--line);
  background: var(--field);
  border-radius: 12px;
  padding: 6px 10px;
  min-height: 40px;
}
.menu {
  position: absolute;
  z-index: 6;
  left: 0;
  right: 0;
  top: calc(100% + 4px);
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  border-radius: 14px;
  box-shadow: var(--shadow);
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.option {
  border: 0;
  background: transparent;
  border-radius: 10px;
  padding: 6px 8px;
}
.option.on, .option.focus, .option:hover {
  background: color-mix(in srgb, var(--accent) 16%, transparent);
}
.empty { color: var(--muted); font-size: 12px; padding: 6px 8px; }
</style>
