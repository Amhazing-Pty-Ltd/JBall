// Plays the sound effects (recipes in ./sounds.ts, voices in ./synth.ts) with
// the Web Audio API. The Insignia pattern:
//
// Browsers only let audio start from a tap or a key, so the audio context is
// made, or woken, on each tap or key while anything could play (`listen`).
// Sounds that follow later (a fence finishing, the clock running out) then
// find it running. After a quiet spell the context is suspended, so an idle
// game does not keep the phone's audio hardware awake; the next tap wakes it.
// At most two sounds start together (roomAt in ./sounds.ts).

import { soundSettings } from '../lib/settings'
import { anyAudible, gainFor, lengthOf, recipe, roomAt, type SoundName } from './sounds'
import { makeNoise, schedule } from './synth'

/** Suspend the context after this long with nothing playing. */
const IDLE_MS = 8000

let ctx: AudioContext | null = null
let out: GainNode | null = null
let noise: AudioBuffer | null = null
let idle: number | null = null
let busyUntil = 0
/** When the sounds about now start, in audio-clock seconds (see roomAt). */
let starts: number[] = []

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

/** True once the page has had a tap or a key; before it, making a context only earns a console warning. */
const activated = (): boolean =>
  typeof navigator === 'undefined' || !navigator.userActivation || navigator.userActivation.hasBeenActive

/** Make or resume the context: call from a tap or a key. Does nothing while nothing could play. */
export function wake(force = false): void {
  if (!force && !anyAudible(soundSettings())) return
  if (!ctx && !activated()) return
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
  // pointerdown and keydown wake it soonest; on a touch screen the first
  // pointerdown is not yet a user gesture (the release is), and iOS Safari
  // starts audio only inside one, so the release and the click wake it too.
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown'] as const) {
    window.addEventListener(type, onGesture, { capture: true, passive: true })
  }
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
  // Before the first tap nothing may play.
  if (!ctx && !activated()) return
  const c = context()
  if (!c || !out || !noise) return
  if (c.state !== 'running') void c.resume().catch(() => {})
  try {
    const notes = recipe(name, opts.step)
    const at = c.currentTime + 0.005 + (opts.delay ?? 0)
    // A third sound starting with two others could pass full scale: it is held back.
    starts = starts.filter((t) => t > c.currentTime - 1)
    if (!opts.preview && !roomAt(starts, at)) return
    starts.push(at)
    schedule(c, out, noise, notes, at, level)
    busyUntil = Math.max(busyUntil, performance.now() + ((opts.delay ?? 0) + lengthOf(notes)) * 1000)
    rest()
  } catch {
    // A sound is never worth a broken game.
  }
}
