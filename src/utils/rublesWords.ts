/** Сумма прописью, как rubles_words в backend/services/invoice_service.py. */

function triadWords(value: number, feminine: boolean): string {
  const unitsM = ['', 'один ', 'два ', 'три ', 'четыре ', 'пять ', 'шесть ', 'семь ', 'восемь ', 'девять ']
  const unitsF = ['', 'одна ', 'две ', 'три ', 'четыре ', 'пять ', 'шесть ', 'семь ', 'восемь ', 'девять ']
  const teens = ['десять ', 'одиннадцать ', 'двенадцать ', 'тринадцать ', 'четырнадцать ', 'пятнадцать ', 'шестнадцать ', 'семнадцать ', 'восемнадцать ', 'девятнадцать ']
  const tens = ['', '', 'двадцать ', 'тридцать ', 'сорок ', 'пятьдесят ', 'шестьдесят ', 'семьдесят ', 'восемьдесят ', 'девяносто ']
  const hundreds = ['', 'сто ', 'двести ', 'триста ', 'четыреста ', 'пятьсот ', 'шестьсот ', 'семьсот ', 'восемьсот ', 'девятьсот ']
  const units = feminine ? unitsF : unitsM
  let out = hundreds[Math.floor(value / 100)] ?? ''
  const rest = value % 100
  if (rest >= 10 && rest < 20) out += teens[rest - 10]
  else out += (tens[Math.floor(rest / 10)] ?? '') + (units[rest % 10] ?? '')
  return out
}

function plural(value: number, forms: [string, string, string]): string {
  const mod10 = value % 10
  const mod100 = value % 100
  if (mod10 === 1 && mod100 !== 11) return forms[0]
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1]
  return forms[2]
}

export function rublesWords(amount: number): string {
  const total = Math.round(amount * 100)
  const rub = Math.floor(total / 100)
  const kop = total % 100
  const scale: Array<[number, boolean, [string, string, string]]> = [
    [1_000_000, false, ['миллион', 'миллиона', 'миллионов']],
    [1_000, true, ['тысяча', 'тысячи', 'тысяч']],
    [1, false, ['рубль', 'рубля', 'рублей']],
  ]
  let rest = rub
  let words = ''
  for (const [base, feminine, forms] of scale) {
    const part = Math.floor(rest / base)
    rest %= base
    if (!part) continue
    words += triadWords(part, feminine)
    words += `${plural(part, forms)} `
  }
  words = words.trim()
  if (!words) words = 'ноль рублей'
  const line = `${words} ${String(kop).padStart(2, '0')} ${plural(kop, ['копейка', 'копейки', 'копеек'])}`
  return line.charAt(0).toUpperCase() + line.slice(1)
}
