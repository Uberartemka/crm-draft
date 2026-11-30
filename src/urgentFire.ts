/**
 * Quiet doom-fire backdrop for an urgent task row.
 *
 * Adapted from Pixel Fire Button by Serafim (serafimcloud), MIT:
 * https://21st.dev/@serafimcloud/components/pixel-fire-button
 * That control is a canvas 2D cellular fire, not a WebGL shader: 3px cells,
 * heat that rises and cools, a palette, and a wobbling fill.
 * The author notes it was inspired by the Forge landing page (ui8.ai/forge)
 * and rebuilt from scratch.
 *
 * The heat field still covers the row and still flickers in both themes,
 * including when the system asks for reduced motion. There is no brightness
 * pulse. After each frame the pixels are clipped to the Lucide flame path,
 * so the fire is only visible inside that silhouette.
 */
import { LUCIDE_FLAME } from './lucideFlame'

const FLAME = new Path2D(LUCIDE_FLAME)

const CELL = 3
const STEPS = 38
const TICK = 1000 / 22
const IGNITE_MS = 800

type Job = (dt: number) => void

const jobs = new Set<Job>()
let raf = 0
let last = 0
let watching = false

function frame(t: number) {
  raf = 0
  if (document.hidden) return
  const dt = last ? Math.min(64, t - last) : 16
  last = t
  for (const job of jobs) job(dt)
  if (jobs.size) raf = requestAnimationFrame(frame)
}

function schedule(job: Job) {
  ensureWatch()
  jobs.add(job)
  if (!raf && !document.hidden) raf = requestAnimationFrame(frame)
}

function unschedule(job: Job) {
  jobs.delete(job)
  if (jobs.size || !raf) return
  cancelAnimationFrame(raf)
  raf = 0
  last = 0
}

function ensureWatch() {
  if (watching) return
  watching = true
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf)
      raf = 0
      last = 0
      return
    }
    if (jobs.size && !raf) raf = requestAnimationFrame(frame)
  })
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function isDark() {
  return document.documentElement.matches('[data-mode="dark"], [data-theme="dark"], .dark')
}

function buildPalette(dark: boolean) {
  const from = dark ? [255, 226, 96] : [255, 140, 20]
  const to = dark ? [255, 250, 176] : [255, 190, 60]
  const p = new Uint8Array(STEPS * 4)
  for (let s = 0; s < STEPS; s++) {
    const t = s / (STEPS - 1)
    p[s * 4] = lerp(from[0], to[0], t)
    p[s * 4 + 1] = lerp(from[1], to[1], t)
    p[s * 4 + 2] = lerp(from[2], to[2], t)
    p[s * 4 + 3] = Math.round(t ** 1.2 * 255)
  }
  return p
}

let palette = buildPalette(isDark())

export function mountUrgentFire(canvas: HTMLCanvasElement): () => void {
  const context = canvas.getContext('2d', { alpha: true })
  if (!context) {
    canvas.classList.add('is-fallback')
    return () => canvas.classList.remove('is-fallback')
  }
  const ctx: CanvasRenderingContext2D = context

  let cols = 0
  let rows = 0
  let heat = new Uint8Array(0)
  let waterline = new Float32Array(0)
  let img: ImageData | null = null
  let level = 0
  let pointerX = 0
  let hover = false
  let acc = 0
  let elapsed = 0
  let alive = true
  let visible = false

  const PEAK = () => (isDark() ? 0.4 : 0.6)

  function fadeAt(x: number) {
    const u = cols <= 1 ? 1 : x / (cols - 1)
    return PEAK() * (0.6 + 0.4 * u)
  }

  function igniteAt(x: number) {
    if (elapsed >= IGNITE_MS) return 1
    const p = elapsed / IGNITE_MS
    const eased = 1 - (1 - p) ** 3
    const reach = eased * 1.22
    const u = cols <= 1 ? 0.5 : x / (cols - 1)
    const fromEdge = Math.min(u, 1 - u) * 2
    if (fromEdge >= reach) return 0
    return Math.min(1, (reach - fromEdge) / 0.22)
  }

  function rebuild() {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (w < 8 || h < 8) return
    const nextCols = Math.min(140, Math.max(8, Math.ceil(w / CELL)))
    const nextRows = Math.min(64, Math.max(6, Math.ceil(h / CELL)))
    if (nextCols === cols && nextRows === rows) return
    cols = nextCols
    rows = nextRows
    canvas.width = cols
    canvas.height = rows
    heat = new Uint8Array(cols * rows)
    waterline = new Float32Array(cols)
    img = ctx.createImageData(cols, rows)
    pointerX = cols / 2
  }

  function step() {
    for (let x = 0; x < cols; x++) {
      waterline[x] = Math.max(-4, Math.min(4, (waterline[x] ?? 0) + (Math.random() - 0.5) * 1.6))
    }
    for (let x = 1; x < cols - 1; x++) {
      waterline[x] = ((waterline[x - 1] ?? 0) + (waterline[x] ?? 0) * 2 + (waterline[x + 1] ?? 0)) / 4
    }

    for (let y = 0; y < rows - 1; y++) {
      for (let x = 0; x < cols; x++) {
        const src = (y + 1) * cols + x
        const drift = ((Math.random() * 3) | 0) - 1
        const dst = y * cols + Math.min(cols - 1, Math.max(0, x + drift))
        const v = (heat[src] ?? 0) - (1 + ((Math.random() * 2.4) | 0))
        heat[dst] = v > 0 ? v : 0
      }
    }

    const churn = level * (1 - level) * 4
    const fill = level * (rows + 6)
    for (let x = 0; x < cols; x++) {
      const spark = igniteAt(x)
      if (spark <= 0) continue
      const h = fill + (waterline[x] ?? 0) * (0.4 + churn)
      const surface = rows - 1 - Math.floor(h)
      const fuel = Math.round((STEPS - 1) * spark)
      if (level > 0.02 && surface >= 0 && surface < rows) {
        heat[surface * cols + x] = fuel
        if (surface + 1 < rows) heat[(surface + 1) * cols + x] = fuel
      }
      if (level <= 0.97) continue
      if (hover) {
        heat[(rows - 1) * cols + x] = STEPS - 1
        if (Math.random() < 0.7) heat[(rows - 2) * cols + x] = STEPS - 2
        const d = x - pointerX
        const near = Math.exp(-(d * d) / 18)
        if (near > 0.35 && rows > 2) heat[(rows - 3) * cols + x] = STEPS - 1
        if (near > 0.7 && rows > 3) heat[(rows - 4) * cols + x] = STEPS - 3
      } else if (Math.random() < 0.55) {
        heat[(rows - 1) * cols + x] = Math.random() < 0.5 ? STEPS - 11 : STEPS - 17
      }
    }
  }

  function paint() {
    if (!img) return
    const data = img.data
    for (let x = 0; x < cols; x++) {
      const fade = fadeAt(x)
      const spark = igniteAt(x)
      for (let y = 0; y < rows; y++) {
        const idx = y * cols + x
        const o = idx * 4
        const v = heat[idx] ?? 0
        const pi = Math.min(STEPS - 1, v) * 4
        const a = palette[pi + 3] ?? 0
        const alpha = Math.round(a * fade * spark)
        data[o] = alpha > 0 ? (palette[pi] ?? 0) : 0
        data[o + 1] = alpha > 0 ? (palette[pi + 1] ?? 0) : 0
        data[o + 2] = alpha > 0 ? (palette[pi + 2] ?? 0) : 0
        data[o + 3] = alpha
      }
    }
    ctx.putImageData(img, 0, 0)
    // Keep only the pixels inside the Lucide flame. The bitmap matches the
    // card's aspect, so a uniform scale stays the icon's proportions on screen.
    ctx.save()
    ctx.globalCompositeOperation = 'destination-in'
    const scale = Math.min(cols / 24, rows / 24)
    ctx.translate((cols - 24 * scale) / 2, (rows - 24 * scale) / 2)
    ctx.scale(scale, scale)
    ctx.fill(FLAME)
    ctx.restore()
  }

  const job: Job = (dt) => {
    if (!alive || !visible) return
    rebuild()
    if (!img) return
    elapsed += dt
    level += (1 - level) * (1 - Math.exp(-dt / 240))
    acc += dt
    if (acc >= TICK) {
      acc %= TICK
      step()
    }
    paint()
  }

  function sync() {
    if (!alive) return
    if (visible && !document.hidden) schedule(job)
    else unschedule(job)
  }

  const io = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting)
    sync()
  })
  io.observe(canvas)

  const ro = new ResizeObserver(() => {
    rebuild()
    if (visible && !document.hidden) schedule(job)
  })
  ro.observe(canvas)

  const parent = canvas.parentElement
  const onMove = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    if (rect.width > 0) pointerX = ((event.clientX - rect.left) / rect.width) * cols
  }
  const onEnter = () => {
    hover = true
  }
  const onLeave = () => {
    hover = false
  }
  parent?.addEventListener('pointermove', onMove)
  parent?.addEventListener('pointerenter', onEnter)
  parent?.addEventListener('pointerleave', onLeave)
  const onMode = () => {
    palette = buildPalette(isDark())
    sync()
  }
  const modeObserver = new MutationObserver(onMode)
  modeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-mode'] })

  return () => {
    alive = false
    unschedule(job)
    io.disconnect()
    ro.disconnect()
    modeObserver.disconnect()
    parent?.removeEventListener('pointermove', onMove)
    parent?.removeEventListener('pointerenter', onEnter)
    parent?.removeEventListener('pointerleave', onLeave)
  }
}
