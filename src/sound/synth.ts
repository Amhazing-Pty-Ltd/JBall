// Turns a recipe (./sounds.ts) into Web Audio voices on any audio context:
// the live one (./sfx.ts) or an OfflineAudioContext, so a sound can be
// rendered and measured without anyone listening (tools/sounds/render.mjs).
// Imports nothing from the app, so the renderer can load it alone.
// (The Insignia synth, unchanged.)

import type { Note } from './sounds'

/** One second of white noise, shared by every noise voice. */
export function makeNoise(c: BaseAudioContext): AudioBuffer {
  const buf = c.createBuffer(1, c.sampleRate, c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buf
}

/** Schedule a sound's notes into `dest`, starting at `at` (context time), at `level` (0 to 1). */
export function schedule(c: BaseAudioContext, dest: AudioNode, noiseBuf: AudioBuffer, notes: Note[], at: number, level: number): void {
  for (const n of notes) voice(c, dest, noiseBuf, n, at, level)
}

function voice(c: BaseAudioContext, dest: AudioNode, noiseBuf: AudioBuffer, n: Note, at: number, level: number): void {
  const start = at + n.t
  const end = start + n.d
  const attack = Math.min(n.a ?? 0.005, n.d / 2)
  const env = c.createGain()
  env.gain.setValueAtTime(0.0001, start)
  env.gain.linearRampToValueAtTime(Math.max(0.0001, n.g * level), start + attack)
  env.gain.exponentialRampToValueAtTime(0.0001, end)
  env.connect(dest)

  let src: AudioScheduledSourceNode
  let head: AudioNode
  if (n.wave === 'noise') {
    const s = c.createBufferSource()
    s.buffer = noiseBuf
    s.loop = true
    const band = c.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = n.f
    band.Q.value = 0.9
    s.connect(band)
    head = band
    src = s
  } else {
    const o = c.createOscillator()
    o.type = n.wave
    o.frequency.setValueAtTime(n.f, start)
    if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, end)
    if (n.vib) {
      const lfo = c.createOscillator()
      const depth = c.createGain()
      lfo.frequency.value = 6
      depth.gain.value = n.vib
      lfo.connect(depth)
      depth.connect(o.frequency)
      lfo.start(start)
      lfo.stop(end)
    }
    head = o
    src = o
    if (n.lp) {
      const lp = c.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = n.lp
      o.connect(lp)
      head = lp
    }
  }
  if (head !== src) head.connect(env)
  else src.connect(env)
  src.start(start)
  src.stop(end + 0.02)
}
