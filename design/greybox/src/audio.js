// The score and the sounds. The music is recorded (music.js plays it, dev/score makes it); the sounds are made here, in the browser.
// One family of music for the whole film: three even notes, like three knocks, over chords that lean towards F. F itself is held back until the last scene.
import { clamp, rnd, slice, finish } from './util.js'
import { Music, STEMS } from './music.js'

const hz = (m) => 440 * 2 ** ((m - 69) / 12)
const LAYERS = ['wind', 'breath', 'rumble', 'water'] // the air of each place. The parts of the music are STEMS
// What is heard where. 1 is as loud as a part gets.
export const MIX = {
  off: {}, silence: {}, dark: { wind: 0.12, organLow: 0.07 },
  room: { wind: 0.06, pulse: 0.3, pianoA: 0.62, organLow: 0.07 },
  city: { wind: 0.22, pulse: 0.22, pianoA: 0.32, pianoB: 0.5, bass: 0.22, strings: 0.12 },
  climb: { wind: 0.05, pulse: 0.3, pianoB: 0.5, pianoA: 0.25, bass: 0.4, strings: 0.35, organLow: 0.45, high: 0.15 },
  water: { water: 0.3, pulse: 0.8, pianoA: 0.28, organLow: 0.18, bass: 0.12 },
  ship: { breath: 0.12, organLow: 0.6, pianoA: 0.4, high: 0.16, bass: 0.2 },
  inside: { organLow: 0.4, pianoA: 0.55, pulse: 0.2, bass: 0.15, muffle: 1500, soft: 3200 },
  pull: { breath: 0.3, rumble: 0.04, muffle: 1400 }, // build() and hold() bring in the music
}
// The flight to the black hole, from its first asteroid to the last: the ship's music thins out until the three knocks and a clock are left, which is how `held` begins.
const PULL = { clock: [0.35, 0.8, 1], pianoA: [0.45, 0.7, 0.9], organLow: [0.5, 0.45, 0.34], pianoB: [0.16, 0.12, 0], strings: [0.06, 0.16, 0.12], high: [0.15, 0.2, 0.1], bass: [0.2, 0.16, 0.08], pulse: [0.3, 0.12, 0] }
// So that a place can be stayed in: each time the 8 bars come round, some parts step back and others come forward.
const ROUNDS = { ship: [{}, { pianoA: 0.35, high: 1.5, strings: 1.3 }, { organLow: 0.7, pianoB: 1.3, high: 0.5 }, { pulse: 0.4, ost: 0.3, pianoA: 1.2 }], room: [{}, { organLow: 2 }, { pulse: 0.8, organLow: 0.5 }, { organLow: 2.5, pianoA: 0.8 }], inside: [{}, { pianoA: 0.5, organLow: 1.25 }], water: [{}, { pianoA: 0.5, organLow: 1.5 }, { bass: 2 }, { pianoA: 0.2, organLow: 0.7 }], city: [{}, { strings: 1.6, pianoA: 1.3 }] }

/** The echo of a very large, dark room. */
function* echo(ctx) {
  const len = ctx.sampleRate * 5.5 | 0, ir = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < len; i++) { if (i % 8192 === 0) yield; const t = i / len, a = 0.5 * (1 - t) ** 2 + 0.03; y += ((Math.random() * 2 - 1) - y) * a; d[i] = y * Math.exp(-4.6 * t) * Math.min(1, i / 900) } }
  return ir
}
export class Score {
  ctx = null; muted = false; energy = 0; rhythm = [0, 0.5, 1]; clock = true; run = 0; ended = false
  /** Opens the sound silently ahead of the first knock, and works out the echo of the room a little at a time, because both would hold up the picture at that very moment. Nothing plays until start(). */
  async ready() { if (!this.ctx) this.spare ??= this.open_(); const c = this.spare; if (!c) return; const room = await slice(echo(c)); if (!this.ctx) this.room = room }
  open_() {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null
    if (navigator.audioSession) try { navigator.audioSession.type = 'playback' } catch {} // otherwise an iPhone on silent plays nothing
    return new C()
  }
  start() {
    if (this.ctx) return this.ctx.resume()
    const c = this.spare || this.open_(); if (!c) return; this.spare = null
    this.wire(c); this.ctx.resume(); this.music.load(); if (this.muted) this.master.gain.value = 0
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.ctx.suspend() }) // the film stands still when nobody is looking, and so does its sound. main.js starts both again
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
    this.master = g(0.75); this.master.channelCount = 4; this.master.channelCountMode = 'explicit'; this.master.channelInterpretation = 'discrete' // sounds on 1 and 2, music on 3 and 4: one volume for both, but the sounds' compressor never touches the music
    const cable = (from, at, to, into = 0) => { const s = ctx.createChannelSplitter(4); from.connect(s); s.connect(to, at, into); s.connect(to, at + 1, into + 1) }, four = ctx.createChannelMerger(4), two = ctx.createChannelMerger(2), tune = ctx.createChannelMerger(2); four.connect(this.master); cable(this.master, 0, two); cable(this.master, 2, tune); const safe = ctx.createWaveShaper(); safe.curve = Float32Array.from({ length: 4097 }, (_, i) => { const x = i / 2048 - 1, a = Math.abs(x); return Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)) }); safe.connect(ctx.destination); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3

    two.connect(comp); tune.connect(safe); this.meter = ctx.createAnalyser(); tune.connect(this.meter); this.meter.fftSize = 256; this.meter.smoothingTimeConstant = 0.7; const low = ctx.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 30; const soft = ctx.createWaveShaper(); soft.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i / 512) - 1) * 1.5) / 1.5 * 1.08); comp.connect(low); low.connect(soft); soft.connect(safe); comp.connect(this.meter); this.bins = new Uint8Array(128)
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 18000; this.muffle.Q.value = 0.4; this.muffle.channelCount = 2; this.muffle.channelCountMode = 'explicit'; cable(this.muffle, 0, four)
    this.veil = ctx.createBiquadFilter(); this.veil.type = 'lowpass'; this.veil.frequency.value = 18000; this.veil.Q.value = 0.4; this.veil.channelCount = 2; this.veil.channelCountMode = 'explicit'; cable(this.veil, 0, four, 2) // the same for the music
    // A very large, dark room.
    const verb = ctx.createConvolver(), ir = this.room || finish(echo(ctx)); this.room = null
    verb.buffer = ir; this.send = g(1, verb); verb.connect(g(1.5, this.muffle)); this.dry = g(1, this.muffle)
    this.bus = {}; for (const l of LAYERS) this.bus[l] = g(0, this.dry); this.music = new Music(ctx, this.veil, this.send)
    const osc = (type, f, to, detune = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(to); o.start(); return o }
    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), nd = noise.getChannelData(0); let br = 0
    for (let i = 0; i < nd.length; i++) { br = br * 0.985 + (Math.random() * 2 - 1) * 0.12; nd[i] = br }
    this.noise = noise
    const bed = (type, f, q, to, gain) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const v = g(gain, to); s.connect(b); b.connect(v); s.start(0, Math.random() * 3); return { b, v } }
    this.wind = bed('bandpass', 420, 0.7, this.bus.wind, 1.6); bed('lowpass', 70, 0.8, this.bus.rumble, 1.25)
    const sea = bed('bandpass', 700, 0.4, this.bus.water, 0.8), swell = osc('sine', 0.13, g(0.4)); swell.disconnect(); const sg = g(0.4); swell.connect(sg); sg.connect(sea.v.gain)
    const lungs = bed('bandpass', 640, 1.4, this.bus.breath, 0), shape = ctx.createWaveShaper(); shape.curve = Float32Array.from({ length: 257 }, (_, i) => { const x = i / 128 - 1; return Math.max(0, x > 0 ? x : -x * 0.62) ** 1.6 })
    const lfo = osc('sine', 0.21, shape); const lg = g(2.4); shape.connect(lg); lg.connect(lungs.v.gain); const lt = g(180); lfo.connect(lt); lt.connect(lungs.b.frequency)
  }
  mute(on) { this.muted = on; if (this.ctx) this.master.gain.setTargetAtTime(on ? 0 : 0.75, this.ctx.currentTime, 0.08) }
  /** What visiting each place adds to the music on the ship, and quietly to the ending. `rooms` counts projects entered. */
  parts = { city: false, water: false, rooms: 0 }
  mix(name, slow = 1.2) {
    this.want = name; if (!this.ctx || this.now === name) return; const M = this.music, m = MIX[name] || {}, t = this.ctx.currentTime; this.now = name; this.ended = false; if (name !== 'off') M.drop(); if (name === 'pull') M.ahead(); else if (['room', 'city', 'ship', 'water', 'inside'].includes(name)) M.forget()
    if (STEMS.some((n) => m[n]) && !STEMS.some((n) => M.parts[n].v) && t - (M.heard || 0) > 1) M.restart() // out of silence it starts at the beginning
    for (const l of LAYERS) this.bus[l].gain.setTargetAtTime(m[l] || 0, t, slow)
    this.muffle.frequency.setTargetAtTime(m.muffle || 18000, t, slow * 0.6); this.veil.frequency.setTargetAtTime(m.soft || 18000, t, slow * 0.6); this.pulled = 0; this.slow = slow; this.fresh = t; if (name !== 'pull') this.balance(slow)
  }
  /** Sets every part of the music for this place, and for what is going on in it. */
  balance(slow) {
    const M = this.music, name = this.now, m = MIX[name] || {}, p = this.parts, e = clamp(this.energy), r = clamp(this.run), R = ROUNDS[name], q = R ? R[M.round % R.length] : {}
    for (const n of STEMS) {
      let v = m[n] || 0
      if (name === 'city') v += { pianoB: 0.25, strings: 0.35, bass: 0.25, pulse: 0.1 }[n] * e || 0
      if (name === 'climb') v += { strings: 0.4, high: 0.35, pianoC: 0.22, organLow: 0.3, bass: 0.25, ost: 0.2 }[n] * e || 0
      if (name === 'water') v += { ost: 0.45, pianoB: 0.3, pulse: 0.15, strings: 0.16, bass: 0.25 }[n] * r || 0 // the faster the years go by, the more of it there is
      if (name === 'ship') v += (p.city && { pianoB: 0.42 }[n]) || (p.water && { pulse: 0.34 }[n]) || (p.rooms && { strings: 0.2 + 0.05 * p.rooms, bass: 0.25, ost: p.rooms > 2 ? 0.14 : 0 }[n]) || 0 // one more layer for each place he has been
      M.level(n, v * (q[n] ?? 1), slow)
    }
  }
  /** The flight to the black hole, k from 0 to 1. Ask every frame. */
  build(k) {
    if (!this.ctx || this.now !== 'pull' || this.music.long) return; const x = clamp(k) * 2, i = Math.min(1, Math.floor(x)), f = x - i
    for (const n in PULL) this.music.level(n, PULL[n][i] + (PULL[n][i + 1] - PULL[n][i]) * f, 0.6)
  }
  /** He is held at the edge. `held` takes over on a bar line, and the clock goes straight on. Ask every frame; bar: where to come in if nobody could hear it until now. */
  hold(bar) { if (!this.ctx || this.now !== 'pull') return; const t = this.music.hold(bar); if (t) { for (const n of STEMS) this.music.level(n, 0, n === 'clock' ? 0.02 : 0.3, t - 0.02); this.bus.rumble.gain.setTargetAtTime(0, t, 1); this.bus.breath.gain.setTargetAtTime(0.12, t, 1) } }
  /** The visitor lets go of him. */
  open() { if (!this.ctx) return; this.mix('silence', 0.3); this.music.open() }
  /** He falls; `left`: seconds until the circle closes. Ask every frame. */
  land(left) { if (this.ctx) this.music.land(left) }
  /** The ending's music, t seconds after the black. Ask every frame. */
  cue(t) { if (this.ctx) this.music.cue(t, t < 17) }
  /** Kept for the old score's callers: the chords now live in the music itself. */
  setChord() {}
  env(to, t, peak, attack, decay) { const v = this.ctx.createGain(); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(peak, t + attack); v.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay); v.connect(to); return v }
  tone(type, f, to, t, dur, f2) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); o.connect(to); o.start(t); o.stop(t + dur + 0.05) }
  hiss(type, f, q, to, t, dur) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(to); s.start(t, Math.random() * 3); s.stop(t + dur) }
  pluck(n, t, a, to) { const f = hz(n); this.tone('triangle', f, this.env(to, t, a, 0.006, 0.45), t, 0.5); this.tone('sine', f * 2, this.env(to, t, a * 0.35, 0.004, 0.22), t, 0.26) }
  /** One note of the running chord, on the same piano. The visitor plays these by turning the years, and the more there are the fuller the music gets. */
  play(i, a = 0.16) { if (!this.ctx) return; this.run = Math.min(1.25, this.run + 0.14); this.music.note(i, a, this.run > 0.7) }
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
  /** The chord the whole film has been leaning towards: the last part of the ending. */
  resolve() { if (!this.ctx) return; this.mix('off', 0.3); this.ended = true; this.music.cue(13.2, false) }
  quiet(slow = 2) { if (this.ctx) { this.mix('off', slow); this.music.drop(slow) } }
  /** Somewhere else on the map. */
  reset() { this.ended = false; this.now = null; if (this.ctx) this.music.leave() }
  update(dt) {
    if (!this.ctx) return; const t = this.ctx.currentTime
    this.run *= Math.exp(-dt / 1.6); if (this.now && this.now !== 'pull' && t - this.fresh > this.slow * 2) this.balance(0.9)
    this.wind.b.frequency.setTargetAtTime(300 + 900 * this.energy, t, 0.3); this.wind.v.gain.setTargetAtTime(0.8 + 2.6 * this.energy, t, 0.3)
    this.meter.getByteFrequencyData(this.bins)
  }
  level(i, n) { return this.ctx && !this.muted ? this.bins[Math.floor((i / n) ** 1.4 * 80)] / 255 : 0.12 + 0.1 * rnd(i) }
}
export { clamp }
