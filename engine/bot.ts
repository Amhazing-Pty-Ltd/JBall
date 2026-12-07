// A simple player: picks the fence that claims the most ground (or splits the
// mob best) among a handful it can build before a jumbuck reaches it. It
// plays the menu's attract mode and, in engine/bot.test.ts, measures how
// hard each level is.

import { BALL_RADIUS, FENCE_SPEED } from './rules'
import { isSolid, startFence, type Game, type Orientation } from './engine'
import { next, type Rng } from './rng'

export interface Move {
  cx: number
  cy: number
  o: Orientation
}

interface Plan extends Move {
  value: number
  safety: number
}

/** Flood the open paddock from every jumbuck; returns the patch id per cell (-1 = no jumbuck) and patch sizes. */
function patches(g: Game, blocked: (x: number, y: number) => boolean): { id: Int32Array; sizes: number[] } {
  const id = new Int32Array(g.w * g.h).fill(-1)
  const sizes: number[] = []
  for (const b of g.balls) {
    const sx = Math.floor(b.x)
    const sy = Math.floor(b.y)
    if (blocked(sx, sy) || id[sy * g.w + sx] >= 0) continue
    const n = sizes.length
    let size = 0
    const stack = [sy * g.w + sx]
    id[sy * g.w + sx] = n
    while (stack.length) {
      const i = stack.pop()!
      size++
      const x = i % g.w
      const y = (i - x) / g.w
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
        const j = ny * g.w + nx
        if (!blocked(nx, ny) && id[j] < 0) {
          id[j] = n
          stack.push(j)
        }
      }
    }
    sizes.push(size)
  }
  return { id, sizes }
}

interface Board {
  before: { id: Int32Array; sizes: number[] }
  open: number
}

function evaluate(g: Game, board: Board, m: Move): Plan | null {
  const { cx, cy, o } = m
  if (isSolid(g, cx, cy)) return null
  // Where the two halves would end.
  let lo = (o === 'h' ? cx : cy) - 1
  let hi = (o === 'h' ? cx : cy) + 1
  const solidOn = (a: number) => (o === 'h' ? isSolid(g, a, cy) : isSolid(g, cx, a))
  while (!solidOn(lo)) lo--
  while (!solidOn(hi)) hi++
  const at = o === 'h' ? cx : cy
  const buildTime = Math.max(at - lo, hi - at) / FENCE_SPEED

  const onLine = (x: number, y: number) => (o === 'h' ? y === cy && x > lo && x < hi : x === cx && y > lo && y < hi)
  const { before, open: openBefore } = board
  const after = patches(g, (x, y) => isSolid(g, x, y) || onLine(x, y))
  const ownedAfter = after.sizes.reduce((s, n) => s + n, 0)
  const lineCells = hi - lo - 1
  const gain = openBefore - lineCells - ownedAfter
  const biggest = (sizes: number[]) => (sizes.length ? Math.max(...sizes) : 0)
  const split = biggest(before.sizes) - biggest(after.sizes)

  // How soon could a jumbuck in the fence's own patch touch the line?
  const patch = before.id[cy * g.w + cx]
  let safety = Infinity
  for (const b of g.balls) {
    if (before.id[Math.floor(b.y) * g.w + Math.floor(b.x)] !== patch) continue
    const gap = (o === 'h' ? Math.abs(b.y - (cy + 0.5)) : Math.abs(b.x - (cx + 0.5))) - 0.5 - BALL_RADIUS
    const speed = Math.abs(o === 'h' ? b.vy : b.vx)
    safety = Math.min(safety, Math.max(0, gap) / speed - buildTime)
  }
  return { cx, cy, o, value: gain + 0.4 * split, safety }
}

function countOpen(g: Game): number {
  let n = 0
  for (let y = 1; y < g.h - 1; y++) for (let x = 1; x < g.w - 1; x++) if (!isSolid(g, x, y)) n++
  return n
}

/** Choose a fence, or null if there is nothing worth building right now. */
export function chooseMove(g: Game, rng: Rng, samples = 48): Move | null {
  let best: Plan | null = null
  const board: Board = { before: patches(g, (x, y) => isSolid(g, x, y)), open: countOpen(g) }
  for (let i = 0; i < samples; i++) {
    const m: Move = {
      cx: 1 + Math.floor(next(rng) * (g.w - 2)),
      cy: 1 + Math.floor(next(rng) * (g.h - 2)),
      o: next(rng) < 0.5 ? 'h' : 'v',
    }
    const p = evaluate(g, board, m)
    if (!p || p.value <= 0 || p.safety < 0.15) continue
    if (!best || p.value > best.value || (p.value === best.value && p.safety > best.safety)) best = p
  }
  return best ? { cx: best.cx, cy: best.cy, o: best.o } : null
}

/** Let the bot take a turn: start a fence if none is being built. Returns true if it started one. */
export function botTurn(g: Game, rng: Rng): boolean {
  if (g.status !== 'playing' || g.fence) return false
  const m = chooseMove(g, rng)
  return m !== null && startFence(g, m.cx, m.cy, m.o) === null
}
