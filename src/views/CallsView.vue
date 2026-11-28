<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatScore } from '../data/format'
import { callStats, calls, managerById, managerTone } from '../data/mock'

const selectedId = ref(calls[0]?.id ?? '')
const selected = computed(() => calls.find((item) => item.id === selectedId.value) ?? calls[0])
const ring = 2 * Math.PI * 32

function dash(score: number): string {
  const filled = (score / 10) * ring
  return `${filled} ${ring}`
}
</script>

<template>
  <section>
    <div class="toolbar">
      <p class="lede">Журнал АТС Tele2 и демо-разбор каждого звонка: краткое содержание, новый или действующий клиент, следующий шаг и оценка. Это не боевая модель.</p>
    </div>

    <div class="stats">
      <article v-for="row in callStats" :key="row.id" class="glass stat">
        <header>
          <span class="ava" :style="{ background: managerTone[row.id].bg, color: managerTone[row.id].fg }">
            {{ managerById(row.id).initials }}
          </span>
          <b>{{ managerById(row.id).name }}</b>
        </header>
        <p class="line"><span>Звонки за 7 дней</span><strong>{{ row.calls }}</strong></p>
        <p class="line"><span>Средняя оценка</span><strong>{{ formatScore(row.score) }}</strong></p>
        <p class="line"><span>Минуты</span><strong>{{ row.minutes }}</strong></p>
      </article>
    </div>

    <div class="layout">
      <article class="glass panel">
        <header class="panel-hd">
          <h2>Последние звонки</h2>
          <p>источник Tele2 · 8 записей из недели</p>
        </header>
        <table class="data clickable">
          <thead>
            <tr>
              <th>Когда</th>
              <th>Клиент</th>
              <th>Менеджер</th>
              <th>Время</th>
              <th class="r">Оценка</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="call in calls"
              :key="call.id"
              :class="{ on: call.id === selected?.id }"
              @click="selectedId = call.id"
            >
              <td>
                {{ call.at }}
                <small>{{ call.direction === 'in' ? 'входящий' : 'исходящий' }}</small>
              </td>
              <td>
                {{ call.company }}
                <small>{{ call.phone }} · {{ call.kind === 'new' ? 'новый' : 'действующий' }}</small>
              </td>
              <td>{{ managerById(call.managerId).name }}</td>
              <td>{{ call.duration }}</td>
              <td class="r">{{ formatScore(call.score) }}</td>
            </tr>
          </tbody>
        </table>
      </article>

      <article v-if="selected" class="glass panel ai">
        <header class="ai-head">
          <div>
            <p class="note">Демо-разбор · {{ selected.id }}</p>
            <h2>{{ selected.company }}</h2>
            <p class="note">{{ selected.at }} · {{ managerById(selected.managerId).name }} · {{ selected.duration }}</p>
          </div>
          <svg class="ring" viewBox="0 0 80 80" role="img" :aria-label="`Оценка ${formatScore(selected.score)} из 10`">
            <circle cx="40" cy="40" r="32" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="6" />
            <circle
              cx="40"
              cy="40"
              r="32"
              fill="none"
              stroke="#5694DF"
              stroke-width="6"
              stroke-linecap="round"
              :stroke-dasharray="dash(selected.score)"
              transform="rotate(-90 40 40)"
            />
            <text x="40" y="45" text-anchor="middle">{{ formatScore(selected.score) }}</text>
          </svg>
        </header>
        <h3>Кратко</h3>
        <p>{{ selected.summary }}</p>
        <div class="facts">
          <div>
            <span>Клиент</span>
            <strong>
              <i class="chip" :class="selected.kind === 'new' ? 'blue' : 'teal'">
                {{ selected.kind === 'new' ? 'Новый' : 'Действующий' }}
              </i>
            </strong>
          </div>
          <div>
            <span>Следующий шаг</span>
            <strong>{{ selected.next }}</strong>
          </div>
          <div>
            <span>Номер</span>
            <strong>{{ selected.phone }}</strong>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.stat,
.panel {
  padding: 14px;
}

.stat header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.ava {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 11px;
  font-weight: 600;
}

.stat b {
  font-weight: 500;
}

.line {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-top: 6px;
  font-size: 13.5px;
}

.line span {
  color: var(--muted);
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(300px, 0.82fr);
  gap: 16px;
  align-items: start;
}

small {
  display: block;
  color: var(--muted);
  font-size: 12px;
}

.ai-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.ai h2 {
  font-size: 20px;
  font-weight: 500;
  line-height: 1.25;
}

.ai h3 {
  margin: 8px 0 6px;
  font-size: 14px;
  font-weight: 500;
  color: var(--muted);
}

.ring {
  width: 84px;
  height: 84px;
  flex: 0 0 auto;
}

.ring text {
  font-family: 'Jost', sans-serif;
  font-size: 16px;
  font-weight: 500;
  fill: var(--ink);
}

.facts {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 14px;
}

.facts div {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding-top: 8px;
  border-top: 1px solid rgba(70, 100, 130, 0.12);
}

.facts span {
  color: var(--muted);
  font-size: 12.5px;
}

.facts strong {
  font-weight: 500;
}

@media (max-width: 1200px) {
  .stats,
  .layout {
    grid-template-columns: 1fr 1fr;
  }

  .layout {
    grid-template-columns: 1fr;
  }
}
</style>
