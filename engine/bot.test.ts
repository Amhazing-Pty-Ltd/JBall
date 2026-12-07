// How hard is each level? The bot plays a set of seeds and the share it
// clears is printed and held above a floor, so a tuning change in
// engine/rules.ts that makes the game impossible (or trivial) shows up here.

import { describe, expect, it } from 'vitest'
import { botTurn } from './bot'
import { createGame, tick } from './engine'
import { createRng } from './rng'
import { TICK } from './rules'

function clearRate(level: number, seeds: number): number {
  let cleared = 0
  for (let seed = 1; seed <= seeds; seed++) {
    const g = createGame({ seed, w: 30, h: 20, level })
    const rng = createRng(seed * 7919)
    const limit = Math.ceil(400 / TICK)
    for (let i = 0; i < limit && g.status === 'playing'; i++) {
      if (i % 48 === 0) botTurn(g, rng)
      tick(g)
    }
    if (g.status === 'cleared') cleared++
  }
  return cleared / seeds
}

describe('bot win rate', () => {
  it('clears the early levels often enough that a person can too', () => {
    const rates = [1, 2, 3].map((level) => clearRate(level, 12))
    console.log(`bot clear rate by level: ${rates.map((r, i) => `L${i + 1} ${Math.round(r * 100)}%`).join(', ')}`)
    expect(rates[0]).toBeGreaterThanOrEqual(0.7)
    expect(rates[2]).toBeGreaterThanOrEqual(0.3)
  }, 120_000)
})
