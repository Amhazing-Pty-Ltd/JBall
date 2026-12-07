import { APP_VERSION } from '../shared/version'
import type { Env } from './env'

const API_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: API_HEADERS })
}

function robots(env: Env): Response {
  const body = env.APP_ENV === 'production'
    ? 'User-agent: *\nAllow: /\n'
    : 'User-agent: *\nDisallow: /\n'
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}

/**
 * Jumbuck's first addresses (20261207). Each environment's Worker still holds
 * its old hostname, and every request there moves to the same path on APP_URL.
 */
export const MOVED_HOSTS: ReadonlySet<string> = new Set([
  'jball.amhazinggames.com',
  'jball-dev.amhazinggames.com',
])

/**
 * Served as /sw.js on an old address. A copy installed there runs from its own
 * cache, so a redirect alone never reaches it; its next update check fetches
 * this instead. It takes over, empties the caches and unregisters, then the
 * page's own update hook reloads it once the player is on the menu
 * (src/lib/update.ts), so it never ends a run. With no service worker left, the
 * reload reaches the network and follows the redirect.
 */
export const RETIRING_SERVICE_WORKER = `// Jumbuck has moved. This retires the old address's service worker.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) await caches.delete(key)
    await self.registration.unregister()
  })())
})
`

function moved(url: URL, env: Env): Response {
  const to = new URL(env.APP_URL)
  if (url.pathname === '/sw.js') {
    return new Response(RETIRING_SERVICE_WORKER, {
      headers: {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Cache-Control': 'no-cache',
        'X-Robots-Tag': 'noindex',
      },
    })
  }
  // Web App Origin Migration (Chrome and Edge 149+): the old address allows the
  // new app, whose manifest names it in migrate_from, to take over its installs.
  if (url.pathname === '/.well-known/web-app-origin-association') {
    return new Response(JSON.stringify({ [`${to.origin}/`]: { allow_migration: true } }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' },
    })
  }
  return new Response(null, {
    status: 301,
    headers: { Location: `${to.origin}${url.pathname}${url.search}`, 'X-Robots-Tag': 'noindex' },
  })
}

export async function routeRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  if (MOVED_HOSTS.has(url.hostname)) return moved(url, env)
  if (url.pathname === '/api/health') {
    return json({ ok: true, app: 'jball', env: env.APP_ENV, version: APP_VERSION })
  }
  if (url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404)
  if (url.pathname === '/robots.txt') return robots(env)

  const res = await env.ASSETS.fetch(request)
  if (env.APP_ENV === 'production') return res
  // Dev (and wrangler dev): never in a search index.
  const out = new Response(res.body, res)
  out.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return out
}
