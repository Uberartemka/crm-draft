/** Цена КП с доставкой и маржа без неё. Совпадает с backend/services/kp_pricing.py. */

export function purchaseOrNone(value: number | string | null | undefined): number | null {
  if (value == null) return null
  if (typeof value === 'string' && !value.trim()) return null
  const number = typeof value === 'number' ? value : Number(value)
  if (Number.isNaN(number)) return null
  return number
}

export function goodsUnit(priceFinal: number, discountPct = 0): number {
  return priceFinal * (1 - (discountPct || 0) / 100)
}

export function unitAddon(delivery: number, totalQty: number): number {
  if (!(totalQty > 0) || !(delivery > 0)) return 0
  return delivery / totalQty
}

export interface QuoteLine {
  qty: number
  priceFinal: number
  purchase: number | string | null | undefined
}

export interface PricedLine {
  qty: number
  base: number
  addon: number
  purchase: number | null
  clientUnit: number
  clientSum: number
  margin: number | null
}

export interface PriceQuote {
  addon: number
  lines: PricedLine[]
  clientTotal: number
  margin: number | null
  marginPct: number | null
  counted: number
  skipped: number
}

export function priceQuote(lines: QuoteLine[], delivery = 0, discountPct = 0): PriceQuote {
  const prepared = lines.map((line) => ({
    qty: line.qty || 0,
    base: goodsUnit(line.priceFinal || 0, discountPct),
    purchase: purchaseOrNone(line.purchase),
  }))
  const totalQty = prepared.reduce((sum, line) => sum + line.qty, 0)
  const addon = unitAddon(delivery, totalQty)
  let margin = 0
  let revenue = 0
  let counted = 0
  let goods = 0
  const priced: PricedLine[] = prepared.map((line) => {
    const clientUnit = line.base + addon
    const rowMargin = line.purchase == null ? null : (line.base - line.purchase) * line.qty
    if (rowMargin != null) {
      margin += rowMargin
      revenue += line.base * line.qty
      counted += 1
    }
    goods += line.base * line.qty
    return {
      qty: line.qty,
      base: line.base,
      addon,
      purchase: line.purchase,
      clientUnit,
      clientSum: clientUnit * line.qty,
      margin: rowMargin,
    }
  })
  const amount = delivery || 0
  return {
    addon,
    lines: priced,
    clientTotal: goods + (totalQty > 0 && amount > 0 ? amount : 0),
    margin: counted ? margin : null,
    marginPct: counted && revenue ? (margin / revenue) * 100 : null,
    counted,
    skipped: prepared.length - counted,
  }
}
