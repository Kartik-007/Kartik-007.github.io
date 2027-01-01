import { file } from './files.js'
// Plays the recorded parts of the score (data/music, made by dev/score). Every part is the same 8 bars long and runs on one clock, so any of them can come or go at any moment and still fit.
export const BEAT = 0.9, LOOP = 24 * BEAT, LEAD = 0.35 // LEAD: seconds in front of the loop in each file. They are the loop's own end, so it stays seamless wherever a decoder decides to start
export const STEMS = ['pulse', 'pianoA', 'organLow', 'pianoB', 'strings', 'bass', 'high', 'ost', 'pianoC', 'clock'] // in the order they are needed
const TRIM = { pulse: 0.70, pianoA: 0.42, organLow: 0.34, pianoB: 0.48, strings: 0.39, bass: 0.48, high: 0.21, ost: 0.42, pianoC: 0.50, clock: 0.29 } // evens them out
// Letting go at the black hole (dev/score/letgo.py) is one piece in three files. [how loud, where the part that can go round begins and ends, in seconds]
const BAR = 3 * BEAT, LONG = { held: [0.795, 6 * BAR, 10 * BAR], fall: [1.336, BEAT + 4 * BAR, BEAT + 6 * BAR], gone: [1.336] }
// What the visitor's own notes are taken from, bar by bar, and the notes there are recordings of.
const CHORDS = [[57, 62, 65, 69], [57, 60, 65, 69], [57, 62, 65, 69], [58, 62, 67, 69], [57, 62, 65, 69], [58, 62, 65, 72], [60, 65, 67, 72], [60, 64, 67, 72]], NOTES = [50, 53, 57, 60, 62, 65, 69, 72, 76, 81], EACH = 1.8

export class Music {
  parts = {}; asked = {}; line = Promise.resolve(); done = false; cueing = null; long = null
  constructor(ctx, out, send) { this.ctx = ctx; this.out = out; this.send = send; this.t0 = ctx.currentTime + 0.05; for (const n of STEMS) { const g = ctx.createGain(); g.gain.value = 0; g.connect(out); this.parts[n] = { g, v: 0 } } }
  /** Unpacks the parts one at a time, away from the picture, and lets each join as soon as it is there. Until then there is just quiet. `all`: the long pieces too, for rendering the score; the film asks for those with need(). */
  async load(read = fromPage, rest = idle, all = false) { this.read = read; this.rest = rest; for (const n of [...STEMS, 'notes']) await this.need(n); if (all) for (const n of [...Object.keys(LONG), 'ending']) await this.need(n); this.done = true }
  /** Unpacks one part, if it isn't there yet. Unpacked music is large, a minute of it is 20 MB, so the pieces that are heard once come when they are close and leave with drop(). */
  need(n) { return (this.asked[n] ??= (this.line = this.line.then(() => this.unpack(n)))) }
  async unpack(n) {
    const small = matchMedia('(pointer: coarse)').matches, rate = small ? 32000 : this.ctx.sampleRate // phones get the files at their own rate, which takes a third less memory
    try {
      await this.rest(); const data = await this.read(n), b = await new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, rate).decodeAudioData(data), at = mark(b); if (this.parts[n]) { Object.assign(this.parts[n], { b, at }); this.run(n) } else if (this.asked[n]) this[n + 'Part'] = { b, at }
    } catch (e) { console.error('music', n, e) }
  }
  /** The black hole is near: its three pieces, then the ending. */
  ahead() { for (const n of [...Object.keys(LONG), 'ending']) this.need(n) }
  /** Somewhere else: what is playing of them plays on, but the page lets go of them. */
  forget() { for (const n of [...Object.keys(LONG), 'ending']) { delete this.asked[n]; this[n + 'Part'] = null } }
  get at() { return ((((this.ctx.currentTime - this.t0) % LOOP) + LOOP) % LOOP) } // where we are in the 8 bars
  get round() { return Math.max(0, Math.floor((this.ctx.currentTime - this.t0) / LOOP)) }
  run(n) { const p = this.parts[n]; if (!p.b) return; const s = this.ctx.createBufferSource(), t = Math.max(this.ctx.currentTime + 0.03, this.t0); s.buffer = p.b; s.loop = true; s.loopStart = p.at; s.loopEnd = p.at + LOOP; s.connect(p.g); s.start(t, p.at + ((t - this.t0) % LOOP)); p.s = s }
  /** Back to the first bar. Only when nothing can be heard. */
  restart() { this.t0 = this.ctx.currentTime + 0.06; for (const n of STEMS) { const p = this.parts[n]; if (p.s) { p.s.stop(); p.s.disconnect(); p.s = null } this.run(n) } }
  /** The next whole beat (or bar) that is at least this far off. */
  next(every, soon) { return this.t0 + Math.ceil((this.ctx.currentTime + soon - this.t0) / every) * every }
  /** Starts one of the long parts at `when`, `from` seconds into it, and takes the last one away at `swap`. */
  play(kind, when, from = 0, swap = when, soft = 0.004) {
    const p = this[kind + 'Part'], [loud, a, b] = LONG[kind], s = this.ctx.createBufferSource(), g = this.ctx.createGain(); this.leave(0.03, swap); s.buffer = p.b; if (b) { s.loop = true; s.loopStart = p.at + a; s.loopEnd = p.at + b }
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(loud, when + soft); s.connect(g); g.connect(this.out); s.start(when, p.at + from); this.long = { kind, s, g, zero: when - from }
  }
  /** He is held: from the next bar on, and round and round until he is let go. bar: where to come in, if the sound was off until now. Returns the moment it starts. */
  hold(bar = 0) { this.need('held'); if (this.long || !this.heldPart) return 0; const t = this.next(BAR, 0.08); this.play('held', t, bar * BAR, t, bar ? 1 : 0.004); return t }
  /** Let go. It gathers at once and lands on the next beat. */
  open() { if (!this.fallPart) return; const now = this.ctx.currentTime, beat = this.next(BEAT, 0.12); this.play('fall', Math.max(now, beat - BEAT), Math.max(0, now - beat + BEAT), beat - 0.01, 0.1); this.long.beat = beat }
  /** Falling, and `left` seconds until the circle closes. The last chord comes with the bar nearest to that, however fast the visitor made it go. Ask every frame. */
  land(left) {
    this.need('fall'); this.need('gone')
    if (!this.fallPart || !this.gonePart || this.long?.kind === 'gone') return; if (this.long?.kind !== 'fall') { if (left > 3) this.open(); return } // the sound came on halfway down
    const now = this.ctx.currentTime, { beat } = this.long, bar = beat + Math.max(1, Math.ceil((now + 0.05 - beat) / BAR)) * BAR; if (left <= 0 || (bar - now < 0.3 && now + left - bar < BAR / 2)) this.play('gone', bar)
  }
  leave(slow = 0.4, when = this.ctx.currentTime) { const c = this.long; if (!c) return; this.long = null; c.g.gain.cancelScheduledValues(when); c.g.gain.setTargetAtTime(0, when, slow); c.s.stop(when + slow * 9) }
  level(n, v, slow, when = this.ctx.currentTime) { const p = this.parts[n]; v *= TRIM[n]; if (Math.abs(v - p.v) < 0.015 * TRIM[n] && v) return; if (v === p.v) return; p.v = v; p.g.gain.setTargetAtTime(v, when, slow); if (v) this.heard = this.ctx.currentTime }
  /** A note of the chord being played, on the next half step of the piano, so that whatever the visitor does is in time and in tune. */
  note(i, a, fast) {
    const p = this.notesPart; if (!p) return; const now = this.ctx.currentTime, k = Math.ceil((now + 0.01 - this.t0) / (BEAT / 6)); if (k === this.slot || (fast && k % 2)) return; this.slot = k; const t = this.t0 + k * (BEAT / 6), c = CHORDS[Math.floor((((t + 0.02 - this.t0) % LOOP) + LOOP) % LOOP / (3 * BEAT))], m = c[((i % 4) + 4) % 4] + 12 * ((((i >> 2) % 2) + 2) % 2)
    a *= (k % 6 === 0 ? 1.25 : k % 2 ? 0.75 : 1) * (0.85 + 0.3 * Math.random()); let j = 0; NOTES.forEach((n, q) => { if (Math.abs(n - m) < Math.abs(NOTES[j] - m)) j = q }); const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), w = this.ctx.createGain(); s.buffer = p.b; s.playbackRate.value = 2 ** ((m - NOTES[j]) / 12); g.gain.value = a * 3; w.gain.value = a * 1.2; s.connect(g); g.connect(this.out); s.connect(w); w.connect(this.send); s.start(t, p.at + j * EACH, EACH - 0.06)
  }
  /** The ending, one piece from the black to the last note. t: seconds since the black, by the film's clock; say it every frame and the music keeps to it. */
  cue(t, hold = true) {
    this.need('ending')
    const p = this.endingPart, now = this.ctx.currentTime; if (!p || (this.ctx.state !== 'running' && !this.still) || t > p.b.duration - p.at - 0.5) return
    const c = this.cueing; if (c && (!hold || Math.abs(now - c.t - t) < 0.09)) return
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), soft = c ? 0.05 : t < 0.5 ? 0.01 : 0.5; s.buffer = p.b; g.gain.setValueAtTime(0, now); g.gain.setTargetAtTime(1, now, soft); s.connect(g); g.connect(this.out); s.start(now, p.at + Math.max(0, t)); if (c) this.drop(0.05); this.cueing = { s, g, t: now - Math.max(0, t) }
  }
  drop(slow = 0.4) { const c = this.cueing; if (!c) return; this.cueing = null; c.g.gain.cancelScheduledValues(this.ctx.currentTime); c.g.gain.setTargetAtTime(0, this.ctx.currentTime, slow); c.s.stop(this.ctx.currentTime + slow * 9) }
}
/** Each file carries one click 50 ms in, before the music: it tells where this browser's decoder put the start. */
function mark(b) { const d = b.getChannelData(0), n = Math.round(b.sampleRate * 0.14); let k = 0; for (let i = 1; i < n; i++) if (Math.abs(d[i]) > Math.abs(d[k])) k = i; return k / b.sampleRate - 0.05 + LEAD }
const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(() => setTimeout(r, 30), { timeout: 1500 }) : setTimeout(r, 150)))
/** The files travel at the very end of the page as text, which costs the film nothing until they are asked for. */
async function fromPage(n) {
  const own = await file('music-' + n); if (own) return own
  while (!document.getElementById('music-' + n)) { if (document.readyState === 'complete') throw new Error('missing'); await new Promise((r) => setTimeout(r, 200)) }
  const e = document.getElementById('music-' + n), url = 'data:audio/mp4;base64,' + e.textContent; try { return await (await fetch(url)).arrayBuffer() } catch { const s = atob(e.textContent), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer }
}
