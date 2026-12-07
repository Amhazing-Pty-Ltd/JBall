# Jumbuck

Pen the mob. Jumbucks bounce around a paddock; you build fences to shut them
into less and less of it. Claim 75% of the paddock to clear a level. A fence
grows both ways from where you tap, and a jumbuck that runs into one before it
is finished knocks it down and costs you a life.

An Amhazing game: an installable, offline-first web app (PWA) served by a
Cloudflare Worker.

- Dev (review): `jball-dev.amhazinggames.com` (not for sharing)
- Production: `jball.amhazinggames.com` (after the first ff)

## Playing

- **Tap or click** the paddock to build a fence there.
- **Swipe** across or up and down to build one that way.
- **Right-click, Space, R** or the arrows button turn the fence.
- Arrow keys aim and **Enter** builds; **Escape** or **P** pauses.

## Working on it

```
npm install
npm run lint && npm test && npm run build
npx wrangler dev --port 8791 &
BASE=http://localhost:8791 npm run shots
```

`CLAUDE.md` holds the working notes: repo class, deploys, stack, rules tuning
and gotchas. `docs/changelog.md` lists what changed and the deploy steps;
`docs/devlog.md` and `docs/devlog/` tell how it got here.

© Amhazing Pty Ltd
