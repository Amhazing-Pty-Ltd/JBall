# Devlog

Readable narrative of how Jumbuck got here. New entries are written as
fragments in `docs/devlog/` (see its README) and rolled in here at release
time. Readers check this file **plus** any unconsolidated fragments.

## Ideas / backlog

- Check it on a real phone (iPhone and Android) on the dev site: touch
  feel, swipe threshold, the side HUD on a phone held sideways, installing
  to the home screen. Everything so far is emulated.
- Sound: a hammer for posts, a bleat when a fence comes down, a gate latch
  on a claim; off by default, with a mute button in the HUD.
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

- 20261207 @1830 — **v0.1.0 cut** (Harry: "Cut and ff when done"). Pre-release sweep with three reviewers (engine rules; game UI and input; Worker, PWA and deploy), each checking its findings against the code. No blockers; nine fixes, each with a test that fails without it. (1) **A new build never reached an open tab**: vite-plugin-pwa only sets `skipWaiting` and `clientsClaim` when it injects the registration, and we register from `main.tsx`, so a waiting worker sat until every tab closed. Set both by hand in `vite.config.ts`; the reload that follows waits for the menu (`src/lib/update.ts`) so it never ends a run. `npm run update-check` builds twice and proves build B reaches a returning player. (2) **One jumbuck could cost two lives**, by touching both halves where they start on one tick; `buildFence` now settles the tick (every knock and finish recorded, then claims, then one life per jumbuck). (3) **A clear lost to a knock on the same tick**, depending on which half was which; a clear now wins, whichever half. (4) **A thumb resting on the screen stole the next tap.** The first fix (ignore a second pointer) was wrong: the reviewer's CDP repro lifted the thumb, not the tapping finger, because `Input.dispatchTouchEvent` `touchEnd` lifts the points it lists. The rule now: when one finger lifts, any finger still down is resting and its release builds nothing. (5) **Space or Enter in flight skipped the result**: the cleared and game-over buttons ignore presses for 600 ms, and the drive presses at 150 and 300 ms to prove it (pressing before the dialog mounted passed on the old code). (6) Turning the phone between levels kept the old paddock shape: `nextLevel` re-deals with `fieldFor`. (7) A long-press on Android fired `contextmenu` and turned the fence; touch no longer does. (8) Ctrl, Cmd and Alt shortcuts went to the game; they go to the browser now. (9) The dialogs read live state and could show the next level's numbers; they render a snapshot taken at the event. Also: **a deploy gate** (`tools/deploy-gate.mjs`, run by npm before both deploys) refuses anything but HEAD exactly `origin/dev` or `origin/main` on a clean tree, because the build compiles the working tree as it stands; and the zone's injected Web Analytics beacon is allowed by the CSP (the live drive caught the refusal). Gates: lint, 29 tests, build, drive 49/49 against `wrangler dev`, update check.
- 20261207 @1320 — **Jumbuck v0.1.0 built and on dev** (Harry: "Lets create a JezzBall clone … Do as PWA on cloudflare as jball.Amhazinggames.Com … Think react"). React over Godot: the game is a small canvas engine in TypeScript, so a Godot web build (about 9 MB of wasm, first-draw shader freezes, a toolchain in every cloud session) buys nothing here; this bundle is about 154 KB gzipped. Not a copy of any existing game: our own name (Jumbuck, "Pen the mob"), sheep in a paddock, our own art and rules tuning; repo and hosts stay `jball`. Stack is Insignia's minus accounts and Hono: Vite, React 19, Mantine 9 with brand yellow as the primary colour (`autoContrast` for dark text on it), TinyBase in IndexedDB for best scores, vite-plugin-pwa registered from `main.tsx` so the CSP keeps `script-src 'self'`, and a plain Worker with static assets. Decisions and gotchas: (1) **box against box everywhere**: a circle test for fences and a box test for solid cells let a fence finish over a jumbuck's corner and trap it inside solid ground. (2) The sprite is drawn at 1.25 cells; at 1 cell fences fell before the sheep visibly touched them. (3) **The paddock shape fits the screen** (`fieldFor`: 36×18, 30×20, 20×30, 18×34, each 500 to 550 open cells so difficulty barely moves); a new game picks its shape on the next frame, after the HUD has mounted, or it fits the space the menu had. (4) A phone on its side gets the HUD as a side column below 520 px tall. (5) Mantine's `yellow` is orange-ish: a brand tuple with `#ffe800` at shade 6 replaced every `color="yellow"`. (6) Collision and claims are tested in `engine/engine.test.ts`; the bot clear-rate test took 70 s until the board was precomputed per turn and the bot acted every 48 ticks (now about 9 s). (7) The drive runs against `wrangler dev`, because only the Worker serves `public/_headers` (CSP check real), and checks the service worker serves the game offline. Guides read: `form-factor-adaptation` (touch targets, safe areas, labels), `motion` (reduced motion freezes the attract game and the progress transition), `dark-mode` (`color-scheme`, system palette, `<picture>` for the bulb). Gates: lint, 24 tests, build, and the browser drive at desktop, iPhone 13 portrait and landscape and a dark Pixel 7. Next: Harry plays it on a real phone at the dev site, then "ff" for production.
