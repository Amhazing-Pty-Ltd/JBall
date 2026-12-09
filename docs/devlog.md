# Devlog

Readable narrative of how Jumbuck got here. New entries are written as
fragments in `docs/devlog/` (see its README) and rolled in here at release
time. Readers check this file **plus** any unconsolidated fragments.

## Ideas / backlog

- Check it on a real phone (iPhone and Android) on the dev site: touch
  feel, swipe threshold, the side HUD on a phone held sideways, installing
  to the home screen. Everything so far is emulated.
- On a real phone, check v0.2.0's three emulated guesses: that the paddock
  turns the same way as the glass (iOS Safari and Android Chrome report
  `screen.orientation.angle` as Playwright does), that the kelpies read as
  dogs, and that the direction button suits a thumb in either corner.
- On an iPhone, check the first fence of a session makes its yip. The audio
  wakes on the tap's release and on click as well as pointerdown, because
  iOS starts audio only inside a gesture; Chromium can't show whether that
  is enough.
- Sound ideas not built: a hammer as each post goes in, a quick mute in the
  HUD.
- Save a run in progress so a reload or a phone call doesn't end it.
- A leaderboard with accounts (the Insignia pattern: Better Auth, Google
  sign-in, D1, and a server replay of the run from its seed and moves, which
  the deterministic engine already allows).
- More paddock life as levels climb: a faster ram, a dog that pushes
  jumbucks, gates.
- Settle the name. "Jumbuck" is the working title; it lives in
  `shared/game.ts`, the manifest in `vite.config.ts`, and `index.html`.
- Parked from the v0.1.0 sweep (harmless today, worth a look when the
  engine next changes): a claim can emit an event for zero cells; a
  `fence-done` event can follow both halves having broken; a 2-cell half
  can finish one tick late.
- The game-over dialog's 600 ms guard shares its code with the cleared
  dialog's, but only the cleared one is mutation-proven: the drive stops
  at the clear. A drive that loses on purpose would prove the other.
- Analytics counts only first loads: once the service worker serves its
  own `index.html` the zone's beacon is never injected again. Ship our own
  beacon (`data-cf-beacon` with the site token) if real visit counts
  matter.

## Done

Consolidated at each cut; newest first.

- 20261209 @1443 — **v0.2.0 cut** (Harry: "Ff", then "And cut"; a cut contains its ff). Ships everything since v0.1.0: the address move (already in production since the ff of 20261207) and Harry's next-version list (sound, kelpies, the turning paddock, the cog, the corner button), which he had reviewed on the dev site. Pre-release sweep with three reviewers (the engine and the turn; sound and settings; drawing, UI and the Worker), each checking its findings against the code: no blockers, six minor faults, all fixed with a test that fails without the fix. (1) **A landscape-to-landscape flip resizes nothing**, so `fit()` never saw it and the angle the next turn is measured from went stale: turning back to portrait went against the glass. The controller now keeps a half turn's angle from the orientation change event (`angleAfterChange`) and leaves a quarter turn to `fit()`, whose resize can land before or after the event. The drive flips with CDP (`Emulation.setDeviceMetricsOverride`, `landscapeSecondary` 270) and fails without the listener. (2) iOS before 16.4 has no `screen.orientation`, so every turn went clockwise; `angleOf` reads `window.orientation` (positive anticlockwise, like the angle). (3) **The same sound twice at once doubled past full scale**: both halves of a fence can send a knock, or a claim, on one tick. One frame's events now sound each name once (`soundsFor`). My own render of every mix then found that three different sounds at once can clip too (claim + knock + a refused tap, up to 1.19, and it varies run to run because the knock is noise), while every pair stays under 0.85. So the player lets at most two start within 50 ms (`roomAt`, `MAX_TOGETHER`), and `npm run sounds` renders every mix of up to that many and fails on a clip; with three allowed, four mixes clip. (4) A half that finishes as it starts claims one cell and played a reward note with the yip; a claim of one cell is silent now. (5) `wake()` checked only the master switch and skipped the user-activation guard: a tap at volume 0 kept the audio hardware awake for 8 s, and the first touch logged an autoplay warning. It now needs something audible (`anyAudible`) and an activated page, and wakes on `pointerup` and `click` as well (iOS insurance, unproven in Chromium; backlog). (6) **Mantine's focus ring is the primary colour**, the brand yellow, 1.25:1 on the white dialog, and the switches and slider were yellow on white too: the Merino lesson again. Inside dialogs they take `--control-on`, the HUD's dark green in light mode (11.8:1) and the yellow in dark; the drive measures the ring on a switch and on the slider and fails at 1.25:1 with the fix undone. Guides: `switch`, `slider`, `dark-mode`. Version 0.2.0 in `package.json`, `package-lock.json` and `shared/version.ts`. Gates: lint, 71 tests, build, `npm run sounds`, drive 89/89 against `wrangler dev`.
- 20261209 @0935 — **Sound, kelpies, the turning paddock, the cog and the
  corner button** (Harry's list "for next version"; on `dev` for review, no
  ff, no cut). Built on `feature/kelpies`.
  - **Sound** follows Insignia exactly: recipes as data in
    `src/sound/sounds.ts`, Insignia's synth unchanged in `synth.ts`, the
    player in `sfx.ts`. It wakes on a capture-phase pointerdown or keydown,
    makes nothing before the first user gesture, suspends after 8 s of quiet
    and when the page is hidden, sets `audioSession.type = 'ambient'`, and has
    no compressor. Settings are one JSON value in TinyBase (`sound`), parsed
    field by field. A clear lands in the same batch as the claim that made it,
    so the claim note is held back and the whistle plays alone. Each half of a
    fence claims as it finishes, so the first half's note still plays (the
    drive allows one claim note before the whistle). `npm run sounds`
    (`tools/sounds/render.mjs`) bundles the real synth with esbuild, renders
    every sound through an OfflineAudioContext at full volume, writes WAVs to
    `shots/sounds/` and fails at a peak of 0.99. Peaks are 0.30 to 0.49.
  - **The fence look.** The engine now keeps a `fenced` layer (the boundary
    and every finished half) apart from claimed hay. The renderer draws fenced
    cells as the brown track with a rail wherever fence meets paddock and a
    post at alternate corners, so a new fence is the boundary fence. The
    kelpie is a cached sprite with two strides, 1.8 cells long and drawn
    0.62 cells ahead of each growing end. At 1.2 cells with no outline it
    read as a black dot on a phone; a pale halo pass under the silhouette
    fixed that on grass and on the track.
  - **The turn** (`rotateGame` in the engine; `turnFor`, `needsTurn` in
    `src/game/layout.ts`). Clockwise: cell (x, y) goes to (h-1-y, x), a point
    to (h-y, x), a velocity to (-vy, vx); anticlockwise is three of those. The
    direction comes from `screen.orientation.angle`: +90 means the phone
    turned anticlockwise, so the paddock turns anticlockwise with the glass.
    No change in angle (a desktop window resized) turns it clockwise.
    Playwright gives a mobile landscape viewport angle 90 and portrait 0, so
    the drive tries both directions and checks where the jumbuck lands. **Still
    to prove on a real phone**: that iOS Safari and Android Chrome report the
    angle the way the emulation does.
  - **The direction button** floats in the stage's bottom corner (60 px, 12 px
    in). `layoutFor` keeps that corner clear by fitting the paddock either
    above the button's row or beside its column, whichever gives bigger cells,
    and `bestField` deals the shape with the biggest cells around it. Touch is
    `(pointer: coarse)`: on touch the setting is the corner, on a desktop it is
    show or hide. Setting `controls` in TinyBase. Keep `--dir-size` and
    `--dir-margin` in `src/index.css` in step with `DIR_BUTTON_PX` and
    `DIR_MARGIN_PX`.
  - **Brand:** the footer bulb was the 2021 kit and the repo had no brand
    line. It now carries the 2026 light/dark pair (`20261208-one-yellow`).
    The game's own icons are its own mark, so the PWA set does not change.
  - Guides: `form-factor-adaptation`, `slider`, `switch`.
  - Verified: lint, 65 tests (bot clear rates unchanged: L1 100%, L2 92%,
    L3 75%), build, and the drive against `wrangler dev`: 86 checks, among
    them the button's corner and size, its distance from the paddock, hiding
    it, moving it left, the turn both ways mid-build, sound marks for each
    event, and a muted kind staying quiet.
- 20261207 @2323 — **Ff: production moves to `jumbuck.amhazinggames.com`.**
  Harry's "ff" took `main` from 800cd6a to 4f7ffc5 (the address move plus
  docs); `npm run deploy:production` from a clean `origin/main` checkout,
  version 907eef11, claimed `jumbuck.` and kept `jball.`. Checks: health
  answers `"env":"production"` at 0.1.0, the bundle carries 4f7ffc5,
  robots.txt allows crawling with no `X-Robots-Tag`, and the old address
  answers a 301 (query kept), its retiring `sw.js` and the origin-migration
  file. `tools/test/moved.mjs` passed 5/5: a profile that installed the old
  production build before the deploy opened `jball.` from its cache, moved
  itself to `jumbuck.`, showed the Play button there, and a second visit got
  a network 301. The live drive passed 49/49 on its second run.
  Gotcha: **the first drive against each new hostname lost a request to the
  session proxy** (`ERR_TUNNEL_CONNECTION_FAILED`, a different stage each
  time), and twelve fresh loads straight afterwards were all clean. Most
  likely cause: both names were probed before they existed, and resolvers
  may keep a "no such name" answer for up to 30 minutes (Cloudflare's
  negative TTL), so some of the proxy's resolvers were still giving the
  stale answer. Visitors who never looked the name up are unaffected.
  Don't probe a hostname before creating it, or allow half an hour.
  dash's monitor entry moved to the new address on dash `dev` (ed64ee6,
  `checkTarget` ok against it) and md-claude's portfolio row updated
  (403b565). Next: dash's ff puts the monitor live.
- 20261207 @2315 — **The hosts move to `jumbuck`** (Harry asked to rename the
  URLs after the repo rename). Dev is live at `jumbuck-dev.amhazinggames.com`;
  production moves on the next ff, with its steps under `[Unreleased]` →
  Deploy steps in the changelog. The Workers keep their names (`jball`,
  `jball-dev`), each holding the new address first and the old one second.
  The old address answers a 301 to the same path on `APP_URL`, with two
  exceptions. `/sw.js` gets a service worker that empties the caches and
  unregisters: an installed copy runs from its cache and never sees a
  redirect, and the page's own update hook (`src/lib/update.ts`) then
  reloads it on the menu, so it never ends a run.
  `/.well-known/web-app-origin-association` allows the new app, whose
  manifest gains `id` and `migrate_from`, to take over the install in Chrome
  and Edge 149+. Guide: `migrate-web-app-origin`. Best scores stay with the
  old address (IndexedDB is per origin); acceptable on launch day.
  Decisions and gotchas:
  - **Production now runs the Worker on every request.** `run_worker_first`
    matches paths, not hosts, so it was the only way for `jball.` to
    redirect. It can go back to `["/api/*", "/robots.txt"]` if the old
    address is ever retired.
  - **`wrangler dev` presents every request as the FIRST route.** With the
    old address listed first, the local app answered a 301 to the live dev
    site (proved with a swapped throwaway config). `worker/config.test.ts`
    pins the order.
  - Proved live on dev with `tools/test/moved.mjs`. A profile installed the
    old build at `jball-dev.` before the deploy; after it, the same profile
    opened `jball-dev.` from its cache, moved itself to `jumbuck-dev.`, and
    a second visit got a 301 from the network (the old worker had gone).
    The script's "game loads there" check failed on that run only because
    it expected the title to start "Jumbuck" and the dev title starts
    "DEV · "; it now looks for the Play button, tried on both live sites.
  - The live drive against `jumbuck-dev.` passed 49/49 on the second run.
    The first run lost a request to the session proxy
    (`ERR_TUNNEL_CONNECTION_FAILED`) on the phone stage, and that page never
    loaded. That was the proxy, not the site.
  - The git remote still pointed at `JBall` (GitHub was redirecting);
    it is now `Amhazing-Pty-Ltd/Jumbuck`.
  - Next: Harry's ff moves production; after it, point dash's monitor and
    md-claude's portfolio row at `jumbuck.amhazinggames.com`.
- 20261207 @1845 — **v0.1.0 in production.** `Release v0.1.0` (800cd6a) landed on `dev`, then the first ff created `main` (`git push origin origin/dev:main`). Production deployed by hand from a clean `origin/main` checkout with `npm run deploy:production` (the deploy gate passed; version 58a74c29), then dev redeployed from the same sha (d43a1f83). The tag push hung up ("remote end hung up unexpectedly"), so the release handle is branch `v0.1.0`. Checks on production: `/api/health` answers `"env":"production","version":"0.1.0"`; the bundle carries 800cd6a; no `X-Robots-Tag`, and robots.txt ends with our `Allow: /`; the CSP is served; and the drive passed 49/49 (`BASE=https://jball.amhazinggames.com OUT=shots/prod`), with every shot looked at. Settled: **the zone injects the analytics beacon on production too**, though there pages are Worker-free static assets, so the CSP allowance is needed in both environments. Found mid-cut: the GitHub repo had been renamed to `Amhazing-Pty-Ltd/Jumbuck` (the push output named the new home); the remote now points there. dash: the Jumbuck monitor entry and a fragment pushed to dash `dev` (3695256, a387e58), proved with `checkTarget` against the live site; it watches once dash is ff'd and deployed. Next: Harry plays it on a real phone; dash ff for the monitor.
- 20261207 @1830 — **v0.1.0 cut** (Harry: "Cut and ff when done"). Pre-release sweep with three reviewers (engine rules; game UI and input; Worker, PWA and deploy), each checking its findings against the code. No blockers; nine fixes, each with a test that fails without it. (1) **A new build never reached an open tab**: vite-plugin-pwa only sets `skipWaiting` and `clientsClaim` when it injects the registration, and we register from `main.tsx`, so a waiting worker sat until every tab closed. Set both by hand in `vite.config.ts`; the reload that follows waits for the menu (`src/lib/update.ts`) so it never ends a run. `npm run update-check` builds twice and proves build B reaches a returning player. (2) **One jumbuck could cost two lives**, by touching both halves where they start on one tick; `buildFence` now settles the tick (every knock and finish recorded, then claims, then one life per jumbuck). (3) **A clear lost to a knock on the same tick**, depending on which half was which; a clear now wins, whichever half. (4) **A thumb resting on the screen stole the next tap.** The first fix (ignore a second pointer) was wrong: the reviewer's CDP repro lifted the thumb, not the tapping finger, because `Input.dispatchTouchEvent` `touchEnd` lifts the points it lists. The rule now: when one finger lifts, any finger still down is resting and its release builds nothing. (5) **Space or Enter in flight skipped the result**: the cleared and game-over buttons ignore presses for 600 ms, and the drive presses at 150 and 300 ms to prove it (pressing before the dialog mounted passed on the old code). (6) Turning the phone between levels kept the old paddock shape: `nextLevel` re-deals with `fieldFor`. (7) A long-press on Android fired `contextmenu` and turned the fence; touch no longer does. (8) Ctrl, Cmd and Alt shortcuts went to the game; they go to the browser now. (9) The dialogs read live state and could show the next level's numbers; they render a snapshot taken at the event. Also: **a deploy gate** (`tools/deploy-gate.mjs`, run by npm before both deploys) refuses anything but HEAD exactly `origin/dev` or `origin/main` on a clean tree, because the build compiles the working tree as it stands; and the zone's injected Web Analytics beacon is allowed by the CSP (the live drive caught the refusal). Gates: lint, 29 tests, build, drive 49/49 against `wrangler dev`, update check.
- 20261207 @1320 — **Jumbuck v0.1.0 built and on dev** (Harry: "Lets create a JezzBall clone … Do as PWA on cloudflare as jball.Amhazinggames.Com … Think react"). React over Godot: the game is a small canvas engine in TypeScript, so a Godot web build (about 9 MB of wasm, first-draw shader freezes, a toolchain in every cloud session) buys nothing here; this bundle is about 154 KB gzipped. Not a copy of any existing game: our own name (Jumbuck, "Pen the mob"), sheep in a paddock, our own art and rules tuning; repo and hosts stay `jball`. Stack is Insignia's minus accounts and Hono: Vite, React 19, Mantine 9 with brand yellow as the primary colour (`autoContrast` for dark text on it), TinyBase in IndexedDB for best scores, vite-plugin-pwa registered from `main.tsx` so the CSP keeps `script-src 'self'`, and a plain Worker with static assets. Decisions and gotchas: (1) **box against box everywhere**: a circle test for fences and a box test for solid cells let a fence finish over a jumbuck's corner and trap it inside solid ground. (2) The sprite is drawn at 1.25 cells; at 1 cell fences fell before the sheep visibly touched them. (3) **The paddock shape fits the screen** (`fieldFor`: 36×18, 30×20, 20×30, 18×34, each 500 to 550 open cells so difficulty barely moves); a new game picks its shape on the next frame, after the HUD has mounted, or it fits the space the menu had. (4) A phone on its side gets the HUD as a side column below 520 px tall. (5) Mantine's `yellow` is orange-ish: a brand tuple with `#ffe800` at shade 6 replaced every `color="yellow"`. (6) Collision and claims are tested in `engine/engine.test.ts`; the bot clear-rate test took 70 s until the board was precomputed per turn and the bot acted every 48 ticks (now about 9 s). (7) The drive runs against `wrangler dev`, because only the Worker serves `public/_headers` (CSP check real), and checks the service worker serves the game offline. Guides read: `form-factor-adaptation` (touch targets, safe areas, labels), `motion` (reduced motion freezes the attract game and the progress transition), `dark-mode` (`color-scheme`, system palette, `<picture>` for the bulb). Gates: lint, 24 tests, build, and the browser drive at desktop, iPhone 13 portrait and landscape and a dark Pixel 7. Next: Harry plays it on a real phone at the dev site, then "ff" for production.
