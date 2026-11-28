<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps<{ month: number }>()
const canvas = ref<HTMLCanvasElement | null>(null)
let frame = 0
let running = false
let reduced = false

interface Speck {
  x: number
  y: number
  size: number
  vy: number
  vx: number
  rot: number
  spin: number
  hue: number
  flake: boolean
}

let specks: Speck[] = []

function season(): 'leaves' | 'snow' | 'none' {
  if (props.month === 10) return 'leaves'
  if (props.month === 11) return 'snow'
  return 'none'
}

function seed(width: number, height: number) {
  const kind = season()
  specks = []
  if (kind === 'none') return
  const count = kind === 'snow' ? 42 : 18
  for (let index = 0; index < count; index += 1) {
    specks.push({
      x: Math.random() * width,
      y: Math.random() * height,
      size: kind === 'snow' ? 1.2 + Math.random() * 2.4 : 7 + Math.random() * 6,
      vy: kind === 'snow' ? 0.25 + Math.random() * 0.45 : 0.45 + Math.random() * 0.7,
      vx: (Math.random() - 0.5) * (kind === 'snow' ? 0.25 : 0.45),
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * (kind === 'snow' ? 0.01 : 0.03),
      hue: kind === 'snow' ? 0 : 18 + Math.random() * 28,
      flake: kind === 'snow' && Math.random() < 0.22,
    })
  }
}

function drawLeaf(ctx: CanvasRenderingContext2D, speck: Speck) {
  ctx.save()
  ctx.translate(speck.x, speck.y)
  ctx.rotate(speck.rot)
  ctx.fillStyle = `hsla(${speck.hue}, 72%, 46%, 0.82)`
  ctx.beginPath()
  ctx.ellipse(0, 0, speck.size * 0.55, speck.size * 0.28, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = `hsla(${speck.hue + 8}, 60%, 28%, 0.55)`
  ctx.lineWidth = 0.6
  ctx.beginPath()
  ctx.moveTo(-speck.size * 0.4, 0)
  ctx.lineTo(speck.size * 0.45, 0)
  ctx.stroke()
  ctx.restore()
}

function drawSnow(ctx: CanvasRenderingContext2D, speck: Speck) {
  ctx.save()
  ctx.translate(speck.x, speck.y)
  ctx.rotate(speck.rot)
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.strokeStyle = 'rgba(186, 206, 224, 0.9)'
  ctx.lineWidth = 0.7
  if (speck.flake) {
    ctx.beginPath()
    for (let arm = 0; arm < 6; arm += 1) {
      const angle = (Math.PI / 3) * arm
      ctx.moveTo(0, 0)
      ctx.lineTo(Math.cos(angle) * speck.size * 2.2, Math.sin(angle) * speck.size * 2.2)
    }
    ctx.stroke()
  } else {
    ctx.beginPath()
    ctx.arc(0, 0, speck.size, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

function tick() {
  if (!running) return
  const node = canvas.value
  if (!node) return
  const ctx = node.getContext('2d')
  if (!ctx) return
  const width = node.width
  const height = node.height
  ctx.clearRect(0, 0, width, height)
  const kind = season()
  if (!reduced && kind !== 'none' && !document.hidden) {
    for (const speck of specks) {
      speck.y += speck.vy
      speck.x += speck.vx + Math.sin(speck.y * 0.02) * 0.15
      speck.rot += speck.spin
      if (speck.y > height + 8) {
        speck.y = -8
        speck.x = Math.random() * width
      }
      if (speck.x < -12) speck.x = width + 8
      if (speck.x > width + 12) speck.x = -8
      if (kind === 'leaves') drawLeaf(ctx, speck)
      else drawSnow(ctx, speck)
    }
  }
  frame = requestAnimationFrame(tick)
}

function resize() {
  const node = canvas.value
  if (!node) return
  const rect = node.getBoundingClientRect()
  node.width = Math.max(1, Math.floor(rect.width))
  node.height = Math.max(1, Math.floor(rect.height))
  seed(node.width, node.height)
}

function onHide() {
  if (document.hidden && canvas.value) {
    canvas.value.getContext('2d')?.clearRect(0, 0, canvas.value.width, canvas.value.height)
  }
}

watch(() => props.month, () => resize())

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  resize()
  running = true
  if (!reduced) frame = requestAnimationFrame(tick)
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', onHide)
})

onBeforeUnmount(() => {
  running = false
  cancelAnimationFrame(frame)
  window.removeEventListener('resize', resize)
  document.removeEventListener('visibilitychange', onHide)
})
</script>

<template>
  <canvas ref="canvas" class="field" aria-hidden="true"></canvas>
</template>

<style scoped>
.field {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 0;
}
</style>
