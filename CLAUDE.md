# CLAUDE.md: working notes for Jumbuck

Jumbuck is a fence-building arcade game: jumbucks bounce around a paddock and
the player builds fences to pen them into less and less of it. Claim 75% to
clear a level. It is our own game in the wall-building genre, with its own
name, art and rules tuning: never copy another game's name, art, levels or
look into it. It is an installable, offline-first PWA. House conventions live
in [md-claude](https://github.com/Amhazing-Pty-Ltd/md-claude) `CLAUDE.md`; this
file holds only what is specific to this repo.

Address the user as "mate" at least once in every reply (the context canary).

Brand: adopted md-claude brand change 20261208-one-yellow
(the menu footer's mark; the game's icons are its own. Check the feed,
`md-claude/assets/brand/CHANGES.md`, before any UI work and any ff or cut.)

## Repo class and workflow

- **App class: `dev` → `main`, two hosted environments** (md-claude "Games &
  apps"). `dev` deploys to the review site, `main` to production. Harry
  reviews the dev site, then says **"ff"**; **"cut"** releases. Never ff, cut
  or bump the version yourself.
- Shared zone, so the hosts are `jumbuck-dev.amhazinggames.com` (dev) and
  `jumbuck.amhazinggames.com` (production). Never link the dev site publicly.
  The first addresses, `jball-dev.` and `jball.`, stay on the same Workers
  and redirect (see Gotchas).
- Worker names: `jball` (production), `jball-dev` (dev); they kept their
  first names. Bare `wrangler deploy` is dev; `--env production` is
  production.
- **No pull requests, ever.** Integrate by merge or fast-forward on the
  command line. Big features go on `feature/<name>` off `dev`.
- **Versions** start at v0.1.0. The number lives in `package.json` and
  `shared/version.ts` (a test keeps them equal) and moves only on a cut.
  Tag pushes are blocked from sessions, so a cut pushes a release branch
  (`git push origin refs/heads/vX.Y.Z:refs/heads/vX.Y.Z`).
- **Deploys are by hand**: Workers Builds is not connected, so a push deploys
  nothing. Redeploy dev with `npm run deploy:dev` after landing, and
  production with `npm run deploy:production` after each ff, each as a bare
  command. npm runs `tools/deploy-gate.mjs` first: HEAD must be exactly
  `origin/dev` (or `origin/main`) with a clean tree, because the build
  compiles the working tree as it stands. Steps in `docs/changelog.md` →
  Deploy procedure.

## Current state (20261207)

- The GitHub repo is **`Amhazing-Pty-Ltd/Jumbuck`** (renamed from `JBall`
  on 20261207; the old name redirects). The hosts moved to `jumbuck` the
  same day; the Worker names and the npm package stay `jball`. Default
  branch `dev`.
- **Last cut: v0.1.0** (20261207), the first release: the release branch
  `v0.1.0` sits at 800cd6a. **Last ff: 4f7ffc5** (20261207), the address
  move.
- **Both environments are live**, deployed by hand from the session.
  Production is at `jumbuck.amhazinggames.com` (moved on the ff of
  20261207, 4f7ffc5, version 907eef11) and dev at
  `jumbuck-dev.amhazinggames.com`. `jball.` and `jball-dev.` redirect to
  them, and `tools/test/moved.mjs` proved an installed copy moves itself on
  both. The drive passed 49/49 against the new production address.
- No accounts, no D1, no leaderboard yet: the Worker serves the PWA, answers
  `/api/health` and keeps dev out of search.
- Uptime: dash watches production at the new address (`shared/monitors.ts`,
  live since dash's ff of 20261209 at 3800087, version 2b77d6af; first
  check up, HTTP 200).

## Stack (Insignia/SpellRR pattern, minus accounts)

Vite + React 19 + TypeScript, Mantine 9 (brand yellow `#FFE800` as the
primary colour), Tabler icons, TinyBase MergeableStore persisted to IndexedDB
(best scores, the how-to-play flag), vite-plugin-pwa (autoUpdate, registered
from `main.tsx` so the CSP keeps `script-src 'self'`), and a plain Worker
(no Hono yet) with static assets.

**The game is not React.** The engine is pure TypeScript and draws on a
`<canvas>`; React only renders the HUD, menu and dialogs, and hears from the
game through callbacks when a HUD number changes. Never re-render React per
frame.

| Path | What |
|---|---|
| `engine/engine.ts` | the rules: paddock grid, jumbucks, fences, claiming, lives, clock, score; fixed 240 Hz step, seeded, no DOM |
| `engine/rules.ts` | every tuning number, and the paddock shapes (`FIELDS`, `fieldFor`) |
| `engine/bot.ts` | a simple player: the menu's attract mode, and the win-rate test |
| `engine/*.test.ts` | rules, determinism, and bot clear rate per level |
| `src/game/controller.ts` | frame loop, canvas sizing, pointer/touch/keyboard input, HUD and event callbacks |
| `src/game/render.ts`, `sprites.ts` | the canvas drawing: cached paddock layer, post-and-rail fences, claim fade, splinters, the mob, the kelpies |
| `src/App.tsx` | screens: menu, play, paused, cleared, game over; best scores |
| `src/ui/` | HUD, how to play, dev ribbon |
| `src/lib/scores.ts` | best-score helpers (pure, tested) |
| `worker/` | `/api/health`, robots.txt, `X-Robots-Tag: noindex` on dev, the first addresses' redirects |
| `public/_headers` | CSP and security headers (applied by Cloudflare's asset serving, so `wrangler dev` or deployed; never `vite preview`) |
| `src/lib/update.ts` | a new build's reload, held until the player is on the menu |
| `src/game/layout.ts` | where the paddock sits, kept clear of the direction button's corner; which shape suits the screen; when and which way to turn it |
| `src/sound/` | sound effects: recipes as data (`sounds.ts`), the synth (`synth.ts`), the player (`sfx.ts`) |
| `src/lib/settings.ts`, `controls.ts` | sound and button settings, each one JSON value in TinyBase |
| `src/ui/Settings.tsx` | the settings panel (in the cog's pause dialog and from the menu) |
| `tools/sounds/render.mjs` | `npm run sounds`: every sound to a WAV, failing if one would clip |
| `tools/test/update.mjs` | the update check: a new build reaches a returning player |
| `tools/deploy-gate.mjs` | refuses a deploy that isn't exactly the remote branch |
| `tools/icons/` | the icon master (`art.svg.mjs`) and `npm run icons` |
| `tools/test/shots.mjs` | the browser drive and screenshots |
| `tools/test/moved.mjs` | the address move in a real browser: an install at the old address ends up at the new one |

## Build, test, verify

```
npm run lint      # tsc -b --noEmit
npm test          # vitest: engine rules, determinism, bot clear rate, scores, worker
npm run build     # tsc -b && vite build
npx wrangler dev --port <fresh port> &               # builds first; read its "Ready on" line
BASE=http://localhost:<port> npm run shots           # browser checks + shots/*.png
npm run update-check                                 # builds twice; a new build must reach a returning player
```

Run the drive against `wrangler dev`, not `vite preview`: only the Worker
serves `public/_headers`, so only then is the CSP check real. It plays the
built game at desktop, iPhone portrait and landscape, and a dark-mode Pixel:
fences, swipes, right-click, Space, a fence knocked down, pause, a level
cleared, game over, scores kept over a reload, and offline play through the
service worker. Also the direction button's corner (hidden, moved left), the
paddock turning mid-game both ways, and the sound marks each event leaves
(`performance.mark('sfx:<name>')`, written only under webdriver). **Look at the pictures** before landing anything visual.

Stop servers with `fuser -k <port>/tcp`, never `pkill -f`.

## Rules and tuning

- Change difficulty only in `engine/rules.ts`, then read the bot clear rates
  `npm test` prints (`engine/bot.test.ts`). First measurement (20261207, 12
  seeds, 30×20): level 1 100%, level 2 92%, level 3 75%.
- Paddock shapes are dealt to fit the screen (`fieldFor`), and each holds 500
  to 550 open cells so the shape barely changes difficulty. Keep it so.
- Collision is box against box everywhere (jumbucks against solid cells and
  against fences). Mixing a circle test with a box test once let a fence
  finish over a jumbuck's corner and trap it.
- The sprite is drawn at 1.25 cells so the wool matches the collision box;
  smaller, and fences fall before the sheep visibly touches them.

## Hot shared files

`engine/rules.ts`, `engine/engine.ts`, `src/index.css`, `package.json`,
`docs/changelog.md`. Devlog entries are fragments in `docs/devlog/` (see its
README), never direct edits to `docs/devlog.md`'s Done section.

## Front-end guidance

Before writing HTML, CSS or client JS, grep
`.claude/skills/modern-web-guidance/guides/INDEX.md`, read the matching guide,
and name the guide ids in the devlog fragment. Never run the upstream
`npx modern-web-guidance@latest` CLI.

## Gotchas

- The canvas has `touch-action: none`, or a swipe scrolls the page instead
  of setting the fence's direction.
- A new game picks its paddock shape on the next frame, after the HUD has
  mounted, so the shape fits the space that is really left.
- Mantine `Tooltip` gives no accessible name: icon-only buttons carry
  `aria-label` (the direction button's label names the current direction).
- Mantine modals fade in: wait ~350 ms before a screenshot.
- The Worker entry exports only its default (`worker/entry.test.ts`).
- **The `amhazinggames.com` zone has Web Analytics automatic setup on**, and
  Cloudflare injects its beacon into our HTML at the edge, in both
  environments. The CSP allows `static.cloudflareinsights.com` (script) and
  `cloudflareinsights.com` (connect); take those out and every page logs a
  CSP refusal, which fails the drive. Only a first load counts: after that
  the service worker serves its own `index.html`, which has no beacon. Only
  the live site shows this; `wrangler dev` injects nothing, so run
  `BASE=https://jumbuck-dev.amhazinggames.com OUT=shots/live npm run shots`
  after a deploy.
- **The first addresses redirect, so every request runs the Worker** (both
  environments: `run_worker_first: true`, because it matches paths, not
  hosts). On `jball.` and `jball-dev.` the Worker (`worker/routes.ts`,
  `MOVED_HOSTS`) answers a 301 to the same path on `APP_URL`, except two
  paths. `/sw.js` gets a service worker that empties the caches and
  unregisters, because an installed copy runs from its cache and never sees
  a redirect; the page's update hook then reloads it on the menu, onto the
  network and the 301. `/.well-known/web-app-origin-association` allows
  Chrome and Edge 149+ to move the install itself (the manifest's
  `migrate_from`). Best scores stay at the old address: IndexedDB is per
  origin.
- **List each environment's own address first in `routes`.** `wrangler dev`
  presents every request as the first route, so an old address first sends
  the local app to the live site with a 301. `worker/config.test.ts` pins
  the order.
- **A new build takes over open tabs** (`skipWaiting` and `clientsClaim`, set
  by hand in `vite.config.ts`: the plugin only sets them when it injects the
  registration, and we register from `main.tsx`). The reload that follows
  waits for the menu (`src/lib/update.ts`), so it never ends a run. Without
  them a reload kept showing the old build until every tab was closed.
- **The cleared and game-over buttons ignore presses for 600 ms** after the
  dialog opens, so a Space or Enter still in flight from play can't skip the
  result. A test that clicks them must wait.
- **The paddock turns with the phone, mid-game** (`rotateGame`, called from
  the controller's `fit()`). The direction is the change in
  `screen.orientation.angle`: +90 is the phone turned anticlockwise, and the
  paddock turns the same way as the glass. No change (a desktop window
  resized past square) turns it clockwise. Playwright's mobile emulation
  gives landscape 90 and portrait 0. **A flip from one landscape to the
  other resizes nothing**, so `fit()` never sees it: the controller keeps
  that angle from the orientation change event (`angleAfterChange`), and
  the drive flips with CDP `Emulation.setDeviceMetricsOverride`
  (`landscapeSecondary`, 270).
- **The direction button's corner is kept clear by the layout**, not by
  z-order: `layoutFor` takes a `Reserve`. `--dir-size`/`--dir-margin` in
  `src/index.css` must match `DIR_BUTTON_PX`/`DIR_MARGIN_PX`.
- **Sound has no compressor on the output** (Chrome's starts clamped and
  ducks the first sound). Keep every recipe's peak under full scale: the
  unit test sums simultaneous gains, `npm run sounds` measures the real
  render. Sounds play only after the first gesture. **Sounds add up**: one
  frame's events sound each name once (`soundsFor`), and at most two
  sounds start together (`roomAt`, `MAX_TOGETHER`), because any pair stays
  under full scale and three can pass it. `npm run sounds` renders every
  mix that can start together; a new sound must pass it too.
- **Mantine rings keyboard focus in the brand yellow**, 1.25:1 on a white
  dialog. Inside dialogs the ring, the switches and the volume slider use
  `--control-on` (the HUD's dark green in light mode, the yellow in dark);
  a new control in a dialog takes it too. The drive measures the ring.
- **Touch: when one finger lifts, any other finger still down is resting**
  (a thumb holding the phone) and its release builds nothing. That lets a
  tap through whichever lands first.
- **CDP `Input.dispatchTouchEvent` `touchEnd` lifts the points it lists**,
  whatever its docs say. A reviewer's repro "lifted the tapping finger" and
  actually lifted the thumb; log `pointerup` ids before believing a touch
  test.
- The zone's managed robots.txt puts a `User-agent: * / Allow: /` group above
  ours, so robots.txt alone does not keep dev out of search: the dev Worker's
  `X-Robots-Tag: noindex` on every response does.
