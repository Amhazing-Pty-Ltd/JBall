---
name: verifier-web
description: >-
  Browser verification for Jumbuck (repo Jumbuck, hosts jumbuck, Workers jball): build, serve the production
  bundle through the Worker with `wrangler dev`, run the Playwright drive
  (`npm run shots`) and look at the screenshots. Use when verifying a change,
  confirming a fix, or capturing evidence for the paddock, HUD, menu or
  dialogs. (The built-in `/verify` skill auto-discovers this.)
---

# verifier-web: how we verify Jumbuck changes

1. `npm run lint`, `npm test` and `npm run build`, all clean. `npm test`
   prints the bot's clear rate per level: compare it with the measurement in
   `CLAUDE.md` after any change to `engine/`.
2. Serve through the Worker on a fresh port:
   `nohup npx wrangler dev --port <PORT> > /tmp/wd.log 2>&1 &`, then read the
   log's "Ready on" line (wrangler takes the next free port if yours is busy)
   and poll `curl -s http://localhost:<PORT>/api/health` until it answers.
   Not `vite preview`: only the Worker serves `public/_headers`, so only then
   is the CSP check real.
3. `BASE=http://localhost:<PORT> npm run shots`. It drives the built game at
   desktop (1280×800), iPhone 13 portrait and landscape and a dark-mode
   Pixel 7: fences by tap, swipe, right-click and Space, a fence knocked
   down, pause, a level cleared, game over, best scores over a reload, the
   paddock shape per screen, 44 px HUD targets, and offline play through the
   service worker. It exits non-zero on a failed check or a page error.
4. **Open the PNGs in `shots/` and look at them.** The checks cannot see
   layout: paddock fit, HUD wrapping, dialog placement, light and dark.
5. Stop the server with `fuser -k <PORT>/tcp`, never `pkill -f`; check
   `ps -eo pid,comm | grep workerd` for strays.

Report PASS/FAIL with what you saw, and surface the screenshots that matter.

## Gotchas

- `window.__jball` is the game controller; the drive uses it to park the mob
  and read the paddock geometry, so keep it when refactoring `App.tsx`.
- Wait until no fence is building before the next one, or it is refused as
  busy.
- Mantine modals fade in: the drive waits ~350 ms before each shot.
- The direction button's label starts with the current direction ("Fence
  direction: across…"): match with `startsWith`, both labels mention both.
