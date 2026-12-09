import { describe, expect, it } from 'vitest'
import { FIELDS } from '../../engine/rules'
import { DIR_RESERVE_PX, angleAfterChange, angleOf, bestField, coversCorner, layoutFor, needsTurn, turnFor, type Reserve } from './layout'

// Canvas sizes the game meets: phones both ways (HUD on top, or down the side), a tablet, desktops.
const CANVASES: Array<[number, number]> = [
  [390, 664],
  [412, 700],
  [360, 560],
  [726, 390],
  [800, 360],
  [768, 900],
  [1280, 728],
  [1920, 1000],
  [500, 500],
]
const SIDES: Reserve[] = [
  { side: 'right', size: DIR_RESERVE_PX },
  { side: 'left', size: DIR_RESERVE_PX },
]

describe('the paddock layout', () => {
  it('fills the canvas, centred, with no button to keep clear', () => {
    const L = layoutFor(1280, 728, 30, 20)
    expect(L.s).toBe(35)
    expect(L.oy).toBe(Math.round((728 - 35 * 20) / 2))
    expect(L.ox).toBe(Math.round((1280 - 35 * 30) / 2))
  })

  it('never puts a cell under the direction button, and stays on the canvas', () => {
    for (const [cw, ch] of CANVASES) {
      for (const f of [...FIELDS, ...FIELDS.map((f) => ({ w: f.h, h: f.w }))]) {
        for (const r of SIDES) {
          const L = layoutFor(cw, ch, f.w, f.h, r)
          const at = `${cw}×${ch} ${f.w}×${f.h} ${r.side}`
          expect(coversCorner(L, f.w, f.h, cw, ch, r), at).toBe(false)
          expect(L.ox, at).toBeGreaterThanOrEqual(0)
          expect(L.oy, at).toBeGreaterThanOrEqual(0)
          expect(L.ox + L.s * f.w, at).toBeLessThanOrEqual(cw)
          expect(L.oy + L.s * f.h, at).toBeLessThanOrEqual(ch)
        }
      }
    }
  })

  it('moves nothing when the button sits in spare space already', () => {
    // A wide desktop with a 30 × 20 paddock: the button's corner is in the margin beside it.
    expect(layoutFor(1280, 728, 30, 20, SIDES[0])).toEqual(layoutFor(1280, 728, 30, 20))
  })

  it('keeps the cells as big as it can around the button', () => {
    for (const [cw, ch] of CANVASES) {
      for (const f of FIELDS) {
        const free = layoutFor(cw, ch, f.w, f.h).s
        const kept = layoutFor(cw, ch, f.w, f.h, SIDES[0]).s
        expect(kept).toBeLessThanOrEqual(free)
        // Never worse than giving up the button's whole row.
        const row = layoutFor(cw, ch - DIR_RESERVE_PX, f.w, f.h).s
        expect(kept).toBeGreaterThanOrEqual(row)
      }
    }
  })
})

describe('the paddock shape for a new game', () => {
  it('is tall on a portrait phone and wide on a landscape one', () => {
    for (const r of [null, ...SIDES]) {
      const tall = bestField(390, 664, r)
      expect(tall.h).toBeGreaterThan(tall.w)
      const wide = bestField(726, 390, r)
      expect(wide.w).toBeGreaterThan(wide.h)
    }
  })

  it('picks the shape with the biggest cells once the button is placed', () => {
    for (const [cw, ch] of CANVASES) {
      const r = SIDES[0]
      const f = bestField(cw, ch, r)
      const s = layoutFor(cw, ch, f.w, f.h, r).s
      for (const other of FIELDS) expect(s).toBeGreaterThanOrEqual(layoutFor(cw, ch, other.w, other.h, r).s)
    }
  })
})

describe('turning with the screen', () => {
  it('turns the paddock with the glass: anticlockwise when the phone goes anticlockwise', () => {
    expect(turnFor(0, 90)).toBe('ccw')
    expect(turnFor(90, 0)).toBe('cw')
    expect(turnFor(0, 270)).toBe('cw')
    expect(turnFor(270, 0)).toBe('ccw')
    expect(turnFor(270, 180)).toBe('cw')
    expect(turnFor(180, 270)).toBe('ccw')
    // A window resized on a desktop: no angle change.
    expect(turnFor(0, 0)).toBe('cw')
  })

  it('keeps the angle through a flip from one landscape to the other, so the next turn goes with the glass', () => {
    // Portrait (0), turned anticlockwise to landscape (90), flipped to the other landscape (270).
    let kept = 90
    kept = angleAfterChange(kept, 270)
    expect(kept).toBe(270)
    // Back to portrait is a turn anticlockwise (270 to 360).
    expect(turnFor(kept, 0)).toBe('ccw')
    // Measured from the stale 90 it went clockwise: the bug.
    expect(turnFor(90, 0)).toBe('cw')
    // A quarter turn is left for fit(), whichever comes first.
    expect(angleAfterChange(0, 90)).toBe(0)
    expect(angleAfterChange(90, 90)).toBe(90)
  })

  it('reads the angle from screen.orientation, or from iOS 15\'s window.orientation', () => {
    expect(angleOf({ angle: 270 }, 90)).toBe(270)
    expect(angleOf(undefined, 90)).toBe(90)
    expect(angleOf(undefined, -90)).toBe(270)
    expect(angleOf(undefined, 180)).toBe(180)
    expect(angleOf(undefined, undefined)).toBe(0)
  })

  it('only when the paddock and the stage disagree about which way is long', () => {
    expect(needsTurn(20, 30, 726, 390)).toBe(true)
    expect(needsTurn(30, 20, 390, 664)).toBe(true)
    expect(needsTurn(30, 20, 726, 390)).toBe(false)
    expect(needsTurn(20, 30, 390, 664)).toBe(false)
    expect(needsTurn(30, 20, 500, 500)).toBe(false)
    expect(needsTurn(30, 20, 0, 0)).toBe(false)
  })
})
