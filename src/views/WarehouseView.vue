<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { stock, stockState } from '../data/mock'

const route = useRoute()
const query = ref(typeof route.query.q === 'string' ? route.query.q : '')

watch(
  () => route.query.q,
  (value) => {
    if (typeof value === 'string') query.value = value
  },
)

const rows = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return stock
  return stock.filter((item) => `${item.sku} ${item.name} ${item.cell}`.toLowerCase().includes(q))
})

function label(state: 'ok' | 'low' | 'none'): string {
  if (state === 'none') return 'нет в наличии'
  if (state === 'low') return 'мало свободно'
  return 'достаточно'
}
</script>

<template>
  <section>
    <div class="toolbar">
      <p class="lede">Учебный склад: артикулы с пометкой демо, мок или «учебный». Свободно — это остаток минус резерв.</p>
      <input v-model="query" class="field search" type="search" placeholder="Артикул или ячейка" aria-label="Фильтр склада" />
    </div>
    <article class="glass panel">
      <table class="data">
        <thead>
          <tr>
            <th>Артикул</th>
            <th>Наименование</th>
            <th class="r">Остаток</th>
            <th class="r">Резерв</th>
            <th class="r">Свободно</th>
            <th>Ячейка</th>
            <th>Состояние</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in rows" :key="item.sku">
            <td>{{ item.sku }}</td>
            <td>{{ item.name }}</td>
            <td class="r">{{ item.qty }}</td>
            <td class="r">{{ item.reserved }}</td>
            <td class="r">{{ item.qty - item.reserved }}</td>
            <td>{{ item.cell }}</td>
            <td>
              <span class="chip" :class="stockState(item) === 'ok' ? 'teal' : stockState(item) === 'low' ? 'orange' : 'pink'">
                {{ label(stockState(item)) }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="rows.length === 0" class="empty">В демо-остатках ничего не нашлось.</p>
    </article>
  </section>
</template>

<style scoped>
.panel {
  padding: 16px;
}

.search {
  width: min(280px, 100%);
}
</style>
