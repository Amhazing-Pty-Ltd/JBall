// The jumbuck, drawn once per size into an offscreen canvas: a top-down sheep
// facing +x (woolly body, dark head, ears out to the sides).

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
  build: '#FFE800',
  buildEdge: '#3b2f0b',
  wool: '#fbfaf5',
  woolEdge: '#cfc9b8',
  head: '#2a2522',
  ear: '#3a332e',
  shadow: 'rgba(0, 0, 0, 0.18)',
  preview: 'rgba(255, 232, 0, 0.42)',
  previewEdge: 'rgba(59, 47, 11, 0.55)',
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
