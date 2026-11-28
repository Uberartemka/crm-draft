<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { FestiveEffect } from '../data/holidayThemes'

const props = defineProps<{ month: number; effect?: FestiveEffect | 'balloons' | '' }>()
const canvas = ref<HTMLCanvasElement | null>(null)
let frame = 0
let running = false
let reduced = false
let clock = 0

type Kind = 'leaf' | 'snow' | 'fir' | 'spark' | 'star' | 'flag' | 'tulip' | 'petal' | 'mimosa' | 'flower' | 'ribbon' | 'george' | 'carnation' | 'blin' | 'sun' | 'balloon'

interface Speck {
  kind: Kind
  x: number
  y: number
  size: number
  vy: number
  vx: number
  rot: number
  spin: number
  hue: number
  life: number
  maxLife: number
}

let specks: Speck[] = []

function mode(): string {
  if (props.effect) return props.effect
  if (props.month === 10) return 'leaves'
  if (props.month === 11) return 'snow'
  return 'none'
}

function make(kind: Kind, width: number, height: number, extra: Partial<Speck> = {}): Speck {
  return {
    kind,
    x: Math.random() * width,
    y: Math.random() * height,
    size: 6,
    vy: 0.4,
    vx: (Math.random() - 0.5) * 0.3,
    rot: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.02,
    hue: 20,
    life: 0,
    maxLife: 0,
    ...extra,
  }
}

function seed(width: number, height: number) {
  const kind = mode()
  const next: Speck[] = []
  const add = (count: number, item: Kind, extra: Partial<Speck> = {}) => {
    for (let index = 0; index < count; index += 1) next.push(make(item, width, height, extra))
  }
  if (kind === 'leaves' || kind === 'unity') add(16, 'leaf', { size: 8, hue: 18, vy: 0.5 })
  if (kind === 'snow' || kind === 'new-year' || kind === 'fireworks' || kind === 'christmas') {
    add(28, 'snow', { size: 2, vy: 0.35, spin: 0.01 })
  }
  if (kind === 'new-year' || kind === 'fireworks') add(7, 'fir', { size: 9, vy: 0.28 })
  if (kind === 'christmas') add(6, 'star', { size: 7, hue: 48, vy: 0.22 })
  if (kind === 'defender') {
    add(10, 'star', { size: 6, hue: 4, vy: 0.3 })
    add(6, 'flag', { size: 8, vy: 0.32 })
  }
  if (kind === 'tulips') {
    add(7, 'tulip', { size: 8, hue: 340, vy: 0.42 })
    add(8, 'mimosa', { size: 4, hue: 52, vy: 0.36 })
    add(14, 'petal', { size: 5, hue: 350, vy: 0.5 })
  }
  if (kind === 'bliny') {
    add(6, 'blin', { size: 8, vy: 0.22 })
    next.push(make('sun', width, height, { x: width * 0.78, y: 28, size: 14, vy: 0, vx: 0 }))
  }
  if (kind === 'flowers') {
    add(10, 'flower', { size: 7, hue: 330, vy: 0.34 })
    add(10, 'leaf', { size: 7, hue: 120, vy: 0.4 })
  }
  if (kind === 'victory') {
    add(8, 'george', { size: 10, vy: 0.28 })
    add(7, 'carnation', { size: 6, vy: 0.36 })
    add(5, 'flag', { size: 8, vy: 0.3 })
  }
  if (kind === 'flags') add(16, 'flag', { size: 9, vy: 0.34 })
  if (kind === 'unity') add(10, 'ribbon', { size: 11, vy: 0.32 })
  if (kind === 'balloons') add(9, 'balloon', { size: 10, vy: 0.45, hue: 350 })
  specks = next
}

function burst(width: number, height: number, hue: number) {
  if (specks.length > 70) return
  const originX = 30 + Math.random() * (width - 60)
  const originY = 24 + Math.random() * height * 0.35
  for (let index = 0; index < 8; index += 1) {
    const angle = (Math.PI * 2 * index) / 8
    specks.push(make('spark', width, height, {
      x: originX,
      y: originY,
      size: 2.2,
      vx: Math.cos(angle) * 1.1,
      vy: Math.sin(angle) * 1.1,
      hue,
      life: 28,
      maxLife: 28,
    }))
  }
}

function wrap(speck: Speck, width: number, height: number) {
  if (speck.kind === 'balloon') {
    speck.y -= speck.vy
    speck.x += Math.sin(speck.y * 0.02) * 0.25
    if (speck.y < -16) {
      speck.y = height + 12
      speck.x = Math.random() * width
    }
    return
  }
  if (speck.kind === 'sun') {
    speck.x += Math.sin(clock * 0.01) * 0.15
    return
  }
  if (speck.kind === 'spark') return
  speck.y += speck.vy
  speck.x += speck.vx + Math.sin(speck.y * 0.02) * 0.12
  speck.rot += speck.spin
  if (speck.y > height + 10) {
    speck.y = -10
    speck.x = Math.random() * width
  }
}

function draw(ctx: CanvasRenderingContext2D, speck: Speck) {
  ctx.save()
  ctx.translate(speck.x, speck.y)
  ctx.rotate(speck.rot)
  const size = speck.size
  if (speck.kind === 'leaf') {
    ctx.fillStyle = `hsla(${speck.hue}, 70%, 42%, 0.85)`
    ctx.beginPath()
    ctx.ellipse(0, 0, size * 0.55, size * 0.28, 0, 0, Math.PI * 2)
    ctx.fill()
  } else if (speck.kind === 'snow') {
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'
    ctx.lineWidth = 0.8
    ctx.beginPath()
    ctx.arc(0, 0, size, 0, Math.PI * 2)
    ctx.stroke()
  } else if (speck.kind === 'fir') {
    ctx.fillStyle = '#2f7d46'
    ctx.beginPath()
    ctx.moveTo(0, -size)
    ctx.lineTo(size * 0.7, size * 0.35)
    ctx.lineTo(-size * 0.7, size * 0.35)
    ctx.fill()
    ctx.fillStyle = '#6b4423'
    ctx.fillRect(-size * 0.12, size * 0.3, size * 0.24, size * 0.4)
  } else if (speck.kind === 'star' || speck.kind === 'spark') {
    const alpha = speck.maxLife ? speck.life / speck.maxLife : 0.9
    ctx.fillStyle = `hsla(${speck.hue}, 85%, 58%, ${alpha})`
    ctx.beginPath()
    for (let point = 0; point < 5; point += 1) {
      const angle = -Math.PI / 2 + (point * 2 * Math.PI) / 5
      const radius = point === 0 ? size : size
      ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
      const inner = angle + Math.PI / 5
      ctx.lineTo(Math.cos(inner) * radius * 0.4, Math.sin(inner) * radius * 0.4)
    }
    ctx.fill()
  } else if (speck.kind === 'flag' || speck.kind === 'ribbon') {
    const width = size * 1.7
    const height = size
    ctx.fillStyle = '#fff'
    ctx.fillRect(-width / 2, -height / 2, width, height / 3)
    ctx.fillStyle = '#1d4ed8'
    ctx.fillRect(-width / 2, -height / 2 + height / 3, width, height / 3)
    ctx.fillStyle = '#dc2626'
    ctx.fillRect(-width / 2, -height / 2 + (height * 2) / 3, width, height / 3)
  } else if (speck.kind === 'george') {
    ctx.fillStyle = '#111'
    ctx.fillRect(-size, -size * 0.35, size * 2, size * 0.7)
    ctx.fillStyle = '#f59e0b'
    ctx.fillRect(-size, -size * 0.22, size * 2, size * 0.14)
    ctx.fillRect(-size, size * 0.08, size * 2, size * 0.14)
  } else if (speck.kind === 'tulip' || speck.kind === 'carnation' || speck.kind === 'flower') {
    ctx.fillStyle = speck.kind === 'carnation' ? '#dc2626' : `hsl(${speck.hue} 70% 58%)`
    ctx.beginPath()
    ctx.arc(0, 0, size * 0.45, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#3f7d46'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(0, size)
    ctx.stroke()
  } else if (speck.kind === 'petal' || speck.kind === 'mimosa') {
    ctx.fillStyle = `hsl(${speck.hue} 80% 60%)`
    ctx.beginPath()
    ctx.ellipse(0, 0, size * 0.45, size * 0.22, 0, 0, Math.PI * 2)
    ctx.fill()
  } else if (speck.kind === 'blin') {
    ctx.fillStyle = '#e8b15a'
    ctx.beginPath()
    ctx.ellipse(0, 0, size, size * 0.35, 0, 0, Math.PI * 2)
    ctx.fill()
  } else if (speck.kind === 'sun') {
    ctx.strokeStyle = '#f5c451'
    ctx.fillStyle = '#f6d36b'
    ctx.beginPath()
    ctx.arc(0, 0, size * 0.45, 0, Math.PI * 2)
    ctx.fill()
    for (let ray = 0; ray < 8; ray += 1) {
      const angle = (Math.PI * 2 * ray) / 8
      ctx.beginPath()
      ctx.moveTo(Math.cos(angle) * size * 0.6, Math.sin(angle) * size * 0.6)
      ctx.lineTo(Math.cos(angle) * size, Math.sin(angle) * size)
      ctx.stroke()
    }
  } else if (speck.kind === 'balloon') {
    ctx.fillStyle = `hsl(${speck.hue} 75% 62%)`
    ctx.beginPath()
    ctx.ellipse(0, 0, size * 0.42, size * 0.55, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(40,40,40,0.45)'
    ctx.beginPath()
    ctx.moveTo(0, size * 0.55)
    ctx.lineTo(0, size * 1.3)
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
  const kind = mode()
  if (!reduced && kind !== 'none' && !document.hidden) {
    clock += 1
    if ((kind === 'fireworks' || kind === 'victory') && clock % 150 === 0) burst(width, height, kind === 'victory' ? 12 : 48)
    specks = specks.filter((speck) => speck.kind !== 'spark' || speck.life > 0)
    for (const speck of specks) {
      if (speck.kind === 'spark') speck.life -= 1
      wrap(speck, width, height)
      draw(ctx, speck)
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
  if (document.hidden) {
    cancelAnimationFrame(frame)
    running = false
    return
  }
  if (!running && !reduced) {
    running = true
    frame = requestAnimationFrame(tick)
  }
}

watch(() => [props.month, props.effect], () => resize())

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  resize()
  running = !reduced
  if (running) frame = requestAnimationFrame(tick)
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
  <canvas ref="canvas" class="particles" aria-hidden="true"></canvas>
</template>

<style scoped>
.particles {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  border-radius: 0;
  background: transparent;
  padding: 0;
  pointer-events: none;
  z-index: 0;
}
</style>
