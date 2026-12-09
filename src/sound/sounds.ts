// The sound effects as data: which sounds there are, which kind each is (the
// three switches in Settings), the settings themselves, which sound each game
// event makes, and each sound's recipe of notes. src/sound/synth.ts turns a
// recipe into Web Audio; src/sound/sfx.ts plays them. Nothing here touches
// the browser, so the tests can check it all.
//
// Every sound is made on the device from oscillators and noise (the Insignia
// pattern): no recordings, so nothing to download, cache or license, and they
// work offline. The phrases are our own.

import { CLEAR_FRACTION } from '../../engine/rules'
import type { GameEvent } from '../../engine/engine'

/** The three kinds of sound, each with its own switch in Settings. */
export type SoundKind = 'building' | 'rewards' | 'mishaps'

export type SoundName =
  // building
  | 'yip'
  // rewards
  | 'claim'
  | 'cleared'
  | 'best'
  // mishaps
  | 'knock'
  | 'nope'
  | 'timeup'
  | 'over'

export const KIND_OF: Record<SoundName, SoundKind> = {
  yip: 'building',
  claim: 'rewards',
  cleared: 'rewards',
  best: 'rewards',
  knock: 'mishaps',
  nope: 'mishaps',
  timeup: 'mishaps',
  over: 'mishaps',
}

export const SOUND_KINDS: { value: SoundKind; label: string; help: string; sample: SoundName }[] = [
  { value: 'building', label: 'Building', help: 'The kelpies setting off with a fence.', sample: 'yip' },
  { value: 'rewards', label: 'Rewards', help: 'Ground claimed, levels cleared and best scores.', sample: 'claim' },
  { value: 'mishaps', label: 'Mishaps', help: 'Fences knocked down or refused, the clock running out, game over.', sample: 'knock' },
]

export interface SoundSettings {
  /** The master switch. */
  on: boolean
  /** 0 to 1. */
  volume: number
  building: boolean
  rewards: boolean
  mishaps: boolean
}

/** On by default, at a moderate volume (as in Insignia). */
export const DEFAULT_SOUND: SoundSettings = { on: true, volume: 0.7, building: true, rewards: true, mishaps: true }

/** The settings read back from the store, checked field by field; anything odd falls back to the default. */
export function parseSound(raw: unknown): SoundSettings {
  if (typeof raw !== 'string') return { ...DEFAULT_SOUND }
  let v: Partial<Record<keyof SoundSettings, unknown>>
  try {
    v = JSON.parse(raw) ?? {}
  } catch {
    return { ...DEFAULT_SOUND }
  }
  if (typeof v !== 'object') return { ...DEFAULT_SOUND }
  const flag = (k: 'on' | SoundKind): boolean => (typeof v[k] === 'boolean' ? (v[k] as boolean) : DEFAULT_SOUND[k])
  const vol = typeof v.volume === 'number' && Number.isFinite(v.volume) ? Math.min(1, Math.max(0, v.volume)) : DEFAULT_SOUND.volume
  return { on: flag('on'), volume: vol, building: flag('building'), rewards: flag('rewards'), mishaps: flag('mishaps') }
}

/**
 * The gain a sound plays at: 0 when it should not play. Volume runs on a
 * square law, which sounds more even across the slider than a straight line.
 * A preview (Settings' sample buttons) ignores the switches, not the volume.
 */
export function gainFor(name: SoundName, s: SoundSettings, preview = false): number {
  if (!preview && (!s.on || !s[KIND_OF[name]])) return 0
  return s.volume * s.volume
}

/** Can anything play under these settings? If not, a tap need not wake the audio hardware. */
export const anyAudible = (s: SoundSettings): boolean => s.on && s.volume > 0 && (s.building || s.rewards || s.mishaps)

/**
 * At most this many sounds start within TOGETHER_S of each other. Any two
 * stay under full scale; three (a claim, a knock and a refused tap, say) can
 * pass it, and there is no compressor to catch them (`npm run sounds` renders
 * every mix that can start together, up to this many, and fails on a clip).
 */
export const MAX_TOGETHER = 2
export const TOGETHER_S = 0.05

/** Is there room for a sound starting at `at` (audio-clock seconds), given when the others start? */
export const roomAt = (starts: readonly number[], at: number): boolean =>
  starts.filter((t) => Math.abs(t - at) < TOGETHER_S).length < MAX_TOGETHER

/**
 * The sound a game event makes, or null. Game over is the app's to sound
 * (`best` or `over`, as it knows whether the score made the board), and a
 * life lost to a fence is already the knock.
 */
export function soundFor(e: GameEvent): SoundName | null {
  switch (e.type) {
    case 'fence-start':
      return 'yip'
    case 'fence-break':
      return 'knock'
    case 'claim':
      // A half that finishes as it starts (its start cell touching a fence)
      // claims that one cell: no reward before any ground is penned.
      return e.cells > 1 ? 'claim' : null
    case 'life-lost':
      return e.reason === 'time' ? 'timeup' : null
    case 'cleared':
      return 'cleared'
    default:
      return null
  }
}

/**
 * The sounds one frame's events make, each at most once. Two halves of a
 * fence can send two of the same event on one tick (a knock at the shared
 * start cell, a claim when both finish together), and the same waveform
 * twice at once doubles its peak past full scale. A clear lands with the
 * claim that made it, so the clear sounds alone.
 */
export function soundsFor(events: readonly GameEvent[]): SoundName[] {
  const clearing = events.some((e) => e.type === 'cleared')
  const out: SoundName[] = []
  for (const e of events) {
    const s = soundFor(e)
    if (s && !out.includes(s) && !(s === 'claim' && clearing)) out.push(s)
  }
  return out
}

// ── Recipes ──────────────────────────────────────────────────────────────

export type Wave = 'sine' | 'triangle' | 'square' | 'sawtooth' | 'noise'

/** One voice of a sound. Times in seconds, frequencies in hertz, gain 0 to 1. */
export interface Note {
  /** Start, from the sound's start. */
  t: number
  /** Length, attack to silence. */
  d: number
  wave: Wave
  /** Pitch; for noise, the centre of its band-pass filter. */
  f: number
  /** Glide to this pitch over the note. */
  to?: number
  /** Peak gain. */
  g: number
  /** Attack time (default 5 ms). */
  a?: number
  /** Low-pass cutoff, for the brassy and nasal voices. */
  lp?: number
  /** Vibrato depth in hertz, at 6 Hz. */
  vib?: number
}

const C6 = 1046.5
const E6 = 1318.5
const G6 = 1568
const C7 = 2093
const E7 = 2637
/** C5 up two octaves, pentatonic: the ten steps of `claim`, climbing as the paddock fills toward the goal. */
export const CLAIM_STEPS = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760]

/** The `claim` step for a paddock this much claimed (0 to 1): the top step is the clearing line. */
export const claimStep = (fraction: number): number =>
  Math.max(0, Math.min(CLAIM_STEPS.length - 1, Math.floor((fraction / CLEAR_FRACTION) * (CLAIM_STEPS.length - 1))))

/** A brass note: a saw through a low-pass, with a soft sine an octave down for body. */
function brass(t: number, d: number, f: number, g: number, extra: Partial<Note> = {}): Note[] {
  return [
    { t, d, wave: 'sawtooth', f, g, a: 0.02, lp: Math.min(3200, f * 4), ...extra },
    { t, d, wave: 'sine', f: f / 2, g: g * 0.5, a: 0.02, ...extra, to: extra.to ? extra.to / 2 : undefined },
  ]
}

/** One yap from a kelpie: a quick bark that drops, with a breath of noise. */
const yap = (t: number, f: number): Note[] => [
  { t, d: 0.075, wave: 'sawtooth', f, to: f * 0.62, g: 0.3, a: 0.004, lp: 2600 },
  { t, d: 0.03, wave: 'noise', f: 2200, g: 0.22 },
]

/** A stockman's whistle to the dogs: two short and a long one that lifts. */
const WHISTLE: Note[] = [
  { t: 0, d: 0.09, wave: 'sine', f: 1760, g: 0.28, a: 0.012 },
  { t: 0.13, d: 0.09, wave: 'sine', f: 1760, g: 0.28, a: 0.012 },
  { t: 0.26, d: 0.42, wave: 'sine', f: 1760, to: 2349, g: 0.3, a: 0.02 },
]

/** A bright run up the chord. */
const RUN = (t: number, top = C7): Note[] => [
  { t, d: 0.16, wave: 'triangle', f: C6, g: 0.32 },
  { t: t + 0.08, d: 0.16, wave: 'triangle', f: E6, g: 0.32 },
  { t: t + 0.16, d: 0.16, wave: 'triangle', f: G6, g: 0.32 },
  { t: t + 0.24, d: 0.55, wave: 'triangle', f: top, g: 0.3 },
]

/**
 * A recipe for each sound. `claim` is built per step by `recipe`. Levels are
 * set against each other and checked offline (peaks, no clipping): rewards
 * loudest, mishaps a step under, the yip quieter still, as it comes with
 * every fence.
 */
const RECIPES: Record<Exclude<SoundName, 'claim'>, Note[]> = {
  // A fence started: the kelpies set off, yip-yip.
  yip: [...yap(0, 1000), ...yap(0.12, 1120)],
  // A level cleared: the whistle, then the run.
  cleared: [...WHISTLE, ...RUN(0.74)],
  // A best score on this device: the whistle, the run, and a second run higher.
  best: [...WHISTLE, ...RUN(0.74), ...RUN(1.4, E7)],
  // A fence knocked down: a crack of timber, a thud, and the jumbuck's bleat.
  knock: [
    { t: 0, d: 0.09, wave: 'noise', f: 1800, g: 0.45, a: 0.002 },
    { t: 0, d: 0.14, wave: 'sine', f: 150, to: 70, g: 0.38, a: 0.002 },
    { t: 0.1, d: 0.42, wave: 'sawtooth', f: 440, to: 380, g: 0.26, a: 0.03, lp: 1700, vib: 22 },
    { t: 0.1, d: 0.42, wave: 'square', f: 220, to: 190, g: 0.08, a: 0.03, lp: 900, vib: 11 },
  ],
  // A fence that can't go there: one soft low knock, gentle as it can come often.
  nope: [{ t: 0, d: 0.14, wave: 'triangle', f: 175, to: 110, g: 0.42, a: 0.003 }],
  // The clock ran out: a two-tone falling alarm.
  timeup: [
    { t: 0, d: 0.16, wave: 'square', f: 784, to: 740, g: 0.3, lp: 1800 },
    { t: 0.2, d: 0.3, wave: 'square', f: 587, to: 523, g: 0.3, lp: 1500 },
  ],
  // Game over: three falling notes, the last one sagging.
  over: [...brass(0, 0.2, 329.63, 0.32), ...brass(0.24, 0.2, 261.63, 0.32), ...brass(0.48, 0.7, 220, 0.32, { to: 207.65, vib: 4 })],
}

/** The notes of a sound. `step` (0 to 9) picks the pitch of `claim`. */
export function recipe(name: SoundName, step = 0): Note[] {
  if (name === 'claim') {
    const f = CLAIM_STEPS[Math.max(0, Math.min(CLAIM_STEPS.length - 1, Math.round(step)))]
    return [
      // The post going in: a knock, then the note for how much is claimed.
      { t: 0, d: 0.07, wave: 'sine', f: 200, to: 95, g: 0.36, a: 0.002 },
      { t: 0, d: 0.025, wave: 'noise', f: 2400, g: 0.3 },
      { t: 0.04, d: 0.24, wave: 'triangle', f, g: 0.4, a: 0.004 },
      { t: 0.04, d: 0.16, wave: 'sine', f: f * 2, g: 0.08, a: 0.004 },
    ]
  }
  return RECIPES[name]
}

/** How long a sound lasts, in seconds. */
export const lengthOf = (notes: Note[]): number => Math.max(...notes.map((n) => n.t + n.d))
