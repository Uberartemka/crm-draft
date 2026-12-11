import assert from 'node:assert/strict'
import { test } from 'node:test'
import { companyStock, inventory, stockRow, stockTotals, type StockItem } from '../src/data/warehouse.ts'

const sample: StockItem = {...inventory[0]!, retail:100,cost:60,lastCost:50,opening:20,openingAge:190,
  movements:[0,-5,0,10,0,-1],reserved:4,exclusive:false,restricted:false}
test('available stock, retail potential and the margin denominator', () => {
  const row = stockRow(sample,'available',180)
  assert.deepEqual([row.qty,row.available,row.revenue,row.saleCost,row.profit,row.margin],[24,20,2000,1200,800,40])
  const unknown = stockRow({...sample,cost:null,lastCost:null},'available',180)
  const total = stockTotals([row,unknown])
  assert.deepEqual([total.revenue,total.profit,total.margin,total.covered,total.sellable],[4000,800,40,1,2])
  assert.equal(stockTotals([unknown]).profit,null)
  assert.equal(stockTotals([]).revenue,0)
})
test('cost basis, late receipts and exclusivity', () => {
  assert.equal(stockRow({...sample,cost:null},'available',180).unitCost,50)
  assert.equal(stockRow({...sample,cost:0},'available',180).unitCost,50)
  assert.equal(stockRow({...sample,cost:null},'stock',180).unitCost,null)
  const row = stockRow(sample,'shipment',180)
  assert.deepEqual([row.unitCost,row.aged,row.agedCost,row.received,row.shipped,row.change],[50,14,840,10,6,4])
  assert.equal(stockRow({...sample,exclusive:true},'available',180).aged,0)
  assert.equal(stockRow({...sample,openingAge:null},'available',180).unknownAge,true)
  assert.equal(stockRow(sample,'available',365).aged,0)
})
test('restricted items and missing retail prices', () => {
  assert.equal(stockRow({...sample,restricted:true},'available',180).available,0)
  assert.equal(stockRow({...sample,reserved:100},'available',180).available,0)
  const noPrice = stockRow({...sample,retail:null},'available',180)
  assert.equal(stockTotals([noPrice]).revenue,null)
  assert.equal(stockTotals([noPrice]).margin,null)
})
test('all seven snapshots reconcile, including receipts, shipments and valuation', () => {
  for (const factor of [1, .62, 1.28, .44]) {
  const rows = companyStock(factor).map(i => stockRow(i,'available',180))
  for (const row of rows) {
    assert.equal(row.lots.reduce((sum,l) => sum+l.qty,0),row.qty)
    assert.equal(row.qty,row.opening+row.received-row.shipped)
    assert.equal(row.trend.at(-1),row.revenue)
  }
  const total=stockTotals(rows)
  assert.equal(total.trend.at(-1),total.revenue)
  }
})
