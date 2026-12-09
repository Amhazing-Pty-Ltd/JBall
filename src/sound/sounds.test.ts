import { describe, expect, it } from 'vitest'
import { CLEAR_FRACTION } from '../../engine/rules'
import { CLAIM_STEPS, DEFAULT_SOUND, KIND_OF, SOUND_KINDS, MAX_TOGETHER, TOGETHER_S, anyAudible, claimStep, gainFor, lengthOf, parseSound, recipe, roomAt, soundFor, soundsFor, type SoundName } from './sounds'

const NAMES = Object.keys(KIND_OF) as SoundName[]

describe('sound settings', () => {
  it('default to on, at a moderate volume, every kind on', () => {
    expect(parseSound(undefined)).toEqual(DEFAULT_SOUND)
    expect(DEFAULT_SOUND).toEqual({ on: true, volume: 0.7, building: true, rewards: true, mishaps: true })
  })

  it('read back what was saved', () => {
    const s = { on: false, volume: 0.25, building: false, rewards: true, mishaps: false }
    expect(parseSound(JSON.stringify(s))).toEqual(s)
  })

  it('fall back field by field on anything odd', () => {
    expect(parseSound('not json')).toEqual(DEFAULT_SOUND)
    expect(parseSound('null')).toEqual(DEFAULT_SOUND)
    expect(parseSound('7')).toEqual(DEFAULT_SOUND)
    expect(parseSound(JSON.stringify({ on: 'yes', volume: 7, mishaps: false }))).toEqual({ ...DEFAULT_SOUND, volume: 1, mishaps: false })
    expect(parseSound(JSON.stringify({ volume: -1 })).volume).toBe(0)
  })

  it('mute a sound when the master switch or its kind is off, and never a preview', () => {
    const on = { ...DEFAULT_SOUND, volume: 0.5 }
    expect(gainFor('claim', on)).toBeCloseTo(0.25)
    expect(gainFor('claim', { ...on, on: false })).toBe(0)
    expect(gainFor('claim', { ...on, rewards: false })).toBe(0)
    expect(gainFor('knock', { ...on, rewards: false })).toBeCloseTo(0.25)
    expect(gainFor('knock', { ...on, mishaps: false })).toBe(0)
    expect(gainFor('yip', { ...on, building: false })).toBe(0)
    expect(gainFor('knock', { ...on, on: false, mishaps: false }, true)).toBeCloseTo(0.25)
    expect(gainFor('claim', { ...on, volume: 0 }, true)).toBe(0)
  })
})

describe('game events', () => {
  it('each make the sound that suits them', () => {
    expect(soundFor({ type: 'fence-start' })).toBe('yip')
    expect(soundFor({ type: 'fence-break', rect: { x0: 0, y0: 0, x1: 1, y1: 1 } })).toBe('knock')
    expect(soundFor({ type: 'claim', cells: 10, points: 100 })).toBe('claim')
    expect(soundFor({ type: 'life-lost', reason: 'time' })).toBe('timeup')
    expect(soundFor({ type: 'cleared', bonus: 1000 })).toBe('cleared')
  })

  it('leave game over to the app, and a fence lost to a jumbuck to the knock', () => {
    expect(soundFor({ type: 'over' })).toBeNull()
    expect(soundFor({ type: 'life-lost', reason: 'fence' })).toBeNull()
    expect(soundFor({ type: 'fence-done' })).toBeNull()
  })

  it('make no reward for a half that claims only its own start cell', () => {
    expect(soundFor({ type: 'claim', cells: 1, points: 10 })).toBeNull()
    expect(soundFor({ type: 'claim', cells: 0, points: 0 })).toBeNull()
    expect(soundFor({ type: 'claim', cells: 2, points: 20 })).toBe('claim')
  })

  it('in one frame make each sound once, so two of the same never stack past full scale', () => {
    const knock = { type: 'fence-break', rect: { x0: 0, y0: 0, x1: 1, y1: 1 } } as const
    const claim = { type: 'claim', cells: 12, points: 120 } as const
    // A jumbuck on the start cell breaks both halves; both halves finish across a one-cell gap.
    expect(soundsFor([{ type: 'fence-start' }, knock, knock, { type: 'life-lost', reason: 'fence' }])).toEqual(['yip', 'knock'])
    expect(soundsFor([claim, claim])).toEqual(['claim'])
    // A clear sounds alone, whichever order its claim arrived in.
    expect(soundsFor([claim, { type: 'cleared', bonus: 500 }])).toEqual(['cleared'])
    expect(soundsFor([{ type: 'cleared', bonus: 500 }, claim])).toEqual(['cleared'])
  })
})

describe('playing together', () => {
  it('lets two sounds start at once and holds a third back', () => {
    expect(MAX_TOGETHER).toBe(2)
    expect(roomAt([], 1)).toBe(true)
    expect(roomAt([1], 1)).toBe(true)
    expect(roomAt([1, 1.01], 1.02)).toBe(false)
    // Far enough apart, they are not together.
    expect(roomAt([1, 1.01], 1.01 + TOGETHER_S)).toBe(true)
    // Game over follows its last mishap 0.45 s later: room for it.
    expect(roomAt([1, 1], 1.45)).toBe(true)
  })

  it('wakes the audio only when something could play', () => {
    expect(anyAudible(DEFAULT_SOUND)).toBe(true)
    expect(anyAudible({ ...DEFAULT_SOUND, on: false })).toBe(false)
    expect(anyAudible({ ...DEFAULT_SOUND, volume: 0 })).toBe(false)
    expect(anyAudible({ ...DEFAULT_SOUND, building: false, rewards: false, mishaps: false })).toBe(false)
    expect(anyAudible({ ...DEFAULT_SOUND, building: false, rewards: false })).toBe(true)
  })
})

describe('sounds', () => {
  it('each have a recipe that is short and safely loud', () => {
    for (const n of NAMES) {
      const notes = recipe(n)
      expect(notes.length, n).toBeGreaterThan(0)
      expect(lengthOf(notes), n).toBeLessThanOrEqual(2.5)
      for (const note of notes) {
        expect(note.g, n).toBeGreaterThan(0)
        expect(note.g, n).toBeLessThanOrEqual(0.8)
        expect(note.d, n).toBeGreaterThan(0)
        expect(note.t, n).toBeGreaterThanOrEqual(0)
        expect(note.f, n).toBeGreaterThan(20)
        if (note.to !== undefined) expect(note.to, n).toBeGreaterThan(20)
      }
    }
    // Nothing limits the output, so notes that start together must stay under full scale.
    for (const n of NAMES) {
      for (const step of [0, 9]) {
        const notes = recipe(n, step)
        for (const a of notes) {
          const together = notes.filter((b) => b.t <= a.t && a.t < b.t + Math.min(b.d, 0.05)).reduce((sum, b) => sum + b.g, 0)
          expect(together, `${n} at ${a.t}s`).toBeLessThanOrEqual(0.9)
        }
      }
    }
    // Feedback in play is quick: it must not run on into the next fence.
    for (const n of ['yip', 'claim', 'nope', 'knock', 'timeup'] as SoundName[]) expect(lengthOf(recipe(n)), n).toBeLessThan(0.6)
  })

  it('have a sample for each switch in Settings, of that kind', () => {
    expect(SOUND_KINDS.map((k) => k.value).sort()).toEqual(['building', 'mishaps', 'rewards'])
    for (const k of SOUND_KINDS) expect(KIND_OF[k.sample]).toBe(k.value)
  })

  it('climb as the paddock fills, reaching the top step at the clearing line', () => {
    expect(claimStep(0)).toBe(0)
    expect(claimStep(CLEAR_FRACTION)).toBe(CLAIM_STEPS.length - 1)
    expect(claimStep(1)).toBe(CLAIM_STEPS.length - 1)
    let last = -1
    for (let f = 0; f <= 1; f += 0.01) {
      const s = claimStep(f)
      expect(s).toBeGreaterThanOrEqual(last)
      last = s
    }
    const pitch = (step: number) => recipe('claim', step).find((n) => n.wave === 'triangle')!.f
    expect(pitch(0)).toBeLessThan(pitch(9))
    expect(pitch(99)).toBe(CLAIM_STEPS[CLAIM_STEPS.length - 1])
  })
})
