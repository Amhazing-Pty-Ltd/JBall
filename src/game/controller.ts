// The frame loop and the player's hands. Owns the engine game, the canvas and
// the input; React only hears about it through `onHud` (when a number on the
// HUD changes) and `onEvent` (cleared, over, a life lost). Nothing here
// re-renders React per frame.

import { advance, createGame, drainEvents, nextLevel, startFence, type Game, type GameEvent, type Orientation } from '../../engine/engine'
import { botTurn } from '../../engine/bot'
import { createRng, type Rng } from '../../engine/rng'
import { fieldFor } from '../../engine/rules'
import { Renderer, layoutFor, type Layout } from './render'

export type Mode = 'attract' | 'play'

export interface Hud {
  level: number
  lives: number
  /** Whole per cent of the paddock claimed. */
  claimed: number
  /** Whole seconds left. */
  time: number
  score: number
  orientation: Orientation
}

export interface ControllerEvents {
  onHud(hud: Hud): void
  onEvent(e: GameEvent): void
  onPauseRequest(): void
}

/** Drag at least this far (CSS px) and the drag's direction sets the fence's. */
const SWIPE_PX = 20
const ATTRACT_LEVEL = 3

const randomSeed = (): number => (crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff) || 1

export class GameController {
  readonly renderer = new Renderer()
  private ctx: CanvasRenderingContext2D
  private game: Game
  private mode: Mode = 'attract'
  private paused = false
  private orientation: Orientation = 'v'
  private cursor: { cx: number; cy: number } | null = null
  private down: { id: number; x: number; y: number; cx: number; cy: number; touch: boolean } | null = null
  private dragO: Orientation | null = null
  private layout: Layout = { s: 10, ox: 0, oy: 0 }
  private dpr = 1
  private raf = 0
  private last = 0
  private botRng: Rng = createRng(1)
  private botClock = 0
  private attractRestartAt = 0
  private lastHud = ''
  /** A new game waits for the next frame, so the HUD has mounted and the paddock's shape fits what is left. */
  private pendingNew = false
  private resize: ResizeObserver
  private unlisten: Array<() => void> = []

  constructor(private canvas: HTMLCanvasElement, private on: ControllerEvents) {
    this.ctx = canvas.getContext('2d')!
    this.game = this.freshGame(ATTRACT_LEVEL)
    this.resize = new ResizeObserver(() => this.fit())
    this.resize.observe(canvas)
    this.fit()
    this.listen()
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.frame)
  }

  destroy(): void {
    cancelAnimationFrame(this.raf)
    this.resize.disconnect()
    for (const off of this.unlisten) off()
  }

  /** The menu's background: the bot plays a level behind the dimmed paddock. */
  toAttract(): void {
    this.mode = 'attract'
    this.pendingNew = false
    this.paused = false
    this.game = this.freshGame(ATTRACT_LEVEL)
    this.botRng = createRng(randomSeed())
    this.cursor = null
    this.emitHud(true)
  }

  newGame(): void {
    this.mode = 'play'
    this.attractRestartAt = 0
    this.paused = false
    this.cursor = null
    this.pendingNew = true
  }

  nextLevel(): void {
    nextLevel(this.game)
    this.paused = false
    this.emitHud(true)
  }

  setPaused(paused: boolean): void {
    this.paused = paused
    this.down = null
    this.dragO = null
  }

  toggleOrientation(): void {
    this.setOrientation(this.orientation === 'h' ? 'v' : 'h')
  }

  setOrientation(o: Orientation): void {
    this.orientation = o
    this.emitHud()
  }

  /** For the browser drive and debugging: the live engine state. */
  get state(): Game {
    return this.game
  }

  /** For the browser drive: the paddock's layout in CSS pixels. */
  get geometry(): Layout & { w: number; h: number } {
    return { ...this.layout, w: this.game.w, h: this.game.h }
  }

  private freshGame(level: number): Game {
    const r = this.canvas.getBoundingClientRect()
    const field = fieldFor(r.width > 0 && r.height > 0 ? r.width / r.height : 1.5)
    return createGame({ seed: randomSeed(), w: field.w, h: field.h, level })
  }

  private get inputOn(): boolean {
    return this.mode === 'play' && !this.paused && !this.pendingNew && this.game.status === 'playing'
  }

  private fit(): void {
    const r = this.canvas.getBoundingClientRect()
    this.dpr = Math.min(3, window.devicePixelRatio || 1)
    const w = Math.max(1, Math.round(r.width * this.dpr))
    const h = Math.max(1, Math.round(r.height * this.dpr))
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    this.layout = layoutFor(r.width, r.height, this.game.w, this.game.h)
  }

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame)
    if (this.pendingNew) {
      this.pendingNew = false
      this.game = this.freshGame(1)
      this.emitHud(true)
    }
    const dt = (now - this.last) / 1000
    this.last = now
    const g = this.game
    if (!this.paused) {
      if (this.mode === 'attract' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
        // The menu's background game stands still for people who asked for less motion.
      } else if (this.mode === 'attract') {
        this.botClock += dt
        if (this.botClock >= 0.2) {
          this.botClock = 0
          botTurn(g, this.botRng)
        }
        if (g.status !== 'playing') {
          if (!this.attractRestartAt) this.attractRestartAt = now + 1500
          else if (now >= this.attractRestartAt) {
            this.attractRestartAt = 0
            this.toAttract()
          }
        }
        advance(this.game, dt)
      } else {
        advance(this.game, dt)
      }
    }
    for (const e of drainEvents(this.game)) {
      if (e.type === 'fence-break') this.renderer.burst(e.rect, now / 1000)
      if (this.mode === 'play') this.on.onEvent(e)
    }
    this.layout = layoutFor(this.canvas.width / this.dpr, this.canvas.height / this.dpr, this.game.w, this.game.h)
    const previewO = this.dragO ?? this.orientation
    this.renderer.draw(this.ctx, this.game, this.layout, this.dpr, now / 1000, {
      cursor: this.cursor,
      orientation: previewO,
      preview: this.inputOn && !this.game.fence,
      dim: this.mode === 'attract' || this.paused || this.game.status !== 'playing',
    })
    if (this.mode === 'play') this.emitHud()
  }

  private emitHud(force = false): void {
    const g = this.game
    const hud: Hud = {
      level: g.level,
      lives: g.lives,
      claimed: Math.floor((g.claimed / g.interior) * 100),
      time: Math.ceil(g.timeLeft),
      score: g.score,
      orientation: this.orientation,
    }
    const key = JSON.stringify(hud)
    if (!force && key === this.lastHud) return
    this.lastHud = key
    this.on.onHud(hud)
  }

  private cellAt(clientX: number, clientY: number): { cx: number; cy: number; x: number; y: number } {
    const r = this.canvas.getBoundingClientRect()
    const x = clientX - r.left
    const y = clientY - r.top
    const { s, ox, oy } = this.layout
    return { cx: Math.floor((x - ox) / s), cy: Math.floor((y - oy) / s), x, y }
  }

  /** Start a fence where the player asked; flash the cell if it can't go there. */
  build(cx: number, cy: number, o: Orientation): void {
    if (!this.inputOn) return
    const why = startFence(this.game, cx, cy, o)
    if (why && why !== 'outside' && why !== 'not-playing') this.renderer.refuse(cx, cy, performance.now() / 1000)
  }

  private listen(): void {
    const c = this.canvas
    const add = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(type, fn as EventListener)
      this.unlisten.push(() => el.removeEventListener(type, fn as EventListener))
    }

    add(c, 'pointerdown', (e) => {
      if (!this.inputOn || e.button !== 0) return
      const at = this.cellAt(e.clientX, e.clientY)
      this.down = { id: e.pointerId, x: at.x, y: at.y, cx: at.cx, cy: at.cy, touch: e.pointerType !== 'mouse' }
      this.dragO = null
      this.cursor = { cx: at.cx, cy: at.cy }
      c.setPointerCapture(e.pointerId)
    })
    add(c, 'pointermove', (e) => {
      const at = this.cellAt(e.clientX, e.clientY)
      if (this.down && this.down.id === e.pointerId) {
        const dx = at.x - this.down.x
        const dy = at.y - this.down.y
        this.dragO = Math.hypot(dx, dy) >= SWIPE_PX ? (Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v') : null
        return
      }
      if (e.pointerType === 'mouse') this.cursor = { cx: at.cx, cy: at.cy }
    })
    add(c, 'pointerup', (e) => {
      const d = this.down
      if (!d || d.id !== e.pointerId) return
      this.down = null
      const o = this.dragO ?? this.orientation
      if (this.dragO) this.setOrientation(this.dragO)
      this.dragO = null
      if (d.touch) this.cursor = null
      this.build(d.cx, d.cy, o)
    })
    add(c, 'pointercancel', () => {
      this.down = null
      this.dragO = null
    })
    add(c, 'pointerleave', (e) => {
      if (e.pointerType === 'mouse' && !this.down) this.cursor = null
    })
    add(c, 'contextmenu', (e) => {
      e.preventDefault()
      if (this.inputOn) this.toggleOrientation()
    })
    add(window, 'keydown', (e) => {
      if (this.mode !== 'play') return
      const target = e.target as HTMLElement | null
      if (target && target.closest('[role="dialog"], input, textarea, select')) return
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (!this.paused && this.game.status === 'playing') {
          e.preventDefault()
          this.on.onPauseRequest()
        }
        return
      }
      if (!this.inputOn) return
      const g = this.game
      const move: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
      if (e.key === ' ' || e.key === 'r' || e.key === 'R') {
        e.preventDefault()
        this.toggleOrientation()
      } else if (e.key in move) {
        e.preventDefault()
        const [dx, dy] = move[e.key]
        const cur = this.cursor ?? { cx: Math.floor(g.w / 2), cy: Math.floor(g.h / 2) }
        this.cursor = {
          cx: Math.min(g.w - 2, Math.max(1, cur.cx + dx)),
          cy: Math.min(g.h - 2, Math.max(1, cur.cy + dy)),
        }
      } else if (e.key === 'Enter' && this.cursor) {
        e.preventDefault()
        this.build(this.cursor.cx, this.cursor.cy, this.orientation)
      }
    })
    const onHidden = () => {
      if (document.hidden && this.inputOn) this.on.onPauseRequest()
    }
    document.addEventListener('visibilitychange', onHidden)
    this.unlisten.push(() => document.removeEventListener('visibilitychange', onHidden))
  }
}
