# Changelog

All notable changes to Jumbuck (repo `Amhazing-Pty-Ltd/Jumbuck`, hosts
`jumbuck`, Workers `jball`). Format:
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), newest first.

## [Unreleased]

### Deploy steps

- Nothing pending.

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
- Uptime: dash watches production (`shared/monitors.ts`), live since
  dash's ff of 20261209.

## [0.2.0] — 2026-12-09

Sound, kelpies and a paddock that turns with the phone, at Jumbuck's new
address. A pre-release sweep (the engine and the turn; sound and settings;
drawing, UI and the Worker) found no blockers and six minor faults, all
fixed before release with a test behind each.

**Highlights**

- Sound, made on the device: a yip, a note for each patch claimed, a
  whistle at a clear, a knock when a fence comes down. Settings has a
  switch for each kind and a volume slider.
- Two kelpies run each fence out, and the fence they leave is the
  paddock's own post-and-rail fence.
- Turn the phone mid-game and the paddock turns a quarter with it.
- One cog pauses and opens the settings; the direction button sits in a
  bottom corner, left or right on a phone, hideable on a desktop.
- The game lives at `jumbuck.amhazinggames.com`; the first address
  redirects.

### Added

- **Sound.** Synthesised on the device with Web Audio, so there is nothing
  to download and it works offline (the Insignia pattern). A yip as the
  kelpies set off; a note when ground is claimed, climbing the scale as the
  paddock fills; a whistle and a run when a level clears, and a longer one
  for a new best; a knock and a bleat when a fence comes down; a buzz for a
  fence that can't start; beeps when the clock runs out; a falling tune at
  game over. Settings has a master switch, a volume slider and a switch for
  each kind (building, rewards, mishaps), each with a sample to hear. One
  frame's events sound each once and at most two sounds start together, so
  nothing passes full scale. `npm run sounds` renders every sound, and
  every mix that can start together, to WAVs and fails if one would clip.
- **Kelpies.** Two black-and-tan kelpies run each fence out, one pulling
  each end, and the fence they leave is the same post-and-rail fence as the
  paddock's boundary, not a yellow bar.
- **The paddock turns with the phone.** Turn a phone between portrait and
  landscape mid-game and the paddock turns a quarter with it, the way the
  glass turned, so it keeps filling the screen. The fence going up, the
  ground, the score and the lives all carry on.
- **The cog.** One button pauses and opens the settings (P and Escape still
  pause). Settings also open from the menu.
- **The direction button** moves to the bottom-right corner of the paddock's
  screen, where a thumb rests, and the paddock is laid out to keep clear of
  it. On a phone it can sit bottom left instead (where a thumb joystick
  usually goes); on a desktop it can be hidden, since Space and right-click
  turn the fence too.

### Changed

- **New addresses**: `jumbuck.amhazinggames.com`, and the review site moves
  to `jumbuck-dev.`. The first addresses (`jball.`, `jball-dev.`) redirect
  to the same page at the new one. A copy installed from an old address
  gets a service worker that retires it, then reloads onto the new address
  once the player is on the menu. Chrome and Edge 149+ can move the
  home-screen install itself; elsewhere, install again from the new
  address. Best scores stay with the old address, because the browser keeps
  them per address.
- **The Amhazing mark** in the menu footer is the 2026 bulb, a light and
  dark pair (md-claude brand change `20261208-one-yellow`).
- On a phone on its side, the HUD column puts the cog at the top, away from
  the direction button.
- In light mode the settings' switches, volume slider and keyboard focus
  ring are the HUD's dark green: the brand yellow measured 1.25:1 on the
  white dialog. Dark mode keeps the yellow.

### Fixed (pre-release sweep)

- Flipping a phone from one landscape to the other, then turning it back
  to portrait, turned the paddock against the glass: the flip resizes
  nothing, so the angle the turn was measured from went stale.
- iOS before 16.4 (no `screen.orientation`) always turned the paddock
  clockwise; it now reads `window.orientation`.
- Two of the same sound at once (a knock on both halves of a fence, a claim
  as both halves finish) could pass full scale at full volume.
- A claim note played the moment a fence started against another fence,
  before any ground was penned.
- With the volume at 0 or every kind switched off, each tap still woke the
  audio hardware for eight seconds. Audio now also wakes on the release of
  a tap, which is when iPhones allow it.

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
