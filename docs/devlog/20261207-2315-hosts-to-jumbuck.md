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
