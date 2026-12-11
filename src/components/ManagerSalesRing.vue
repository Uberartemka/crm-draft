<script setup lang="ts">
import { computed } from 'vue'
import { formatPct, formatRub } from '../data/format'
import type { SalesGroup } from '../data/managerReport'
import StockReveal from './StockReveal.vue'

const props = defineProps<{ title: string; groups: SalesGroup[] }>()
defineEmits<{ select: [SalesGroup] }>()
const colors = ['#297653', '#6898ca', '#b67e39', '#916fa9', '#648a91', '#a85862']
const brandColors: Record<string, string> = {
  Solis: colors[0]!,
  Linea: colors[1]!,
  Luma: colors[2]!,
  Forma: colors[3]!,
  Nord: colors[4]!,
}
const slices = computed(() => {
  const sum = props.groups.reduce((n, g) => n + g.revenue, 0)
  let offset = 0
  return props.groups.map((group, i) => {
    const share = sum ? (group.revenue / sum) * 100 : 0
    const slice = { group, share, offset, color: brandColors[group.key] ?? colors[i % colors.length] }
    offset += share
    return slice
  })
})
const total = computed(() => props.groups.reduce((n, g) => n + g.revenue, 0))
</script>
<template>
  <StockReveal class="glass ring-card">
    <h2>{{ title }}</h2>
    <div v-if="slices.length" class="inside">
      <div class="ring">
        <svg viewBox="0 0 160 160" aria-hidden="true">
          <circle
            v-for="s in slices"
            :key="s.group.key"
            cx="80"
            cy="80"
            r="63"
            fill="none"
            stroke-width="19"
            pathLength="100"
            :stroke="s.color"
            :stroke-dasharray="(s.share > 1 && slices.length > 1 ? s.share - 0.8 : s.share) + ' 100'"
            :stroke-dashoffset="-s.offset"
            transform="rotate(-90 80 80)"
            @click="$emit('select', s.group)"
          >
            <title>{{ s.group.label }} · {{ formatRub(s.group.revenue) }}</title>
          </circle>
        </svg>
        <div class="center">
          <b>{{ new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(total / 1000) }}</b
          ><small>тыс. ₽</small>
        </div>
      </div>
      <div class="legend">
        <button v-for="s in slices" :key="s.group.key" @click="$emit('select', s.group)">
          <span
            ><i :style="{ background: s.color }" /><b>{{ s.group.label }}</b
            ><strong>{{ formatPct(s.share, 0) }}</strong></span
          >
          <small
            >{{ formatRub(s.group.revenue) }} ·
            {{ s.group.margin == null ? 'маржа неизвестна' : 'маржа ' + formatPct(s.group.margin) }}</small
          >
        </button>
      </div>
    </div>
    <p v-else class="note">За выбранный период отгрузок нет.</p>
  </StockReveal>
</template>
<style scoped>
.ring-card {
  padding: 22px;
  border-radius: 22px;
  min-width: 0;
}
.ring-card h2 {
  margin: 0 0 14px;
  font-size: 18px;
  letter-spacing: -0.03em;
}
.inside {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}
.ring {
  position: relative;
  width: clamp(112px, 12vw, 168px);
  aspect-ratio: 1;
  flex: none;
}
.ring circle {
  cursor: pointer;
}
.ring svg {
  width: 100%;
  height: 100%;
  opacity: 0;
  transform: rotate(-18deg);
  transition:
    opacity 0.55s,
    transform 0.7s ease-out;
}
.revealed .ring svg {
  opacity: 1;
  transform: none;
}
.center {
  position: absolute;
  inset: 30% 6%;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 2px;
  pointer-events: none;
}
.center b {
  font-size: clamp(14px, 1.4vw, 20px);
  letter-spacing: -0.04em;
}
.center small,
.legend small {
  color: var(--muted);
  font-size: 11px;
}
.legend {
  display: grid;
  gap: 3px;
  flex: 1 1 152px;
  min-width: 0;
}
.legend button {
  font: inherit;
  font-size: 13px;
  border: 0;
  border-bottom: 1px solid var(--hairline);
  background: transparent;
  text-align: left;
  color: var(--ink);
  padding: 6px 0;
  cursor: pointer;
}
.legend button:hover b {
  text-decoration: underline;
}
.legend span {
  display: flex;
  gap: 6px;
  align-items: baseline;
}
.legend i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: none;
}
.legend b {
  overflow-wrap: anywhere;
}
.legend strong {
  margin-left: auto;
}
.legend small {
  display: block;
  margin-left: 14px;
}
.note {
  margin: 0;
}
@media (prefers-reduced-motion: reduce) {
  .ring svg {
    opacity: 1;
    transform: none;
    transition: none;
  }
}
</style>
