// Takes the pictures of the map from the film itself, and where the ship's doors are in them: node dev/mapshots.mjs [--look=/out/dir] [--only=ship,hold] [--nobuild]
// Builds the film first, writes data/map.json (greyscale pictures, their sizes, the doors), then packs it into the page. Run it again whenever the ship or a place changes. --look also saves each picture as a file, to check by eye.
import { createRequire } from 'node:module'; import { join } from 'node:path'; import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'; import { execFileSync } from 'node:child_process'
const root = join(import.meta.dirname, '..'), file = join(root, 'data/map.json'), flags = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v = true] = a.replace(/^--/, '').split('='); return [k, v] })), only = flags.only?.split(',')
const { chromium } = createRequire('/Users/kartikmehra/Developer/wardex/app/node_modules/')('playwright'), build = () => { if (!flags.nobuild) execFileSync('node', [join(root, 'build.mjs')], { stdio: 'inherit' }) }
const LIMIT = 300e3 // all of it together, as it sits in the page
build()
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1720, height: 720 }, deviceScaleFactor: 2 }); p.setDefaultTimeout(120e3); let bad = 0
p.on('pageerror', (e) => { console.log('ERROR', e.message, e.stack?.split('\n')[1] || '') })
await p.goto('file://' + join(root, 'the-knock.html')); await p.waitForFunction(() => window.film?.ready && film.warm.done)
await p.evaluate(() => {
  const V = film.P.constructor, I = film.I; film.full(true)
  const jump = async (id) => { window.__hold = false; Object.assign(I, { x: 0, y: 0, sx: 0, sy: 0, hold: false, push: 0 }); film.jump(id); while (film.now !== id) await new Promise((r) => setTimeout(r, 30)); await new Promise((r) => setTimeout(r, 900)); film.doorway.hide(); window.__hold = true }
  const run = (secs, act = {}) => { for (let t = 0; t < secs; t += 1 / 30) { if ('x' in act) I.x = I.sx = act.x; if ('y' in act) I.y = I.sy = act.y; I.hold = !!act.hold; if (act.stage && film.ch.stage === act.stage) break; film.step(1 / 30) } }
  /** Only this one thing on stage, with the lights. */
  const solo = (o) => { const top = o.parent, was = top.children.map((c) => [c, c.visible]); for (const c of top.children) { let lit = false; c.traverse((q) => { lit ||= !!q.isLight }); if (c !== o && !lit) c.visible = false } o.visible = true; return () => { for (const [c, v] of was) c.visible = v } }
  const look = (from, to, fov) => { const c = film.camera; c.position.copy(from); c.up.set(0, 1, 0); c.lookAt(to); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true) }
  const spot = (v) => { const q = v.clone().project(film.camera), c = film.renderer.domElement; return [((q.x + 1) / 2) * c.width, ((1 - q.y) / 2) * c.height] }
  /** Where the thing itself is, without the stars round it: the biggest group of neighbouring squares with enough in them. */
  function solid(a, W, H) {
    const n = 20, w = Math.ceil(W / n), h = Math.ceil(H / n), d = a.getImageData(0, 0, W, H).data, c = new Uint16Array(w * h); for (let y = 0, i = 1; y < H; y++) for (let x = 0; x < W; x++, i += 4) if (d[i] > 70) c[((y / n) | 0) * w + ((x / n) | 0)]++
    let best = [0, 0, W, H], most = 0; for (let i = 0; i < c.length; i++) if (c[i] > 24) { const todo = [i], r = [w, h, 0, 0]; let size = 0; c[i] = 0; while (todo.length) { const j = todo.pop(), x = j % w, y = (j / w) | 0; size++; r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y); for (let v = Math.max(0, y - 2); v <= Math.min(h - 1, y + 2); v++) for (let u = Math.max(0, x - 2); u <= Math.min(w - 1, x + 2); u++) if (c[v * w + u] > 24) { c[v * w + u] = 0; todo.push(v * w + u) } } if (size > most) { most = size; best = [r[0] * n, r[1] * n, (r[2] + 1) * n, (r[3] + 1) * n] } }
    return best
  }
  /** Points the camera at the thing from far away and closes in until it fills the picture. */
  function fill(from, to, fov) { look(from, to, fov); film.draw(); const f = film.renderer.domElement, q = document.createElement('canvas'); q.width = f.width; q.height = f.height; const a = q.getContext('2d'); a.drawImage(f, 0, 0); const [x0, y0, x1, y1] = solid(a, f.width, f.height), c = film.camera, mid = new V((x0 + x1) / f.width - 1, 1 - (y0 + y1) / f.height, 0.5).unproject(c); look(from, mid, Math.min(fov, fov * Math.max((x1 - x0) / f.width, (y1 - y0) / f.height) * 1.08)) }
  /** The film's picture, now, as greys. box: the part of it wanted, as fractions, or 'fit' to close in on the thing itself. kb: the most it may add to the page; the quality drops until it fits, then the size. */
  function take({ box = [0, 0, 1, 1], width, melt = 0, round = 0, gain = 1, gamma = 1, kb, quality = 0.5 }) {
    film.draw(); const f = film.renderer.domElement, all = document.createElement('canvas'); all.width = f.width; all.height = f.height; const a = all.getContext('2d', { willReadFrequently: true }); a.drawImage(f, 0, 0); let [x0, y0, x1, y1] = box === 'fit' ? [] : [box[0] * f.width, box[1] * f.height, box[2] * f.width, box[3] * f.height]
    if (box === 'fit') { [x0, y0, x1, y1] = solid(a, f.width, f.height); const m = (x1 - x0) * 0.03; x0 = Math.max(0, x0 - m); x1 = Math.min(f.width, x1 + m); y0 = Math.max(0, y0 - m); y1 = Math.min(f.height, y1 + m) }
    const w = Math.round(Math.min(width, x1 - x0)), h = Math.round((w * (y1 - y0)) / (x1 - x0)), out = document.createElement('canvas'); out.width = w; out.height = h; const o = out.getContext('2d'); o.imageSmoothingQuality = 'high'; o.drawImage(all, x0, y0, x1 - x0, y1 - y0, 0, 0, w, h)
    const im = o.getImageData(0, 0, w, h), d = im.data, m = melt * Math.min(w, h), ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t) }
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { let k = 1; if (m) k = ease(Math.min(x, w - 1 - x) / m) * ease(Math.min(y, h - 1 - y) / m); if (round) k *= ease((1 - Math.hypot(x / w - 0.5, y / h - 0.5) * 2) / round); const v = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; d[i] = d[i + 1] = d[i + 2] = Math.min(255, 255 * gain * v ** gamma) * k } // the edges melt into the black of the map
    o.putImageData(im, 0, 0); let src; for (let q = quality; q > 0.08; q -= 0.03) { src = out.toDataURL('image/webp', q); if (src.length < kb * 1e3) break } if (src.length >= kb * 1e3) return take({ box, width: Math.round(w * 0.92), melt, round, gain, gamma, kb, quality: 0.2 })
    return { w, h, src, at: ([x, y]) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)], per: 1 / (x1 - x0) }
  }
  const plain = ({ w, h, src }) => ({ w, h, src }), empty = () => { const o = film.hole.centre.clone(); film.hole.centre.set(0, 0, 1e7); return () => film.hole.centre.copy(o) }
  const space = async (o, then) => { await jump('ship'); run(3); film.go('ship'); film.step(1 / 60); /* the veil is all the way up by now */ const back = solo(o), light = empty(); try { return then(light) } finally { back(); light() } }
  const dark = () => { const S = film.ship, far = new V(0, -9e3, 0); for (let i = 0; i < 30; i++) S.update(5 + i / 30, 1 / 30, far, new Set()); for (const g of S.gates) g.u.uOn.value = 0; S.group.updateMatrixWorld(true) }
  const mouth = (g) => { const c = g.group.getWorldPosition(new V()), up = new V(0, 5 * (g.scale || 2), 0).transformDirection(g.group.matrixWorld).multiplyScalar(5 * (g.scale || 2)).add(c); return [spot(c), spot(up)] }
  window.TAKE = {
    ship: () => space(film.ship.group, () => { dark(); const S = film.ship.group; fill(S.localToWorld(new V(0, 2, 1500)), S.localToWorld(new V(0, -12, 0)), 12); const s = take({ box: 'fit', width: 1800, melt: 0.05, kb: 130, gain: 1.15 }), doors = film.ship.gates.map((g) => { const [c, u] = mouth(g); return [g.id, ...s.at(c), Math.hypot(u[0] - c[0], u[1] - c[1]) * s.per].map((v) => (typeof v === 'number' ? +v.toFixed(4) : v)) }); return { ...plain(s), doors } }),
    hold: () => space(film.ship.group, () => { dark(); const S = film.ship.group, g = film.ship.gates.find((g) => g.id === 'hold') || film.ship.gates.at(-1), at = g.group.position; look(S.localToWorld(new V(at.x - 14, at.y + 4, 95)), S.localToWorld(new V(at.x, at.y - 5, 0)), 34); return plain(take({ box: [0.25, 0, 0.75, 1], width: 700, round: 0.55, kb: 26, gain: 1.1 })) }),
    space: () => { const m = film.PLACES.find((w) => w.id === 'city').mesh; return space(m, () => { film.fig.root.visible = true; run(1.5); I.sx = 60; film.step(1 / 60); I.sx = 0; return plain(take({ box: [0.29, 0.68, 0.71, 1], width: 700, melt: 0.2, kb: 17, gain: 1.1 })) }) }, // Earth's curve and him over it, as he hangs there; the visitor's light is out of the picture
    water: () => { const m = film.PLACES.find((w) => w.id === 'water').mesh; return space(m, () => { const r = m.scale.x, c = m.position; fill(new V(c.x - r * 0.8, c.y + r * 1.9, c.z + r * 5.6), c, 42); return plain(take({ box: 'fit', width: 600, melt: 0.04, kb: 24 })) }) },
    canyon: () => space(film.PLACES.find((w) => w.id === 'water').mesh, (light) => { light(); film.PLACES.find((w) => w.id === 'water').mesh.visible = false; const h = film.hole.centre; look(new V(h.x, h.y + 190, h.z + 1560), h, 27); return plain(take({ box: 'fit', width: 900, melt: 0.12, kb: 34 })) }),
    city: async () => { await jump('city'); run(0.9); film.fig.root.visible = false; try { return plain(take({ box: [0, 0.05, 1, 1], width: 840, round: 0.5, kb: 24, gain: 1.2 })) } finally { film.fig.root.visible = true } },
    room: async () => { await jump('room'); for (const [x, y] of [[0.35, -0.2], [0.45, 0], [-0.45, 0.2]]) { I.x = I.sx = x; I.y = I.sy = y; TAP(); run(0.55, { x, y }) } run(30, { x: 0.42, y: 0.22, stage: 'window' }); run(3, { x: 0.42, y: 0.22 }); return plain(take({ box: [0.115, 0, 0.885, 0.94], width: 660, kb: 39, gain: 1.5, gamma: 1.3 })) },
    home: async () => { await jump('home'); run(2, { x: 0, y: 0 }); return plain(take({ box: [0.075, 0.075, 0.925, 0.93], width: 400, kb: 13, gain: 2, gamma: 1.3 })) },
  }
})
const old = existsSync(file) ? JSON.parse(readFileSync(file)) : { pics: {} }, out = { pics: { ...old.pics } }
for (const id of ['room', 'city', 'space', 'ship', 'hold', 'water', 'canyon', 'home']) if (!only || only.includes(id)) try { out.pics[id] = await p.evaluate((id) => TAKE[id](), id); const s = out.pics[id]; console.log(`${id.padEnd(7)}${s.w}x${s.h}  ${(s.src.length / 1e3).toFixed(0)} kB`) } catch (e) { bad++; console.log('FAILED', id, 'keeping the last one.', e.message.slice(0, 300)) }
await b.close(); const text = JSON.stringify(out); writeFileSync(file, text)
if (flags.look) { mkdirSync(flags.look, { recursive: true }); for (const [id, s] of Object.entries(out.pics)) writeFileSync(join(flags.look, id + '.webp'), Buffer.from(s.src.split(',')[1], 'base64')) }
for (const d of out.pics.ship?.doors || []) console.log('door', ...d); console.log(`data/map.json ${(text.length / 1e3).toFixed(0)} kB`); if (text.length > LIMIT) { bad++; console.log(`TOO BIG: the limit is ${LIMIT / 1e3} kB. Lower a picture's kb.`) }
build(); process.exitCode = bad ? 1 : 0
