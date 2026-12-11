// A self-contained demo snapshot. All quantities are pieces, all prices are RUB.
export function companyStock(factor: number) {
  if (factor === 1) return inventory
  return inventory.map(item => ({...item, opening: Math.round(item.opening * factor),
    reserved: Math.round(item.reserved * factor), movements: item.movements.map(n => Math.sign(n)*Math.round(Math.abs(n)*factor))}))
}
export const snapshotDate = '2026-11-28'
export const bases = { available: 'По доступным данным', stock: 'Себестоимость остатка', shipment: 'Последняя отгрузка' }
export type Basis = keyof typeof bases
export interface StockItem {
  sku: string; name: string; group: string; brand: string; warehouse: string
  retail: number | null; cost: number | null; lastCost: number | null; reserved: number
  opening: number; openingAge: number | null; openingBuyer?: string; exclusive: boolean; restricted: boolean
  // Movements from 23 to 28 November. A positive entry is a receipt, a negative entry a shipment.
  movements: number[]
}
type Seed = [string, string, string, string, string, number | null, number | null, number | null, number, number, number | null, number[]]
const samples: Seed[] = [
  ['LT-120','Светильник линейный 120','Освещение','Luma','Центральный',6840,4100,4250,18,96,72,[18,-5,12,0,-8,24]],
  ['LT-045','Прожектор направленный','Освещение','Luma','Северный',9250,5510,5620,8,42,110,[0,8,-3,0,-2,7]],
  ['LT-210','Панель потолочная','Освещение','Solis','Центральный',4290,null,2480,24,185,240,[30,-12,0,20,-8,15]],
  ['LT-032','Светильник настенный','Освещение','Solis','Северный',3120,1840,1720,6,40,405,[0,-3,0,-4,0,2]],
  ['TL-160','Шуруповёрт аккумуляторный','Инструмент','Forma','Центральный',14800,8900,9150,12,62,54,[10,-6,8,0,-4,12]],
  ['TL-270','Набор инструмента 72 предмета','Инструмент','Nord','Северный',7690,4660,null,16,75,204,[5,0,-7,4,0,-3]],
  ['TL-042','Мультиметр цифровой','Инструмент','Nord','Центральный',5420,null,3100,4,39,88,[0,-5,12,0,-4,2]],
  ['TL-018','Рулетка корпусная','Инструмент','Forma','Северный',940,460,470,0,220,35,[25,-14,0,12,-9,16]],
  ['ST-140','Стеллаж модульный','Хранение','Linea','Центральный',17900,11400,11500,4,28,139,[4,0,-2,6,-3,5]],
  ['ST-048','Контейнер штабелируемый','Хранение','Linea','Северный',1860,990,1020,28,215,68,[20,-10,0,25,-15,14]],
  ['ST-065','Шкаф секционный','Хранение','Forma','Центральный',21800,14300,14450,3,18,216,[0,4,0,-2,0,3]],
  ['ST-024','Лоток для комплектующих','Хранение','Linea','Северный',530,null,null,10,120,null,[0,-10,15,0,-6,8]],
  ['PK-060','Диспенсер настольный','Упаковка','Nord','Центральный',2670,1680,1600,12,83,194,[0,-2,5,-4,0,6]],
  ['PK-110','Весы для упаковки','Упаковка','Forma','Северный',8960,5440,5340,3,29,44,[4,-2,0,0,-2,5]],
  ['PK-030','Запайщик импульсный','Упаковка','Nord','Центральный',6300,null,4020,5,51,182,[4,0,-4,0,3,0]],
  ['PK-012','Держатель этикеток','Упаковка','Linea','Северный',null,390,null,0,46,null,[0,2,0,-3,0,5]],
  ['LT-099','Демонстрационная панель','Освещение','Solis','Центральный',2900,1800,null,0,5,81,[0,0,0,0,0,0]],
]
// Buyer on the opening receipt, when known in this demo.
const openingBuyers: Record<string,string> = {
  'LT-210':'Анна Миронова', 'LT-032':'Илья Серов', 'TL-270':'Анна Миронова', 'PK-060':'Илья Серов',
}
export const inventory: StockItem[] = samples.map(([sku,name,group,brand,warehouse,retail,cost,lastCost,reserved,opening,openingAge,movements]) =>
  ({sku, name, group, brand, warehouse, retail, cost, lastCost, reserved, opening, openingAge, movements,
    openingBuyer: openingBuyers[sku], exclusive: brand === 'Luma' || brand === 'Forma', restricted: sku === 'LT-099'}))

export const dayLabel = (index: number) => String(22 + index) + '.11'
export function stockRow(item: StockItem, basis: Basis, threshold: number) {
  let qty = item.opening, received = 0, shipped = 0
  const layers: {age: number | null; qty: number}[] = [{age: item.openingAge, qty}]
  const history = [qty]
  item.movements.forEach((move, index) => {
    if (move > 0) {
      layers.push({age: item.movements.length - index - 1, qty: move})
      received += move
    } else if (move < 0) {
      let remaining = -move
      for (const layer of layers) {
        const take = Math.min(remaining, layer.qty)
        layer.qty -= take
        remaining -= take
        if (!remaining) break
      }
      shipped -= move
    }
    qty += move
    history.push(qty)
  })
  const free = (n: number) => item.restricted ? 0 : Math.max(0, n - item.reserved)
  const available = free(qty)
  const stockCost = item.cost != null && item.cost > 0 ? item.cost : null
  const shipmentCost = item.lastCost != null && item.lastCost > 0 ? item.lastCost : null
  const unitCost = basis === 'stock' ? stockCost : basis === 'shipment' ? shipmentCost : stockCost ?? shipmentCost
  const costSource = unitCost == null ? 'Нет данных' : basis === 'shipment' || stockCost == null ? 'Последняя отгрузка' : 'Стоимость остатка'
  const revenue = item.retail == null ? null : available * item.retail
  const saleCost = unitCost == null ? null : available * unitCost
  const profit = revenue == null || saleCost == null ? null : revenue - saleCost
  const lots = layers.filter(l => l.qty > 0)
  const knownAges = lots.flatMap(l => l.age == null ? [] : [l.age])
  const aged = item.exclusive ? 0 : lots.reduce((n,l) => n + (l.age != null && l.age >= threshold ? l.qty : 0), 0)
  return {...item, qty, available, received, shipped, change: qty - item.opening, unitCost, costSource, saleCost, revenue, profit,
    margin: revenue && profit != null ? profit / revenue * 100 : null,
    retailValue: item.retail == null ? null : qty * item.retail, costValue: stockCost == null ? null : qty * stockCost,
    age: knownAges.length ? Math.max(...knownAges) : null, unknownAge: lots.some(l => l.age == null),
    aged, agedCost: stockCost == null ? null : aged * stockCost, lots,
    trend: history.map(n => item.retail == null ? null : free(n) * item.retail)}
}
export type StockRow = ReturnType<typeof stockRow>
function knownSum(values: (number | null)[]) {
  const known = values.filter((x): x is number => x != null)
  return known.length || !values.length ? known.reduce((a,b) => a+b, 0) : null
}
export function stockTotals(rows: StockRow[]) {
  const sellable = rows.filter(r => r.available > 0)
  const covered = sellable.filter(r => r.profit != null)
  const coveredRevenue = covered.reduce((s,r) => s+(r.revenue ?? 0),0)
  const aged = rows.filter(r => r.aged > 0)
  const profit = knownSum(sellable.map(r => r.profit))
  return {positions: rows.length, exclusive: rows.filter(r => r.exclusive).length, qty: rows.reduce((s,r) => s+r.qty,0),
    reserved: rows.reduce((s,r) => s+r.reserved,0), free: rows.reduce((s,r) => s+r.available,0),
    retail: knownSum(rows.map(r => r.retailValue)), cost: knownSum(rows.map(r => r.costValue)),
    saleCost: knownSum(sellable.map(r => r.saleCost)), revenue: knownSum(sellable.map(r => r.revenue)), profit,
    margin: coveredRevenue > 0 && profit != null ? 100*profit/coveredRevenue : null,
    sellable: sellable.length, covered: covered.length, priced: sellable.filter(r => r.revenue != null).length,
    aged: aged.length, agedQty: aged.reduce((s,r) => s+r.aged,0), agedCost: knownSum(aged.map(r => r.agedCost)),
    unknownAge: rows.filter(r => !r.exclusive && r.unknownAge).length,
    trend: Array.from({length:7},(_,i) => knownSum(rows.map(r => r.trend[i] ?? null)))}
}
