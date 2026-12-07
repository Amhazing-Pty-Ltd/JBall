import { describe, expect, it } from 'vitest'
import { KEEP, overflow, placeFor, ranked } from './scores'

const rows = (scores: number[]) =>
  Object.fromEntries(scores.map((score, i) => [`g${i}`, { score, level: 1 + i, at: `2026-12-0${(i % 9) + 1}` }]))

describe('best scores', () => {
  it('rank highest first and ignore broken rows', () => {
    const list = ranked({ ...rows([100, 900, 400]), junk: { score: 'lots' } })
    expect(list.map((r) => r.score)).toEqual([900, 400, 100])
  })

  it('say where a new score lands, and when it misses the table', () => {
    expect(placeFor(rows([900, 400, 100]), 500)).toBe(2)
    expect(placeFor(rows([900, 400, 100]), 0)).toBeNull()
    const full = rows(Array.from({ length: KEEP }, (_, i) => 1000 + i))
    expect(placeFor(full, 5)).toBeNull()
    expect(placeFor(full, 5000)).toBe(1)
  })

  it('trim the table to the best games', () => {
    const many = rows(Array.from({ length: KEEP + 3 }, (_, i) => i * 10))
    expect(overflow(many)).toEqual(['g2', 'g1', 'g0'])
  })
})
