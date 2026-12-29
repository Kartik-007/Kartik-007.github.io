// Stills for the career planet: one picture per job, to test whether each reads in three seconds. Nothing in the film uses this file.
// node dev/shot.mjs dev/stills.js /out/uiuc 1 --set=s=uiuc,words=1      s: uiuc, biz, agility, deloitte. words=0 hides the headline.
import * as THREE from 'three'
import { inkMaterial, visitorLight } from '../src/ink.js'
import { Ocean, DEPTH } from '../src/ocean.js'
import { makeFigure } from '../src/figure.js'
import { clamp, lerp, ss, rnd, TAU } from '../src/util.js'

const { sin, cos, PI, abs, max, min } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const SANS = 'Archivo, "Helvetica Neue", Arial, sans-serif', MONO = '"Martian Mono", Menlo, monospace'

// ---------- kit ----------
let PART = 'fall', snowing = false // which of the UIUC frames: fall, winter, grad
const SNOW = 'if (vInkN.y > .5) { inkToneV = 1.; inkLight = max(inkLight, 1.15); }'
const ink = (tone = 0.85, o = {}) => inkMaterial({ tone, dir: [0.12, 1, 0.08], ...(snowing ? { fragmentBody: SNOW } : {}), ...o })
const mesh = (g, m, p, r) => { const o = new THREE.Mesh(g, m); if (p) o.position.set(...p); if (r) o.rotation.set(...r); return o }
const box = (w, h, d, m, ...p) => mesh(new THREE.BoxGeometry(w, h, d), m, p)
const rod = (a, b, r, m, r2 = r, n = 10) => { const d = b.clone().sub(a), o = mesh(new THREE.CylinderGeometry(r2, r, d.length(), n), m); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o }
const ball = (r, m, p, s = [1, 1, 1], n = 24) => { const o = mesh(new THREE.SphereGeometry(r, n, n * 0.7 | 0), m, p); o.scale.set(...s); return o }
const lathe = (pts, m, n = 48) => mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n), m)
const sheet = (nu, nv, f) => { const g = new THREE.BufferGeometry(), p = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...f(i / nu, j / nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; ix.push(a, b, c, b, d, c) } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g }
/** A flat drawing. draw(x, w, h) in pixels, 200 to the metre. */
const flat = (w, h, draw, { clear = false, px = 200, both = true } = {}) => { const c = document.createElement('canvas'); c.width = w * px; c.height = h * px; const x = c.getContext('2d'); x.textBaseline = 'middle'; x.lineJoin = x.lineCap = 'round'; draw(x, c.width, c.height); const t = new THREE.CanvasTexture(c); t.anisotropy = 16; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: clear, depthWrite: !clear, side: both ? THREE.DoubleSide : THREE.FrontSide })) }
const label = (text, size = 0.4, { col = '#fff', font = SANS, weight = 700, bg } = {}) => { const px = 160, c = document.createElement('canvas').getContext('2d'), f = `${weight} ${size * px}px ${font}`; c.font = f; const w = c.measureText(text).width / px + size * 0.8, h = size * 1.5; const o = flat(w, h, (x, W, H) => { if (bg) { x.fillStyle = bg; x.fillRect(0, 0, W, H) } x.font = f; x.fillStyle = col; x.textAlign = 'center'; x.fillText(text, W / 2, H * 0.54) }, { clear: true, px }); o.renderOrder = 6; return o }
/** Broken white water round something standing in the sea. */
const foam = (rx, rz, square = 0) => { const o = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0xd8d8d8, side: THREE.DoubleSide }); for (const [k, w] of [[1.03, 0.05], [1.14, 0.022]]) { const pts = [], ix = [], n = 160; for (let i = 0; i <= n; i++) { const a = i / n * TAU, q = square ? 1 / max(abs(cos(a)), abs(sin(a))) : 1, j = 1 + 0.03 * sin(a * 9 + k * 7) + 0.02 * sin(a * 23), t = w * (0.4 + rnd(i * 3 + k * 50) * 1.2) * (k > 1.1 && sin(a * 7 + 1) < 0 ? 0 : 1); for (const e of [-t, t]) pts.push(cos(a) * (rx * q * k * j + e), 0, sin(a) * (rz * q * k * j + e)) } for (let i = 0; i < n; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setIndex(ix); o.add(new THREE.Mesh(g, m)) } o.position.y = 0.09; return o }
const put = (o, x, y, z, ry = 0, s = 1) => { o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); return o }
const PAPER = '#dcdcdc', INK = '#060606'
const pen = (x, w, c = INK) => { x.strokeStyle = c; x.lineWidth = w }
const line = (x, ...p) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) x[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); x.stroke() }

const people = []
const person = (pose, { suit = 0, yaw = 0, pitch = 0, phase = 0, speed = 1.2 } = {}) => { const f = makeFigure(); f.suit = suit; f.pose(pose); f.look(yaw, pitch); f.walkSpeed = speed; f.walkPhase = phase; people.push(f); return f }

/** Him at his desk, facing -z: we see his back and what is on the screen. The base stands in the water. */
function desk(screen, { w = 1.5, h = 0.86, books = false } = {}) {
  const g = new THREE.Group(), wood = ink(0.7), dark = ink(0.3), f = person('sit'); f.root.position.y = f.heights.sit; g.add(f.root)
  g.add(box(3, 0.5, 3, ink(0.5), 0, -0.27, -0.35), box(1.9, 0.05, 0.75, wood, 0, 0.72, -0.68))
  for (const x of [-0.88, 0.88]) for (const z of [-0.36, -0.98]) g.add(box(0.05, 0.72, 0.05, dark, x, 0.36, z))
  g.add(box(0.46, 0.05, 0.44, dark, 0, 0.47, 0), rod(V(0, 0, 0), V(0, 0.47, 0), 0.035, dark)); for (let i = 0; i < 5; i++) g.add(rod(V(0, 0.08, 0), V(cos(i / 5 * TAU) * 0.28, 0.03, sin(i / 5 * TAU) * 0.28), 0.02, dark))
  g.add(box(0.5, 0.02, 0.16, wood, 0, 0.755, -0.5), box(0.07, 0.3, 0.05, dark, 0, 0.86, -0.95), box(0.36, 0.02, 0.2, dark, 0, 0.755, -0.93))
  const cy = 0.98 + h / 2; g.add(box(w + 0.07, h + 0.07, 0.04, dark, 0, cy, -0.93)); const s = flat(w, h, screen, { px: 500 }); s.position.set(0, cy, -0.905); g.add(s)
  const glow = new THREE.PointLight(0xffffff, 1.6); glow.position.set(0, cy, -0.6); g.add(glow); const fo = foam(1.5, 1.5, 1); fo.position.set(0, -0.0, -0.35); fo.name = 'foam'; g.add(fo)
  if (books) for (let i = 0; i < books; i++) g.add(mesh(new THREE.BoxGeometry(0.36, 0.055, 0.26), ink(i % 2 ? 0.95 : 0.5), [-0.7, 0.775 + i * 0.056, -0.66], [0, (rnd(i) - 0.5) * 0.4, 0]))
  return g
}

// ---------- UIUC ----------
function almaMater() {
  const g = new THREE.Group(), bronze = ink(0.86, { dir: [0.25, 1, 0.15], side: THREE.DoubleSide }), skin = ink(0.82, { dir: [0.3, 1, 0.1] }), stone = ink(0.55), hair = ink(0.42, { dir: [0.4, 1, 0.3] })
  // the block she stands on
  const block = (w0, w1, h, d0, d1, y, m) => { const o = box(1, h, 1, m, 0, y + h / 2, 0), p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const up = p.getY(i) > 0; p.setX(i, p.getX(i) * (up ? w1 : w0)); p.setZ(i, p.getZ(i) * (up ? d1 : d0)) } o.geometry.computeVertexNormals(); return o }
  g.add(block(5.3, 5.2, 0.35, 3.5, 3.4, 0, stone), block(3.1, 2.75, 1.75, 2.9, 2.6, 0.3, stone), block(4.7, 4.3, 1.55, 2.1, 1.9, 0.3, stone), block(2.75, 2.7, 0.22, 2.5, 2.45, 2.05, bronze), block(4.2, 4.15, 0.12, 1.9, 1.85, 1.85, bronze))
  const words = flat(2.6, 1.6, (x, w, h) => { x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `500 ${h * 0.2}px "Cormorant Garamond", Georgia, serif`; x.letterSpacing = '6px'; x.fillText('ALMA MATER', w / 2, h * 0.2); x.font = `500 ${h * 0.108}px "Cormorant Garamond", Georgia, serif`; x.letterSpacing = '2px'; ['TO THY HAPPY CHILDREN', 'OF THE FUTURE', 'THOSE OF THE PAST', 'SEND GREETINGS'].forEach((l, i) => x.fillText(l, w / 2, h * (0.44 + i * 0.135))) }, { clear: true, px: 400 }); words.position.set(0, 1.18, 1.4); words.rotation.x = -0.085; words.position.z = 1.395; g.add(words)
  const head = (knot = true) => { const h = new THREE.Group(), face = ink(1, { dir: [0.2, 1, 0.1], glow: 0.16 }), dk = ink(0.08)
    h.add(rod(V(0, -0.34, -0.02), V(0, -0.08, 0), 0.105, skin, 0.085), ball(0.2, face, [0, 0, 0.02], [0.8, 1.12, 0.92]), ball(0.075, face, [0, -0.15, 0.09], [1, 0.7, 0.9], 14))
    h.add(ball(0.222, hair, [0, 0.055, -0.055], [0.95, 1.04, 1])); for (const e of [-1, 1]) { for (let i = 0; i < 6; i++) { const a = i / 5; h.add(ball(0.068, hair, [e * lerp(0.03, 0.18, a ** 0.7), lerp(0.2, -0.02, a ** 1.5), lerp(0.15, 0.03, a)], [1, 0.85, 1], 12)) } h.add(ball(0.03, dk, [e * 0.066, 0.015, 0.182], [1.15, 0.32, 0.5], 10), rod(V(e * 0.03, 0.058, 0.198), V(e * 0.105, 0.05, 0.172), 0.009, dk, 0.006, 6)) }
    h.add(rod(V(0, 0.04, 0.195), V(0, -0.045, 0.232), 0.013, face, 0.023, 8), ball(0.032, dk, [0, -0.1, 0.184], [1.1, 0.2, 0.4], 10)); if (knot) h.add(ball(0.1, hair, [0, 0.12, -0.25])); return h }
  // a robed body: folds run down it and fade out towards the shoulders
  const prof = (v) => v < 0.55 ? lerp(0.98, 0.52, (v / 0.55) ** 0.8) : v < 0.86 ? lerp(0.52, 0.6, ss(0.55, 0.86, v)) : lerp(0.6, 0.12, ((v - 0.86) / 0.14) ** 3)
  const robe = (H, open, seed) => mesh(sheet(180, 60, (u, v) => { const a = u * TAU, fz = max(0, sin(a)), gown = open && fz > 0.86 && v < 0.94, k = (1 - v) ** 0.7, fold = gown ? 0.03 * cos(a * 34) * k : 0.085 * sin(a * 11 + seed + 0.6 * sin(v * 3)) * k, r = prof(v) + fold - (gown ? 0.07 : 0); return [cos(a) * r * 1.02, v * H, -sin(a) * -r * 0.72] }), bronze)
  const her = new THREE.Group(); her.position.y = 2.27; her.add(robe(3.3, true, 0.4)); const S = 3.02
  her.add(put(head(), 0, 3.56, 0.04, 0, 1.2))
  for (const s of [-1, 1]) {
    const sh = V(s * 0.34, S, 0.0), el = V(s * 1.02, S + 0.02, 0.2), wr = V(s * 1.72, S + 0.74, 0.34)
    // wide sleeve, hanging down under the arm
    her.add(mesh(sheet(56, 26, (u, v) => { const a = u * TAU, c = sh.clone().lerp(V(s * 1.12, S + 0.1, 0.24), v), r = lerp(0.3, 0.27, v), low = max(0, -sin(a)), hang = low ** 2.2 * lerp(0.1, 1.05, ss(0, 0.7, v)), f = 0.05 * sin(a * 3 + v * 9) + 0.03 * sin(v * 26 + a); return [c.x + s * low * -0.3 * v, c.y + sin(a) * (r + f) - hang, c.z + cos(a) * (r * 1.15 * (1 - 0.45 * low * v) + f)] }), bronze))
    her.add(rod(el, wr, 0.115, skin, 0.07), ball(0.09, skin, [wr.x + s * 0.09, wr.y + 0.05, wr.z], [1.3, 0.55, 0.95], 14))
    for (let i = 0; i < 4; i++) { const b = V(wr.x + s * 0.17, wr.y + 0.07, wr.z - 0.055 + i * 0.037); her.add(rod(b, b.clone().add(V(s * 0.2, 0.07 + 0.035 * i, 0.01 * i)), 0.018, skin, 0.013, 6)) } her.add(rod(V(wr.x + s * 0.04, wr.y + 0.06, wr.z + 0.05), V(wr.x + s * 0.08, wr.y + 0.2, wr.z + 0.12), 0.02, skin, 0.014, 6))
  }
  g.add(her)
  // Labour and Learning, behind her; between them the throne
  g.add(box(2.6, 1.5, 0.7, bronze, 0, 2.7, -0.85))
  for (const s of [-1, 1]) { const o = new THREE.Group(); o.add(robe(2.5, false, s * 2)); o.add(put(head(s > 0), 0, 2.72, 0.03, 0, 1)); o.add(rod(V(-0.42, 2.12, 0), V(-0.5, 1.6, 0.25), 0.13, skin, 0.1), rod(V(-0.5, 1.6, 0.25), V(0.1, 1.62, 0.5), 0.095, skin, 0.07), rod(V(0.42, 2.12, 0), V(0.52, 1.62, 0.2), 0.13, skin, 0.1), rod(V(0.52, 1.62, 0.2), V(0, 1.8, 0.52), 0.095, skin, 0.07)); put(o, s * 1.32, 1.98, -0.55, -s * 0.75, 0.95); g.add(o) }
  const f = foam(2.7, 1.8, 1); f.name = 'foam'; g.add(f); return g
}
function auditorium() {
  const g = new THREE.Group(), brick = ink(0.42), pale = ink(0.95), roof = ink(0.62, { dir: [0.3, 1, 0.2] }), dark = ink(0.06)
  const b = (w, h, d, x, y, z, m) => { const o = box(w, h, d, m, x, y + h / 2, z); g.add(o); return o }
  b(46, 1.6, 46, 0, 0, -10, pale); b(44, 13, 42, 0, 1.6, -11, brick); b(45.4, 1.1, 43.4, 0, 14.6, -11, pale); b(43, 3.2, 41, 0, 15.7, -11, brick); b(44, 0.8, 42, 0, 18.9, -11, pale)
  b(26, 13, 3, 0, 1.6, 10.5, brick); b(27.4, 1.6, 4.4, 0, 14.3, 10.5, pale); b(25.6, 3.2, 3, 0, 15.9, 10.2, brick); b(26.6, 0.9, 4, 0, 19.1, 10.2, pale)
  for (let i = 0; i < 4; i++) b(30 - i * 1.6, 0.45, 9 - i * 1.4, 0, i * 0.42, 12.5, pale)
  for (const x of [-11.6, -8.9, -3.9, 3.9, 8.9, 11.6].concat([-6.2, 6.2].slice(2))) { const c = lathe([[0.95, 0], [0.95, 0.4], [0.74, 0.5], [0.66, 10.8], [0.95, 11.2], [0.95, 11.6]], pale, 20); c.position.set(x, 2, 13.2); g.add(c) }
  for (const x of [-6.4, 0, 6.4]) { b(3.3, 5.2, 0.4, x, 2, 12.15, dark); const a = mesh(new THREE.CylinderGeometry(1.65, 1.65, 0.4, 28), dark, [x, 7.2, 12.15], [PI / 2, 0, 0]); g.add(a, mesh(new THREE.TorusGeometry(1.85, 0.2, 8, 28, PI), pale, [x, 7.2, 12.3])); for (const e of [-0.55, 0.55]) b(0.14, 6.4, 0.2, x + e, 2, 12.4, pale); b(3.3, 0.16, 0.2, x, 5.2, 12.4, pale); b(4.2, 2, 0.3, x, 11, 12.2, pale) }
  for (const s of [-1, 1]) for (const x of [15.8, 19.4]) { b(1.7, 3.4, 0.3, s * x, 3.4, 10.1, pale); b(1.25, 3, 0.4, s * x, 3.6, 10.15, dark); b(1.7, 3.2, 0.3, s * x, 9, 10.1, pale); b(1.25, 2.8, 0.4, s * x, 9.2, 10.15, dark) }
  for (let i = 0; i < 7; i++) b(2.4, 1.1, 0.3, -10.5 + i * 3.5, 17, 11.8, pale)
  g.add(put(lathe([[19.6, 0], [19.6, 1.6], [18.2, 1.8], [18.2, 3]], pale, 72), 0, 19.4, -10))
  const dome = [[18, 3]]; for (let i = 0; i <= 14; i++) { const a = i / 14 * 1.36; dome.push([cos(a) * 17.6, 3 + sin(a) * 9.4]) } g.add(put(lathe(dome, roof, 72), 0, 19.4, -10), put(lathe([[4.6, 12], [4.6, 13], [3.9, 13.2], [3.2, 14.1], [0.4, 14.5], [0.3, 15.8], [0, 16]], pale, 36), 0, 19.4, -10))
  for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, pts = []; for (let k = 0; k <= 8; k++) { const e = k / 8 * 1.3; pts.push(V(cos(a) * cos(e) * 17.75, 22.4 + sin(e) * 9.5, sin(a) * cos(e) * 17.75 - 10)) } g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.13, 5), dark)) }
  return g
}
function tree(seed, h = 9) {
  const g = new THREE.Group(), bark = ink(0.25), leaf = ink(0.88, { dir: [0.6, 1, 0.4] }), leaf2 = ink(0.6, { dir: [0.6, 1, 0.4] })
  g.add(rod(V(0, -0.5, 0), V(0.1, h * 0.5, 0), 0.32, bark, 0.18)); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + seed; g.add(rod(V(0.05, h * (0.28 + 0.04 * i), 0), V(cos(a) * h * 0.22, h * (0.52 + 0.05 * i), sin(a) * h * 0.22), 0.1, bark, 0.04)) }
  for (let i = 0; i < 26; i++) { const a = rnd(seed * 31 + i) * TAU, v = rnd(seed * 17 + i * 3), y = h * (0.42 + 0.56 * v), R = h * 0.27 * sin(clamp(v * 0.85 + 0.15) * PI) ** 0.6, r = h * (0.1 + 0.05 * rnd(i + seed)), geo = new THREE.SphereGeometry(r, 40, 28), p = geo.attributes.position, q = V(); for (let k = 0; k < p.count; k++) { q.fromBufferAttribute(p, k); const n = q.clone().multiplyScalar(4.4 / r), j = 1 + 0.13 * sin(n.x * 2.1 + i) * sin(n.y * 2.3) * sin(n.z * 1.9 + seed) + 0.07 * sin(n.x * 5 + n.y * 4) * sin(n.z * 5 + i); p.setXYZ(k, q.x * j, q.y * j, q.z * j) } geo.computeVertexNormals(); g.add(mesh(geo, i % 3 ? leaf : leaf2, [cos(a) * R, y, sin(a) * R])) }
  return g
}
/** Bare branches, with a line of snow lying along the top of each. */
function bareTree(seed, h = 9) {
  const g = new THREE.Group(), bark = inkMaterial({ tone: 0.2 }), white = inkMaterial({ tone: 1, glow: 0.35 }); let n = seed * 100
  const grow = (a, d, len, rad, depth) => { const b = a.clone().addScaledVector(d, len); g.add(rod(a, b, rad, bark, rad * 0.68, 7)); if (depth && depth < 5) { const up = V(0, rad * 0.62, 0); if (abs(d.y) < 0.93) g.add(rod(a.clone().add(up), b.clone().add(up), rad * 0.62, white, rad * 0.45, 6)) } if (depth >= 5) return; const k = depth < 1 ? 5 : 3; for (let i = 0; i < k; i++) { n++; const t = rnd(n) * TAU, q = V(cos(t), 0.25 + rnd(n + 0.5) * 0.7, sin(t)).normalize(); grow(a.clone().lerp(b, lerp(0.6, 1, rnd(n + 0.3))), d.clone().lerp(q, lerp(0.42, 0.62, rnd(n + 0.7))).normalize(), len * lerp(0.6, 0.78, rnd(n + 0.2)), rad * 0.6, depth + 1) } }
  grow(V(0, -0.5, 0), V(0.03, 1, 0).normalize(), h * 0.36, 0.3, 0); return g
}
/** A square cap with its tassel. Its band sits at y = 0. */
function cap() {
  const g = new THREE.Group(), m = inkMaterial({ tone: 0.6 }), t = inkMaterial({ tone: 1.1, glow: 0.6 })
  g.add(lathe([[0.126, -0.012], [0.13, 0.0], [0.127, 0.05], [0.12, 0.09], [0, 0.1]], m, 40)); const b = box(0.32, 0.012, 0.32, m, 0, 0.1, 0); b.rotation.y = PI / 4; g.add(b, ball(0.012, t, [0, 0.11, 0]))
  const e = V(-0.135, 0.112, -0.09); g.add(rod(V(0, 0.112, 0), e, 0.0055, t), rod(e, V(-0.142, 0.02, -0.096), 0.0055, t), rod(V(-0.142, 0.028, -0.096), V(-0.143, -0.06, -0.097), 0.009, t, 0.017)); return g
}
/** Him on graduation day, seen from behind like everywhere else: cap, gown, pale stole, one arm holding the degree up. No face, no colour. */
function graduate() {
  const f = person('stand'), g = f.root
  f.act((P) => { P.rot('hips', 0, 0, 0.02).rot('spine', 0.03, 0, -0.03).rot('chest', 0.03).rot('neck', 0.05).rot('head', 0.12, -0.12, 0); P.leg('R', { out: 0.08, knee: 0.04, fwd: 0.02 }).leg('L', { out: 0.1, knee: 0.08, fwd: 0.05 }).flatFoot('R', 0.2).flatFoot('L', 0.26).ground(); P.reach('arm', 'R', V(0.4, 0.9, -0.08), V(1, 0.1, 0.2)).aimHand('R', V(0.12, 1, -0.05), V(-0.2, 0, -1)).curl('R', 0.95).arm('L', { out: 0.2, fwd: 0.04, twist: 0.2, elbow: 0.22 }).curl('L', 0.4) })
  for (let i = 0; i < 40; i++) f.update(i / 12, 1 / 12)
  const cloth = inkMaterial({ tone: 0.36, dir: [1, 0.1, 0.2], side: THREE.DoubleSide }), silk = inkMaterial({ tone: 1.1, dir: [0.3, 1, 0.1], glow: 0.5, side: THREE.DoubleSide }), pale = inkMaterial({ tone: 1.1, glow: 0.7 })
  const keys = [[0.6, 0.12, 0.14], [0.55, 0.2, 0.2], [0.46, 0.262, 0.215], [0.36, 0.272, 0.21], [0.1, 0.262, 0.205], [-0.3, 0.31, 0.25], [-0.74, 0.385, 0.32]], size = (y) => { let i = 0; while (i < keys.length - 2 && y < keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], t = ss(0, 1, clamp((a[0] - y) / (a[0] - b[0]))); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)] }
  const at = (y, a, out = 0) => { const [x, z] = size(y), q = 0.026 * ss(0.4, -0.7, y) * sin(a * 11 + 0.6 * sin(y * 5)) + out; return [cos(a) * (x + q), y, sin(a) * (z + q)] }
  g.add(mesh(sheet(150, 60, (u, v) => at(lerp(-0.74, 0.6, v), -u * TAU)), cloth))
  // the stole: a V down his back, open at the shoulders
  for (const k of [-1, 1]) g.add(mesh(sheet(10, 40, (u, v) => { const c = k * lerp(0.17, 0.0, v), y = lerp(0.56, 0.2, v) - (u - 0.5) * 0.1, [x] = size(y); return at(y, PI / 2 - Math.asin(clamp(c / x, -0.97, 0.97)), 0.024) }), silk))
  // wide sleeves, from where his arms really are
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), bone = (n) => f.skeleton.getBoneByName(n).getWorldPosition(V()).applyMatrix4(inv)
  for (const S of ['R', 'L']) { const up = S === 'R', a = bone('arm' + S), b = bone('fore' + S), c = bone('hand' + S).lerp(b, up ? 0.42 : 0.1), path = new THREE.CatmullRomCurve3([a.clone().lerp(V(0, a.y - 0.05, 0), 0.3), a.clone().lerp(b, 0.5), b, c]); g.add(mesh(sheet(44, 44, (u, v) => { const p = path.getPoint(v), t = path.getTangent(v), n = V(up ? 1 : 0, up ? 0 : 1, 0); n.addScaledVector(t, -n.dot(t)).normalize(); const m = t.clone().cross(n), q = u * TAU, low = max(0, up ? cos(q) : -cos(q)), r = lerp(0.108, 0.088, v) + 0.008 * sin(q * 7 + v * 9); p.addScaledVector(n, cos(q) * r).addScaledVector(m, sin(q) * r); p.y -= low ** 1.6 * lerp(0, up ? 0.3 : 0.16, ss(0.35, 0.95, v)); return p.toArray() }), cloth)) }
  const h = bone('handR').add(V(0.012, 0.095, -0.02)), d = V(0.95, 0.3, 0).normalize(); g.add(rod(h.clone().addScaledVector(d, -0.2), h.clone().addScaledVector(d, 0.2), 0.034, pale, 0.034, 20)); for (const e of [-0.045, 0.05]) g.add(rod(h.clone().addScaledVector(d, e - 0.008), h.clone().addScaledVector(d, e + 0.008), 0.038, inkMaterial({ tone: 0.05 }), 0.038, 20))
  const c = cap(); c.position.set(0, 0.064, 0.012); c.rotation.set(0.34, 0, 0.03); c.scale.setScalar(1.16); f.head.add(c)
  for (const n of ['footR', 'footL']) { const p = bone(n), k = n === 'footR' ? 1 : -1, sh = ball(1, inkMaterial({ tone: 0.05 }), [p.x + k * 0.012, p.y - 0.035, p.z - 0.06], [0.06, 0.06, 0.165]); sh.rotation.y = -k * 0.22; g.add(sh) }
  return f
}
function scooter() { const g = new THREE.Group(), d = ink(0.3); g.add(box(0.17, 0.05, 0.85, d, 0, 0.14, 0), rod(V(0, 0.14, -0.42), V(0, 1.08, -0.52), 0.025, d), rod(V(-0.25, 1.08, -0.52), V(0.25, 1.08, -0.52), 0.022, d)); for (const z of [-0.5, 0.45]) g.add(mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 20), d, [0, 0.11, z], [0, PI / 2, 0])); return g }

const S = {
  uiuc: { who: 'University of Illinois', when: '2019 to 2023', head: 'Studied computer science', sun: [0.17, 0.27], walker: [4.2, -0.6],
    make(g) {
      const fall = PART === 'fall', winter = PART === 'winter', grad = PART === 'grad'; snowing = winter
      g.add(put(auditorium(), 25, -0.6, -88, -0.03))
      for (const [x, z, h, s] of [[-12.5, -26, 10, 1], [-15, -38, 11, 2], [-17, -52, 12, 3], [21, -21, 10.5, 4], [22, -34, 12, 5], [31, -48, 13, 6]]) g.add(put(winter ? bareTree(s, h * 1.05) : tree(s, h), x, 0, z))
      const a = put(almaMater(), -5.1, -0.1, -7.6, 0.2, 1.08); g.add(a)
      // the lawn paths: two pale causeways just above the water, for the students to cross on
      const path = ink(0.8, { dir: [1, 0.05, 0.2] }); g.add(mesh(new THREE.BoxGeometry(80, 0.3, 2.6), path, [6, 0.02, -27], [0, 0.07, 0]), mesh(new THREE.BoxGeometry(4.4, 0.3, 46), path, [8.3, 0.0, -50], [0, -0.03, 0]))
      for (const [x, z, dir, ph] of [[-2.6, -27.2, 1, 0.4], [2.2, -26.6, -1, 2.1], [4, -27.6, 1, 3.6], [11.8, -27.5, -1, 5], [13.4, -26.9, -1, 1.2], [8.6, -40, 0, 2], [7.2, -52, 0, 4]]) { const f = person('walk', { phase: ph }); put(f.root, x, 0.17 + f.heights.walk, z, dir ? -dir * PI / 2 : 0); g.add(f.root) }
      const rider = person('stand'), sc = new THREE.Group(); rider.root.position.y = rider.heights.stand + 0.17; sc.add(rider.root, scooter()); g.add(put(sc, 7.6, 0.17, -25.9, -PI / 2))
      // him, with a laptop, at her feet
      snowing = false
      if (!grad) {
      const d = desk((x, w, h) => { x.fillStyle = '#0a0a0a'; x.fillRect(0, 0, w, h); x.font = `500 ${h * 0.075}px ${MONO}`; const code = ['def search(node, x):', '  if node is None:', '    return False', '  if x == node.key:', '    return True', '  if x < node.key:', '    node = node.left', '  else:', '    node = node.right', '  return search(node, x)']; code.forEach((l, i) => { x.fillStyle = i % 3 ? '#b8b8b8' : '#fff'; x.fillText(l, w * 0.06, h * (0.09 + i * 0.091)) }) }, { books: winter ? 11 : 4, w: 1.15, h: 0.72 }); g.add(put(d, 0.05, 0.3, -5.4, -0.1, 1.5))
      // the search tree the code walks, drawn in the air over the screen
      const n = [[0, 0], [-1, -1], [1, -1], [-1.5, -2], [-0.5, -2], [0.5, -2], [1.5, -2]], keys = [8, 3, 10, 1, 6, 9, 14], on = [0, 1, 4]
      const t = flat(3.2, 2.3, (x, w, h) => { x.fillStyle = '#050505'; x.fillRect(0, 0, w, h); pen(x, 7, '#e0e0e0'); x.strokeRect(5, 5, w - 10, h - 10); const at = (i) => [w / 2 + n[i][0] * w * 0.27, h * 0.16 - n[i][1] * h * 0.33]; for (let i = 1; i < 7; i++) { const p = (i - 1) >> 1, hot = on.includes(i); pen(x, hot ? 9 : 4, hot ? '#fff' : '#8a8a8a'); line(x, ...at(p), ...at(i)) } keys.forEach((k, i) => { const [a, b] = at(i), hot = on.includes(i); x.beginPath(); x.arc(a, b, h * 0.105, 0, TAU); x.fillStyle = hot ? '#fff' : '#0a0a0a'; x.fill(); pen(x, 5, hot ? '#fff' : '#9a9a9a'); x.stroke(); x.fillStyle = hot ? '#000' : '#ddd'; x.textAlign = 'center'; x.font = `700 ${h * 0.1}px ${SANS}`; x.fillText(k, a, b + 2) }) }); g.add(put(t, 0.05, 4.62, -7.2, -0.02, 0.86))
      } else {
        const f = graduate(), raft = new THREE.Group(); raft.add(box(1.9, 0.5, 1.5, ink(0.5), 0, -0.27, 0), put(foam(0.95, 0.75, 1), 0, 0, 0)); f.root.position.y = f.heights.stand; raft.add(f.root); f.root.rotation.y = -0.1; g.add(put(raft, -1.15, 0.3, -3.6, 0.0, 2.05))
        for (const [x, y, z, k] of [[2.6, 6.3, -9, 2.6], [4.4, 5.2, -11, 2.6], [6.3, 7.4, -12, 2.6], [8.2, 5.6, -13, 2.6], [3.6, 8.1, -13, 2.6], [10.6, 7.3, -15, 2.6], [5.6, 4.2, -14, 2.6], [1.9, 4.6, -13, 2.6], [12.4, 5.4, -17, 2.8], [7.4, 9.1, -15, 2.6], [-0.7, 7.6, -13, 2.6], [9.4, 3.8, -18, 3]]) { const c = put(cap(), x, y, z, 0, k); c.rotation.set((rnd(x) - 0.5) * 2.4 + 0.5, rnd(y) * 6, (rnd(z + x) - 0.5) * 2); g.add(c) }
      }
      if (winter) { const M = new THREE.Matrix4(), q = new THREE.Quaternion(), fl = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }), 1500); for (let i = 0; i < 1500; i++) { const z = lerp(4, -45, rnd(i * 3 + 1)), k = 0.022 + 0.03 * rnd(i) + (4 - z) * 0.0009; M.compose(V((rnd(i * 7) - 0.5) * (18 + (4 - z) * 1.3), rnd(i * 5 + 2) * 13, z), q, V(k, k, k)); fl.setMatrixAt(i, M) } fl.renderOrder = 7; g.add(fl) }
      if (fall) {
      const leaves = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075, 5), new THREE.MeshBasicMaterial({ color: 0xcfcfcf, side: THREE.DoubleSide }), 150), M = new THREE.Matrix4(), Q = new THREE.Quaternion(); for (let i = 0; i < 150; i++) { Q.setFromEuler(new THREE.Euler(rnd(i) * 6, rnd(i + 9) * 6, rnd(i + 5) * 6)); M.compose(V(lerp(-15, 19, rnd(i * 7)), 0.3 + rnd(i * 5 + 2) * 7, lerp(-24, -6, rnd(i * 3 + 1))), Q, V(1, 1.7, 1)); leaves.setMatrixAt(i, M) } g.add(leaves) }
    } },
  biz: { who: 'BizAnalytica', when: 'Summer 2022', head: 'Turned database usage into a forecast', sun: [0.62, 0.17], walker: [1.5, -1],
    make(g) {
      const drum = new THREE.Group(), m = ink(0.34), rim = ink(0.7); for (let i = 0; i < 3; i++) { drum.add(put(lathe([[0, 0], [1.75, 0], [1.75, 1.35], [1.66, 1.45], [0, 1.45]], m, 64), 0, i * 1.6, 0)); drum.add(put(lathe([[1.75, 0.1], [1.83, 0.12], [1.83, 0.3], [1.75, 0.32]], rim, 64), 0, i * 1.6, 0)); drum.add(ball(0.08, ink(1, { glow: i === 1 ? 1.2 : 0.2 }), [0.5, i * 1.6 + 0.85, 1.7])) } drum.add(foam(1.8, 1.8)); g.add(put(drum, -7.2, -0.1, -8.5, 0.1, 1.12)); g.add(put(label('Database', 0.62), -7.2, 6.1, -8.5))
      const d = desk((x, w, h) => { x.fillStyle = '#080808'; x.fillRect(0, 0, w, h); const v = [0.2, 0.3, 0.26, 0.42, 0.5, 0.62]; v.forEach((q, i) => { x.fillStyle = '#e8e8e8'; x.fillRect(w * (0.07 + i * 0.095), h * (0.88 - q), w * 0.066, h * q) }); pen(x, 9, '#fff'); x.setLineDash([4, 22]); line(x, w * 0.6, h * 0.26, w * 0.74, h * 0.2, w * 0.93, h * 0.08); x.setLineDash([]); pen(x, 3, '#777'); line(x, w * 0.05, h * 0.89, w * 0.95, h * 0.89) }); g.add(put(d, -1.7, 0.3, -5.4, -0.08, 1.7))
      // data runs from the drum into his screen
      const bits = new THREE.MeshBasicMaterial({ color: 0xffffff }); for (let k = 0; k < 5; k++) { const c = new THREE.CatmullRomCurve3([V(-5.3, 1.2 + k * 0.62, -7.4), V(-4.2, 1.9 + k * 0.45, -7.5), V(-3.2, 2.5 + k * 0.16, -7.4), V(-2.55, 2.1 + k * 0.17, -7.0)]); for (let i = 0; i < 15; i++) { const u = (i + rnd(i + k * 9) * 0.7) / 16, p = c.getPoint(u), q = c.getPoint(min(1, u + 0.022 + 0.03 * rnd(i * 5 + k))); g.add(rod(p, q, 0.026, bits, 0.026, 5)) } }
      const hs = [1.1, 1.7, 1.5, 2.3, 2.75, 3.5], X = (i) => 2.0 + i * 0.98, Z = (i) => -7.4 - i * 0.12, top = (i) => V(X(i), hs[i] + 0.12, Z(i) + 0.4)
      hs.forEach((h, i) => { g.add(box(0.68, h + 0.6, 0.68, ink(1), X(i), h / 2 - 0.3, Z(i))); g.add(put(foam(0.36, 0.36, 1), X(i), 0.07, Z(i))) })
      const next = [4.15, 4.6, 5.35]; next.forEach((h, i) => { const x0 = X(6 + i) - 0.34, x1 = x0 + 0.68, z = Z(6 + i), dash = (a, b) => { const n = Math.round(a.distanceTo(b) / 0.27); for (let k = 0; k < n; k++) g.add(rod(a.clone().lerp(b, k / n), a.clone().lerp(b, (k + 0.6) / n), 0.026, bits, 0.026, 5)) }; dash(V(x0, 0.1, z), V(x0, h, z)); dash(V(x1, 0.1, z), V(x1, h, z)); dash(V(x0, h, z), V(x1, h, z)) })
      const pts = [top(5), ...next.map((h, i) => V(X(6 + i), h + 0.25, Z(6 + i) + 0.4))], c = new THREE.CatmullRomCurve3(pts); for (let i = 0; i <= 22; i++) g.add(ball(0.082, bits, c.getPoint(i / 22).toArray(), [1, 1, 1], 12)); const e = pts.at(-1), dir = V(0.72, 0.6, 0).normalize(), tip = mesh(new THREE.ConeGeometry(0.2, 0.46, 16), bits); tip.position.copy(e).addScaledVector(dir, 0.32); tip.quaternion.setFromUnitVectors(V(0, 1, 0), dir); g.add(tip)
      g.add(put(label('Usage so far', 0.46), 3.5, 3.55, -7.5), put(label('Forecast', 0.62), 8.0, 6.15, -8.1))
    } },
  agility: { who: 'Agility Technologies', when: '2023 to 2025', head: 'Improved the USDA’s budgeting app', sun: [0.5, 0.2], walker: [1.42, -1],
    make(g) {
      const rows = [['Staff', '412,000'], ['Equipment', '96,500'], ['Travel', '38,200'], ['Software', '74,900'], ['Training', '21,400']]
      const bill = (bad) => (x, w, h) => {
        x.fillStyle = PAPER; x.fillRect(0, 0, w, h); x.fillStyle = INK; x.font = `800 ${h * 0.09}px ${SANS}`; x.textAlign = 'left'; x.fillText('Budget', w * 0.07, h * 0.09); pen(x, 7); line(x, w * 0.07, h * 0.155, w * 0.93, h * 0.155)
        rows.forEach(([a, b], i) => { const y = h * (0.235 + i * 0.118); x.font = `600 ${h * 0.052}px ${SANS}`; if (bad && i === 2) return; x.textAlign = 'left'; x.fillText(a, w * 0.07, y); x.textAlign = 'right'; x.fillText(bad && i !== 0 && i !== 4 ? '#ERROR' : b, w * 0.8, y); pen(x, 2.5); line(x, w * 0.07, y + h * 0.055, w * 0.93, y + h * 0.055); const cx = w * 0.88, r = h * 0.021; pen(x, 8); if (bad && (i === 1 || i === 3)) { line(x, cx - r, y - r, cx + r, y + r); line(x, cx + r, y - r, cx - r, y + r) } else if (!bad) line(x, cx - r, y, cx - r * 0.2, y + r * 0.9, cx + r * 1.2, y - r) })
        const y = h * 0.885; x.fillStyle = INK; x.fillRect(w * 0.05, y - h * 0.06, w * 0.9, h * 0.12); x.fillStyle = '#fff'; x.font = `800 ${h * 0.06}px ${SANS}`; x.textAlign = 'left'; x.fillText('Total', w * 0.09, y); x.textAlign = 'right'; x.fillText(bad ? '???' : '643,000', w * 0.91, y)
        if (bad) { const y0 = h * 0.42, y1 = h * 0.522; x.globalCompositeOperation = 'destination-out'; x.beginPath(); for (let i = 0; i <= 24; i++) x.lineTo(w * i / 24, y0 + (rnd(i) - 0.5) * h * 0.022); for (let i = 24; i >= 0; i--) x.lineTo(w * i / 24, y1 + (rnd(i + 40) - 0.5) * h * 0.022); x.fill(); x.globalCompositeOperation = 'source-over' }
      }
      const paper = (bad, w, h) => { const o = new THREE.Group(), p = flat(w, h, bill(bad), { clear: true }); p.material.depthWrite = true; p.material.alphaTest = 0.5; p.position.y = h / 2; o.add(p); o.add(put(foam(w / 2, 0.16, 1), 0, 0.1, 0)); return o }
      g.add(put(paper(true, 4.1, 5), -6.6, -0.25, -8.6, 0.24)); const lost = flat(4.1, 0.5, (x, w, h) => { x.fillStyle = PAPER; x.fillRect(0, 0, w, h); x.fillStyle = INK; x.font = `600 ${h * 0.52}px ${SANS}`; x.textAlign = 'left'; x.fillText('Travel', w * 0.07, h / 2); x.textAlign = 'right'; x.fillText('38,200', w * 0.8, h / 2) }); lost.rotation.set(-1.15, 0.12, 0.1); lost.position.set(-4.6, 0.16, -4.6); lost.scale.setScalar(0.62); g.add(lost)
      const d = desk((x, w, h) => { x.fillStyle = '#e4e4e4'; x.fillRect(0, 0, w, h); x.fillStyle = INK; x.font = `800 ${h * 0.12}px ${SANS}`; x.fillText('Budget', w * 0.06, h * 0.12); for (let i = 0; i < 5; i++) { const y = h * (0.3 + i * 0.145), hot = i === 2; if (hot) { x.fillStyle = '#000'; x.fillRect(w * 0.03, y - h * 0.065, w * 0.94, h * 0.13) } x.fillStyle = hot ? '#fff' : INK; x.font = `${hot ? 700 : 500} ${h * 0.085}px ${SANS}`; x.fillText(rows[i][0], w * 0.07, y); x.textAlign = 'right'; x.fillText(rows[i][1], w * 0.93, y); x.textAlign = 'left' } }); g.add(put(d, -1.4, 0.3, -5.4, 0, 1.65))
      // the video call: the client in a floating window
      const call = flat(2.7, 1.9, (x, w, h) => {
        x.fillStyle = '#3a3a3a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { pen(x, 1.5, '#1c1c1c'); line(x, 0, i * h / 40, w, i * h / 40 - 24) } x.fillStyle = '#5a5a5a'; x.fillRect(w * 0.08, h * 0.14, w * 0.22, h * 0.34); pen(x, 5); x.strokeRect(w * 0.08, h * 0.14, w * 0.22, h * 0.34); line(x, w * 0.19, h * 0.14, w * 0.19, h * 0.48)
        const cx = w * 0.53; x.beginPath(); x.moveTo(cx - w * 0.23, h); x.bezierCurveTo(cx - w * 0.22, h * 0.68, cx - w * 0.1, h * 0.66, cx, h * 0.66); x.bezierCurveTo(cx + w * 0.1, h * 0.66, cx + w * 0.22, h * 0.68, cx + w * 0.23, h); x.fillStyle = '#ededed'; x.fill(); pen(x, 7); x.stroke()
        x.fillStyle = '#c4c4c4'; x.fillRect(cx - w * 0.04, h * 0.55, w * 0.08, h * 0.14); x.beginPath(); x.moveTo(cx - w * 0.055, h * 0.66); x.lineTo(cx, h * 0.8); x.lineTo(cx + w * 0.055, h * 0.66); x.fillStyle = '#161616'; x.fill(); x.beginPath(); x.ellipse(cx, h * 0.42, w * 0.085, h * 0.175, 0, 0, TAU); x.fillStyle = '#e2e2e2'; x.fill(); x.stroke()
        x.beginPath(); x.moveTo(cx - w * 0.093, h * 0.42); x.bezierCurveTo(cx - w * 0.12, h * 0.16, cx + w * 0.12, h * 0.16, cx + w * 0.093, h * 0.42); x.bezierCurveTo(cx + w * 0.07, h * 0.3, cx - w * 0.02, h * 0.33, cx - w * 0.093, h * 0.42); x.fillStyle = '#0d0d0d'; x.fill()
        for (const s of [-1, 1]) { x.beginPath(); x.arc(cx + s * w * 0.035, h * 0.425, 5, 0, TAU); x.fillStyle = INK; x.fill() } pen(x, 4); x.beginPath(); x.arc(cx, h * 0.475, w * 0.03, 0.35, PI - 0.35); x.stroke(); pen(x, 7); x.beginPath(); x.ellipse(cx, h * 0.4, w * 0.1, h * 0.215, 0, PI, TAU); x.stroke(); x.fillStyle = INK; x.fillRect(cx - w * 0.112, h * 0.38, w * 0.022, h * 0.1); x.fillRect(cx + w * 0.09, h * 0.38, w * 0.022, h * 0.1); pen(x, 4); line(x, cx - w * 0.1, h * 0.47, cx - w * 0.05, h * 0.55)
        x.fillStyle = '#000'; x.fillRect(0, h * 0.86, w, h * 0.14); x.fillStyle = '#fff'; x.font = `700 ${h * 0.085}px ${SANS}`; x.textAlign = 'left'; x.fillText('USDA client', w * 0.04, h * 0.935); for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(w * (0.78 + i * 0.075), h * 0.93, h * 0.035, 0, TAU); x.fillStyle = i === 2 ? '#fff' : '#777'; x.fill() } pen(x, 12, '#fff'); x.strokeRect(6, 6, w - 12, h - 12)
      }, { px: 320 }); g.add(put(call, 0.1, 5.05, -7.8, -0.05, 1.2))
      g.add(put(paper(false, 4.7, 5.7), 5.6, -0.25, -8, -0.2))
    } },
  deloitte: { who: 'Deloitte', when: '2025 to now', head: 'Built AI agents that show teams what to improve', sun: [0.12, 0.14], walker: [1.42, -1],
    make(g) {
      // before: one person against a wall of cells
      const wall = flat(5.2, 5.6, (x, w, h) => { x.fillStyle = PAPER; x.fillRect(0, 0, w, h); const nx = 9, ny = 22; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const X = i * w / nx, Y = j * h / ny; if (!j || !i) { x.fillStyle = '#8d8d8d'; x.fillRect(X, Y, w / nx, h / ny) } x.fillStyle = INK; x.textAlign = 'center'; x.font = `600 ${h * 0.022}px ${MONO}`; if (j && i && j < 15 && rnd(i * 13 + j * 7) > 0.18) x.fillText(1 + Math.floor(rnd(i * 3 + j * 11) * 5), X + w / nx / 2, Y + h / ny / 2); else if (!i && j) x.fillRect(X + 14, Y + h / ny * 0.42, w / nx * (0.35 + 0.35 * rnd(j)), 7) } pen(x, 2.5); for (let i = 0; i <= nx; i++) line(x, i * w / nx, 0, i * w / nx, h); for (let j = 0; j <= ny; j++) line(x, 0, j * h / ny, w, j * h / ny); x.fillStyle = INK; x.fillRect(0, 0, w, h * 0.092); x.fillStyle = '#fff'; x.textAlign = 'left'; x.font = `800 ${h * 0.052}px ${SANS}`; x.fillText('Self-review', w * 0.04, h * 0.048); pen(x, 9); x.strokeRect(0, 0, w, h) }); const W = new THREE.Group(); wall.position.y = 2.8; W.add(wall, put(foam(2.6, 0.16, 1), 0, 0.3, 0)); g.add(put(W, -7.3, -0.3, -9, 0.28))
      const p = person('stand', { pitch: 0.4 }); put(p.root, -6.6, p.heights.stand - 0.2, -7.4, 0.3); g.add(p.root)
      const d = desk((x, w, h) => { x.fillStyle = '#070707'; x.fillRect(0, 0, w, h); const c = [w / 2, h / 2]; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU - PI / 2, q = [c[0] + cos(a) * w * 0.32, c[1] + sin(a) * h * 0.36]; pen(x, 5, '#8c8c8c'); line(x, ...c, ...q); x.beginPath(); x.arc(...q, h * 0.052, 0, TAU); x.fillStyle = '#fff'; x.fill() } x.beginPath(); x.arc(...c, h * 0.1, 0, TAU); x.fillStyle = '#fff'; x.fill() }); g.add(put(d, -1.8, 0.3, -5.4, -0.08, 1.65))
      // nine lights leave his screen, each for a team
      const white = new THREE.MeshBasicMaterial({ color: 0xffffff }), trail = new THREE.MeshBasicMaterial({ color: 0x9a9a9a }), from = V(-1.65, 3.35, -7.1), ends = []
      for (let i = 0; i < 9; i++) { const near = i < 4, a = near ? V(3.75 + i * 1.02, 4.95, -7.9 + 0.22 * i) : V([0.8, 2.75, 0.95, 2.9, 4.4][i - 4], 1.5, [-15, -15, -19.2, -23.8, -28][i - 4]), m = from.clone().lerp(a, near ? 0.55 : 0.45); m.y = near ? 7.4 + i * 0.35 : 6.2 + (i - 4) * 0.5; const c = new THREE.QuadraticBezierCurve3(from, m, a); ends.push(a); g.add(mesh(new THREE.TubeGeometry(c, 30, 0.022, 5), trail), ball(near ? 0.14 : 0.2, white, a.toArray(), [1, 1, 1], 14)) }
      g.add(put(label('AI agents', 0.56), 1.2, 6.75, -8.2))
      // after: one team close up, hundreds behind it
      const card = flat(4.3, 4.5, (x, w, h) => { x.fillStyle = PAPER; x.fillRect(0, 0, w, h); x.fillStyle = INK; x.font = `800 ${h * 0.1}px ${SANS}`; x.textAlign = 'left'; x.fillText('Your team', w * 0.08, h * 0.12); [['Security', 0.86], ['Testing', 0.28], ['Delivery', 0.72]].forEach(([n, v], i) => { const y = h * (0.29 + i * 0.185); x.fillStyle = INK; x.font = `700 ${h * 0.063}px ${SANS}`; x.fillText(n, w * 0.08, y); pen(x, 6); x.strokeRect(w * 0.08, y + h * 0.045, w * 0.84, h * 0.062); if (i === 1) x.fillStyle = '#000'; else x.fillStyle = '#8a8a8a'; x.fillRect(w * 0.08, y + h * 0.045, w * 0.84 * v, h * 0.062) }); x.fillStyle = INK; x.fillRect(0, h * 0.82, w, h * 0.18); x.fillStyle = '#fff'; x.font = `700 ${h * 0.072}px ${SANS}`; x.fillText('Improve testing first', w * 0.08, h * 0.912) }); const C = new THREE.Group(); card.position.y = 2.25; C.add(card, put(foam(2.15, 0.16, 1), 0, 0.3, 0)); g.add(put(C, 5.3, 0.15, -7.6, -0.2))
      const mini = flat(1, 1.05, (x, w, h) => { x.fillStyle = '#c9c9c9'; x.fillRect(0, 0, w, h); [0.8, 0.35, 0.65].forEach((v, i) => { x.fillStyle = i === 1 ? '#000' : '#6a6a6a'; x.fillRect(w * 0.12, h * (0.2 + i * 0.24), w * 0.76 * v, h * 0.13) }) }), many = new THREE.InstancedMesh(mini.geometry, mini.material, 420), M = new THREE.Matrix4(), q = new THREE.Quaternion(); let n = 0; for (let r = 0; r < 15; r++) for (let i = 0; i < 28; i++) { const z = -15 - r * 4.2 - r * r * 0.12, x = 1.2 + (i - 5) * 1.9 + (r % 2) * 0.95 + (rnd(r * 31 + i) - 0.5) * 0.3; M.compose(V(x, 0.62, z), q, V(1.2, 1.2, 1.2)); many.setMatrixAt(n++, M) } g.add(many)
    } },
}

export async function demo({ scene, camera, renderer, params }) {
  const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = 'https://fonts.googleapis.com/css2?family=Archivo:wght@500;600;700;800&family=Martian+Mono:wght@500&family=Cormorant+Garamond:wght@500&display=block'; document.head.append(link); await new Promise((r) => { link.onload = link.onerror = r; setTimeout(r, 6000) }); await Promise.all(['800 40px Archivo', '700 40px Archivo', '600 40px Archivo', '500 40px Archivo', '500 40px "Martian Mono"', '500 40px "Cormorant Garamond"'].map((f) => document.fonts.load(f).catch(() => {})))
  PART = params.part || 'fall'; const s = { ...S[params.s || 'uiuc'] }; if (s === S.uiuc || (params.s || 'uiuc') === 'uiuc') Object.assign(s, { fall: { when: 'Fall 2019' }, winter: { when: 'Winter 2021', sun: [0.2, 0.12], walker: [4.0, -1.9], day: 0.55 }, grad: { when: 'May 2023', head: 'Graduated with honors', walker: [3.8, -3.2], sun: [0.24, 0.3], day: 0.95 } }[PART]); const ocean = new Ocean(), you = visitorLight({ size: 150, power: 0 }), g = new THREE.Group(); scene.add(ocean.group, you, g); s.make(g)
  const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(-7, 9, 13); scene.add(key, key.target)
  const him = person('walk', { suit: 1, phase: 1.1 }); him.root.position.set(s.walker[0], -DEPTH + him.heights.walk, s.walker[1]); scene.add(him.root)
  camera.near = 0.25; camera.far = 3000; camera.fov = 42; camera.position.set(0, 2.7, 9.6); camera.lookAt(0, 1.75, -20); camera.updateProjectionMatrix(); camera.updateMatrixWorld()
  if (params.words !== '0') { const o = document.createElement('div'); o.style.cssText = `position:fixed;left:4vw;bottom:5vh;color:#fff;font-family:${SANS}`; o.innerHTML = `<div style="font:500 1.15vw ${MONO.replaceAll('"', "'")};margin-bottom:.9vw">${s.who}<span style="opacity:.65;margin-left:1.4vw">${s.when}</span></div><div style="font-weight:800;font-size:3.5vw;line-height:1;letter-spacing:-.02em">${s.head}</div>`; document.body.append(o) }
  const sun = V()
  return (t, dt) => { for (const f of people) f.update(t + 9, dt); sun.set(s.sun[0], s.sun[1], 0.5).unproject(camera).sub(camera.position).normalize(); const day = s.day ?? 0.8; you.position.copy(camera.position).addScaledVector(sun, 420); ocean.update(t, dt, { m: 0, sun, day, you: V(0, 40, -90), power: 0, far: 110, fog: 0.27, eye: camera.position, early: true }); ocean.wade(renderer, dt, him) }
}
