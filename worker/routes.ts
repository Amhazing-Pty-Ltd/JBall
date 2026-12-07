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

export async function routeRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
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
