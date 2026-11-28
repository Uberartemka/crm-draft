<script setup lang="ts">
import { motion } from 'motion-v'
import { computed } from 'vue'
import type { BarPoint } from '../data/mock'

const props = defineProps<{ bars: BarPoint[] }>()
const max = computed(() => Math.max(...props.bars.map((bar) => bar.value), 1))
const total = computed(() => props.bars.reduce((sum, bar) => sum + bar.value, 0) || 1)

function height(value: number): string {
  return `${Math.max(8, Math.round((value / max.value) * 100))}%`
}

function share(value: number): string {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format((value / total.value) * 100)
}
</script>

<template>
  <div class="pills">
    <div v-for="(bar, index) in bars" :key="bar.label" class="col">
      <div class="hit">
        <span class="tip">{{ bar.value }} · {{ share(bar.value) }}%</span>
        <motion.span
          class="fill"
          :class="{ hatch: bar.hatch }"
          :initial="{ scaleY: 0 }"
          :animate="{ scaleY: 1 }"
          :transition="{ type: 'spring', stiffness: 280, damping: 22, delay: index * 0.045 }"
          :style="{ height: height(bar.value), transformOrigin: 'bottom center' }"
        />
      </div>
      <span class="lbl">{{ bar.label }}</span>
    </div>
  </div>
</template>

<style scoped>
.pills {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  min-height: 168px;
}

.col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.hit {
  position: relative;
  height: 140px;
  width: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.hit:hover .tip,
.hit:focus-within .tip {
  opacity: 1;
  transform: translate(-50%, 0);
}

.tip {
  position: absolute;
  left: 50%;
  top: 0;
  transform: translate(-50%, 4px);
  opacity: 0;
  padding: 4px 8px;
  border-radius: 999px;
  background: var(--ink);
  color: var(--bg-3);
  font-size: 12px;
  white-space: nowrap;
  pointer-events: none;
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.fill {
  display: block;
  width: min(42px, 100%);
  border-radius: 999px;
  background: var(--bar);
}

.fill.hatch {
  background: repeating-linear-gradient(-45deg, var(--hatch-a) 0 5px, var(--hatch-b) 5px 10px);
}

.lbl {
  color: var(--muted);
  font-size: 12px;
}

@media (prefers-reduced-motion: reduce) {
  .tip {
    transition: none;
  }
}
</style>
