# Changelog

All notable changes to Jumbuck (repo `Amhazing-Pty-Ltd/Jumbuck`, hosts
`jumbuck`, Workers `jball`). Format:
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), newest first.

## [Unreleased]

### Deploy steps

- **The next ff moves production to `jumbuck.amhazinggames.com`.** In order:
  1. **Before deploying**, install the live build in a kept browser profile:
     `STAGE=install OLD=https://jball.amhazinggames.com PROFILE=<scratch dir> node tools/test/moved.mjs`.
  2. Ff and `npm run deploy:production` as usual. The deploy claims the new
     hostname (Cloudflare adds its DNS record) and keeps `jball.`, which now
     redirects.
  3. Check `https://jumbuck.amhazinggames.com/api/health` answers
     `"env":"production"`, and that `https://jball.amhazinggames.com/` answers
     a 301 to it.
  4. Prove an install moves:
     `STAGE=revisit OLD=https://jball.amhazinggames.com NEW=https://jumbuck.amhazinggames.com PROFILE=<same dir> node tools/test/moved.mjs`.
  5. Run the live drive against `https://jumbuck.amhazinggames.com`.
  6. Point dash's monitor at the new address (dash `shared/monitors.ts`, on
     dash `dev`) and md-claude's portfolio row
     (`knowledge/projects/active-portfolio.md`). The monitor follows
     redirects, so until then it still passes through the old address.
  Then clear this block.

### Deploy procedure (standing)

- Both environments are deployed by hand: Workers Builds is not connected,
  so pushing `dev` or `main` deploys nothing. Each deploy is a bare command,
  and npm runs `tools/deploy-gate.mjs` first: HEAD must be exactly the
  remote branch with a clean tree, or it refuses.
- **After landing on `dev`:** check out `origin/dev`, then
  `npm run deploy:dev`. Check
  `https://jumbuck-dev.amhazinggames.com/api/health` answers `"env":"dev"`,
  then run the drive against the live site
  (`BASE=https://jumbuck-dev.amhazinggames.com OUT=shots/live npm run shots`):
  the zone injects an analytics beacon that only the live site shows.
- **Every ff to `main`:** fast-forward (`git push origin origin/dev:main`),
  check out `origin/main`, `npm run deploy:production`. Check
  `https://jumbuck.amhazinggames.com/api/health` answers `"env":"production"`
  with the right `version`, the menu footer carries the `main` sha, and
  `/robots.txt` allows crawling. No D1 yet, so no migrations to check.
- Uptime: dash watches production (`shared/monitors.ts`) from dash's next
  deploy after 20261207.

### Changed

- **New addresses**: `jumbuck.amhazinggames.com`, and the review site moves
  to `jumbuck-dev.`. The first addresses (`jball.`, `jball-dev.`) redirect
  to the same page at the new one. A copy installed from an old address
  gets a service worker that retires it, then reloads onto the new address
  once the player is on the menu. Chrome and Edge 149+ can move the
  home-screen install itself; elsewhere, install again from the new
  address. Best scores stay with the old address, because the browser keeps
  them per address.

## [0.1.0] — 2026-12-07

The first release: Jumbuck, our own fence-building arcade game, as an
installable web app at `jball.amhazinggames.com`. A pre-release sweep (engine
rules, game UI and input, Worker and PWA) found no blockers and nine things
worth fixing, all fixed before release with a test behind each.

**Highlights**

- Pen the mob: tap to build a fence that grows both ways, swipe or
  right-click to turn it, and claim 75% of the paddock to clear each level.
- Plays on a phone held either way and on a desktop: the paddock is dealt a
  shape that fits the screen, again at each new level.
- Installs to the home screen and plays offline; a new version reaches
  players without ending their run.

### Added

- **The game.** Jumbucks bounce around a paddock. Tap to start a fence that
  grows both ways from the tap until each end meets a fence; swipe across or
  up and down, right-click, press Space or R, or use the arrows button to
  turn it. A finished fence claims every patch of paddock with no jumbuck in
  it. A jumbuck that bumps a half still going up knocks that half down and
  costs a life, and one touch where the two halves start costs one life, not
  two. Claim 75% to clear the level. Level n has n + 1 jumbucks, n + 2 lives
  and 45 + 15n seconds; the clock running out costs a life and refills it.
  When a level clears on the same tick a fence is knocked down, the clear
  wins, as it does over the clock.
- **Scoring.** 10 × level for each cell claimed, and a clearing bonus for
  lives, seconds left and every percent over 75. The ten best scores are
  kept on the device (TinyBase in IndexedDB).
- **The engine** is pure TypeScript (`engine/`): seeded, a fixed 240 Hz
  step, no DOM. Tested for its rules, for determinism, and with a bot that
  measures the clear rate per level (12 seeds: level 1 100%, level 2 92%,
  level 3 75%). The same bot plays the menu's attract game.
- **Drawing** on a canvas: a cached paddock layer, rails and posts where
  fence meets paddock, claimed ground fading in, brand-yellow fences going
  up, splinters when one comes down, a red flash when a fence is refused,
  and a top-down jumbuck. Light and dark follow the system.
- **Phones.** Paddock shapes 36×18, 30×20, 20×30 or 18×34 (each 500 to 550
  open cells) dealt to fit the screen, at each new game and each new level;
  a phone on its side gets the HUD as a side column; 44 px controls. A thumb
  resting on the screen doesn't steal a tap, and a long-press doesn't turn
  the fence.
- **Keyboard.** Arrow keys aim, Enter builds, Space or R turns, Escape or P
  pauses; the game pauses itself when the tab is hidden. Browser shortcuts
  (Ctrl, Cmd, Alt) are left to the browser. A key still in flight as a run
  ends can't skip the result: the cleared and game-over buttons wait 600 ms.
- **Screens.** Menu with the best scores, How to play (shown once on the
  first run), pause, level cleared and game over. Reduced motion stills the
  attract game, the progress bar and the dialogs.
- **Installable PWA** (vite-plugin-pwa): plays offline once loaded, never
  caches `/api/`. A new build takes over open tabs and the page reloads into
  it once the player is back on the menu. Icons rendered from
  `tools/icons/art.svg.mjs`.
- **Worker** (`jball-dev`, `jball`): serves the app, answers `/api/health`,
  keeps dev out of search (`X-Robots-Tag: noindex`, `Disallow`), and sends
  the CSP and security headers from `public/_headers`, allowing the
  Cloudflare Web Analytics beacon the zone injects.
- **Checks.** The browser drive (`npm run shots`) at desktop, iPhone 13
  portrait and landscape and a dark-mode Pixel 7 (49 checks); the update
  check (`npm run update-check`); and a deploy gate that refuses anything
  but the exact remote branch on a clean tree.
