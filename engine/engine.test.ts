import { describe, expect, it } from 'vitest'
import {
  OPEN,
  SOLID,
  advance,
  claimedFraction,
  createGame,
  drainEvents,
  isSolid,
  nextLevel,
  rotateGame,
  startFence,
  tick,
  type Game,
  type GameEvent,
} from './engine'
import { BALL_RADIUS, FENCE_SPEED, TICK, ballCount, livesFor, timeLimit } from './rules'

const ticksFor = (seconds: number) => Math.ceil(seconds / TICK)

function run(g: Game, seconds: number): void {
  for (let i = 0; i < ticksFor(seconds) && g.status === 'playing'; i++) tick(g)
}

/** A 20 × 12 paddock with the mob replaced by jumbucks we place by hand. */
function paddock(balls: Array<[number, number, number, number]>): Game {
  const g = createGame({ seed: 1, w: 20, h: 12 })
  g.balls = balls.map(([x, y, vx, vy]) => ({ x, y, vx, vy }))
  return g
}

function solidBoxOverlap(g: Game): boolean {
  const r = BALL_RADIUS
  return g.balls.some((b) => {
    for (let y = Math.floor(b.y - r); y <= Math.floor(b.y + r - 1e-9); y++)
      for (let x = Math.floor(b.x - r); x <= Math.floor(b.x + r - 1e-9); x++) if (isSolid(g, x, y)) return true
    return false
  })
}

describe('a new game', () => {
  it('fences the boundary and lays out the first mob', () => {
    const g = createGame({ seed: 42, w: 30, h: 20 })
    expect(g.level).toBe(1)
    expect(g.lives).toBe(livesFor(1))
    expect(g.timeLeft).toBe(timeLimit(1))
    expect(g.balls).toHaveLength(ballCount(1))
    expect(g.interior).toBe(28 * 18)
    expect(g.claimed).toBe(0)
    for (let x = 0; x < 30; x++) expect(isSolid(g, x, 0) && isSolid(g, x, 19)).toBe(true)
    for (let y = 0; y < 20; y++) expect(isSolid(g, 0, y) && isSolid(g, 29, y)).toBe(true)
    expect(g.cells[1 * 30 + 1]).toBe(OPEN)
    expect(solidBoxOverlap(g)).toBe(false)
    for (const b of g.balls) expect(Math.abs(b.vx)).toBe(Math.abs(b.vy))
  })

  it('refuses a paddock too small to play', () => {
    expect(() => createGame({ seed: 1, w: 4, h: 10 })).toThrow()
  })
})

describe('jumbucks', () => {
  it('never stand on solid ground, through a minute of fences going up', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const g = createGame({ seed, w: 30, h: 20, level: 4 })
      g.lives = 999
      g.timeLeft = 999
      for (let i = 0; i < ticksFor(60); i++) {
        if (!g.fence && i % 97 === 0) startFence(g, 1 + (i % 28), 1 + (i % 18), i % 2 ? 'h' : 'v')
        tick(g)
        if (g.status !== 'playing') break
        if (i % 7 === 0) expect(solidBoxOverlap(g)).toBe(false)
      }
    }
  })

  it('bounce off the boundary', () => {
    const g = paddock([[1.5, 6, -4, 4]])
    run(g, 0.2)
    expect(g.balls[0].vx).toBeGreaterThan(0)
  })

  it('bounce off each other', () => {
    const g = paddock([[5, 6, 4, 4], [6, 6, -4, 4]])
    run(g, 0.1)
    expect(g.balls[0].vx).toBeLessThan(0)
    expect(g.balls[1].vx).toBeGreaterThan(0)
  })
})

describe('fences', () => {
  it('refuse to start where they cannot', () => {
    const g = paddock([[15.5, 6.5, 4, 4]])
    expect(startFence(g, 0, 5, 'h')).toBe('outside')
    expect(startFence(g, 19, 5, 'h')).toBe('outside')
    expect(startFence(g, 15, 6, 'v')).toBe('jumbuck')
    expect(startFence(g, 5, 5, 'v')).toBeNull()
    expect(startFence(g, 6, 5, 'v')).toBe('busy')
  })

  it('claim the empty side when they finish, and pay for it', () => {
    // A vertical fence at x = 5 splits off columns 1–4 (4 × 10 = 40 cells) plus the fence (10).
    const g = paddock([[15.5, 6.5, 0.001, 0.001]])
    expect(startFence(g, 5, 5, 'v')).toBeNull()
    run(g, 10 / FENCE_SPEED + 0.1)
    expect(g.fence).toBeNull()
    for (let y = 1; y <= 10; y++) {
      for (let x = 1; x <= 5; x++) expect(g.cells[y * 20 + x]).toBe(SOLID)
      expect(g.cells[y * 20 + 6]).toBe(OPEN)
    }
    expect(g.claimed).toBe(50)
    const claims = drainEvents(g).filter((e) => e.type === 'claim')
    expect(claims.reduce((s, e) => s + (e.type === 'claim' ? e.cells : 0), 0)).toBe(50)
    expect(g.score).toBe(50 * 10)
  })

  it('come down when a jumbuck touches one still growing, and cost a life', () => {
    // A jumbuck heading down and right meets a horizontal fence's left half
    // (it reaches row 5 at x ≈ 11, left of the fence's first cell, 12).
    const g = paddock([[9.5, 3, 4, 4]])
    expect(startFence(g, 12, 5, 'h')).toBeNull()
    const events: GameEvent[] = []
    for (let i = 0; i < ticksFor(1) && !events.some((e) => e.type === 'fence-break'); i++) {
      tick(g)
      events.push(...drainEvents(g))
    }
    expect(events.some((e) => e.type === 'fence-break')).toBe(true)
    expect(events.some((e) => e.type === 'life-lost')).toBe(true)
    expect(g.lives).toBe(livesFor(1) - 1)
    expect(g.fence?.halves[0].state).toBe('broken')
    expect(g.fence?.halves[1].state).toBe('growing')
    // The jumbuck was sent back up, away from the fence.
    expect(g.balls[0].vy).toBeLessThan(0)
  })

  it('cost one life when one jumbuck knocks both halves down where they start', () => {
    // Both halves cover the start cell (12, 5); a jumbuck just above it heads in.
    const g = paddock([[12.5, 4.4, 4, 4]])
    expect(startFence(g, 12, 5, 'h')).toBeNull()
    const events: GameEvent[] = []
    for (let i = 0; i < ticksFor(0.25); i++) {
      tick(g)
      events.push(...drainEvents(g))
    }
    expect(events.filter((e) => e.type === 'fence-break')).toHaveLength(2)
    expect(events.filter((e) => e.type === 'life-lost')).toHaveLength(1)
    expect(g.lives).toBe(livesFor(1) - 1)
    expect(g.status).toBe('playing')
  })

  it('leave the half still growing alone when the other one finishes', () => {
    const g = paddock([[17.5, 9.5, 0.001, 0.001]])
    // Horizontal fence on row 5 from column 1: the left half is finished at once, the right has 17 cells to go.
    expect(startFence(g, 1, 5, 'h')).toBeNull()
    tick(g)
    expect(g.fence?.halves[0].state).toBe('done')
    expect(g.fence?.halves[1].state).toBe('growing')
    expect(g.cells[5 * 20 + 10]).toBe(OPEN)
  })
})

describe('levels', () => {
  it('clear at three quarters, with a bonus, then step up', () => {
    // Pen the single jumbuck into the right-hand columns 16–18: x = 15 fences off 15 columns of 18.
    const g = paddock([[17.5, 6.5, 0.001, 0.001]])
    expect(startFence(g, 15, 5, 'v')).toBeNull()
    run(g, 2)
    expect(claimedFraction(g)).toBeGreaterThanOrEqual(0.75)
    expect(g.status).toBe('cleared')
    expect(g.lastBonus).toBeGreaterThan(0)
    const events = drainEvents(g)
    expect(events.some((e) => e.type === 'cleared')).toBe(true)
    const score = g.score
    nextLevel(g)
    expect(g.level).toBe(2)
    expect(g.status).toBe('playing')
    expect(g.balls).toHaveLength(ballCount(2))
    expect(g.claimed).toBe(0)
    expect(g.score).toBe(score)
  })

  it('clear when one half finishes the level on the tick the other is knocked down, whichever half is which', () => {
    // 180 open cells, 132 claimed: a vertical fence in column 16 finishing its
    // three-cell half claims the 3 more that clear the level. On the last life,
    // a jumbuck reaches the other half on that same tick (61).
    const outcome = (cy: number, up: boolean) => {
      const g = paddock([])
      for (let y = 1; y <= 10; y++) for (let x = 1; x <= 13; x++) g.cells[y * 20 + x] = SOLID
      g.cells[10 * 20 + 14] = SOLID
      g.cells[10 * 20 + 15] = SOLID
      g.claimed = 132
      const t = 61
      const x = 17 + BALL_RADIUS + (t - 0.5) / 60
      g.balls = [up ? { x, y: 4.5 + t / 60, vx: -4, vy: -4 } : { x, y: 7.5 - t / 60, vx: -4, vy: 4 }]
      g.lives = 1
      expect(startFence(g, 16, cy, 'v')).toBeNull()
      const types: string[] = []
      for (let i = 0; i < 200 && g.status === 'playing'; i++) {
        tick(g)
        types.push(...drainEvents(g).map((e) => e.type))
      }
      expect(types).toContain('fence-break')
      return g.status
    }
    expect(outcome(8, false)).toBe('cleared')
    expect(outcome(3, true)).toBe('cleared')
  })

  it('cost a life when the clock runs out, and refill it', () => {
    const g = paddock([[10, 6, 4, 4]])
    g.timeLeft = 0.01
    run(g, 0.05)
    expect(g.lives).toBe(livesFor(1) - 1)
    expect(g.timeLeft).toBeGreaterThan(timeLimit(1) - 1)
  })

  it('end the game on the last life', () => {
    const g = paddock([[10, 6, 4, 4]])
    g.lives = 1
    g.timeLeft = 0.01
    run(g, 0.05)
    expect(g.status).toBe('over')
    expect(drainEvents(g).some((e) => e.type === 'over')).toBe(true)
    expect(startFence(g, 3, 3, 'h')).toBe('not-playing')
  })
})

describe('determinism', () => {
  it('plays the same game twice from the same seed and moves', () => {
    const play = () => {
      const g = createGame({ seed: 777, w: 30, h: 20, level: 3 })
      for (let i = 0; i < ticksFor(30); i++) {
        if (i % 500 === 0) startFence(g, 3 + (i % 23), 2 + (i % 15), i % 1000 ? 'h' : 'v')
        tick(g)
      }
      return JSON.stringify({ b: g.balls, c: Array.from(g.cells), s: g.score, l: g.lives, t: g.timeLeft })
    }
    expect(play()).toBe(play())
  })

  it('does not fast-forward after a long stall', () => {
    const g = createGame({ seed: 5, w: 30, h: 20 })
    advance(g, 30)
    expect(g.clock).toBeLessThanOrEqual(0.25 + TICK)
  })
})

describe('paddock shapes', () => {
  it('follow the screen, and hold about the same paddock each', async () => {
    const { FIELDS, fieldFor } = await import('./rules')
    expect(fieldFor(2.7)).toEqual({ w: 36, h: 18 })
    expect(fieldFor(1.6)).toEqual({ w: 30, h: 20 })
    expect(fieldFor(0.7)).toEqual({ w: 20, h: 30 })
    expect(fieldFor(0.45)).toEqual({ w: 18, h: 34 })
    for (const f of FIELDS) {
      const open = (f.w - 2) * (f.h - 2)
      expect(open).toBeGreaterThanOrEqual(500)
      expect(open).toBeLessThanOrEqual(550)
    }
  })
})

describe('turning the paddock (the phone turned mid-game)', () => {
  const count = (a: ArrayLike<number>) => Array.from(a).reduce((n, v) => n + v, 0)

  it('swaps its sides and keeps everything that counts', () => {
    const g = createGame({ seed: 9, w: 30, h: 20, level: 3 })
    g.lives = 999
    run(g, 2)
    startFence(g, 10, 7, 'v')
    run(g, 3)
    for (const turn of ['cw', 'ccw'] as const) {
      const t = rotateGame(g, turn)
      expect([t.w, t.h]).toEqual([g.h, g.w])
      for (const k of ['level', 'lives', 'score', 'timeLeft', 'clock', 'status', 'interior', 'claimed'] as const) expect(t[k], k).toEqual(g[k])
      expect(count(t.cells)).toBe(count(g.cells))
      expect(count(t.fenced)).toBe(count(g.fenced))
      expect(t.balls).toHaveLength(g.balls.length)
      expect(solidBoxOverlap(t)).toBe(false)
    }
  })

  it('turns clockwise and back: top-left moving right goes top-right moving down, or bottom-left moving up', () => {
    const g = paddock([[2, 1.5, 4, 0]])
    const cw = rotateGame(g, 'cw')
    expect(cw.balls[0]).toEqual({ x: 12 - 1.5, y: 2, vx: -0, vy: 4 })
    const ccw = rotateGame(g, 'ccw')
    expect(ccw.balls[0].x).toBeCloseTo(1.5)
    expect(ccw.balls[0].y).toBeCloseTo(20 - 2)
    expect(ccw.balls[0].vx).toBeCloseTo(0)
    expect(ccw.balls[0].vy).toBeCloseTo(-4)
    // The boundary's top row is the right column after a clockwise turn.
    for (let y = 0; y < cw.h; y++) expect(isSolid(cw, cw.w - 1, y)).toBe(true)
  })

  it('comes back to the same game after four turns, or a turn each way', () => {
    const g = createGame({ seed: 5, w: 30, h: 20, level: 2 })
    run(g, 1.5)
    startFence(g, 12, 9, 'h')
    run(g, 0.5)
    const same = (a: Game, b: Game) => {
      expect([a.w, a.h]).toEqual([b.w, b.h])
      expect(Array.from(a.cells)).toEqual(Array.from(b.cells))
      expect(Array.from(a.fenced)).toEqual(Array.from(b.fenced))
      a.balls.forEach((ball, i) => {
        for (const k of ['x', 'y', 'vx', 'vy'] as const) expect(ball[k]).toBeCloseTo(b.balls[i][k], 9)
      })
      expect(a.fence?.o).toBe(b.fence?.o)
      expect([a.fence?.cx, a.fence?.cy]).toEqual([b.fence?.cx, b.fence?.cy])
      a.fence?.halves.forEach((half, i) => {
        expect(half.dir).toBe(b.fence!.halves[i].dir)
        expect(half.tip).toBeCloseTo(b.fence!.halves[i].tip, 9)
        expect(half.target).toBeCloseTo(b.fence!.halves[i].target, 9)
      })
    }
    same(rotateGame(rotateGame(g, 'cw'), 'ccw'), g)
    same(rotateGame(rotateGame(rotateGame(rotateGame(g, 'cw'), 'cw'), 'cw'), 'cw'), g)
  })

  it('leaves the game it turned alone', () => {
    const g = createGame({ seed: 3, w: 30, h: 20 })
    const before = { cells: Array.from(g.cells), balls: JSON.stringify(g.balls), w: g.w }
    rotateGame(g, 'cw')
    expect({ cells: Array.from(g.cells), balls: JSON.stringify(g.balls), w: g.w }).toEqual(before)
  })

  it('lets a fence turned while it goes up finish and claim the same ground', () => {
    for (const o of ['h', 'v'] as const) {
      for (const turn of ['cw', 'ccw'] as const) {
        // One jumbuck parked in the far corner; a fence from (4, 5) shuts off the near side.
        const make = () => {
          const g = paddock([[17.5, 9.5, 0.001, 0.001]])
          expect(startFence(g, 4, 5, o)).toBeNull()
          run(g, 0.3)
          return g
        }
        const plain = make()
        run(plain, 3)
        let turned = rotateGame(make(), turn)
        expect(turned.fence?.o).toBe(o === 'h' ? 'v' : 'h')
        run(turned, 3)
        expect(turned.fence, `${o} ${turn}`).toBeNull()
        expect(turned.claimed, `${o} ${turn}`).toBe(plain.claimed)
        expect(turned.score, `${o} ${turn}`).toBe(plain.score)
        expect(count(turned.fenced)).toBe(count(plain.fenced))
        turned = rotateGame(turned, turn === 'cw' ? 'ccw' : 'cw')
        expect(Array.from(turned.cells)).toEqual(Array.from(plain.cells))
      }
    }
  })

  it('marks only fence as fence: the boundary and finished halves, not claimed ground', () => {
    const g = paddock([[17.5, 9.5, 0.001, 0.001]])
    expect(count(g.fenced)).toBe(2 * 20 + 2 * 10)
    startFence(g, 4, 5, 'v')
    run(g, 3)
    expect(count(g.fenced)).toBe(2 * 20 + 2 * 10 + 10)
    expect(g.claimed).toBeGreaterThan(10)
  })

  it('keeps jumbucks off solid ground when turned at any moment', () => {
    for (const seed of [11, 12, 13]) {
      let g = createGame({ seed, w: 30, h: 20, level: 5 })
      g.lives = 999
      g.timeLeft = 999
      for (let i = 0; i < ticksFor(30); i++) {
        if (!g.fence && i % 89 === 0) startFence(g, 1 + (i % (g.w - 2)), 1 + (i % (g.h - 2)), i % 2 ? 'h' : 'v')
        if (i % 613 === 0) g = rotateGame(g, i % 2 ? 'cw' : 'ccw')
        tick(g)
        if (g.status !== 'playing') break
        if (i % 7 === 0) expect(solidBoxOverlap(g)).toBe(false)
      }
    }
  })
})
