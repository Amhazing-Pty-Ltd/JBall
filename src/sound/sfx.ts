// Plays the sound effects (recipes in ./sounds.ts, voices in ./synth.ts) with
// the Web Audio API. The Insignia pattern:
//
// Browsers only let audio start from a tap or a key, so the audio context is
// made, or woken, on the first pointerdown or keydown while sound is on
// (`listen`). Sounds that follow later (a fence finishing, the clock running
// out) then find it running. After a quiet spell the context is suspended,
// so an idle game does not keep the phone's audio hardware awake; the next
// tap wakes it.

import { soundSettings } from '../lib/settings'
import { gainFor, lengthOf, recipe, type SoundName } from './sounds'
import { makeNoise, schedule } from './synth'

/** Suspend the context after this long with nothing playing. */
const IDLE_MS = 8000

let ctx: AudioContext | null = null
let out: GainNode | null = null
let noise: AudioBuffer | null = null
let idle: number | null = null
let busyUntil = 0

type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext }
type AudioSessionNavigator = Navigator & { audioSession?: { type: string } }

function context(): AudioContext | null {
  if (ctx) return ctx
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext
  if (!AC) return null
  try {
    // Safari 16.4+: game sounds mix with the player's music rather than
    // stopping it, and follow the ring/silent switch.
    const nav = navigator as AudioSessionNavigator
    if (nav.audioSession) nav.audioSession.type = 'ambient'
    ctx = new AC({ latencyHint: 'interactive' })
  } catch {
    return null
  }
  // No compressor on the way out: Chrome's starts fully clamped and ducks
  // whatever plays first. The recipes keep their own peaks under full scale
  // instead (src/sound/sounds.test.ts, tools/sounds/render.mjs).
  out = ctx.createGain()
  out.connect(ctx.destination)
  noise = makeNoise(ctx)
  return ctx
}

/** Make or resume the context: call from a tap or a key. Does nothing while sound is off. */
export function wake(force = false): void {
  if (!force && !soundSettings().on) return
  const c = context()
  if (c && c.state !== 'running') void c.resume().catch(() => {})
  rest()
}

/** Suspend the context once nothing has played for IDLE_MS. */
function rest(): void {
  if (idle !== null) window.clearTimeout(idle)
  const wait = Math.max(0, busyUntil - performance.now()) + IDLE_MS
  idle = window.setTimeout(() => {
    idle = null
    if (ctx && ctx.state === 'running') void ctx.suspend().catch(() => {})
  }, wait)
}

let listening = false

/** Wake the audio on every tap and key press, so sounds can follow them. Once, at start-up. */
export function listen(): void {
  if (listening || typeof window === 'undefined') return
  listening = true
  const onGesture = () => wake()
  window.addEventListener('pointerdown', onGesture, { capture: true, passive: true })
  window.addEventListener('keydown', onGesture, { capture: true, passive: true })
  // A hidden page plays nothing: let the hardware sleep at once.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && ctx && ctx.state === 'running') void ctx.suspend().catch(() => {})
  })
}

export interface PlayOptions {
  /** `claim`'s pitch step, 0 to 9 (see claimStep). */
  step?: number
  /** Seconds to wait before it starts. */
  delay?: number
  /** Settings' sample buttons: play the sound whatever the switches say, even muted. */
  preview?: boolean
}

/** Play a sound, if Settings allow it. Safe to call anywhere: without Web Audio it does nothing. */
export function sfx(name: SoundName, opts: PlayOptions = {}): void {
  const s = soundSettings()
  const level = gainFor(name, s, opts.preview)
  // The browser drive (tools/test/shots.mjs) reads these marks: what played, and what was held back.
  if (typeof navigator !== 'undefined' && navigator.webdriver) performance.mark(`sfx:${name}${level > 0 ? '' : ':muted'}`)
  if (level <= 0) return
  // Before the first tap nothing may play, and making the context then only earns a console warning.
  if (!ctx && typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) return
  const c = context()
  if (!c || !out || !noise) return
  if (c.state !== 'running') void c.resume().catch(() => {})
  try {
    const notes = recipe(name, opts.step)
    const at = c.currentTime + 0.005 + (opts.delay ?? 0)
    schedule(c, out, noise, notes, at, level)
    busyUntil = Math.max(busyUntil, performance.now() + ((opts.delay ?? 0) + lengthOf(notes)) * 1000)
    rest()
  } catch {
    // A sound is never worth a broken game.
  }
}
