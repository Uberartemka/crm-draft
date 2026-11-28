<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { formatRub } from '../data/format'
import { managerById, orders, statusTone } from '../data/mock'

const route = useRoute()
const query = ref('')
const selectedId = ref(typeof route.query.id === 'string' ? route.query.id : '')

watch(
  () => route.query.id,
  (id) => {
    if (typeof id === 'string') selectedId.value = id
  },
)

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return orders
  return orders.filter((order) =>
    [order.id, order.company, order.sku, managerById(order.managerId).name].join(' ').toLowerCase().includes(q),
  )
})

const selected = computed(() => orders.find((order) => order.id === selectedId.value) ?? null)
</script>

<template>
  <section>
    <div class="toolbar">
      <p class="lede">Учебные заказы на подшипники и сопутствующие позиции. Строка открывает краткую карточку, без проведения документа.</p>
      <input v-model="query" class="field search" type="search" placeholder="Фильтр по номеру или клиенту" aria-label="Фильтр заказов" />
    </div>
    <article class="glass panel">
      <table class="data clickable">
        <thead>
          <tr>
            <th>Номер</th>
            <th>Клиент</th>
            <th>Менеджер</th>
            <th>Статус</th>
            <th>Дата</th>
            <th class="r">Сумма</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="order in filtered" :key="order.id" :class="{ on: order.id === selectedId }" @click="selectedId = order.id">
            <td>{{ order.id }}</td>
            <td>{{ order.company }}</td>
            <td>{{ managerById(order.managerId).name }}</td>
            <td><span class="chip" :class="statusTone(order.status)">{{ order.status }}</span></td>
            <td>{{ order.date }}</td>
            <td class="r">{{ formatRub(order.sum) }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="filtered.length === 0" class="empty">В демо-заказах ничего не нашлось.</p>
    </article>
    <article v-if="selected" class="glass detail">
      <h2>{{ selected.id }}</h2>
      <p>{{ selected.company }} · {{ selected.sku }}</p>
      <p class="note">{{ managerById(selected.managerId).name }} · {{ selected.date }} · {{ formatRub(selected.sum) }}</p>
      <p class="note">Счёт и накладная в этом черновике не приложены.</p>
    </article>
  </section>
</template>

<style scoped>
.panel,
.detail {
  padding: 16px;
}

.search {
  width: min(320px, 100%);
}

.detail {
  margin-top: 14px;
}

.detail h2 {
  font-size: 18px;
  font-weight: 500;
  margin-bottom: 4px;
}
</style>
