// Four years at the University of Illinois, as he walks past: the campus comes up out of the sea, the seasons turn, the books pile up, and he graduates.
// Everything follows the month, so winding the years back undoes it. He is only ever a figure seen from behind: no face, no colour.
import * as THREE from 'three'
import { makeFigure } from './figure.js'
import { V, ink, mesh, box, rod, ball, lathe, put, sheet, flat, foam, pack, packed, uSnow } from './kit.js'
import { clamp, lerp, ss, rnd, TAU } from './util.js'

const { sin, cos, PI, abs, max } = Math, MONO = '"Martian Mono", Menlo, monospace', SANS = 'Archivo, "Helvetica Neue", Arial, sans-serif'
/** Month of the graduation, and when everything goes back down behind him. Months count from August 2019. */
export const GRADUATES = 42.5, LEAVES = 46.3
/** Where the middle of the campus is in the sea. The camera stands at the same x while he walks past. */
export const CAMPUS = { x: -3.8, z: -5.1 }
/** 0 to 1: how much snow lies, how much leaf the trees have, how fast leaves fall. */
const between = (m, a, b, c, d) => ss(a, b, m) * (1 - ss(c, d, m)), yearly = (m, ...k) => between(m % 12, ...k) * (1 - ss(25.5, 27, m)) // every year he studies has its own autumn, winter and spring, so one turn of the light is one round of them. He graduates in the green
export const snowAt = (m) => yearly(m, 3, 4.4, 7, 8.4)
const leafAt = (m) => 1 - yearly(m, 1.8, 3.8, 7.8, 10), fallAt = (m) => yearly(m, 0.9, 2.2, 3.4, 4.6)

// ---------- the Alma Mater ----------
function almaMater() {
  const g = new THREE.Group(), bronze = ink(0.86, { dir: [0.25, 1, 0.15], both: true }), skin = ink(0.82, { dir: [0.3, 1, 0.1] }), stone = ink(0.55), hair = ink(0.42, { dir: [0.3, 1, 0.1] }), face = ink(1, { dir: [0.3, 1, 0.1], glow: 0.16 }), dark = ink(0.08)
  const block = (w0, w1, h, d0, d1, y, m) => { const o = box(1, h, 1, m, 0, y + h / 2, 0), p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const up = p.getY(i) > 0; p.setX(i, p.getX(i) * (up ? w1 : w0)); p.setZ(i, p.getZ(i) * (up ? d1 : d0)) } o.geometry.computeVertexNormals(); return o }
  g.add(block(5.3, 5.2, 0.35, 3.5, 3.4, 0, stone), block(3.1, 2.75, 1.75, 2.9, 2.6, 0.3, stone), block(4.7, 4.3, 1.55, 2.1, 1.9, 0.3, stone), block(2.75, 2.7, 0.22, 2.5, 2.45, 2.05, bronze), block(4.2, 4.15, 0.12, 1.9, 1.85, 1.85, bronze))
  const head = (knot = true) => {
    const h = new THREE.Group(); h.add(rod(V(0, -0.34, -0.02), V(0, -0.08, 0), 0.105, skin, 0.085), ball(0.2, face, [0, 0, 0.02], [0.8, 1.12, 0.92]), ball(0.075, face, [0, -0.15, 0.09], [1, 0.7, 0.9], 14), ball(0.222, hair, [0, 0.055, -0.055], [0.95, 1.04, 1]))
    for (const e of [-1, 1]) { for (let i = 0; i < 6; i++) { const a = i / 5; h.add(ball(0.068, hair, [e * lerp(0.03, 0.18, a ** 0.7), lerp(0.2, -0.02, a ** 1.5), lerp(0.15, 0.03, a)], [1, 0.85, 1], 12)) } h.add(ball(0.03, dark, [e * 0.066, 0.015, 0.182], [1.15, 0.32, 0.5], 10), rod(V(e * 0.03, 0.058, 0.198), V(e * 0.105, 0.05, 0.172), 0.009, dark, 0.006, 6)) }
    h.add(rod(V(0, 0.04, 0.195), V(0, -0.045, 0.232), 0.013, face, 0.023, 8), ball(0.032, dark, [0, -0.1, 0.184], [1.1, 0.2, 0.4], 10)); if (knot) h.add(ball(0.1, hair, [0, 0.12, -0.25])); return h
  }
  // a robed body: folds run down it and fade out towards the shoulders
  const prof = (v) => (v < 0.55 ? lerp(0.98, 0.52, (v / 0.55) ** 0.8) : v < 0.86 ? lerp(0.52, 0.6, ss(0.55, 0.86, v)) : lerp(0.6, 0.12, ((v - 0.86) / 0.14) ** 3))
  const robe = (H, open, seed) => mesh(sheet(140, 44, (u, v) => { const a = u * TAU, gown = open && sin(a) > 0.86 && v < 0.94, k = (1 - v) ** 0.7, fold = gown ? 0.03 * cos(a * 34) * k : 0.085 * sin(a * 11 + seed + 0.6 * sin(v * 3)) * k, r = prof(v) + fold - (gown ? 0.07 : 0); return [cos(a) * r * 1.02, v * H, sin(a) * r * 0.72] }), bronze)
  const her = new THREE.Group(), S = 3.02; her.position.y = 2.27; her.add(robe(3.3, true, 0.4), put(head(), 0, 3.56, 0.04, 0, 1.2))
  for (const s of [-1, 1]) {
    const sh = V(s * 0.34, S, 0), el = V(s * 1.02, S + 0.02, 0.2), wr = V(s * 1.72, S + 0.74, 0.34)
    her.add(mesh(sheet(56, 26, (u, v) => { const a = u * TAU, c = sh.clone().lerp(V(s * 1.12, S + 0.1, 0.24), v), r = lerp(0.3, 0.27, v), low = max(0, -sin(a)), hang = low ** 2.2 * lerp(0.1, 1.05, ss(0, 0.7, v)), f = 0.05 * sin(a * 3 + v * 9) + 0.03 * sin(v * 26 + a); return [c.x + s * low * -0.3 * v, c.y + sin(a) * (r + f) - hang, c.z + cos(a) * (r * 1.15 * (1 - 0.45 * low * v) + f)] }), bronze))
    her.add(rod(el, wr, 0.115, skin, 0.07), ball(0.09, skin, [wr.x + s * 0.09, wr.y + 0.05, wr.z], [1.3, 0.55, 0.95], 14)); for (let i = 0; i < 4; i++) { const b = V(wr.x + s * 0.17, wr.y + 0.07, wr.z - 0.055 + i * 0.037); her.add(rod(b, b.clone().add(V(s * 0.2, 0.07 + 0.035 * i, 0.01 * i)), 0.018, skin, 0.013, 6)) } her.add(rod(V(wr.x + s * 0.04, wr.y + 0.06, wr.z + 0.05), V(wr.x + s * 0.08, wr.y + 0.2, wr.z + 0.12), 0.02, skin, 0.014, 6))
  }
  g.add(her, box(2.6, 1.5, 0.7, bronze, 0, 2.7, -0.85)) // behind her the throne, and Labour and Learning
  for (const s of [-1, 1]) { const o = new THREE.Group(); o.add(robe(2.5, false, s * 2), put(head(s > 0), 0, 2.72, 0.03)); o.add(rod(V(-0.42, 2.12, 0), V(-0.5, 1.6, 0.25), 0.13, skin, 0.1), rod(V(-0.5, 1.6, 0.25), V(0.1, 1.62, 0.5), 0.095, skin, 0.07), rod(V(0.42, 2.12, 0), V(0.52, 1.62, 0.2), 0.13, skin, 0.1), rod(V(0.52, 1.62, 0.2), V(0, 1.8, 0.52), 0.095, skin, 0.07)); g.add(put(o, s * 1.32, 1.98, -0.55, -s * 0.75, 0.95)) }
  const words = flat(2.6, 1.6, (x, w, h) => { x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `500 ${h * 0.19}px Georgia, "Times New Roman", serif`; x.letterSpacing = '6px'; x.fillText('ALMA MATER', w / 2, h * 0.2); x.font = `500 ${h * 0.1}px Georgia, "Times New Roman", serif`; x.letterSpacing = '1px'; ['TO THY HAPPY CHILDREN', 'OF THE FUTURE', 'THOSE OF THE PAST', 'SEND GREETINGS'].forEach((l, i) => x.fillText(l, w / 2, h * (0.44 + i * 0.135))) }, { clear: true, px: 400 }); words.position.set(0, 1.18, 1.4); words.rotation.x = -0.085
  const out = pack(g, { snowy: true }); out.add(words); return out
}

// ---------- the auditorium at the end of the quad, and the paths ----------
function auditorium() {
  const g = new THREE.Group(), brick = ink(0.42), pale = ink(0.95), roof = ink(0.62), dark = ink(0.06), b = (w, h, d, x, y, z, m) => { const o = box(w, h, d, m, x, y + h / 2, z); g.add(o); return o }
  b(46, 1.6, 46, 0, 0, -10, pale); b(44, 13, 42, 0, 1.6, -11, brick); b(45.4, 1.1, 43.4, 0, 14.6, -11, pale); b(43, 3.2, 41, 0, 15.7, -11, brick); b(44, 0.8, 42, 0, 18.9, -11, pale)
  b(26, 13, 3, 0, 1.6, 10.5, brick); b(27.4, 1.6, 4.4, 0, 14.3, 10.5, pale); b(25.6, 3.2, 3, 0, 15.9, 10.2, brick); b(26.6, 0.9, 4, 0, 19.1, 10.2, pale); for (let i = 0; i < 4; i++) b(30 - i * 1.6, 0.45, 9 - i * 1.4, 0, i * 0.42, 12.5, pale)
  for (const x of [-11.6, -8.9, -3.9, 3.9, 8.9, 11.6]) g.add(put(lathe([[0.95, 0], [0.95, 0.4], [0.74, 0.5], [0.66, 10.8], [0.95, 11.2], [0.95, 11.6]], pale, 20), x, 2, 13.2))
  for (const x of [-6.4, 0, 6.4]) { b(3.3, 5.2, 0.4, x, 2, 12.15, dark); g.add(mesh(new THREE.CylinderGeometry(1.65, 1.65, 0.4, 28), dark, [x, 7.2, 12.15], [PI / 2, 0, 0]), mesh(new THREE.TorusGeometry(1.85, 0.2, 8, 28, PI), pale, [x, 7.2, 12.3])); for (const e of [-0.55, 0.55]) b(0.14, 6.4, 0.2, x + e, 2, 12.4, pale); b(3.3, 0.16, 0.2, x, 5.2, 12.4, pale); b(4.2, 2, 0.3, x, 11, 12.2, pale) }
  for (const s of [-1, 1]) for (const x of [15.8, 19.4]) { b(1.7, 3.4, 0.3, s * x, 3.4, 10.1, pale); b(1.25, 3, 0.4, s * x, 3.6, 10.15, dark); b(1.7, 3.2, 0.3, s * x, 9, 10.1, pale); b(1.25, 2.8, 0.4, s * x, 9.2, 10.15, dark) }
  for (let i = 0; i < 7; i++) b(2.4, 1.1, 0.3, -10.5 + i * 3.5, 17, 11.8, pale)
  const dome = [[18, 3]]; for (let i = 0; i <= 14; i++) { const a = (i / 14) * 1.36; dome.push([cos(a) * 17.6, 3 + sin(a) * 9.4]) }
  g.add(put(lathe([[19.6, 0], [19.6, 1.6], [18.2, 1.8], [18.2, 3]], pale, 72), 0, 19.4, -10), put(lathe(dome, roof, 72), 0, 19.4, -10), put(lathe([[4.6, 12], [4.6, 13], [3.9, 13.2], [3.2, 14.1], [0.4, 14.5], [0.3, 15.8], [0, 16]], pale, 36), 0, 19.4, -10))
  for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU, pts = []; for (let k = 0; k <= 8; k++) { const e = (k / 8) * 1.3; pts.push(V(cos(a) * cos(e) * 17.75, 22.4 + sin(e) * 9.5, sin(a) * cos(e) * 17.75 - 10)) } g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.13, 5), dark)) }
  return g
}

// ---------- trees: bare branches that are always there, and clumps of leaf that shrink to nothing for the winter ----------
const TREES = [[-12.5, -26, 10, 1], [-15, -38, 11, 2], [-17, -52, 12, 3], [21, -21, 10.5, 4], [25, -34, 12, 5], [31, -48, 13, 6]]
function branches(seed, h) {
  const g = new THREE.Group(), bark = ink(0.2); let n = seed * 100
  const grow = (a, d, len, rad, deep) => { const b = a.clone().addScaledVector(d, len); g.add(rod(a, b, rad, bark, rad * 0.68, deep < 2 ? 8 : 5, true)); if (deep >= 5) return; for (let i = deep < 1 ? 5 : 3; i > 0; i--) { n++; const t = rnd(n) * TAU, q = V(cos(t), 0.25 + rnd(n + 0.5) * 0.7, sin(t)).normalize(); grow(a.clone().lerp(b, lerp(0.6, 1, rnd(n + 0.3))), d.clone().lerp(q, lerp(0.42, 0.62, rnd(n + 0.7))).normalize(), len * lerp(0.6, 0.78, rnd(n + 0.2)), rad * 0.6, deep + 1) } }
  grow(V(0, -0.5, 0), V(0.03, 1, 0).normalize(), h * 0.36, 0.3, 0); return g
}
function crown(seed, h) {
  const g = new THREE.Group()
  for (let i = 0; i < 26; i++) {
    const a = rnd(seed * 31 + i) * TAU, v = rnd(seed * 17 + i * 3), R = h * 0.27 * sin(clamp(v * 0.85 + 0.15) * PI) ** 0.6, r = h * (0.1 + 0.05 * rnd(i + seed)), geo = new THREE.SphereGeometry(r, 26, 18), p = geo.attributes.position, q = V()
    for (let k = 0; k < p.count; k++) { q.fromBufferAttribute(p, k); const m = q.clone().multiplyScalar(4.4 / r), j = 1 + 0.13 * sin(m.x * 2.1 + i) * sin(m.y * 2.3) * sin(m.z * 1.9 + seed) + 0.07 * sin(m.x * 5 + m.y * 4) * sin(m.z * 5 + i); p.setXYZ(k, q.x * j, q.y * j, q.z * j) }
    geo.computeVertexNormals(); g.add(mesh(geo, ink(i % 3 ? 0.88 : 0.6, { dir: [0.6, 1, 0.4] }), [cos(a) * R, h * (0.42 + 0.56 * v), sin(a) * R]))
  }
  return g
}

// ---------- people on the paths: small, simple, and all one draw call ----------
function passerby(swings = true) {
  const g = new THREE.Group(), top = ink(0.85), leg = ink(0.24), hair = ink(0.12), limb = (o, y, k) => { o.userData.limb = [y, swings ? k : 0]; g.add(o) }, still = (o) => limb(o, 0, 0)
  still(ball(0.21, top, [0, 1.2, 0], [1, 1.45, 0.74], 14)); still(ball(0.115, hair, [0, 1.66, 0], [0.92, 1.1, 1], 12)); still(box(0.27, 0.36, 0.13, ink(0.45), 0, 1.24, 0.17))
  for (const s of [-1, 1]) { limb(rod(V(s * 0.1, 0.92, 0), V(s * 0.1, 0.06, 0), 0.088, leg, 0.06, 8), 0.92, s * 0.5); limb(ball(0.07, ink(0.9), [s * 0.1, 0.05, -0.05], [0.8, 0.7, 1.7], 8), 0.92, s * 0.5); limb(rod(V(s * 0.23, 1.38, 0), V(s * 0.27, 0.82, 0), 0.062, top, 0.045, 7), 1.38, s * -0.42) }
  return g
}
const WALKS = { vertexHead: 'attribute vec2 limb;', vertexBody: 'float gait = sin((instanceMatrix[3].x * abs(instanceMatrix[2].x) + instanceMatrix[3].z * abs(instanceMatrix[2].z)) * 4.1); transformed.z += (limb.x - transformed.y) * gait * limb.y;' }

// ---------- his cap, his gown, his degree ----------
function cap() {
  const g = new THREE.Group(), m = ink(0.6), t = ink(1.1, { glow: 0.6 }), e = V(-0.135, 0.112, -0.09), b = box(0.32, 0.012, 0.32, m, 0, 0.1, 0); b.rotation.y = PI / 4
  g.add(lathe([[0.126, -0.012], [0.13, 0], [0.127, 0.05], [0.12, 0.09], [0, 0.1]], m, 32), b, ball(0.012, t, [0, 0.11, 0], undefined, 8), rod(V(0, 0.112, 0), e, 0.0055, t, 0.0055, 6), rod(e, V(-0.142, 0.02, -0.096), 0.0055, t, 0.0055, 6), rod(V(-0.142, 0.028, -0.096), V(-0.143, -0.06, -0.097), 0.009, t, 0.017, 8)); return pack(g).children[0]
}
/** Dresses `f` for the day. Everything hangs on his bones, so it moves with him. Returns wear(k): 0 not yet, 1 all of it on. */
function dress(f, hat, raised) {
  const g = f.root, cloth = ink(0.36, { dir: [1, 0.1, 0.2], both: true }), silk = ink(1.1, { glow: 0.5, both: true }), dark = ink(0.05), bone = (n) => f.skeleton.getBoneByName(n)
  f.act(raised); for (let i = 0; i < 30; i++) f.update(i / 12, 1 / 12) // stand him in the pose the gown is cut for
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), at = (n) => bone(n).getWorldPosition(V()).applyMatrix4(inv)
  const keys = [[0.6, 0.12, 0.14], [0.55, 0.2, 0.2], [0.46, 0.262, 0.215], [0.36, 0.272, 0.21], [0.1, 0.262, 0.205], [-0.3, 0.31, 0.25], [-0.74, 0.385, 0.32]], size = (y) => { let i = 0; while (i < keys.length - 2 && y < keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], t = ss(0, 1, clamp((a[0] - y) / (a[0] - b[0]))); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)] }
  const skin = (y, a, out = 0) => { const [x, z] = size(y), q = 0.026 * ss(0.4, -0.7, y) * sin(a * 11 + 0.6 * sin(y * 5)) + out; return [cos(a) * (x + q), y, sin(a) * (z + q)] }
  const body = new THREE.Group(); body.add(mesh(sheet(110, 44, (u, v) => skin(lerp(-0.74, 0.6, v), -u * TAU)), cloth))
  for (const k of [-1, 1]) body.add(mesh(sheet(10, 30, (u, v) => { const c = k * lerp(0.17, 0, v), y = lerp(0.56, 0.2, v) - (u - 0.5) * 0.1, [x] = size(y); return skin(y, PI / 2 - Math.asin(clamp(c / x, -0.97, 0.97)), 0.024) }), silk)) // the stole: a V down his back
  const gown = pack(body); gown.children.forEach((c) => c.geometry.translate(0, -0.6, 0)); gown.position.y = 0.6; g.add(gown)
  /** Something made in his own space, hung on a bone and scaled from there. */
  const hang = (o, n) => { const p = pack(o), b = bone(n), m = b.matrixWorld.clone().invert().multiply(g.matrixWorld); p.children.forEach((c) => c.geometry.applyMatrix4(m)); b.add(p); return p }
  const sleeves = []; for (const S of ['R', 'L']) {
    const up = S === 'R', a = at('arm' + S), b = at('fore' + S), c = at('hand' + S).lerp(b, up ? 0.42 : 0.1), path = new THREE.CatmullRomCurve3([a.clone().lerp(V(0, a.y - 0.05, 0), 0.3), a.clone().lerp(b, 0.5), b, c]), mid = path.getUtoTmapping(0, 0) || 2 / 3
    const cut = (from, to) => mesh(sheet(40, 24, (u, w) => { const v = lerp(from, to, w), p = path.getPoint(v), t = path.getTangent(v), n = V(up ? 1 : 0, up ? 0 : 1, 0); n.addScaledVector(t, -n.dot(t)).normalize(); const m = t.clone().cross(n), q = u * TAU, low = max(0, up ? cos(q) : -cos(q)), r = lerp(0.108, 0.088, v) + 0.008 * sin(q * 7 + v * 9); p.addScaledVector(n, cos(q) * r).addScaledVector(m, sin(q) * r); p.y -= low ** 1.6 * lerp(0, up ? 0.3 : 0.16, ss(0.35, 0.95, v)); return p.toArray() }), cloth)
    const o1 = new THREE.Group(), o2 = new THREE.Group(); o1.add(cut(0, mid + 0.03)); o2.add(cut(mid - 0.03, 1)); sleeves.push(hang(o1, 'arm' + S), hang(o2, 'fore' + S))
  }
  const h = at('handR').add(V(0.012, 0.095, -0.02)), d = V(0.95, 0.3, 0).normalize(), roll = new THREE.Group(), along = (k) => h.clone().addScaledVector(d, k), paper = ink(1.1, { glow: 0.7 }); roll.add(rod(along(-0.2), along(0.2), 0.034, paper, 0.034, 20), rod(along(-0.053), along(-0.037), 0.038, dark, 0.038, 20), rod(along(0.042), along(0.058), 0.038, dark, 0.038, 20)); const degree = hang(roll, 'handR')
  const shoes = ['footR', 'footL'].map((n) => { const p = at(n), k = n === 'footR' ? 1 : -1, o = new THREE.Group(), s = ball(1, dark, [p.x + k * 0.012, p.y - 0.035, p.z - 0.06], [0.06, 0.06, 0.165], 14); s.rotation.y = -k * 0.22; o.add(s); return hang(o, n) })
  const top = new THREE.Mesh(hat.geometry, hat.material); top.scale.setScalar(1.16); top.rotation.set(0.34, 0, 0.03); f.head.add(top)
  return (k) => {
    const robe = ss(0.16, 0.5, k), arms = ss(0.2, 0.46, k), on = ss(0.4, 0.62, k), held = ss(0.5, 0.62, k); gown.visible = robe > 0.01; gown.scale.set(lerp(0.9, 1, robe), max(0.02, robe), lerp(0.9, 1, robe)); for (const s of sleeves) { s.visible = arms > 0.01; s.scale.setScalar(max(0.05, arms)) }
    for (const s of shoes) s.visible = arms > 0.5; top.visible = on > 0.01; top.position.set(0, 0.064 + (1 - on) * 0.7, 0.012); degree.visible = held > 0.01; degree.scale.setScalar(max(0.05, held))
  }
}

// ---------- snow and leaves in the air ----------
function drift(count, { box: B, size, speed, leaf }) {
  const p = new Float32Array(count * 3), s = new Float32Array(count); for (let i = 0; i < count; i++) { p.set([rnd(i * 7 + 1), rnd(i * 5 + 2), rnd(i * 3 + 1)], i * 3); s[i] = rnd(i * 11 + 4) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1)); const u = { uT: { value: 0 }, uA: { value: 0 }, uSize: { value: size }, uH: { value: 800 }, uFrom: { value: V(B[0], 0, B[1]) }, uSpan: { value: V(B[2] - B[0], 13, B[3] - B[1]) } }
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: `attribute float s; varying float vS; varying float vT; uniform float uT, uSize, uH; uniform vec3 uFrom, uSpan; void main(){ vS = s; vT = uT; vec3 q = position; q.y = fract(q.y - uT * ${speed.toFixed(3)} * (.6 + .8 * s)); q = uFrom + q * uSpan; q.x += sin(uT * (.5 + s) + s * 40.) * ${leaf ? '.7' : '.3'}; vec4 v = modelViewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uSize * (.6 + s) * uH * projectionMatrix[1][1] / -v.z, 1.5, 90.); }`,
    fragmentShader: leaf ? 'varying float vS, vT; uniform float uA; void main(){ if (vS > uA) discard; float a = vS * 50. + vT * (1. + vS * 2.); vec2 q = gl_PointCoord - .5; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q; q.y *= 1.6 + abs(sin(vT * 2. + vS * 30.)) * 3.; if (length(q) > .48) discard; gl_FragColor = vec4(vec3(.62), 1.); }' : 'varying float vS; uniform float uA; void main(){ if (vS > uA * 1.05 || length(gl_PointCoord - .5) > .47) discard; gl_FragColor = vec4(vec3(.95), 1.); }' }))
  m.frustumCulled = false; m.renderOrder = 7; m.userData.u = u; return m
}

const CODE = ['def search(node, x):', '  if node is None:', '    return False', '  if x == node.key:', '    return True', '  if x < node.key:', '    node = node.left', '  else:', '    node = node.right', '  return search(node, x)']
const NODES = [[0, 0], [-1, -1], [1, -1], [-1.5, -2], [-0.5, -2], [0.5, -2], [1.5, -2]], KEYS = [8, 3, 10, 1, 6, 9, 14], LOOKS = [[0, 1, 4], [0, 2, 6], [0, 1, 3], [0, 2, 5]]
const CAPS = [[2.6, 6.3, -9], [4.4, 5.2, -11], [6.3, 7.4, -12], [8.2, 5.6, -13], [3.6, 8.1, -13], [10.6, 7.3, -15], [5.6, 4.2, -14], [1.9, 4.6, -13], [12.4, 5.4, -17], [7.4, 9.1, -15], [-0.7, 7.6, -13], [9.4, 3.8, -18]]

/** Builds the campus. `like`: the figure in the film, whose shapes he shares. `rest`: awaited between parts, so that building it never holds up a frame. */
export async function makeCampus({ like, rest = async () => {} }) {
  const group = new THREE.Group(); group.position.set(CAMPUS.x, 0, CAMPUS.z)

  const statue = new THREE.Group(), statueFoam = foam(2.9, 1.95, 1); statue.add(almaMater()); statueFoam.rotation.y = 0.2; await rest()
  const far = new THREE.Group(), stone = new THREE.Group(), path = ink(0.8); stone.add(put(auditorium(), 25, -0.6, -88, -0.03), mesh(new THREE.BoxGeometry(80, 0.3, 2.6), path, [6, 0.02, -27], [0, 0.07, 0]), mesh(new THREE.BoxGeometry(4.4, 0.3, 46), path, [9.4, 0, -50], [0, -0.09, 0])); far.add(pack(stone, { snowy: true })); await rest()
  const wood = new THREE.Group(); for (const [x, z, h, s] of TREES) wood.add(put(branches(s, h * 1.05), x, 0, z)); far.add(pack(wood, { snowy: true })); await rest()
  const uLeaf = { value: 1 }, leaves = []; for (const [x, z, h, s] of TREES) { const o = put(crown(s, h), x, 0, z), w = V(); o.updateMatrixWorld(true); const p = pack(o, { snowy: true, extra: (m) => ({ aMid: m.getWorldPosition(w).toArray().map((v, i) => v - [x, 0, z][i]) }), vertexHead: 'attribute vec3 aMid; uniform float uLeaf;', vertexBody: 'transformed = mix(aMid, transformed, smoothstep(0., 1., clamp(uLeaf * 1.7 - fract(aMid.x * 3.7 + aMid.y * 5.3) * .7, 0., 1.)));', uniforms: { uLeaf } }); p.position.set(x, 0, z); leaves.push(p); far.add(p); await rest() }

  const crowd = pack(passerby(), { extra: (o) => ({ limb: o.userData.limb }), ...WALKS }).children[0], people = new THREE.InstancedMesh(crowd.geometry, crowd.material, 11), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = V(1, 1, 1), at = V(), UP = V(0, 1, 0); people.frustumCulled = false; far.add(people)
  const ride = new THREE.Group(), metal = ink(0.3); ride.add(put(passerby(false), 0, 0.14, 0), box(0.17, 0.05, 0.85, metal, 0, 0.14, 0), rod(V(0, 0.14, -0.42), V(0, 1.08, -0.52), 0.025, metal), rod(V(-0.25, 1.08, -0.52), V(0.25, 1.08, -0.52), 0.022, metal)); for (const z of [-0.5, 0.45]) ride.add(mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 20), metal, [0, 0.11, z], [0, PI / 2, 0])); const rider = pack(ride); far.add(rider); await rest()

  // him: a raft with his desk on it, and then only him
  const raft = new THREE.Group(), slab = new THREE.Group(), raftFoam = foam(1.5, 1.5, 1); slab.add(box(3, 0.5, 3, ink(0.5), 0, -0.27, -0.35)); raft.add(pack(slab, { snowy: false }))
  const desk = new THREE.Group(), kit = new THREE.Group(), timber = ink(0.7), dark = ink(0.3); kit.add(box(1.9, 0.05, 0.75, timber, 0, 0.72, -0.68), box(0.46, 0.05, 0.44, dark, 0, 0.47, 0), rod(V(0, 0, 0), V(0, 0.47, 0), 0.035, dark), box(0.5, 0.02, 0.16, timber, 0, 0.755, -0.5), box(0.07, 0.3, 0.05, dark, 0, 0.86, -0.95), box(0.36, 0.02, 0.2, dark, 0, 0.755, -0.93), box(1.22, 0.79, 0.04, dark, 0, 1.34, -0.93))
  for (const x of [-0.88, 0.88]) for (const z of [-0.36, -0.98]) kit.add(box(0.05, 0.72, 0.05, dark, x, 0.36, z)); for (let i = 0; i < 5; i++) kit.add(rod(V(0, 0.08, 0), V(cos((i / 5) * TAU) * 0.28, 0.03, sin((i / 5) * TAU) * 0.28), 0.02, dark)); desk.add(pack(kit))
  const screen = flat(1.15, 0.72, (x, w, h) => { x.fillStyle = '#0a0a0a'; x.fillRect(0, 0, w, h); x.font = `500 ${h * 0.075}px ${MONO}`; CODE.forEach((l, i) => { x.fillStyle = i % 3 ? '#b8b8b8' : '#fff'; x.fillText(l, w * 0.06, h * (0.09 + i * 0.091)) }) }, { px: 500 }); screen.position.set(0, 1.34, -0.905); desk.add(screen)
  const books = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.055, 0.26), packed(), 13), look = new Float32Array(48); for (let i = 0; i < 24; i++) look[i * 2] = 0.9; books.geometry.setAttribute('aInk', new THREE.BufferAttribute(look, 2)); for (let i = 0; i < 13; i++) books.setMatrixAt(i, M.compose(at.set(-0.7, 0.775 + i * 0.057, -0.66), Q.setFromAxisAngle(UP, (rnd(i) - 0.5) * 0.4), ONE)); books.frustumCulled = false; desk.add(books); raft.add(desk); await rest()
  let step = 0; const board = flat(3.2, 2.3, (x, w, h) => {
    const on = LOOKS[Math.floor(step / 4) % 4].slice(0, (step % 4) + 1), pt = (i) => [w / 2 + NODES[i][0] * w * 0.27, h * 0.16 - NODES[i][1] * h * 0.33]; x.fillStyle = '#050505'; x.fillRect(0, 0, w, h); x.lineWidth = 7; x.strokeStyle = '#e0e0e0'; x.strokeRect(5, 5, w - 10, h - 10)
    for (let i = 1; i < 7; i++) { const hot = on.includes(i); x.lineWidth = hot ? 9 : 4; x.strokeStyle = hot ? '#fff' : '#8a8a8a'; x.beginPath(); x.moveTo(...pt((i - 1) >> 1)); x.lineTo(...pt(i)); x.stroke() }
    KEYS.forEach((k, i) => { const [a, b] = pt(i), hot = on.includes(i); x.beginPath(); x.arc(a, b, h * 0.105, 0, TAU); x.fillStyle = hot ? '#fff' : '#0a0a0a'; x.fill(); x.lineWidth = 5; x.strokeStyle = hot ? '#fff' : '#9a9a9a'; x.stroke(); x.fillStyle = hot ? '#000' : '#ddd'; x.textAlign = 'center'; x.font = `700 ${h * 0.1}px ${SANS}`; x.fillText(k, a, b + 2) })
  }); await rest()

  const him = makeFigure(like), SIT = him.heights.sit, STAND = him.heights.stand; let lift = 1, sway = 0; const T1 = V(), T2 = V(), T3 = V()
  const stands = (P) => {
    P.rot('hips', 0, 0, 0.02).rot('spine', 0.03, 0, -0.03).rot('chest', 0.03).rot('neck', 0.05).rot('head', 0.12 * lift, -0.12 * lift, 0); P.leg('R', { out: 0.08, knee: 0.04, fwd: 0.02 }).leg('L', { out: 0.1, knee: 0.08, fwd: 0.05 }).flatFoot('R', 0.2).flatFoot('L', 0.26).ground()
    const arc = sin(lift * PI); P.reach('arm', 'R', T1.set(lerp(0.3, 0.4, lift) + sway * 0.02 * lift, lerp(-0.1, 0.9, lift), -0.08 - 0.3 * arc), T2.set(1, lerp(-0.4, 0.1, lift), 0.2)).aimHand('R', T3.set(0.12, lerp(-1, 1, lift), -0.05 - arc), T1.set(-0.2, 0, -1)).curl('R', 0.95).arm('L', { out: 0.2, fwd: 0.04, twist: 0.2, elbow: 0.22 }).curl('L', 0.4)
  }
  const hat = cap(), wear = dress(him, hat, stands); him.pose('sit'); him.root.position.y = SIT; raft.add(him.root); wear(0); await rest()
  const caps = CAPS.map(([x, y, z], i) => { const c = new THREE.Mesh(hat.geometry, hat.material); c.scale.setScalar(2.6); c.position.set(x, -3, z); c.visible = false; c.userData = { x, y, z, at: rnd(i * 3) * 0.45, dx: (rnd(i + 5) - 0.5) * 3 }; group.add(c); return c })
  const snow = drift(1500, { box: [-26, -46, 32, 9], size: 0.05, speed: 0.1 }), fallen = drift(170, { box: [-17, -26, 21, 4], size: 0.17, speed: 0.07, leaf: true }); group.add(statue, far, raft, board, statueFoam, raftFoam, snow, fallen); group.visible = false

  const k = { busy: 0, away: 0, near: 0, far: 0, gown: 0, since: 0, on: false }, size = new THREE.Vector2()
  const walkers = Array.from({ length: 11 }, (_, i) => ({ x: rnd(i * 9 + 2) * 80, dir: i % 2 ? 1 : -1, v: 1.15 + rnd(i) * 0.4, up: i > 7 })), DIP = { statue: -7.4, far: -42, raft: -3.6, board: -6 }
  return {
    group, k, him,
    /** Everything back under the sea. */
    reset() { k.near = k.far = k.gown = k.busy = k.away = 0; k.on = false; k.since = 0; him.pose('sit'); him.root.position.y = SIT; wear(0) },
    /** m: months since the start. day: 0 night to 1. early: hold it under. tall: a phone held upright. splash(x, y, z, power): throws up water. Returns what just happened: 'caps' as they go up. */
    update(t, dt, { m, day, early, tall, renderer, splash }) {
      const here = !early && m < LEAVES + 0.2, wide = !early && m < LEAVES, was = k.near; k.near = clamp(k.near + (here ? dt / 1.4 : -dt / 0.8)); k.far = clamp(k.far + (wide ? dt / 1.8 : -dt / 1.2)); group.visible = k.near > 0 || k.far > 0; if (!group.visible) { uSnow.value = 0; return }
      k.away = clamp(k.away + (m >= 27.4 && m < 37 ? dt / 0.6 : -dt / 0.65)); const gone = ss(0, 1, k.away) // the summer of 2022: he stays at his desk, but the campus sinks away until he is back to graduate
      const e1 = ss(0, 0.85, k.near) * (1 - gone), e2 = ss(0.12, 1, k.near), f = (1 - (1 - k.far) ** 3) * (1 - gone), lay = tall ? 1 : 0
      // On a phone there is only room for one thing beside him: the statue stands further back, with him in front of it.
      statue.position.set(lerp(-5.1, -1.9, lay), lerp(DIP.statue, -0.1, e1), lerp(-7.6, -12.5, lay)); statue.rotation.y = 0.2; statue.scale.setScalar(1.08); statueFoam.position.set(statue.position.x, 0.09, statue.position.z); statueFoam.visible = e1 > 0.12
      raft.position.set(lerp(-1.15, 1.05, lay), lerp(DIP.raft, 0.3, e2), lerp(-3.6, -4.2, lay)); raft.scale.setScalar(lerp(1.8, 1.2, lay)); raftFoam.scale.setScalar(raft.scale.x); raftFoam.position.set(raft.position.x, 0.09, raft.position.z - 0.35 * raft.scale.x); raftFoam.visible = e2 > 0.75
      far.position.set(lerp(0, -7, lay), lerp(DIP.far, 0, f), lerp(0, -26, lay)); snow.position.x = fallen.position.x = 0
      if (k.near !== was && here && splash && e1 < 0.98 && !gone) { const s = statue.position; for (let i = 0; i < 2; i++) { const a = rnd(t * 60 + i * 7) * TAU; splash(group.position.x + s.x + cos(a) * 2.9, 0.1, group.position.z + s.z + sin(a) * 1.9, 0.6) } }

      uSnow.value = snowAt(m); uLeaf.value = leafAt(m); for (const l of leaves) l.visible = uLeaf.value > 0.01
      renderer.getDrawingBufferSize(size); for (const [o, a] of [[snow, snowAt(m)], [fallen, fallAt(m)]]) { const u = o.userData.u; u.uT.value = t; u.uA.value = a * k.far * (1 - gone); u.uH.value = size.y * 0.5; o.visible = a * k.far * (1 - gone) > 0.01 }

      walkers.forEach((w, i) => { // eight cross in front, three go to and from the auditorium
        const s = (((w.x + t * w.v * w.dir) % 80) + 80) % 80; if (w.up) { const z = -30 - (s % 40); at.set(9.4 + (z + 50) * -0.09 + (i - 9) * 0.9, 0.17, z); Q.setFromAxisAngle(UP, w.dir < 0 ? PI : 0) } else { const x = s - 34; at.set(x, 0.17, -27 - (x - 6) * 0.07 + (w.dir > 0 ? 0.55 : -0.55)); Q.setFromAxisAngle(UP, (-w.dir * PI) / 2) }
        people.setMatrixAt(i, M.compose(at, Q, ONE))
      }); people.instanceMatrix.needsUpdate = true; { const x = ((t * 3.4 + 30) % 80) - 34; rider.position.set(x, 0.17, -27 - (x - 6) * 0.07); rider.rotation.y = -PI / 2 }

      const done = m >= GRADUATES; let news; if (done !== k.on) { k.on = done; k.since = 0; done ? him.act(stands) : him.pose('sit') } k.since += dt; const g0 = k.gown; k.gown = clamp(k.gown + (done ? dt / 1.35 : -dt / 0.7)); if (g0 < 0.8 && k.gown >= 0.8 && done) { news = 'caps'; k.toss = t }
      lift = ss(0.55, 0.86, k.gown); sway = sin(t * 1.7); him.root.position.y = lerp(SIT, STAND, ss(0, 0.34, k.gown)); him.update(t, dt); wear(k.gown)
      k.busy = clamp(k.busy + (m >= 23.5 && m < 38 ? dt : -dt) / 0.4); const down = ss(0.04, 0.4, k.gown); // the lessons over his desk make way for the summer job (biz.js)
      desk.position.y = -1.75 * down; desk.visible = down < 0.99; books.count = clamp(2 + Math.floor(m / 4), 2, 13)
      board.position.set(lerp(-0.35, 1.3, lay), lerp(DIP.board, lerp(5.15, 4.2, lay), ss(0.5, 1, k.near) * (1 - k.busy)) - 9 * down * down + sin(t * 0.9) * 0.05, lerp(-6.4, -6.2, lay)); board.scale.setScalar(lerp(0.86, 0.5, lay)); board.visible = k.near > 0.4 && down < 0.97 && k.busy < 0.99
      const now = Math.floor(t * 2.2); if (board.visible && now !== step) { step = now; board.again() }

      for (const c of caps) { // up, slowly over the top, down into the sea, and again
        const u = c.userData, s = done && k.gown >= 0.8 ? t - k.toss - u.at : -1, T = 3.6 + u.y * 0.12, r = s > 0 ? (s % (T + 0.5)) / T : 2, q = 2 * r - 1; c.visible = r < 1 && k.far > 0.05; if (!c.visible) continue
        const lob = q - 0.25 * sin(q * PI); c.position.set((lay ? u.x * 0.42 - 1 : u.x) + u.dx * (r - 0.5), -0.6 + (u.y + 0.6) * (1 - lob * lob) - 14 * (1 - k.far), u.z); c.rotation.set(0.5 + sin(u.x) * 0.9 + r * 3.1 * (u.dx > 0 ? 1 : -1), u.x + r * 2.2, cos(u.y * 3) * 0.8)
      }
      return news
    },
  }
}
