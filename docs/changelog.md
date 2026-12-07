# Changelog

All notable changes to Jumbuck (repo `jball`). Format:
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), newest first.

## [Unreleased]

### Deploy steps

- **First ff (production has never been deployed):** create `main` at the
  ff result with `git push origin origin/dev:main`, then
  `npm run deploy:production` as a bare command (it builds first, and
  provisions the `jball.amhazinggames.com` custom domain). Check
  `https://jball.amhazinggames.com/api/health` answers
  `"env":"production"` with the right `version`, the page footer carries the
  `main` sha, and `/robots.txt` allows crawling. Then add production to
  dash's `shared/monitors.ts` with an `expect` string only a rendered page
  has.

### Deploy procedure (standing)

- Both environments are deployed by hand: Workers Builds is not connected,
  so pushing `dev` or `main` deploys nothing.
- **After landing on `dev`:** `git fetch origin dev && git merge-base
  --is-ancestor origin/dev HEAD` (HEAD at `origin/dev`, clean tree), then
  `npm run deploy:dev` as a bare command. Check
  `https://jball-dev.amhazinggames.com/api/health` answers `"env":"dev"`.
- **Every ff to `main`:** fast-forward (`git push origin origin/dev:main`),
  run the same ancestry gate with HEAD at `origin/main`, then
  `npm run deploy:production`. No D1 yet, so no migrations to check.

### Added

- **Jumbuck v0.1.0**, our own fence-building arcade game (20261207).
  Jumbucks bounce around a paddock; tap to build a fence that grows both ways
  from the tap, swipe or right-click to turn it. A finished fence claims
  every patch of paddock with no jumbuck in it; a jumbuck that hits an
  unfinished half knocks it down and costs a life. Claim 75% to clear the
  level. Level n has n + 1 jumbucks, n + 2 lives and 45 + 15n seconds; the
  clock running out costs a life and refills it. Score: 10 × level per cell
  claimed, and a clearing bonus for lives, time left and every percent over
  75.
- The engine is pure TypeScript (`engine/`): a seeded, fixed-step (240 Hz)
  simulation with no DOM, tested for its rules, for determinism, and with a
  bot that measures the clear rate per level (12 seeds: level 1 100%, level 2
  92%, level 3 75%). The same bot plays the menu's attract mode.
- Canvas drawing: a cached paddock layer, rails and posts where fence meets
  paddock, claimed ground fading in, brand-yellow fences going up, splinters
  when one is knocked down, a red flash when a fence is refused, and a
  top-down jumbuck sprite. Light and dark follow the system.
- Paddock shapes fit the screen (36×18, 30×20, 20×30 or 18×34, each 500 to
  550 open cells), and a phone on its side gets the HUD as a side column.
- Controls: tap, swipe, right-click, Space or R, the direction button,
  arrow keys and Enter; Escape or P pauses, and the game pauses itself when
  the tab is hidden.
- Menu, How to play (shown once on the first run), pause, level cleared and
  game over dialogs; the ten best scores kept on the device (TinyBase in
  IndexedDB).
- Installable PWA (vite-plugin-pwa, autoUpdate): works offline once loaded,
  never caches `/api/`. Icons rendered from `tools/icons/art.svg.mjs`.
- Worker (`jball-dev`, `jball`): serves the app, answers `/api/health`,
  serves a `Disallow` robots.txt and `X-Robots-Tag: noindex` on dev, and the
  security headers and CSP from `public/_headers`.
- Browser drive (`npm run shots`) against `wrangler dev`: desktop, iPhone 13
  portrait and landscape, and a dark-mode Pixel 7.
