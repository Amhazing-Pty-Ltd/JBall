// The address move, proved in a real browser: a copy installed at the old
// address ends up at the new one, and the old address keeps no service worker.
// Two stages, either side of the deploy that moves the address:
//
//   STAGE=install OLD=https://jball-dev.amhazinggames.com PROFILE=<dir> node tools/test/moved.mjs
//   (deploy)
//   STAGE=revisit OLD=https://jball-dev.amhazinggames.com NEW=https://jumbuck-dev.amhazinggames.com \
//     PROFILE=<dir> node tools/test/moved.mjs
//
// PROFILE is a browser profile directory kept between the stages (a scratch
// directory, never the repo). Exits non-zero on a failed check.

import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright') // the container's global install

const { STAGE, OLD, NEW, PROFILE } = process.env
if (!STAGE || !OLD || !PROFILE || (STAGE === 'revisit' && !NEW)) {
  console.error('Set STAGE (install|revisit), OLD, PROFILE, and NEW for revisit.')
  process.exit(2)
}

let failed = 0
const check = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`)
  if (!ok) failed++
}

const ctx = await chromium.launchPersistentContext(PROFILE, { viewport: { width: 1280, height: 800 } })
const page = ctx.pages()[0] ?? (await ctx.newPage())

if (STAGE === 'install') {
  await page.goto(`${OLD}/`)
  const controlled = await page
    .waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 30_000 })
    .then(() => true, () => false)
  check(controlled, `${OLD} is controlled by its service worker`)
  const cached = await page.evaluate(async () => {
    let n = 0
    for (const key of await caches.keys()) n += (await (await caches.open(key)).keys()).length
    return n
  })
  check(cached > 0, `the build is cached on the device (${cached} entries)`)
} else {
  const newHost = new URL(NEW).host
  const trail = []
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) trail.push(f.url()) })
  let firstFromCache = null
  page.on('response', (r) => {
    if (firstFromCache === null && r.request().isNavigationRequest()) firstFromCache = r.fromServiceWorker()
  })
  await page.goto(`${OLD}/`).catch(() => {})
  check(firstFromCache === true, 'the old address first opens from the installed copy (its cache)')
  const arrived = await page
    .waitForURL((u) => u.host === newHost, { timeout: 90_000 })
    .then(() => true, () => false)
  check(arrived, `the installed copy ends up at ${NEW}`)
  console.log(`      navigations: ${trail.join(' → ')}`)
  if (arrived) {
    // The dev site's title starts "DEV · ", so look for the menu's Play button.
    const play = await page
      .getByRole('button', { name: 'Play', exact: true })
      .waitFor({ timeout: 30_000 })
      .then(() => true, () => false)
    check(play, `the game loads there (title "${await page.title()}", Play button showing)`)
  }

  // A fresh visit to the old address must now go to the network and redirect:
  // the old service worker has unregistered.
  const again = await ctx.newPage()
  let oldResponse = null
  again.on('response', (r) => {
    if (oldResponse === null && r.request().isNavigationRequest()) oldResponse = r
  })
  await again.goto(`${OLD}/`).catch(() => {})
  check(oldResponse !== null && !oldResponse.fromServiceWorker() && oldResponse.status() === 301,
    `a second visit to ${OLD} gets a 301 from the network (${oldResponse?.status()}, from cache: ${oldResponse?.fromServiceWorker()})`)
  check(new URL(again.url()).host === newHost, `and lands at ${NEW}`)
}

await ctx.close()
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed')
process.exit(failed ? 1 : 0)
