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
 * This backdrop keeps that simulation and drops the button. Light cards use a
 * saturated amber wash at about 0.35–0.55 alpha. Dark cards keep the same
 * flicker envelope, with a deep red body, orange embers, and a thin amber rim.
 */

const CELL = 3
const STEPS = 38
const TICK = 1000 / 30
const IGNITE_MS = 800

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
    // Warm yellow (255, 226, 96) to pale yellow (255, 250, 176). Alpha is 0 at the base.
    p[s * 4] = 255
    p[s * 4 + 1] = lerp(226, 250, t)
    p[s * 4 + 2] = lerp(96, 176, t)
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
  let elapsed = 0
  let alive = true
  let visible = false
  let staticDrawn = false

  function themeLight(): boolean {
    return document.documentElement.dataset.mode !== 'dark'
  }

  function fadeAt(x: number, light: boolean) {
    const u = cols <= 1 ? 1 : x / (cols - 1)
    return light ? 0.35 + 0.2 * u : 0.16 + 0.12 * u
  }

  function igniteAt(x: number) {
    if (reduced.matches || elapsed >= IGNITE_MS) return 1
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
    const light = themeLight()
    const pulse = light ? 0.72 + 0.28 * Math.sin(elapsed / 180) : 0.86 + 0.14 * Math.sin(elapsed / 210)
    for (let x = 0; x < cols; x++) {
      const fade = fadeAt(x, light)
      const spark = igniteAt(x)
      const wave = waterline[x] ?? 0
      const h = level * (rows * 0.82) + wave * (0.7 + level * (1 - level) * 2)
      for (let y = 0; y < rows; y++) {
        const idx = y * cols + x
        const o = idx * 4
        if (spark <= 0) {
          data[o] = 0
          data[o + 1] = 0
          data[o + 2] = 0
          data[o + 3] = 0
          continue
        }
        const v = heat[idx] ?? 0
        const pi = Math.min(STEPS - 1, v) * 4
        const heatAlpha = (palette[pi + 3] ?? 0) / 255
        const fromBottom = rows - 1 - y
        const inBody = fromBottom <= h
        const flicker = light
          ? (inBody ? 0.78 + 0.55 * heatAlpha : heatAlpha)
          : (inBody ? 0.72 + 0.28 * heatAlpha : heatAlpha)
        const rim = !light && (x <= 0 || y <= 0 || x >= cols - 1 || y >= rows - 1)
        const alpha = Math.round(255 * (rim ? Math.max(0.78, fade * spark * pulse) : Math.min(light ? 0.62 : 1, fade * spark * pulse * flicker)))
        let red = 0
        let green = 0
        let blue = 0
        if (light) {
          const hot = inBody ? heatAlpha : Math.min(1, heatAlpha + 0.45)
          red = Math.round(245 + (194 - 245) * hot)
          green = Math.round(158 + (65 - 158) * hot)
          blue = Math.round(11 + (12 - 11) * hot)
        } else if (rim) {
          red = 245
          green = 158
          blue = 11
        } else if (heatAlpha > 0.62) {
          red = 249
          green = 115
          blue = 22
        } else if (inBody) {
          const deep = 1 - heatAlpha
          red = Math.round(220 + (185 - 220) * deep)
          green = Math.round(38 + (28 - 38) * deep)
          blue = Math.round(38 + (28 - 38) * deep)
        } else {
          red = 234
          green = 88
          blue = 12
        }
        data[o] = alpha > 0 ? red : 0
        data[o + 1] = alpha > 0 ? green : 0
        data[o + 2] = alpha > 0 ? blue : 0
        data[o + 3] = alpha
      }
    }
    ctx.putImageData(img, 0, 0)
  }

  function paintStatic() {
    rebuild()
    if (!img || staticDrawn) return
    level = 1
    elapsed = IGNITE_MS
    for (let i = 0; i < 28; i++) step()
    paint()
    staticDrawn = true
  }

  const job: Job = (dt) => {
    if (!alive || !visible || reduced.matches) return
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
  const onMode = () => {
    staticDrawn = false
    if (reduced.matches) paintStatic()
  }
  const modeObserver = new MutationObserver(onMode)
  modeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] })

  return () => {
    alive = false
    unschedule(job)
    io.disconnect()
    ro.disconnect()
    modeObserver.disconnect()
    parent?.removeEventListener('pointermove', onMove)
    parent?.removeEventListener('pointerenter', onEnter)
    parent?.removeEventListener('pointerleave', onLeave)
    reduced.removeEventListener('change', sync)
  }
}
