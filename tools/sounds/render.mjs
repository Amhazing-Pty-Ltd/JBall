// Render every sound effect to a WAV with the real synth, so a person can
// listen to them and the peaks can be measured: a cloud session cannot hear.
//
//   npm run sounds                       # writes shots/sounds/*.wav
//   OUT=some/dir npm run sounds
//   ALL=1 npm run sounds                 # also prints every mix's peak
//
// It bundles src/sound/synth.ts and src/sound/sounds.ts (the same code the
// game plays them with), renders each one in headless Chromium through an
// OfflineAudioContext at full volume, and fails if any peak reaches full
// scale: there is no compressor on the way out (src/sound/sfx.ts), so a sound
// that clips would clip on a phone too. It also renders every mix of sounds
// that can start together (up to MAX_TOGETHER of them: one frame's events, a
// refused tap, game over after its last mishap) and fails if one clips.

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
      import { CLAIM_STEPS, KIND_OF, MAX_TOGETHER, lengthOf, recipe } from './src/sound/sounds'
      window.__jsfx = { makeNoise, schedule, recipe, lengthOf, names: Object.keys(KIND_OF), steps: CLAIM_STEPS.length, together: MAX_TOGETHER }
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
  const { names, steps, together } = await page.evaluate(() => ({ names: window.__jsfx.names, steps: window.__jsfx.steps, together: window.__jsfx.together }))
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

  // Sounds that can start together. One frame's events each sound once
  // (soundsFor in src/sound/sounds.ts), a refused tap ('nope') can join them,
  // and the player lets at most MAX_TOGETHER start at once (roomAt): so every
  // mix of that many different ones must stay under full scale. Game over
  // follows its last mishap 0.45 s later (src/App.tsx). Two of the SAME
  // sound at once is what soundsFor exists to stop: it doubles the peak. The
  // knock is noise, so its peak moves a little from run to run.
  const top = steps - 1
  const batch = ['yip', 'claim', 'knock', 'timeup', 'cleared', 'nope']
  const mixes = (from, n) => (n === 0 ? [[]] : from.flatMap((x, i) => mixes(from.slice(i + 1), n - 1).map((rest) => [x, ...rest])))
  const sets = []
  for (let n = 2; n <= together; n++) for (const mix of mixes(batch, n)) sets.push(mix.map((name) => ({ name, at: 0 })))
  for (const last of ['timeup', 'knock']) for (const end of ['over', 'best']) sets.push([{ name: last, at: 0 }, { name: end, at: 0.45 }])
  let worst = { peak: 0, label: '' }
  for (const set of sets) {
    const label = set.map((s) => (s.at ? `${s.name}@${s.at}s` : s.name)).join(' + ')
    const peak = await page.evaluate(
      async ({ set, top, rate }) => {
        const { makeNoise, schedule, recipe, lengthOf } = window.__jsfx
        const parts = set.map((s) => ({ ...s, notes: recipe(s.name, s.name === 'claim' ? top : 0) }))
        const seconds = Math.max(...parts.map((p) => p.at + lengthOf(p.notes))) + 0.15
        const ctx = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate)
        const noise = makeNoise(ctx)
        for (const p of parts) schedule(ctx, ctx.destination, noise, p.notes, 0.02 + p.at, 1)
        const data = (await ctx.startRendering()).getChannelData(0)
        let peak = 0
        for (const v of data) peak = Math.max(peak, Math.abs(v))
        return peak
      },
      { set, top, rate: RATE },
    )
    if (peak > worst.peak) worst = { peak, label }
    if (process.env.ALL) console.log(`      ${label}: ${peak.toFixed(3)}`)
    if (peak >= CEILING) {
      clipped++
      console.log(`CLIP  together: ${label}, peak ${peak.toFixed(3)}`)
    }
  }
  console.log(`ok    ${sets.length} sets that can start together; the loudest is ${worst.label}, peak ${worst.peak.toFixed(3)}`)
} finally {
  await browser.close()
}
console.log(clipped ? `\n${clipped} sound(s) reach full scale` : '\nEvery sound stays under full scale')
process.exit(clipped ? 1 : 0)
