// Plays the film's scenes through the film's own sound code, faster than life, and writes what a visitor would hear: NYC_MAP=... node dev/score/render.mjs /out/dir [name ...]
import { createRequire } from 'node:module'; import { join } from 'node:path'; import { writeFileSync, readFileSync, readdirSync, mkdtempSync, mkdirSync } from 'node:fs'; import { tmpdir } from 'node:os'
const root = join(import.meta.dirname, '../..'), map = process.env.NYC_MAP || join(root, '../../../nyc-christmas-map'), { rolldown } = await import(createRequire(join(map, 'package.json')).resolve('rolldown')), { chromium } = createRequire('/Users/kartikmehra/Developer/wardex/app/node_modules/')('playwright'), [out, ...only] = process.argv.slice(2); mkdirSync(out, { recursive: true })
const dir = mkdtempSync(join(tmpdir(), 'aud-')); writeFileSync(join(dir, 'e.js'), `import { Score } from ${JSON.stringify(join(root, 'src/audio.js'))}; import { BEATS } from ${JSON.stringify(join(root, 'src/ending.js'))}; window.Score = Score; window.BEATS = BEATS`)
const { output } = await (await rolldown({ input: join(dir, 'e.js') })).generate({ format: 'iife' }), files = Object.fromEntries(readdirSync(join(root, 'data/music')).map((f) => [f.slice(0, -4), readFileSync(join(root, 'data/music', f)).toString('base64')]))
writeFileSync(join(dir, 'i.html'), `<body>${Object.entries(files).map(([k, v]) => `<script type="text/plain" id="music-${k}">${v}</script>`).join('')}<script>${output[0].code}</script>`)
const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text())); await p.goto('file://' + join(dir, 'i.html'))
// Each: [seconds, what happens at these moments [time, code], what happens all the time]. s is the Score, t the time.
const glass = "s.knock('glass', 0.95); s.knock('glass', 0.9, 0, true)", years = (a, b, per) => `if (t > ${a} && t < ${b}) { const m = Math.floor((t - ${a}) * ${per}); if (m !== s.m0) { s.m0 = m; s.play(m, 0.13) } }`
const end = { at: [[0, "s.mix('off', 0.4)"]], all: 's.cue(t)' }, KN = (await p.evaluate(() => BEATS)).KN
const pull = (w, left = 17.43) => ({ at: [[0, "s.mix('ship', 0.1); s.parts.city = true"], [6, "s.mix('pull', 1.5); s.energy = 0"], [34 + w, 's.open()'], [34 + w + left + 0.62, "s.mix('silence', 0.3)"], [38 + w + left, "s.mix('dark', 2.5)"]], all: `if (t > 6 && t < ${34 + w}) t < 22 ? s.build(Math.min(1, (t - 6) / 14)) : s.hold(0); if (t > ${34 + w} && t < ${34 + w + left}) s.land(${34 + w + left} - t); if (t >= ${34 + w + left} && !s.shut) { s.shut = true; s.land(0) }` })
const SHOWS = {
  '1-room-to-space': [122, { at: [[0, "s.mix('dark')"], ...[1, 1.5, 2].map((t) => [t, glass]), [2.4, "s.mix('silence', 0.12)"], [4, "s.mix('room', 2)"], [30, "s.parts.city = true; s.mix('city'); s.energy = 0.15"], [66, "s.mix('climb')"], [88, "s.mix('ship', 1.6)"]], all: "if (t > 30 && t < 66) s.energy = Math.min(1, 0.15 + Math.max(0, t - 36) * 0.03); else if (t >= 66 && t < 88) s.energy = 0.35 + 0.4 * Math.min(1, (t - 66) / 14)" }],
  '2-years': [70, { at: [[0, "s.parts.water = true; s.mix('water')"], [56, "s.mix('climb')"]], all: years(9, 20, 4) + years(24, 50, 7) + "; if (t > 56) s.energy = 0.5 * Math.min(1, (t - 56) / 8)" }],
  '3-black-hole': [72, pull(0.9)], '3b-black-hole-waiting': [106, pull(37.3)], '3c-black-hole-held': [66, pull(0.2, 12.4)], '3d-black-hole-early': [66, pull(-4.6, 12.4)], '4-ending': [56, { at: [...end.at, ...KN.map((t) => [t, glass])], all: end.all }],
  'x-ending-music': [56, end], 'x-ending-knocks': [56, { at: KN.map((t) => [t, glass]) }],
  'x-ship-full': [90, { at: [[0, "s.parts = { city: true, water: true, rooms: 5 }; s.mix('ship', 1.6)"]] }], 'x-ship-first': [46, { at: [[0, "s.parts = { city: true, water: false, rooms: 0 }; s.mix('ship', 1.6)"]] }], 'x-inside': [46, { at: [[0, "s.mix('inside')"]] }], 'x-room': [88, { at: [[0, "s.mix('room', 1)"]] }],
}
for (const [name, [len, show]] of Object.entries(SHOWS)) {
  if (only.length && !only.includes(name)) continue
  const wav = await p.evaluate(async ({ len, show }) => {
    const ctx = new OfflineAudioContext(2, len * 48000, 48000), s = new Score(), todo = (show.at || []).map(([t, c]) => [t, new Function('s', 't', c)]), all = new Function('s', 't', show.all || ''); s.wire(ctx); s.music.still = true; await s.music.load(undefined, async () => {}, true)
    for (let t = 0; t < len; t += 0.016) ctx.suspend(t).then(() => { while (todo.length && todo[0][0] <= t + 1e-6) todo.shift()[1](s, t); all(s, t); s.update(0.016); ctx.resume() })
    const buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), f = new Float32Array(L.length * 2); for (let i = 0; i < L.length; i++) { f[i * 2] = L[i]; f[i * 2 + 1] = R[i] } const u = new Uint8Array(f.buffer); let bin = ''; for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(bin)
  }, { len, show })
  const pcm = Buffer.from(wav, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(384000, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); writeFileSync(join(out, name + '.wav'), Buffer.concat([h, pcm])); console.log(name)
}
await b.close()
