import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MOVED_HOSTS } from './routes'

// wrangler.jsonc: every comment in it is a whole line, so strip those and parse.
const config = JSON.parse(
  readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n'),
)

type Env = { vars: { APP_URL: string }; routes: { pattern: string }[] }
const envs: [string, Env][] = [['dev', config], ['production', config.env.production]]

describe('wrangler.jsonc hosts', () => {
  it.each(envs)('%s lists its own address first', (_name, env) => {
    // `wrangler dev` presents every request as the first route. An old address
    // first sends the local app to the live site with a 301.
    const first = env.routes[0].pattern
    expect(first).toBe(new URL(env.vars.APP_URL).hostname)
    expect(MOVED_HOSTS.has(first)).toBe(false)
  })

  it.each(envs)('%s still holds an old address, which redirects', (_name, env) => {
    const old = env.routes.slice(1).map((r) => r.pattern)
    expect(old.length).toBe(1)
    expect(MOVED_HOSTS.has(old[0])).toBe(true)
  })
})
