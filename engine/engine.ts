// The game engine: a paddock of cells, a mob of jumbucks bouncing diagonally
// around it, and the fence the player builds to pen them in.
//
// Pure TypeScript with no DOM, no clock and no Math.random: the UI calls
// `advance(game, seconds)` from its frame loop, the tests call `tick(game)`
// directly, and the same seed and the same moves always play out the same.
//
// Coordinates are in cells. Cell (x, y) covers [x, x+1) × [y, y+1). The
// outermost ring of cells is the boundary fence and is solid from the start.
//
// A fence starts on one cell and grows two halves, one each way along its
// row (or column). A half that reaches solid ground becomes solid itself;
// a jumbuck that touches a half while it is still growing knocks it down and
// costs a life. When a half is finished, every patch of open paddock with no
// jumbuck in it is claimed. Claim three quarters to clear the level.

import { createRng, next, type Rng } from './rng'
import {
  BALL_RADIUS,
  CLEAR_FRACTION,
  FENCE_SPEED,
  TICK,
  ballCount,
  ballSpeed,
  cellPoints,
  clearBonus,
  livesFor,
  timeLimit,
} from './rules'

export const OPEN = 0
export const SOLID = 1

export type Orientation = 'h' | 'v'
export type Status = 'playing' | 'cleared' | 'over'

export interface Ball {
  x: number
  y: number
  vx: number
  vy: number
}

export interface Half {
  /** -1 grows toward lower x (or y), +1 toward higher. */
  dir: -1 | 1
  /** The moving end, on the fence's axis. */
  tip: number
  /** Where the tip stops: the face of the first solid cell. */
  target: number
  state: 'growing' | 'done' | 'broken'
}

export interface Fence {
  o: Orientation
  cx: number
  cy: number
  halves: [Half, Half]
}

export interface Rect {
  x0: number
  y0: number
  x1: number
  y1: number
}

export type GameEvent =
  | { type: 'fence-start' }
  | { type: 'fence-break'; rect: Rect }
  | { type: 'fence-done' }
  | { type: 'claim'; cells: number; points: number }
  | { type: 'life-lost'; reason: 'fence' | 'time' }
  | { type: 'cleared'; bonus: number }
  | { type: 'over' }

export interface Game {
  readonly w: number
  readonly h: number
  /** OPEN or SOLID per cell, index y * w + x. */
  cells: Uint8Array
  /** Level clock (seconds) when each cell became solid; -1 = from the start. Drives the claim animation. */
  claimedAt: Float64Array
  /** 1 where a fence stands (the boundary and every fence finished since): solid ground that is not claimed paddock. */
  fenced: Uint8Array
  balls: Ball[]
  fence: Fence | null
  level: number
  lives: number
  score: number
  /** Seconds left on this level's clock. */
  timeLeft: number
  /** Seconds played on this level. */
  clock: number
  status: Status
  /** Open cells at the start of a level (the paddock inside the boundary). */
  interior: number
  /** Interior cells now solid. */
  claimed: number
  /** The bonus paid when the last level was cleared. */
  lastBonus: number
  rng: Rng
  /** Fixed-step remainder carried between frames by `advance`. */
  carry: number
  /** Things that happened since the UI last drained them. */
  events: GameEvent[]
}

export interface NewGame {
  seed: number
  w: number
  h: number
  level?: number
  score?: number
}

const EPS = 1e-9
const idx = (g: Game, x: number, y: number): number => y * g.w + x

export function isSolid(g: Game, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return true
  return g.cells[idx(g, x, y)] === SOLID
}

/** Share of the paddock claimed, 0 to 1. */
export const claimedFraction = (g: Game): number => (g.interior === 0 ? 0 : g.claimed / g.interior)

export function createGame(opts: NewGame): Game {
  if (opts.w < 5 || opts.h < 5) throw new Error('The paddock must be at least 5 × 5 cells.')
  const g: Game = {
    w: opts.w,
    h: opts.h,
    cells: new Uint8Array(opts.w * opts.h),
    claimedAt: new Float64Array(opts.w * opts.h),
    fenced: new Uint8Array(opts.w * opts.h),
    balls: [],
    fence: null,
    level: 1,
    lives: 0,
    score: opts.score ?? 0,
    timeLeft: 0,
    clock: 0,
    status: 'playing',
    interior: 0,
    claimed: 0,
    lastBonus: 0,
    rng: createRng(opts.seed),
    carry: 0,
    events: [],
  }
  startLevel(g, opts.level ?? 1)
  return g
}

/** Lay out a fresh paddock and mob for `level`. Score carries over. */
export function startLevel(g: Game, level: number): void {
  g.level = level
  g.lives = livesFor(level)
  g.timeLeft = timeLimit(level)
  g.clock = 0
  g.status = 'playing'
  g.fence = null
  g.carry = 0
  g.lastBonus = 0
  g.events = []
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const edge = x === 0 || y === 0 || x === g.w - 1 || y === g.h - 1
      g.cells[idx(g, x, y)] = edge ? SOLID : OPEN
      g.fenced[idx(g, x, y)] = edge ? 1 : 0
      g.claimedAt[idx(g, x, y)] = -1
    }
  }
  g.interior = (g.w - 2) * (g.h - 2)
  g.claimed = 0
  g.balls = placeBalls(g, ballCount(level), ballSpeed(level))
}

/** Move on to the next level after clearing one. */
export function nextLevel(g: Game): void {
  if (g.status !== 'cleared') return
  startLevel(g, g.level + 1)
}

function placeBalls(g: Game, count: number, speed: number): Ball[] {
  const r = BALL_RADIUS
  const balls: Ball[] = []
  const minGap = 2 * r + 0.6
  for (let i = 0; i < count; i++) {
    let x = 0
    let y = 0
    for (let tries = 0; tries < 200; tries++) {
      x = 1 + r + next(g.rng) * (g.w - 2 - 2 * r)
      y = 1 + r + next(g.rng) * (g.h - 2 - 2 * r)
      if (balls.every((b) => Math.hypot(b.x - x, b.y - y) >= minGap)) break
    }
    const vx = next(g.rng) < 0.5 ? -speed : speed
    const vy = next(g.rng) < 0.5 ? -speed : speed
    balls.push({ x, y, vx, vy })
  }
  return balls
}

/** Does a box of half-width r centred on (x, y) touch any solid cell? */
function boxHitsSolid(g: Game, x: number, y: number, r: number): boolean {
  const x0 = Math.floor(x - r)
  const x1 = Math.floor(x + r - EPS)
  const y0 = Math.floor(y - r)
  const y1 = Math.floor(y + r - EPS)
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      if (isSolid(g, cx, cy)) return true
    }
  }
  return false
}

function boxHitsRect(b: Ball, rect: Rect): boolean {
  const r = BALL_RADIUS
  return b.x - r < rect.x1 && b.x + r > rect.x0 && b.y - r < rect.y1 && b.y + r > rect.y0
}

/** The ground a half covers right now. */
export function halfRect(f: Fence, h: Half): Rect {
  const lo = h.dir < 0 ? h.tip : f.o === 'h' ? f.cx : f.cy
  const hi = h.dir < 0 ? (f.o === 'h' ? f.cx : f.cy) + 1 : h.tip
  return f.o === 'h' ? { x0: lo, x1: hi, y0: f.cy, y1: f.cy + 1 } : { x0: f.cx, x1: f.cx + 1, y0: lo, y1: hi }
}

export type FenceRefusal = 'not-playing' | 'busy' | 'outside' | 'solid' | 'jumbuck'

/**
 * Start a fence on cell (cx, cy). Returns null when it starts, or why not.
 * One fence at a time; never on solid ground or under a jumbuck.
 */
export function startFence(g: Game, cx: number, cy: number, o: Orientation): FenceRefusal | null {
  if (g.status !== 'playing') return 'not-playing'
  if (g.fence) return 'busy'
  if (!Number.isInteger(cx) || !Number.isInteger(cy) || cx < 1 || cy < 1 || cx >= g.w - 1 || cy >= g.h - 1) return 'outside'
  if (isSolid(g, cx, cy)) return 'solid'
  const origin: Rect = { x0: cx, y0: cy, x1: cx + 1, y1: cy + 1 }
  if (g.balls.some((b) => boxHitsRect(b, origin))) return 'jumbuck'

  let lo: number
  let hi: number
  if (o === 'h') {
    lo = cx - 1
    while (!isSolid(g, lo, cy)) lo--
    hi = cx + 1
    while (!isSolid(g, hi, cy)) hi++
  } else {
    lo = cy - 1
    while (!isSolid(g, cx, lo)) lo--
    hi = cy + 1
    while (!isSolid(g, cx, hi)) hi++
  }
  const at = o === 'h' ? cx : cy
  g.fence = {
    o,
    cx,
    cy,
    halves: [
      { dir: -1, tip: at, target: lo + 1, state: 'growing' },
      { dir: 1, tip: at + 1, target: hi, state: 'growing' },
    ],
  }
  g.events.push({ type: 'fence-start' })
  return null
}

/** Advance the game by real seconds (from a frame loop): fixed steps, remainder carried. */
export function advance(g: Game, seconds: number): void {
  // A long stall (a backgrounded tab) must not fast-forward the game.
  g.carry += Math.min(seconds, 0.25)
  while (g.carry >= TICK && g.status === 'playing') {
    tick(g)
    g.carry -= TICK
  }
  if (g.status !== 'playing') g.carry = 0
}

/** One fixed step of the game. */
export function tick(g: Game): void {
  if (g.status !== 'playing') return
  g.clock += TICK
  moveBalls(g)
  if (g.fence) buildFence(g, g.fence)
  if (g.status !== 'playing') return

  g.timeLeft -= TICK
  if (g.timeLeft <= 0) {
    g.timeLeft = 0
    loseLife(g, 'time')
    if (g.status === 'playing') g.timeLeft = timeLimit(g.level)
  }
}

function moveBalls(g: Game): void {
  const r = BALL_RADIUS
  for (const b of g.balls) {
    const nx = b.x + b.vx * TICK
    if (boxHitsSolid(g, nx, b.y, r)) b.vx = -b.vx
    else b.x = nx
    const ny = b.y + b.vy * TICK
    if (boxHitsSolid(g, b.x, ny, r)) b.vy = -b.vy
    else b.y = ny
  }
  // Jumbucks bounce off each other: equal masses, so they swap velocities.
  const min2 = (2 * r) ** 2
  for (let i = 0; i < g.balls.length; i++) {
    for (let j = i + 1; j < g.balls.length; j++) {
      const a = g.balls[i]
      const b = g.balls[j]
      const dx = b.x - a.x
      const dy = b.y - a.y
      if (dx * dx + dy * dy >= min2) continue
      const closing = (b.vx - a.vx) * dx + (b.vy - a.vy) * dy
      if (closing >= 0) continue
      const { vx, vy } = a
      a.vx = b.vx
      a.vy = b.vy
      b.vx = vx
      b.vy = vy
    }
  }
}

function buildFence(g: Game, f: Fence): void {
  const step = FENCE_SPEED * TICK
  for (const h of f.halves) {
    if (h.state !== 'growing') continue
    h.tip = h.dir < 0 ? Math.max(h.target, h.tip - step) : Math.min(h.target, h.tip + step)
  }
  // Settle the whole tick before deciding anything, so the outcome never
  // depends on which half is checked first.
  const knockers = new Set<Ball>()
  const finished: Rect[] = []
  for (const h of f.halves) {
    if (h.state !== 'growing') continue
    const rect = halfRect(f, h)
    const hit = g.balls.find((b) => boxHitsRect(b, rect))
    if (hit) {
      h.state = 'broken'
      bounceOff(hit, rect)
      g.events.push({ type: 'fence-break', rect })
      knockers.add(hit)
    } else if (h.tip === h.target) {
      h.state = 'done'
      finished.push(rect)
    }
  }
  // Finished halves count first: a clear and a knock on the same tick is a
  // clear, as a clear beats the clock running out.
  for (const rect of finished) {
    claimEmptyGround(g, solidify(g, rect))
    if (g.status !== 'playing') return
  }
  // One life per jumbuck that knocked fence down: both halves cover the start
  // cell, so one touch there breaks both but costs one life.
  for (let n = 0; n < knockers.size; n++) {
    loseLife(g, 'fence')
    if (g.status !== 'playing') return
  }
  if (f.halves.every((h) => h.state !== 'growing')) {
    g.fence = null
    g.events.push({ type: 'fence-done' })
  }
}

/** Send a jumbuck away from the fence it just knocked down, along the shallower overlap. */
function bounceOff(b: Ball, rect: Rect): void {
  const r = BALL_RADIUS
  const overlapX = Math.min(b.x + r - rect.x0, rect.x1 - (b.x - r))
  const overlapY = Math.min(b.y + r - rect.y0, rect.y1 - (b.y - r))
  if (overlapX < overlapY) b.vx = b.x < (rect.x0 + rect.x1) / 2 ? -Math.abs(b.vx) : Math.abs(b.vx)
  else b.vy = b.y < (rect.y0 + rect.y1) / 2 ? -Math.abs(b.vy) : Math.abs(b.vy)
}

function setSolid(g: Game, x: number, y: number): boolean {
  const i = idx(g, x, y)
  if (g.cells[i] === SOLID) return false
  g.cells[i] = SOLID
  g.claimedAt[i] = g.clock
  g.claimed++
  return true
}

/** A finished half: its cells become fence. Returns how many were open. */
function solidify(g: Game, rect: Rect): number {
  let n = 0
  for (let y = Math.round(rect.y0); y < Math.round(rect.y1); y++) {
    for (let x = Math.round(rect.x0); x < Math.round(rect.x1); x++) {
      if (setSolid(g, x, y)) n++
      g.fenced[idx(g, x, y)] = 1
    }
  }
  return n
}

/** Every open patch with no jumbuck in it becomes the player's; pays for those and the `fenced` cells. */
function claimEmptyGround(g: Game, fenced: number): void {
  const before = g.claimed
  const seen = new Uint8Array(g.w * g.h)
  const stack: number[] = []
  const r = BALL_RADIUS
  for (const b of g.balls) {
    for (let y = Math.floor(b.y - r); y <= Math.floor(b.y + r - EPS); y++) {
      for (let x = Math.floor(b.x - r); x <= Math.floor(b.x + r - EPS); x++) {
        const i = idx(g, x, y)
        if (!isSolid(g, x, y) && !seen[i]) {
          seen[i] = 1
          stack.push(i)
        }
      }
    }
  }
  while (stack.length > 0) {
    const i = stack.pop()!
    const x = i % g.w
    const y = (i - x) / g.w
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
      const j = idx(g, nx, ny)
      if (!isSolid(g, nx, ny) && !seen[j]) {
        seen[j] = 1
        stack.push(j)
      }
    }
  }
  // Cells under a fence half that is still growing stay open: it isn't built yet.
  for (let y = 1; y < g.h - 1; y++) {
    for (let x = 1; x < g.w - 1; x++) {
      const i = idx(g, x, y)
      if (!seen[i] && g.cells[i] === OPEN && !underGrowingFence(g, x, y)) setSolid(g, x, y)
    }
  }
  const cells = g.claimed - before + fenced
  const points = cells * cellPoints(g.level)
  g.score += points
  g.events.push({ type: 'claim', cells, points })
  checkCleared(g)
}

function underGrowingFence(g: Game, x: number, y: number): boolean {
  const f = g.fence
  if (!f) return false
  for (const h of f.halves) {
    if (h.state !== 'growing') continue
    const rect = halfRect(f, h)
    if (x + 1 > rect.x0 && x < rect.x1 && y + 1 > rect.y0 && y < rect.y1) return true
  }
  return false
}

function checkCleared(g: Game): void {
  if (claimedFraction(g) < CLEAR_FRACTION) return
  g.status = 'cleared'
  g.fence = null
  const bonus = clearBonus(g.level, g.lives, g.timeLeft, claimedFraction(g))
  g.lastBonus = bonus
  g.score += bonus
  g.events.push({ type: 'cleared', bonus })
}

function loseLife(g: Game, reason: 'fence' | 'time'): void {
  g.lives = Math.max(0, g.lives - 1)
  g.events.push({ type: 'life-lost', reason })
  if (g.lives === 0) {
    g.status = 'over'
    g.fence = null
    g.events.push({ type: 'over' })
  }
}

export type Turn = 'cw' | 'ccw'

/** A rectangle turned a quarter clockwise inside a paddock `h` cells tall. */
const turnRect = (r: Rect, h: number): Rect => ({ x0: h - r.y1, x1: h - r.y0, y0: r.x0, y1: r.x1 })

/** The game turned a quarter clockwise: the paddock's top edge becomes its right edge. */
function turnCw(g: Game): Game {
  const { w, h } = g
  // Cell (x, y) goes to (h - 1 - y, x) in a paddock h wide and w tall;
  // a point (x, y) goes to (h - y, x), and a velocity (vx, vy) to (-vy, vx).
  const cells = new Uint8Array(w * h)
  const claimedAt = new Float64Array(w * h)
  const fenced = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const from = y * w + x
      const to = x * h + (h - 1 - y)
      cells[to] = g.cells[from]
      claimedAt[to] = g.claimedAt[from]
      fenced[to] = g.fenced[from]
    }
  }
  let fence: Fence | null = null
  if (g.fence) {
    const f = g.fence
    // An across fence (along x) runs down the turned paddock with its halves
    // as they were; a down fence (along y) runs across it, measured from the
    // other end, so each half's direction flips.
    const halves = f.halves.map((half): Half =>
      f.o === 'h'
        ? { ...half }
        : { dir: half.dir === 1 ? -1 : 1, tip: h - half.tip, target: h - half.target, state: half.state },
    )
    halves.sort((a, b) => a.dir - b.dir)
    fence = { o: f.o === 'h' ? 'v' : 'h', cx: h - 1 - f.cy, cy: f.cx, halves: [halves[0], halves[1]] }
  }
  return {
    ...g,
    w: h,
    h: w,
    cells,
    claimedAt,
    fenced,
    balls: g.balls.map((b) => ({ x: h - b.y, y: b.x, vx: -b.vy, vy: b.vx })),
    fence,
    rng: { ...g.rng },
    events: g.events.map((e) => (e.type === 'fence-break' ? { ...e, rect: turnRect(e.rect, h) } : e)),
  }
}

/**
 * The same game turned a quarter (the phone turned between portrait and
 * landscape): every cell, jumbuck and the fence going up, so play carries on
 * in a paddock that suits the screen. Returns a new game; the old one is left
 * as it was.
 */
export function rotateGame(g: Game, turn: Turn): Game {
  const once = turnCw(g)
  return turn === 'cw' ? once : turnCw(turnCw(once))
}

/** Take the events since the last call. */
export function drainEvents(g: Game): GameEvent[] {
  const out = g.events
  g.events = []
  return out
}
