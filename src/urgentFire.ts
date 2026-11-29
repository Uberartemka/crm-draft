/**
 * Quiet doom-fire backdrop for an urgent task row.
 *
 * Adapted from Pixel Fire Button by Serafim (serafimcloud), MIT:
 * https://21st.dev/@serafimcloud/components/pixel-fire-button
 * That control is a canvas 2D cellular fire, not a WebGL shader: 3px cells,
 * heat that rises and cools, a red-orange-yellow palette, and a wobbling fill.
 * The author notes it was inspired by the Forge landing page (ui8.ai/forge)
 * and rebuilt from scratch.
 *
 * This backdrop keeps that simulation and drops the button. The molten body
 * stays in the 0.16–0.28 alpha range and fades toward the text on the left.
 */

const CELL = 3
const STEPS = 38
const TICK = 1000 / 30

const palette = buildPalette()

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

function buildPalette() {
  const p = new Uint8Array(STEPS * 4)
  for (let s = 0; s < STEPS; s++) {
    const t = s / (STEPS - 1)
    let r: number
    let g: number
    let b: number
    if (t < 0.4) {
      const e = t / 0.4
      r = lerp(120, 218, e)
      g = lerp(20, 58, e)
      b = 0
    } else if (t < 0.75) {
      const e = (t - 0.4) / 0.35
      r = lerp(218, 255, e)
      g = lerp(58, 138, e)
      b = lerp(0, 42, e)
    } else {
      const e = (t - 0.75) / 0.25
      r = 255
      g = lerp(138, 228, e)
      b = lerp(42, 157, e)
    }
    p[s * 4] = r
    p[s * 4 + 1] = g
    p[s * 4 + 2] = b
    p[s * 4 + 3] = Math.round(t ** 1.2 * 255)
  }
  return p
}

export function mountUrgentFire(canvas: HTMLCanvasElement): () => void {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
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
  let alive = true
  let visible = false
  let staticDrawn = false

  function fadeAt(x: number) {
    const u = cols <= 1 ? 1 : x / (cols - 1)
    return 0.16 + 0.12 * u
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
    staticDrawn = false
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
      const h = fill + (waterline[x] ?? 0) * (0.4 + churn)
      const surface = rows - 1 - Math.floor(h)
      if (level > 0.02 && surface >= 0 && surface < rows) {
        heat[surface * cols + x] = STEPS - 1
        if (surface + 1 < rows) heat[(surface + 1) * cols + x] = STEPS - 1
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
    const churn = level * (1 - level) * 4
    const fill = level * (rows + 6)
    for (let x = 0; x < cols; x++) {
      const h = fill + (waterline[x] ?? 0) * (0.4 + churn)
      const fade = fadeAt(x)
      for (let y = 0; y < rows; y++) {
        const idx = y * cols + x
        const o = idx * 4
        const v = heat[idx] ?? 0
        const pi = Math.min(STEPS - 1, v) * 4
        const a = palette[pi + 3] ?? 0
        if (rows - y <= h) {
          data[o] = 218 + ((((palette[pi] ?? 218) - 218) * a) >> 8)
          data[o + 1] = 58 + ((((palette[pi + 1] ?? 58) - 58) * a) >> 8)
          data[o + 2] = ((palette[pi + 2] ?? 0) * a) >> 8
          data[o + 3] = Math.round(255 * fade)
        } else {
          data[o] = palette[pi] ?? 0
          data[o + 1] = palette[pi + 1] ?? 0
          data[o + 2] = palette[pi + 2] ?? 0
          data[o + 3] = Math.round(a * fade)
        }
      }
    }
    ctx.putImageData(img, 0, 0)
  }

  function paintStatic() {
    rebuild()
    if (!img || staticDrawn) return
    level = 1
    for (let i = 0; i < 28; i++) step()
    paint()
    staticDrawn = true
  }

  const job: Job = (dt) => {
    if (!alive || !visible || reduced.matches) return
    rebuild()
    if (!img) return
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
    if (reduced.matches) {
      unschedule(job)
      paintStatic()
      return
    }
    staticDrawn = false
    if (visible && !document.hidden) schedule(job)
    else unschedule(job)
  }

  const io = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting)
    sync()
  })
  io.observe(canvas)

  const ro = new ResizeObserver(() => {
    const prev = cols
    rebuild()
    if (cols !== prev) staticDrawn = false
    if (reduced.matches) paintStatic()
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
  reduced.addEventListener('change', sync)

  return () => {
    alive = false
    unschedule(job)
    io.disconnect()
    ro.disconnect()
    parent?.removeEventListener('pointermove', onMove)
    parent?.removeEventListener('pointerenter', onEnter)
    parent?.removeEventListener('pointerleave', onLeave)
    reduced.removeEventListener('change', sync)
  }
}
