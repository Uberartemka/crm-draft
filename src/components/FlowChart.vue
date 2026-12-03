<script setup lang="ts">
import { motion } from 'motion-v'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { formatRub } from '../data/format'
import { planPercent, seriesTotal, type SalesPoint } from '../data/sales'

const props = withDefaults(
  defineProps<{
    points: SalesPoint[]
    chartId?: string
    tall?: boolean
  }>(),
  { chartId: 'flow', tall: false },
)

const plotEl = ref<HTMLElement | null>(null)
const svgW = ref(640)
const svgH = computed(() => (props.tall ? 280 : 168))
const pad = { l: 58, r: 16, t: 14, b: 26 }
const hover = ref<number | null>(null)
let resize: ResizeObserver | null = null

function measure() {
  const width = plotEl.value?.clientWidth ?? 0
  if (width > 0) svgW.value = Math.round(width)
}

onMounted(() => {
  measure()
  resize = new ResizeObserver(() => measure())
  if (plotEl.value) resize.observe(plotEl.value)
})

onBeforeUnmount(() => resize?.disconnect())

const max = computed(() => Math.max(...props.points.flatMap((point) => [point.fact, point.plan]), 1) * 1.12)
const plotW = computed(() => Math.max(1, svgW.value - pad.l - pad.r))
const plotH = computed(() => svgH.value - pad.t - pad.b)

function xAt(index: number): number {
  if (props.points.length <= 1) return pad.l + plotW.value / 2
  return pad.l + (index / (props.points.length - 1)) * plotW.value
}

function yAt(value: number): number {
  return pad.t + (1 - value / max.value) * plotH.value
}

function smooth(values: number[]): string {
  const pts = values.map((value, index) => ({ x: xAt(index), y: yAt(value) }))
  if (pts.length === 0) return ''
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i - 1] ?? pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
  }
  return d
}

function area(values: number[]): string {
  const line = smooth(values)
  if (!line) return ''
  const last = xAt(values.length - 1)
  const first = xAt(0)
  const base = pad.t + plotH.value
  return `${line} L ${last.toFixed(1)} ${base.toFixed(1)} L ${first.toFixed(1)} ${base.toFixed(1)} Z`
}

const factLine = computed(() => smooth(props.points.map((point) => point.fact)))
const planLine = computed(() => smooth(props.points.map((point) => point.plan)))
const factArea = computed(() => area(props.points.map((point) => point.fact)))
const planArea = computed(() => area(props.points.map((point) => point.plan)))
const factTotal = computed(() => seriesTotal(props.points, 'fact'))
const planTotal = computed(() => seriesTotal(props.points, 'plan'))

const grid = computed(() => [0, 0.25, 0.5, 0.75, 1].map((share) => yAt(max.value * share)))

function axisLabel(value: number): string {
  if (value >= 1_000_000) {
    return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value / 1_000_000)} млн`
  }
  if (value >= 1000) return `${Math.round(value / 1000)} тыс`
  return String(Math.round(value))
}

const active = computed(() => (hover.value == null ? null : props.points[hover.value]))

const tipStyle = computed(() => {
  if (hover.value == null) return {}
  const x = (xAt(hover.value) / svgW.value) * 100
  return {
    left: `${x}%`,
    transform: x > 72 ? 'translate(-100%, 0)' : 'translate(0, 0)',
  }
})

function onMove(event: PointerEvent) {
  const svg = event.currentTarget
  if (!(svg instanceof SVGSVGElement) || props.points.length === 0) return
  const rect = svg.getBoundingClientRect()
  const x = ((event.clientX - rect.left) / rect.width) * svgW.value
  let nearest = 0
  let best = Infinity
  props.points.forEach((_, index) => {
    const dist = Math.abs(xAt(index) - x)
    if (dist < best) {
      best = dist
      nearest = index
    }
  })
  hover.value = nearest
}
</script>

<template>
  <div class="flow" :class="{ tall }">
    <div class="legend">
      <span><i class="fact" /> Факт <b>{{ formatRub(factTotal) }}</b></span>
      <span><i class="plan" /> План <b>{{ formatRub(planTotal) }}</b></span>
      <span class="share">{{ planPercent(factTotal, planTotal) }}% плана</span>
    </div>
    <div ref="plotEl" class="plot">
      <svg
        :viewBox="`0 0 ${svgW} ${svgH}`"
        preserveAspectRatio="none"
        role="img"
        aria-label="Факт и план"
        @pointermove="onMove"
        @pointerleave="hover = null"
      >
        <defs>
          <linearGradient :id="`${chartId}-fact`" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--fact)" stop-opacity="0.38" />
            <stop offset="100%" stop-color="var(--fact)" stop-opacity="0.02" />
          </linearGradient>
          <linearGradient :id="`${chartId}-plan`" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--plan)" stop-opacity="0.28" />
            <stop offset="100%" stop-color="var(--plan)" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        <g class="grid">
          <line v-for="y in grid" :key="y" :x1="pad.l" :x2="svgW - pad.r" :y1="y" :y2="y" />
          <text v-for="(y, index) in grid" :key="`t-${y}`" :x="pad.l - 8" :y="y + 4" text-anchor="end">
            {{ index > 0 && index % 2 === 0 ? axisLabel(max * (index / 4)) : '' }}
          </text>
        </g>
        <motion.path
          :key="`pa-${planArea}`"
          :d="planArea"
          :fill="`url(#${chartId}-plan)`"
          :initial="{ opacity: 0 }"
          :animate="{ opacity: 1 }"
          :transition="{ duration: 0.45 }"
        />
        <motion.path
          :key="`fa-${factArea}`"
          :d="factArea"
          :fill="`url(#${chartId}-fact)`"
          :initial="{ opacity: 0 }"
          :animate="{ opacity: 1 }"
          :transition="{ duration: 0.45 }"
        />
        <motion.path
          :key="`pl-${planLine}`"
          :d="planLine"
          class="line plan"
          fill="none"
          :initial="{ pathLength: 0 }"
          :animate="{ pathLength: 1 }"
          :transition="{ duration: 0.75, ease: 'easeOut' }"
        />
        <motion.path
          :key="`fl-${factLine}`"
          :d="factLine"
          class="line fact"
          fill="none"
          :initial="{ pathLength: 0 }"
          :animate="{ pathLength: 1 }"
          :transition="{ duration: 0.75, ease: 'easeOut', delay: 0.05 }"
        />
        <g v-if="hover != null" class="hair">
          <line :x1="xAt(hover)" :x2="xAt(hover)" :y1="pad.t" :y2="pad.t + plotH" />
          <circle class="plan" :cx="xAt(hover)" :cy="yAt(points[hover].plan)" r="4" />
          <circle class="fact" :cx="xAt(hover)" :cy="yAt(points[hover].fact)" r="4.5" />
        </g>
        <g class="labels">
          <text
            v-for="(point, index) in points"
            :key="`${index}-${point.tip ?? point.label}`"
            :x="xAt(index)"
            :y="svgH - 8"
            text-anchor="middle"
          >{{ point.label }}</text>
        </g>
      </svg>
      <div v-if="active" class="tip" :style="tipStyle">
        <b>{{ active.tip || active.label }}</b>
        <span><i class="fact" /> Факт {{ formatRub(active.fact) }}</span>
        <span><i class="plan" /> План {{ formatRub(active.plan) }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.flow { --fact: var(--accent); --plan: #13b8a0; width: 100%; }
.plot { position: relative; width: 100%; }
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  margin-bottom: 8px;
  font-size: 13px;
  color: var(--muted);
}
.legend b, .share { color: var(--ink); font-weight: 700; }
.legend i, .tip i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
  margin-right: 4px;
}
.fact { background: var(--fact); }
.plan { background: var(--plan); }
svg { width: 100%; height: 168px; display: block; touch-action: none; }
.tall svg { height: 280px; }
.grid line, .hair line { stroke: var(--hairline); stroke-width: 1; }
.hair line { stroke: color-mix(in srgb, var(--ink) 35%, transparent); stroke-dasharray: 3 3; }
text { fill: var(--muted); font-size: 11px; font-family: inherit; }
.line { stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
.line.fact { stroke: var(--fact); }
.line.plan { stroke: var(--plan); }
.hair circle { stroke: var(--lead-bg, #fff); stroke-width: 2; }
.hair circle.fact { fill: var(--fact); }
.hair circle.plan { fill: var(--plan); }
.tip {
  position: absolute;
  top: 8px;
  z-index: 2;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 160px;
  padding: 8px 10px;
  border-radius: 14px;
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  box-shadow: var(--shadow);
  font-size: 12px;
}
.tip b { font-size: 13px; }
</style>
