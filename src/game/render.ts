// Draws a game onto a canvas. The paddock (grass, claimed ground, finished
// fences) is drawn into an offscreen layer only when it changes; each frame
// blits it and draws the moving parts over it: claims fading in, the fence
// going up, knocked-down fences, the mob and the aiming preview.

import { BALL_RADIUS } from '../../engine/rules'
import { halfRect, isSolid, type Game, type Orientation, type Rect } from '../../engine/engine'
import { COLOURS, sheepSprite } from './sprites'

export interface Layout {
  /** Cell size in CSS pixels. */
  s: number
  /** Top-left of the paddock in CSS pixels. */
  ox: number
  oy: number
}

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

export function layoutFor(cssW: number, cssH: number, w: number, h: number): Layout {
  const pad = 6
  let s = Math.min((cssW - 2 * pad) / w, (cssH - 2 * pad) / h)
  if (s >= 12) s = Math.floor(s)
  s = Math.max(4, s)
  return { s, ox: Math.round((cssW - s * w) / 2), oy: Math.round((cssH - s * h) / 2) }
}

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
      const x = i % g.w
      const y = (i - x) / g.w
      ctx.globalAlpha = 1 - t
      ctx.fillStyle = (x + y) % 2 ? COLOURS.grassA : COLOURS.grassB
      ctx.fillRect(ox + x * s, oy + y * s, s, s)
    }
    ctx.globalAlpha = 1

    if (ov.preview && ov.cursor) this.drawPreview(ctx, g, L, ov.cursor.cx, ov.cursor.cy, ov.orientation)
    if (g.fence) {
      for (const h of g.fence.halves) if (h.state === 'growing') this.drawBuilding(ctx, L, halfRect(g.fence, h), g.fence.o)
    }
    this.drawBursts(ctx, L, now)
    this.drawRefusal(ctx, L, now)
    this.drawMob(ctx, g, L, dpr, now)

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

    for (let y = 0; y < g.h; y++) {
      for (let x = 0; x < g.w; x++) {
        const edge = x === 0 || y === 0 || x === g.w - 1 || y === g.h - 1
        if (edge) ctx.fillStyle = (x + y) % 2 ? COLOURS.track : COLOURS.trackDark
        else if (isSolid(g, x, y)) ctx.fillStyle = (x + 2 * y) % 3 === 0 ? COLOURS.hayStripe : COLOURS.hay
        else ctx.fillStyle = (x + y) % 2 ? COLOURS.grassA : COLOURS.grassB
        ctx.fillRect(Math.floor(x * s), Math.floor(y * s), Math.ceil(s) + 1, Math.ceil(s) + 1)
      }
    }

    // Rails wherever solid ground meets open paddock, with a post every other corner.
    const t = Math.max(2, s * 0.17)
    const p = Math.max(3, s * 0.27)
    const posts: Array<[number, number]> = []
    const rail = (x0: number, y0: number, x1: number, y1: number) => {
      ctx.fillStyle = COLOURS.rail
      if (y0 === y1) ctx.fillRect(x0 * s, y0 * s - t / 2, (x1 - x0) * s, t)
      else ctx.fillRect(x0 * s - t / 2, y0 * s, t, (y1 - y0) * s)
      ctx.fillStyle = COLOURS.railLight
      if (y0 === y1) ctx.fillRect(x0 * s, y0 * s - t / 2, (x1 - x0) * s, Math.max(1, t * 0.3))
      else ctx.fillRect(x0 * s - t / 2, y0 * s, Math.max(1, t * 0.3), (y1 - y0) * s)
      for (const [cx, cy] of [[x0, y0], [x1, y1]] as const) if ((cx + cy) % 2 === 0) posts.push([cx, cy])
    }
    for (let y = 0; y < g.h; y++) {
      for (let x = 0; x < g.w; x++) {
        if (!isSolid(g, x, y)) continue
        if (!isSolid(g, x + 1, y)) rail(x + 1, y, x + 1, y + 1)
        if (!isSolid(g, x - 1, y)) rail(x, y, x, y + 1)
        if (!isSolid(g, x, y + 1)) rail(x, y + 1, x + 1, y + 1)
        if (!isSolid(g, x, y - 1)) rail(x, y, x + 1, y)
      }
    }
    ctx.fillStyle = COLOURS.post
    for (const [cx, cy] of posts) ctx.fillRect(cx * s - p / 2, cy * s - p / 2, p, p)
  }

  private drawPreview(ctx: CanvasRenderingContext2D, g: Game, L: Layout, cx: number, cy: number, o: Orientation): void {
    if (cx < 1 || cy < 1 || cx >= g.w - 1 || cy >= g.h - 1 || isSolid(g, cx, cy)) return
    const { s, ox, oy } = L
    let lo = (o === 'h' ? cx : cy) - 1
    let hi = (o === 'h' ? cx : cy) + 1
    const solidOn = (a: number) => (o === 'h' ? isSolid(g, a, cy) : isSolid(g, cx, a))
    while (!solidOn(lo)) lo--
    while (!solidOn(hi)) hi++
    const band = s * 0.34
    ctx.fillStyle = COLOURS.preview
    if (o === 'h') ctx.fillRect(ox + (lo + 1) * s, oy + (cy + 0.5) * s - band / 2, (hi - lo - 1) * s, band)
    else ctx.fillRect(ox + (cx + 0.5) * s - band / 2, oy + (lo + 1) * s, band, (hi - lo - 1) * s)
    ctx.strokeStyle = COLOURS.previewEdge
    ctx.lineWidth = Math.max(1.5, s * 0.08)
    ctx.strokeRect(ox + cx * s + 1, oy + cy * s + 1, s - 2, s - 2)
  }

  private drawBuilding(ctx: CanvasRenderingContext2D, L: Layout, r: Rect, o: Orientation): void {
    const { s, ox, oy } = L
    const band = Math.max(3, s * 0.32)
    let x = ox + r.x0 * s
    let y = oy + r.y0 * s
    let w = (r.x1 - r.x0) * s
    let h = (r.y1 - r.y0) * s
    if (o === 'h') {
      y += (s - band) / 2
      h = band
    } else {
      x += (s - band) / 2
      w = band
    }
    ctx.fillStyle = COLOURS.buildEdge
    ctx.fillRect(x - 1.5, y - 1.5, w + 3, h + 3)
    ctx.fillStyle = COLOURS.build
    ctx.fillRect(x, y, w, h)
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
        ctx.fillStyle = i % 2 ? COLOURS.build : COLOURS.railLight
        ctx.save()
        ctx.translate(cx + Math.cos(a) * d, cy + Math.sin(a) * d)
        ctx.rotate(a + t * 6)
        ctx.fillRect(-s * 0.18, -s * 0.06, s * 0.36, s * 0.12)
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
