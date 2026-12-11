import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calls, deals, managers } from '../src/data/mock.ts'
import { companyStock, stockRow } from '../src/data/warehouse.ts'
import {
  callMetrics,
  personalCalls,
  personalFeed,
  repeatOffer,
  salesGroups,
  salesSummary,
  shipmentJournal,
} from '../src/data/managerReport.ts'

const clients = deals.filter((_, i) => i % 4 === 0)
const stock = companyStock(1)
const ledger = shipmentJournal(stock, clients)
test('every line resolves to a warehouse shipment and buyer, document numbers are unique', () => {
  assert.equal(new Set(ledger.map((s) => s.id)).size, ledger.length)
  for (const item of stock) {
    const qty = ledger.filter((r) => r.sku === item.sku).reduce((n, r) => n + r.qty, 0)
    assert.equal(qty, stockRow(item, 'available', 180).shipped)
  }
  assert.equal(
    ledger.some((r) => !clients.includes(r.customer)),
    false,
  )
  for (const manager of managers) {
    const rows = ledger.filter((r) => r.customer.managerId === manager.id)
    assert(rows.length)
    for (const by of ['brand', 'customer'] as const) {
      const groups = salesGroups(rows, by)
      assert.equal(
        groups.reduce((n, g) => n + g.revenue, 0),
        salesSummary(rows).revenue,
      )
    }
  }
})
test('weighted margin uses actual prices for sold units, with unknown costs left out of the denominator', () => {
  const base = ledger[0]!
  const rows = [
    { ...base, revenue: 200, profit: 20 },
    { ...base, revenue: 800, profit: 240 },
    { ...base, revenue: 1200, profit: null },
  ]
  assert.deepEqual(
    [salesSummary(rows).revenue, salesSummary(rows).profit, salesSummary(rows).margin],
    [2200, 260, 26],
  )
  assert.equal(salesSummary([rows[2]!]).margin, null)
  assert.equal(salesSummary([]).margin, null)
})
test('new money uses historical client ordinals before filtering the period', () => {
  const buyer = clients[0]!
  const existing = ledger.filter((r) => r.customer.id === buyer.id)
  assert(existing.length > 0 && existing.every((r) => r.ordinal >= 4))
  assert.equal(salesSummary(existing).newMoney, 0)
  const fresh = ledger.filter((r) => r.customer.id === clients[1]!.id)
  assert(fresh.length >= 3)
  assert.deepEqual(
    fresh.slice(0, 3).map((r) => r.ordinal),
    [1, 2, 3],
  )
  assert.equal(
    salesSummary(fresh).newMoney,
    fresh.slice(0, 3).reduce((n, r) => n + r.revenue, 0),
  )
})
test('offer is a repeat purchase, limited by past quantity and aged stock after reserve', () => {
  const mine = ledger.filter((r) => r.customer.managerId === 'kol')
  const offer = repeatOffer(stock, mine)!
  assert.equal(offer.sale.sku, 'LT-210')
  assert.equal(offer.sale.qty, 8)
  assert.equal(offer.value, 8 * 3890)
  const row = stockRow(stock.find((i) => i.sku === offer.sale.sku)!, 'available', 180)
  assert.equal(offer.available, row.aged - row.reserved)
  assert.equal(
    repeatOffer(
      stock.map((i) => ({ ...i, reserved: 10000 })),
      mine,
    ),
    null,
  )
  assert.equal(
    repeatOffer(
      stock.map((i) => ({ ...i, exclusive: true })),
      mine,
    ),
    null,
  )
})
test('activity and coaching are scoped by staff, period and company; missed calls never lower the average', () => {
  const journal = personalCalls('kol', clients, 'sever', '2026-11-22', '2026-11-28')
  const score = callMetrics(journal)
  assert.equal(score.score?.toFixed(1), '7.3')
  assert.deepEqual(
    score.growth?.calls.map((c) => c.id),
    ['C-888'],
  )
  assert.deepEqual(callMetrics([calls.find((c) => c.missed)!]).reviewed, [])
  assert.equal(
    personalCalls(
      'kol',
      deals.filter((_, i) => i % 4 === 1),
      'val',
      '2026-11-22',
      '2026-11-28',
    ).length,
    0,
  )
  const notes = personalFeed('kol', clients, [], journal, '2026-11-28', '2026-11-28')
  assert(
    notes.length &&
      notes.every((e) => e.date === '2026-11-28' && (!e.leadId || clients.some((d) => d.id === e.leadId))),
  )
})
