// Kartik's own ship: everything they've built, one room bolted on at a time. From far off it is an anglerfish: a blunt head, a lure on a crane arm, and two odd tail fins.
// The spine runs along x with its nose at -x. Six rooms hang above and below it, and all their doors face +z.
import * as THREE from 'three'
import { inkMaterial, LAMP, visitorLight, starPoints, pixU } from './ink.js'
import { clamp, lerp, rnd, ss, TAU, finish } from './util.js'
import { makeGate } from './ocean.js'
import { makeHole } from './space.js' // only for the demo, like the next one
import { sculptures } from './sculpt.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), mix = (a, b, k) => a.clone().lerp(b, k)
/** id, then the middle of its ring. */
const DOORS = [['skill-smith', -52, 20.5, 11], ['small-model', -31, -21, 10], ['keywatch', -10, 22.5, 13], ['superintelligence', 11, -20.5, 10], ['no-heat', 32, 21, 12], ['hold', 53, -22, 12]]
/** The stage under the superintelligence room. CREW: which sculpture, where it stands, which way it faces, how far off the deck it sits. */
const STAGE = { x: 11, y: -58.5, r: 14.6, brain: V(11, -49.2, 0), size: 3.1 }
const CREW = [['builder', 2.72, 10.6, -0.3, 0], ['writer', 1.95, 10.8, -0.12, 1.9], ['courier', 1.22, 10.8, -0.35, 0], ['scout', 0.42, 10.6, 0.95, 0]].map(([id, a, r, turn, up]) => [id, V(STAGE.x + Math.cos(a) * r, STAGE.y + 0.3 + up, Math.sin(a) * r), turn, up])
/** The hold's cargo: width, height, depth, how far it has swung round, tone. Then the empty hook below. */
let low = -40.9; const CRATES = [[12.4, 5.6, 9, 0.1, 0.98], [8.8, 4.6, 7.6, -0.3, 0.8], [11.2, 5.2, 8.4, 0.2, 0.92], [7.6, 4, 6.6, -0.16, 0.98]].map(([w, h, d, a, t]) => { const p = V(53, low - h / 2, 0); low -= h + 2.5; return { p, w, h, d, t, u: V(Math.cos(a), 0, -Math.sin(a)), n: V(Math.sin(a), 0, Math.cos(a)) } }), HOOK = low + 0.3
const SHIP = 6 // the "room" number of windows that belong to the ship as a whole

// ───────────────────────────── Solid shapes: used by push() and to darken the corners where parts meet ─────────────────────────────

const cap = (a, b, r) => ({ a, r, d: b.clone().sub(a), l: b.distanceToSquared(a) || 1 }), block = (c, h, u = X, v = Y, n = Z) => ({ c, h, ax: [u, v, n] }), disc = (c, R, half) => ({ c, R, half })
const SOLID = [
  cap(V(-81, 0, 0), V(-70, 0, 0), 8), cap(V(-66, 0, 0), V(64, 0, 0), 6), cap(V(64, 0, 0), V(84, 0, 0), 9.5),
  block(V(-52, 20.5, -0.6), V(14.8, 14.3, 10)), block(V(-52, 38, -1), V(10.5, 3.6, 7)), cap(V(-31, -27, 0), V(-31, -27, 0), 15.8),
  block(V(-10, 22.5, 1), V(14.4, 14.4, 10.2)), block(V(-10, 41, 0), V(12, 4.8, 5)), cap(V(11, -20.5, -9), V(11, -20.5, 4), 13.6), disc(V(11, -37.5, 0), 4.6, 2.6), disc(V(STAGE.x, STAGE.y - 1.1, 0), STAGE.r, 1.1), disc(V(STAGE.x, STAGE.y + 1.8, 0), 3.6, 1.8),
  block(V(32, 21, 0), V(14.6, 14.2, 10.2)), block(V(32, 43.2, 0), V(12.3, 6.6, 3.4)), block(V(53, -22, 0.6), V(13.4, 13.4, 9.8)), ...CRATES.map((q) => block(q.p, V(q.w / 2, q.h / 2, q.d / 2), q.u, Y, q.n)), cap(V(53, HOOK, 0), V(53, HOOK - 4.5, 0), 1.6),
  cap(V(11, 5, -4), V(11, 58, -4), 1.7), cap(V(11, 64, -4), V(11, 64, -4), 8), cap(V(-9.5, -8, -5), V(-9.5, -38, -5), 4.2),
]
const FIN_UP = { a: V(63, 8, -5), b: V(90, 67, -9), w: 8.2 }, FIN_LOW = { a: V(73, -8, -5), b: V(93, -52, -10), w: 6.6 }, FIN_BACK = { a: V(-9, 0, -7), b: V(-13, 4, -58), w: 6 }
for (const f of [FIN_UP, FIN_LOW, FIN_BACK]) { f.u = f.b.clone().sub(f.a).normalize(); f.n = (f === FIN_BACK ? V(0.15, 1, 0) : V(0.2, 0, 1)); f.n.addScaledVector(f.u, -f.n.dot(f.u)).normalize(); f.v = f.n.clone().cross(f.u); SOLID.push(block(mix(f.a, f.b, 0.5), V(f.a.distanceTo(f.b) / 2, f.w, 0.7), f.u, f.v, f.n)) }
const JIB = [V(-59, 34, -2), V(-73, 63, -2), V(-95, 47, -2)]; SOLID.push(cap(JIB[0], JIB[1], 1.6), cap(JIB[1], JIB[2], 1.4))
const reachOf = (s) => (s.box ||= s.R ? new THREE.Box3().setFromCenterAndSize(s.c, V(s.R * 2, s.half * 2, s.R * 2)) : s.r ? new THREE.Box3().setFromPoints([s.a, s.a.clone().add(s.d)]).expandByScalar(s.r) : new THREE.Box3().setFromCenterAndSize(s.c, V().setScalar(s.h.length() * 2)))
/** How far a point is outside a shape. Fills `out` with the way out. */
function outside(s, x, y, z, out) {
  if (s.R) { const px = x - s.c.x, py = y - s.c.y, pz = z - s.c.z, q = Math.hypot(px, pz) || 1e-4, a = q - s.R, b = Math.abs(py) - s.half, ma = Math.max(a, 0), mb = Math.max(b, 0), l = Math.hypot(ma, mb), up = Math.sign(py) || 1; if (out) { if (l > 1e-5) out.set((px / q) * (ma / l), up * (mb / l), (pz / q) * (ma / l)); else if (a > b) out.set(px / q, 0, pz / q); else out.set(0, up, 0) } return l > 0 ? l : Math.max(a, b) }
  if (s.r) { let px = x - s.a.x, py = y - s.a.y, pz = z - s.a.z; const k = clamp((px * s.d.x + py * s.d.y + pz * s.d.z) / s.l); px -= s.d.x * k; py -= s.d.y * k; pz -= s.d.z * k; const l = Math.hypot(px, py, pz); if (out) { if (l > 1e-4) out.set(px / l, py / l, pz / l); else out.set(0, 1, 0) } return l - s.r }
  const px = x - s.c.x, py = y - s.c.y, pz = z - s.c.z, [u, v, n] = s.ax, a = px * u.x + py * u.y + pz * u.z, b = px * v.x + py * v.y + pz * v.z, c = px * n.x + py * n.y + pz * n.z, qa = Math.abs(a) - s.h.x, qb = Math.abs(b) - s.h.y, qc = Math.abs(c) - s.h.z
  const ma = Math.max(qa, 0), mb = Math.max(qb, 0), mc = Math.max(qc, 0), l = Math.hypot(ma, mb, mc), deep = Math.max(qa, qb, qc)
  if (out) { out.set(0, 0, 0); if (l > 1e-5) out.addScaledVector(u, (Math.sign(a) * ma) / l).addScaledVector(v, (Math.sign(b) * mb) / l).addScaledVector(n, (Math.sign(c) * mc) / l); else if (deep === qa) out.addScaledVector(u, a < 0 ? -1 : 1); else if (deep === qb) out.addScaledVector(v, b < 0 ? -1 : 1); else out.addScaledVector(n, c < 0 ? -1 : 1) }
  return l > 0 ? l : deep
}

// ───────────────────────────── A kit of parts, all baked into one mesh. Every vertex has its own tone and its own hatching direction ─────────────────────────────

const CACHE = new Map(), keep = (k, f) => { let g = CACHE.get(k); if (!g) { const b = f(); g = { p: b.attributes.position.array, n: b.attributes.normal.array, i: b.index ? b.index.array : Array.from({ length: b.attributes.position.count }, (_, j) => j) }; CACHE.set(k, g) } return g }
const M = new THREE.Matrix4(), bx = V(), by = V(), bz = V()
const across = (n) => { const u = Math.abs(n.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0).cross(n); return u.addScaledVector(n, -u.dot(n)).normalize() }
class Kit {
  constructor() { this.p = []; this.nn = []; this.t = []; this.d = []; this.i = [] }
  raw(g, m, tone, dir) {
    const e = m.elements, at = this.p.length / 3, c0 = e[5] * e[10] - e[6] * e[9], c1 = e[6] * e[8] - e[4] * e[10], c2 = e[4] * e[9] - e[5] * e[8], c3 = e[2] * e[9] - e[1] * e[10], c4 = e[0] * e[10] - e[2] * e[8], c5 = e[1] * e[8] - e[0] * e[9], c6 = e[1] * e[6] - e[2] * e[5], c7 = e[2] * e[4] - e[0] * e[6], c8 = e[0] * e[5] - e[1] * e[4], { p, n, i } = g
    for (let k = 0; k < p.length; k += 3) {
      const x = p[k], y = p[k + 1], z = p[k + 2], a = n[k], b = n[k + 1], c = n[k + 2]; this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14])
      const nx = c0 * a + c3 * b + c6 * c, ny = c1 * a + c4 * b + c7 * c, nz = c2 * a + c5 * b + c8 * c, l = 1 / (Math.hypot(nx, ny, nz) || 1); this.nn.push(nx * l, ny * l, nz * l); this.t.push(tone); this.d.push(dir.x, dir.y, dir.z)
    }
    for (let k = 0; k < i.length; k++) this.i.push(i[k] + at); return this
  }
  /** A box with its own axes: u, v and n (right-handed). */
  slab(c, u, v, n, w, h, t, tone = 0.85, dir = v) { M.makeBasis(bx.copy(u).multiplyScalar(w), by.copy(v).multiplyScalar(h), bz.copy(n).multiplyScalar(t)).setPosition(c); return this.raw(keep('box', () => new THREE.BoxGeometry(1, 1, 1)), M, tone, dir) }
  box(x, y, z, w, h, d, tone, dir = Y) { return this.slab(bz2.set(x, y, z), X, Y, Z, w, h, d, tone, dir) }
  /** A box with its edges cut off. */
  chunk(c, w, h, d, cut, tone = 0.85, dir = Y, u = X, v = Y, n = Z) { M.makeBasis(u, v, n).setPosition(c); return this.raw(chunkGeo(w / 2, h / 2, d / 2, cut), M, tone, dir) }
  along(a, b, r) { by.copy(b).sub(a); const l = by.length(); by.divideScalar(l); const u = across(by), w = u.clone().cross(by); return M.makeBasis(u.multiplyScalar(r), bz.copy(by).multiplyScalar(l), w.multiplyScalar(r)).setPosition(a) }
  rod(a, b, r, tone = 0.85, seg = 5, r2 = r, ends = seg > 6) { const k = +(r2 / r).toFixed(3), m = this.along(a, b, r); return this.raw(keep(`c${seg},${k},${ends}`, () => new THREE.CylinderGeometry(k, 1, 1, seg, 1, !ends).translate(0, 0.5, 0)), m, tone, by.clone()) }
  hoop(c, axis, R, r, tone = 0.85, seg = 28, side = 6) { const k = +(r / R).toFixed(4), u = across(axis), v = axis.clone().cross(u); M.makeBasis(u.multiplyScalar(R), v.multiplyScalar(R), axis.clone().multiplyScalar(R)).setPosition(c); return this.raw(keep(`t${seg},${side},${k}`, () => new THREE.TorusGeometry(1, k, side, seg)), M, tone, axis) }
  ball(c, r, tone = 0.85, seg = 20, s = V(1, 1, 1), dir = Y) { M.makeScale(r * s.x, r * s.y, r * s.z).setPosition(c); return this.raw(keep(`s${seg}`, () => new THREE.SphereGeometry(1, seg, Math.round(seg * 0.65))), M, tone, dir) }
  /** pts: [radius, how far along the axis]. */
  spun(pts, base, axis, tone = 0.85, seg = 28) { const m = this.along(base, base.clone().add(axis), 1); return this.raw(keep('l' + seg + pts, () => new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(...q)), seg)), m, tone, axis) }
  cable(pts, r = 0.14, tone = 0.6, seg = 10) { const c = new THREE.CatmullRomCurve3(pts), P = c.getPoints(seg); for (let k = 0; k < seg; k++) this.rod(P[k], P[k + 1], r, tone, 5); return this }
  /** One curved plate on a drum: from a0 to a1 round it and x0 to x1 along it. */
  shell(o, ax, u, w, r, th, a0, a1, x0, x1, tone, dir) {
    const n = Math.max(1, Math.ceil((a1 - a0) / 0.22)), R = r + th, at = () => this.p.length / 3, put = (x, a, q, nx, na, nr) => { const c = Math.cos(a), s = Math.sin(a), e = [0, 1, 2].map((k) => { const K = 'xyz'[k]; return [o[K] + ax[K] * x + (u[K] * c + w[K] * s) * q, ax[K] * nx + (w[K] * c - u[K] * s) * na + (u[K] * c + w[K] * s) * nr] }); this.p.push(e[0][0], e[1][0], e[2][0]); this.nn.push(e[0][1], e[1][1], e[2][1]); this.t.push(tone); this.d.push(dir.x, dir.y, dir.z) }
    const quads = (s, m, flip) => { for (let k = 0; k < m; k++) { const a = s + k * 2; flip ? this.i.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) : this.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } }
    let s = at(); for (let k = 0; k <= n; k++) { const a = lerp(a0, a1, k / n); put(x0, a, R, 0, 0, 1); put(x1, a, R, 0, 0, 1) } quads(s, n, false)
    for (const e of [0, 1]) { s = at(); for (let k = 0; k <= n; k++) { const a = lerp(a0, a1, k / n), x = e ? x1 : x0; put(x, a, r, e ? 1 : -1, 0, 0); put(x, a, R, e ? 1 : -1, 0, 0) } quads(s, n, !e); s = at(); const a = e ? a1 : a0; put(x0, a, r, 0, e ? 1 : -1, 0); put(x1, a, r, 0, e ? 1 : -1, 0); put(x0, a, R, 0, e ? 1 : -1, 0); put(x1, a, R, 0, e ? 1 : -1, 0); quads(s, 1, !e) }
  }
  mesh(mat, shade = true) {
    const { p, nn, t, i } = this, g = new THREE.BufferGeometry()
    for (let k = 0; k < i.length; k += 3) { // every triangle faces the way its normals say, so back faces can be skipped
      const a = i[k] * 3, b = i[k + 1] * 3, c = i[k + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]
      if ((uy * vz - uz * vy) * (nn[a] + nn[b] + nn[c]) + (uz * vx - ux * vz) * (nn[a + 1] + nn[b + 1] + nn[c + 1]) + (ux * vy - uy * vx) * (nn[a + 2] + nn[b + 2] + nn[c + 2]) < 0) { const q = i[k + 1]; i[k + 1] = i[k + 2]; i[k + 2] = q }
    }
    const all = new THREE.Box3().setFromArray(p).expandByScalar(4.9), near = SOLID.filter((s) => all.intersectsBox(reachOf(s))) // most of the ship is too far away to darken this part
    if (shade) for (let k = 0; k < t.length; k++) { const x = p[k * 3] + nn[k * 3] * 2.4, y = p[k * 3 + 1] + nn[k * 3 + 1] * 2.4, z = p[k * 3 + 2] + nn[k * 3 + 2] * 2.4; let d = 2.4; for (let j = 0; j < near.length && d > -1; j++) d = Math.min(d, outside(near[j], x, y, z)); t[k] *= 0.42 + 0.58 * clamp(d / 1.5) }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('aTone', new THREE.Float32BufferAttribute(t, 1)); g.setAttribute('aDir', new THREE.Float32BufferAttribute(this.d, 3)); g.setIndex(new THREE.Uint32BufferAttribute(this.i, 1)); g.computeBoundingSphere(); return new THREE.Mesh(g, mat)
  }
}
const bz2 = V()
function chunkGeo(a, b, c, k) {
  return keep(`k${a},${b},${c},${k}`, () => {
    const p = [], face = (q) => { const n = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])), mid = q.reduce((s, v) => s.add(v), V()); if (n.dot(mid) < 0) q.reverse(); for (let j = 2; j < q.length; j++) for (const v of [q[0], q[j - 1], q[j]]) p.push(v.x, v.y, v.z) }, H = [a, b, c]
    const at = (s, ax) => V(...H.map((h, j) => s[j] * (j === ax ? h : h - k))), S = [-1, 1]
    for (let ax = 0; ax < 3; ax++) { const o = (ax + 1) % 3, q = (ax + 2) % 3, pt = (f) => { const s = [1, 1, 1]; f(s); return s }; for (const e of S) { face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => at(pt((s) => { s[ax] = e; s[o] = i; s[q] = j }), ax))); for (const f of S) face([[ax, -1], [ax, 1], [o, 1], [o, -1]].map(([w, i]) => at(pt((s) => { s[ax] = e; s[o] = f; s[q] = i }), w))) } }
    for (const i of S) for (const j of S) for (const l of S) face([0, 1, 2].map((ax) => at([i, j, l], ax)))
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g
  })
}

const HEAD = 'attribute float aTone; attribute vec3 aDir; varying float vTone; varying vec3 vDir;', BODY = 'vTone = aTone; vDir = aDir;', FRAG = 'varying float vTone; varying vec3 vDir;\n#define uDir vDir\n'
// The ship fills the screen with small parts, and most of what a pixel costs is the ink's noise. Here one look into a small block of random numbers replaces its eight hashes. Same lines, half the time.
let grain
const N3 = /float n3\(vec3 x\)\{[\s\S]*?f\.z\); \}/
function shipInk(o) {
  if (!grain) { const n = 32, d = new Uint8Array(n ** 3); let s = 9301; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s >> 8 } grain = new THREE.Data3DTexture(d, n, n, n); grain.format = THREE.RedFormat; grain.minFilter = grain.magFilter = THREE.LinearFilter; grain.wrapS = grain.wrapT = grain.wrapR = THREE.RepeatWrapping; grain.unpackAlignment = 1; grain.needsUpdate = true }
  const m = inkMaterial(o), before = m.onBeforeCompile, key = m.customProgramCacheKey
  m.onBeforeCompile = (s, r) => { before(s, r); if (!N3.test(s.fragmentShader)) return; s.uniforms.tGrain = { value: grain }; s.fragmentShader = s.fragmentShader.replace(N3, 'uniform sampler3D tGrain; float n3(vec3 x){ vec3 i = floor(x), f = x - i; return textureLod(tGrain, (i + f * f * (3. - 2. * f) + .5) / 32., 0.).r; }') }
  m.customProgramCacheKey = () => 'ship' + key(); return m
}
const WARM = 'vec3(1., .43, .13)'

export const makeShip = () => finish(shipParts())
/** `ship` may be handed in with its `group` and an empty list of `gates`, so that the film can place it before it is built. */
export function* shipParts(ship = { group: new THREE.Group(), gates: [] }) {
  const group = ship.group, any = { value: 0 }, wins = [], blinks = [], lamps = { value: DOORS.map((d) => new THREE.Vector4(d[1], d[2], d[3] + 1.5, 0)) }
  // An open door that has been visited throws a little warm light on the hull round it.
  const hull = shipInk({ vertexHead: HEAD, vertexBody: BODY, uniforms: { uLamps: lamps, uAny: any }, fragmentHead: FRAG + 'uniform vec4 uLamps[6]; uniform float uAny;', fragmentBody: `inkToneV = vTone; float warm = 0.; if (uAny > 0.) for (int k = 0; k < 6; k++) { vec3 to = uLamps[k].xyz - vInkP; float r = max(length(to) - 10., 0.); warm += uLamps[k].w * (.35 + .65 * max(dot(normalize(vInkN), normalize(to)), 0.)) / (1. + r * r * .09); } outgoingLight += ${WARM} * warm * 1.1; inkLight += warm * .45;` })
  const K = () => new Kit(), done = (k, mat = hull, shade) => { const m = k.mesh(mat, shade); group.add(m); return m }
  let seed = 1; const R = () => rnd(seed++), pick = (...a) => a[(R() * a.length) | 0], TONES = [0.98, 0.95, 0.9, 0.82, 0.72, 0.58, 0.44], tone = () => TONES[(R() ** 1.35 * 7) | 0]

  // ── Small fittings ──
  const win = (k, p, n, w, h, room, { round = 0, up, bars = 0, frame = 0.9 } = {}) => {
    const u = up ? up.clone().cross(n).normalize() : across(n), v = n.clone().cross(u); if (frame) round ? k.rod(p, p.clone().addScaledVector(n, 0.24), w / 2 + 0.2, frame, 14) : k.slab(p.clone().addScaledVector(n, 0.08), u, v, n, w + 0.36, h + 0.36, 0.3, frame)
    wins.push({ p: p.clone().addScaledVector(n, 0.36), u, v, n, w, h, room, round, bars })
  }
  const blink = (p, size = 1, rate = 0.5) => blinks.push({ p, size, rate, at: R() })
  const ladder = (k, a, b, n, w = 0.7) => { const d = b.clone().sub(a), l = d.length(), s = d.clone().normalize().cross(n).multiplyScalar(w / 2), o = n.clone().multiplyScalar(0.5), m = Math.round(l / 0.6); for (const e of [-1, 1]) k.rod(a.clone().addScaledVector(s, e).add(o), b.clone().addScaledVector(s, e).add(o), 0.07, 0.95, 4); for (let j = 0; j <= m; j++) { const c = mix(a, b, j / m).add(o); k.rod(c.clone().sub(s), c.clone().add(s), 0.05, 0.95, 4); if (j % 5 === 0) for (const e of [-1, 1]) k.rod(c.clone().addScaledVector(s, e), c.clone().addScaledVector(s, e).sub(o), 0.05, 0.7, 4) } }
  const rail = (k, a, b, n, h = 0.9) => { const l = a.distanceTo(b), m = Math.max(1, Math.round(l / 2.2)), o = n.clone().multiplyScalar(h); k.rod(a.clone().add(o), b.clone().add(o), 0.07, 0.95, 4); k.rod(a.clone().addScaledVector(n, h * 0.5), b.clone().addScaledVector(n, h * 0.5), 0.045, 0.9, 4); for (let j = 0; j <= m; j++) { const c = mix(a, b, j / m); k.rod(c, c.clone().add(o), 0.06, 0.9, 4) } }
  const hatch = (k, p, n, r = 0.95) => { k.rod(p, p.clone().addScaledVector(n, 0.35), r, 0.95, 16); k.hoop(p.clone().addScaledVector(n, 0.36), n, r * 0.92, 0.09, 0.5, 18, 5); k.hoop(p.clone().addScaledVector(n, 0.62), n, r * 0.42, 0.06, 0.98, 12, 4); k.rod(p.clone().addScaledVector(n, 0.3), p.clone().addScaledVector(n, 0.62), 0.09, 0.7); const u = across(n).multiplyScalar(r * 0.42), c = p.clone().addScaledVector(n, 0.62); k.rod(c.clone().sub(u), c.clone().add(u), 0.05, 0.98, 4) }
  const truss = (k, a, b, w, bays, r = 0.22, t = 0.9) => { const d = b.clone().sub(a).normalize(), u = across(d).multiplyScalar(w / 2), v = d.clone().cross(u), c = [[1, 1], [-1, 1], [-1, -1], [1, -1]], at = (j, q) => mix(a, b, j / bays).addScaledVector(u, c[q % 4][0]).addScaledVector(v, c[q % 4][1]); for (let q = 0; q < 4; q++) { k.rod(at(0, q), at(bays, q), r, t, 6); for (let j = 0; j <= bays; j++) { k.rod(at(j, q), at(j, q + 1), r * 0.65, t, 4); if (j < bays) k.rod(at(j, (j + q) % 2 ? q : q + 1), at(j + 1, (j + q) % 2 ? q + 1 : q), r * 0.55, t * 0.85, 4) } } }

  /** Covers a flat wall with a patchwork of plates, vents, hatches and windows. c is its middle, n points out. */
  const quilt = (k, c, u, v, n, W, H, o = {}) => {
    const { room = SHIP, size = 4.2, lit = 0.16, hole } = o
    const cut = (x, y, w, h, deep) => {
      if (hole) { const fx = Math.abs(x - hole[0]) + w / 2, fy = Math.abs(y - hole[1]) + h / 2; if (Math.hypot(fx, fy) < 12) return }
      if (deep < 7 && Math.max(w, h) > size * (0.7 + R() * 0.75)) { const f = 0.35 + R() * 0.3; if (w * (0.8 + R() * 0.4) > h) { cut(x - w / 2 + (w * f) / 2, y, w * f, h, deep + 1); cut(x + w / 2 - (w * (1 - f)) / 2, y, w * (1 - f), h, deep + 1) } else { cut(x, y - h / 2 + (h * f) / 2, w, h * f, deep + 1); cut(x, y + h / 2 - (h * (1 - f)) / 2, w, h * (1 - f), deep + 1) } return }
      const at = (dx, dy, dz) => c.clone().addScaledVector(u, x + dx).addScaledVector(v, y + dy).addScaledVector(n, dz), th = 0.1 + R() * 0.3, kind = R(), t = tone(), pw = w - 0.16, ph = h - 0.16, big = Math.min(w, h), clear = !hole || Math.hypot(x - hole[0], y - hole[1]) > 14.6
      if (R() < 0.05) return; k.slab(at(0, 0, th / 2), u, v, n, pw, ph, th, t, R() < 0.5 ? u : v)
      if (clear && kind < lit && big > 1.7) { const m = Math.max(1, Math.floor(w / 2.3)), ww = Math.min(1.5, (w / m) * 0.62), wh = Math.min(h * 0.55, pick(1, 1.3, 1.9)); if (big > 2.4 && R() < 0.3) win(k, at(0, 0, th), n, 1.5, 1.5, room, { round: 1 }); else for (let j = 0; j < m; j++) win(k, at(((j + 0.5) / m - 0.5) * w, 0, th), n, ww, wh, room, { up: v, bars: wh > 1.5 ? 1 : 0 }) }
      else if (kind < lit + 0.1 && big > 1.4) { k.slab(at(0, 0, th + 0.05), u, v, n, pw * 0.8, ph * 0.8, 0.1, 0.12); const m = Math.min(8, Math.floor(h / 0.42)); for (let j = 0; j < m; j++) k.slab(at(0, ((j + 0.5) / m - 0.5) * ph * 0.76, th + 0.16), u, v, n, pw * 0.76, 0.17, 0.2, 0.9, u) }
      else if (kind < lit + 0.15 && big > 2.3) hatch(k, at(0, 0, th), n)
      else if (kind < lit + 0.25) { const d = 0.4 + R() * 1; k.slab(at(0, 0, th + d / 2), u, v, n, pw * (0.35 + R() * 0.35), ph * (0.35 + R() * 0.35), d, tone(), v); k.slab(at(pw * 0.3, -ph * 0.3, th + 0.15), u, v, n, 0.4, 0.4, 0.3, 0.95) }
      else if (kind < lit + 0.32) for (const e of [-0.22, 0, 0.22]) k.rod(at(-pw / 2, ph * e, th + 0.15), at(pw / 2, ph * e, th + 0.15), 0.14, pick(0.95, 0.6), 6)
      else if (kind < lit + 0.45) { k.slab(at(pw * 0.12, ph * 0.1, th + 0.06), u, v, n, pw * 0.55, ph * 0.6, 0.12, tone(), u) } // a patch on a patch
      if (R() < 0.3 && big > 1.6) for (const a of [-1, 1]) for (const b of [-1, 1]) k.slab(at(a * (pw / 2 - 0.22), b * (ph / 2 - 0.22), th + 0.03), u, v, n, 0.14, 0.14, 0.08, 0.3)
    }
    cut(0, 0, W, H, 0)
  }
  /** The same patchwork round a drum. open: [from, to] angles to leave bare. Angle 0 is up for a drum along x. */
  const drum = (k, a, b, r, o = {}) => {
    const { room = SHIP, lit = 0.14, size = 4, base = 0.5, bare = 0.06, seg = 32 } = o, ax = b.clone().sub(a), L = ax.length(); ax.divideScalar(L); const u = Math.abs(ax.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), w = ax.clone().cross(u); k.rod(a, b, r, base, seg)
    for (let x = 0; x < L - 0.4;) { let l = Math.min(L - x, size * (0.55 + R() * 0.8)); if (L - x - l < 1.2) l = L - x; const n = Math.max(4, Math.round((TAU * r) / (size * (0.8 + R() * 0.9)))), s0 = R() * TAU
      for (let j = 0; j < n; j++) { const a0 = s0 + (j / n) * TAU, da = TAU / n, th = 0.1 + R() * 0.25, kind = R(), g = 0.08 / r, mid = a0 + da / 2, rad = u.clone().multiplyScalar(Math.cos(mid)).addScaledVector(w, Math.sin(mid)), p = a.clone().addScaledVector(ax, x + l / 2).addScaledVector(rad, r + th); if (R() < bare) continue
        k.shell(a, ax, u, w, r, th, a0 + g, a0 + da - g, x + 0.08, x + l - 0.08, tone(), R() < 0.7 ? ax : ax.clone().cross(rad))
        if (kind < lit && l > 1.8) win(k, p, rad, 1.2, 1.2, room, { round: R() < 0.7 ? 1 : 0, up: ax }); else if (kind < lit + 0.06 && l > 2.4) hatch(k, p, rad); else if (kind < lit + 0.16) k.slab(p.clone().addScaledVector(rad, 0.3), ax, rad.clone().cross(ax), rad, l * 0.4, r * da * 0.4, 0.9, tone(), ax); else if (kind < lit + 0.24) for (const e of [-0.25, 0, 0.25]) k.slab(p.clone().addScaledVector(ax, e * l), ax, rad.clone().cross(ax), rad, 0.2, r * da * 0.7, 0.3, 0.92) }
      x += l }
  }
  const neck = (k, x, y0, y1, z, r = 4) => { const s = Math.sign(y1 - y0); drum(k, V(x, y0, z), V(x, y1, z), r, { lit: 0.2, size: 3 }); for (let j = 0; j < 3; j++) k.hoop(V(x, lerp(y0, y1, (j + 0.5) / 3), z), Y, r + 0.3, 0.3, 0.95, 24, 6); for (const a of [-1, 1]) { k.rod(V(x + a * 9, s * 4, z), V(x + a * 6.5, y1 + s, z + 4), 0.4, 0.9, 7); k.rod(V(x + a * 9, s * 4, z - 2), V(x + a * 11, y1 + s, z - 5), 0.32, 0.8, 7); k.cable([V(x + a * 4.5, s * 4, z + 3), V(x + a * 6, lerp(y0, y1, 0.4), z + 6), V(x + a * 5, y1 + s * 1.5, z + 6)], 0.2, 0.5, 8) } }
  const collar = (k, [, x, y, z], back = 3) => { const c = V(x, y, z - 1.5); k.spun([[13.3, -back], [13.3, -0.3], [12.9, 0]], c, Z, 0.7, 56); k.spun([[12.9, 0], [10.6, 0.1]], c, Z, 0.35, 56); for (let j = 0; j < 12; j++) { const a = ((j + 0.5) / 12) * TAU, q = V(Math.cos(a), Math.sin(a), 0); k.slab(c.clone().addScaledVector(q, 13.4).add(V(0, 0, -1.6)), q.clone().cross(Z).negate(), q, Z.clone(), 1.3, 0.9, 2.6, 0.95, Z) } }
  const dressBox = (k, c, w, h, d, room, gate, skip = '') => { // plates on all sides
    const o = { room }; quilt(k, V(c.x, c.y, c.z + d / 2), X, Y, Z, w - 1.6, h - 1.6, { ...o, hole: gate, size: 3.4 }); quilt(k, V(c.x, c.y, c.z - d / 2), X.clone().negate(), Y, Z.clone().negate(), w - 1.6, h - 1.6, { ...o, lit: 0.22, size: 5 })
    if (!skip.includes('r')) quilt(k, V(c.x + w / 2, c.y, c.z), Z.clone().negate(), Y, X, d - 1.6, h - 1.6, o); if (!skip.includes('l')) quilt(k, V(c.x - w / 2, c.y, c.z), Z, Y, X.clone().negate(), d - 1.6, h - 1.6, o)
    if (!skip.includes('t')) quilt(k, V(c.x, c.y + h / 2, c.z), X, Z.clone().negate(), Y, w - 1.6, d - 1.6, o); if (!skip.includes('b')) quilt(k, V(c.x, c.y - h / 2, c.z), X, Z, Y.clone().negate(), w - 1.6, d - 1.6, o)
  }

  // ── The spine: five lengths of five different ships ──
  let k = K()
  drum(k, V(-65, 0, 0), V(-40, 0, 0), 5, { size: 3.6, lit: 0.2 }); for (const x of [-64, -55.5, -47, -40]) k.hoop(V(x, 0, 0), X, 5.3, 0.45, 0.95, 40, 8)
  truss(k, V(-39.5, 0, 0), V(-16, 0, 0), 8, 6, 0.36); k.rod(V(-40, 0, 0), V(-15, 0, 0), 1.7, 0.7, 14); for (let j = 0; j < 3; j++) for (const [y, z] of [[2, 2.3], [-2, 2.3], [2, -2.3], [-2, -2.3]]) if ((j * 4 + y + z) % 5 > 1 || z > 0) k.ball(V(-35.5 + j * 7.6, y, z), 1.75, pick(0.95, 0.8, 0.6), 16, undefined, X)
  drum(k, V(-15.5, 0, 0), V(19, 0, 0), 5.8, { size: 5, lit: 0.18 }); for (const x of [-15.5, -4, 7.5, 19]) { k.hoop(V(x, 0, 0), X, 6, 0.55, 0.9, 40, 6); k.hoop(V(x + 0.9, 0, 0), X, 6, 0.2, 0.5, 40, 5) }
  truss(k, V(19.6, 0, 0), V(43, 0, 0), 7, 6, 0.34); for (const [y, z, r, t] of [[1.7, 3.1, 2.3, 0.95], [-2.4, 2.6, 1.8, 0.75], [1.9, -3, 2.1, 0.85], [-2.3, -2.7, 2, 0.95]]) { const a = 21 + R() * 1.5, b = 40 + R() * 1.5; k.rod(V(a, y, z), V(b, y, z), r, t, 20); k.ball(V(a, y, z), r, t, 18, V(0.6, 1, 1), X); k.ball(V(b, y, z), r, t, 18, V(0.6, 1, 1), X); for (let j = 0; j < 5; j++) k.hoop(V(lerp(a + 1, b - 1, j / 4), y, z), X, r + 0.08, 0.16, 0.4, 22, 5) }
  drum(k, V(43.5, 0, 0), V(64, 0, 0), 5.2, { size: 3.2, lit: 0.1 }); for (let x = 44; x < 64; x += 3.3) k.hoop(V(x, 0, 0), X, 5.45, 0.32, 0.92, 36, 6)
  // Pipes and cables that somebody added later, and later again.
  for (const [y, z, r, t, w] of [[-3.6, 5.4, 0.42, 0.95, 0], [-4.5, 4.8, 0.28, 0.6, 2], [4.9, 3.9, 0.3, 0.8, 5], [4.6, -4.6, 0.45, 0.9, 7], [-1.2, -6.7, 0.5, 0.75, 9]]) for (let x = -62, j = w; x < 60; j++) { const l = 7 + R() * 11, e = Math.min(62, x + l), o = (R() - 0.5) * 0.9; k.rod(V(x, y, z), V(e, y, z), r, t, 8); k.rod(V(e - 0.3, y, z), V(e + 0.3, y, z), r * 1.6, 0.95, 8); if (R() < 0.35) k.box(e, y + o * 0.3, z, 1.5, 1.1, 1.1, 0.7); x = e }
  for (const [a, b, y, z] of [[-60, -42, -5.5, 3], [-14, 4, -5.8, 4.2], [2, 17, 6, 2.6], [22, 42, -5.4, 3], [45, 62, 5.4, 3]]) { const m = 4; for (let j = 0; j < m; j++) { const p = V(lerp(a, b, j / m), y, z), q = V(lerp(a, b, (j + 1) / m), y, z); k.cable([p, mix(p, q, 0.5).add(V(0, Math.sign(y) * (0.6 + R() * 0.9), 0.5)), q], 0.16, 0.45, 6) } }
  rail(k, V(-52, 1, 5.1), V(-62, 1, 5.1), Z); rail(k, V(-14.5, 1.4, 5.8), V(18, 1.4, 5.8), Z); rail(k, V(45, 1, 5.3), V(63, 1, 5.3), Z); rail(k, V(-14, 6, -1.4), V(5, 6, -1.4), Y); ladder(k, V(-30, -6, 4.3), V(-30, 4.6, 4.3), Z); ladder(k, V(29, -4, 4.7), V(29, 5, 4.7), Z)
  // Aerials on top, between the first two rooms, and a spare tank slung below the last gap.
  truss(k, V(-31, 4, -3), V(-31, 22, -3), 2, 7, 0.16); for (const [y, l] of [[23, 5], [20, 7], [17, 4.4], [13.5, 6]]) k.rod(V(-31 - l / 2, y, -3), V(-31 + l / 2, y, -3), 0.13, 0.95, 5); k.rod(V(-31, 22, -3), V(-31, 33, -3), 0.14, 0.95, 5, 0.05); blink(V(-31, 33.3, -3), 1.1)
  k.rod(V(32, -9, -1), V(32, -21, -1), 3.6, 0.92, 26); k.ball(V(32, -9, -1), 3.6, 0.92, 22, V(1, 0.55, 1)); k.ball(V(32, -21, -1), 3.6, 0.92, 22, V(1, 0.55, 1)); for (const y of [-10, -15, -20]) k.hoop(V(32, y, -1), Y, 3.75, 0.22, 0.4, 28, 5); for (const a of [-1, 1]) { k.rod(V(32 + a * 3, -3, 1), V(32 + a * 3.4, -11, 0.6), 0.3, 0.9, 6); k.rod(V(32 + a * 3, -3, -3), V(32 + a * 3.4, -11, -2.4), 0.3, 0.9, 6) }
  k.cable([V(32, -22.8, -1), V(33, -27, 1), V(38, -27, 1), V(41, -24, 0)], 0.25, 0.6, 12)
  // Mast: the tallest thing they have put up. The dish on top is a separate piece, since it turns.
  k.chunk(V(11, 7, -4), 8, 4.4, 7, 0.8, 0.8); quilt(k, V(11, 7, -0.5), X, Y, Z, 6.6, 3.4, { size: 2.6, lit: 0.4 }); truss(k, V(11, 8, -4), V(11, 56, -4), 2.6, 14, 0.24, 0.95); k.rod(V(11, 8, -4), V(11, 57, -4), 0.4, 0.6, 8); k.rod(V(11, 55.5, -4), V(11, 57.5, -4), 2, 0.95, 16); ladder(k, V(11, 9, -2.7), V(11, 55, -2.7), Z); k.box(11, 40, -4, 5, 0.3, 5, 0.8); rail(k, V(8.5, 40.1, -1.5), V(13.5, 40.1, -1.5), Y); rail(k, V(8.5, 40.1, -6.5), V(13.5, 40.1, -6.5), Y)
  for (const [x, y, z] of [[2, 6, -6], [20, 5, -6], [11, 4, -9]]) k.rod(V(x, y, z), V(11, 34, -4), 0.12, 0.8, 5)
  // Drive for the radiator that hangs below.
  k.rod(V(-9.5, -5, -5), V(-9.5, -9, -5), 1.6, 0.9, 16); k.hoop(V(-9.5, -8.6, -5), Y, 1.8, 0.35, 0.95, 20, 6)
  yield; done(k)

  // ── Nose: a blunt faceted head, a window for every mood, and a grille like a row of teeth ──
  yield; k = K(); {
    const N = 12, P = [[5.4, -65], [6.8, -66.5], [8.1, -70], [8.3, -77], [7.2, -82], [4.9, -86], [2.3, -88]], at = (j, a) => V(P[j][1], P[j][0] * Math.cos(a) * 1.04, P[j][0] * Math.sin(a)), st = -Math.PI / N
    for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < N; i++) {
      const a0 = st + (i / N) * TAU, a1 = a0 + TAU / N, q = [at(j, a0), at(j, a1), at(j + 1, a1), at(j + 1, a0)], c = q.reduce((s, v) => s.add(v), V()).multiplyScalar(0.25), n = q[2].clone().sub(q[0]).cross(q[3].clone().sub(q[1])).normalize(); if (n.dot(V(c.x + 76, c.y, c.z)) < 0) n.negate()
      const face = (pts, t) => { const s = k.p.length / 3; for (const v of pts) { k.p.push(v.x, v.y, v.z); k.nn.push(n.x, n.y, n.z); k.t.push(t); k.d.push(1, 0.1, 0) } k.i.push(s, s + 1, s + 2, s, s + 2, s + 3) }; face(q, 0.45)
      const lid = q.map((v) => v.clone().lerp(c, 0.05).addScaledVector(n, 0.28)), up = Math.cos((a0 + a1) / 2), t = tone(); face(lid, t); for (let e = 0; e < 4; e++) face([q[e].clone().lerp(c, 0.05), q[(e + 1) % 4].clone().lerp(c, 0.05), lid[(e + 1) % 4], lid[e]], t * 0.8)
      const v = mix(q[2], q[3], 0.5).sub(mix(q[0], q[1], 0.5)), len = v.length(), wide = (q[0].distanceTo(q[1]) + q[2].distanceTo(q[3])) / 2, o = c.clone().addScaledVector(n, 0.28); v.normalize()
      if ((j === 3 || j === 4) && up > -0.3) win(k, o, n, wide * (j === 4 ? 0.56 : 0.66), len * 0.7, SHIP, { up: v, bars: j === 3 ? 1 : 0, frame: 0.98 }); else if (j === 2 && up > -0.6) { if (i % 2) win(k, o, n, 1.5, 1.5, SHIP, { round: 1 }); else k.slab(o.clone().addScaledVector(n, 0.1), v.clone().cross(n), v, n, wide * 0.55, len * 0.6, 0.25, tone(), v) } else if (j === 1 && R() < 0.5) win(k, o, n, 1.1, 1.1, SHIP, { round: 1 })
    }
    k.hoop(V(-88, 0, 0), X, 2.3, 0.35, 0.95, 24, 6); k.rod(V(-87.5, 0, 0), V(-88.4, 0, 0), 2.2, 0.3, 20); k.rod(V(-88, 0.4, 0), V(-97, 0.4, 0), 0.24, 0.95, 7, 0.08); k.rod(V(-88, -0.7, 0.8), V(-93, -0.7, 0.8), 0.16, 0.9, 6); blink(V(-97.2, 0.4, 0), 1)
    k.chunk(V(-77.5, -7.6, 0), 11, 4.6, 9.4, 1.1, 0.75, X); quilt(k, V(-77.5, -7.6, 4.7), X, Y, Z, 8.6, 2.6, { size: 2.6, lit: 0.05 }); quilt(k, V(-77.5, -7.6, -4.7), X.clone().negate(), Y, Z.clone().negate(), 8.6, 2.6, { size: 2.6, lit: 0.05 }); k.box(-83.1, -7.6, 0, 0.3, 3, 7.4, 0.05); for (let j = 0; j < 8; j++) k.box(-83.4, -7.6 + (j % 2) * 0.3, -3.3 + j * 0.94, 0.5, 2.9 - (j % 2) * 0.6, 0.42, 0.98)
    k.ball(V(-73, -10.6, 0), 1.7, 0.95, 18); k.rod(V(-73, -10.6, 0), V(-75.6, -11.6, 0.8), 0.8, 0.5, 12); k.rod(V(-74.9, -11.3, 0.6), V(-75.9, -11.7, 0.9), 1, 0.95, 12)
    for (const z of [-1, 1]) { k.chunk(V(-68.5, 4, z * 8.1), 3.4, 2.6, 2.4, 0.4, 0.9); for (const [x, y] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) k.rod(V(-68.5 + x * 1.5, 4 + y * 1.1, z * 8.3), V(-68.5 + x * 2.7, 4 + y * 2.3, z * 8.8), 0.35, 0.8, 10, 0.75) }
    k.rod(V(-70, 8, 1.5), V(-68, 15, 2), 0.1, 0.95, 5); k.rod(V(-70.8, 8, 1), V(-71.5, 17, 1), 0.1, 0.95, 5, 0.05); k.rod(V(-73, 8, -2), V(-73, 11, -2), 0.3, 0.9, 8); k.spun([[0.2, 0], [1.4, 0.35], [2.1, 1]], V(-73, 11, -2), V(-0.5, 0.8, 0.3).normalize(), 0.98, 20); rail(k, V(-76.8, 8.5, 1.7), V(-70.3, 8.3, 1.7), Y); blink(V(-71.5, 17.2, 1), 0.7)
    // 007, cut from spare plate.
    const seg = { 0: 'abcdef', 7: 'abc' }, on = { a: [0, 1, 1, 0], b: [0.5, 0.5, 0, 1], c: [0.5, -0.5, 0, 1], d: [0, -1, 1, 0], e: [-0.5, -0.5, 0, 1], f: [-0.5, 0.5, 0, 1] }; for (const s of [1, -1]) [0, 0, 7].forEach((d, i) => { for (const c of seg[d]) { const [x, y, h] = on[c]; k.box(-47.6 + s * (i - 1) * 2 + s * x * 1.1, 2.3 + y * 1.15, s * 5.48, h ? 1.35 : 0.3, h ? 0.3 : 1.2, 0.2, 0.04) } }); for (const s of [1, -1]) k.box(-47.6, 2.3, s * 5.15, 6.6, 3.7, 0.5, 0.98, X)
  } done(k)

  // ── 1. skill-smith: a packing shed made of shipping boxes, with the crane that carries the lure ──
  yield; k = K(); yield; { const g = DOORS[0], [, x, y, z] = g, c = V(x, y, z - 11.8); neck(k, x, 4, 7.5, 0); collar(k, g); k.chunk(c, 29, 28, 19.6, 0.9, 0.6, Y); dressBox(k, c, 29, 28, 19.6, 0, [0, 0], 'lr')
    for (const s of [-1, 1]) { for (let j = 0; j < 19; j++) k.box(x + s * 14.6, y, c.z - 9 + j, 0.6, 26, 0.5, j % 7 === 3 ? 0.55 : 0.95, Y); for (const yy of [-13.4, -4.6, 4.6, 13.4]) k.box(x + s * 14.8, y + yy, c.z, 0.8, 0.8, 19.4, 0.8, Z); for (const zz of [-6, 0, 5]) win(k, V(x + s * 14.95, y - 9 + (zz + 6) * 0.9, c.z + zz), V(s, 0, 0), 2, 1.4, 0, { up: Y }) }
    const crate = (p, w, h, d, t, a = 0) => { const u = V(Math.cos(a), 0, Math.sin(a)), n = V(-Math.sin(a), 0, Math.cos(a)); k.chunk(p, w, h, d, 0.16, t, Y, u, Y, n); for (const e of [-0.3, 0.3]) { k.slab(p.clone().addScaledVector(u, e * w), u, Y, n, 0.32, h + 0.16, d + 0.16, 0.3) } k.slab(p, u, Y, n, w + 0.1, 0.24, d + 0.1, 0.5) }
    let at = 0; for (const [px, py, pz, w, h, d] of [[-5, 2, 2, 6, 4, 6], [2.2, 1.7, 3, 6.6, 3.4, 5], [9, 2.3, 1, 5.4, 4.6, 6.6], [2, 2, -5, 8, 4, 5], [-2.6, 5.6, 1.6, 5.4, 3.2, 4.6], [3.4, 5, 1.8, 4.6, 3, 4], [9, 6, 1, 3.6, 2.8, 4], [0.6, 8.6, 1.6, 4, 2.6, 3.4]]) crate(V(x + px, y + 14.2 + py, c.z + pz), w, h, d, [0.95, 0.7, 0.85, 0.6][at++ % 4], (R() - 0.5) * 0.16)
    const [A, B, C] = JIB; k.rod(V(A.x, y + 13.8, A.z), V(A.x, y + 16.6, A.z), 3, 0.95, 22); k.hoop(V(A.x, y + 15.6, A.z), Y, 3, 0.35, 0.5, 24, 6); k.chunk(V(A.x, A.y + 4.6, A.z), 4.6, 4.4, 5, 0.6, 0.9); win(k, V(A.x - 2.3, A.y + 5, A.z), V(-1, 0, 0), 2.6, 2, 0, { up: Y, bars: 1 }); win(k, V(A.x, A.y + 5, A.z + 2.5), Z, 2.4, 2, 0, { up: Y, bars: 1 })
    truss(k, V(A.x - 0.6, A.y + 5.6, A.z), B, 2.2, 8, 0.26, 0.95); truss(k, B, C, 1.7, 8, 0.2, 0.95); k.rod(V(B.x, B.y, B.z - 1.8), V(B.x, B.y, B.z + 1.8), 1.7, 0.95, 18); k.rod(V(C.x, C.y, C.z - 1.3), V(C.x, C.y, C.z + 1.3), 1, 0.95, 14); const up = V(-66, 62, -2); k.rod(V(A.x + 1.5, A.y + 6.6, A.z), up, 0.2, 0.8, 6); k.rod(up, B, 0.2, 0.8, 6); k.rod(mix(A, B, 0.45), mix(B, C, 0.25), 0.34, 0.6, 8); k.rod(mix(A, B, 0.7), mix(B, C, 0.17), 0.2, 0.98, 8)
    for (const s of [-1, 1]) k.rod(V(C.x - 0.4, C.y, C.z + s * 0.5), V(C.x - 0.4, 28.6, C.z + s * 0.5), 0.13, 0.9, 5); k.chunk(V(C.x - 0.4, 28, C.z), 1.4, 1.8, 1.6, 0.3, 0.95); for (const s of [-1, 1]) for (const e of [-1, 1]) k.rod(V(C.x - 0.4, 27.4, C.z), V(C.x - 0.4 + s * 2.2, 24, C.z + e * 2.2), 0.1, 0.9, 4); crate(V(C.x - 0.4, 21.6, C.z), 5.2, 4.8, 5.2, 0.98)
    win(k, V(C.x - 0.4, 21.6, C.z + 2.7), Z, 2, 2, 0, { round: 1 }); win(k, V(C.x - 0.4, 21.6, C.z - 2.7), V(0, 0, -1), 2, 2, 0, { round: 1 }); win(k, V(C.x - 3.1, 21.6, C.z), V(-1, 0, 0), 2, 2, 0, { round: 1 }); blink(V(C.x, C.y + 1.6, C.z), 1.4, 0.7); blink(V(B.x, B.y + 2.3, B.z), 1.2); ladder(k, V(x + 9, y - 13, c.z - 9.9), V(x + 9, y + 13, c.z - 9.9), V(0, 0, -1))
  } yield; done(k)

  // ── 2. small-model: an observatory with a bead for every right answer ──
  yield; let beads; yield; k = K(); yield; { const g = DOORS[1], [, x, y, z] = g, c = V(x, -27, 0), r = 15.4, flat = z - 2; neck(k, x, -4, -13, -2, 4.5); collar(k, g, 6)
    { const s = new THREE.SphereGeometry(r, 56, 40), p = s.attributes.position, n = s.attributes.normal; for (let j = 0; j < p.count; j++) if (p.getZ(j) > flat - c.z) { p.setZ(j, flat - c.z); n.setXYZ(j, 0, 0, 1) } k.raw({ p: p.array, n: n.array, i: s.index.array }, new THREE.Matrix4().setPosition(c), 0.8, Y) }
    k.hoop(V(x, -27, flat), Z, Math.sqrt(r * r - flat * flat), 0.4, 0.95, 60, 8); const eq = V(0.25, 0.97, 0).normalize(); for (const [up, R1, q, t] of [[0, r + 0.1, 0.5, 0.9], [1.1, r - 0.05, 0.2, 0.5]]) { const e0 = across(eq), e1 = eq.clone().cross(e0), at = (j) => c.clone().addScaledVector(eq, up).addScaledVector(e0, Math.cos((j / 72) * TAU) * R1).addScaledVector(e1, Math.sin((j / 72) * TAU) * R1); for (let j = 0; j < 72; j++) { const a = at(j), b = at(j + 1); if (Math.max(a.z, b.z) < flat + 0.3) k.rod(a, b, q, t, 8) } } // stops short of the door
    // The slit, and the telescope that looks out of it.
    const look = V(-0.62, -0.72, 0.3).normalize(), side = look.clone().cross(Z).normalize(); for (let j = -5; j <= 5; j++) { const q = look.clone().applyAxisAngle(side, j * 0.09), t = side.clone().cross(q); for (const s of [-1, 1]) k.slab(c.clone().addScaledVector(q, r + 0.3).addScaledVector(side, s * 2.4), side, q.clone().cross(side), q, 0.6, 1.7, 1.5, 0.95); k.slab(c.clone().addScaledVector(q, r - 0.05), side, q.clone().cross(side), q, 4.4, 1.6, 0.4, 0.04) }
    const tip = c.clone().addScaledVector(look, r + 7); k.rod(c.clone().addScaledVector(look, r - 1), tip, 1.45, 0.95, 20); k.hoop(tip, look, 1.6, 0.28, 0.98, 24, 6); k.hoop(c.clone().addScaledVector(look, r + 3), look, 1.55, 0.25, 0.5, 24, 6); k.rod(tip, tip.clone().addScaledVector(look, 0.1), 1.3, 0.06, 18); k.rod(c.clone().addScaledVector(look, r).addScaledVector(side, 2), c.clone().addScaledVector(look, r + 5).addScaledVector(side, 2), 0.45, 0.8, 10)
    const list = []; for (let j = 0, N = 1900; j < N && list.length < 1319; j++) { const h = 1 - (2 * (j + 0.5)) / N, a = j * 2.399963, q = V(Math.cos(a) * Math.sqrt(1 - h * h), -h, Math.sin(a) * Math.sqrt(1 - h * h)), p = c.clone().addScaledVector(q, r), n = q.clone(); if (p.z > flat) { p.z = flat; n.set(0, 0, 1) } if (Math.hypot(p.x - x, p.y - y) < 13.8 && p.z > 0.5) continue; if (p.y > -15 && Math.hypot(p.x - x, p.z + 2) < 5.4) continue; if (Math.abs(q.dot(eq)) < 0.045) continue; if (Math.abs(q.dot(side)) < 0.2 && q.dot(look) > 0.84) continue; list.push([p, n]) }
    for (let j = 0; j < 9; j++) { const a = 3.6 + j * 0.44, n = V(Math.cos(a), 0.02, Math.sin(a) * 0.98).normalize(); if (n.z < 0.5) win(k, c.clone().addScaledVector(n, r - 0.05).add(V(0, 2.6, 0)), n, 1.4, 1.4, 1, { round: 1 }) }
    const geo = new THREE.SphereGeometry(1, 6, 2, 0, TAU, 0, Math.PI / 2), u = { uBead: { value: 0 } }; beads = new THREE.InstancedMesh(geo, shipInk({ tone: 1, uniforms: u, vertexHead: 'attribute float aAt; varying float vAt;', vertexBody: 'vAt = aAt;', fragmentHead: 'varying float vAt; uniform float uBead;', fragmentBody: `float lit = smoothstep(vAt, vAt + .06, uBead); outgoingLight += ${WARM} * lit * 1.6; inkLight += lit * .7;` }), list.length); const Q = new THREE.Quaternion(), S = V(), at = new Float32Array(list.length)
    list.forEach(([p, n], j) => { const s = 0.36 + 0.12 * rnd(j * 3.1); beads.setMatrixAt(j, M.compose(p, Q.setFromUnitVectors(Y, n), S.set(s, s, s))); at[j] = rnd(j * 7.7 + 2) < 0.9067 ? 0.9 * rnd(j * 1.9) : 2 }); geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 1)); beads.u = u; beads.computeBoundingSphere(); group.add(beads); blink(tip.clone().add(V(0, -2, 0)), 0.8)
  } yield; done(k)

  // ── 3. keywatch: an eight-sided strongroom of lockers, with its key up on the roof ──
  k = K(); { const g = DOORS[2], [, x, y, z] = g, r = 14.4, d = 20; neck(k, x, 4, 9.4, 0); collar(k, g); const back = V(x, y, z - 1.8 - d), front = V(x, y, z - 1.8), h = r * Math.tan(Math.PI / 8)
    const locker = (p, u, v, n, w, hh, open) => { const t = pick(0.98, 0.9, 0.78, 0.62), at = (a, b, c) => p.clone().addScaledVector(u, a * w).addScaledVector(v, b * hh).addScaledVector(n, c); if (open) { k.slab(at(0, 0, 0.05), u, v, n, w * 0.86, hh * 0.92, 0.1, 0.03); const o = u.clone().multiplyScalar(0.45).addScaledVector(n, 0.9).normalize(); k.slab(at(-0.43, 0, 0).addScaledVector(o, w * 0.43), o, v, o.clone().cross(v), w * 0.86, hh * 0.92, 0.16, t); return } k.slab(at(0, 0, 0.16), u, v, n, w * 0.88, hh * 0.94, 0.32, t, u); for (let j = 0; j < 3; j++) k.slab(at(0, 0.34 - j * 0.06, 0.36), u, v, n, w * 0.5, hh * 0.022, 0.12, 0.2); k.slab(at(0.29, -0.05, 0.42), u, v, n, w * 0.1, hh * 0.12, 0.3, 0.25); k.slab(at(0, 0.1, 0.36), u, v, n, w * 0.34, hh * 0.06, 0.08, 0.5) }
    const oct = Array.from({ length: 8 }, (_, j) => ((j + 0.5) / 8) * TAU), Rr = r / Math.cos(Math.PI / 8); for (let j = 0; j < 8; j++) { const a = (j / 8) * TAU, n = V(Math.cos(a), Math.sin(a), 0), u = V(-n.y, n.x, 0), mid = V(x, y, z - 1.8 - d / 2).addScaledVector(n, r); k.slab(mid.clone().addScaledVector(n, -1), u, Z.clone().negate(), n, h * 2, d, 2, 0.55, Z); for (const e of [front, back]) k.slab(V(e.x, e.y, e.z).addScaledVector(n, r), u, Z.clone().negate(), n, h * 2 + 0.6, 0.9, 1, 0.98, Z)
      if (j === 6) continue; for (let i = 0; i < 6; i++) for (let q = 0; q < 2; q++) { const w = 3, v = u.clone().negate(), p = mid.clone().addScaledVector(Z, (i - 2.5) * w).addScaledVector(v, (q - 0.5) * 5.7); if (R() < 0.12) win(k, p, n, 1.7, 1.7, 2, { round: 1 }); else locker(p, Z.clone().multiplyScalar(1), v.clone(), Z.clone().cross(v), w, 5.6, R() < 0.06) } }
    for (const [e, s] of [[front, 1], [back, -1]]) { const p = oct.map((a) => V(x + Math.cos(a) * (Rr - 0.6), y + Math.sin(a) * (Rr - 0.6), e.z)); for (let j = 0; j < 8; j++) { const at = k.p.length / 3, t = pick(0.95, 0.8, 0.65); for (const v of [V(x, y, e.z), p[j], p[(j + 1) % 8]]) { k.p.push(v.x, v.y, v.z); k.nn.push(0, 0, s); k.t.push(t); k.d.push(Math.cos(oct[j]), Math.sin(oct[j]), 0) } k.i.push(at, at + 1, at + 2) } }
    k.hoop(back, Z, 9, 0.7, 0.95, 48, 8); k.rod(back, V(x, y, back.z - 1.4), 7.6, 0.85, 40); k.rod(V(x, y, back.z - 1.3), V(x, y, back.z - 2.2), 1.4, 0.95, 18); for (let j = 0; j < 5; j++) { const a = (j / 5) * TAU, q = V(Math.cos(a) * 4, Math.sin(a) * 4, 0); k.rod(V(x, y, back.z - 2), V(x, y, back.z - 2).add(q), 0.28, 0.98, 8); k.ball(V(x, y, back.z - 2).add(q), 0.5, 0.95, 10) } for (let j = 0; j < 8; j++) { const a = oct[j]; win(k, V(x + Math.cos(a) * 11.6, y + Math.sin(a) * 11.6, back.z), V(0, 0, -1), 1.5, 1.5, 2, { round: 1 }) }
    const top = V(x, y + 18.6, 0); k.box(x, top.y, 0, 23, 8.6, 8, 0.5); k.box(x, top.y + 4.6, 0, 24, 0.7, 9, 0.98, X); k.box(x, top.y - 4.2, 0, 24, 0.8, 9.4, 0.9, X); for (const s of [1, -1]) for (let i = 0; i < 8; i++) { const p = V(x + (i - 3.5) * 2.85, top.y + 0.2, s * 4); if (i === 5 - (s < 0) * 3) { k.box(p.x, p.y, p.z, 2.5, 7.6, 0.2, 0.9); win(k, p.clone().add(V(0, 1.6, 0.1 * s)), V(0, 0, s), 1.6, 2.2, 2, { up: Y, bars: 1 }); win(k, p.clone().add(V(0, -1.8, 0.1 * s)), V(0, 0, s), 1.6, 1.6, 2, { up: Y }) } else locker(p, V(s, 0, 0), Y, V(0, 0, s), 2.85, 7.8, i === 2) }
    const ky = top.y + 5, kx = x - 4; k.rod(V(kx, ky, 0), V(kx, ky + 1.6, 0), 1.3, 0.95, 16); k.rod(V(kx, ky, 0), V(kx, ky + 11, 0), 0.62, 0.98, 12); k.hoop(V(kx, ky + 13.8, 0), Z, 3, 0.75, 0.98, 32, 10); k.hoop(V(kx, ky + 10.6, 0), Y, 0.8, 0.35, 0.8, 16, 6); for (const [yy, l] of [[2.6, 3.4], [4.2, 2.3], [5.8, 3.4]]) k.box(kx + l / 2, ky + yy, 0, l, 0.95, 0.8, 0.98, X); blink(V(kx, ky + 17.8, 0), 1.2, 0.35)
  } yield; done(k)

  // ── 4. superintelligence: a drum with a small stage under it, set for one brain and four agents. They come later, in dress() ──
  yield; k = K(); yield; { const g = DOORS[3], [, x, y, z] = g; neck(k, x, -4, -8, -2); collar(k, g, 4); drum(k, V(x, y, z - 21), V(x, y, z - 2), 13, { size: 4.4, lit: 0.2, room: 3, seg: 48 }); for (const zz of [-20.6, -14, -8]) k.hoop(V(x, y, z + zz), Z, 13.4, 0.5, 0.95, 60, 8)
    const b = V(x, y, z - 21); for (const [q, t] of [[12.4, 0.9], [9.5, 0.35], [8.6, 0.8], [4, 0.95]]) k.rod(b, V(x, y, b.z - (12.6 - q) * 0.16 - 0.1), q, t, 40); for (let j = 0; j < 10; j++) { const a = (j / 10) * TAU; win(k, V(x + Math.cos(a) * 11, y + Math.sin(a) * 11, b.z - 0.3), V(0, 0, -1), 1.2, 1.2, 3, { round: 1 }) }
    // The stage light, looking straight down.
    k.chunk(V(x, y - 14.4, 0), 9, 4.4, 9, 1, 0.75); quilt(k, V(x, y - 14.4, 4.5), X, Y, Z, 7, 2.6, { size: 2.4, room: 3, lit: 0.3 }); quilt(k, V(x, y - 14.4, -4.5), X.clone().negate(), Y, V(0, 0, -1), 7, 2.6, { size: 2.4, room: 3, lit: 0.3 })
    k.spun([[4.6, 0], [4.4, 0.5], [2.7, 2.2], [2.4, 3]], V(x, y - 19.4, 0), Y, 0.92, 36); k.spun([[2.2, 2.2], [4.3, 0.1]], V(x, y - 19.4, 0), Y, 0.3, 36); k.hoop(V(x, y - 19.4, 0), Y, 4.5, 0.22, 0.98, 40, 6); win(k, V(x, y - 17.4, 0), V(0, -1, 0), 3.6, 3.6, 3, { round: 1, frame: 0 })
    // The stage: a round deck with lights in its rim, ribs underneath, and two solid legs up to the drum at the back.
    k.spun([[STAGE.r - 0.8, 0], [0.1, 0]], V(x, STAGE.y, 0), Y, 1, 64); k.spun([[STAGE.r, -0.5], [STAGE.r - 0.8, 0]], V(x, STAGE.y, 0), Y, 0.8, 64); k.spun([[STAGE.r, -1.7], [STAGE.r, -0.5]], V(x, STAGE.y, 0), Y, 0.55, 64); k.spun([[0.1, -2.4], [STAGE.r - 1.4, -2.2], [STAGE.r, -1.7]], V(x, STAGE.y, 0), Y, 0.75, 64); k.hoop(V(x, STAGE.y - 1.8, 0), Y, STAGE.r, 0.32, 0.95, 64, 6); k.hoop(V(x, STAGE.y - 0.5, 0), Y, STAGE.r, 0.2, 0.98, 64, 6)
    for (let j = 0; j < 16; j++) { const a = ((j + 0.5) / 16) * TAU, n = V(Math.cos(a), 0, Math.sin(a)), at = (r, d) => V(x, STAGE.y + d, 0).addScaledVector(n, r); win(k, at(STAGE.r, -1.15), n, 1.5, 0.75, 3, { up: Y }); if (j % 2) { k.slab(at(7.6, -2.8), n, Y, n.clone().cross(Y), 9, 1.1, 0.5, 0.95, n); k.slab(at(7.4, -3.4), n, Y, n.clone().cross(Y), 8.4, 0.22, 1.1, 0.7, n) } }
    k.rod(V(x, STAGE.y - 2.2, 0), V(x, STAGE.y - 4.6, 0), 3.4, 0.9, 28, 2.4); k.hoop(V(x, STAGE.y - 2.7, 0), Y, 3.5, 0.3, 0.5, 30, 6); win(k, V(x, STAGE.y - 4.6, 0), V(0, -1, 0), 2.6, 2.6, 3, { round: 1 }); k.hoop(V(x, STAGE.y - 2.6, 0), Y, 8.4, 0.24, 0.6, 48, 5); blink(V(x, STAGE.y - 5.6, 0), 1, 0.4)
    for (const e of [-1, 1]) { const a = V(x + e * 9, STAGE.y, -8), c = V(x + e * 6.6, y - 10.6, -7); k.rod(a, c, 0.75, 0.9, 12); for (const q of [0.03, 0.5, 0.93]) k.hoop(mix(a, c, q), Y, 0.85, 0.26, q === 0.5 ? 0.5 : 0.95, 16, 6) }
    // A cup for the brain to rest in, and a mark on the deck for each agent. One of them works sitting down.
    k.spun([[4.6, 0], [4.5, 0.4], [2.6, 0.9], [2.1, 1.7], [2.8, 2.7], [4.9, 3.7]], V(x, STAGE.y, 0), Y, 0.85, 40); k.spun([[4.8, 3.7], [2.6, 2.8], [0.1, 2.4]], V(x, STAGE.y, 0), Y, 0.4, 40); k.hoop(V(x, STAGE.y + 3.7, 0), Y, 4.9, 0.26, 0.98, 44, 7); k.hoop(V(x, STAGE.y + 1.7, 0), Y, 2.15, 0.22, 0.5, 28, 6)
    for (const [, p, , up] of CREW) { k.rod(p.clone().setY(STAGE.y), p.clone().setY(STAGE.y + 0.22), 2.6, 0.62, 30); k.rod(p.clone().setY(STAGE.y + 0.2), p.clone().setY(STAGE.y + 0.3), 2.3, 1, 30); if (up) { const s = p.clone().add(V(0, 0, -0.4)); k.rod(s.clone().setY(STAGE.y + 0.3), s.clone().setY(p.y + 0.2), 0.7, 0.55, 14); k.rod(s.clone().setY(p.y - 0.25), s.clone().setY(p.y + 0.3), 1.35, 0.9, 22) } }
  } yield; done(k)

  // ── 5. no-heat: a flat with a radiator the size of a bus on its roof, stone cold ──
  yield; k = K(); yield; { const g = DOORS[4], [, x, y, z] = g, c = V(x, y, z - 11.8), top = y + 13.9; neck(k, x, 4, 8, 0); collar(k, g); k.chunk(c, 28.6, 27.6, 19.6, 0.7, 0.6, X); dressBox(k, c, 28.6, 27.6, 19.6, 4, [0, 0])
    // Nine sections of cast iron, each two fat pipes and the lumps that join them.
    const lo = top + 2.4, hi = top + 14.4, L = hi - lo, pipe = [[0.7, 0], [1.26, 0.6], [1.31, 1.5], [1, 2.4], [0.95, L / 2], [1, L - 2.4], [1.31, L - 1.5], [1.26, L - 0.6], [0.7, L]]
    for (let j = 0; j < 9; j++) { const px = x + (j - 4) * 2.62; for (const e of [-1, 1]) { k.spun(pipe, V(px, lo, e * 2.1), Y, 0.96, 16); for (const q of [0.3, 0.7]) k.hoop(V(px, lerp(lo, hi, q), e * 2.1), Y, 0.96, 0.13, 0.6, 12, 4) } for (const [yy, s] of [[hi - 0.5, 0.95], [lo + 0.6, 0.9]]) k.ball(V(px, yy, 0), 1.3, s, 16, V(1, 1, 2.6), Z); k.ball(V(px, (lo + hi) / 2, 0), 0.8, 0.7, 12, V(0.7, 1.4, 1.9), Z); if (j % 4 === 0) for (const e of [-1, 1]) { k.rod(V(px, lo + 0.8, e * 2.3), V(px, top + 0.6, e * 3), 0.85, 0.9, 12, 0.5); k.rod(V(px, top, e * 3.1), V(px, top + 0.7, e * 3.1), 1, 0.95, 14, 0.8) } }
    for (const yy of [lo + 1.3, hi - 1.3]) k.rod(V(x - 11.9, yy, 0), V(x + 11.9, yy, 0), 0.82, 0.55, 14)
    const vx = x + 14.6; k.rod(V(x + 11.6, lo + 1.3, 0), V(vx, lo + 1.3, 0), 0.62, 0.9, 12); k.ball(V(vx, lo + 1.3, 0), 1.05, 0.95, 16); k.rod(V(vx, y + 8, 0), V(vx, lo + 3.6, 0), 0.62, 0.9, 12); for (const yy of [y + 8.6, y + 12.6]) k.box(vx - 0.2, yy, 0, 1.6, 0.6, 2, 0.6); k.hoop(V(vx, lo + 4, 0), Y, 1.9, 0.3, 0.98, 26, 7); for (let j = 0; j < 4; j++) { const a = (j / 4) * TAU + 0.4, q = V(Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9); k.rod(V(vx, lo + 3.9, 0), V(vx, lo + 4, 0).add(q), 0.17, 0.95, 5) } k.rod(V(x - 11.8, hi - 1.3, 0), V(x - 13.4, hi - 1.3, 0), 0.4, 0.95, 10); k.box(x - 13.5, hi - 1.3, 0, 0.3, 1.1, 0.4, 0.95); blink(V(vx, lo + 5.4, 0), 1.1, 0.45)
    // The ice: a crust on every edge that faces up, and icicles off every edge that faces down.
    const spike = (p, l, r) => { const m = p.clone().add(V((R() - 0.5) * 0.1 * l, -l * 0.5, (R() - 0.5) * 0.1 * l)); k.rod(p, m, r, 1.7, 6, r * 0.6); k.rod(m, m.clone().add(V(0, -l * 0.5, 0)), r * 0.6, 1.7, 6, 0.02) }
    const row = (a, b, m, long, r = 0.34, most = () => 1e9) => { for (let j = 0; j <= m; j++) { const p = mix(a, b, (j + (R() - 0.5) * 0.5) / m), l = Math.min(most(p), long * (0.18 + 0.82 * R() ** 2.2)); if (l > 0.3) spike(p, l, r * (0.55 + 0.45 * Math.min(1, l / long + 0.3))) } }, crust = (a, b, m, r, s) => { for (let j = 0; j <= m; j++) k.ball(mix(a, b, j / m), r * (0.75 + R() * 0.5), 1.6, 8, s) }
    for (let j = 0; j < 14; j++) k.ball(V(x + (j / 13 - 0.5) * 22.4, hi + 0.35, (R() - 0.5) * 0.8), 1.5 + R() * 0.7, 1.65, 12, V(1.1, 0.42 + R() * 0.16, 1.5 + R() * 0.3))
    for (const e of [-1, 1]) { row(V(x - 11.2, hi - 0.9, e * 3.25), V(x + 11.2, hi - 0.9, e * 3.25), 26, 5.6, 0.36); row(V(x - 11.2, lo + 0.5, e * 2.6), V(x + 11.2, lo + 0.5, e * 2.6), 20, 2, 0.26) }
    const ring = (p) => Math.max(0.9, 13.6 - Math.sqrt(Math.max(0, 185 - (p.x - x) ** 2))), f = c.z + 10.3, h = c.z - 10.3; row(V(x - 14, top - 0.1, f), V(x + 14, top - 0.1, f), 30, 6.5, 0.4, ring); row(V(x - 14, top - 0.1, h), V(x + 14, top - 0.1, h), 24, 7, 0.42); for (const e of [-1, 1]) row(V(x + e * 14.8, top - 0.1, h), V(x + e * 14.8, top - 0.1, f), 17, 6, 0.4)
    const lip = V(1.5, 0.55, 1); for (const zz of [f - 0.4, h + 0.4]) crust(V(x - 13.8, top + 0.1, zz), V(x + 13.8, top + 0.1, zz), 17, 0.85, lip); for (const e of [-1, 1]) crust(V(x + e * 14.2, top + 0.1, h + 1.6), V(x + e * 14.2, top + 0.1, f - 1.6), 11, 0.85, V(1, 0.55, 1.5)); row(V(x + 12.2, lo + 0.8, 0), V(vx, lo + 0.8, 0), 4, 3, 0.26); crust(V(vx - 0.4, lo + 2.1, 0), V(vx + 0.4, lo + 2.1, 0), 2, 0.7, lip)
  } yield; done(k)

  // ── 6. hold: four crates slung on one line, one for each smaller thing, and an empty hook for the next ──
  yield; k = K(); yield; { const g = DOORS[5], [, x, y, z] = g, c = V(x, y, z - 11.4); neck(k, x, -4, -9, 0); collar(k, g); k.chunk(c, 26.8, 26.8, 19, 3.6, 0.7, Y); dressBox(k, c, 24, 24, 19, 5, [0, 0], 'rltb'); for (const [n, u, v] of [[V(1, 0, 0), V(0, 0, -1), Y], [V(-1, 0, 0), Z, Y], [Y, X, V(0, 0, -1)], [V(0, -1, 0), X, Z]]) quilt(k, c.clone().addScaledVector(n, 13.4), u, v, n, n.x ? 11 : 18, n.x ? 18 : 11, { room: 5, lit: 0.24, size: 3.6 })
    // The winch it all hangs from.
    for (const e of [-1, 1]) k.chunk(V(x + e * 3.6, y - 14.9, 0), 1.2, 3.6, 4.6, 0.4, 0.95); k.rod(V(x - 3.2, y - 15.5, 0), V(x + 3.2, y - 15.5, 0), 1.25, 0.6, 20); for (let j = 0; j < 9; j++) k.hoop(V(x + (j - 4) * 0.62, y - 15.5, 0), X, 1.3, 0.2, j % 2 ? 0.9 : 0.5, 20, 5); k.rod(V(x + 4, y - 15.5, 0), V(x + 5.6, y - 15.5, 0), 1, 0.85, 14)
    let from = V(x, y - 16.6, 0); const shackle = (p) => { k.hoop(p, Z, 0.62, 0.2, 0.98, 16, 6); k.rod(p.clone().add(V(0, 0.5, 0)), p.clone().add(V(0, 1.1, 0)), 0.34, 0.9, 8) }
    for (const { p, w, h, d, u, n, t } of CRATES) { const at = (a, b, q) => p.clone().addScaledVector(u, a * w).addScaledVector(n, q * d).add(V(0, b * h, 0)), eye = V(x, p.y + h / 2 + 1.75, 0); k.rod(eye, from, 0.2, 0.95, 6); shackle(eye); for (const a of [-1, 1]) for (const q of [-1, 1]) { const e = at(a * 0.44, 0.5, q * 0.44); k.rod(eye, e, 0.15, 0.95, 5); k.slab(e, u, Y, n, 0.7, 0.8, 0.7, 0.5) } // the sling
      k.chunk(p, w, h, d, 0.2, 0.4); for (const [o, s, len, deep] of [[n, u, w, d], [u, n, d, w]]) for (const e of [-1, 1]) { const m = Math.round(len / 1.75), f = o.clone().multiplyScalar(e), v = f.clone().cross(Y).negate(); for (let j = 0; j < m; j++) k.slab(p.clone().addScaledVector(f, deep / 2 + 0.08).addScaledVector(s, ((j + 0.5) / m - 0.5) * len), v, Y, f, len / m - 0.13, h - 0.2, 0.2 + R() * 0.12, t * (0.78 + R() * 0.24), Y); for (const b of [-1, 1]) k.slab(p.clone().addScaledVector(f, deep / 2 + 0.2).add(V(0, b * (h / 2 - 0.3), 0)), v, Y, f, len + 0.7, 0.75, 0.4, 0.98, s); for (const b of [-0.3, 0.3]) k.slab(p.clone().addScaledVector(f, deep / 2 + 0.3).addScaledVector(s, b * len), v, Y, f, 0.5, h + 0.1, 0.3, 0.3, s) } // boards, a frame, two straps
      k.slab(at(0, 0.5, 0), u, Y, n, w * 0.96, 0.24, d * 0.96, 0.85, u); k.slab(at(0, -0.5, 0), u, Y, n, w * 0.96, 0.24, d * 0.96, 0.7, u); for (const b of [-0.3, 0.3]) for (const e of [-1, 1]) k.slab(at(b, e * 0.52, 0), u, Y, n, 0.5, 0.26, d + 0.5, 0.3); for (const e of [-1, 1]) win(k, p.clone().addScaledVector(n, e * (d / 2 + 0.36)), n.clone().multiplyScalar(e), h * 0.46, h * 0.46, 5, { round: 1, frame: 0.98 }); from = V(x, p.y - h / 2, 0); k.rod(from, from.clone().add(V(0, -0.5, 0)), 0.5, 0.95, 10) }
    // The empty hook: a pulley block, then a fat curl of iron with a sharp end.
    const b = V(x, HOOK, 0); k.rod(from, b, 0.2, 0.95, 6); k.chunk(b, 2.8, 2.6, 1.7, 0.45, 0.95); k.rod(b.clone().add(V(0, 0, -1.05)), b.clone().add(V(0, 0, 1.05)), 0.8, 0.5, 18); k.rod(b.clone().add(V(0, -1.2, 0)), b.clone().add(V(0, -2.4, 0)), 0.42, 0.9, 12); const o = b.clone().add(V(0, -4.5, 0)), bend = Array.from({ length: 15 }, (_, j) => { const a = 1.57 - (j / 14) * 4.5, q = 2 + 0.12 * Math.sin(j); return [o.clone().add(V(Math.cos(a) * q, Math.sin(a) * q, 0)), 0.52 + 0.2 * Math.sin((j / 14) * 3) - (j > 11 ? (j - 11) * 0.16 : 0)] }); for (let j = 0; j < 14; j++) { k.rod(bend[j][0], bend[j + 1][0], bend[j][1], 0.98, 12, bend[j + 1][1]); k.ball(bend[j][0], bend[j][1], 0.98, 12) } blink(o.clone().add(V(0, -3.4, 0)), 1.2, 0.6)
  } yield; done(k)

  // ── Engines: one good one, and three that were going cheap ──
  yield; seed = 10055; yield; k = K(); yield; { k.spun([[5.4, 0], [8.2, 3.5], [8.6, 5]], V(64, 0, 0), X, 0.8, 24); drum(k, V(69, 0, 0), V(74, 0, 0), 8.2, { size: 4, lit: 0.05, seg: 36 }); k.hoop(V(69, 0, 0), X, 8.6, 0.5, 0.95, 44, 8); k.hoop(V(74, 0, 0), X, 8.5, 0.6, 0.95, 44, 8); k.rod(V(74, 0, 0), V(75, 0, 0), 8, 0.4, 36)
    for (const [a, r, t, x] of [[0.35, 4.8, 0.95, 66], [2.5, 4.2, 0.7, 67], [4.4, 5, 0.86, 66.5]]) { const p = V(x, Math.sin(a) * 9.4, Math.cos(a) * 9.4); k.ball(p, r, t, 28, undefined, X); k.hoop(p, X, r + 0.05, 0.25, 0.4, 36, 6); k.hoop(p, V(0, Math.cos(a), -Math.sin(a)), r + 0.05, 0.25, 0.5, 36, 6); for (const e of [-1, 1]) k.rod(p.clone().add(V(e * r * 0.7, 0, 0)), V(x + e * 4, p.y * 0.55, p.z * 0.55), 0.35, 0.9, 7); k.cable([p.clone().add(V(r * 0.9, 0, 0)), V(x + r + 2.6, p.y * 0.95, p.z * 0.95), V(75, p.y * 0.6, p.z * 0.6)], 0.4, 0.8, 9) }
    const bell = (y, z, r, L, x0 = 75, t = 0.85) => { const f = [[0.34, 0], [0.24, 0.16], [0.3, 0.28], [0.52, 0.5], [0.74, 0.72], [0.9, 0.88], [1, 1]].map(([a, h]) => [a * r, h * L]), o = V(x0, y, z); k.spun(f, o, X, t, 40); k.spun(f.map(([a, h]) => [a * 0.94, h]).reverse(), o, X, 0.3, 40); k.hoop(V(x0 + L, y, z), X, r, 0.1 + r * 0.035, 0.98, 44, 7); for (let j = 2; j < 6; j++) k.hoop(V(x0 + f[j][1], y, z), X, f[j][0] + 0.06, 0.05 + r * 0.022, j % 2 ? 0.95 : 0.55, 40, 6); k.rod(V(x0 - 1.4, y, z), V(x0 + 0.6, y, z), r * 0.5, 0.7, 18); k.rod(V(x0 + L * 0.2, y, z), V(x0 + L * 0.24, y, z), r * 0.24, 0.95, 16); for (let j = 0; j < 5; j++) { const a = (j / 5) * TAU + 0.3, q = (s) => V(0, Math.cos(a) * s, Math.sin(a) * s); k.cable([V(x0 - 0.5, y, z).add(q(r * 0.55)), V(x0 + L * 0.2, y, z).add(q(r * 0.62)), V(x0 + L * 0.5, y, z).add(q(r * 0.56))], 0.08 + r * 0.025, 0.7, 6) } }
    bell(0, 0, 7.4, 17, 75, 0.95); bell(8.8, 4.6, 3.7, 9, 74, 0.8); bell(-8.6, 5, 3.4, 11, 73, 0.65); bell(2, -10.4, 4, 9.5, 74, 0.9); bell(-9, -4.6, 2.4, 6, 74, 0.98); blink(V(75, 9.6, -3), 1); k.box(71, 8.6, -3, 6, 1.4, 3, 0.7)
    truss(k, V(62, 5, -5), V(64.5, 11, -5), 3, 2, 0.3); truss(k, V(71, -7, -5), V(73.8, -10, -5), 3, 1, 0.3)
  } yield; done(k)

  // ── Tail fins and the long panel on the far side ──
  yield; k = K(); { const fin = ({ a, b, u, v, n, w }, rows, start, gone, old) => { const L = a.distanceTo(b), at = (s, t, q = 0) => a.clone().addScaledVector(u, s).addScaledVector(v, t).addScaledVector(n, q); truss(k, a, b, 1.5, Math.round(L / 3.4), 0.2, 0.95); const l = (L - start) / rows
      for (let j = 0; j < rows; j++) for (const s of [-1, 1]) { const id = j * 2 + (s > 0), pw = w - 1.4, c = at(start + l * (j + 0.5), s * (1.2 + pw / 2)), odd = R(); k.rod(at(start + l * (j + 0.5), 0), at(start + l * (j + 0.5), s * 1.4), 0.3, 0.95, 6); if (gone.includes(id)) { for (const e of [-1, 1]) k.rod(at(start + l * (j + 0.5 + e * 0.44), s * 1), at(start + l * (j + 0.5 + e * 0.44), s * (1.2 + pw)), 0.14, 0.95, 5); k.rod(at(start + l * (j + 0.06), s * 1.2), at(start + l * (j + 0.94), s * (1.2 + pw)), 0.1, 0.8, 4); continue }
        const tilt = (odd - 0.5) * 0.14, nn = n.clone().applyAxisAngle(u, tilt), vv = nn.clone().cross(u); k.slab(c, u, vv, nn, l * 0.94, pw, 0.24, odd > 0.8 ? 0.7 : 0.98, u); const A = old ? 3 : 4, B = old ? 2 : 3; for (const f of [1, -1]) for (let p = 0; p < A; p++) for (let q = 0; q < B; q++) k.slab(c.clone().addScaledVector(u, ((p + 0.5) / A - 0.5) * l * 0.88).addScaledVector(vv, ((q + 0.5) / B - 0.5) * pw * 0.94).addScaledVector(nn, f * 0.16), u, vv, nn, (l * 0.88) / A - 0.22, (pw * 0.94) / B - 0.22, 0.14, R() < 0.06 ? 0.85 : odd > 0.8 ? 0.5 : 0.3 + R() * 0.1, u) } k.ball(b, 0.9, 0.95, 14); blink(b.clone().addScaledVector(u, 1.2), 1.4, 0.4) }
    fin(FIN_UP, 7, 5, [11], 0); fin(FIN_LOW, 5, 5, [4, 9], 1); fin(FIN_BACK, 6, 4, [3], 0)
    // Rigging, with a string of bulbs that wake like the windows do.
    const line = (a, b, sag, n, lit = 1) => { const m = mix(a, b, 0.5).add(V(0, -sag, 0)), c = new THREE.QuadraticBezierCurve3(a, m.clone().multiplyScalar(2).sub(mix(a, b, 0.5)), b), P = c.getPoints(24); for (let j = 0; j < 24; j++) k.rod(P[j], P[j + 1], 0.12, 0.95, 4); if (lit) for (let j = 1; j < n; j++) { const p = c.getPoint(j / n); let room = 0, best = 1e9; DOORS.forEach((d, i) => { const e = Math.hypot(d[1] - p.x, d[2] - p.y); if (e < best) { best = e; room = i } }); k.rod(p, p.clone().add(V(0, -0.6, 0)), 0.16, 0.6, 6); wins.push({ p: p.clone().add(V(0, -1, 0)), u: X, v: Y, n: Z, w: 0.95, h: 0.95, room, round: 1, bulb: 1 }) } }
    line(V(11, 55, -4), JIB[1], 5, 26); line(V(11, 55, -4), FIN_UP.b, 7, 26); line(V(53, HOOK, 0), FIN_LOW.b, 3, 12); line(V(-9.5, -8, -5), V(-37, -40, 2), 0, 1, 0); line(V(11, 40, -6), V(-13, 4, -57), 6, 16); line(JIB[1], V(-73, 8, -2), 0, 1, 0)
  } yield; done(k)

  // ── Moving parts: the dish and the radiator ──
  yield; const local = shipInk({ vertexHead: HEAD, vertexBody: BODY, fragmentHead: FRAG, fragmentBody: 'inkToneV = vTone;' }), dish = new THREE.Group(), cool = new THREE.Group(); group.add(dish, cool)
  k = K(); { const f = V(0, 0.5, 0.87).normalize(), R1 = 9.6, bowl = Array.from({ length: 9 }, (_, j) => [Math.max(0.05, (j / 8) * R1), (j / 8) ** 2 * 3.4]), o = V(0, 6.6, 0).addScaledVector(f, 1.2), rim = o.clone().addScaledVector(f, 3.4), tip = o.clone().addScaledVector(f, 9); k.spun(bowl.map(([r, h]) => [r, h]), o, f, 0.7, 44); k.spun(bowl.map(([r, h]) => [r, h + 0.14]).reverse(), o, f, 0.98, 44); k.hoop(rim, f, R1, 0.26, 0.98, 60, 7); k.hoop(o.clone().addScaledVector(f, 1), f, R1 * 0.52, 0.12, 0.4, 40, 5)
    const s = across(f); for (let j = 0; j < 12; j++) { const q = s.clone().applyAxisAngle(f, (j / 12) * TAU); k.rod(o.clone().addScaledVector(f, -0.6).addScaledVector(q, 1.5), rim.clone().addScaledVector(q, R1 - 0.2).addScaledVector(f, -0.3), 0.13, 0.9, 5); k.rod(o.clone().addScaledVector(f, 0.3), rim.clone().addScaledVector(q, R1).addScaledVector(f, 0.02), 0.05, 0.4, 4); if (j % 4 === 0) k.rod(o.clone().addScaledVector(f, 2.2).addScaledVector(q, 7.4), tip, 0.13, 0.95, 5) } k.rod(tip.clone().addScaledVector(f, -1), tip.clone().addScaledVector(f, 0.8), 0.8, 0.95, 14, 0.5); k.rod(V(0, 0, 0), V(0, 3, 0), 1.3, 0.9, 14); k.rod(V(0, 2.6, 0), o, 1, 0.8, 12); k.rod(V(-2.2, 4, 0), V(2.2, 4, 0), 0.9, 0.95, 14); k.box(0, 3.6, -2.2, 2.4, 1.8, 3.2, 0.7) } dish.add(k.mesh(local, false)); dish.position.set(11, 57.4, -4)
  k = K(); { k.rod(V(0, 0, 0), V(0, -30, 0), 0.5, 0.95, 10); for (const s of [-1, 1]) { for (let j = 0; j < 5; j++) if (!(s > 0 && j === 3)) { const y = -3.4 - j * 5.6; k.box(s * 2.7, y, 0, 3.9, 5, 0.3, 0.98, X); for (let i = 0; i < 6; i++) k.box(s * 2.7, y - 2 + i * 0.8, 0, 3.6, 0.2, 0.7, 0.55, X); k.rod(V(0, y, 0), V(s * 1, y, 0), 0.24, 0.8, 6) } k.rod(V(s * 4.75, -0.6, 0), V(s * 4.75, -29, 0), 0.2, 0.9, 7) } k.rod(V(-4.75, -29, 0), V(4.75, -29, 0), 0.2, 0.9, 7); k.rod(V(-4.75, -0.6, 0), V(4.75, -0.6, 0), 0.2, 0.9, 7) } cool.add(k.mesh(local, false)); cool.position.set(-9.5, -9, -5)

  // ── Doors. The ring and its turning blocks are baked down to one mesh each ──
  yield; const gates = DOORS.map(([id, x, y, z]) => {
    const gate = makeGate(2), glow = { value: 0 }, mat = shipInk({ vertexHead: HEAD, vertexBody: BODY, uniforms: { uLit: glow }, fragmentHead: FRAG + 'uniform float uLit;', fragmentBody: `inkToneV = vTone; outgoingLight += ${WARM} * uLit * .45; inkLight += uLit * .2;` })
    const bake = (o, but) => { const q = new Kit(), old = o.children.filter((c) => c.isMesh && c !== but); for (const c of old) { c.updateMatrix(); const g = c.geometry, u = c.material.userData.u; q.raw({ p: g.attributes.position.array, n: g.attributes.normal.array, i: g.index.array }, c.matrix, u.uTone.value, Z); o.remove(c); g.dispose(); c.material.dispose() } o.add(q.mesh(mat, false)) }
    bake(gate.group, gate.pane); bake(gate.spin); gate.id = id; gate.lit = glow; gate.group.position.set(x, y, z); group.add(gate.group); return gate
  })

  // ── Windows: one mesh for the glass, one for the glow round the lit ones ──
  yield; const N = wins.length, quad = new THREE.PlaneGeometry(1, 1), mk = () => { const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.instanceCount = N; return g }, attr = (n, f) => { const a = new Float32Array(N * n); wins.forEach((w, j) => a.set(f(w, j), j * n)); return new THREE.InstancedBufferAttribute(a, n) }
  const aP = attr(3, (w) => w.p.toArray()), aU = attr(3, (w) => w.u.clone().multiplyScalar(w.w).toArray()), aV = attr(3, (w) => w.v.clone().multiplyScalar(w.h).toArray()), aK = attr(4, (w, j) => [w.round ? 1 : 0, w.bars || 0, rnd(j * 5.3), w.bulb ? 1 : 0]), aOn = attr(1, () => [0]); aOn.setUsage(THREE.DynamicDrawUsage)
  const lampC = new THREE.Color(LAMP), sphere = new THREE.Sphere(V(), 130), glassG = mk(), haloG = mk(); for (const g of [glassG, haloG]) { g.setAttribute('aP', aP); g.setAttribute('aU', aU); g.setAttribute('aV', aV); g.setAttribute('aK', aK); g.setAttribute('aOn', aOn); g.boundingSphere = sphere }
  const glass = new THREE.Mesh(glassG, new THREE.ShaderMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, uniforms: { uLamp: { value: lampC } }, vertexShader: `attribute vec3 aP, aU, aV; attribute vec4 aK; attribute float aOn; varying vec2 v, vS; varying vec4 vK; varying float vOn;
void main(){ v = position.xy * 2.; vK = aK; vOn = aOn; vS = vec2(length(aU), length(aV)); vec4 q = modelViewMatrix * vec4(aP, 1.); q.xyz += aK.w > .5 ? vec3(position.xy * vS, 0.) : (modelViewMatrix * vec4(aU * position.x + aV * position.y, 0.)).xyz; gl_Position = projectionMatrix * q; }`,
    fragmentShader: `uniform vec3 uLamp; varying vec2 v, vS; varying vec4 vK; varying float vOn; void main(){ float r = length(v), s = (v.x * vS.x + v.y * vS.y) * .7 + vK.z * 2.; if (vK.x > .5 && r > 1.) discard;
  float shine = step(.52, fract(s * .55)) * step(fract(s * .55), .74), bar = vK.y > .5 ? step(min(abs(v.x) * vS.x, abs(v.y + .1) * vS.y), .09) : 0.; vec3 off = vec3(mix(.006 + .1 * step(.72, vK.z), .34, shine)); if (vK.w > .5) off = vec3(.3);
  vec3 on = mix(uLamp * vec3(1.1, .95, .8), vec3(1.25, .86, .48), smoothstep(.9, .1, r)) * (.82 + .3 * vK.z); vec3 c = mix(off, on, smoothstep(0., 1., vOn)); gl_FragColor = vec4(c * (1. - .95 * bar), 1.); }` }))
  const halo = new THREE.Mesh(haloG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uLamp: { value: lampC } }, vertexShader: `attribute vec3 aP, aU, aV; attribute vec4 aK; attribute float aOn; varying vec2 v; varying float vA; void main(){ v = position.xy * 2.; vec4 q = modelViewMatrix * vec4(aP, 1.); float far = -q.z, s = (length(aU) + length(aV)) * (1.7 + far * .004); vA = aOn * mix(.12, .5, smoothstep(20., 260., far)) * (aK.w > .5 ? .3 : 1.) / (1. + .12 * dot(aU, aU)); q.xyz *= 1. - min(.02, .8 / max(far, 1.)); q.xy += position.xy * s; gl_Position = aOn < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * q; }`, fragmentShader: 'uniform vec3 uLamp; varying vec2 v; varying float vA; void main(){ float a = max(1. - length(v), 0.); gl_FragColor = vec4(uLamp * a * a * a * vA, 1.); }' })); halo.renderOrder = 3; group.add(glass, halo)

  // ── Marker lights. White: the only warm light out here is the visitor's ──
  const bg = new THREE.BufferGeometry().setFromPoints(blinks.map((b) => b.p)), uB = { uT: { value: 0 }, uPix: pixU.uPix }; bg.setAttribute('aB', new THREE.Float32BufferAttribute(blinks.flatMap((b) => [b.size, b.rate, b.at]), 3))
  const spots = new THREE.Points(bg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: uB, vertexShader: 'attribute vec3 aB; uniform float uT, uPix; varying float vA; void main(){ float f = fract(uT * aB.y + aB.z); vA = .12 + .88 * smoothstep(0., .04, f) * smoothstep(.3, .12, f); vec4 q = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; gl_PointSize = clamp(projectionMatrix[1][1] * 1100. * uPix * aB.x / max(-q.z, 1.), 9. * uPix, 60. * uPix) * (.6 + .4 * vA); }', fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2., a = smoothstep(.34, .2, d) + .3 * pow(max(1. - d, 0.), 2.); gl_FragColor = vec4(vec3(a * vA), 1.); }' })); spots.renderOrder = 4; group.add(spots)

  // ── Life ──
  const on = aOn.array, age = new Float32Array(6), wait = wins.map((w, j) => (w.room < 6 ? Math.hypot(w.p.x - DOORS[w.room][1], w.p.y - DOORS[w.room][2]) * 0.035 + rnd(j * 2.7) * 0.9 : 1 + Math.floor(rnd(j * 9.1) * 6))), px = wins.map((w) => w.p.x), py = wins.map((w) => w.p.y), pz = wins.map((w) => w.p.z)
  let crew = null // the brain and the agents, once they are here
  function update(t, dt, you, visited) {
    if (crew && you) crew.geometry = you.distanceTo(STAGE.brain) > 150 ? crew.far : crew.near
    dish.rotation.y = 0.5 + t * 0.11; cool.rotation.y = 0.45 + t * 0.07; uB.uT.value = t; let n = 0
    for (let j = 0; j < 6; j++) { const been = !!visited?.has(DOORS[j][0]); n += been; age[j] = been ? age[j] + dt : 0; const l = ss(0, 1.6, age[j]) * (0.94 + 0.06 * Math.sin(t * 2.1 + j * 2)); lamps.value[j].w = l; gates[j].lit.value = l } any.value = n; beads.u.uBead.value = clamp(age[1] / 5) * 1.0
    let moved = false; const slow = 1 - Math.exp(-dt * 1.1), fast = 1 - Math.exp(-dt * 5)
    for (let j = 0; j < N; j++) { const r = wins[j].room; let want = r < 6 ? (age[r] > wait[j] ? 1 : 0) : n >= wait[j] ? 1 : 0; if (!want && you) { const dx = px[j] - you.x, dy = py[j] - you.y, dz = pz[j] - you.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 < 900) want = 1 - ss(12, 30, Math.sqrt(d2)) } const o = on[j]; if (Math.abs(want - o) > 0.002) { on[j] = o + (want - o) * (want > o ? fast : slow); moved = true } else on[j] = want } if (moved) aOn.needsUpdate = true
  }
  // Solid parts. In front of a door's mouth nothing pushes at all; the push comes back over the last few metres of the rim.
  const way = V()
  function push(p, radius = 2) {
    let r = radius; for (const [, x, y, z] of DOORS) if (p.z > z - 7 && p.z < z + 70) { const q = Math.hypot(p.x - x, p.y - y); if (q < 10.4 && p.z > z - 2.5) return p; if (q < 14.5) r = Math.min(r, lerp(lerp(-1.4, radius, ss(10.4, 14.5, q)), radius, 1 - ss(-7, -1, p.z - z))) }
    for (let pass = 0; pass < 2; pass++) for (const s of SOLID) { const d = outside(s, p.x, p.y, p.z, way); if (d < r) p.addScaledVector(way, r - d) } return p
  }
  /** Called once, when the sculptures have been unpacked: sets the brain in its cup and the four agents round it, all as one mesh. */
  function dress(sculpt) {
    const Q = new THREE.Quaternion(), put = (id, p, turn, size) => ({ g: sculpt[id], m: new THREE.Matrix4().compose(p, Q.setFromAxisAngle(Y, turn), V(size, size, size)), c: Math.cos(turn), s: Math.sin(turn), brain: id === 'brain2' }), parts = [put('brain2', STAGE.brain, -0.62, 7), ...CREW.map(([id, p, turn]) => put(id, p, turn, STAGE.size))]
    let nv = 0, ni = 0; for (const { g } of parts) { nv += g.t.length; ni += g.i.length } const p = new Float32Array(nv * 3), n = new Float32Array(nv * 3), t = new Float32Array(nv), d = new Float32Array(nv * 3), idx = new Uint32Array(ni); let v = 0, i = 0
    for (const { g, m, c, s, brain } of parts) { const e = m.elements; for (let j = 0; j < g.i.length; j++) idx[i++] = g.i[j] + v
      for (let j = 0; j < g.t.length; j++, v++) { const a = j * 3, b = v * 3, x = g.p[a], y = g.p[a + 1], z = g.p[a + 2]; p[b] = e[0] * x + e[8] * z + e[12]; p[b + 1] = e[5] * y + e[13]; p[b + 2] = e[2] * x + e[10] * z + e[14]; n[b] = c * g.n[a] + s * g.n[a + 2]; n[b + 1] = g.n[a + 1]; n[b + 2] = c * g.n[a + 2] - s * g.n[a]; t[v] = brain ? 0.12 + g.t[j] : g.t[j]; d[b + 1] = 1 } }
    // From far off, points closer together than 0.45 count as one. Same points, a fifth of the triangles.
    const near = new THREE.BufferGeometry(), far = new THREE.BufferGeometry(); near.setAttribute('position', new THREE.BufferAttribute(p, 3)); near.computeBoundingBox(); near.computeBoundingSphere(); const cell = 0.45, { min: lo, max } = near.boundingBox, W = Math.ceil((max.x - lo.x) / cell) + 1, H = Math.ceil((max.y - lo.y) / cell) + 1, first = new Int32Array(W * H * (Math.ceil((max.z - lo.z) / cell) + 1)).fill(-1), as = new Uint32Array(nv), few = []
    for (let j = 0; j < nv; j++) { const at = (((p[j * 3] - lo.x) / cell) | 0) + W * ((((p[j * 3 + 1] - lo.y) / cell) | 0) + H * (((p[j * 3 + 2] - lo.z) / cell) | 0)); as[j] = first[at] < 0 ? (first[at] = j) : first[at] }
    for (let j = 0; j < ni; j += 3) { const a = as[idx[j]], b = as[idx[j + 1]], c = as[idx[j + 2]]; if (a !== b && b !== c && c !== a) few.push(a, b, c) }
    for (const [name, a, k] of [['position', p, 3], ['normal', n, 3], ['aTone', t, 1], ['aDir', d, 3]]) { const at = new THREE.BufferAttribute(a, k); near.setAttribute(name, at); far.setAttribute(name, at) } near.setIndex(new THREE.BufferAttribute(idx, 1)); far.setIndex(new THREE.BufferAttribute(new Uint32Array(few), 1)); far.boundingSphere = near.boundingSphere
    crew = new THREE.Mesh(near, hull); crew.near = near; crew.far = far; group.add(crew)
    const long = V(Math.cos(0.62), 0, Math.sin(0.62)).multiplyScalar(2.6); SOLID.push(cap(STAGE.brain.clone().sub(long), STAGE.brain.clone().add(long), 7.1)); for (const [, q, , up] of CREW) SOLID.push(cap(q.clone().add(V(0, up ? 0 : 1.6, 0)), q.clone().add(V(0, up ? 4 : 5, 0)), 1.7))
  }
  ship.gates.push(...gates); return Object.assign(ship, { update, push, dress, solid: SOLID })
}

// ───────────────────────────── Demo ─────────────────────────────
// node dev/shot.mjs src/ship.js /tmp/x 2.5 --set=view=arrive      view: arrive, close, nose, engines, gate (g=0..5), far, visited, back, free (x, y, z, lx, ly, lz)

export function demo({ scene, camera, view, renderer, params }) {
  const which = params.view || 'arrive', num = (k, d) => (params[k] === undefined ? d : +params[k]), t0 = performance.now(), ship = makeShip(); console.info('ship built in', Math.round(performance.now() - t0), 'ms'); scene.add(ship.group); if (params.bare === undefined) sculptures().then((s) => { const t = performance.now(); ship.dress(s); console.info('dressed in', (performance.now() - t).toFixed(1), 'ms') })
  const key = new THREE.DirectionalLight(0xffffff, 3.1), fill = new THREE.DirectionalLight(0xffffff, 1); key.position.set(-0.5, 0.8, 0.6); fill.position.set(0.8, -0.2, 0.5); const you = visitorLight({ size: num('size', 9), power: num('power', 500) }); scene.add(key, fill, new THREE.AmbientLight(0xffffff, 0.35), you, starPoints(1500, 5000, 1.3, 3))
  const hole = params.hole === '0' ? null : makeHole(renderer); if (hole) hole.centre.set(num('hx', 0), num('hy', 120), -(num('hr', 34) * hole.scale)); const g = ship.gates[num('g', 2)].group.position
  const S = { arrive: [[0, 60, 330], [0, 0, 0], [-60, -30, 120]], visited: [[0, 60, 330], [0, 0, 0], [0, 40, 260]], far: [[0, 120, 690], [0, 0, 0], [0, 60, 500]], close: [[-20, 9, 28], [-52, 8, 2], [-38, 8, 13]], nose: [[-118, 14, 44], [-80, 5, 0], [-92, 6, 14]], engines: [[122, 16, 48], [76, 0, 0], [95, 12, 16]], gate: [[g.x, g.y, g.z + 40], [g.x, g.y, g.z], [g.x + 6, g.y - 5, g.z + 14]], back: [[70, 70, -190], [0, 0, 0], [10, 20, -40]], free: [[num('x', 0), num('y', 0), num('z', 100)], [num('lx', 0), num('ly', 0), num('lz', 0)], [num('ux', 0), num('uy', 0), num('uz', 30)]] }[which]
  camera.fov = 46; camera.near = 0.5; camera.far = 9000; camera.updateProjectionMatrix(); camera.position.set(...S[0]); camera.lookAt(V(...S[1])); you.position.set(...S[2]); const been = new Set(which === 'visited' ? DOORS.map((d) => d[0]) : (params.been || '').split('+').filter(Boolean)); if (params.log) window.ship = ship
  return { update(t, dt) { renderer.info.reset(); if (hole) hole.u.uTime.value = t; for (const q of ship.gates) { q.spin.rotation.z += dt * 0.12; q.u.uT.value = t } ship.update(t, dt, you.position, been) }, render: () => view.render(scene, camera, hole ? (r) => hole.draw(r, camera) : undefined) }
}
