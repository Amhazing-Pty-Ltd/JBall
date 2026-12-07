// The update check: a new build must reach a returning player.
//
//   npm run update-check
//
// Builds the app twice with different build stamps (A and B), serves A, loads
// it and starts a run, then serves B and asks the service worker to update.
// B's worker must take over without the tab closing (skipWaiting and
// clientsClaim), the page must NOT reload while the run is on, and it must
// reload into B once the player is back on the menu (src/lib/update.ts).
// Before this existed a new build installed and then waited until every tab
// was closed, so a reload kept showing the old one. Exits non-zero on failure.
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const PORT = Number(process.env.PORT ?? 8896)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jball-update-'))
const build = (name, sha) => {
  const out = path.join(tmp, name)
  execSync(`npx vite build --outDir ${out} --emptyOutDir`, { stdio: 'ignore', env: { ...process.env, WORKERS_CI_COMMIT_SHA: sha } })
  return out
}
const dirA = build('a', 'aaaaaaa'.padEnd(40, '0'))
const dirB = build('b', 'bbbbbbb'.padEnd(40, '0'))
const entry = (dir) => fs.readdirSync(path.join(dir, 'assets')).find((f) => /^index-.*\.js$/.test(f))
const bundleA = entry(dirA)
const bundleB = entry(dirB)

let root = dirA
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' }
const server = http
  .createServer((req, res) => {
    let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname))
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, 'index.html')
    res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-cache' })
    fs.createReadStream(f).pipe(res)
  })
  .listen(PORT)
const BASE = `http://localhost:${PORT}`

let fails = 0
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)
  if (!ok) fails++
}
const browser = await chromium.launch()
try {
  const page = await (await browser.newContext()).newPage()
  let loads = 0
  page.on('load', () => loads++)
  const bundle = () => page.evaluate(() => [...document.scripts].map((s) => s.src).find((s) => s.includes('/assets/index-')) ?? '')

  await page.goto(BASE)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 })
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await page.getByRole('button', { name: /Let.s go/ }).click()
  await page.waitForTimeout(500)
  check((await bundle()).endsWith(bundleA), `playing build A (${bundleA})`)

  // Build B goes live while the player is mid-run.
  root = dirB
  const loadsBefore = loads
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update())
  await page.waitForFunction(
    async () => {
      const reg = await navigator.serviceWorker.getRegistration()
      return !!reg && !reg.installing && !reg.waiting
    },
    null,
    { timeout: 15000, polling: 250 },
  )
  await page.waitForTimeout(1500)
  const reg = await page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration()
    return { waiting: !!r?.waiting, active: r?.active?.state }
  })
  check(!reg.waiting && reg.active === 'activated', "build B's worker takes over without the tab closing")
  check(loads === loadsBefore && (await bundle()).endsWith(bundleA), 'no reload mid-run: still playing build A')

  // Back on the menu, the page reloads into build B.
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Quit to menu' }).click({ timeout: 5000 })
  for (let i = 0; i < 40 && !(await bundle().catch(() => '')).endsWith(bundleB); i++) await page.waitForTimeout(250)
  check((await bundle()).endsWith(bundleB), `on the menu the page reloads into build B (${bundleB})`)
  const footer = await page.getByText('build bbbbbbb').waitFor({ timeout: 10000 }).then(() => true, () => false)
  check(footer, 'the menu footer shows build B')
} catch (e) {
  check(false, `drive stopped: ${e.message.split('\n')[0]}`)
} finally {
  await browser.close()
  server.close()
  fs.rmSync(tmp, { recursive: true, force: true })
}
console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed')
process.exit(fails ? 1 : 0)
