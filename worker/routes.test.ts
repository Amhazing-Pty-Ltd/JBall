import { describe, expect, it } from 'vitest'
import { APP_VERSION } from '../shared/version'
import type { Env } from './env'
import { routeRequest } from './routes'

function env(appEnv: string): Env {
  return {
    APP_ENV: appEnv,
    APP_URL: 'https://example.test',
    ASSETS: { fetch: async () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } }) },
  }
}

const get = (path: string, appEnv = 'dev') => routeRequest(new Request(`https://example.test${path}`), env(appEnv))

describe('worker routes', () => {
  it('answers health with the version and environment', async () => {
    const res = await get('/api/health', 'production')
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({ ok: true, app: 'jball', env: 'production', version: APP_VERSION })
  })

  it('404s any other API path as JSON', async () => {
    const res = await get('/api/nope')
    expect(res.status).toBe(404)
    expect(res.headers.get('Content-Type')).toContain('application/json')
  })

  it('keeps dev out of search and lets production in', async () => {
    expect(await (await get('/robots.txt', 'dev')).text()).toContain('Disallow: /')
    expect(await (await get('/robots.txt', 'production')).text()).toContain('Allow: /')
    expect((await get('/', 'dev')).headers.get('X-Robots-Tag')).toContain('noindex')
    expect((await get('/', 'production')).headers.get('X-Robots-Tag')).toBeNull()
  })
})
