const rub = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 })
const score = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

export function formatRub(value: number): string {
  return `${rub.format(Math.round(value))} ₽`
}

export function formatMl(value: number, digits = 1): string {
  return `${new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)} млн ₽`
}

export function formatMlNum(value: number): string {
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }).format(value)
}

export function formatPct(value: number, digits = 1): string {
  return `${new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)}%`
}

export function formatSignedPct(value: number): string {
  const body = formatPct(value, 1)
  return value > 0 ? `+${body}` : body
}

export function formatSignedNum(value: number): string {
  const body = formatMlNum(value)
  return value > 0 ? `+${body}` : body
}

export function formatScore(value: number): string {
  return score.format(value)
}

export function formatInt(value: number): string {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(value))
}

export function formatDay(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split('-')
  return `${day}.${month}.${year}`
}

export function leadNumber(id: string): string {
  if (id === 'L-2401') return '802'
  return id.replace(/\D/g, '')
}

const demoToday = Date.UTC(2026, 10, 28)

export function relativeActivity(iso: string): string {
  const [date, time = '12:00'] = iso.split('T')
  const [year, month, day] = date.split('-').map(Number)
  const days = Math.round((demoToday - Date.UTC(year, month - 1, day)) / 86_400_000)
  const clock = time.slice(0, 5)
  if (days <= 0) return `сегодня, ${clock}`
  if (days === 1) return `вчера, ${clock}`
  const mod10 = days % 10
  const mod100 = days % 100
  const word = mod10 === 1 && mod100 !== 11 ? 'день' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'дня' : 'дней'
  return `${days} ${word} назад`
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':')
}
