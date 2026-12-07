// The icon artwork (one master): a top-down jumbuck on grass, a finished
// fence rail below it and a yellow fence going up beside it. `inset` scales
// the art toward the centre (maskable icons keep it in the middle 80%).

export function iconSvg({ size = 512, rounded = true, inset = 1 } = {}) {
  const wool = []
  const cx = 214, cy = 236
  wool.push([cx, cy, 90])
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    wool.push([cx + Math.cos(a) * 80, cy + Math.sin(a) * 66, 50])
  }
  const puffs = (r, fill) => wool.map(([x, y, rr]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rr + r}" fill="${fill}"/>`).join('')
  const posts = [64, 160, 256, 352, 448].map((x) => `<rect x="${x - 15}" y="379" width="30" height="30" fill="#4e2f14"/>`).join('')
  const art = `
    <rect x="0" y="0" width="512" height="512" fill="#7cb342"/>
    <rect x="0" y="394" width="512" height="118" fill="#e9c766"/>
    <rect x="0" y="384" width="512" height="20" fill="#7a4b24"/>
    <rect x="0" y="384" width="512" height="6" fill="#a8743f"/>
    ${posts}
    <rect x="440" y="40" width="36" height="344" fill="#3b2f0b"/>
    <rect x="445" y="40" width="26" height="344" fill="#FFE800"/>
    <g transform="rotate(-32 214 236)">
      <ellipse cx="368" cy="236" rx="52" ry="40" fill="#2a2522"/>
      <ellipse cx="338" cy="186" rx="36" ry="15" fill="#3a332e" transform="rotate(-32 338 186)"/>
      <ellipse cx="338" cy="286" rx="36" ry="15" fill="#3a332e" transform="rotate(32 338 286)"/>
      ${puffs(8, '#cfc9b8')}
      ${puffs(0, '#fbfaf5')}
    </g>`
  const scale = inset
  const off = (512 * (1 - scale)) / 2
  const clip = rounded ? `<clipPath id="r"><rect width="512" height="512" rx="112"/></clipPath>` : ''
  const bg = rounded ? '' : `<rect width="512" height="512" fill="#7cb342"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <defs>${clip}</defs>
  ${bg}
  <g${rounded ? ' clip-path="url(#r)"' : ''}><g transform="translate(${off} ${off}) scale(${scale})">${art}</g></g>
</svg>`
}
