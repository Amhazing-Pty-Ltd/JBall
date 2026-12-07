// Seeded random numbers (mulberry32): the same seed always lays out the same
// mob, which is what makes the engine replayable and testable.

export interface Rng {
  state: number
}

export function createRng(seed: number): Rng {
  return { state: seed >>> 0 }
}

/** A float in [0, 1). */
export function next(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0
  let t = rng.state
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** An integer in [lo, hi]. */
export function nextInt(rng: Rng, lo: number, hi: number): number {
  return lo + Math.floor(next(rng) * (hi - lo + 1))
}
