// Tuning: every number the game's difficulty turns on. Change these and the
// bot win-rate test (engine/bot.test.ts) says what it did to the game.

/** The engine steps at a fixed rate whatever the display does. */
export const TICK = 1 / 240
/** A jumbuck's half-width, in cells (its collision box is 2r square). */
export const BALL_RADIUS = 0.36
/** Claim this share of the paddock to clear a level. */
export const CLEAR_FRACTION = 0.75
/** How fast each half of a fence is built, in cells per second. */
export const FENCE_SPEED = 8

/** Grid size including the one-cell boundary fence. */
export interface Field {
  w: number
  h: number
}

/**
 * The paddock shapes a game can be dealt, wide to tall. Each holds 500 to 550
 * cells of open paddock, so a level is about as hard whichever one the screen
 * gets.
 */
export const FIELDS: readonly Field[] = [
  { w: 36, h: 18 },
  { w: 30, h: 20 },
  { w: 20, h: 30 },
  { w: 18, h: 34 },
]

/** The shape that best fills a screen area of this width ÷ height. */
export function fieldFor(aspect: number): Field {
  const score = (f: Field) => Math.abs(Math.log(f.w / f.h) - Math.log(aspect))
  return FIELDS.reduce((best, f) => (score(f) < score(best) ? f : best))
}

/** Level n starts with n + 1 jumbucks. */
export const ballCount = (level: number): number => level + 1

/** Each axis of a jumbuck's velocity, in cells per second (it moves diagonally). */
export const ballSpeed = (level: number): number => Math.min(4 + 0.15 * (level - 1), 6.5)

/** Lives at the start of a level. */
export const livesFor = (level: number): number => level + 2

/** Seconds on the clock for a level. */
export const timeLimit = (level: number): number => 45 + 15 * level

/** Points for each cell of paddock claimed. */
export const cellPoints = (level: number): number => 10 * level

/** The bonus for clearing a level. */
export function clearBonus(level: number, lives: number, timeLeft: number, fraction: number): number {
  const extraPercent = Math.max(0, Math.floor(fraction * 100) - Math.round(CLEAR_FRACTION * 100))
  return level * (lives * 250 + Math.ceil(timeLeft) * 10 + extraPercent * 100)
}
