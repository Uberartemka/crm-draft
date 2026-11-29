import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { effectsForDate, type FxName } from '../src/calendarFx.ts'

function on(iso: string): FxName[] {
  const [year, month, day] = iso.split('-').map(Number)
  return effectsForDate(new Date(year, month - 1, day))
}

describe('effectsForDate', () => {
  const months: Array<[string, FxName[]]> = [
    ['2026-01-01', ['snow', 'newyear', 'christmas']],
    ['2026-02-01', ['snow']],
    ['2026-03-01', ['sakura', 'butterflies']],
    ['2026-04-01', ['sakura']],
    ['2026-05-01', ['sakura']],
    ['2026-06-01', ['sparkler']],
    ['2026-07-01', ['sparkler']],
    ['2026-08-01', ['sparkler']],
    ['2026-09-01', ['leaves']],
    ['2026-10-01', ['leaves']],
    ['2026-11-01', ['leaves']],
    ['2026-12-01', ['snow']],
  ]

  for (const [iso, expected] of months) {
    it(`${iso} starts the month with ${expected.join('+')}`, () => {
      assert.deepEqual(on(iso), expected)
    })
  }

  const edges: Array<[string, FxName[]]> = [
    ['2026-11-29', ['leaves']],
    ['2026-11-30', ['leaves']],
    ['2026-12-01', ['snow']],
    ['2026-12-15', ['snow']],
    ['2026-12-30', ['snow']],
    ['2026-12-31', ['snow', 'newyear', 'christmas']],
    ['2027-01-07', ['snow', 'newyear', 'christmas']],
    ['2027-01-08', ['snow']],
    ['2027-02-06', ['snow', 'lunar-new-year']],
    ['2027-02-12', ['snow', 'lunar-new-year']],
    ['2026-02-14', ['snow', 'hearts']],
    ['2027-02-14', ['snow', 'hearts']],
    ['2026-02-28', ['snow']],
    ['2028-02-29', ['snow']],
    ['2026-03-01', ['sakura', 'butterflies']],
    ['2026-03-31', ['sakura', 'butterflies']],
    ['2026-04-01', ['sakura']],
    ['2027-04-15', ['sakura']],
    ['2026-06-01', ['sparkler']],
    ['2027-07-01', ['sparkler']],
    ['2026-09-01', ['leaves']],
  ]

  for (const [iso, expected] of edges) {
    it(iso, () => {
      assert.deepEqual(on(iso), expected)
    })
  }

  it('never mixes leaves with snow, and never uses sunbeams', () => {
    const samples = ['2026-09-15', '2026-11-29', '2026-12-31', '2027-02-06', '2027-02-14', '2026-03-08', '2026-07-04']
    for (const iso of samples) {
      const effects = on(iso)
      assert.equal(effects.includes('sunbeams' as FxName), false)
      assert.equal(effects.includes('leaves') && effects.includes('snow'), false)
      const month = Number(iso.slice(5, 7))
      if (month >= 9 && month <= 11) assert.equal(effects.includes('snow'), false)
      if (month === 12 || month <= 2) assert.equal(effects.includes('leaves'), false)
    }
  })
})
