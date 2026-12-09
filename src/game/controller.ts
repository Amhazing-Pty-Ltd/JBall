// The frame loop and the player's hands. Owns the engine game, the canvas and
// the input; React only hears about it through `onHud` (when a number on the
// HUD changes) and `onEvent` (cleared, over, a life lost). Nothing here
// re-renders React per frame.

import {
  advance,
  claimedFraction,
  createGame,
  drainEvents,
  nextLevel,
  rotateGame,
  startFence,
  type Game,
  type GameEvent,
  type Orientation,
} from '../../engine/engine'
import { botTurn } from '../../engine/bot'
import { createRng, type Rng } from '../../engine/rng'
import type { Field } from '../../engine/rules'
import type { Side } from '../lib/controls'
import { sfx } from '../sound/sfx'
import { claimStep, soundsFor } from '../sound/sounds'
import { DIR_RESERVE_PX, angleAfterChange, angleOf, bestField, layoutFor, needsTurn, turnFor, type Layout, type Reserve } from './layout'
import { Renderer } from './render'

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

/** A pointer down on the paddock: where it started, its swipe, and whether it is a resting finger. */
interface Press {
  x: number
  y: number
  cx: number
  cy: number
  touch: boolean
  dragO: Orientation | null
  rested: boolean
}

const randomSeed = (): number => (crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff) || 1
/** The screen's turn from its natural way up, in degrees (src/game/layout.ts, angleOf). */
const screenAngle = (): number =>
  typeof window === 'undefined' ? 0 : angleOf(typeof screen !== 'undefined' ? screen.orientation : undefined, (window as { orientation?: unknown }).orientation)

export class GameController {
  readonly renderer = new Renderer()
  private ctx: CanvasRenderingContext2D
  private game: Game
  private mode: Mode = 'attract'
  private paused = false
  private orientation: Orientation = 'v'
  private cursor: { cx: number; cy: number } | null = null
  /** Pointers down on the paddock, oldest first. */
  private presses = new Map<number, Press>()
  private lastPointer = 'mouse'
  private layout: Layout = { s: 10, ox: 0, oy: 0 }
  /** The direction button's corner, kept clear of the paddock (null when there is no button). */
  private reserve: Reserve | null = null
  /** screen.orientation.angle when the paddock was last fitted: which way the phone turned since. */
  private angle = screenAngle()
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
    const g = this.game
    if (g.status !== 'cleared') return
    // The phone may have turned since this paddock was dealt: deal the next
    // level a shape that fits the screen now, keeping the score.
    const field = this.fieldNow()
    if (field.w === g.w && field.h === g.h) nextLevel(g)
    else this.game = createGame({ seed: randomSeed(), w: field.w, h: field.h, level: g.level + 1, score: g.score })
    this.paused = false
    this.emitHud(true)
  }

  setPaused(paused: boolean): void {
    this.paused = paused
    this.presses.clear()
  }

  toggleOrientation(): void {
    this.setOrientation(this.orientation === 'h' ? 'v' : 'h')
  }

  setOrientation(o: Orientation): void {
    this.orientation = o
    this.emitHud()
  }

  /** Where the direction button floats (or null, none): the paddock is laid out around it. */
  setButtonSide(side: Side | null): void {
    const next = side ? { side, size: DIR_RESERVE_PX } : null
    if (next?.side === this.reserve?.side) return
    this.reserve = next
    this.fit()
  }

  /** For the browser drive and debugging: the live engine state. */
  get state(): Game {
    return this.game
  }

  /** For the browser drive: the paddock's layout in CSS pixels. */
  get geometry(): Layout & { w: number; h: number } {
    return { ...this.layout, w: this.game.w, h: this.game.h }
  }

  private fieldNow(): Field {
    const r = this.canvas.getBoundingClientRect()
    return bestField(r.width, r.height, this.reserve)
  }

  private freshGame(level: number): Game {
    const field = this.fieldNow()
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
    // The screen turned between portrait and landscape: turn the paddock with
    // it, mid-game, so it suits the new shape (src/game/layout.ts, turnFor).
    const angle = screenAngle()
    if (!this.pendingNew && needsTurn(this.game.w, this.game.h, r.width, r.height)) {
      this.game = rotateGame(this.game, turnFor(this.angle, angle))
      this.cursor = null
      this.presses.clear()
      this.emitHud(true)
    }
    this.angle = angle
    this.layout = layoutFor(r.width, r.height, this.game.w, this.game.h, this.reserve)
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
    const events = drainEvents(this.game)
    if (this.mode === 'play') {
      for (const s of soundsFor(events)) sfx(s, s === 'claim' ? { step: claimStep(claimedFraction(this.game)) } : {})
    }
    for (const e of events) {
      if (e.type === 'fence-break') this.renderer.burst(e.rect, now / 1000)
      if (this.mode === 'play') this.on.onEvent(e)
    }
    this.layout = layoutFor(this.canvas.width / this.dpr, this.canvas.height / this.dpr, this.game.w, this.game.h, this.reserve)
    const previewO = [...this.presses.values()].at(-1)?.dragO ?? this.orientation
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
    if (why && why !== 'outside' && why !== 'not-playing') {
      this.renderer.refuse(cx, cy, performance.now() / 1000)
      sfx('nope')
    }
  }

  private listen(): void {
    const c = this.canvas
    const add = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(type, fn as EventListener)
      this.unlisten.push(() => el.removeEventListener(type, fn as EventListener))
    }

    add(c, 'pointerdown', (e) => {
      this.lastPointer = e.pointerType
      if (!this.inputOn || e.button !== 0) return
      const at = this.cellAt(e.clientX, e.clientY)
      this.presses.set(e.pointerId, { x: at.x, y: at.y, cx: at.cx, cy: at.cy, touch: e.pointerType !== 'mouse', dragO: null, rested: false })
      this.cursor = { cx: at.cx, cy: at.cy }
      c.setPointerCapture(e.pointerId)
    })
    add(c, 'pointermove', (e) => {
      const at = this.cellAt(e.clientX, e.clientY)
      const p = this.presses.get(e.pointerId)
      if (p) {
        const dx = at.x - p.x
        const dy = at.y - p.y
        p.dragO = Math.hypot(dx, dy) >= SWIPE_PX ? (Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v') : null
        return
      }
      if (e.pointerType === 'mouse') this.cursor = { cx: at.cx, cy: at.cy }
    })
    add(c, 'pointerup', (e) => {
      const p = this.presses.get(e.pointerId)
      if (!p) return
      this.presses.delete(e.pointerId)
      // Any finger still down has outlasted this tap, so it is resting (a thumb
      // holding the phone): lifting it later builds nothing. Either order works:
      // thumb first then a tap, or a tap with a thumb landing mid-tap.
      for (const other of this.presses.values()) other.rested = true
      if (p.touch) this.cursor = null
      if (p.rested) return
      const o = p.dragO ?? this.orientation
      if (p.dragO) this.setOrientation(p.dragO)
      this.build(p.cx, p.cy, o)
    })
    const drop = (e: PointerEvent) => {
      this.presses.delete(e.pointerId)
    }
    add(c, 'pointercancel', drop)
    add(c, 'lostpointercapture', drop)
    add(c, 'pointerleave', (e) => {
      if (e.pointerType === 'mouse' && this.presses.size === 0) this.cursor = null
    })
    add(c, 'contextmenu', (e) => {
      e.preventDefault()
      if (this.inputOn && this.lastPointer !== 'touch') this.toggleOrientation()
    })
    add(window, 'keydown', (e) => {
      if (this.mode !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return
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
    // A half turn (one landscape to the other) resizes nothing, so fit() never
    // sees it; keep its angle here, or the next turn goes the wrong way.
    const onTurned = () => {
      this.angle = angleAfterChange(this.angle, screenAngle())
    }
    const so = typeof screen !== 'undefined' ? screen.orientation : undefined
    const turnTarget: EventTarget = so ?? window
    const turnType = so ? 'change' : 'orientationchange'
    turnTarget.addEventListener(turnType, onTurned)
    this.unlisten.push(() => turnTarget.removeEventListener(turnType, onTurned))
  }
}
