// Render every sound effect to a WAV with the real synth, so a person can
// listen to them and the peaks can be measured: a cloud session cannot hear.
//
//   npm run sounds                       # writes shots/sounds/*.wav
//   OUT=some/dir npm run sounds
//
// It bundles src/sound/synth.ts and src/sound/sounds.ts (the same code the
// game plays them with), renders each one in headless Chromium through an
// OfflineAudioContext at full volume, and fails if any peak reaches full
// scale: there is no compressor on the way out (src/sound/sfx.ts), so a sound
// that clips would clip on a phone too.

import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright') // the container's global install

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = process.env.OUT ?? 'shots/sounds'
const RATE = 44100
/** A peak at or over this is clipping (or near enough to it). */
const CEILING = 0.99

const bundle = await build({
  stdin: {
    contents: `
      import { makeNoise, schedule } from './src/sound/synth'
      import { CLAIM_STEPS, KIND_OF, lengthOf, recipe } from './src/sound/sounds'
      window.__jsfx = { makeNoise, schedule, recipe, lengthOf, names: Object.keys(KIND_OF), steps: CLAIM_STEPS.length }
    `,
    resolveDir: ROOT,
    loader: 'ts',
  },
  bundle: true,
  format: 'iife',
  write: false,
  logLevel: 'error',
})

/** 16-bit mono PCM. */
function wav(samples, rate) {
  const data = Buffer.alloc(samples.length * 2)
  for (let i = 0; i < samples.length; i++) data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), i * 2)
  const head = Buffer.alloc(44)
  head.write('RIFF', 0)
  head.writeUInt32LE(36 + data.length, 4)
  head.write('WAVE', 8)
  head.write('fmt ', 12)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20) // PCM
  head.writeUInt16LE(1, 22) // mono
  head.writeUInt32LE(rate, 24)
  head.writeUInt32LE(rate * 2, 28)
  head.writeUInt16LE(2, 32)
  head.writeUInt16LE(16, 34)
  head.write('data', 36)
  head.writeUInt32LE(data.length, 40)
  return Buffer.concat([head, data])
}

mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
let clipped = 0
try {
  const page = await browser.newPage()
  await page.setContent('<html><body></body></html>')
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const { names, steps } = await page.evaluate(() => ({ names: window.__jsfx.names, steps: window.__jsfx.steps }))
  // Every sound, and the claim note at its lowest, middle and top step.
  const jobs = names.flatMap((name) => (name === 'claim' ? [0, Math.floor(steps / 2), steps - 1].map((step) => ({ name, step })) : [{ name, step: 0 }]))
  for (const job of jobs) {
    const out = await page.evaluate(
      async ({ name, step, rate }) => {
        const { makeNoise, schedule, recipe, lengthOf } = window.__jsfx
        const notes = recipe(name, step)
        const seconds = lengthOf(notes) + 0.15
        const ctx = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate)
        schedule(ctx, ctx.destination, makeNoise(ctx), notes, 0.02, 1)
        const data = (await ctx.startRendering()).getChannelData(0)
        let peak = 0
        for (const v of data) peak = Math.max(peak, Math.abs(v))
        return { samples: Array.from(data), peak, seconds }
      },
      { ...job, rate: RATE },
    )
    const file = `${OUT}/${job.name}${job.name === 'claim' ? `-step${job.step}` : ''}.wav`
    writeFileSync(file, wav(out.samples, RATE))
    const ok = out.peak < CEILING
    if (!ok) clipped++
    console.log(`${ok ? 'ok  ' : 'CLIP'}  ${file}  ${out.seconds.toFixed(2)} s, peak ${out.peak.toFixed(3)}`)
  }
} finally {
  await browser.close()
}
console.log(clipped ? `\n${clipped} sound(s) reach full scale` : '\nEvery sound stays under full scale')
process.exit(clipped ? 1 : 0)
