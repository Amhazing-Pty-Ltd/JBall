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

describe('the old addresses', () => {
  const at = (host: string, path: string, appEnv: string, appUrl: string) => {
    const e = { ...env(appEnv), APP_URL: appUrl }
    return routeRequest(new Request(`https://${host}${path}`), e)
  }

  it('moves every request to the same path on the new address', async () => {
    const res = await at('jball.amhazinggames.com', '/play?x=1', 'production', 'https://jumbuck.amhazinggames.com')
    expect(res.status).toBe(301)
    expect(res.headers.get('Location')).toBe('https://jumbuck.amhazinggames.com/play?x=1')
    const dev = await at('jball-dev.amhazinggames.com', '/', 'dev', 'https://jumbuck-dev.amhazinggames.com')
    expect(dev.status).toBe(301)
    expect(dev.headers.get('Location')).toBe('https://jumbuck-dev.amhazinggames.com/')
  })

  it('moves the API too, so nothing answers twice', async () => {
    const res = await at('jball.amhazinggames.com', '/api/health', 'production', 'https://jumbuck.amhazinggames.com')
    expect(res.status).toBe(301)
    expect(res.headers.get('Location')).toBe('https://jumbuck.amhazinggames.com/api/health')
  })

  it('retires an installed copy: its update check gets a worker that unregisters', async () => {
    const res = await at('jball.amhazinggames.com', '/sw.js', 'production', 'https://jumbuck.amhazinggames.com')
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toContain('javascript')
    const body = await res.text()
    expect(body).toContain('skipWaiting')
    expect(body).toContain('registration.unregister')
    // It must never navigate a page itself: that would end a run in progress.
    expect(body).not.toContain('navigate')
  })

  it('allows the new app to take over its installs (Web App Origin Migration)', async () => {
    const res = await at('jball.amhazinggames.com', '/.well-known/web-app-origin-association', 'production', 'https://jumbuck.amhazinggames.com')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ 'https://jumbuck.amhazinggames.com/': { allow_migration: true } })
  })

  it('serves the new address as before, with the real service worker', async () => {
    let asked = ''
    const e: Env = {
      ...env('production'),
      APP_URL: 'https://jumbuck.amhazinggames.com',
      ASSETS: { fetch: async (r) => { asked = new URL(r.url).pathname; return new Response('real sw') } },
    }
    const res = await routeRequest(new Request('https://jumbuck.amhazinggames.com/sw.js'), e)
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('real sw')
    expect(asked).toBe('/sw.js')
  })
})
