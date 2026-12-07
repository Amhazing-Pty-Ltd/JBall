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
