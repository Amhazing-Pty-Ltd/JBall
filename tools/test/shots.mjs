// Drive the BUILT app in a real browser: behaviour checks plus screenshots at
// desktop, phone portrait and phone landscape, light and dark.
//
//   npx wrangler dev --port 8790 &          # builds, then serves dist/ through the Worker
//   BASE=http://localhost:8790 npm run shots # writes shots/*.png
//
// Run it against `wrangler dev`, not `vite preview`: only the Worker serves
// public/_headers, so only then does the CSP check mean anything.
// Exits non-zero on any failed check, page error or CSP refusal. Headless
// checks cannot see layout, so look at the pictures before landing anything.

import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium, devices } = require('playwright') // the container's global install

const BASE = process.env.BASE ?? 'http://localhost:8790'
const OUT = process.env.OUT ?? 'shots'
mkdirSync(OUT, { recursive: true })

let failures = 0
function check(ok, what) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`)
  if (!ok) failures++
}

function watchErrors(page, label) {
  page.on('pageerror', (e) => check(false, `${label}: page error ${e.message}`))
  page.on('console', (m) => {
    const t = m.text()
    if (m.type() === 'error' || /Content Security Policy|Refused to/.test(t)) check(false, `${label}: console ${m.type()}: ${t}`)
  })
}

const settle = (page, ms = 400) => page.waitForTimeout(ms)
const isAcross = (label) => label.startsWith('Fence direction: across')
const hud = (page, id) => page.getByTestId(`hud-${id}`).innerText()
const state = (page) =>
  page.evaluate(() => {
    const g = window.__jball.state
    return { level: g.level, lives: g.lives, claimed: g.claimed, status: g.status, fence: !!g.fence, w: g.w, h: g.h, score: g.score }
  })

/** Client coordinates of the middle of cell (cx, cy). */
async function cellPoint(page, cx, cy) {
  return page.evaluate(
    ([cx, cy]) => {
      const c = document.querySelector('canvas.paddock').getBoundingClientRect()
      const { s, ox, oy } = window.__jball.geometry
      return { x: c.left + ox + (cx + 0.5) * s, y: c.top + oy + (cy + 0.5) * s }
    },
    [cx, cy],
  )
}

/** Wait until the game reaches this status. */
async function waitStatus(page, status, ms = 4000) {
  const end = Date.now() + ms
  while ((await state(page)).status !== status && Date.now() < end) await settle(page, 20)
  return (await state(page)).status === status
}

/** Wait until no fence is going up (only one at a time can be built). */
async function waitIdle(page, ms = 6000) {
  const end = Date.now() + ms
  while ((await state(page)).fence && Date.now() < end) await settle(page, 100)
}

/** Park the mob: one jumbuck, nearly still, in the bottom-right corner. */
const parkMob = (page) =>
  page.evaluate(() => {
    const g = window.__jball.state
    g.balls = [{ x: g.w - 2.5, y: g.h - 2.5, vx: 0.01, vy: 0.01 }]
  })

async function startPlaying(page) {
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await settle(page)
  const lets = page.getByRole('button', { name: 'Let’s go', exact: true })
  if (await lets.isVisible().catch(() => false)) {
    await lets.click()
    await settle(page)
  }
}

async function desktop(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' })
  const page = await ctx.newPage()
  watchErrors(page, 'desktop')
  const res = await page.goto(BASE)
  check(res.ok(), 'desktop: page loads')
  check((await res.headers())['content-security-policy']?.includes("script-src 'self'"), 'desktop: CSP header is served')
  await settle(page, 800)
  check(await page.getByRole('heading', { name: 'Jumbuck' }).isVisible(), 'menu: title shows')
  await page.screenshot({ path: `${OUT}/desktop-menu.png` })

  // First Play shows the rules once.
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await settle(page)
  check(await page.getByRole('dialog', { name: 'How to play' }).isVisible(), 'first play: how to play opens')
  await page.screenshot({ path: `${OUT}/desktop-howto.png` })
  await page.getByRole('button', { name: 'Let’s go', exact: true }).click()
  await settle(page)
  check((await hud(page, 'level')) === '1', 'play: HUD shows level 1')
  check((await hud(page, 'lives')) === '3', 'play: HUD shows 3 lives')
  check((await hud(page, 'claimed')) === '0%', 'play: nothing claimed yet')
  const s0 = await state(page)
  check(s0.w > s0.h, 'desktop: the paddock is landscape')

  // Direction: the button, right-click and Space all turn the fence.
  const dir = page.getByRole('button', { name: /Fence direction/ })
  const label0 = await dir.getAttribute('aria-label')
  await dir.click()
  const label1 = await dir.getAttribute('aria-label')
  check(label0 !== label1, 'direction button turns the fence')
  const mid = await cellPoint(page, 5, 5)
  await page.mouse.click(mid.x, mid.y, { button: 'right' })
  check((await dir.getAttribute('aria-label')) === label0, 'right-click turns the fence')
  await page.keyboard.press('Space')
  check((await dir.getAttribute('aria-label')) === label1, 'Space turns the fence')

  // Build a fence along the left edge with the mob parked: it is claimed.
  await parkMob(page)
  if (isAcross(await dir.getAttribute('aria-label'))) await dir.click()
  const p1 = await cellPoint(page, 1, 3)
  await page.mouse.move(p1.x, p1.y)
  await settle(page, 150)
  await page.screenshot({ path: `${OUT}/desktop-aim.png` })
  await page.mouse.click(p1.x, p1.y)
  await settle(page, 150)
  check((await state(page)).fence, 'click starts a fence')
  await page.screenshot({ path: `${OUT}/desktop-building.png` })
  await settle(page, 2600)
  const s1 = await state(page)
  check(!s1.fence && s1.claimed === s1.h - 2, `fence finishes and claims its column (${s1.claimed} cells)`)
  check((await hud(page, 'claimed')) !== '0%', 'HUD shows ground claimed')
  check(Number((await hud(page, 'score')).replace(/,/g, '')) > 0, 'HUD score goes up')

  // A swipe across sets the direction and builds.
  const a = await cellPoint(page, 4, 4)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(a.x + 60, a.y + 4, { steps: 6 })
  await page.mouse.up()
  await settle(page, 100)
  check(isAcross(await dir.getAttribute('aria-label')), 'a sideways swipe sets the fence across')
  check((await state(page)).fence || (await state(page)).claimed > s1.claimed, 'the swipe builds a fence')
  await settle(page, 4000)

  // A jumbuck knocks a fence down: a life goes.
  await page.evaluate(() => {
    const g = window.__jball.state
    g.balls = [{ x: 7.5, y: 6.2, vx: 0, vy: 4 }]
  })
  await waitIdle(page)
  const lives0 = (await state(page)).lives
  // Across on row 10 from column 10: the left half grows into the jumbuck's path.
  const p2 = await cellPoint(page, 10, 10)
  if (!isAcross(await dir.getAttribute('aria-label'))) await dir.click()
  await page.mouse.click(p2.x, p2.y)
  await settle(page, 1200)
  check((await state(page)).lives === lives0 - 1, 'a jumbuck knocking a fence down costs a life')

  // Pause with the button, then with Escape.
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await settle(page)
  check(await page.getByRole('dialog', { name: 'Paused' }).isVisible(), 'pause button pauses')
  await page.screenshot({ path: `${OUT}/desktop-paused.png` })
  const t0 = await hud(page, 'time')
  await settle(page, 1300)
  check((await hud(page, 'time')) === t0, 'the clock stops while paused')
  await page.getByRole('button', { name: 'Resume', exact: true }).click()
  await settle(page)
  await page.keyboard.press('Escape')
  await settle(page)
  check(await page.getByRole('dialog', { name: 'Paused' }).isVisible(), 'Escape pauses')
  await page.getByRole('button', { name: 'Resume', exact: true }).click()
  await settle(page)

  // Clear the level: one jumbuck penned in the far corner, one long fence.
  await waitIdle(page)
  await parkMob(page)
  const s2 = await state(page)
  if (isAcross(await dir.getAttribute('aria-label'))) await dir.click()
  const p3 = await cellPoint(page, s2.w - 5, s2.h - 6)
  const before = await state(page)
  await page.mouse.click(p3.x, p3.y)
  // Enter pressed just as the level clears (a keyboard player building) must
  // not skip the result: the dialog's button waits a moment.
  // (The dialog takes a moment to mount and focus its button: press at 150 and 300 ms.)
  if (await waitStatus(page, 'cleared')) {
    await settle(page, 150)
    await page.keyboard.press('Enter')
    await settle(page, 150)
    await page.keyboard.press('Enter')
  }
  await settle(page, 400)
  const cleared = await page.getByRole('dialog', { name: 'Level 1 cleared' }).isVisible()
  check(cleared, 'claiming 75% clears the level, and Enter pressed as it clears does not skip the result')
  if (!cleared) {
    console.log('  before', JSON.stringify(before), 'after', JSON.stringify(await state(page)))
    await page.screenshot({ path: `${OUT}/FAIL-clear.png` })
    throw new Error('level did not clear')
  }
  await settle(page, 400) // the dialog's buttons wait 600 ms after it opens
  await page.screenshot({ path: `${OUT}/desktop-cleared.png` })
  await page.getByRole('button', { name: 'Next level', exact: true }).click()
  await settle(page)
  check((await hud(page, 'level')) === '2', 'next level is level 2')
  check((await state(page)).claimed === 0, 'level 2 starts with an open paddock')
  await page.screenshot({ path: `${OUT}/desktop-level2.png` })

  // Game over: last life, clock runs out. The score goes on the menu's board.
  await page.evaluate(() => {
    const g = window.__jball.state
    g.lives = 1
    g.timeLeft = 0.2
  })
  if (await waitStatus(page, 'over')) {
    await settle(page, 150)
    await page.keyboard.press('Space')
    await settle(page, 150)
    await page.keyboard.press('Enter')
  }
  await settle(page, 800)
  check(await page.getByRole('dialog', { name: 'Game over' }).isVisible() && (await state(page)).status === 'over', 'the last life ends the game, and Space or Enter as it ends does not skip the result')
  await page.screenshot({ path: `${OUT}/desktop-over.png` })
  const final = (await page.getByTestId('over-score').innerText()).trim()
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await settle(page, 600)
  check(await page.getByText('Best on this device').isVisible(), 'menu lists best scores')
  check(await page.getByRole('cell', { name: final, exact: true }).isVisible(), `menu shows the score just played (${final})`)
  await page.screenshot({ path: `${OUT}/desktop-menu-scores.png` })

  // Reload: scores are kept and the rules don't pop up again.
  await page.reload()
  await settle(page, 1000)
  check(await page.getByRole('cell', { name: final, exact: true }).isVisible(), 'scores survive a reload')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await settle(page)
  check(!(await page.getByRole('dialog', { name: 'How to play' }).isVisible()), 'how to play shows only the first time')

  // Offline: the service worker serves the app with no network.
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await settle(page, 800)
  check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'service worker controls the page')
  // Without these a new build installs and then waits until every tab is
  // closed, so returning players stay on the old one (src/lib/update.ts).
  const swText = await (await page.request.get(`${BASE}/sw.js`)).text()
  check(swText.includes('skipWaiting()') && swText.includes('clientsClaim()'), 'a new build takes over at once (sw.js calls skipWaiting and clientsClaim)')
  await ctx.setOffline(true)
  await page.reload()
  await settle(page, 800)
  check(await page.getByRole('heading', { name: 'Jumbuck' }).isVisible(), 'the app loads offline')
  await startPlaying(page)
  check((await hud(page, 'level')) === '1', 'a game starts offline')
  await ctx.setOffline(false)
  const cached = await page.evaluate(async () => {
    const out = []
    for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname)
    return out
  })
  check(cached.length > 0 && !cached.some((p) => p.startsWith('/api/')), `no API response is cached (${cached.length} entries)`)
  await ctx.close()
}

async function phone(browser, label, device, scheme) {
  const ctx = await browser.newContext({ ...device, colorScheme: scheme })
  const page = await ctx.newPage()
  watchErrors(page, label)
  await page.goto(BASE)
  await settle(page, 800)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
  check(!overflow, `${label}: no sideways scroll`)
  await page.screenshot({ path: `${OUT}/${label}-menu.png` })
  await startPlaying(page)
  const s = await state(page)
  const vp = page.viewportSize()
  check(vp.width >= vp.height ? s.w > s.h : s.h > s.w, `${label}: the paddock follows the screen's shape (${s.w}×${s.h})`)
  // A tap builds a fence.
  await parkMob(page)
  const p = await cellPoint(page, 1, 2)
  await page.touchscreen.tap(p.x, p.y)
  await settle(page, 150)
  check((await state(page)).fence, `${label}: a tap starts a fence`)
  await page.screenshot({ path: `${OUT}/${label}-play.png` })
  const tools = await page.evaluate(() =>
    [...document.querySelectorAll('.hud button')].map((b) => {
      const r = b.getBoundingClientRect()
      return { w: r.width, h: r.height, right: r.right }
    }),
  )
  check(tools.every((t) => t.w >= 44 && t.h >= 44 && t.right <= vp.width), `${label}: HUD buttons are 44 px and on screen`)

  if (label === 'phone-landscape') {
    // A thumb resting on the edge of the canvas must not steal a tap, whether
    // it lands during the tap or was there first; and lifting it builds nothing.
    // (CDP: a touchEnd lifts the points it lists.)
    const cdp = await ctx.newCDPSession(page)
    const box = await page.locator('canvas.paddock').boundingBox()
    const T = { x: box.x + box.width - 4, y: box.y + box.height - 30, id: 2 }
    const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    for (const order of ['thumb lands mid-tap', 'thumb resting first']) {
      await waitIdle(page)
      await parkMob(page)
      const open = await page.evaluate(() => {
        const g = window.__jball.state
        for (let y = 3; y < g.h - 3; y++) for (let x = 3; x < g.w - 3; x++) if (g.cells[y * g.w + x] === 0) return { x, y }
        return null
      })
      const A = { ...(await cellPoint(page, open.x, open.y)), id: 1 }
      if (order === 'thumb lands mid-tap') {
        await touch('touchStart', [A])
        await settle(page, 40)
        await touch('touchStart', [A, T])
      } else {
        await touch('touchStart', [T])
        await settle(page, 40)
        await touch('touchStart', [T, A])
      }
      await settle(page, 40)
      await touch('touchEnd', [A])
      await settle(page, 100)
      const built = (await state(page)).fence
      await touch('touchEnd', [T])
      check(built, `${label}: a tap builds with a resting thumb (${order})`)
    }
  }

  if (label === 'phone') {
    // Turned on its side between levels: the next level gets a paddock that fits.
    const before = await state(page)
    await page.evaluate(() => {
      const g = window.__jball.state
      g.fence = null
      g.status = 'cleared'
    })
    await page.setViewportSize({ width: vp.height, height: vp.width })
    await settle(page, 400)
    await page.evaluate(() => window.__jball.nextLevel())
    await settle(page, 300)
    const after = await state(page)
    check(after.w > after.h && after.level === 2 && after.score === before.score, `${label}: turned between levels, level 2 gets a wide paddock (${after.w}×${after.h}) and keeps the score`)
    await page.screenshot({ path: `${OUT}/${label}-turned.png` })
  }
  await ctx.close()
}

const browser = await chromium.launch()
try {
  await desktop(browser)
  await phone(browser, 'phone', devices['iPhone 13'], 'light')
  await phone(browser, 'phone-landscape', devices['iPhone 13 landscape'], 'light')
  await phone(browser, 'phone-dark', devices['Pixel 7'], 'dark')
} finally {
  await browser.close()
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed')
process.exit(failures ? 1 : 0)
