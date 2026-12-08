// The sprites, drawn once per size into offscreen canvases, top-down and
// facing +x: the jumbuck (woolly body, dark head, ears out to the sides) and
// the kelpie that runs each end of a fence out (black and tan, in two
// strides).

export const COLOURS = {
  grassA: '#7cb342',
  grassB: '#76ac3d',
  track: '#8d6e4a',
  trackDark: '#7c5f3e',
  hay: '#e9c766',
  hayStripe: '#dfb852',
  rail: '#7a4b24',
  railLight: '#a8743f',
  post: '#4e2f14',
  kelpie: '#1f1a17',
  kelpieTan: '#d9954f',
  kelpieHalo: 'rgba(255, 248, 228, 0.85)',
  wool: '#fbfaf5',
  woolEdge: '#cfc9b8',
  head: '#2a2522',
  ear: '#3a332e',
  shadow: 'rgba(0, 0, 0, 0.18)',
  aim: '#FFE800',
  aimEdge: 'rgba(59, 47, 11, 0.7)',
  refuse: '#e03131',
} as const

const cache = new Map<number, HTMLCanvasElement>()

/** A sheep sprite `px` device pixels square (the body is about 80% of it). */
export function sheepSprite(px: number): HTMLCanvasElement {
  const size = Math.max(8, Math.round(px))
  const hit = cache.get(size)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')!
  const u = size / 2
  const cx = u - 0.1 * u
  const cy = u

  // Head and ears first, so the wool sits over the neck.
  ctx.fillStyle = COLOURS.ear
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(u + 0.5 * u, u + side * 0.22 * u, 0.15 * u, 0.07 * u, side * 0.5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = COLOURS.head
  ctx.beginPath()
  ctx.ellipse(u + 0.6 * u, u, 0.26 * u, 0.19 * u, 0, 0, Math.PI * 2)
  ctx.fill()

  // Wool: a ring of puffs around a centre puff, outlined then filled for a scalloped edge.
  const puffs: Array<[number, number, number]> = [[cx, cy, 0.46 * u]]
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    puffs.push([cx + Math.cos(a) * 0.4 * u, cy + Math.sin(a) * 0.33 * u, 0.25 * u])
  }
  ctx.fillStyle = COLOURS.woolEdge
  for (const [x, y, r] of puffs) {
    ctx.beginPath()
    ctx.arc(x, y, r + Math.max(1, 0.04 * u), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = COLOURS.wool
  for (const [x, y, r] of puffs) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  cache.set(size, c)
  return c
}

const dogs = new Map<string, HTMLCanvasElement>()

/**
 * A black-and-tan kelpie `px` device pixels square, running toward +x.
 * `stride` 0 or 1: the legs swap between strides, so drawing them in turn
 * makes it run.
 */
export function kelpieSprite(px: number, stride: 0 | 1): HTMLCanvasElement {
  const size = Math.max(8, Math.round(px))
  const key = `${size}:${stride}`
  const hit = dogs.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')!
  const u = size / 2
  ctx.translate(u, u)
  const blob = (x: number, y: number, rx: number, ry: number, colour: string, rot = 0) => {
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.ellipse(x * u, y * u, rx * u, ry * u, rot, 0, Math.PI * 2)
    ctx.fill()
  }

  // The silhouette twice: first grown and pale, a halo that keeps the dog
  // readable on grass and on the brown fence track alike; then the dog.
  const reach = stride === 0 ? 0.1 : -0.1
  const swing = stride === 0 ? 0.05 : -0.05
  const silhouette = (g: number, dark: string, tan: string) => {
    // Legs (tan), on a diagonal gait: front left with back right, then the other pair.
    for (const [x, y, k] of [[0.3, -0.21, 1], [0.3, 0.21, -1], [-0.34, -0.2, -1], [-0.34, 0.2, 1]] as const) {
      blob(x + reach * k, y, 0.13 + g, 0.065 + g, tan)
    }
    // Tail, swinging with the stride.
    blob(-0.68, swing, 0.24 + g, 0.075 + g, dark, stride === 0 ? 0.25 : -0.25)
    // Body, head and muzzle.
    blob(-0.04, 0, 0.5 + g, 0.24 + g, dark)
    blob(0.5, 0, 0.19 + g, 0.17 + g, dark)
    blob(0.69, 0, 0.12 + g, 0.09 + g, tan)
    // Pricked ears, pointing out and back.
    ctx.fillStyle = dark
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo((0.48 + g) * u, side * 0.08 * u)
      ctx.lineTo((0.36 - g) * u, side * (0.33 + g) * u)
      ctx.lineTo((0.32 - g) * u, side * 0.1 * u)
      ctx.closePath()
      ctx.fill()
    }
  }
  silhouette(0.05, COLOURS.kelpieHalo, COLOURS.kelpieHalo)
  silhouette(0, COLOURS.kelpie, COLOURS.kelpieTan)
  // Tan chest and brows, and the nose.
  blob(0.28, 0, 0.14, 0.15, COLOURS.kelpieTan)
  blob(0.57, -0.08, 0.035, 0.03, COLOURS.kelpieTan)
  blob(0.57, 0.08, 0.035, 0.03, COLOURS.kelpieTan)
  blob(0.8, 0, 0.04, 0.04, COLOURS.kelpie)
  dogs.set(key, c)
  return c
}
