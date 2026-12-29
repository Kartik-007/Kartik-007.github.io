// The score. Everything is made in the browser, so there is nothing to license.
// Two rules: the melody's rhythm is whatever the visitor knocked, and the home note (F) is held back until the last scene.
import { clamp, rnd } from './util.js'

const hz = (m) => 440 * 2 ** ((m - 69) / 12)
const BARS = [
  { b: 38, c: [57, 60, 64, 69], m: [69, 72, 76] },
  { b: 34, c: [57, 60, 62, 69], m: [74, 72, 69] },
  { b: 40, c: [55, 60, 64, 67], m: [67, 69, 72] },
  { b: 45, c: [57, 60, 64, 67], m: [76, 74, 72] },
  { b: 38, c: [57, 60, 64, 69], m: [69, 72, 76] },
  { b: 34, c: [58, 62, 69, 74], m: [74, 76, 79] },
  { b: 43, c: [58, 62, 65, 69], m: [74, 72, 70] },
  { b: 36, c: [55, 60, 65, 67], m: [69, 67, 67] },
]
const LAYERS = ['pad', 'organ', 'arp', 'bass', 'tick', 'lead', 'wind', 'breath', 'rumble', 'riser', 'water']
export const MIX = {
  off: {}, dark: { wind: 0.12 }, room: { tick: 0.5, pad: 0.3, lead: 0.7, wind: 0.06, bass: 0.15 },
  city: { pad: 0.5, arp: 0.35, bass: 0.5, lead: 0.7, wind: 0.22, tick: 0.25 },
  climb: { pad: 0.7, organ: 0.35, bass: 0.6, lead: 0.5, arp: 0.3, riser: 0.16, wind: 0.05, tick: 0.2 },
  stars: { pad: 0.45, lead: 0.5, organ: 0.1 },
  water: { pad: 0.42, bass: 0.3, lead: 0.35, water: 0.3 },
  curl: { organ: 0.75, pad: 0.6, bass: 0.8, riser: 0.2, arp: 0.4, water: 0.2 },
  ship: { pad: 0.6, bass: 0.35, breath: 0.12, tick: 0.15 },
  inside: { pad: 0.5, lead: 0.4, arp: 0.2, tick: 0.2, muffle: 1500 },
  hole: { breath: 0.55, rumble: 0.16, muffle: 900 }, strain: { breath: 0.8, rumble: 0.7, riser: 0.22, muffle: 1400 },
  fall: { rumble: 0.9, riser: 0.3, muffle: 1100 }, silence: {},
  far: { tick: 0.35, lead: 0.4, muffle: 420 }, home: { tick: 0.45, pad: 0.3, lead: 0.55, wind: 0.05 }, end: { pad: 0.2 },
}

export class Score {
  ctx = null; muted = false; energy = 0; rhythm = [0, 0.5, 1]; clock = true; riseRate = 0.09; bar = 0; onBeat = null
  start() {
    if (this.ctx) return this.ctx.resume()
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return
    if (navigator.audioSession) try { navigator.audioSession.type = 'playback' } catch {} // otherwise an iPhone on silent plays nothing
    this.wire(new C()); this.timer = setInterval(() => this.schedule(), 40); this.ctx.resume(); if (this.muted) this.master.gain.value = 0
    if (this.want) this.mix(this.want, 0.4) // the scene asked for its music before sound was allowed
  }
  /** True only when sound is really reaching the speakers. */
  get on() { return !!this.ctx && this.ctx.state === 'running' && !this.muted }
  /** The sound button: on if you can't hear it, off if you can. A short chime confirms "on". */
  toggle() {
    if (this.on) return this.mute(true)
    this.start(); if (!this.ctx) return; this.mute(false)
    const v = this.ctx.createGain(); v.gain.value = 0.9; v.connect(this.dry); v.connect(this.send); [69, 76].forEach((n, i) => this.pluck(n, this.ctx.currentTime + 0.12 + i * 0.16, 0.22, v))
  }
  /** Separate from start() so a test can render the score offline. */
  wire(ctx) {
    this.ctx = ctx
    const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n }
    this.master = g(0.75); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3
    this.master.connect(comp); this.meter = ctx.createAnalyser(); this.meter.fftSize = 256; this.meter.smoothingTimeConstant = 0.7; const low = ctx.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 30; const soft = ctx.createWaveShaper(); soft.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i / 512) - 1) * 1.5) / 1.5 * 1.08); comp.connect(low); low.connect(soft); soft.connect(ctx.destination); comp.connect(this.meter); this.bins = new Uint8Array(128)
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 18000; this.muffle.Q.value = 0.4; this.muffle.connect(this.master)
    // A very large, dark room.
    const verb = ctx.createConvolver(), len = ctx.sampleRate * 5.5 | 0, ir = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < len; i++) { const t = i / len, a = 0.5 * (1 - t) ** 2 + 0.03; y += ((Math.random() * 2 - 1) - y) * a; d[i] = y * Math.exp(-4.6 * t) * Math.min(1, i / 900) } }
    verb.buffer = ir; this.send = g(1, verb); verb.connect(g(1.5, this.muffle)); this.dry = g(1, this.muffle)
    this.bus = {}; for (const l of LAYERS) { this.bus[l] = g(0, this.dry); const wet = { pad: 0.5, organ: 0.6, arp: 0.45, lead: 0.9, tick: 0.25, bass: 0.1, riser: 0.4 }[l]; if (wet) this.bus[l].connect(g(wet, this.send)) }
    const osc = (type, f, to, detune = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(to); o.start(); return o }
    const padF = ctx.createBiquadFilter(); padF.type = 'lowpass'; padF.frequency.value = 900; padF.connect(this.bus.pad); this.padF = padF
    this.pads = [0, 1, 2, 3].map((i) => { const v = g(0.055, padF); return [osc('sawtooth', 220, v, -7 - i), osc('sawtooth', 220, v, 6 + i)] })
    this.pipes = [0, 1, 2, 3].map(() => [[0.5, 0.05], [1, 0.07], [2, 0.045], [3, 0.018], [4, 0.022]].map(([k, a]) => ({ k, o: osc('sine', 220 * k, g(a, this.bus.organ), Math.random() * 5 - 2) })))
    this.low = [osc('sine', 73, g(0.25, this.bus.bass)), osc('triangle', 73, g(0.1, this.bus.bass))]
    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), nd = noise.getChannelData(0); let br = 0
    for (let i = 0; i < nd.length; i++) { br = br * 0.985 + (Math.random() * 2 - 1) * 0.12; nd[i] = br }
    this.noise = noise
    const bed = (type, f, q, to, gain) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const v = g(gain, to); s.connect(b); b.connect(v); s.start(0, Math.random() * 3); return { b, v } }
    this.wind = bed('bandpass', 420, 0.7, this.bus.wind, 1.6); bed('lowpass', 70, 0.8, this.bus.rumble, 1.25)
    const sea = bed('bandpass', 700, 0.4, this.bus.water, 0.8), swell = osc('sine', 0.13, g(0.4)); swell.disconnect(); const sg = g(0.4); swell.connect(sg); sg.connect(sea.v.gain)
    const lungs = bed('bandpass', 640, 1.4, this.bus.breath, 0), shape = ctx.createWaveShaper(); shape.curve = Float32Array.from({ length: 257 }, (_, i) => { const x = i / 128 - 1; return Math.max(0, x > 0 ? x : -x * 0.62) ** 1.6 })
    const lfo = osc('sine', 0.21, shape); const lg = g(2.4); shape.connect(lg); lg.connect(lungs.v.gain); const lt = g(180); lfo.connect(lt); lt.connect(lungs.b.frequency)
    this.shep = Array.from({ length: 7 }, (_, i) => { const v = g(0, this.bus.riser); return { v, o: osc('sine', 40, v), p: i / 7 } })
    this.next = ctx.currentTime + 0.1; this.step = 0; this.setChord(BARS[0], ctx.currentTime)
  }
  mute(on) { this.muted = on; if (this.ctx) this.master.gain.setTargetAtTime(on ? 0 : 0.75, this.ctx.currentTime, 0.08) }
  /** What visiting each place adds to the music on the ship, and quietly to the ending. `rooms` counts projects entered. */
  parts = { city: false, water: false, rooms: 0 }
  mix(name, slow = 1.2) {
    this.want = name; if (!this.ctx || this.now === name) return; this.now = name
    const m = { ...(MIX[name] || {}) }, t = this.ctx.currentTime, p = this.parts, k = name === 'ship' ? 1 : name === 'home' ? 0.4 : 0
    if (k) { if (p.city) m.lead = Math.max(m.lead || 0, 0.65 * k); if (p.water) m.organ = 0.6 * k; if (p.rooms) { m.arp = (0.25 + 0.08 * p.rooms) * k; m.bass = Math.max(m.bass || 0, 0.7 * k) } }
    for (const l of LAYERS) this.bus[l].gain.setTargetAtTime(m[l] || 0, t, slow)
    this.muffle.frequency.setTargetAtTime(m.muffle || 18000, t, slow * 0.6)
  }
  setChord(bar, t) {
    bar.c.forEach((n, i) => { this.pads[i].forEach((o) => o.frequency.setTargetAtTime(hz(n), t, 0.12)); this.pipes[i].forEach(({ k, o }) => o.frequency.setTargetAtTime(hz(n) * k, t, 0.03)) })
    this.low.forEach((o) => o.frequency.setTargetAtTime(hz(bar.b), t, 0.05))
  }
  schedule(until = this.ctx.currentTime + 0.16) {
    if (!this.ctx || this.ended) return
    if (this.next < this.ctx.currentTime - 0.5) this.next = this.ctx.currentTime + 0.05 // the tab was asleep
    while (this.next < until) {
      const s = this.step % 16, bar = BARS[(this.step >> 4) % 8], t = this.next
      if (s === 0) { this.bar = (this.step >> 4) % 8; this.setChord(bar, t); this.rhythm.forEach((r, i) => this.bell(bar.m[Math.min(i, bar.m.length - 1)], t + 0.5 + r, i === this.rhythm.length - 1 ? 1 : 0.8)) }
      if (s % 4 === 0 && this.clock) this.tick(t, s === 0)
      const e = this.energy
      if (e > 0.03 && (e > 0.45 || s % 2 === 0)) this.pluck(bar.c[[0, 2, 1, 3, 2, 1, 3, 2][s % 8]] + (s % 16 > 7 && e > 0.6 ? 24 : 12), t, 0.1 + e * 0.12, this.bus.arp)
      this.step++; this.next += 0.25
    }
  }
  env(to, t, peak, attack, decay) { const v = this.ctx.createGain(); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(peak, t + attack); v.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay); v.connect(to); return v }
  tone(type, f, to, t, dur, f2) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); o.connect(to); o.start(t); o.stop(t + dur + 0.05) }
  hiss(type, f, q, to, t, dur) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(to); s.start(t, Math.random() * 3); s.stop(t + dur) }
  tick(t, strong) { const v = this.env(this.bus.tick, t, strong ? 0.5 : 0.3, 0.001, 0.05); this.tone('square', strong ? 2100 : 1750, v, t, 0.03); this.hiss('highpass', 3000, 0.5, v, t, 0.05) }
  bell(n, t, a) { const f = hz(n); this.tone('sine', f, this.env(this.bus.lead, t, 0.2 * a, 0.012, 3.2), t, 3.3); this.tone('sine', f * 2, this.env(this.bus.lead, t, 0.05 * a, 0.006, 1.1), t, 1.2); this.tone('triangle', f / 2, this.env(this.bus.lead, t, 0.05 * a, 0.02, 2.2), t, 2.3) }
  pluck(n, t, a, to) { const f = hz(n); this.tone('triangle', f, this.env(to, t, a, 0.006, 0.45), t, 0.5); this.tone('sine', f * 2, this.env(to, t, a * 0.35, 0.004, 0.22), t, 0.26) }
  /** One note of the running chord. The visitor plays these by turning the years. */
  play(i, a = 0.16) { if (!this.ctx) return; const c = BARS[this.bar].c, n = c[((i % 4) + 4) % 4] + 12 * (1 + (((i >> 2) % 2) + 2) % 2); const v = this.ctx.createGain(); v.gain.value = 0.8; v.connect(this.dry); v.connect(this.send); this.pluck(n, this.ctx.currentTime, a, v) }
  knock(kind = 'wood', vol = 1, at = 0, far = false) {
    if (!this.ctx) return
    const t = this.ctx.currentTime + at, out = this.ctx.createGain(); out.gain.value = vol; const wet = this.ctx.createGain(); wet.gain.value = vol * (far ? 0.9 : 0.35)
    if (far) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; f.connect(out); f.connect(wet); var to = f } else { var to = this.ctx.createGain(); to.connect(out); to.connect(wet) }
    out.connect(this.dry); wet.connect(this.send)
    const thud = (f, a, d) => this.tone('sine', f, this.env(to, t, a, 0.002, d), t, d + 0.05, f * 0.6)
    if (kind === 'glass') { [1650, 2480, 3920].forEach((f, i) => this.tone('sine', f, this.env(to, t, 0.16 / (i + 1), 0.001, 0.4 - i * 0.1), t, 0.45)); thud(210, 0.35, 0.09) }
    else if (kind === 'metal') { [512, 1370, 2230].forEach((f, i) => this.tone('sine', f, this.env(to, t, 0.17 / (i + 1), 0.001, 1.1 - i * 0.25), t, 1.2)); thud(240, 0.2, 0.05) }
    else if (kind === 'soft') { thud(95, 0.7, 0.16); this.hiss('lowpass', 260, 0.5, this.env(to, t, 0.6, 0.003, 0.12), t, 0.2) }
    else if (kind === 'paper') { this.hiss('highpass', 1600, 0.5, this.env(to, t, 1.1, 0.002, 0.07), t, 0.12); thud(180, 0.25, 0.05) }
    else { thud(172, 0.85, 0.13); thud(410, 0.2, 0.05); this.hiss('bandpass', 700, 1, this.env(to, t, 0.9, 0.001, 0.04), t, 0.08) }
  }
  /** Leaves brushed by the light. */
  rustle(a = 0.6) { if (!this.ctx) return; const t = this.ctx.currentTime; for (let i = 0; i < 6; i++) this.hiss('bandpass', 2600 + Math.random() * 2600, 0.9, this.env(this.dry, t + i * 0.055 + Math.random() * 0.04, a * (0.5 + Math.random() * 0.5), 0.012, 0.07 + Math.random() * 0.08), t + i * 0.055, 0.25) }
  /** A boot going into shallow water: a soft thud, the splash, and a few drops after it. */
  splash(a = 0.4) {
    if (!this.ctx) return; const t = this.ctx.currentTime, v = this.env(this.dry, t, a * 0.7, 0.012, 0.3); v.connect(this.send); this.hiss('bandpass', 700 + Math.random() * 350, 0.7, v, t, 0.5); this.hiss('highpass', 3200, 0.5, this.env(this.dry, t + 0.02, a * 0.22, 0.01, 0.16), t + 0.02, 0.3)
    for (let i = 0; i < 3; i++) { const d = 0.09 + Math.random() * 0.22; this.tone('sine', 900 + Math.random() * 900, this.env(this.dry, t + d, a * 0.06, 0.002, 0.035), t + d, 0.06) }
  }
  /** A lamp switch. */
  click() { if (!this.ctx) return; const t = this.ctx.currentTime; for (const [d, f] of [[0, 2600], [0.045, 1700]]) { this.tone('square', f, this.env(this.dry, t + d, 0.12, 0.0008, 0.02), t + d, 0.03); this.hiss('highpass', 2500, 0.6, this.env(this.dry, t + d, 0.5, 0.001, 0.02), t + d, 0.04) } }
  whoosh(a = 0.5) { if (!this.ctx) return; const t = this.ctx.currentTime, v = this.env(this.dry, t, a, 0.35, 1.3); v.connect(this.send); this.hiss('bandpass', 500, 0.6, v, t, 1.8) }
  key() { const n = [57, 60, 62, 64, 67, 69, 72, 74, 76]; if (this.ctx) { const v = this.ctx.createGain(); v.gain.value = 0.55; v.connect(this.dry); v.connect(this.send); this.pluck(n[Math.random() * n.length | 0] + 12, this.ctx.currentTime, 0.12, v) } }
  /** The chord the whole film has been leaning towards. */
  resolve() {
    if (!this.ctx) return; this.ended = true; const t = this.ctx.currentTime + 0.05, home = { b: 29, c: [53, 60, 65, 69] }
    this.setChord(home, t); this.mix('off', 0.3); this.now = 'resolve'
    const set = (l, v, k) => this.bus[l].gain.setTargetAtTime(v, t, k); set('organ', 0.8, 1.4); set('pad', 0.6, 0.9); set('bass', 0.8, 0.5); set('lead', 1, 0.02)
    this.bell(77, t, 1.3); this.bell(81, t + 1, 0.7); this.bell(84, t + 2, 0.5)
  }
  /** The black hole's pull, 0 to 1, while 'strain' is playing: the rumble grows and the tone climbs faster. Ask as often as you like. */
  press(k) { this.riseRate = 0.3 + 0.35 * k; if (!this.ctx || this.now !== 'strain') return; const t = this.ctx.currentTime; this.bus.riser.gain.setTargetAtTime(0.22 + 0.2 * k, t, 0.4); this.bus.rumble.gain.setTargetAtTime(0.7 + 0.25 * k, t, 0.4) }
  /** True silence, echoes and all. hush(false) lets the sound back in. */
  hush(on) { this.hushed = on; if (this.ctx) this.master.gain.setTargetAtTime(on || this.muted ? 0 : 0.75, this.ctx.currentTime, on ? 0.03 : 0.05) }
  quiet(slow = 2) { if (this.ctx) for (const l of LAYERS) this.bus[l].gain.setTargetAtTime(0, this.ctx.currentTime, slow) }
  reset() { this.ended = false; this.now = null; if (this.ctx) { this.next = this.ctx.currentTime + 0.1; this.step = 0 } }
  update(dt) {
    if (!this.ctx) return; const t = this.ctx.currentTime
    for (const s of this.shep) { s.p = (((s.p + dt * this.riseRate) % 1) + 1) % 1; s.o.frequency.setTargetAtTime(36 * 2 ** (s.p * 7), t, 0.02); s.v.gain.setTargetAtTime(0.16 * Math.exp(-(((s.p - 0.45) / 0.2) ** 2)), t, 0.03) }
    this.padF.frequency.setTargetAtTime(600 + 1500 * this.energy, t, 0.4); this.wind.b.frequency.setTargetAtTime(300 + 900 * this.energy, t, 0.3); this.wind.v.gain.setTargetAtTime(0.8 + 2.6 * this.energy, t, 0.3)
    this.meter.getByteFrequencyData(this.bins)
  }
  level(i, n) { return this.ctx && !this.muted ? this.bins[Math.floor((i / n) ** 1.4 * 80)] / 255 : 0.12 + 0.1 * rnd(i) }
}
export { clamp }
