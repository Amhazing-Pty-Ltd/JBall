// Draws a game onto a canvas. The paddock (grass, claimed ground, fences) is
// drawn into an offscreen layer only when it changes; each frame blits it and
// draws the moving parts over it: claims fading in, the fence going up with a
// kelpie running each end out, knocked-down fences, the mob and the aiming
// preview.
//
// Every fence looks like the boundary: a brown track with rails along it and
// posts. A fence going up is drawn the same way, so finishing it changes
// nothing but the ground it claims.

import { BALL_RADIUS } from '../../engine/rules'
import { halfRect, isSolid, type Fence, type Game, type Half, type Orientation, type Rect } from '../../engine/engine'
import type { Layout } from './layout'
import { COLOURS, kelpieSprite, sheepSprite } from './sprites'

export type { Layout } from './layout'

export interface Overlay {
  /** The cell under the mouse or keyboard cursor, for the aiming preview. */
  cursor: { cx: number; cy: number } | null
  orientation: Orientation
  /** Show the preview (only when a fence could start). */
  preview: boolean
  /** Dim the paddock (menu and dialogs). */
  dim: boolean
}

interface Burst {
  rect: Rect
  at: number
}

const CLAIM_FADE = 0.45
const ids = new WeakMap<Game, number>()
let nextId = 1
const gameId = (g: Game): number => {
  let id = ids.get(g)
  if (id === undefined) ids.set(g, (id = nextId++))
  return id
}
const BURST_TIME = 0.6
/** The kelpie's size in cells, and how far ahead of the fence's end its middle runs. */
const DOG_CELLS = 1.8
const DOG_LEAD = 0.62
/** Strides a second. */
const DOG_STRIDE = 12

/** Rail thickness and post size for cells `s` pixels across: the same for the layer and the fence going up. */
const railOf = (s: number) => Math.max(2, s * 0.17)
const postOf = (s: number) => Math.max(3, s * 0.27)
const trackAt = (x: number, y: number) => ((x + y) % 2 ? COLOURS.track : COLOURS.trackDark)

export class Renderer {
  private layer = document.createElement('canvas')
  private layerKey = ''
  private shown: Uint8Array | null = null
  private shownFor: { game: Game | null; level: number } = { game: null, level: 0 }
  private appear = new Map<number, number>()
  private bursts: Burst[] = []
  private angles: number[] = []
  private refusal: { cx: number; cy: number; at: number } | null = null

  /** A fence was knocked down: splinters at `rect`. */
  burst(rect: Rect, now: number): void {
    this.bursts.push({ rect, at: now })
  }

  /** A fence could not start on this cell: flash it. */
  refuse(cx: number, cy: number, now: number): void {
    this.refusal = { cx, cy, at: now }
  }

  draw(ctx: CanvasRenderingContext2D, g: Game, L: Layout, dpr: number, now: number, ov: Overlay): void {
    const { s, ox, oy } = L
    const cssW = ctx.canvas.width / dpr
    const cssH = ctx.canvas.height / dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cssW, cssH)

    this.trackClaims(g, now)
    this.paintLayer(g, L, dpr)
    ctx.drawImage(this.layer, 0, 0, this.layer.width, this.layer.height, ox, oy, s * g.w, s * g.h)

    // Newly claimed ground: grass fading out over the hay.
    for (const [i, at] of this.appear) {
      const t = (now - at) / CLAIM_FADE
      if (t >= 1) {
        this.appear.delete(i)
        continue
      }
      if (g.fenced[i]) continue
      const x = i % g.w
      const y = (i - x) / g.w
      ctx.globalAlpha = 1 - t
      ctx.fillStyle = (x + y) % 2 ? COLOURS.grassA : COLOURS.grassB
      ctx.fillRect(ox + x * s, oy + y * s, s, s)
    }
    ctx.globalAlpha = 1

    if (ov.preview && ov.cursor) this.drawPreview(ctx, g, L, ov.cursor.cx, ov.cursor.cy, ov.orientation)
    const f = g.fence
    if (f) for (const h of f.halves) if (h.state === 'growing') this.drawBuilding(ctx, L, f, h)
    this.drawBursts(ctx, L, now)
    this.drawRefusal(ctx, L, now)
    this.drawMob(ctx, g, L, dpr, now)
    if (f) for (const h of f.halves) if (h.state === 'growing') this.drawKelpie(ctx, L, dpr, now, f, h)

    if (ov.dim) {
      ctx.fillStyle = 'rgba(10, 20, 8, 0.45)'
      ctx.fillRect(0, 0, cssW, cssH)
    }
  }

  /** Notice cells that turned solid since last frame, so they can fade in. */
  private trackClaims(g: Game, now: number): void {
    if (!this.shown || this.shownFor.game !== g || this.shownFor.level !== g.level || this.shown.length !== g.cells.length) {
      this.shown = g.cells.slice()
      this.shownFor = { game: g, level: g.level }
      this.appear.clear()
      this.bursts = []
      this.angles = []
      return
    }
    for (let i = 0; i < g.cells.length; i++) {
      if (g.cells[i] !== this.shown[i]) {
        if (g.cells[i]) this.appear.set(i, now)
        this.shown[i] = g.cells[i]
      }
    }
  }

  private paintLayer(g: Game, L: Layout, dpr: number): void {
    const px = L.s * dpr
    const key = `${gameId(g)}:${g.w}x${g.h}:${px}:${g.level}:${g.claimed}`
    if (key === this.layerKey) return
    this.layerKey = key
    const c = this.layer
    c.width = Math.max(1, Math.round(px * g.w))
    c.height = Math.max(1, Math.round(px * g.h))
    const ctx = c.getContext('2d')!
    const s = px
    const fenceAt = (x: number, y: number) => g.fenced[y * g.w + x] === 1

    for (let y = 0; y < g.h; y++) {
      for (let x = 0; x < g.w; x++) {
        if (fenceAt(x, y)) ctx.fillStyle = trackAt(x, y)
        else if (isSolid(g, x, y)) ctx.fillStyle = (x + 2 * y) % 3 === 0 ? COLOURS.hayStripe : COLOURS.hay
        else ctx.fillStyle = (x + y) % 2 ? COLOURS.grassA : COLOURS.grassB
        ctx.fillRect(Math.floor(x * s), Math.floor(y * s), Math.ceil(s) + 1, Math.ceil(s) + 1)
      }
    }

    // A rail wherever fence meets anything that isn't fence, so fences stay
    // fences through claimed ground; and a post at every other corner.
    const t = railOf(s)
    const posts = new Set<number>()
    const rail = (x0: number, y0: number, x1: number, y1: number) => {
      railLine(ctx, s, t, x0, y0, x1, y1)
      for (const [cx, cy] of [[x0, y0], [x1, y1]] as const) if ((cx + cy) % 2 === 0) posts.add(cy * (g.w + 1) + cx)
    }
    const differ = (ax: number, ay: number, bx: number, by: number) =>
      fenceAt(ax, ay) !== fenceAt(bx, by) || isSolid(g, ax, ay) !== isSolid(g, bx, by)
    for (let y = 0; y < g.h; y++) {
      for (let x = 0; x < g.w; x++) {
        if (x + 1 < g.w && differ(x, y, x + 1, y)) rail(x + 1, y, x + 1, y + 1)
        if (y + 1 < g.h && differ(x, y, x, y + 1)) rail(x, y + 1, x + 1, y + 1)
      }
    }
    const p = postOf(s)
    ctx.fillStyle = COLOURS.post
    for (const k of posts) {
      const cx = k % (g.w + 1)
      const cy = (k - cx) / (g.w + 1)
      ctx.fillRect(cx * s - p / 2, cy * s - p / 2, p, p)
    }
  }

  /** Where a fence would go from the cursor: a faint fence, and the start cell ringed in yellow. */
  private drawPreview(ctx: CanvasRenderingContext2D, g: Game, L: Layout, cx: number, cy: number, o: Orientation): void {
    if (cx < 1 || cy < 1 || cx >= g.w - 1 || cy >= g.h - 1 || isSolid(g, cx, cy)) return
    const { s, ox, oy } = L
    let lo = (o === 'h' ? cx : cy) - 1
    let hi = (o === 'h' ? cx : cy) + 1
    const solidOn = (a: number) => (o === 'h' ? isSolid(g, a, cy) : isSolid(g, cx, a))
    while (!solidOn(lo)) lo--
    while (!solidOn(hi)) hi++
    const rect: Rect = o === 'h' ? { x0: lo + 1, x1: hi, y0: cy, y1: cy + 1 } : { x0: cx, x1: cx + 1, y0: lo + 1, y1: hi }
    ctx.save()
    ctx.globalAlpha = 0.4
    ctx.translate(ox, oy)
    fencePiece(ctx, s, rect, o, false)
    ctx.restore()
    ctx.strokeStyle = COLOURS.aimEdge
    ctx.lineWidth = Math.max(3, s * 0.16)
    ctx.strokeRect(ox + cx * s + 1, oy + cy * s + 1, s - 2, s - 2)
    ctx.strokeStyle = COLOURS.aim
    ctx.lineWidth = Math.max(1.5, s * 0.08)
    ctx.strokeRect(ox + cx * s + 1, oy + cy * s + 1, s - 2, s - 2)
  }

  /** A half going up: fence, the same as the boundary, as far as its end has got. */
  private drawBuilding(ctx: CanvasRenderingContext2D, L: Layout, f: Fence, h: Half): void {
    ctx.save()
    ctx.translate(L.ox, L.oy)
    fencePiece(ctx, L.s, halfRect(f, h), f.o, true)
    ctx.restore()
  }

  /** The kelpie pulling a half's end out: just ahead of it, running the way it grows. */
  private drawKelpie(ctx: CanvasRenderingContext2D, L: Layout, dpr: number, now: number, f: Fence, h: Half): void {
    const { s, ox, oy } = L
    const along = h.tip + h.dir * DOG_LEAD
    const x = ox + (f.o === 'h' ? along : f.cx + 0.5) * s
    const y = oy + (f.o === 'h' ? f.cy + 0.5 : along) * s
    const angle = f.o === 'h' ? (h.dir > 0 ? 0 : Math.PI) : h.dir > 0 ? Math.PI / 2 : -Math.PI / 2
    const size = s * DOG_CELLS
    const stride = Math.floor(now * DOG_STRIDE) % 2 === 0 ? 0 : 1
    ctx.fillStyle = COLOURS.shadow
    ctx.beginPath()
    ctx.ellipse(x + s * 0.06, y + s * 0.1, size * 0.42 * (f.o === 'h' ? 1 : 0.4), size * 0.42 * (f.o === 'h' ? 0.4 : 1), 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.drawImage(kelpieSprite(size * dpr, stride), -size / 2, -size / 2, size, size)
    ctx.restore()
  }

  private drawBursts(ctx: CanvasRenderingContext2D, L: Layout, now: number): void {
    const { s, ox, oy } = L
    this.bursts = this.bursts.filter((b) => now - b.at < BURST_TIME)
    for (const b of this.bursts) {
      const t = (now - b.at) / BURST_TIME
      const len = Math.max(b.rect.x1 - b.rect.x0, b.rect.y1 - b.rect.y0)
      const n = Math.min(24, Math.max(6, Math.round(len * 2)))
      ctx.globalAlpha = 1 - t
      for (let i = 0; i < n; i++) {
        const along = (i + 0.5) / n
        const cx = ox + (b.rect.x0 + (b.rect.x1 - b.rect.x0) * along) * s
        const cy = oy + (b.rect.y0 + (b.rect.y1 - b.rect.y0) * along) * s
        const a = i * 2.39996
        const d = t * s * (0.8 + (i % 3) * 0.4)
        ctx.fillStyle = i % 3 === 0 ? COLOURS.post : i % 3 === 1 ? COLOURS.rail : COLOURS.railLight
        ctx.save()
        ctx.translate(cx + Math.cos(a) * d, cy + Math.sin(a) * d)
        ctx.rotate(a + t * 6)
        ctx.fillRect(-s * 0.2, -s * 0.07, s * 0.4, s * 0.14)
        ctx.restore()
      }
    }
    ctx.globalAlpha = 1
  }

  private drawRefusal(ctx: CanvasRenderingContext2D, L: Layout, now: number): void {
    const r = this.refusal
    if (!r) return
    const t = (now - r.at) / 0.5
    if (t >= 1) {
      this.refusal = null
      return
    }
    const { s, ox, oy } = L
    ctx.globalAlpha = 1 - t
    ctx.strokeStyle = COLOURS.refuse
    ctx.lineWidth = Math.max(2, s * 0.12)
    ctx.strokeRect(ox + r.cx * s + 2, oy + r.cy * s + 2, s - 4, s - 4)
    ctx.globalAlpha = 1
  }

  private drawMob(ctx: CanvasRenderingContext2D, g: Game, L: Layout, dpr: number, now: number): void {
    const { s, ox, oy } = L
    // Sized so the wool matches the collision box (BALL_RADIUS); the head pokes out front.
    const size = s * 1.25
    const sprite = sheepSprite(size * dpr)
    for (let i = 0; i < g.balls.length; i++) {
      const b = g.balls[i]
      const target = Math.atan2(b.vy, b.vx)
      let a = this.angles[i] ?? target
      let d = target - a
      while (d > Math.PI) d -= 2 * Math.PI
      while (d < -Math.PI) d += 2 * Math.PI
      a += d * 0.25
      this.angles[i] = a
      const x = ox + b.x * s
      const y = oy + b.y * s
      const bob = 1 + 0.04 * Math.sin(now * 14 + i * 1.7)
      ctx.fillStyle = COLOURS.shadow
      ctx.beginPath()
      ctx.ellipse(x + s * 0.08, y + s * 0.12, BALL_RADIUS * s * 1.15, BALL_RADIUS * s * 0.95, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(a)
      ctx.scale(bob, bob)
      ctx.drawImage(sprite, -size / 2, -size / 2, size, size)
      ctx.restore()
    }
  }
}

/** A rail from (x0, y0) to (x1, y1) in cells, on a grid of `s`-pixel cells: timber with a lighter top edge. */
function railLine(ctx: CanvasRenderingContext2D, s: number, t: number, x0: number, y0: number, x1: number, y1: number): void {
  ctx.fillStyle = COLOURS.rail
  if (y0 === y1) ctx.fillRect(x0 * s, y0 * s - t / 2, (x1 - x0) * s, t)
  else ctx.fillRect(x0 * s - t / 2, y0 * s, t, (y1 - y0) * s)
  ctx.fillStyle = COLOURS.railLight
  if (y0 === y1) ctx.fillRect(x0 * s, y0 * s - t / 2, (x1 - x0) * s, Math.max(1, t * 0.3))
  else ctx.fillRect(x0 * s - t / 2, y0 * s, Math.max(1, t * 0.3), (y1 - y0) * s)
}

/**
 * A stretch of fence covering `rect` (in cells, one cell wide), drawn as the
 * boundary is: chequered track, a rail down each long side, and a post at
 * every other corner (the same corners the finished fence will have).
 */
function fencePiece(ctx: CanvasRenderingContext2D, s: number, rect: Rect, o: Orientation, posts: boolean): void {
  const across = o === 'h'
  const row = across ? rect.y0 : rect.x0
  const lo = across ? rect.x0 : rect.y0
  const hi = across ? rect.x1 : rect.y1
  ctx.save()
  ctx.beginPath()
  ctx.rect(rect.x0 * s, rect.y0 * s, (rect.x1 - rect.x0) * s, (rect.y1 - rect.y0) * s)
  ctx.clip()
  for (let k = Math.floor(lo); k < Math.ceil(hi); k++) {
    ctx.fillStyle = trackAt(k, row)
    if (across) ctx.fillRect(k * s, row * s, s + 0.5, s)
    else ctx.fillRect(row * s, k * s, s, s + 0.5)
  }
  ctx.restore()
  const t = railOf(s)
  if (across) {
    railLine(ctx, s, t, lo, row, hi, row)
    railLine(ctx, s, t, lo, row + 1, hi, row + 1)
  } else {
    railLine(ctx, s, t, row, lo, row, hi)
    railLine(ctx, s, t, row + 1, lo, row + 1, hi)
  }
  if (!posts) return
  const p = postOf(s)
  ctx.fillStyle = COLOURS.post
  for (let k = Math.ceil(lo); k <= Math.floor(hi); k++) {
    for (const side of [row, row + 1]) {
      if ((k + side) % 2 !== 0) continue
      const [cx, cy] = across ? [k, side] : [side, k]
      ctx.fillRect(cx * s - p / 2, cy * s - p / 2, p, p)
    }
  }
}
