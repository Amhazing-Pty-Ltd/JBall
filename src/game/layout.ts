// Where the paddock sits on the canvas, and which paddock shape suits it.
// Pure, so the tests can check it without a browser.
//
// The direction button floats in a bottom corner of the stage (bottom right,
// or bottom left on a phone if the player asks). The paddock is fitted around
// that corner, so the button never covers a cell the player might need.

import { FIELDS, fieldFor, type Field } from '../../engine/rules'

export interface Layout {
  /** Cell size in CSS pixels. */
  s: number
  /** Top-left of the paddock in CSS pixels. */
  ox: number
  oy: number
}

/** The direction button's corner, kept clear of the paddock. */
export interface Reserve {
  side: 'left' | 'right'
  /** Width and height of the corner square, from the stage's edges, in CSS pixels. */
  size: number
}

/** The direction button: keep these in step with `--dir-size` and `--dir-margin` in src/index.css. */
export const DIR_BUTTON_PX = 60
export const DIR_MARGIN_PX = 12
/** The corner the button needs: its margin, itself, and a little air before the paddock. */
export const DIR_RESERVE_PX = DIR_MARGIN_PX + DIR_BUTTON_PX + 6

const PAD = 6

/** The cell size that fits a w × h paddock in a box, whole pixels once cells are big enough to see the difference. */
function cellSize(boxW: number, boxH: number, w: number, h: number): number {
  let s = Math.min((boxW - 2 * PAD) / w, (boxH - 2 * PAD) / h)
  if (s >= 12) s = Math.floor(s)
  return Math.max(4, s)
}

function centred(cssW: number, cssH: number, w: number, h: number, s: number): Layout {
  return { s, ox: Math.round((cssW - s * w) / 2), oy: Math.round((cssH - s * h) / 2) }
}

/** Does the paddock at this layout reach into the reserved corner? */
export function coversCorner(L: Layout, w: number, h: number, cssW: number, cssH: number, r: Reserve): boolean {
  const right = L.ox + L.s * w
  const bottom = L.oy + L.s * h
  const cx0 = r.side === 'right' ? cssW - r.size : 0
  const cx1 = r.side === 'right' ? cssW : r.size
  return L.ox < cx1 && right > cx0 && L.oy < cssH && bottom > cssH - r.size
}

/**
 * The paddock's place on a cssW × cssH canvas: as big as fits, centred, and
 * clear of the button's corner. With the corner taken, the paddock either
 * stops above the button's row or beside its column, whichever leaves it
 * bigger, and stays as near the middle as that allows.
 */
export function layoutFor(cssW: number, cssH: number, w: number, h: number, reserve: Reserve | null = null): Layout {
  const full = centred(cssW, cssH, w, h, cellSize(cssW, cssH, w, h))
  if (!reserve || !coversCorner(full, w, h, cssW, cssH, reserve)) return full

  const sAbove = cellSize(cssW, cssH - reserve.size, w, h)
  const above = centred(cssW, cssH, w, h, sAbove)
  above.oy = Math.min(above.oy, Math.floor(cssH - reserve.size - PAD - sAbove * h))

  const sBeside = cellSize(cssW - reserve.size, cssH, w, h)
  const beside = centred(cssW, cssH, w, h, sBeside)
  if (reserve.side === 'right') beside.ox = Math.min(beside.ox, Math.floor(cssW - reserve.size - PAD - sBeside * w))
  else beside.ox = Math.max(beside.ox, Math.ceil(reserve.size + PAD))

  return sBeside > sAbove ? beside : above
}

/**
 * The paddock shape for a new game on this canvas: the one that gets the
 * biggest cells once the button's corner is kept clear, and of those, the
 * one nearest the canvas's own shape. Every shape holds 500 to 550 open
 * cells (engine/rules.ts), so the choice barely changes how hard it is.
 */
export function bestField(cssW: number, cssH: number, reserve: Reserve | null = null): Field {
  if (cssW <= 0 || cssH <= 0) return fieldFor(1.5)
  const near = (f: Field) => Math.abs(Math.log(f.w / f.h) - Math.log(cssW / cssH))
  let best = FIELDS[0]
  let bestS = -1
  for (const f of FIELDS) {
    const s = layoutFor(cssW, cssH, f.w, f.h, reserve).s
    if (s > bestS + 1e-9 || (Math.abs(s - bestS) <= 1e-9 && near(f) < near(best))) {
      best = f
      bestS = s
    }
  }
  return best
}

/**
 * Which way to turn the paddock when the screen goes from portrait to
 * landscape or back, from the change in `screen.orientation.angle`. The angle
 * grows as the device turns anticlockwise (Android's ROTATION_90 and iOS's
 * landscape-left are both a quarter turn to the left), and the paddock turns
 * with the glass, so what was at the top of the phone stays at its top edge.
 * A desktop window being resized has no angle change: clockwise.
 */
export function turnFor(angleBefore: number, angleAfter: number): 'cw' | 'ccw' {
  const d = (((angleAfter - angleBefore) % 360) + 360) % 360
  return d === 90 ? 'ccw' : 'cw'
}

/**
 * The angle to measure the next turn from, after a screen orientation change
 * event. A half turn (one landscape to the other) changes no size, so `fit()`
 * never hears of it: keep the new angle now, or the next quarter turn is
 * measured from the old one and the paddock turns against the glass. A
 * quarter turn is left to `fit()`, as its resize can come before or after
 * the event.
 */
export function angleAfterChange(kept: number, now: number): number {
  return (((now - kept) % 360) + 360) % 360 === 180 ? now : kept
}

/**
 * The screen's turn from its natural way up, in degrees, growing as it turns
 * anticlockwise. iOS before 16.4 has no `screen.orientation`, only
 * `window.orientation` (-90, 0, 90 or 180, positive anticlockwise). 0 where
 * the browser can't say.
 */
export function angleOf(orientation: { angle: number } | undefined, legacy: unknown): number {
  if (orientation) return orientation.angle
  return typeof legacy === 'number' ? (((legacy % 360) + 360) % 360) : 0
}

/** Should a w × h paddock be turned to suit a cssW × cssH stage? Only when one is wide and the other tall. */
export const needsTurn = (w: number, h: number, cssW: number, cssH: number): boolean =>
  cssW > 0 && cssH > 0 && cssW !== cssH && w !== h && w > h !== cssW > cssH
