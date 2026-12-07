// Render every icon the PWA needs from tools/icons/art.svg.mjs with the
// container's Chromium (house image pipeline: inline SVG, transparent page).
//   npm run icons
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { iconSvg } from './art.svg.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const jobs = [
  { file: 'icon-192.png', size: 192, rounded: true },
  { file: 'icon-512.png', size: 512, rounded: true },
  { file: 'icon-maskable-192.png', size: 192, rounded: false, inset: 0.8 },
  { file: 'icon-maskable-512.png', size: 512, rounded: false, inset: 0.8 },
  // iOS renders transparency as black: the touch icon is opaque and square.
  { file: 'apple-touch-icon.png', size: 180, rounded: false },
  { file: 'favicon-32.png', size: 32, rounded: true },
]

writeFileSync('public/favicon.svg', iconSvg({ size: 64, rounded: true }) + '\n')
const browser = await chromium.launch()
const page = await browser.newPage()
for (const j of jobs) {
  await page.setViewportSize({ width: j.size, height: j.size })
  await page.setContent(`<html><body style="margin:0;background:transparent">${iconSvg(j)}</body></html>`)
  await page.locator('svg').screenshot({ path: `public/${j.file}`, omitBackground: true })
  console.log(`public/${j.file}`)
}
await browser.close()
