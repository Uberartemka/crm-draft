import { computed, onBeforeUnmount, ref } from 'vue'
import { useRoute } from 'vue-router'

/** Names festive-fx actually registers. `sparkles` is not one of them; the effect is `sparkler`. */
export const FX_NAMES = [
  'snow',
  'leaves',
  'christmas',
  'newyear',
  'lunar-new-year',
  'hearts',
  'sakura',
  'butterflies',
  'sunbeams',
  'sparkler',
] as const

export type FxName = (typeof FX_NAMES)[number]
export type Tod = 'morning' | 'day' | 'night'

const ALIAS: Record<string, FxName> = {
  sparkles: 'sparkler',
  sparkle: 'sparkler',
  autumn: 'leaves',
  petals: 'sakura',
  valentine: 'hearts',
  'new-year': 'newyear',
  'chinese-new-year': 'lunar-new-year',
}

const KNOWN = new Set<string>(FX_NAMES)

/** Lunar new year, then the next six days (seven in total). */
const LUNAR_NEW_YEAR = ['2025-01-29', '2026-02-17', '2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03']

const MAX_EFFECTS = 3

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function isoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function parseIso(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  if (Number.isNaN(date.getTime())) return null
  return date
}

function monthDay(date: Date): number {
  return date.getMonth() * 100 + date.getDate()
}

function inSpan(date: Date, startMonth: number, startDay: number, endMonth: number, endDay: number): boolean {
  const cur = monthDay(date)
  const start = (startMonth - 1) * 100 + startDay
  const end = (endMonth - 1) * 100 + endDay
  if (start <= end) return cur >= start && cur <= end
  return cur >= start || cur <= end
}

function lunarWindow(date: Date): boolean {
  const stamp = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  return LUNAR_NEW_YEAR.some((iso) => {
    const startDate = parseIso(iso)
    if (!startDate) return false
    const start = Date.UTC(startDate.getFullYear(), startDate.getMonth(), startDate.getDate())
    return stamp >= start && stamp <= start + 6 * 86_400_000
  })
}

export function timeOfDay(date: Date): Tod {
  const hour = date.getHours()
  if (hour < 10) return 'morning'
  if (hour < 17) return 'day'
  return 'night'
}

function canonical(name: string): FxName | null {
  const key = name.trim().toLowerCase()
  const mapped = ALIAS[key] ?? key
  return KNOWN.has(mapped) ? (mapped as FxName) : null
}

function cap(names: FxName[]): FxName[] {
  const out: FxName[] = []
  for (const name of names) {
    if (out.includes(name)) continue
    out.push(name)
    if (out.length === MAX_EFFECTS) break
  }
  return out.length ? out : ['sparkler']
}

export function effectsForDate(date: Date, tod: Tod): FxName[] {
  const month = date.getMonth() + 1
  const chosen: FxName[] = []
  if (inSpan(date, 12, 20, 1, 7)) chosen.push('christmas')
  if (inSpan(date, 12, 25, 1, 2)) chosen.push('newyear')
  if (lunarWindow(date)) chosen.push('lunar-new-year')
  if (inSpan(date, 2, 13, 2, 15)) chosen.push('hearts')
  if (month >= 3 && month <= 5) {
    chosen.push('sakura', 'butterflies')
  } else if (month === 11 && date.getDate() >= 20) {
    chosen.push('leaves', 'snow')
  } else if (month >= 9 && month <= 11) {
    chosen.push('leaves')
  } else if (month === 12 || month <= 2) {
    chosen.push('snow')
  }
  if (tod === 'morning') chosen.push('sunbeams')
  if (!chosen.length) chosen.push('sparkler')
  return cap(chosen)
}

function queryValue(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0]
  return ''
}

export function useCalendarShow() {
  const route = useRoute()
  const now = ref(new Date())
  const reduced = ref(false)
  const timer = window.setInterval(() => {
    now.value = new Date()
  }, 60_000)
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const syncMotion = () => {
    reduced.value = motion.matches
  }
  syncMotion()
  motion.addEventListener('change', syncMotion)
  onBeforeUnmount(() => {
    window.clearInterval(timer)
    motion.removeEventListener('change', syncMotion)
  })

  const clock = computed(() => {
    const override = parseIso(queryValue(route.query.date))
    return override ?? now.value
  })
  const tod = computed<Tod>(() => {
    const raw = queryValue(route.query.tod)
    if (raw === 'morning' || raw === 'day' || raw === 'night') return raw
    return timeOfDay(clock.value)
  })
  const effects = computed<FxName[]>(() => {
    const raw = queryValue(route.query.fx)
    if (raw) {
      const picked = raw.split(',').map(canonical).filter((item): item is FxName => item !== null)
      return cap(picked)
    }
    return effectsForDate(clock.value, tod.value)
  })
  const speed = computed(() => (reduced.value ? 0.35 : 0.9))
  return { effects, tod, speed, clock }
}
