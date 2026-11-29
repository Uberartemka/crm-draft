<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { mode, type ModeId } from '../theme'

/**
 * Full-viewport Wave Mesh.
 *
 * Adapted from Wave Mesh by Hamza Al-Bulushi (ham7a311), MIT:
 * https://21st.dev/@ham7a311/components/wave-mesh
 * https://github.com/ham7a311/Vitrine
 * A perspective field of dots rolls toward the horizon. The pointer lifts a
 * soft hill, and a click sends a ring across the field. Dots shrink and fade
 * with distance. No WebGL.
 *
 * The published demo pairs a light "paper" palette with a dark "night" one.
 * This copy follows the CRM theme live and stays translucent so the app's
 * own sky and cards remain readable.
 */

const PAPER = ['#f3efe6', '#1b1a17', '#2f5fd0'] as const
const NIGHT = ['#06070a', '#c9d6ea', '#f0b37a'] as const

const CAM = 0.62
const NEAR = 0.35
const FAR = 3.4
const DOT_ALPHA = 0.5

const host = ref<HTMLElement | null>(null)

type Palette = readonly [string, string, string]

function mount(el: HTMLElement) {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.className = 'field'
  el.append(canvas)
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    canvas.remove()
    return { stop: () => {}, setTheme: (_mode: ModeId) => {} }
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const coarse = !matchMedia('(hover: hover) and (pointer: fine)').matches
  const dpr = Math.min(devicePixelRatio || 1, 2)
  let colors: Palette = mode.value === 'dark' ? NIGHT : PAPER
  let crests = false
  let W = 0
  let H = 0
  let cols = 0
  let rows = 0
  let focal = 0
  let horizon = 0
  let raf = 0
  let visible = true
  let last = 0
  const t0 = performance.now()
  const ptr = { x: 0, z: 1.4, s: 0, tx: 0, tz: 1.4, ts: 0 }
  const rings: { x: number; z: number; t: number }[] = []

  const hex = (value: string) => {
    const n = parseInt(value.slice(1), 16)
    return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`
  }

  const wash = () => {
    const [r, g, b] = hex(colors[0]).split(',')
    el.style.background = `radial-gradient(120% 70% at 50% 28%, rgba(${hex(colors[1])}, 0.07), transparent 62%), rgba(${r}, ${g}, ${b}, 0.14)`
  }

  const resize = () => {
    const w = el.clientWidth
    const h = el.clientHeight
    if (w === W && h === H && canvas.width > 0) return
    W = w
    H = h
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    focal = Math.max(W, H * 1.2) * 0.55
    horizon = H * 0.3
    cols = Math.round(Math.min(150, Math.max(56, W / 9)))
    rows = Math.round(Math.min(90, Math.max(48, H / 9.5)))
  }

  const half = () => (W / 2 / focal) * FAR * 1.05

  const heightAt = (x: number, z: number, t: number) => {
    let y = 0.085 * Math.sin(x * 2.2 + t * 0.7) + 0.07 * Math.sin(z * 2.9 - t * 0.9 + x * 0.8) + 0.03 * Math.sin((x + z) * 6.1 + t * 1.6)
    if (ptr.s > 0.01) {
      const d2 = (x - ptr.x) ** 2 + (z - ptr.z) ** 2
      y += 0.24 * ptr.s * Math.exp(-d2 / 0.07)
    }
    for (const ring of rings) {
      const age = t - ring.t
      const d = Math.hypot(x - ring.x, z - ring.z)
      const front = age * 1.15
      y += 0.2 * Math.exp(-((d - front) ** 2) / 0.014) * Math.exp(-age * 0.75)
    }
    return y
  }

  const frame = (t: number) => {
    ctx.clearRect(0, 0, W, H)
    ptr.x += (ptr.tx - ptr.x) * 0.1
    ptr.z += (ptr.tz - ptr.z) * 0.1
    ptr.s += (ptr.ts - ptr.s) * 0.06
    while (rings.length && t - rings[0].t > 5) rings.shift()
    const hw = half()
    const dot = hex(colors[1])
    const accent = hex(colors[2])
    const hot: number[] = []
    for (let j = 0; j < rows; j++) {
      const z = FAR * Math.pow(NEAR / FAR, j / (rows - 1))
      const fog = Math.pow(1 - (z - NEAR) / (FAR - NEAR), 1.25)
      const size = Math.max(0.8, Math.min(3.2, 2.3 / z))
      ctx.fillStyle = `rgba(${dot},${((0.12 + fog * 0.85) * DOT_ALPHA).toFixed(3)})`
      for (let i = 0; i < cols; i++) {
        const x = -hw + (i / (cols - 1)) * hw * 2
        const y = heightAt(x, z, t)
        const sx = W / 2 + (x / z) * focal
        if (sx < -4 || sx > W + 4) continue
        const sy = horizon + ((CAM - y) / z) * focal
        if (crests && y > 0.12) {
          hot.push(sx, sy, size, fog)
          continue
        }
        ctx.fillRect(sx - size / 2, sy - size / 2, size, size)
      }
    }
    for (let k = 0; k < hot.length; k += 4) {
      ctx.fillStyle = `rgba(${accent},${((0.2 + hot[k + 3] * 0.8) * DOT_ALPHA).toFixed(3)})`
      const s = hot[k + 2] * 1.15
      ctx.fillRect(hot[k] - s / 2, hot[k + 1] - s / 2, s, s)
    }
  }

  const now = () => (performance.now() - t0) / 1000
  const loop = (ms: number) => {
    if (!visible || document.hidden) {
      raf = 0
      return
    }
    raf = requestAnimationFrame(loop)
    if (coarse && ms - last < 30) return
    last = ms
    resize()
    frame(now())
  }
  const wake = () => {
    if (!reduced.matches && !raf && visible && !document.hidden) raf = requestAnimationFrame(loop)
  }
  const ground = (event: PointerEvent) => {
    const rect = el.getBoundingClientRect()
    const sx = event.clientX - rect.left
    const sy = event.clientY - rect.top
    if (sx < 0 || sy < 0 || sx > rect.width || sy > rect.height || sy <= horizon + 4) return null
    const z = Math.min(FAR, Math.max(NEAR, (CAM * focal) / (sy - horizon)))
    return { x: ((sx - W / 2) * z) / focal, z }
  }
  const onMove = (event: PointerEvent) => {
    const hit = ground(event)
    if (hit) {
      ptr.tx = hit.x
      ptr.tz = hit.z
      if (ptr.s < 0.05) {
        ptr.x = hit.x
        ptr.z = hit.z
      }
    }
    ptr.ts = hit ? 1 : 0
  }
  const onDown = (event: PointerEvent) => {
    const hit = ground(event)
    if (hit) rings.push({ x: hit.x, z: hit.z, t: now() })
  }

  const paintStill = () => {
    resize()
    frame(3)
  }

  wash()
  paintStill()
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    wake()
  })
  io.observe(el)
  const ro = new ResizeObserver(() => {
    if (reduced.matches) paintStill()
  })
  ro.observe(el)
  document.addEventListener('visibilitychange', wake)
  const onReduce = () => {
    if (reduced.matches) {
      cancelAnimationFrame(raf)
      raf = 0
      paintStill()
      return
    }
    wake()
  }
  reduced.addEventListener('change', onReduce)
  if (!reduced.matches) {
    wake()
    if (!coarse) window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
  }

  return {
    setTheme(next: ModeId) {
      colors = next === 'dark' ? NIGHT : PAPER
      crests = false
      wash()
      if (reduced.matches) paintStill()
    },
    stop() {
      cancelAnimationFrame(raf)
      raf = 0
      io.disconnect()
      ro.disconnect()
      document.removeEventListener('visibilitychange', wake)
      reduced.removeEventListener('change', onReduce)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      canvas.remove()
    },
  }
}

let api: ReturnType<typeof mount> | null = null

onMounted(() => {
  if (!host.value) return
  api = mount(host.value)
  api.setTheme(mode.value)
})

watch(mode, (next) => api?.setTheme(next))

onBeforeUnmount(() => api?.stop())
</script>

<template>
  <div ref="host" class="mesh" aria-hidden="true" />
</template>

<style scoped>
.mesh {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
}
.mesh :deep(canvas.field) {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
</style>
