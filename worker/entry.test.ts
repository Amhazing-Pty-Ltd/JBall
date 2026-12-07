// The Workers runtime treats every named export of the entry module as an
// entrypoint, so `export const X = 1` there kills the Worker at start-up
// ("Incorrect type for map entry 'X'"). tsc, the bundler and vitest all pass
// it, and only `wrangler dev` or a deploy finds out. Keep the entry to its
// default export; constants other code needs go in their own module.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('worker entry module', () => {
  it('exports nothing but the default handler', () => {
    const src = readFileSync(new URL('./index.ts', import.meta.url), 'utf8')
    const named = src.split('\n').filter((line) => /^export\s/.test(line) && !/^export default\s/.test(line))
    expect(named).toEqual([])
  })
})
