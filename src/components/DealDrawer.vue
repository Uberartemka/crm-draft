<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { formatRub } from '../data/format'
import { managerById, stages, type Deal, type StageId } from '../data/mock'
import Icon from './Icon.vue'

const props = defineProps<{ deal: Deal }>()
const emit = defineEmits<{ close: []; stage: [stage: StageId] }>()

const rows = computed(() => {
  const parts = props.deal.shipmentsPlus
  if (parts <= 0) return []
  const base = Math.floor(props.deal.sum / parts / 100) * 100
  return Array.from({ length: parts }, (_, index) => ({
    id: `ОТ-${7800 + index}`,
    date: index === parts - 1 ? '28.11.2026' : '20.11.2026',
    sum: index === parts - 1 ? props.deal.sum - base * (parts - 1) : base,
    status: index === parts - 1 && props.deal.stage !== 'ship' ? 'Готовится' : 'Отгружено',
  }))
})

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

function onStage(event: Event) {
  emit('stage', (event.target as HTMLSelectElement).value as StageId)
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <motion.div class="backdrop" :initial="{ opacity: 0 }" :animate="{ opacity: 1 }" :exit="{ opacity: 0 }" @click="emit('close')">
    <motion.aside
      class="drawer glass glass-strong"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="`deal-${deal.id}`"
      :initial="{ x: 28, opacity: 0 }"
      :animate="{ x: 0, opacity: 1 }"
      :exit="{ x: 24, opacity: 0 }"
      :transition="{ type: 'spring', stiffness: 320, damping: 32 }"
      @click.stop
    >
      <header class="head">
        <div>
          <p class="note">{{ deal.id }}</p>
          <h2 :id="`deal-${deal.id}`">{{ deal.company }}</h2>
        </div>
        <button type="button" class="icon-btn" aria-label="Закрыть" @click="emit('close')">
          <Icon name="close" />
        </button>
      </header>
      <dl>
        <div><dt>Менеджер</dt><dd>{{ managerById(deal.managerId).name }}</dd></div>
        <div><dt>Сумма</dt><dd>{{ formatRub(deal.sum) }}</dd></div>
        <div><dt>Позиция</dt><dd>{{ deal.product }}</dd></div>
        <div><dt>Контакт</dt><dd>{{ deal.contact }} · {{ deal.phone }}</dd></div>
        <div>
          <dt>Этап</dt>
          <dd>
            <select class="field" :value="deal.stage" @change="onStage">
              <option v-for="stage in stages" :key="stage.id" :value="stage.id">{{ stage.title }}</option>
            </select>
          </dd>
        </div>
      </dl>
      <section>
        <h3>Следующий шаг</h3>
        <p>{{ deal.next }}</p>
        <p class="note">{{ deal.note }}</p>
      </section>
      <section>
        <h3>Отгрузки</h3>
        <p v-if="rows.length === 0" class="note">Дополнительных отгрузок нет. Счётчик «Отгрузка +0».</p>
        <ul v-else>
          <li v-for="row in rows" :key="row.id">
            <span>{{ row.id }} · {{ row.date }} · {{ row.status }}</span>
            <b>{{ formatRub(row.sum) }}</b>
          </li>
        </ul>
      </section>
    </motion.aside>
  </motion.div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 30;
  background: color-mix(in srgb, var(--bg-2) 35%, transparent);
  display: flex;
  justify-content: flex-end;
  padding: 16px;
}

.drawer {
  width: min(420px, 100%);
  overflow: auto;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
}

h2 {
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.03em;
}

.icon-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid var(--line);
  background: var(--field);
  display: grid;
  place-items: center;
}

.icon-btn svg { width: 16px; height: 16px; }

dl { margin: 0; display: flex; flex-direction: column; gap: 10px; }
dl div { display: grid; grid-template-columns: 108px 1fr; gap: 8px; align-items: center; }
dt { color: var(--muted); font-size: 13px; }
dd { margin: 0; }

h3 { font-size: 15px; font-weight: 600; margin-bottom: 6px; }

ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
li { display: flex; justify-content: space-between; gap: 8px; padding-top: 8px; border-top: 1px solid var(--hairline); }
</style>
