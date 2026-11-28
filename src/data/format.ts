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

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':')
}
