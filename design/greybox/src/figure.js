// Kartik: a man in a hoodie who turns into an astronaut. We mostly see his back, never his face.
// Two skinned skins (clothes, suit) share one skeleton, so he costs four draw calls. Folds are modelled, and the crease of every fold is also inked by the shader.
import * as THREE from 'three'
import { inkMaterial, inkU, starPoints, visitorLight } from './ink.js'
import { clamp, lerp, ss, rnd, TAU, finish, slice } from './util.js'
import { hairParts, hairy, hairAsked, HAIR_GLSL } from './hair.js'
import { ankle, upper, pelvisHeight, strideLength, running, newBody, newFoot, BALL, SOLE, HEEL, HINGE } from './gait.js'
export { strideLength } // metres for each 2 pi of walkPhase

const { PI, sin, cos, abs, min, max, sqrt, hypot, sign, exp, floor, ceil } = Math
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const SIDES = [['R', 1], ['L', -1]] // he faces -z, so his right is +x

/* ------------------------------------------------------------------ skeleton */

/** Finger bases from the wrist: z, y, length, radius. The hand hangs down, palm to the thigh, thumb forward. */
const FINGERS = [[-0.033, -0.098, 0.078, 1], [-0.011, -0.104, 0.086, 1.04], [0.011, -0.1, 0.08, 1], [0.032, -0.09, 0.062, 0.88], [-0.04, -0.036, 0.068, 1.15]]
const THUMB = [0, -0.72, -0.69] // the way the thumb points
/** name, parent, place at rest from the pelvis. Limbs hang straight down at rest. */
const BONES = [['hips', '', 0, 0, 0], ['spine', 'hips', 0, 0.12, 0], ['chest', 'spine', 0, 0.27, 0], ['neck', 'chest', 0, 0.49, 0.012], ['head', 'neck', 0, 0.565, 0.004]]
for (const [S, s] of SIDES) {
  BONES.push(['arm' + S, 'chest', 0.2 * s, 0.42, 0], ['fore' + S, 'arm' + S, 0.2 * s, 0.14, 0], ['hand' + S, 'fore' + S, 0.2 * s, -0.115, 0])
  FINGERS.forEach(([z, y, l], i) => { const d = i < 4 ? [0, -1, 0] : THUMB, x = s * (i < 4 ? 0.2 : 0.186), h = l * 0.5; BONES.push([`f${i}${S}`, 'hand' + S, x, y - 0.115, z], [`g${i}${S}`, `f${i}${S}`, x, y - 0.115 + d[1] * h, z + d[2] * h]) })
  BONES.push(['thigh' + S, 'hips', 0.1 * s, -0.03, 0], ['shin' + S, 'thigh' + S, 0.1 * s, -0.46, 0], ['foot' + S, 'shin' + S, 0.1 * s, -0.88, 0])
}
for (const [S, s] of SIDES) BONES.push(['toe' + S, 'foot' + S, 0.1 * s, -0.88 - SOLE + HINGE, -BALL]) // toes bend as the heel comes up
const B = Object.fromEntries(BONES.map((b, i) => [b[0], i])), UP = BONES.map((b) => (b[1] ? B[b[1]] : -1)), REST = BONES.map((b) => V(b[2], b[3], b[4])), OFF = REST.map((p, i) => (UP[i] < 0 ? p.clone() : p.clone().sub(REST[UP[i]])))
/** Bones that only follow others, for the clothes: half a shoulder, an upper arm with half its twist, and half an elbow, so cloth turns the corner in two easy bends and a turned arm never wrings it out, and the last joint of each finger. Poses know nothing of them. */
const HELP = SIDES.flatMap(([S]) => [['sho' + S, 'chest', REST[B['arm' + S]]], ['upr' + S, 'chest', REST[B['arm' + S]]], ['elb' + S, 'arm' + S, REST[B['fore' + S]]], ...[0, 1, 2, 3].map((i) => [`h${i}${S}`, `g${i}${S}`, REST[B[`f${i}${S}`]].clone().add(V(0, -FINGERS[i][2] * 0.79, 0))])]); HELP.forEach(([n], i) => { B[n] = BONES.length + i })
const HEAD = V(0, 0.705, -0.002) // middle of the helmet at rest
/** Pelvis above the floor when standing, and above the floor on a 0.5 m seat. */
const STAND = 0.962, SIT = 0.62

/* ------------------------------------------------------------------ geometry kit */

const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const noise = (x, y, z) => {
  const i = floor(x), j = floor(y), k = floor(z); x -= i; y -= j; z -= k; x *= x * (3 - 2 * x); y *= y * (3 - 2 * y); z *= z * (3 - 2 * z)
  const e = (b, c) => lerp(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), x); return lerp(lerp(e(0, 0), e(1, 0), y), lerp(e(0, 1), e(1, 1), y), z)
}
/** Smooth curve through [t, value, value...] keys. */
const curve = (...k) => (t) => {
  let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++
  const a = k[i], b = k[i + 1], z = k[i - 1] || a, c = k[i + 2] || b, h = b[0] - a[0], s = clamp((t - a[0]) / h), s2 = s * s, s3 = s2 * s, o = []
  for (let j = 1; j < a.length; j++) o.push((2 * s3 - 3 * s2 + 1) * a[j] + (s3 - 2 * s2 + s) * ((b[j] - z[j]) / (b[0] - z[0])) * h + (3 * s2 - 2 * s3) * b[j] + (s3 - s2) * ((c[j] - a[j]) / (c[0] - a[0])) * h)
  return o
}
/** A surface from f(u 0..1, angle), closed round. f gives [x, y, z, crease, weight, crease, weight]: a line is inked where a crease value passes zero. */
const grid = (nu, na, f) => {
  const p = [], c = [], t = []
  for (let a = 0; a <= nu; a++) for (let b = 0; b < na; b++) { const r = f(a / nu, (b / na) * TAU); p.push(r[0], r[1], r[2]); c.push(r[3] ?? 1, r[4] || 0, r[5] ?? 1, r[6] || 0) }
  for (let a = 0; a < nu; a++) for (let b = 0; b < na; b++) { const k = a * na + b, l = a * na + ((b + 1) % na); t.push(k, l, k + na, l, l + na, k + na) }
  return { p, c, t }
}
/** Turned shape round +y from [radius, y] steps; every step keeps a hard edge. `shape` swaps the circle for another outline. */
const lathe = (prof, n = 24, shape = (a) => [cos(a), sin(a)]) => {
  const p = [], t = []
  for (let s = 0; s < prof.length - 1; s++) { const o = p.length / 3; for (const [r, y] of [prof[s], prof[s + 1]]) for (let b = 0; b < n; b++) { const [x, z] = shape((b / n) * TAU); p.push(x * r, y, z * r) } for (let b = 0; b < n; b++) { const l = (b + 1) % n; t.push(o + b, o + l, o + n + b, o + l, o + n + l, o + n + b) } }
  return { p, t }
}
/** A box with rounded edges. */
const box = (w, h, d, r = 0.008, k = 1) => {
  const p = [], n = [], t = [], H = [w / 2, h / 2, d / 2], ax = H.map((e) => { const o = []; for (let j = 0; j <= k; j++) o.push(e - r + r * Math.tan((j / k) * PI / 4)); return [...o.map((v) => -v).reverse(), ...o] }), m = 2 * k + 2
  for (let f = 0; f < 3; f++) for (const s of [-1, 1]) {
    const a = (f + 1) % 3, b = (f + 2) % 3, o = p.length / 3
    for (const u of ax[a]) for (const v of ax[b]) { const q = [0, 0, 0], c = [0, 0, 0]; q[f] = s * H[f]; q[a] = u; q[b] = v; for (let j = 0; j < 3; j++) c[j] = clamp(q[j], r - H[j], H[j] - r); const e = q.map((v, j) => v - c[j]), l = hypot(...e) || 1; for (let j = 0; j < 3; j++) { p.push(c[j] + (e[j] / l) * r); n.push(e[j] / l) } }
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < m - 1; j++) { const e = o + i * m + j, g = [e, e + m, e + 1, e + 1, e + m, e + m + 1]; if (s < 0) g.reverse(); t.push(...g) }
  }
  return { p, n, t }
}
/** Runs a section along points. `out(p)` is the way its top faces; sec(u, angle) gives [up, across, crease, weight, crease, weight]. */
const sweep = (pts, nu, na, out, sec) => {
  const c = new THREE.CatmullRomCurve3(pts.map((q) => V(...q))), fr = []
  for (let i = 0; i <= nu; i++) { const p = c.getPointAt(i / nu), T = c.getTangentAt(i / nu), N = out(p).addScaledVector(T, -out(p).dot(T)).normalize(); fr.push([p, N, T.clone().cross(N)]) }
  return grid(nu, na, (u, a) => { const [p, N, S] = fr[Math.round(u * nu)], [n, s, ...c] = sec(u, a); return [p.x + N.x * n + S.x * s, p.y + N.y * n + S.y * s, p.z + N.z * n + S.z * s, ...c] })
}
const hose = (pts, r, ribs, out, nu = ribs * 5, na = 10) => sweep(pts, nu, na, out, (u, a) => { const w = sin(u * ribs * PI), q = r * (0.86 + 0.16 * sqrt(abs(w))); return [cos(a) * q, sin(a) * q, w, 0.55] })
const strap = (pts, w, h, out, nu = 24) => sweep(pts, nu, 12, out, (u, a) => { const e = u === 0 || u === 1 ? 0 : 1, c = cos(a), s = sin(a), k = max(abs(c), abs(s)); return [(c / k) * h * 0.5 * e, (s / k) * w * 0.5 * e] })
/** Cloth folds: rings along `m`, bent and broken by noise. Gives (x, m, z) => [bump 0..1, crease, weight, crease, weight]. */
const folds = ({ len = 0.036, warp = 2.4, seed = 0, gate = 0.25, tilt = 0, k = 15 }) => (x, m, z) => {
  const n0 = noise(x * k * 0.5 + seed, m * 5.5, z * k * 0.5 + 3) - 0.5, n1 = noise(x * k + seed, m * 13, z * k) - 0.5, n2 = noise(x * k * 1.5, m * 26 + seed, z * k * 1.5) - 0.5
  const c1 = sin((PI * m) / len + n0 * warp * 3 + n1 * warp * 1.3 + n2 * warp * 0.5 + x * tilt), c2 = sin((PI * m) / (len * 1.6) + n0 * warp * 2 - n1 * warp * 1.5 - x * tilt * 3 + seed)
  const calm = 0.3 + 0.7 * ss(0.3, 0.62, noise(x * k * 0.45 + 50, m * 6.5 + seed, z * k * 0.45)), g1 = calm * ss(gate, gate + 0.35, noise(x * k * 0.9 + 9, m * 13, z * k * 0.9 + seed)), g2 = calm * ss(gate + 0.15, gate + 0.45, noise(x * k * 0.8, m * 11 + 30, z * k * 0.8 + seed))
  return [min(lerp(1, abs(c1) ** 0.7, g1), lerp(1, abs(c2) ** 0.7, g2)), c1, g1, c2, g2]
}
/** A limb hanging down from (x, y) with a round top, so joints stay closed however far they turn. R(m) is its radius. */
const limb = ({ x, y, R, len, fold, amp, cap = 8, top = 1, slope = 0, nu, na, seam = 0, ring = 0 }) => {
  const r0 = R(0)[0]
  return grid(nu, na, (u, a) => {
    const k = u * nu, g = min(k / cap, 1) * PI / 2, m = k < cap ? -r0 * top * cos(g) : ((k - cap) / (nu - cap)) * len, r = k < cap ? r0 * sin(g) : R(m)[0], f = fold(cos(a) * r, m, sin(a) * r)
    const q = r + (f[0] - 0.72) * amp(m) * min(1, r / (r0 * 0.55)) + (noise(cos(a) * 1.6 + x * 40, m * 11, sin(a) * 1.6) - 0.5) * amp(m) * 0.9
    const w = ss(-0.02, 0.05, m); return [x + cos(a) * q, y - m - slope * cos(a) * q * sign(x) * ss(0.1, -0.03, m), sin(a) * q, f[1], f[2] * w, ...(seam && m > 0.05 && abs(sin(a)) < 0.5 && cos(a) * x > 0 ? [sin(a) * 3, seam] : ring && abs(m - ring) < 0.02 ? [(m - ring) * 60, 0.9] : [f[3], f[4] * w])]
  })
}
/** A body tube going up through [y, half width, front, back] keys. */
const trunkAt = (K, y, a, n = 2.2) => { const [w, f, b] = K(y), c = cos(a), s = sin(a), e = 2 / n; return [sign(c) * abs(c) ** e * w, y, sign(s) * abs(s) ** e * (s < 0 ? f : b)] }
const trunk = ({ K, y0, y1, nu, na, fold, amp, seam = 0 }) => grid(nu, na, (u, a) => {
  const y = lerp(y0, y1, u), q = trunkAt(K, y, a), f = fold(q[0], -y, q[2]), d = (f[0] - 0.72) * amp(y, a), l = hypot(q[0], q[2]) || 1, k = max(0, 1 + d / max(l, 0.03))
  return [q[0] * k, y, q[2] * k, f[1], f[2], seam && abs(cos(a)) > 0.8 ? sin(a) * 4 : f[3], seam && abs(cos(a)) > 0.8 ? seam : f[4]]
})
/** A raised patch lying on a surface at(u, v) => [point, outward]: pockets, pads, straps. */
const patch = (at, nu, nv, h, lineAt = -1) => {
  const p = [], c = [], t = [], w = nv + 3
  for (let i = -1; i <= nu + 1; i++) for (let j = -1; j <= nv + 1; j++) { const edge = i < 0 || j < 0 || i > nu || j > nv, u = clamp(i / nu), [q, n] = at(u, clamp(j / nv)), d = edge ? -0.012 : h; p.push(q[0] + n[0] * d, q[1] + n[1] * d, q[2] + n[2] * d); c.push(lineAt >= 0 && !edge ? (u - lineAt) * 6 : 1, lineAt >= 0 && !edge ? 0.9 : 0, 1, 0) }
  for (let i = 0; i < nu + 2; i++) for (let j = 0; j < w - 1; j++) { const k = i * w + j; t.push(k, k + 1, k + w, k + 1, k + w + 1, k + w) }
  return { p, c, t }
}
const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz))

/** Gathers parts into one skinned skin. */
const SIZE = { position: 3, normal: 3, skinIndex: 4, skinWeight: 4, aA: 4, aF: 4, aD: 3, aC: 3 }
class Kit {
  constructor() { this.n = this.m = 0; this.cap = 1 << 16; this.a = {}; for (const k in SIZE) this.a[k] = new (k === 'skinIndex' ? Uint16Array : Float32Array)(this.cap * SIZE[k]); this.i = new Uint32Array(1 << 18) } // n corners and m thirds of triangles so far; the arrays have room to spare
  grow(n, m) { while (this.n + n > this.cap) { this.cap *= 2; for (const k in this.a) { const o = this.a[k]; (this.a[k] = new o.constructor(o.length * 2)).set(o) } } while (this.m + m > this.i.length) { const o = this.i; (this.i = new Uint32Array(o.length * 2)).set(o) } }
  /** mark: cloth with the print on it (1 on the body, up to 2 on a sleeve; `dir` then gives the place its pen lines are ruled by, see clothTone), or a part of the helmet. bone: a bone name or (x, y, z, which corner) => [name, weight, ...], four at most. core: where the part comes out of when it grows. wait: when it starts, 0 to 0.55. */
  add(g, { m, bone, tone = 0.95, dir = [0.1, 1, 0.06], core = (x, y, z) => [x * 0.5, y, z * 0.5], wait = 0, hard = !g.c, mark = 0 }) {
    const N = g.p.length / 3; this.grow(N, g.t.length); const { a, i } = this, o = this.n, p = Float32Array.from(g.p), n = new Float32Array(N * 3), v = V(), q = V(), w = V(), e = V(), nm = m && new THREE.Matrix3().getNormalMatrix(m), own = typeof dir === 'function', D = own ? V() : V(...dir)
    for (let k = 0; k < N; k++) { v.fromArray(p, k * 3); if (m) v.applyMatrix4(m); v.toArray(p, k * 3); if (g.n) { v.fromArray(g.n, k * 3); if (nm) v.applyNormalMatrix(nm); v.toArray(n, k * 3) } }
    if (m) D.transformDirection(m)
    const mid = V(); for (let k = 0; k < N; k++) mid.add(v.fromArray(p, k * 3)); mid.divideScalar(N)
    let vol = 0; for (let k = 0; k < g.t.length; k += 3) { v.fromArray(p, g.t[k] * 3).sub(mid); q.fromArray(p, g.t[k + 1] * 3).sub(mid); w.fromArray(p, g.t[k + 2] * 3).sub(mid); vol += v.dot(e.crossVectors(q, w)); if (!g.n) { q.sub(v); w.sub(v); e.crossVectors(q, w); for (let j = 0; j < 3; j++) for (let l = 0; l < 3; l++) n[g.t[k + j] * 3 + l] += l ? (l > 1 ? e.z : e.y) : e.x } }
    const s = vol < 0 ? -1 : 1, fixed = typeof bone === 'string' && [bone, 1]
    for (let k = 0; k < g.t.length; k += 3) { i[this.m++] = o + g.t[k]; i[this.m++] = o + g.t[k + (s < 0 ? 2 : 1)]; i[this.m++] = o + g.t[k + (s < 0 ? 1 : 2)] } this.n += N
    for (let k = 0; k < N; k++) {
      const x = p[k * 3], y = p[k * 3 + 1], z = p[k * 3 + 2], b = fixed || bone(x, y, z, k), c = core(x, y, z, k), O = o + k, o3 = O * 3, o4 = O * 4; v.set(n[k * 3], n[k * 3 + 1], n[k * 3 + 2]).normalize(); if (!g.n) v.multiplyScalar(s)
      a.position[o3] = x; a.position[o3 + 1] = y; a.position[o3 + 2] = z; a.normal[o3] = v.x; a.normal[o3 + 1] = v.y; a.normal[o3 + 2] = v.z; for (let j = 0; j < 4; j++) { const on = b[j * 2]; a.skinIndex[o4 + j] = on ? B[on] : 0; a.skinWeight[o4 + j] = on ? b[j * 2 + 1] : 0; a.aF[o4 + j] = g.c ? g.c[k * 4 + j] : 1 - (j & 1) }
      a.aA[o4] = tone; a.aA[o4 + 1] = typeof wait === 'number' ? wait : wait(x, y, z); a.aA[o4 + 2] = +hard; a.aA[o4 + 3] = typeof mark === 'number' ? mark : mark(k); if (own) D.fromArray(dir(k)); a.aD[o3] = D.x; a.aD[o3 + 1] = D.y; a.aD[o3 + 2] = D.z; a.aC[o3] = c[0]; a.aC[o3 + 1] = c[1]; a.aC[o3 + 2] = c[2]
    }
  }
  build() {
    const g = new THREE.BufferGeometry(); for (const k in SIZE) g.setAttribute(k, new THREE.BufferAttribute(this.a[k].slice(0, this.n * SIZE[k]), SIZE[k]))
    g.setIndex(new THREE.BufferAttribute(this.i.slice(0, this.m), 1)); return g
  }
}
const mixBone = (a, b, w) => (w <= 0 ? [a, 1] : w >= 1 ? [b, 1] : [a, 1 - w, b, w])
const spineBone = (x, y) => (y < 0.18 ? mixBone('hips', 'spine', ss(0.0, 0.17, y)) : mixBone('spine', 'chest', ss(0.18, 0.31, y)))
const armBone = (S) => (x, y) => (y > 0.38 ? mixBone('arm' + S, 'chest', 0.85 * ss(0.395, 0.455, y)) : mixBone('arm' + S, 'fore' + S, ss(0.195, 0.085, y)))
const legBone = (S) => (x, y) => mixBone('thigh' + S, 'shin' + S, ss(-0.39, -0.53, y))
const toeBone = (S) => (x, y, z) => mixBone('foot' + S, 'toe' + S, ss(-BALL + 0.03, -BALL - 0.022, z))
const awayFrom = (x, y, z, flat = 0.35) => (p) => V(p.x - x, (p.y - y) * flat, p.z - z)

/* ------------------------------------------------------------------ parts both skins use */

const hand = (kit, S, s, { r, pw, ph, pd, tone, wait, dir }) => {
  const X = 0.2 * s, Y = -0.115, core = (x, y, z) => [X + (x - X) * 0.5, Y + (y - Y) * 0.8, z * 0.7], o = { tone, wait, core, dir }
  const PK = curve([0, 0.36, 0.52], [0.12, 0.4, 0.62], [0.45, 0.5, 0.9], [0.8, 0.44, 1], [0.93, 0.36, 0.96], [1, 0.2, 0.8])
  kit.add(grid(16, 24, (u, a) => { const [w, d] = PK(u), c = cos(a), z = sin(a), e = u === 0 || u === 1 ? 0.3 : 1; return [X - s * 0.002 + sign(c) * abs(c) ** 0.8 * w * pw * e, Y + 0.012 - u * (ph + 0.008) - 0.006 * (1 - z * z) * u, sign(z) * abs(z) ** 0.8 * d * 0.5 * pd * e - 0.001] }), { ...o, bone: 'hand' + S })
  kit.add(grid(8, 10, (u, a) => { const q = sin(min(u * 1.25, 1) * PI / 2) * (1 - 0.3 * u); return [cos(a) * r * 1.9 * q, -u * 0.058, sin(a) * r * 1.75 * q] }), { ...o, bone: 'hand' + S, m: M(X - s * 0.01, Y - 0.012, -0.022, 0.62, 0, 0) }) // ball of the thumb
  FINGERS.forEach(([z, y, l, k], i) => {
    const d = i < 4 ? [0, -1, 0] : THUMB, m = M(s * (i < 4 ? 0.2 : 0.186), Y + y, z, i < 4 ? 0 : Math.atan2(-THUMB[2], -THUMB[1]), 0, 0), q = r * k, L = l + r * 0.4
    kit.add(grid(14, 10, (u, a) => { const t = lerp(-r, L, u), e = t > L - q ? sqrt(max(0, 1 - ((t - L + q) / q) ** 2)) : t < 0 ? sqrt(max(0, 1 - (t / r) ** 2)) : 1, kn = 1 - 0.13 * ss(0.009, 0, abs(t - l * 0.5)) - 0.1 * u; return [cos(a) * q * e * kn, -t, sin(a) * q * e * kn, (t - l * 0.5) * 60, 0.45] }),
      { ...o, m, bone: (x, yy, zz) => { const t = (yy - Y - y) * d[1] + (zz - z) * d[2]; return mixBone(`f${i}${S}`, `g${i}${S}`, ss(l * 0.5 - 0.008, l * 0.5 + 0.008, t)) } })
  })
}
/** The upper of a shoe or sock, heel to toe along -z, from the ankle. */
const footShape = (wide, tall, back, front, low) => {
  const K = curve([0, 0.044, 0.062], [0.2, 0.049, 0.085], [0.42, 0.05, 0.06], [0.62, 0.055, 0.012], [0.82, 0.058, -0.006], [1, 0.05, -0.012])
  return (u, a) => { const [w, h] = K(u), e = max(0, 1 - abs(2 * u - 1) ** 7) ** 0.5, top = h * tall, c = cos(a), s = sin(a), hh = (top - low) / 2; return [sign(c) * abs(c) ** 0.8 * w * wide * e, low + hh + sign(s) * abs(s) ** 0.75 * hh * (0.25 + 0.75 * e), lerp(back, front, u)] }
}

/* ------------------------------------------------------------------ the hoodie: one piece of cloth, body and sleeves */

/** It is cut with the arms half lifted, forward and out, about the middle of all he does, then hung back to rest: so no pose bends the cloth far. CUT: how the upper arm turns. */
const CUT = SIDES.map(([S, s]) => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, s * 0.72, 'XZY')), J = REST[B['arm' + S]], at = (k) => { const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().slerp(q, k)); return m.setPosition(J.clone().sub(J.clone().applyMatrix4(m))) }; return { half: at(0.5), arm: at(1) } })
const BLEND = new THREE.Matrix4(), I4 = new THREE.Matrix4()
/** Where a corner of the cut lies at rest, given its share of each of the three turns. Also turns its normal. */
const hang = (p, n, i, [c, h, a]) => { const o = BLEND.elements, H = CUT[i].half.elements, A = CUT[i].arm.elements; for (let k = 0; k < 16; k++) o[k] = c * I4.elements[k] + h * H[k] + a * A[k]; BLEND.invert(); p.applyMatrix4(BLEND); n.transformDirection(BLEND) }
const three = (t) => [(1 - t) ** 2, 2 * t * (1 - t), t * t] // one number, shared out over three bones

/** The way every corner faces. */
const facing = (P, T) => { const N = new Float32Array(P.length); for (let k = 0; k < T.length; k += 3) { const a = T[k] * 3, b = T[k + 1] * 3, c = T[k + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const o of [a, b, c]) { N[o] += x; N[o + 1] += y; N[o + 2] += z } } for (let k = 0; k < N.length; k += 3) { const l = long(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l } return N }
/** A mesh that can be smoothed, and folded along lines drawn on it. P: [x, y, z, ...]. */
class Cloth {
  constructor(P, T) {
    this.P = P; this.T = T; this.n = P.length / 3; const near = Array.from({ length: this.n }, () => new Set()); for (let k = 0; k < T.length; k += 3) for (let j = 0; j < 3; j++) { const a = T[k + j], b = T[k + ((j + 1) % 3)]; near[a].add(b); near[b].add(a) } this.near = near.map((s) => [...s])
    this.up = new Float32Array(this.n); this.own = new Uint8Array(this.n * 2); this.lines = 0; this.c = new Float32Array(this.n * 4); for (let k = 0; k < this.n; k++) this.c[k * 4] = this.c[k * 4 + 2] = 1; 
  }
  /** Lets every corner drift to the middle of its neighbours, as far as w says (0 to 1). V: other values to smooth, `size` numbers a corner. */
  smooth(w, times, V = this.P, size = 3) { const { near } = this, who = []; for (let k = 0; k < this.n; k++) if (w[k] > 0.01) who.push(k); const out = new Float32Array(who.length * size); for (; times > 0; times--) { who.forEach((k, i) => { for (let j = 0; j < size; j++) { let s = 0; for (const o of near[k]) s += V[o * size + j]; out[i * size + j] = lerp(V[k * size + j], s / near[k].length, w[k] * 0.8) } }); who.forEach((k, i) => { for (let j = 0; j < size; j++) V[k * size + j] = out[i * size + j] }) } }
  normals() { return (this.N = facing(this.P, this.T)) }
  /** One fold, along a line through these corners: a valley with a ridge beside it, inked where it is deepest, thinning out at its ends. w: half its width, d: depth, ink: how heavy the line is, pull: it only shows when the arm is up, ease: how long the ends are. */
  fold(ids, { w = 0.011, d = 0.006, ink = 0.8, pull = 0, side = 1, head = 0.25, tail = 0.45 }) {
    const { P, N, c, up } = this, hits = [], load = [0, 0], me = ++this.lines, pts = new THREE.CatmullRomCurve3(ids.map((k) => V(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]))).getSpacedPoints(ids.length * 5), R = w * (pull ? 2 : 2.6), lo = V(9, 9, 9), hi = V(-9, -9, -9), n = pts.length - 1; for (const p of pts) { lo.min(p); hi.max(p) }
    for (let k = 0; k < this.n; k++) {
      const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2]; if (x < lo.x - R || x > hi.x + R || y < lo.y - R || y > hi.y + R || z < lo.z - R || z > hi.z + R) continue
      let m = 1e9, at = 0, g = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[i + 1], ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (y - a.y) * ey + (z - a.z) * ez) / (ex * ex + ey * ey + ez * ez + 1e-12)), e = (x - a.x - ex * t) ** 2 + (y - a.y - ey * t) ** 2 + (z - a.z - ez * t) ** 2; if (e < m) { m = e; at = i; g = t } }
      m = sqrt(m); if (m > R) continue; const a = pts[at], b = pts[at + 1], u = (at + g) / n, nx = N[k * 3], ny = N[k * 3 + 1], nz = N[k * 3 + 2], ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z, sx = ey * nz - ez * ny, sy = ez * nx - ex * nz, sz = ex * ny - ey * nx, off = (sx * (x - a.x) + sy * (y - a.y) + sz * (z - a.z)) / (long(sx, sy, sz) || 1) // how far to the side, along the cloth
      const t = ss(0, head, u) * ss(1, 1 - tail, u), q = (off * side) / w, deep = t * exp(-q * q), h = pull ? 0 : d * (-deep + 0.75 * t * exp(-(((q - 1.5) / 0.9) ** 2)) + 0.3 * t * exp(-(((q + 1.5) / 0.9) ** 2)))
      up[k] += h; const v = 1.7 * ink * t * ss(R, w * 0.9, m); if (v > 0.02) { hits.push(k, q, v); load[0] += abs(c[k * 4 + 1]) * v; load[1] += abs(c[k * 4 + 3]) * v }
    }
    const o = load[0] <= load[1] ? 0 : 2; for (let i = 0; i < hits.length; i += 3) { const j = hits[i] * 4 + o, v = hits[i + 2]; if (v > abs(c[j + 1])) { c[j] = hits[i + 1]; c[j + 1] = pull ? -v : v; this.own[hits[i] * 2 + o / 2] = me } } // each corner can carry two lines: take the freer one
  }
  /** Where two lines share a slot, the values between them would pass zero and ink a line nobody drew: silence them there. */
  tidy() { const { c, near, own } = this, off = []; for (let k = 0; k < this.n; k++) for (const o of [0, 2]) { const j = k * 4 + o, a = own[k * 2 + o / 2]; if (abs(c[j]) > 0.42 && c[j + 1] && near[k].some((e) => own[e * 2 + o / 2] !== a && c[e * 4 + o] * c[j] < 0)) off.push(j + 1) } for (const j of off) c[j] = 0 }
  /** Adds what the folds say. */
  press() { const { P, N, up } = this; for (let k = 0; k < this.n; k++) for (let j = 0; j < 3; j++) P[k * 3 + j] += N[k * 3 + j] * up[k]; up.fill(0) }
}
const BODY_CUT = curve([-0.075, 0.178, 0.135, 0.138], [-0.03, 0.188, 0.144, 0.146], [0.03, 0.216, 0.17, 0.174], [0.14, 0.21, 0.158, 0.168], [0.28, 0.208, 0.146, 0.16], [0.36, 0.206, 0.134, 0.15], [0.43, 0.19, 0.11, 0.128], [0.47, 0.15, 0.092, 0.106], [0.5, 0.11, 0.082, 0.092], [0.53, 0.085, 0.07, 0.076])
function* hoodie(kit, CLOTH) {
  const NA = 128, NU = 72, LO = 42, HI = 62, W = 11, RING = 4 * W + 2 * (HI - LO), NM = 62, Y0 = -0.035, Y1 = 0.53, P = [], T = [], row = (y) => clamp(Math.round(((y - Y0) / (Y1 - Y0)) * NU), 0, NU), what = [] // what: [-1, row, column] on the body, [side, ring, place] on a sleeve
  const id = new Int32Array((NU + 1) * NA).fill(-1), at = (i, j) => id[i * NA + ((j % NA) + NA) % NA], hole = (i, j) => { const k = ((j % NA) + NA) % NA, d = min(k, NA - k, abs(k - NA / 2)); return i > LO && i < HI && d < W }
  const swell = (x, y, z, k) => (noise(x * 9 + 7, y * 11, z * 9 + k) - 0.5) + 0.5 * (noise(x * 19, y * 22 + k, z * 19) - 0.5)
  yield; for (let i = 0; i <= NU; i++) for (let j = 0; j < NA; j++) if (!hole(i, j)) { const y = lerp(Y0, Y1, i / NU), q = trunkAt(BODY_CUT, y, (j / NA) * TAU), l = 1 + (swell(...q, 0) * lerp(0.012, 0.028, ss(0.2, 0, y))) / 0.15; id[i * NA + j] = P.length / 3; P.push(q[0] * l, y - 0.06 * ss(0.45, 0.53, y) * ss(0, -0.09, q[2]), q[2] * l); what.push([-1, i, j]) }
  yield; const quad = (a, b, c, d) => T.push(a, c, b, b, c, d)
  for (let i = 0; i < NU; i++) for (let j = 0; j < NA; j++) { const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j), d = at(i + 1, j + 1); if (a >= 0 && b >= 0 && c >= 0 && d >= 0) quad(a, b, c, d) }
  // fullest at the shoulder and the biceps, then a steady taper from the elbow to the cuff
  const R = curve([0.03, 0.097], [0.1, 0.09], [0.17, 0.0825], [0.24, 0.0735], [0.29, 0.069], [0.35, 0.0625], [0.42, 0.0555], [0.465, 0.052], [0.488, 0.05], [0.505, 0.0462]), first = [], ruled = [], M0 = 0.035, M1 = 0.505
  yield; SIDES.forEach(([S, s], n) => {
    const mid = s > 0 ? 0 : NA / 2, loop = [], put = (i, j) => loop.push(at(i, mid + s * j)); for (let j = 0; j < W; j++) put(HI, j); for (let i = HI; i > LO; i--) put(i, W); for (let j = W; j > -W; j--) put(LO, j); for (let i = LO; i < HI; i++) put(i, -W); for (let j = -W; j < 0; j++) put(HI, j)
    first[n] = P.length / 3; let last = loop
    for (let g = 1; g <= NM; g++) { const end = g === NM, m = min(M1, lerp(M0, M1, g / (NM - 1))), r = end ? 0.039 : R(m)[0], now = [], w = ss(0, 11, g); for (let k = 0; k < RING; k++) { const a = (k / RING) * TAU, t = r * (1 - 0.14 * max(0, cos(a)) * ss(0.16, 0.03, m)), v = V(0.192 * s + s * cos(a) * t, 0.415 - m, sin(a) * r), sw = (swell(v.x, v.y, v.z, n * 9 + 3) * 0.012) / r; v.x += s * cos(a) * r * sw; v.z += sin(a) * r * sw; const o = loop[k] * 3; ruled[P.length / 3] = [lerp(P[o], 0.192 * s + s * cos(a) * r, w), lerp(P[o + 1], 0.415 - lerp(M0, M1, g / (NM - 1)), w), lerp(P[o + 2], sin(a) * r, w)]; v.applyMatrix4(CUT[n].arm); now.push(P.length / 3); P.push(lerp(P[o], v.x, w), lerp(P[o + 1], v.y, w), lerp(P[o + 2], v.z, w)); what.push([n, g, k]) } for (let k = 0; k < RING; k++) { const l = (k + 1) % RING; s < 0 ? quad(last[k], last[l], now[k], now[l]) : quad(last[l], last[k], now[l], now[k]) } last = now }
  })
  yield; const C = new Cloth(P, T), arm = new Float32Array(C.n), w = new Float32Array(C.n), wide = new Float32Array(C.n), ink = Float32Array.from(what.flatMap((_, k) => ruled[k] || [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]])), side = new Uint8Array(C.n)
  // the joint: how much each corner belongs to the arm, and smoothing over the seam
  yield; what.forEach(([n, i, j], k) => { if (n >= 0) { side[k] = n; arm[k] = 0.42 + 0.58 * ss(0, 15, i); w[k] = ss(17, 5, i); wide[k] = ss(20, 4, i) } else { const d = min(j, NA - j, abs(j - NA / 2)), l = P[k * 3] < 0 ? 1 : 0, dx = max(0, d - W) * 0.0094, dy = max(0, LO - i, i - HI) * 0.0078, q = hypot(dx / 0.085, dy / (i < LO ? 0.16 : 0.06)); side[k] = l; arm[k] = 0.42 * (1 - min(1, q)) ** 1.5; w[k] = ss(1, 0.35, hypot(dx / 0.05, dy / 0.05)); wide[k] = ss(1, 0.2, hypot(dx / 0.11, dy / 0.11)) } })
  yield; C.smooth(w, 26); yield; C.smooth(w.map((v) => min(1, v * 2)), 14, arm, 1); yield; C.normals()
  yield; what.forEach(([n, i], k) => { if (n >= 0) C.up[k] = 0.024 * ss(-3, 4, i) * ss(15, 5, i) }); yield; C.smooth(wide, 24, C.up, 1); yield; C.smooth(wide, 60, ink); yield; C.press(); yield; C.normals() // the smoothing eats the shoulder muscle: give it back
  // the seam of the dropped shoulder: one heavy line, all the way round
  yield; what.forEach(([n, i], k) => { if (n >= 0 && abs(i - SEAM) < 4) { C.c[k * 4 + 2] = (i - SEAM) * 0.9 + 0.01; C.c[k * 4 + 3] = 1.1 * ss(4, 2, abs(i - SEAM)); C.own[k * 2 + 1] = 255 } })
  // the folds, drawn by hand: body lines go through [degrees (90: middle of the back, 0: his right side), height], sleeve lines through [degrees (0: outside, 90: back, 180: inside, -90: front), metres down the arm]
  const onBody = ([a, y]) => at(row(y), Math.round((a / 360) * NA)), onArm = (n) => ([a, m]) => first[n] + (clamp(Math.round(((m - M0) / (M1 - M0)) * NM), 1, NM) - 1) * RING + ((Math.round((a / 360) * RING) % RING) + RING) % RING
  yield; for (const [o, ...p] of BODY_FOLDS) { const q = p.map(onBody); if (q.every((k) => k >= 0)) C.fold(q, o) }
  yield; SIDES.forEach((_, n) => { for (const [o, ...p] of ARM_FOLDS(n)) C.fold(p.map(onArm(n)), { ...o, d: o.d * lerp(1, 0.55, ss(0.29, 0.36, p[1][1])) }); for (const [o, ...p] of PULL(n)) C.fold(p.map((q) => (q[2] ? onBody([n ? 180 - q[0] : q[0], q[1]]) : onArm(n)(q))).filter((k) => k >= 0), o) })
  yield; C.tidy(); C.press(); C.normals()
  const p = V(), nn = V(), cores = [], bones = [], N = C.N
  yield; for (let k = 0; k < C.n; k++) {
    const n = side[k], S = SIDES[n][0], s = SIDES[n][1], t = three(clamp(arm[k])), m = what[k][0] >= 0 ? lerp(M0, M1, what[k][1] / NM) : 0; p.fromArray(P, k * 3); nn.fromArray(N, k * 3); hang(p, nn, n, t); p.toArray(P, k * 3); nn.toArray(N, k * 3); const [x, y, z] = p
    if (m > 0.222) { const e = three(clamp((m - 0.222) / 0.106)); bones.push(['arm' + S, e[0], 'elb' + S, e[1], 'fore' + S, e[2]]) } else { const b = spineBone(x, y), full = ss(0.06, 0.215, m); bones.push(t[2] + t[1] < 0.004 ? b : m > 0.06 ? ['chest', t[0], 'sho' + S, t[1], 'upr' + S, t[2] * (1 - full), 'arm' + S, t[2] * full] : [b[0], b[1] * t[0], 'sho' + S, t[1], ...(b[2] ? [b[2], b[3] * t[0]] : [b[0], 0]), 'upr' + S, t[2]]) } // shares must add up to one: he can be a mile from the middle of the world
    const a = ss(0.4, 0.9, arm[k]); cores.push([lerp(x * 0.8, 0.2 * s + (x - 0.2 * s) * 0.6, a), y, z * lerp(0.8, 0.6, a)])
  }
  yield; const core = (x, y, z) => [x * 0.8, y, z * 0.8]
  yield; kit.add({ p: P, n: N, c: C.c, t: T }, { bone: (x, y, z, k) => bones[k], core: (x, y, z, k) => cores[k], tone: CLOTH, dir: (k) => ink.subarray(k * 3, k * 3 + 3), mark: (k) => (what[k][0] < 0 ? 1 : what[k][1] > SEAM ? 2 : 1 + 0.45 * ss(0, 5, what[k][1])) })
  // ribbing: every rib stands out by itself; the edge turns in, so it has a thickness
  yield; const rib = (f, n, nu, o) => kit.add(grid(nu, n * 4, (u, a) => { const v = cos(a * n), e = u < 0.12 ? 1 - u / 0.12 : u > 0.9 ? (u - 0.9) / 0.1 : 0; return [...f(u, a, 1 + v * o.deep - 0.1 * e * e), v + 0.35, 0.55] }), o)
  yield; rib((u, a, k) => { const y = lerp(-0.094, -0.022, u), q = trunkAt(BODY_CUT, max(y, -0.075), a); return [q[0] * k, y, q[2] * k] }, 60, 7, { bone: 'hips', tone: CLOTH * 0.86, core, deep: 0.012 })
  yield; for (const [S, s] of SIDES) rib((u, a, k) => { const r = lerp(0.0395, 0.0435, u) * k; return [0.2 * s + cos(a) * r, lerp(-0.118, -0.05, u), sin(a) * r] }, 24, 7, { bone: 'fore' + S, tone: CLOTH * 0.86, core: (a, b, c) => [0.2 * s + (a - 0.2 * s) * 0.6, b, c * 0.6], deep: 0.03 })
  // the pocket across the front
  kit.add(patch((u, v) => { const y = lerp(0.165, 0.0, u), a = PI * lerp(1.27, 1.73, v) + (v < 0.5 ? 1 : -1) * 0.16 * ss(0.5, 0, u) * abs(2 * v - 1), q = trunkAt(BODY_CUT, y, a), l = hypot(q[0], q[2]); return [q, [q[0] / l, 0, q[2] / l]] }, 14, 24, 0.012), { bone: spineBone, tone: CLOTH, core })
  yield; hoodDown(kit, CLOTH)
}
const SEAM = 13
/** The lines he is drawn with: [how, point, point...]. */
const BODY_FOLDS = [
  // the back: cloth bags over the ribbing, and hangs from the shoulder blades
  [{ d: 0.009, w: 0.013, ink: 0.95 }, [28, 0.002], [52, 0.026], [80, 0.02], [106, 0.036]], [{ d: 0.008, w: 0.012 }, [152, 0.0], [132, 0.02], [112, 0.014], [96, 0.0]], [{ d: 0.007, ink: 0.7 }, [150, 0.07], [128, 0.052], [110, 0.058]], [{ d: 0.006, ink: 0.7 }, [34, 0.075], [50, 0.054], [66, 0.056]],
  [{ d: 0.006, w: 0.014, ink: 0.6 }, [36, 0.25], [48, 0.19], [58, 0.12], [62, 0.085]], [{ d: 0.006, w: 0.014, ink: 0.6 }, [146, 0.26], [134, 0.2], [126, 0.13]], [{ d: 0.005, w: 0.012, ink: 0.55 }, [30, 0.2], [40, 0.14], [44, 0.1]], [{ d: 0.005, ink: 0.5 }, [154, 0.17], [144, 0.12], [140, 0.09]],
  // the sides: pressed together where he bends
  [{ d: 0.009, ink: 0.9 }, [-28, 0.13], [-6, 0.105], [16, 0.112], [34, 0.13]], [{ d: 0.008, ink: 0.8 }, [-34, 0.075], [-10, 0.062], [10, 0.07]], [{ d: 0.007 }, [-4, 0.03], [14, 0.022], [30, 0.036]], [{ d: 0.006, ink: 0.6 }, [-18, 0.185], [0, 0.165], [18, 0.172]],
  [{ d: 0.009, ink: 0.9 }, [208, 0.125], [186, 0.1], [164, 0.108], [148, 0.13]], [{ d: 0.008, ink: 0.8 }, [214, 0.07], [192, 0.058], [170, 0.066]], [{ d: 0.007 }, [184, 0.028], [166, 0.02], [150, 0.034]], [{ d: 0.006, ink: 0.6 }, [200, 0.18], [180, 0.162], [162, 0.17]],
  // the front, over the pocket
  [{ d: 0.008, w: 0.013, ink: 0.85 }, [-46, 0.215], [-70, 0.19], [-96, 0.196], [-118, 0.21]], [{ d: 0.007, ink: 0.7 }, [-136, 0.25], [-116, 0.225], [-100, 0.232]], [{ d: 0.006, ink: 0.6 }, [-50, 0.27], [-66, 0.24], [-80, 0.238]], [{ d: 0.006, w: 0.012, ink: 0.55 }, [-128, 0.35], [-116, 0.3], [-108, 0.265]], [{ d: 0.006, w: 0.012, ink: 0.55 }, [-52, 0.36], [-64, 0.31], [-74, 0.28]],
]
const ARM_FOLDS = (n) => { const v = n ? 6 : 0, e = n ? 0.006 : 0; return [
  // the crook of the elbow, and what runs out of it round the back
  [{ d: 0.01, w: 0.012, ink: 1, head: 0.35, tail: 0.6 }, [-150, 0.262 + e], [-100 + v, 0.276], [-50, 0.27], [-8, 0.25]], [{ d: 0.009, ink: 0.9, head: 0.3, tail: 0.6 }, [-164, 0.296], [-112, 0.3], [-62, 0.303 + e], [-20, 0.318]], [{ d: 0.007, ink: 0.75, tail: 0.6 }, [-128, 0.24], [-86, 0.238], [-48, 0.222], [-22, 0.2 - e]], [{ d: 0.007, ink: 0.7, tail: 0.6 }, [-140, 0.326], [-92, 0.334], [-56, 0.346], [-30, 0.364]], [{ d: 0.006, ink: 0.6, tail: 0.5 }, [178, 0.246], [150, 0.232], [124, 0.206]], [{ d: 0.006, ink: 0.6 }, [170, 0.31], [140, 0.326], [112, 0.35]],
  [{ d: 0.004, ink: 0.45 }, [40, 0.275], [72, 0.292], [100, 0.286]],
  // piled up over the cuff
  [{ d: 0.009, ink: 0.95 }, [-60 + v, 0.452], [-10, 0.462], [44, 0.456], [88, 0.44]], [{ d: 0.009, ink: 0.9 }, [100, 0.462], [150, 0.456], [200, 0.462], [248, 0.45]], [{ d: 0.008, ink: 0.8 }, [-110, 0.424], [-60, 0.432], [-14, 0.424], [20, 0.408]], [{ d: 0.008, ink: 0.75 }, [50, 0.418], [96, 0.408], [140, 0.418], [176, 0.43]], [{ d: 0.006, ink: 0.6 }, [-40, 0.396], [-4, 0.386], [30, 0.376]], [{ d: 0.006, ink: 0.6 }, [150, 0.392], [190, 0.384], [226, 0.396]],
  // down from the shoulder
  [{ d: 0.006, w: 0.013, ink: 0.6, tail: 0.6 }, [150, 0.15], [116, 0.18], [84, 0.224], [66, 0.254]], [{ d: 0.005, w: 0.012, ink: 0.5, tail: 0.6 }, [-150, 0.15], [-112, 0.17], [-74, 0.194]],
] }
/** Drawn tight out of the armpit when the arm goes up. Points with a third number are on the body. */
const PULL = () => [
  [{ pull: 1, w: 0.01, ink: 0.95, head: 0.12, tail: 0.75 }, [160, 0.1], [134, 0.08], [100, 0.07], [70, 0.075]], [{ pull: 1, w: 0.01, ink: 0.8, head: 0.12, tail: 0.75 }, [168, 0.125], [146, 0.13], [118, 0.145], [92, 0.17]],
  [{ pull: 1, w: 0.01, ink: 0.95, head: 0.12, tail: 0.75 }, [-160, 0.1], [-134, 0.078], [-104, 0.066], [-76, 0.07]], [{ pull: 1, w: 0.01, ink: 0.8, head: 0.12, tail: 0.75 }, [-166, 0.125], [-142, 0.13], [-116, 0.146]],
  [{ pull: 1, w: 0.011, ink: 0.95, head: 0.2, tail: 0.75 }, [30, 0.285, 1], [42, 0.3, 1], [56, 0.335, 1], [66, 0.372, 1]], [{ pull: 1, w: 0.011, ink: 0.8, head: 0.2, tail: 0.75 }, [29, 0.25, 1], [42, 0.242, 1], [56, 0.236, 1]], [{ pull: 1, w: 0.011, ink: 0.8, head: 0.2, tail: 0.75 }, [20, 0.24, 1], [25, 0.2, 1], [31, 0.16, 1], [35, 0.132, 1]],
  [{ pull: 1, w: 0.011, ink: 0.95, head: 0.2, tail: 0.75 }, [-31, 0.29, 1], [-44, 0.31, 1], [-58, 0.345, 1], [-70, 0.385, 1]], [{ pull: 1, w: 0.011, ink: 0.8, head: 0.2, tail: 0.75 }, [-30, 0.255, 1], [-46, 0.255, 1], [-62, 0.265, 1]], [{ pull: 1, w: 0.011, ink: 0.7, head: 0.2, tail: 0.75 }, [-19, 0.24, 1], [-23, 0.2, 1], [-30, 0.165, 1]],
]
/** The hood, down: a thick rim that stands off the neck, a hollow behind it, and a bag of cloth that sags down the back. */
const hoodDown = (kit, CLOTH) => {
  const NU = 46, NA = 128, P = [], T = [], shape = (a) => {
    const s = sin(a), b = ss(-0.25, 1, s), f = ss(-0.2, -1, s), rr = lerp(lerp(0.096, 0.126, b), 0.088, f), top = lerp(lerp(0.548, 0.6, b), 0.488, f ** 1.3), ro = lerp(lerp(0.134, 0.19, b ** 1.3), 0.122, f), low = lerp(lerp(0.462, 0.318, b ** 2.4), 0.43, f), z0 = 0.004
    const K = curve([0, 0.062, 0.475], [0.1, 0.07, lerp(0.5, 0.52, b) - 0.05 * f], [0.26, rr - 0.012, top - 0.012], [0.31, rr - 0.006, top - 0.001], [0.35, rr + 0.004, top], [0.39, rr + 0.011, top - 0.007], [0.43, rr + 0.009, top - 0.018], [0.6, lerp(rr, ro, 0.8), lerp(top, low, 0.3)], [0.78, ro, lerp(top, low, 0.62)], [0.92, ro * 0.95, low + 0.012], [1, ro * 0.74, low + 0.012]); return (u) => { const [r, y] = K(u); return [cos(a) * r * 1.05, y, sin(a) * r + z0] }
  }
  const round = Array.from({ length: NA }, (_, j) => shape((j / NA) * TAU)); for (let i = 0; i <= NU; i++) for (let j = 0; j < NA; j++) P.push(...round[j](i / NU)); for (let i = 0; i < NU; i++) for (let j = 0; j < NA; j++) { const k = i * NA + j, l = i * NA + ((j + 1) % NA); T.push(k, l, k + NA, l, l + NA, k + NA) }
  const C = new Cloth(P, T), at = ([a, u]) => clamp(Math.round(u * NU), 0, NU) * NA + ((Math.round((a / 360) * NA) % NA) + NA) % NA; C.normals()
  for (const [o, ...p] of HOOD_FOLDS) C.fold(p.map(at), o); C.press(); C.normals()
  for (let i = 0; i <= NU; i++) for (let j = 0; j < NA; j++) { const k = i * NA + j, d = i - 19.5; if (abs(d) < 3) { C.c[k * 4] = d * 0.8 + 0.01; C.c[k * 4 + 1] = 0.9 * ss(3, 1.5, abs(d)); C.own[k * 2] = 255 } } C.tidy() // stitching under the rim
  kit.add({ p: P, n: C.N, c: C.c, t: T }, { bone: (x, y) => mixBone('chest', 'neck', 0.55 * ss(0.49, 0.58, y)), tone: CLOTH, core: (x, y, z) => [x * 0.6, lerp(0.42, y, 0.6), z * 0.5], wait: -0.12 })
  for (const s of [-1, 1]) { // eyelets, and the strings with their knots
    const o = { bone: 'chest', tone: 1, core: (x, y, z) => [x * 0.8, y, z * 0.8] }
    kit.add(sweep([[s * 0.04, 0.462, -0.098], [s * 0.043, 0.452, -0.115], [s * 0.045, 0.42, -0.128], [s * 0.05, 0.36, -0.143], [s * 0.047, s > 0 ? 0.27 : 0.295, -0.156]], 34, 7, () => V(0, 0, -1), (u, a) => { const r = u > 0.93 ? 0.0046 : u > 0.89 ? 0.0056 : 0.0033; return [cos(a) * r, sin(a) * r, sin(u * 150 + a), 0.35] }), o)
    kit.add(sweep(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * TAU; return [s * 0.04 + cos(a) * 0.0055, 0.464 + sin(a) * 0.0052, -0.1005 - cos(a) * s * -0.0015] }), 16, 6, (p) => V(p.x - s * 0.04, p.y - 0.464, 0).normalize(), (u, a) => [cos(a) * 0.0018, sin(a) * 0.0018]), { ...o, tone: 0.5, hard: 1 })
  }
}
const HOOD_FOLDS = [ // [degrees, how far from the neck over the rim to the bottom, 0 to 1]
  [{ d: 0.01, w: 0.013, ink: 0.95 }, [22, 0.5], [50, 0.6], [88, 0.67], [128, 0.6], [156, 0.5]], [{ d: 0.009, w: 0.012, ink: 0.85 }, [40, 0.76], [70, 0.83], [104, 0.84], [136, 0.75]], [{ d: 0.008, ink: 0.75 }, [60, 0.53], [84, 0.56], [112, 0.53]], [{ d: 0.007, ink: 0.7 }, [14, 0.64], [34, 0.71], [52, 0.75]], [{ d: 0.007, ink: 0.7 }, [168, 0.62], [148, 0.7], [128, 0.73]],
  [{ d: 0.007, ink: 0.75 }, [-6, 0.5], [-24, 0.62], [-40, 0.78]], [{ d: 0.007, ink: 0.75 }, [186, 0.5], [204, 0.62], [220, 0.78]], [{ d: 0.006, ink: 0.6 }, [4, 0.72], [-14, 0.84], [-30, 0.92]], [{ d: 0.006, ink: 0.6 }, [178, 0.72], [196, 0.84], [212, 0.92]], [{ d: 0.006, ink: 0.55 }, [60, 0.08], [90, 0.16], [120, 0.08]],
]
/* ------------------------------------------------------------------ bare hands: one skin over the bones, meshed once and mirrored */

const BENT = [0.7, 0.85, 0.5], BENT_THUMB = [0.12, 0.3] // how far the joints are bent while it is made: halfway between flat and a fist
const long = (x, y, z) => sqrt(x * x + y * y + z * z) // many times faster than Math.hypot
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25 }
/** Distance to a bar from a to b, thicker at one end than at the other. */
const bar = (x, y, z, a, b, r0, r1) => { const ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (y - a.y) * ey + (z - a.z) * ez) / (ex * ex + ey * ey + ez * ez)); return long(x - a.x - ex * t, y - a.y - ey * t, z - a.z - ez * t) - r0 - (r1 - r0) * t }
/** The surface where f is zero, inside a box, in cells of size s (surface nets). Only looks closely where the surface can be. */
const net = (f, lo, hi, s) => {
  const B4 = 4, n = [0, 1, 2].map((j) => ceil((hi[j] - lo[j]) / s / B4) * B4 + 1), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz).fill(1), ix = (i, j, k) => i + nx * (j + ny * k), reach = s * B4 * 0.88, busy = []
  for (let k = 0; k < nz - 1; k += B4) for (let j = 0; j < ny - 1; j += B4) for (let i = 0; i < nx - 1; i += B4) { const d = f(lo[0] + (i + 2) * s, lo[1] + (j + 2) * s, lo[2] + (k + 2) * s); if (abs(d) > reach) { if (d < 0) for (let c = 0; c <= B4; c++) for (let b = 0; b <= B4; b++) for (let a = 0; a <= B4; a++) { const q = ix(i + a, j + b, k + c); if (D[q] === 1) D[q] = -1 } continue } busy.push([i, j, k]); for (let c = 0; c <= B4; c++) for (let b = 0; b <= B4; b++) for (let a = 0; a <= B4; a++) { const q = ix(i + a, j + b, k + c); if (abs(D[q]) === 1) D[q] = f(lo[0] + (i + a) * s, lo[1] + (j + b) * s, lo[2] + (k + c) * s) } }
  const id = new Int32Array(D.length).fill(-1), P = [], T = [], E8 = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float32Array(8), step = [1, nx, nx * ny]
  const cells = (f) => { for (const [i, j, k] of busy) for (let c = 0; c < B4; c++) for (let b = 0; b < B4; b++) for (let a = 0; a < B4; a++) f(i + a, j + b, k + c) }
  cells((i, j, k) => {
    const o = ix(i, j, k); let neg = 0; for (let c = 0; c < 8; c++) { v[c] = D[o + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * nx * ny]; if (v[c] < 0) neg++ } if (!neg || neg === 8) return
    let x = 0, y = 0, z = 0, m = 0; for (let e = 0; e < 12; e++) { const a = E8[e][0], b = E8[e][1]; if (v[a] < 0 === v[b] < 0) continue; const t = v[a] / (v[a] - v[b]); x += lerp(a & 1, b & 1, t); y += lerp(a >> 1 & 1, b >> 1 & 1, t); z += lerp(a >> 2, b >> 2, t); m++ }
    id[o] = P.length / 3; P.push(lo[0] + (i + x / m) * s, lo[1] + (j + y / m) * s, lo[2] + (k + z / m) * s)
  })
  cells((i, j, k) => { if (!i || !j || !k) return; const o = ix(i, j, k), d = D[o] < 0; for (let e = 0; e < 3; e++) if (d !== D[o + step[e]] < 0) { const u = step[(e + 1) % 3], w = step[(e + 2) % 3], a = id[o - u - w], b = id[o - w], c = id[o - u], g = id[o]; if (a < 0 || b < 0 || c < 0 || g < 0) continue; d ? T.push(a, b, c, b, g, c) : T.push(a, c, b, b, c, g) } })
  return { P, T }
}
let HAND // made once
/** A right hand, from the wrist bone, at rest: { p, n, c, t, b } with b the bones and weights, for each side. */
function* handParts() {
  const turn = (at, q) => { const m = new THREE.Matrix4().makeRotationFromQuaternion(q); return m.setPosition(at.clone().sub(at.clone().applyMatrix4(m))) }, bend = (at, a) => turn(at, new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -a)), mul = (a, b) => a.clone().multiply(b)
  const fingers = FINGERS.map(([z, y, l, k], i) => { // joints as they are while it is made, and the turns that took them there
    const d = i < 4 ? V(0, -1, 0) : V(...THUMB).normalize(), a = V(i < 4 ? 0 : -0.014, y, z), at = (q) => a.clone().addScaledVector(d, q), b = at(l * 0.5), c = at(l * 0.79), e = at(i < 4 ? l - 0.001 : l * 1.1), F = bend(a, i < 4 ? BENT[0] : BENT_THUMB[0]), G = mul(F, bend(b, i < 4 ? BENT[1] : BENT_THUMB[1])), H = i < 4 ? mul(G, bend(c, BENT[2])) : G
    const J = [a.clone(), b.clone().applyMatrix4(F), c.clone().applyMatrix4(G), e.clone().applyMatrix4(H)], dirs = [0, 1, 2].map((q) => J[q + 1].clone().sub(J[q]).normalize()), backs = dirs.map((u) => u.clone().cross(V(0, 0, 1)).negate().normalize()); if (i === 4) backs.forEach((n) => n.set(0.55, 0.1, -0.8)) // the thumb nail looks forward
    dirs.forEach((u, q) => backs[q].addScaledVector(u, -backs[q].dot(u)).normalize()); return { i, k, l, J, M: [F, G, H], dirs, backs, along: dirs.map((u, q) => u.clone().add(q ? dirs[q - 1] : i < 4 ? V(0, -1, 0) : u).normalize()), out: backs.map((u, q) => u.clone().add(backs[max(0, q - 1)]).normalize()) }
  })
  const W0 = V(0.001, 0.07, -0.011), W1 = V(0.001, -0.004, -0.013), W2 = V(0.001, 0.07, 0.011), W3 = V(0.001, -0.004, 0.012), mc = fingers.slice(0, 4).map((f, i) => [V(0.0005, -0.012, lerp(-0.015, 0.015, i / 3)), f.J[0].clone().add(V(-0.001, 0.002, 0))])
  const heel = [V(-0.007, -0.012, 0.015), V(-0.009, -0.07, 0.027)], ball = [V(-0.006, -0.008, -0.014), fingers[4].J[0].clone().add(V(0.002, 0.004, 0.004))], pad = [V(-0.008, -0.078, -0.024), V(-0.008, -0.078, 0.02)], web = [V(-0.007, -0.05, -0.018), V(-0.009, -0.05, -0.036)]
  const palm = (x, y, z) => { let d = smin(bar(x, y, z, W0, W1, 0.0205, 0.0185), bar(x, y, z, W2, W3, 0.0195, 0.0175), 0.014); for (const [a, b] of mc) d = smin(d, bar(x, y, z, a, b, 0.0145, 0.0108), 0.0085); d = smin(d, bar(x, y, z, ...heel, 0.0145, 0.0125), 0.014); d = smin(d, bar(x, y, z, ...ball, 0.0145, 0.0135), 0.016); d = smin(d, bar(x, y, z, ...pad, 0.0095, 0.009), 0.013); return smin(d, bar(x, y, z, ...web, 0.0085, 0.006), 0.016) }
  const one = (f, x, y, z) => { const [a, b, c, e] = f.J, r = f.k * 0.0093, t = f.i === 4; if (!t) z = a.z + (z - a.z) * 0.87; // broader than they are thick
    let d = smin(bar(x, y, z, a, b, r * (t ? 1.12 : 1.12), r * (t ? 0.93 : 0.95)), bar(x, y, z, b, c, r * (t ? 1 : 0.95), r * (t ? 1.02 : 0.86)), 0.003); d = smin(d, bar(x, y, z, c, e, r * (t ? 1.02 : 0.87), r * (t ? 0.74 : 0.72)), 0.003); const kn = f.kn ||= [b, c].map((p, q) => p.clone().addScaledVector(f.backs[q].clone().add(f.backs[q + 1]).normalize(), r * 0.2)), pb = f.pb ||= f.J[0].clone().addScaledVector(V(1, 0, 0), 0.0016); if (!t) { const m = f.mid ||= a.clone().lerp(b, 0.52), w = (x - m.x) ** 2 + (y - m.y) ** 2 + (z - m.z) ** 2; d = smin(d + 0.0007 * exp(-w / 1.3e-4), long(x - kn[0].x, y - kn[0].y, abs(z - kn[0].z) - 0.0015) - r * 0.86, 0.0028); d = smin(d, long(x - pb.x, y - pb.y, z - pb.z) - 0.0112, 0.006) } return d }
  const all = (x, y, z) => { const q = palm(x, y, z); let d = q; for (const f of fingers) { const m = f.J[1], far = long(x - m.x, y - m.y, z - m.z) - 0.056; if (far > d + 0.008 || far > 0.02) { d = min(d, far); continue } d = min(d, smin(q, one(f, x, y, z), 0.0075)) } return d }
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const f of fingers) for (const p of f.J) p.toArray().forEach((v, j) => { lo[j] = min(lo[j], v - 0.016); hi[j] = max(hi[j], v + 0.016) }); hi[1] = 0.05; lo[0] = min(lo[0], -0.03); hi[0] = max(hi[0], 0.03); hi[2] = max(hi[2], 0.05)
  yield; const { P, T } = net(all, lo, hi, 0.0024), n = [], c = [], b = [], p = V(), nn = V(), q = V(), W = new THREE.Matrix4()
  yield; let N = facing(P, T); for (let k = 0; k < P.length; k += 3) { const d = all(P[k], P[k + 1], P[k + 2]); for (let j = 0; j < 3; j++) P[k + j] -= N[k + j] * d } N = facing(P, T) // onto the true surface
  for (let k = 0; k < P.length; k += 3) {
    if (k % 1536 === 0) yield
    p.fromArray(P, k); nn.fromArray(N, k)
    let f = fingers[0], m = 1e9; for (const g of fingers) { const d = one(g, p.x, p.y, p.z); if (d < m) { m = d; f = g } } // whose finger is this
    const turned = (j, r) => ss(-r, r, q.copy(p).sub(f.J[j]).dot(f.along[j])), thumb = f.i === 4, near = ss(0.012, 0.002, m)
    const wf = turned(0, thumb ? 0.016 : 0.011) * near, wg = turned(1, 0.0062) * near, wh = thumb ? 0 : turned(2, 0.005) * near, arm = p.y > 0 ? ss(-0.004, 0.034, p.y) : 0, ws = [1 - wf, wf * (1 - wg), wf * wg * (1 - wh), wf * wg * wh]
    const o = W.elements; for (let i = 0; i < 16; i++) o[i] = ws[0] * I4.elements[i] + ws[1] * f.M[0].elements[i] + ws[2] * f.M[1].elements[i] + ws[3] * f.M[2].elements[i]
    // ink: wrinkles over the joints, nails, tendons, the lines of the palm
    let c1 = 1, g1 = 0, c2 = 1, g2 = 0; const J = (j) => [q.copy(p).sub(f.J[j]).dot(f.along[j]), nn.dot(f.out[j])]
    if (near > 0.5 && !thumb) { const [t1, k1] = J(1), [t2, k2] = J(2); if (abs(t1) < 0.006) { c1 = (abs(t1 + 0.0004) - 0.0019) * 420; g1 = 0.62 * ss(0.6, 0.92, k1) * ss(0.006, 0.003, abs(t1)) } else if (abs(t2) < 0.004) { c1 = t2 * 420; g1 = 0.5 * ss(0.6, 0.92, k2) * ss(0.004, 0.002, abs(t2)) } if (k1 < 0 && abs(t1) < 0.005) { c2 = t1 * 400; g2 = 0.55 * ss(0, -0.5, k1) * ss(0.005, 0.002, abs(t1)) } }
    if (thumb && near > 0.5) { const [t1, k1] = J(1); if (abs(t1) < 0.006) { c1 = (abs(t1) - 0.0019) * 420; g1 = 0.55 * ss(0.3, 0.7, abs(k1)) * ss(0.006, 0.003, abs(t1)) } }
    { const j = thumb ? 1 : 2, e = v6.copy(p).sub(f.J[3]), u = e.dot(f.dirs[j]), s = e.dot(q.copy(f.dirs[j]).cross(f.backs[j])), bk = nn.dot(f.backs[j]), r = f.k * 0.0091; if (near > 0.5 && u > -0.0125 && bk > 0.1) { const el = (abs((u + 0.0035) / 0.0072) ** 2.6 + abs(s / (r * 0.66)) ** 2.6) ** (1 / 2.6); if (el < 1.5) { c2 = (el - 1) * 3; g2 = 0.6 * ss(0.15, 0.4, bk) * ss(1.5, 1.2, el) } } }
    if (near < 0.6 && nn.x > 0.3 && p.y < -0.018) { let bd = 9; mc.forEach(([a, e], i) => { const t = clamp((p.y - a.y) / (e.y - a.y)), z = p.z - lerp(a.z, e.z, t); if (abs(z) < abs(bd)) { bd = z; g2 = 0.4 * ss(0.25, 0.5, t) * ss(1, 0.8, t) } }); c2 = (bd - 0.002) * 260; g2 *= ss(0.007, 0.004, abs(bd)) }
    if (near < 0.7 && nn.x < -0.35) { const l1 = p.y + 0.073 + 5 * (p.z + 0.012) ** 2 * (p.z < -0.012 ? 6 : 1), l2 = hypot(p.y + 0.035, p.z + 0.04) - 0.036; if (abs(l1) < 0.006) { c1 = l1 * 300; g1 = 0.5 * ss(0.006, 0.003, abs(l1)) } if (abs(l2) < 0.006) { c2 = l2 * 300; g2 = 0.6 * ss(0.006, 0.003, abs(l2)) * ss(-0.075, -0.06, p.y) } }
    W.invert(); p.applyMatrix4(W).toArray(P, k); nn.transformDirection(W); n.push(nn.x, nn.y, nn.z); c.push(c1, g1, c2, g2)
    b.push(arm > 0 ? ['hand', 1 - arm, 'fore', arm] : [`f${f.i}`, ws[1], `g${f.i}`, ws[2], ...(thumb ? ['hand', ws[0]] : [`h${f.i}`, ws[3], 'hand', ws[0]])])
  }
  const full = {}; return { p: P, n, c, t: T, b: Object.fromEntries(SIDES.map(([S]) => [S, b.map((a) => a.map((v) => (typeof v === 'string' ? (full[v + S] ||= v + S) : v)))])) }
}
function* bareHand(kit, S, s, tone) {
  const h = (HAND ||= yield* handParts()), X = 0.2 * s, Y = -0.115; kit.add({ p: h.p.map((v, i) => (i % 3 === 0 ? X + s * v : i % 3 === 1 ? Y + v : v)), n: h.n.map((v, i) => (i % 3 ? v : v * s)), c: h.c, t: h.t }, { bone: (x, y, z, k) => h.b[S][k], tone, core: (x, y, z) => [X + (x - X) * 0.5, Y + (y - Y) * 0.8, z * 0.7] })
}

/* ------------------------------------------------------------------ clothes */

/** The skull: `scalp` gives the point of it in a direction from its middle. */
const SKULL = V(0, 0.712, 0), scalp = (d, k = 1) => V(d.x * 0.077 * k, SKULL.y + d.y * 0.108 * k, d.z * 0.096 * k)

/** Kartik at the desk: oversized pale hoodie with the hood down, dark curls, headphones, glasses. The print on the back is drawn by the shader. */
function* clothesParts(hair) {
  const kit = new Kit(), CLOTH = 0.92, JEAN = 0.3, STAY = 9, core = (x, y, z) => [x * 0.8, y, z * 0.8] // STAY: does not shrink when the suit comes
  yield* hoodie(kit, CLOTH)
  // neck, and a face that is only a shape
  const skin = { wait: STAY, tone: 0.17, bone: (x, y) => mixBone('neck', 'head', ss(0.53, 0.6, y)) }
  yield; kit.add(grid(16, 32, (u, a) => { const s = sin(a), k = 1 + 0.16 * ss(0.4, 0, u) * (s > 0 ? 1 : 0.5) + 0.05 * ss(0.7, 1, u), t = (s < 0 ? 1 : -1) * (abs(cos(a)) - lerp(0.2, 0.86, u)); return [cos(a) * 0.052 * k, lerp(0.44, 0.65, u), s * 0.056 * k + 0.012 - 0.003 * ss(0.3, 0, abs(cos(a))) * (s < 0 ? 1 : 0) * ss(0.2, 0.5, u), s < 0 ? t * 6 : 1, s < 0 ? 0.7 * ss(0, 0.15, u) * ss(0.95, 0.7, u) : 0] }), { ...skin, tone: 0.26 }) // with the two cords that run down to the collar bones
  yield; const shell = (k, f) => grid(28, 36, (u, a) => { const y = cos(u * PI), r = sin(u * PI), d = V(cos(a) * r, y, sin(a) * r), j = ss(0, -1, y), q = scalp(d, k * f(d)); return [q.x * (1 - 0.14 * j), q.y - 0.014 * j, q.z * (d.z > 0 ? 1 - 0.42 * j : 1) - 0.034 * ss(-0.3, -1, y)] })
  yield; kit.add(shell(1, () => 1), skin); yield; const cap = shell(1.07, (d) => (hairy(d.x, d.y, d.z) ? 1 : 0.86)); yield; cap.c = cap.c.map((_, i) => (i % 4 < 2 ? 0.5 : 0)); yield; kit.add(cap, { ...skin, hard: 2, bone: 'head' }) // the depths of the hair: black
  yield; const curly = yield* hairParts(hair); yield; kit.add(curly, { bone: 'head', wait: STAY, hard: 2, tone: 0.4 })
  // headphones
  const phones = { bone: 'head', wait: STAY, hard: 1 }
  yield; const over = (k, w, h, tone, dy = 0, m = 48, c) => kit.add(sweep([[-0.107, 0.735, 0.006], [-0.107, 0.77, 0.006], [-0.088, 0.826, 0.006], [-0.046, 0.86, 0.006], [0, 0.869, 0.006], [0.046, 0.86, 0.006], [0.088, 0.826, 0.006], [0.107, 0.77, 0.006], [0.107, 0.735, 0.006]].map(([x, y, z]) => [x * k, 0.75 + (y - 0.75) * k + dy, z]), m, 16, (p) => V(p.x, p.y - 0.75, 0), (u, a) => { const q = u === 0 || u === 1 ? 0.2 : 1, x = cos(a), z = sin(a); return [sign(x) * abs(x) ** 0.6 * h * q, sign(z) * abs(z) ** 0.5 * w * q, ...(c ? c(u, a) : [])] }), { ...phones, tone })
  yield; over(1.012, 0.0135, 0.003, 0.46, 0, 48, (u, a) => [(abs(sin(a)) - 0.8) * 5, cos(a) > 0 ? 0.6 : 0]); over(0.962, 0.0115, 0.0055, 0.2, 0.001, 72, (u) => [sin(u * 130), u > 0.2 && u < 0.8 ? 0.5 : 0]) // a sprung band, stitched, and the quilted pad under it
  yield; for (const [S, s] of SIDES) {
    const cup = M(s * 0.078, 0.704, 0.008, 0, s * 0.08, -s * PI / 2 - s * 0.04, 1.2, 1, 1)
    const pad = curve([0, 0.021, 0.004], [0.2, 0.024, -0.002], [0.5, 0.036, -0.002], [0.75, 0.0435, 0.004], [0.9, 0.043, 0.013], [1, 0.037, 0.017])
    kit.add(grid(12, 44, (u, a) => { const [r, y] = pad(u), w = 1 + 0.018 * sin(a * 11 + 2 * sin(a * 3)) * sin(u * PI); return [cos(a) * r * w, y, sin(a) * r * w, sin(a * 11 + 2 * sin(a * 3)), 0.45 * sin(u * PI)] }), { ...phones, hard: 0, m: cup, tone: 0.2 }) // the soft ring, creased
    kit.add(lathe([[0.034, 0.016], [0.0412, 0.018], [0.0412, 0.0215], [0.0398, 0.0215], [0.0398, 0.0235], [0.0412, 0.0235], [0.0412, 0.032], [0.0385, 0.0375], [0.0335, 0.041], [0.0335, 0.0395], [0.031, 0.0395], [0.031, 0.043], [0.022, 0.0452], [0.012, 0.0458], [0.012, 0.0445], [0, 0.0445]], 44), { ...phones, m: cup, tone: 0.34 })
    // the fork that holds the cup, its two pins, and the sliding arm with its notches
    kit.add(sweep(Array.from({ length: 11 }, (_, i) => { const a = lerp(-0.12, PI + 0.12, i / 10); return [s * (0.107 + 0.012 * sin(a) * 0.4), 0.704 + sin(a) * 0.0475, 0.008 + cos(a) * 0.0475] }), 30, 8, (p) => V(s, 0, 0), (u, a) => { const q = u === 0 || u === 1 ? 0.3 : 1; return [cos(a) * 0.0026 * q, sin(a) * 0.0042 * q] }), { ...phones, tone: 0.5 })
    for (const z of [-1, 1]) kit.add(lathe([[0.0055, 0], [0.0055, 0.004], [0.0035, 0.0052], [0, 0.0052]], 12), { ...phones, m: M(s * 0.1075, 0.7, 0.008 + z * 0.0475, 0, 0, -s * PI / 2), tone: 0.6 })
    kit.add(box(0.007, 0.034, 0.017, 0.003), { ...phones, m: M(s * 0.1115, 0.764, 0.006), tone: 0.46 }); for (const y of [0.756, 0.763, 0.77]) kit.add(box(0.002, 0.0016, 0.01, 0.0006), { ...phones, m: M(s * 0.1152, y, 0.006), tone: 0.1 })
    // glasses: the rims are what catches the light
    const rim = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU, c = cos(a), q = sin(a), x = s * 0.0345 + sign(c) * abs(c) ** 0.72 * 0.028; rim.push([x, 0.714 + sign(q) * abs(q) ** 0.72 * 0.0225, -0.107 + abs(x) * 0.16]) }
    const wire = { ...phones, tone: 1.7 }, thin = (r, w = r) => (u, a) => { const c = cos(a), q = sin(a); return [sign(c) * abs(c) ** 0.6 * r, sign(q) * abs(q) ** 0.6 * w] }; kit.add(sweep(rim, 52, 8, (p) => V(p.x - s * 0.0345, p.y - 0.714, 0).normalize(), thin(0.0019, 0.0033)), wire)
    kit.add(sweep([[s * 0.064, 0.722, -0.0975], [s * 0.077, 0.7225, -0.07], [s * 0.083, 0.719, -0.02], [s * 0.082, 0.704, 0.004]], 18, 8, () => V(1, 0, 0), (u, a) => thin(0.0014, lerp(0.0036, 0.0022, ss(0, 0.5, u)))(u, a)), wire); kit.add(box(0.005, 0.0085, 0.0075, 0.0015), { ...wire, m: M(s * 0.0635, 0.722, -0.0975, 0, -s * 0.5, 0) }) // temples, wide at the hinge
    kit.add(sweep([[s * 0.0085, 0.713, -0.105], [s * 0.0105, 0.709, -0.1], [s * 0.0095, 0.704, -0.098]], 6, 6, () => V(1, 0, 0), thin(0.0009)), { ...wire, tone: 1 }); if (s > 0) kit.add(sweep([[-0.0085, 0.7185, -0.1065], [-0.004, 0.7225, -0.1085], [0.004, 0.7225, -0.1085], [0.0085, 0.7185, -0.1065]], 10, 8, () => V(0, 1, 0), thin(0.0017, 0.0022)), wire)
    yield; yield* bareHand(kit, S, s, 0.74); yield
    // trousers and socks
    const lx = 0.1 * s, PR = curve([0, 0.096], [0.1, 0.093], [0.25, 0.083], [0.43, 0.071], [0.55, 0.069], [0.7, 0.064], [0.79, 0.063], [0.825, 0.06], [0.835, 0.03])
    kit.add(limb({ x: lx, y: -0.03, R: PR, len: 0.835, nu: 108, na: 36, fold: folds({ len: 0.036, warp: 3, seed: 50 + s, gate: 0.36, tilt: 13 }), amp: (m) => 0.011 * (0.35 + 0.8 * exp(-(((m - 0.43) / 0.07) ** 2)) + 0.7 * exp(-(((m - 0.05) / 0.07) ** 2)) + 1.1 * ss(0.7, 0.8, m)), seam: 0.9 }), { bone: legBone(S), tone: JEAN, core: (a, b, c) => [lx + (a - lx) * 0.7, b, c * 0.7] })
    kit.add(grid(22, 24, (u, a) => { const q = footShape(0.86, 0.95, 0.072, -0.178, -0.078)(u, a); return [...q, sin(u * 40), u > 0.2 && u < 0.4 ? 0.4 : 0, (u - 0.8) * 9, 0.8] }), { bone: toeBone(S), tone: 0.9, m: M(lx, -0.88, 0), dir: [0, 0.2, 1], core: (a, b, c) => [lx + (a - lx) * 0.7, lerp(-0.88, b, 0.8), c * 0.8] })
  }
  yield; const J = curve([-0.15, 0.001, 0.001, 0.001], [-0.14, 0.06, 0.05, 0.05], [-0.11, 0.125, 0.092, 0.1], [-0.05, 0.168, 0.115, 0.126], [0.04, 0.16, 0.112, 0.118])
  kit.add(trunk({ K: J, y0: -0.15, y1: 0.03, nu: 22, na: 48, fold: folds({ len: 0.04, seed: 77, gate: 0.4, tilt: 12, k: 9 }), amp: () => 0.007 }), { bone: 'hips', tone: JEAN, core })
  const { position: P, aA } = kit.a; for (let i = 0; i < P.length / 3; i++) if (aA[i * 4 + 1] === STAY) P[i * 3 + 1] -= 0.014 * ss(0.54, 0.6, P[i * 3 + 1]) // settle the head on the neck
  return kit.build()
}

/* ------------------------------------------------------------------ suit */

function* suitParts() {
  const kit = new Kit(), WHITE = 0.96, HARD = 0.86, METAL = 0.68, DARK = 0.26, late = (x, y) => 0.1 * ss(0.15, 0.35, abs(y - 0.28))
  const T = curve([-0.15, 0.001, 0.001, 0.001], [-0.14, 0.07, 0.06, 0.06], [-0.105, 0.145, 0.115, 0.125], [-0.04, 0.196, 0.143, 0.152], [0.05, 0.206, 0.152, 0.156], [0.13, 0.196, 0.15, 0.15], [0.24, 0.208, 0.16, 0.156], [0.35, 0.218, 0.155, 0.152], [0.43, 0.222, 0.138, 0.14], [0.475, 0.188, 0.124, 0.128], [0.51, 0.142, 0.122, 0.125], [0.53, 0.13, 0.12, 0.12])
  yield; kit.add(trunk({ K: T, y0: -0.15, y1: 0.53, nu: 104, na: 84, fold: folds({ len: 0.036, warp: 2.8, seed: 5, gate: 0.26, tilt: 10, k: 9 }), amp: (y) => 0.012 * (0.75 + 0.5 * exp(-(((y - 0.1) / 0.09) ** 2))) }), { bone: spineBone, tone: WHITE, wait: late, core: (x, y, z) => [x * 0.7, y, z * 0.65] })
  // neck: soft ribs, then a metal ring that turns with the helmet
  yield; kit.add(grid(24, 48, (u, a) => { const w = sin(u * 4 * PI), r = lerp(0.158, 0.146, u) + 0.009 * (sqrt(abs(w)) - 0.6); return [cos(a) * r, lerp(0.455, 0.553, u), sin(a) * r * 0.97, w, 0.9] }), { bone: (x, y) => mixBone('chest', 'head', ss(0.475, 0.55, y)), tone: HARD, wait: 0.2, core: (x, y, z) => [x * 0.6, 0.46, z * 0.6] })
  const ringCore = (x, y, z) => [x * 0.6, 0.5, z * 0.6]
  kit.add(lathe([[0.13, 0.543], [0.158, 0.543], [0.158, 0.552], [0.168, 0.552], [0.168, 0.57], [0.16, 0.57], [0.16, 0.579], [0.152, 0.579], [0.152, 0.588], [0.12, 0.588]], 48), { bone: 'head', tone: METAL, wait: 0.28, core: ringCore })
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; kit.add(box(0.034, 0.03, 0.016, 0.003), { m: M(cos(a) * 0.17, 0.562, sin(a) * 0.17, 0, PI / 2 - a, 0), bone: 'head', tone: HARD, wait: 0.3, core: ringCore }) }
  // helmet
  const C = HEAD, OPEN = 0.95, hc = (x, y, z) => [x * 0.55, 0.52, z * 0.55], H = { bone: 'head', core: hc, mark: 1 }
  kit.add(grid(30, 48, (u, a) => { const g = lerp(OPEN, PI, u), r = 0.195 * sin(g); return [C.x + cos(a) * r, C.y + sin(a) * r, C.z - cos(g) * 0.195] }), { ...H, tone: WHITE })
  const face = M(C.x, C.y, C.z, -PI / 2, 0, 0)
  kit.add(lathe([[0.17, 0.082], [0.18, 0.088], [0.18, 0.106], [0.173, 0.106], [0.173, 0.122], [0.16, 0.122], [0.16, 0.115], [0.149, 0.115], [0.149, 0.09]], 56), { ...H, m: face, tone: HARD })
  const onHead = (g, x, lift = 0.195) => [C.x + x, C.y + cos(g) * lift, C.z + sin(g) * lift], fromHead = (p) => V(p.x * 0.2, p.y - C.y, p.z - C.z)
  kit.add(strap([-0.42, 0, 0.5, 1, 1.5, 2, 2.35].map((g) => onHead(g, 0)), 0.062, 0.018, fromHead, 26), { ...H, tone: HARD })
  for (const x of [-0.019, 0.019]) kit.add(strap([-0.38, 0.1, 0.6, 1.1, 1.6, 2.1].map((g) => onHead(g, x, 0.2)), 0.008, 0.016, fromHead, 22), { ...H, tone: METAL })
  kit.add(box(0.1, 0.05, 0.03, 0.008, 2), { ...H, m: M(...onHead(1.92, 0, 0.2), 1.92 - PI / 2, 0, 0), tone: HARD }) // little vent at the back
  for (const y of [-0.012, 0, 0.012]) kit.add(box(0.07, 0.005, 0.01, 0.002), { ...H, m: M(...onHead(1.92 - y * 5, 0, 0.213), 1.92 - PI / 2, 0, 0), tone: DARK })
  for (const [, s] of SIDES) {
    const e = M(C.x + s * 0.178, C.y - 0.005, C.z + 0.022, 0, 0, -s * PI / 2)
    kit.add(lathe([[0.056, 0], [0.056, 0.016], [0.05, 0.022], [0.036, 0.022], [0.036, 0.018], [0.03, 0.018], [0.03, 0.028], [0, 0.028]], 28), { ...H, m: e, tone: HARD })
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; kit.add(lathe([[0.004, 0], [0.004, 0.0045], [0, 0.0045]], 6), { ...H, m: e.clone().multiply(M(cos(a) * 0.043, 0.021, sin(a) * 0.043)), tone: DARK }) }
    kit.add(strap([[s * 0.178, C.y - 0.02, C.z - 0.02], [s * 0.183, C.y - 0.05, C.z - 0.07], [s * 0.158, C.y - 0.085, C.z - 0.1]], 0.022, 0.02, (p) => V(p.x, 0, 0), 8), { ...H, tone: METAL })
  }
  yield; makePack(kit, { WHITE, HARD, METAL, DARK })
  // chest: strap yoke, small box, control box with knobs, hoses round to the pack
  yield; const chest = { bone: 'chest', core: (x, y, z) => [x * 0.6, lerp(0.3, y, 0.7), z * 0.5] }, knob = (x, y, z, r, tone, h = 0.02) => { const m = M(x, y, z, -PI / 2, 0, 0); kit.add(lathe([[r * 1.35, 0], [r * 1.35, 0.005], [r, 0.005], [r * 0.92, h], [0, h]], 16), { ...chest, m, tone, wait: 0.34 }); kit.add(box(r * 0.3, 0.004, r * 1.5, 0.001), { ...chest, m: M(x, y, z - h, -PI / 2, 0, 0).multiply(M(0, 0, 0, 0, x * 40, 0)), tone: 0.95, wait: 0.34 }) }
  kit.add(box(0.225, 0.13, 0.085, 0.014, 2), { ...chest, m: M(0, 0.285, -0.18), tone: HARD, wait: 0.24 })
  kit.add(box(0.19, 0.1, 0.012, 0.004), { ...chest, m: M(0, 0.283, -0.224), tone: WHITE, wait: 0.28 })
  knob(-0.055, 0.303, -0.23, 0.0165, DARK); knob(0.002, 0.303, -0.23, 0.0165, DARK); knob(-0.055, 0.257, -0.23, 0.0165, DARK); knob(0.058, 0.257, -0.23, 0.012, METAL)
  kit.add(box(0.05, 0.03, 0.008, 0.002), { ...chest, m: M(0.058, 0.304, -0.231), tone: 0.1, wait: 0.3 })
  for (const x of [-0.012, 0.003, 0.018]) kit.add(box(0.006, 0.02, 0.018, 0.002), { ...chest, m: M(x, 0.256, -0.236, 0.4, 0, 0), tone: METAL, wait: 0.34 })
  kit.add(box(0.12, 0.066, 0.055, 0.01, 2), { ...chest, m: M(0, 0.39, -0.165, 0.18, 0, 0), tone: HARD, wait: 0.26 }); kit.add(box(0.075, 0.034, 0.01, 0.002), { ...chest, m: M(0, 0.392, -0.194, 0.18, 0, 0), tone: 0.12, wait: 0.3 })
  kit.add(box(0.09, 0.022, 0.05, 0.006), { ...chest, m: M(0, 0.21, -0.175), tone: METAL, wait: 0.28 })
  yield; for (const [S, s] of SIDES) {
    kit.add(strap([[s * 0.13, 0.42, 0.18], [s * 0.128, 0.492, 0.1], [s * 0.132, 0.505, 0.02], [s * 0.128, 0.465, -0.09], [s * 0.112, 0.4, -0.16], [s * 0.095, 0.34, -0.185]], 0.046, 0.02, awayFrom(0, 0.25, 0, 1), 26), { ...chest, tone: HARD, wait: 0.2 })
    kit.add(box(0.058, 0.03, 0.022, 0.005), { ...chest, m: M(s * 0.12, 0.428, -0.142, 0.75, 0, 0), tone: METAL, wait: 0.26 })
    const pts = [[s * 0.1, 0.262, -0.2], [s * 0.142, 0.235, -0.222], [s * 0.185, 0.15, -0.205], [s * 0.216, 0.075, -0.12], [s * 0.226, 0.05, 0], [s * 0.226, 0.07, 0.11], [s * 0.222, 0.12, 0.2]]
    kit.add(hose(pts, 0.0195, 34, awayFrom(0, 0, 0)), { ...chest, tone: 0.62, wait: 0.3 })
    kit.add(lathe([[0.026, 0], [0.026, 0.012], [0.022, 0.012], [0.022, 0.026], [0, 0.026]], 16), { ...chest, m: M(s * 0.094, 0.262, -0.194, 0, 0, -s * 1.9).multiply(M(0, 0, 0, 0.35, 0, 0)), tone: METAL, wait: 0.28 })
    // arm
    const x = 0.2 * s, near = (a, b, c) => [x + (a - x) * 0.55, b, c * 0.55], along = (a, y) => 0.06 + 0.26 * ss(0.45, -0.1, y)
    const R = curve([0, 0.089], [0.08, 0.087], [0.18, 0.08], [0.28, 0.077], [0.38, 0.072], [0.46, 0.064], [0.5, 0.054], [0.515, 0.03])
    kit.add(limb({ x, y: 0.42, R, top: 0.8, slope: 0.5, len: 0.515, nu: 98, na: 44, fold: folds({ len: 0.031, warp: 2.4, seed: 100 + s * 7, gate: 0.16, tilt: 12 }), amp: (m) => 0.0115 * (0.45 + 0.65 * ss(0.0, 0.1, m) + 0.35 * exp(-(((m - 0.28) / 0.08) ** 2))) }), { bone: armBone(S), tone: WHITE, wait: along, core: near })
    kit.add(lathe([[0.03, -0.045], [0.058, -0.045], [0.058, -0.053], [0.065, -0.053], [0.065, -0.069], [0.058, -0.069], [0.058, -0.078], [0.03, -0.078]], 28), { m: M(x), bone: 'fore' + S, tone: METAL, wait: 0.33, core: near })
    kit.add(grid(16, 28, (u, a) => { const w = sin(u * 3 * PI), r = curve([0, 0.057], [0.3, 0.054], [0.7, 0.047], [1, 0.034])(u)[0] + 0.004 * (sqrt(abs(w)) - 0.6); return [x + cos(a) * r * 0.92, lerp(-0.074, -0.148, u), sin(a) * r, w, 0.8] }), { bone: (a, y) => mixBone('fore' + S, 'hand' + S, ss(-0.085, -0.125, y)), tone: WHITE, wait: 0.34, core: near })
    hand(kit, S, s, { r: 0.0142, pw: 0.05, ph: 0.108, pd: 0.096, tone: 0.8, wait: 0.36 })
    // leg, thigh pocket, knee pad
    const lx = 0.1 * s, lnear = (a, b, c) => [lx + (a - lx) * 0.6, b, c * 0.6], down = (a, y) => 0.08 + 0.26 * ss(-0.05, -0.8, y)
    const LR = curve([0, 0.126], [0.1, 0.123], [0.25, 0.112], [0.43, 0.102], [0.56, 0.1], [0.7, 0.092], [0.79, 0.086], [0.825, 0.078], [0.84, 0.04])
    kit.add(limb({ x: lx, y: -0.03, R: LR, len: 0.84, nu: 146, na: 52, cap: 9, fold: folds({ len: 0.033, warp: 2.7, seed: 200 + s * 9, gate: 0.2, tilt: 9, k: 12 }), amp: (m) => 0.0125 * (0.62 + 0.4 * exp(-(((m - 0.43) / 0.09) ** 2)) + 0.3 * ss(0.62, 0.78, m)) }), { bone: legBone(S), tone: WHITE, wait: down, core: lnear })
    const onLeg = (m0, m1, a0, a1) => (u, v) => { const m = lerp(m0, m1, u), a = lerp(a0, a1, v), r = LR(m)[0], n = s > 0 ? a : PI - a; return [[lx + cos(n) * r, -0.03 - m, sin(n) * r], [cos(n), 0, sin(n)]] }
    kit.add(patch(onLeg(0.14, 0.31, -1.2, -0.1), 10, 10, 0.014, 0.3), { bone: legBone(S), tone: HARD, wait: 0.26, core: lnear })
    // boot
    const foot = { bone: toeBone(S), wait: 0.38, core: (a, b, c) => [lx + (a - lx) * 0.6, lerp(-0.88, b, 0.6), c * 0.7] }, up = footShape(1.18, 1.05, 0.094, -0.222, -0.058)
    kit.add(grid(30, 32, (u, a) => { const q = up(u, a), c = folds({ len: 0.026, warp: 2, seed: 300 + s, gate: 0.4, k: 14 })(q[0], q[2], q[1]), h = 1 + (c[0] - 0.72) * 0.07 * ss(0.8, 0.6, u); return [q[0] * h, q[1], q[2], c[1], u < 0.7 ? c[2] : 0, (u - 0.76) * 9, 1] }), { ...foot, m: M(lx, -0.88, 0), tone: 0.8, dir: [0, 0.25, 1] })
    const sole = (a) => { const z = -cos(a), u = (1 - z) / 2, w = curve([0, 0.05], [0.25, 0.058], [0.5, 0.058], [0.75, 0.07], [1, 0.064])(u)[0]; return [sign(sin(a)) * abs(sin(a)) ** 0.62 * w, z * 0.162] }
    kit.add(lathe([[0, -0.05], [1, -0.05], [1.03, -0.054], [1.03, -0.066], [0.985, -0.066], [0.985, -0.07], [0, -0.07]], 40, sole), { ...foot, m: M(lx, -0.88, -0.064), tone: 0.42 })
    for (let i = 0; i < 9; i++) { const z = 0.13 - i * 0.0325, w = [0.07, 0.094, 0.1, 0.1, 0.1, 0.11, 0.122, 0.122, 0.1][i]; for (const e of i > 0 && i < 8 ? [-1, 1] : [0]) kit.add(box(e ? w * 0.46 : w, 0.016, 0.02, 0.003), { ...foot, m: M(lx + e * w * 0.27, -0.952, z - 0.064, 0, e * 0.3, 0), tone: 0.42 }) }
    kit.add(grid(6, 30, (u, a) => { const r = 0.076 + 0.007 * sqrt(max(0, 1 - (2 * u - 1) ** 2)); return [lx + cos(a) * r * (u === 0 || u === 1 ? 0.8 : 1), lerp(-0.815, -0.838, u), sin(a) * r * (u === 0 || u === 1 ? 0.8 : 1)] }), { ...foot, bone: (a, y) => mixBone('shin' + S, 'foot' + S, 0.35), tone: METAL })
  }
  yield; return kit.build()
}

/** The backpack: what we look at for most of the film. */
const makePack = (kit, { WHITE, HARD, METAL, DARK }) => {
  let n = 0; const P = (g, x, y, z, tone, wait = 0.12, r = [0, 0, 0]) => kit.add(g, { m: M(x, y, z, ...r), bone: 'chest', tone, wait: wait + rnd(n++) * 0.1, core: (a, b, c) => [a * 0.62, 0.23 + (b - 0.23) * 0.7, 0.09 + (c - 0.17) * 0.1] })
  const BACK = [-PI / 2 + PI, 0, 0], bolts = (x, y, w, h, z) => { for (const i of [-1, 1]) for (const j of [-1, 1]) P(lathe([[0.0065, 0], [0.0065, 0.005], [0, 0.005]], 7), x + i * w, y + j * h, z, DARK, 0.3, BACK) }
  P(box(0.34, 0.4, 0.07, 0.012), 0, 0.24, 0.15, DARK, 0.08)
  P(box(0.42, 0.45, 0.165, 0.03, 3), 0, 0.2, 0.252, WHITE)
  P(box(0.352, 0.105, 0.135, 0.028, 3), 0, 0.468, 0.242, HARD, 0.18)
  P(box(0.3, 0.06, 0.12, 0.016, 2), 0, -0.045, 0.245, HARD, 0.18)
  for (const s of [-1, 1]) {
    P(box(0.05, 0.36, 0.11, 0.018, 2), s * 0.224, 0.215, 0.25, HARD, 0.2); for (const y of [0.1, 0.215, 0.33]) P(box(0.054, 0.016, 0.116, 0.004), s * 0.225, y, 0.25, METAL, 0.28)
    P(lathe([[0.03, 0], [0.03, 0.014], [0.024, 0.014], [0.024, 0.03], [0, 0.03]], 18), s * 0.218, 0.07, 0.215, METAL, 0.28, [0, 0, -s * PI / 2])
    P(lathe([[0.022, 0], [0.022, 0.018], [0.03, 0.018], [0.034, 0.05], [0.026, 0.05], [0.022, 0.03], [0, 0.03]], 18), s * 0.085, -0.07, 0.25, METAL, 0.3, [PI, 0, 0]) // nozzles
    P(lathe([[0.036, 0], [0.036, 0.01], [0.028, 0.01], [0.028, 0.022], [0.034, 0.022], [0.034, 0.03], [0, 0.03]], 20), s * 0.105, 0.517, 0.25, METAL, 0.3)
  }
  // upper hatch with a handle and two ports
  P(box(0.372, 0.176, 0.022, 0.007, 2), 0, 0.318, 0.336, HARD, 0.24); bolts(0, 0.318, 0.171, 0.073, 0.346)
  P(box(0.17, 0.092, 0.012, 0.004), 0, 0.306, 0.348, WHITE, 0.28); P(box(0.12, 0.012, 0.012, 0.003), 0, 0.33, 0.354, DARK, 0.32); P(box(0.12, 0.012, 0.012, 0.003), 0, 0.306, 0.354, DARK, 0.32); P(box(0.08, 0.012, 0.012, 0.003), -0.02, 0.282, 0.354, DARK, 0.32)
  P(sweep([[-0.075, 0.372, 0.34], [-0.07, 0.376, 0.372], [0, 0.377, 0.38], [0.07, 0.376, 0.372], [0.075, 0.372, 0.34]], 20, 8, () => V(0, 1, 0), (u, a) => [cos(a) * 0.0075, sin(a) * 0.0075]), 0, 0, 0, METAL, 0.32)
  for (const s of [-1, 1]) { P(lathe([[0.033, 0], [0.033, 0.01], [0.026, 0.01], [0.026, 0.005], [0, 0.005]], 22), s * 0.131, 0.318, 0.346, METAL, 0.3, BACK); P(lathe([[0.013, 0], [0.011, 0.016], [0, 0.016]], 12), s * 0.131, 0.318, 0.349, DARK, 0.32, BACK) }
  // lower left: cooling fins. Lower right: the big valve
  P(box(0.178, 0.176, 0.02, 0.006, 2), -0.097, 0.108, 0.336, HARD, 0.24); bolts(-0.097, 0.108, 0.077, 0.075, 0.345); P(box(0.13, 0.13, 0.006, 0.002), -0.097, 0.108, 0.346, DARK, 0.28)
  for (let i = 0; i < 6; i++) P(box(0.13, 0.01, 0.018, 0.003), -0.097, 0.056 + i * 0.0208, 0.352, WHITE, 0.3, [0.5, 0, 0])
  P(box(0.178, 0.176, 0.02, 0.006, 2), 0.097, 0.108, 0.336, HARD, 0.24); bolts(0.097, 0.108, 0.077, 0.075, 0.345)
  P(lathe([[0.056, 0], [0.056, 0.01], [0.049, 0.01], [0.049, 0.016], [0.034, 0.016], [0.034, 0.011], [0.022, 0.011], [0.022, 0.03], [0, 0.03]], 28), 0.097, 0.118, 0.345, METAL, 0.3, BACK)
  P(box(0.078, 0.015, 0.014, 0.004), 0.097, 0.118, 0.374, HARD, 0.34, [0, 0, 0.6]); P(box(0.05, 0.016, 0.01, 0.003), 0.074, 0.044, 0.349, DARK, 0.32); P(box(0.026, 0.016, 0.012, 0.003), 0.126, 0.044, 0.349, METAL, 0.32)
  // belts round the whole pack, buckle, grab strap, aerial
  P(box(0.432, 0.026, 0.186, 0.008), 0, 0.213, 0.257, METAL, 0.26); P(box(0.06, 0.04, 0.02, 0.005), 0, 0.213, 0.355, HARD, 0.32); P(box(0.034, 0.018, 0.012, 0.003), 0, 0.213, 0.364, DARK, 0.34)
  P(box(0.44, 0.016, 0.176, 0.006), 0, 0.413, 0.252, METAL, 0.26); P(box(0.43, 0.018, 0.176, 0.006), 0, 0.008, 0.252, METAL, 0.26)
  P(sweep([[0.15, 0.5, 0.29], [0.152, 0.58, 0.3], [0.158, 0.67, 0.315], [0.166, 0.76, 0.34]], 14, 6, () => V(1, 0, 0), (u, a) => { const r = u > 0.93 ? 0.008 * sqrt(max(0, 1 - ((u - 0.965) / 0.036) ** 2)) : 0.0045; return [cos(a) * r, sin(a) * r] }), 0, 0, 0, METAL, 0.34); P(lathe([[0.012, 0], [0.01, 0.03], [0, 0.03]], 10), 0.15, 0.51, 0.29, DARK, 0.3)
}

/* ------------------------------------------------------------------ materials */

const VERT_HEAD = /* glsl */ `attribute vec4 aA, aF; attribute vec3 aD, aC; uniform float uGrow, uWorn; uniform vec2 uLift; varying vec4 vF; varying vec3 vD; varying float vTone, vHard, vMark, vLid;`
// The suit swells out of its core, a little past its size and back; the clothes shrink under it; the helmet closes upwards from the neck ring, round the hair.
const VERT_BODY = /* glsl */ `vLid = 0.; { float s = smoothstep(aA.y, aA.y + .42, uGrow), g = uWorn > .5 ? 1. - smoothstep(aA.y + .3, aA.y + .6, uGrow) : s + s * (1. - s) * s * .9; transformed = mix(aC, position, g); if (uWorn > .5) transformed += normal * .007 * (min(aF.y, 0.) * exp(-aF.x * aF.x) + min(aF.w, 0.) * exp(-aF.z * aF.z)) * (position.x > 0. ? uLift.x : uLift.y) * g;
if (uWorn < .5 && aA.w > .5) { vec3 c = vec3(0., .705, -.002), d = position - c; float y = mix(-.149, .23, smoothstep(.34, .8, uGrow)); if (d.y > y) { float R = max(length(d), .195); d.xz = normalize(d.xz + 1e-5) * sqrt(max(0., R * R - y * y)); d.y = y; vLid = 1.; } transformed = mix(vec3(0., .5, 0.), c + d, smoothstep(.2, .38, uGrow)); } }`
const FRAG_HEAD = /* glsl */ `varying vec4 vF; varying vec3 vD; varying float vTone, vHard, vMark, vLid;
// Metal and plastic: flat tones, then ruled straight lines only where it turns from the light.
float ruled(vec3 p, vec3 dir, float w){
  float s = dot(p, dir), px = max(length(vec2(dFdx(s), dFdy(s))), 1e-6), want = log2(1. / (px * uSpacing * .8)), lo = exp2(floor(want)), k = fract(want), c = s * lo + (n3(p * 9. + uBoil * .37) - .5) * .35, q = px * lo;
  return max(inkLine(c, w, q), inkLine(c * 2., w * smoothstep(.15, 1., k), q * 2.));
}
vec3 hardTone(float l, vec3 p, vec3 n){
  n = abs(normalize(n)); vec3 d = n.y > .75 ? vec3(.8, 0., .6) : n.x > n.z ? vec3(0., .75, .66) : vec3(.7, .7, 0.);
  if (l <= .1) return vec3(pow(mix(.012, .05 + 1.1 * max(l, 0.), ruled(p, d, .15) * uScratch * smoothstep(-.03, .08, l)), 2.2));
  float fill = l > .62 ? .86 : l > .4 ? .64 : l > .22 ? .42 : .24, D = 1. - l;
  return vec3(pow(fill * (1. - .94 * ruled(p, d, smoothstep(.52, .95, D) * .55)), 2.2));
}
${HAIR_GLSL}
// Cloth is ruled by a steadier pen than inkHatch: the lines bow a little, but never wander. s runs across them, px is how far it moves in a pixel.
float ruling(float s, float px, vec3 p, float w, float seed){
  if (w < .004) return 0.; float want = log2(1. / (max(px, 1e-6) * uSpacing)), lo = exp2(floor(want)), k = fract(want); vec3 q = p * lo;
  float c = s * lo + (n3(q * .1 + seed + uBoil * .013) - .5) * .7, press = w * (.7 + .6 * n3(q * .2 + seed * 7.7 + 20. + uBoil * .37));
  return max(inkLine(c, press, px * lo), inkLine(c * 2., press * smoothstep(.15, 1., k), px * lo * 2.));
}
// The same tones as inkTone. On a sleeve (vMark 2) the first lines run round the arm and the second ones wind round it, by where the cloth was on a plain straight sleeve, so folds and bends don't shake them.
vec3 clothTone(float L, vec3 p, vec3 n, float tone){
  vec3 d1 = normalize(vec3(.1, 1., .06)), d2 = normalize(vec3(1.35, .18, -.1)); if (vMark < 1.2 && abs(dot(normalize(n), d1)) > .82) { vec3 t = d1; d1 = d2; d2 = t; }
  vec3 px = dFdx(p), py = dFdy(p); float fp = length(abs(px) + abs(py)) * uPenPx + 1e-6, l = L * tone + (n3(p * (.035 / fp) + 5.) - .5) * .05, D = 1. - clamp(l, 0., 1.); bool dark = l <= .13;
  float fill = l > .56 ? .80 : l > .3 ? .56 : .30, s1 = dot(p, d1), g1 = length(vec2(dot(px, d1), dot(py, d1)));
  if (dark) return vec3(pow(max(mix(.012, .05 + .9 * max(l, 0.), ruling(s1, g1, p, .17, 1.) * uScratch * smoothstep(-.05, .09, l + .03 * uScratch)), 0.), 2.2));
  float A = ruling(s1, g1, p, smoothstep(.34, .86, D) * .62, 1.); if (D < .625) return vec3(pow(fill * (1. - .94 * A), 2.2));
  float s2 = dot(p, d2), g2 = length(vec2(dot(px, d2), dot(py, d2)));
  if (vMark > 1.5) { vec2 a = vec2(abs(p.x) - .192, p.z); float r = dot(a, a) + 1e-5, e = sign(p.x); s2 = p.y + .0795775 * atan(a.y, a.x); g2 = length(vec2(px.y, py.y) + .0795775 * vec2(a.x * px.z - a.y * px.x * e, a.x * py.z - a.y * py.x * e) / r); } // half a metre a turn, so it closes
  float C = ruling(s2, g2, p, smoothstep(.62, .92, D) * .5, 9.);
  return vec3(pow(fill * (1. - .94 * max(A, C)), 2.2));
}
float crease(float c, float g, float px){ float w = fwidth(c) + 1e-5, k = px * g; return (1. - smoothstep(w * (k - .45), w * (k + .45), abs(c))) * step(.12, g) * (1. - smoothstep(.45, 1.1, w)); }
vec3 figTone(float L, vec3 p, vec3 n, vec3 dir, float tone){
  if (vLid > .999) discard; // the part of the helmet that is not there yet
  if (vHard > 1.5) return hairInk(L * 1.12, vF);
    float t = tone * vTone, px = uSpacing / 5.2 * (.55 + .8 * n3(p * 23. + uBoil * .17)), ln = max(crease(vF.x, vF.y, px), crease(vF.z, vF.w, px)); L *= mix(1.12, 1., vHard); vec3 c = vHard > .5 ? hardTone(L * t, p, n) : vMark > .5 ? clothTone(L, p, n, t) : inkTone(L, p, n, vD, t);
  if (vMark > .5 && p.z > .04) { // the print: a dark block, and lines too small to read
    vec2 q = p.xy + (vec2(n3(p * 70.), n3(p * 70. + 9.)) - .5) * .004; float r = (q.y - .052) / .0175, i = floor(r), f = fract(r);
    if (abs(q.x) < .1 && abs(q.y - .262) < .09) { t *= .14; c = inkTone(L, p, n, vec3(.6, .8, 0.), t); ln = 0.; }
    else if (i >= 0. && i < 6. && f > .34 && f < .7 && q.x > -.1 && q.x < -.03 + .06 * h3(vec3(i, 3., 1.)) && n3(vec3(q.x * 150., i * 7., 0.)) > .3) ln = 1.;
  }
  return L * t > .13 ? mix(c, vec3(.0008), ln) : max(c, vec3(.05) * ln * uScratch * smoothstep(-.02, .1, L * t + .03));
}
#define inkTone figTone
`
const VISOR_FRAG = /* glsl */ `varying vec2 vUv; uniform float uBoil; float h(float n){ return fract(sin(n * 91.7) * 4371.5); }
void main(){ vec2 p = vUv * 2. - 1.; p += vec2(h(uBoil), h(uBoil + 5.)) * .008; float r = length(p), a = atan(p.y, p.x), px = fwidth(r);
  float main = smoothstep(px, 0., abs(r - .8) - .06 * smoothstep(.62, .0, abs(a - 2.25))) * step(abs(a - 2.25), .62), dash = smoothstep(px, 0., abs(r - .8) - .035) * step(abs(a - 1.38), .1), low = smoothstep(px, 0., abs(r - .86) - .014 * smoothstep(.5, 0., abs(a + .85))) * step(abs(a + .85), .5);
  gl_FragColor = vec4(vec3(max(max(main, dash) * .78, low * .22)), 1.); }`

/** One skin on the skeleton. */
const skin = (geo, skeleton, uGrow, worn, uLift) => {
  const uniforms = { uGrow, uLift, uWorn: { value: worn } }, m = new THREE.SkinnedMesh(geo, inkMaterial({ tone: 1, vertexHead: VERT_HEAD, vertexBody: 'vF = aF; if (aA.z < 1.5) vF.yw = max(vF.yw, -vF.yw * (position.x > 0. ? uLift.x : uLift.y)); vD = aD; vTone = aA.x; vHard = aA.z; vMark = uWorn * aA.w; if (vMark > .5) { vInkP = aD; vD = vec3(.1, 1., .06); }\n' + VERT_BODY, fragmentHead: FRAG_HEAD, fragmentBody: 'if (vHard > 1.5) diffuseColor.a = hairLine(inkLight, vF);', uniforms }))
  const shadow = (d) => { d.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY) }; return d }
  m.customDepthMaterial = shadow(new THREE.MeshDepthMaterial()); m.customDistanceMaterial = shadow(new THREE.MeshDistanceMaterial())
  m.bind(skeleton, new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(V(), 1.5); return m
}

/* ------------------------------------------------------------------ poses */

const E = new THREE.Euler(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), mat = new THREE.Matrix4()
/** Turns for every bone, plus a shift of the hips. All angles in radians: x+ leans back / swings forward, z leans, y turns. */
const CHAIN = BONES.map((_, i) => { const c = []; for (; i >= 0; i = UP[i]) c.unshift(i); return c }), AT = { p: V(), q: new THREE.Quaternion() }, v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), LIMB = Object.fromEntries(SIDES.flatMap(([S]) => [['arm' + S, ['arm', 'fore', 'hand']], ['leg' + S, ['thigh', 'shin', 'foot']]].map(([k, l]) => [k, l.map((n) => B[n + S])]))), KEEP = [0, 1, 2].map(() => new THREE.Quaternion())
class Pose {
  constructor() { this.q = BONES.map(() => new THREE.Quaternion()); this.hip = V() }
  copy(o) { this.q.forEach((q, i) => q.copy(o.q[i])); this.hip.copy(o.hip); return this }
  clear() { this.q.forEach((q) => q.identity()); this.hip.set(0, 0, 0); return this }
  mix(a, b, w, lead = w) { this.q.forEach((q, i) => q.slerpQuaternions(a.q[i], b.q[i], i === B.neck || i === B.head ? lead : w)); this.hip.lerpVectors(a.hip, b.hip, w); return this }
  rot(name, x = 0, y = 0, z = 0, order = 'YXZ') { this.q[B[name]].setFromEuler(E.set(x, y, z, order)); return this }
  arm(S, { fwd = 0, out = 0.15, twist = 0, elbow = 0.2, wrist = 0, bend = 0 }) { const s = S === 'R' ? 1 : -1; return this.rot('arm' + S, fwd, s * twist, s * out, 'XZY').rot('fore' + S, elbow).rot('hand' + S, wrist, 0, -s * bend) }
  leg(S, { fwd = 0, out = 0.06, twist = 0.12, knee = 0.05, ankle = 0 }) { const s = S === 'R' ? 1 : -1; return this.rot('thigh' + S, fwd, -s * twist, s * out, 'XZY').rot('shin' + S, -knee).rot('foot' + S, ankle) }
  /** Bends the fingers: one number, or one for each, thumb last. */
  curl(S, c, c2 = 1) { const s = S === 'R' ? 1 : -1; for (let i = 0; i < 5; i++) { const v = Array.isArray(c) ? c[i] : c * (0.8 + 0.12 * i); this.rot(`f${i}${S}`, i < 4 ? (1.4 - i) * 0.07 * max(0, 1 - v) : 0, 0, -s * v * (i < 4 ? 1 : 0.4)).rot(`g${i}${S}`, 0, 0, -s * v * c2 * (i < 4 ? 1.1 : 0.7)) } return this }
  /** Where a bone's joint is, and how it is turned, from the root. */
  at(name) { const c = CHAIN[B[name]], { p, q } = AT; p.set(0, 0, 0); q.identity(); for (const i of c) { p.add(v1.copy(OFF[i]).applyQuaternion(q)); if (i === 0) p.add(this.hip); q.multiply(this.q[i]) } return AT }
  /** Puts a wrist or an ankle at a point. `pole` is where the elbow or knee points. */
  reach(part, S, T, pole) {
    const leg = part === 'leg', a = (leg ? 'thigh' : 'arm') + S, b = (leg ? 'shin' : 'fore') + S, end = (leg ? 'foot' : 'hand') + S, la = OFF[B[b]].length(), lb = OFF[B[end]].length()
    this.q[B[a]].identity(); const { p, q } = this.at(a), u = v2.copy(T).sub(p), L = clamp(u.length(), abs(la - lb) + 0.02, la + lb - (leg ? 0.0008 : 0.004)); u.normalize(); const c = (la * la + L * L - lb * lb) / (2 * la * L), k = v3.copy(pole).addScaledVector(u, -pole.dot(u)).normalize()
    const U = k.multiplyScalar(sqrt(max(0, 1 - c * c))).addScaledVector(u, c), F = u.multiplyScalar(L).addScaledVector(U, -la).normalize(), X = leg ? v4.copy(F).cross(U).normalize() : v4.copy(U).cross(F).normalize(), bend = (leg ? -1 : 1) * Math.acos(clamp(U.dot(F), -1, 1)), Y = U.negate()
    q2.setFromRotationMatrix(mat.makeBasis(X, Y, v5.copy(X).cross(Y))); this.q[B[a]].copy(q.invert()).multiply(q2); return this.rot(b, bend)
  }
  /** Points the fingers along `dir` with the palm facing `palm`. */
  aimHand(S, dir, palm) { const s = S === 'R' ? 1 : -1, Y = dir.clone().normalize().negate(), X = palm.clone().multiplyScalar(-s).addScaledVector(Y, s * palm.dot(Y)).normalize(); this.q[B['hand' + S]].identity(); const { q } = this.at('hand' + S); q2.setFromRotationMatrix(mat.makeBasis(X, Y, X.clone().cross(Y))); this.q[B['hand' + S]].copy(q.invert()).multiply(q2); return this }
  /** Mixes what fn does to one arm or leg into how it is now, by w. */
  part(name, S, w, fn) { if (w <= 0) return this; const a = LIMB[name + S]; for (let n = 0; n < 3; n++) KEEP[n].copy(this.q[a[n]]); fn(this); if (w < 1) for (let n = 0; n < 3; n++) this.q[a[n]].slerp(KEEP[n], 1 - w); return this }
  /** Turns the foot out by yaw and tips it by pitch (toes up is positive), whatever the leg does. toe: how far the toes bend up. */
  flatFoot(S, yaw = 0.15, pitch = 0, toe = 0) { this.rot('toe' + S, toe); const s = S === 'R' ? 1 : -1; this.q[B['foot' + S]].identity(); const { q } = this.at('foot' + S); this.q[B['foot' + S]].copy(q.invert()).multiply(q1.setFromEuler(E.set(pitch, -s * yaw, 0, 'YXZ'))); return this }
  /** Drops or lifts the hips so the lowest foot is on the floor. */
  ground() { let y = 9; for (const [S] of SIDES) { const { p, q } = this.at('foot' + S); for (const z of [0.08, -0.2]) y = min(y, V(0, -0.082, z).applyQuaternion(q).add(p).y) } this.hip.y -= y + STAND; return this }
}

const YUP = V(0, 1, 0), BODY = newBody(), FEET = [newFoot(), newFoot()], v6 = V(), v7 = V(), FLOOR = new Set(['stand', 'sit', 'lean', 'sleep', 'kneel', 'stir1', 'stir2', 'listen', 'rap'])
// The end, at his real desk (src/room.js), measured from where he sits. Changes between these poses are planned hand by hand (see `carry`), so nothing goes through the desk.
// WAKE: seconds each takes to arrive (fig.ease 0.8 is normal speed). GLASS: where his knuckles meet the monitor. RAP: how far they are from it, one number for each drawing after rap(), then resting.
const DESK = 0.74 - SIT, WAKE = { stir1: 0.3, stir2: 0.95, listen: 0.34, rap: 0.9 }, GLASS = V(0.08, 0.515, -0.989), RAP = [0.055, 0.085, 0, 0.026, 0.034], NEAR = 0.028, RAP_HIT = 2 / 24
const FIST = [V(-0.72, -0.66, -0.2), V(-0.34, -0.68, 0.65)].map((d, i, a) => { const at = V(...THUMB).normalize(), q = a.map((e) => new THREE.Quaternion().setFromUnitVectors(at, e.clone().normalize())); return i ? q[0].invert().multiply(q[1]) : q[0] }) // the thumb, folded under the fingers

/** Every pose fills P for the moment t. f: { bulk 0..1, walk phase, walk speed, knock age, knock hold, shift of the typing hands, seconds in this pose, rap age }. */
const POSES = {
  stand(P, t, f) {
    const o = lerp(0.09, 0.24, f.bulk), b = sin(t * 0.8) * 0.012
    P.rot('hips', 0, 0, b).rot('spine', 0.02, 0, -b).rot('chest', 0.01).rot('neck', -0.05).rot('head', 0.02)
    P.arm('R', { out: o, fwd: 0.02, twist: 0.15, elbow: 0.24 }).arm('L', { out: o + 0.02, fwd: 0.05, twist: 0.2, elbow: 0.3 }).curl('R', 0.42).curl('L', 0.36)
    P.leg('R', { out: 0.07, knee: 0.05, fwd: 0.03 }).leg('L', { out: 0.09, knee: 0.1, fwd: 0.07 }).flatFoot('R', 0.16).flatFoot('L', 0.24).ground()
  },
  walk(P, t, f) { // a real walk or run at f.speed, from the measured curves in gait.js
    const v = clamp(f.speed, 0.5, 4.8), p = f.walk / TAU, o = upper(BODY, p, v), run = running(v), half = lerp(0.052, 0.03, run) + 0.03 * f.bulk
    P.hip.set(o.side, pelvisHeight(p, v) - STAND, 0); P.rot('hips', o.tilt, o.turn, o.drop); const lean = -o.lean - o.tilt * 0.6, turn = o.chest - o.turn
    P.rot('spine', lean * 0.45, turn * 0.4, -o.drop * 0.65).rot('chest', lean * 0.55, turn * 0.6, -o.drop * 0.5).rot('neck', (o.lean - o.tilt * 0.4) * 0.45, -o.chest * 0.5, o.drop * 0.08).rot('head', (o.lean - o.tilt * 0.4) * 0.55, -o.chest * 0.5, o.drop * 0.07) // the head stays level and looks ahead
    SIDES.forEach(([S, s], i) => {
      const k = ankle(FEET[i], p + (i ? 0.5 : 0), v), a = o[S], out = lerp(0.11, 0.05, run); f.down[i] = k.down
      P.reach('leg', S, v6.set(s * (half + k.r * sin(out)), k.y - STAND, -k.f + k.r * (1 - cos(out))), v7.set(s * 0.13, 0.1, -1)).flatFoot(S, out, k.pitch, k.toe)
      P.arm(S, { fwd: a.fwd, out: lerp(0.09, 0.2, f.bulk) + 0.03 * run, twist: 0.12 + a.across, elbow: a.elbow + 0.1 * f.bulk, wrist: a.wrist }).curl(S, lerp(0.42, 0.75, run))
    })
  },
  sit(P, t, f, lean = 0) {
    const n = floor(t * 12 + 0.01), busy = sin(t * 0.9) + sin(t * 0.37 + 2) > -0.55
    P.rot('hips', -0.05 - 0.14 * lean).rot('spine', -0.13 - 0.2 * lean, 0.02).rot('chest', -0.15 - 0.17 * lean, -0.02).rot('neck', 0.02 + 0.2 * lean).rot('head', -0.02 + 0.3 * lean, 0.03 * sin(t * 0.4))
    for (const [S, s] of SIDES) {
      const z = s > 0 ? -0.4 : -0.33; P.reach('leg', S, V(s * lerp(0.14, 0.17, f.bulk), 0.082 - SIT, z), V(s * 0.25, 0.3, -1)).flatFoot(S, 0.2)
      const j = busy ? rnd(n * 3 + s) : 0.5, tap = busy ? rnd(n * 5 + s * 2) : 0, hold = s > 0 ? f.hold : 0
      const T = V(s * 0.105 + (j - 0.5) * 0.02, 0.74 - SIT + 0.052 + 0.006 * tap, -0.4 + (j - 0.5) * 0.012 - 0.03 * lean).add(f.hands), dir = V(-s * 0.22, -0.16, -1), palm = V(-s * 0.12, -1, 0.1)
      if (hold > 0) { const up = f.age < 0.035 ? 0.075 : f.age < 0.1 ? 0 : f.age < 0.15 ? 0.03 : 0.012; T.lerp(V(s * 0.17, 0.74 - SIT + 0.075 + up, -0.385), hold); dir.lerp(V(-s * 0.1, -0.42 + up * 5, -1), hold); palm.lerp(V(-s * 0.45, -1, 0.3), hold) }
      P.reach('arm', S, T, V(s * 0.75, -1, 0.35)).aimHand(S, dir, palm)
      P.curl(S, [0, 1, 2, 3, 4].map((i) => lerp(i < 4 ? 0.34 + (busy && floor(rnd(n * 7 + s * 3) * 5) === i ? 0.3 : 0) : 0.25, i === 0 ? 1.05 : i < 4 ? 1.35 : 0.8, hold)), lerp(1.2, 1, hold))
    }
  },
  sleep(P, t) { // out cold on folded arms
    const b = sin(t * 1.15), y = 0.74 - SIT
    P.rot('hips', -0.3).rot('spine', -0.46 + 0.012 * b, 0, 0.03).rot('chest', -0.5 + 0.016 * b, 0, -0.02).rot('neck', -0.12).rot('head', 0.02, 0.5, 0.08)
    for (const [S, s] of SIDES) P.reach('leg', S, V(s * 0.16, 0.082 - SIT, s > 0 ? -0.33 : -0.24), V(s * 0.25, 0.3, -1)).flatFoot(S, 0.25)
    P.reach('arm', 'R', V(-0.02, y + 0.064, -0.47), V(1, -0.35, -0.25)).aimHand('R', V(-1, -0.12, -0.1), V(0.1, -1, 0)).curl('R', 0.3)
    P.reach('arm', 'L', V(0.04, y + 0.07, -0.56), V(-1, -0.3, -0.35)).aimHand('L', V(1, -0.15, 0.1), V(0.1, -1, 0)).curl('L', 0.4)
  },
  lean(P, t, f) { POSES.sit(P, t, f, 1) },
  stir1(P, t, f) { // still asleep, but something got through: a jolt, then he settles the other way round
    const s = f.since, j = ss(0.02, 0.15, s) * (1 - ss(0.2, 0.75, s)), b = sin(t * 1.15), y = DESK
    P.rot('hips', -0.3 + 0.03 * j, 0, -0.05).rot('spine', -0.42 + 0.012 * b + 0.06 * j, 0.08, -0.12).rot('chest', -0.46 + 0.016 * b + 0.06 * j, 0.1, -0.09).rot('neck', -0.16 + 0.16 * j, -0.15 + 0.2 * j, 0).rot('head', 0.02 + 0.12 * j, -0.62 + 0.45 * j, -0.2)
    for (const [S, s] of SIDES) P.reach('leg', S, V(s * 0.16, 0.082 - SIT, s > 0 ? -0.33 : -0.24), V(s * 0.25, 0.3, -1)).flatFoot(S, 0.25)
    P.reach('arm', 'R', V(-0.05, y + 0.118, -0.55), V(1, 0.02, -0.1)).aimHand('R', V(-1, -0.2, -0.1), V(0.1, -1, 0)).curl('R', 0.3 + 0.5 * j)
    P.reach('arm', 'L', V(0.05, y + 0.1, -0.47), V(-1, 0.1, -0.1)).aimHand('L', V(1, 0, 0.12), V(0.1, -1, 0)).curl('L', 0.4 + 0.4 * j)
  },
  stir2(P, t) { // head up, not awake yet: it is heavy, sinks and comes up again
    const nod = sin(t * 1.7) * 0.5 + sin(t * 0.83 + 1) * 0.5, y = DESK
    P.rot('hips', -0.24, 0, -0.02).rot('spine', -0.32, 0.04, -0.05).rot('chest', -0.26, 0.05, -0.04).rot('neck', 0.1 + 0.05 * nod, -0.05).rot('head', 0.2 + 0.09 * nod, -0.1 + 0.05 * sin(t * 0.7), -0.16)
    for (const [S, s] of SIDES) P.reach('leg', S, V(s * 0.16, 0.082 - SIT, s > 0 ? -0.33 : -0.24), V(s * 0.25, 0.3, -1)).flatFoot(S, 0.25)
    P.reach('arm', 'R', V(0.1, y + 0.108, -0.53), V(1, -0.2, 0.3)).aimHand('R', V(-1, 0.02, -0.25), V(0.1, -1, 0)).curl('R', 0.2)
    P.reach('arm', 'L', V(-0.1, y + 0.07, -0.58), V(-1, -0.2, 0.3)).aimHand('L', V(1, 0.12, -0.2), V(0.1, -1, 0)).curl('L', 0.25)
  },
  listen(P, t, f) { // bolt upright, not a finger moves
    P.rot('hips', 0.02).rot('spine', 0.04).rot('chest', 0.05).rot('neck', 0.02).rot('head', 0.1)
    for (const [S, s] of SIDES) {
      P.reach('leg', S, V(s * 0.15, 0.082 - SIT, s > 0 ? -0.36 : -0.26), V(s * 0.25, 0.3, -1)).flatFoot(S, 0.2)
      P.reach('arm', S, V(s > 0 ? 0.31 : -0.2, DESK + 0.042, -0.5), V(s * 0.8, -0.6, 0.6)).aimHand(S, V(-s * 0.06, -0.06, -1), V(0, -1, 0)).curl(S, 0.06)
    }
  },
  rap(P, t, f) { // half out of the chair, his weight on the left hand, the right at the glass
    const n = floor(f.rap * 24 + 0.05), far = n < RAP.length ? RAP[n] : lerp(RAP.at(-1), NEAR, ss(0.2, 0.4, f.rap)), back = (far - NEAR) / 0.057, lead = ((RAP[n + 1] ?? far) - NEAR) / 0.057, b = sin(t * 1.4) * 0.008 // lead: the shoulder is a drawing ahead of the fist
    P.hip.set(-0.03, 0.115, -0.025); P.rot('hips', -0.46, 0.06, 0.03).rot('spine', -0.28 + b, 0.07, 0.04).rot('chest', -0.23 + 0.03 * lead, 0.1 - 0.09 * lead, 0.03).rot('neck', 0.22, -0.11).rot('head', 0.22 - 0.03 * back, -0.1)
    P.reach('leg', 'R', V(0.16, 0.082 - SIT, -0.3), V(0.25, 0.1, -1)).flatFoot('R', 0.2); P.reach('leg', 'L', V(-0.15, 0.082 - SIT, -0.12), V(-0.25, 0.1, -1)).flatFoot('L', 0.25)
    P.reach('arm', 'L', V(-0.24, DESK + 0.055, -0.62), V(-1, 0.1, 0.5)).aimHand('L', V(-0.12, -0.1, -1), V(0, -1, 0)).curl('L', 0.05)
    const dir = V(-0.1, 0.42 + 0.42 * back, -1), palm = V(-0.3, -1, -0.3), T = v8.set(0.11, 0.5, -0.85), pole = V(0.42, -1, 0.15); P.curl('R', [1.3, 1.26, 1.32, 1.42, 0.9], 1.35); P.q[B.f4R].copy(FIST[0]); P.q[B.g4R].copy(FIST[1])
    P.reach('arm', 'R', T, pole).aimHand('R', dir, palm); knuckle(P, v9).sub(GLASS); v9.z -= far; P.reach('arm', 'R', T.sub(v9), pole).aimHand('R', dir, palm)
  },
  act(P, t, f) { f.act(P, t) }, // a performance written elsewhere (walk.js)
  fly(P, t) { // the root's +y is the way he goes
    const a = sin(t * 1.3), b = sin(t * 1.9 + 1), c = sin(t * 3.1)
    P.rot('hips', 0.06, a * 0.03, b * 0.03).rot('spine', 0.1, 0, -b * 0.02).rot('chest', 0.14, a * 0.03).rot('neck', 0.34).rot('head', 0.52)
    P.arm('R', { fwd: -0.3 + b * 0.04, out: 0.82 + a * 0.05, twist: 0.6, elbow: 0.24 + c * 0.03, wrist: -0.15 }).arm('L', { fwd: -0.36 - a * 0.04, out: 0.74 + b * 0.05, twist: 0.6, elbow: 0.32 - c * 0.03, wrist: -0.15 }).curl('R', 0.35).curl('L', 0.42)
    P.leg('R', { fwd: -0.12 + a * 0.05, out: 0.15, knee: 0.16 + 0.05 * c, ankle: -0.75 }).leg('L', { fwd: 0.04 - a * 0.05, out: 0.2, knee: 0.4 - 0.05 * c, ankle: -0.65 })
  },
  float(P, t) { // the picture he comes from
    const a = sin(t * 0.7), b = sin(t * 0.53 + 1.4), c = sin(t * 0.91 + 0.4)
    P.rot('hips', 0.02, 0, 0.04 * b).rot('spine', -0.05, 0.05, 0.06 + 0.02 * a).rot('chest', -0.03, 0.08, 0.05).rot('neck', 0, -0.05, 0).rot('head', 0.04 + 0.03 * a, -0.12, -0.05)
    P.arm('L', { out: 1.02 + 0.06 * a, fwd: 0.12, twist: 0.3, elbow: 0.26 + 0.05 * b, bend: 0.14, wrist: 0.05 }).curl('L', [0.08, 0.2, 0.34, 0.42, 0.1], 0.9)
    P.arm('R', { out: 0.74 + 0.05 * b, fwd: 0.14 + 0.05 * c, twist: 0.45, elbow: 0.34 + 0.06 * a, bend: 0.2 }).curl('R', [0.28, 0.42, 0.5, 0.55, 0.2], 1)
    P.leg('L', { out: 0.5 + 0.03 * c, fwd: 0.34 + 0.04 * a, twist: 0.3, knee: 0.42 + 0.05 * b, ankle: -0.1 }).leg('R', { out: 0.08, fwd: 0.1 - 0.04 * a, twist: 0.12, knee: 0.3 + 0.05 * c, ankle: -0.42 })
  },
  fall(P, t) { // something has him by the belt
    const a = sin(t * 5.1), b = sin(t * 6.3 + 1), c = sin(t * 4.2 + 2)
    P.rot('hips', 0.12, 0, 0.03 * a).rot('spine', -0.4, 0.04 * b).rot('chest', -0.36).rot('neck', -0.22).rot('head', -0.12 + 0.05 * a, 0.05 * b)
    P.arm('R', { fwd: 1.62 + 0.09 * a, out: 0.3, twist: 0.1, elbow: 0.24 + 0.07 * b, wrist: 0.15 }).arm('L', { fwd: 1.4 + 0.09 * c, out: 0.42, twist: 0.1, elbow: 0.34 + 0.07 * a, wrist: 0.1 }).curl('R', 0.18).curl('L', 0.26)
    P.leg('R', { fwd: 1.22 + 0.07 * b, out: 0.14, knee: 0.3 + 0.07 * c, ankle: -0.3 }).leg('L', { fwd: 0.98 + 0.07 * a, out: 0.24, knee: 0.52 + 0.07 * b, ankle: -0.35 })
  },
  kneel(P, t) {
    P.rot('hips', -0.05).rot('spine', -0.14).rot('chest', -0.1).rot('neck', -0.1).rot('head', -0.12); P.hip.y = 0.545 - STAND
    P.reach('leg', 'R', V(0.13, 0.082 - STAND, -0.34), V(0.2, 0.4, -1)).flatFoot('R', 0.1); P.rot('thighL', -0.08, 0, -0.08).rot('shinL', -1.5).rot('footL', -1.0)
    P.arm('L', { out: 0.3, fwd: 0.15, elbow: 0.4 }).reach('arm', 'R', V(0.16, 0.02 + P.hip.y, -0.36), V(0.8, -0.4, 0.4)).curl('R', 0.5).curl('L', 0.4)
  },
}

/** The front of the middle knuckle of the right hand, from the root. */
const v8 = V(), v9 = V(), knuckle = (P, to) => { to.copy(P.at('g1R').p); to.z -= 0.0095; return to }
/** Changing between the poses at the end. Hands and feet go where they are going in the air, not by the angles of the joints: a planted hand stays put while the body moves, and a moving one is lifted over what lies on the desk. */
const HOLD = [], ends = (P, k) => { for (const [S] of SIDES) for (const l of ['arm', 'leg']) { const e = ((HOLD[k] ||= {})[l + S] ||= { mid: V(), end: V(), q: new THREE.Quaternion() }), [, b, c] = LIMB[l + S].map((i) => BONES[i][0]); e.mid.copy(P.at(b).p).sub(P.at(LIMB[l + S].map((i) => BONES[i][0])[0]).p); const o = P.at(c); e.end.copy(o.p); e.q.copy(o.q) } return HOLD[k] }
const put = (P, l, S, end, pole, q) => { P.reach(l, S, end, pole); const h = LIMB[l + S][2]; P.q[h].identity(); const { q: up } = P.at(BONES[h][0]); P.q[h].copy(up.invert()).multiply(q) }
/** Which part of the change each limb uses, [start, end, lift, how far the height runs ahead (minus: behind)]: right hand, left hand, body. */
const WAY = { listen: [[0, 1, 0.05], [0, 0.85, 0.05], [0, 0.8]], rap: [[0.2, 1, 0.05, 0.6], [0, 0.5, 0.05], [0.12, 0.95]], out: [[0, 0.85, 0.05, -0.6], [0.35, 1, 0.09], [0.1, 1]], stir1: [[0, 1, 0.01], [0, 1, 0.01], [0, 1]], stir2: [[0.1, 0.9, 0.015], [0, 0.8, 0.015], [0, 1]] }
const carry = (now, from, goal, u, way) => {
  const A = ends(from, 0), G = ends(goal, 1), [hr, hl, body] = WAY[way], w = ss(body[0], body[1], u), over = way === 'listen' ? 0.09 * sin(PI * ss(0.35, 1, u)) : 0; now.mix(from, goal, w + over, ss(body[0], lerp(body[0], body[1], 0.8), u) + over)
  for (const [S, s] of SIDES) for (const l of ['arm', 'leg']) { const [a, b, up, early = 0] = l === 'leg' ? [0, 1, 0.01] : s > 0 ? hr : hl, k = ss(a, b, u), m = A[l + S], n = G[l + S]; v6.lerpVectors(m.end, n.end, k); v6.y = lerp(m.end.y, n.end.y, ss(early < 0 ? lerp(a, b, -early) : a, early > 0 ? lerp(a, b, early) : b, u)) + up * sin(PI * k) * min(1, m.end.distanceTo(n.end) * 6); put(now, l, S, v6, v7.lerpVectors(m.mid, n.mid, k), q3.slerpQuaternions(m.q, n.q, k)) }
}

/* ------------------------------------------------------------------ the figure */

/** `like`: another figure whose shapes to share, instead of making them all again. hair: 'a' or 'b', see hair.js. */
/** Makes his clothes and his suit ahead of makeFigure(), a little at a time. */
export async function readyFigure(hair = hairAsked()) { ready.clothes = await slice(clothesParts(hair)); ready.suit = await slice(suitParts()) }
const ready = {}, once = (k, job) => { const g = ready[k] || finish(job()); ready[k] = null; return g }
export function makeFigure(like, hair = hairAsked()) {
  const root = new THREE.Group(), bones = BONES.map((b, i) => { const o = new THREE.Bone(); o.name = b[0]; o.position.copy(OFF[i]); return o }); bones.forEach((o, i) => (UP[i] < 0 ? root : bones[UP[i]]).add(o)); const extra = HELP.map(([n, up, p]) => { const o = new THREE.Bone(); o.name = n; o.position.copy(p).sub(REST[B[up]]); bones[B[up]].add(o); return o }); root.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton([...bones, ...extra]), uGrow = { value: 0 }, uLift = { value: new THREE.Vector2() }, clothes = skin(like ? like.skins[0].geometry : once('clothes', () => clothesParts(hair)), skeleton, uGrow, 1, uLift), suit = skin(like ? like.skins[1].geometry : once('suit', suitParts), skeleton, uGrow, 0, uLift)
  const head = new THREE.Object3D(); head.position.copy(HEAD).sub(REST[B.head]); bones[B.head].add(head)
  // visor: part of a ball round `head`, uv 0..1 across the opening as seen from in front (u to his left)
  const VR = 0.186, VA = 0.95, vg = grid(18, 48, (u, a) => { const g = u * VA; return [cos(a) * sin(g) * VR, sin(a) * sin(g) * VR, -cos(g) * VR] }), geo = new THREE.BufferGeometry(), n = vg.p.length / 3, uv = new Float32Array(n * 2), k = 0.5 / (sin(VA) * VR)
  for (let i = 0; i < n; i++) { uv[i * 2] = 0.5 - vg.p[i * 3] * k; uv[i * 2 + 1] = 0.5 + vg.p[i * 3 + 1] * k }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vg.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(vg.p.map((v) => v / VR), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(vg.t)
  const visor = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uBoil: inkU.uBoil }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: VISOR_FRAG })); head.add(visor)
  root.add(clothes, suit)

  const now = new Pose(), from = new Pose(), goal = new Pose(), show = new Pose(), f = { bulk: 0, walk: 0, speed: 1.2, down: [true, true], age: 9, hold: 0, hands: V(), act: null, since: 0, rap: 9 }, held = {}
  let name = 'stand', grow = 0, drawn = -1, last = -1e9, clock = 0, since = 9, first = true, force = true, woke = false, knockAt = -9, rapAt = -9, was = 'stand', wantYaw = 0, wantPitch = 0, yaw = 0, pitch = 0
  const dress = () => { if (drawn === grow) return; drawn = uGrow.value = f.bulk = grow; clothes.visible = grow < 0.98; suit.visible = grow > 0.001; visor.visible = grow > 0.76; visor.rotation.x = 1.8 * ss(0.96, 0.76, grow) } // the visor slides down last
  const shrug = (P, S, s, br) => { const up = clamp(v5.set(0, -1, 0).applyQuaternion(P.q[B['arm' + S]]).y + 0.75, 0, 1.6); return v5.set(-s * 0.012 * up, 0.035 * up + br * 0.003, 0) } // shoulders rise with the arms
  /** The bones between: half the swing of the shoulder and a third of its twist, half the elbow, and fingertips that curl with the joint before them. */
  const follow = (S, s, i) => {
    const q = bones[i].quaternion, h = extra[B['sho' + S] - BONES.length], a = 2 * Math.atan2(q.y, q.w), tw = a > PI ? a - TAU : a < -PI ? a + TAU : a, up = clamp(v5.set(0, -1, 0).applyQuaternion(q).y + 0.75, 0, 1.6); q3.setFromAxisAngle(YUP, -tw).premultiply(q); const u = extra[B['upr' + S] - BONES.length]; u.quaternion.copy(q3).multiply(q2.setFromAxisAngle(YUP, tw * 0.5)); u.position.copy(bones[i].position); h.quaternion.identity().slerp(q3, 0.5).multiply(q3.setFromAxisAngle(YUP, tw * 0.16)); h.position.copy(OFF[i]).addScaledVector(v5.copy(bones[i].position).sub(OFF[i]), 0.7)
    const c = extra[B['elb' + S] - BONES.length], k = B['fore' + S]; c.quaternion.identity().slerp(bones[k].quaternion, 0.5); c.position.copy(OFF[k]); c.position.z += 0.014 * ss(0.5, 1.7, 2 * Math.acos(min(1, abs(bones[k].quaternion.w)))); /* the point of the elbow pushes out */ uLift.value.setComponent(s > 0 ? 0 : 1, ss(0.1, 0.95, up))
    for (let k = 0; k < 4; k++) extra[B[`h${k}${S}`] - BONES.length].quaternion.identity().slerp(bones[B[`g${k}${S}`]].quaternion, 0.6)
    const fist = grow < 0.5 ? ss(0.95, 1.25, 2 * Math.acos(min(1, abs(bones[B['f0' + S]].quaternion.w)))) : 0; bones[B['f4' + S]].position.copy(OFF[B['f4' + S]]).add(v5.set(-0.0005 * s, -0.014, 0.0105).multiplyScalar(fist)) // the root of the thumb comes across a fist
  }
  /** One drawing. */
  const draw = (t, dt) => {
    dress(); f.age = t - knockAt; f.hold = ss(0.75, 0.4, f.age); since += dt; f.since = since; f.rap = t - rapAt; POSES[name](goal.clear(), t, f)
    const wake = WAKE[name], old = WAKE[was], long = wake ? wake * api.ease / 0.8 : woke ? 1.05 : api.ease, w = first ? 1 : ss(0, 1, since / long); if (w < 1 && (wake || old)) carry(now, from, goal, since / long, wake ? name : 'out'); else w < 1 ? now.mix(from, goal, w, woke ? ss(0, 0.7, since / long) : w) : now.copy(goal); first = false
    const e = 1 - exp(-9 * dt); yaw = lerp(yaw, wantYaw, e); pitch = lerp(pitch, wantPitch, e); show.copy(now); const plant = lerp(old ? 1 : 0, wake ? 1 : 0, w); if (plant > 0) held.at = ends(now, 2)
    const turn = (b, y, p) => show.q[B[b]].multiply(q1.setFromEuler(E.set(p, y, 0, 'YXZ'))), br = sin(t * 1.55)
    turn('chest', yaw * 0.08, br * 0.012); turn('neck', yaw * 0.25, pitch * 0.3 - br * 0.008); turn('head', yaw * 0.67, pitch * 0.7)
    if (plant > 0) for (const [S, s] of SIDES) { // a hand on the desk or the glass stays there while he breathes, looks round and lifts his shoulder
      const h = held.at['arm' + S]; for (let n = 0; n < 5; n++) { v6.copy(shrug(show, S, s, 0)).applyQuaternion(show.at('chest').q); if (!n) { v8.copy(show.at('hand' + S).p).add(v6).lerp(h.end, plant); v9.copy(h.mid) } q3.copy(h.q); put(show, 'arm', S, v7.copy(v8).sub(v6), v9, q3) }
    }
    bones.forEach((o, i) => o.quaternion.copy(show.q[i])); bones[0].position.copy(show.hip)
    for (const [S, s] of SIDES) { const i = B['arm' + S]; bones[i].position.copy(OFF[i]).add(shrug(show, S, s, br)); follow(S, s, i) }
  }
  const soles = [{ p: V(), down: true }, { p: V(), down: true }], api = {
    root, head, visor, skeleton, skins: [clothes, suit],
    /** Seconds a change of pose takes. */
    ease: 0.8,
    /** How high to put `root` above the floor. */
    heights: { stand: STAND, walk: STAND, sit: SIT, lean: SIT, kneel: STAND, sleep: SIT, stir1: SIT, stir2: SIT, listen: SIT, rap: SIT },
    /** Moves the typing hands from their place on the bare desk, for a laptop: about (0.1, 0.022, -0.1) at most. */
    hands: f.hands,
    /** Seconds from knock() to the drawing where the knuckle touches the desk. */
    knockHit: 1 / 24,
    /** Seconds from rap() to the drawing where his knuckles meet the monitor's glass. */
    rapHit: RAP_HIT,
    /** Seconds each of the poses at the end takes to arrive, at the usual `ease` of 0.8. */
    wake: WAKE,
    /** Where those knuckles touch, in the world. It does not move with him: ask for it any time. */
    rapPoint(to = V()) { root.updateWorldMatrix(true, false); return to.copy(GLASS).applyMatrix4(root.matrixWorld) },
    get suit() { return grow }, set suit(v) { grow = clamp(v); if (grow === 0 || grow === 1) dress() },
    /** Radians: 2 pi is one stride of strideLength(walkSpeed) metres, two steps, starting as the right heel lands. */
    get walkPhase() { return f.walk }, set walkPhase(v) { f.walk = v },
    /** Metres a second, 0.8 to 4.5. He breaks into a run at about 2.2. */
    get walkSpeed() { return f.speed }, set walkSpeed(v) { f.speed = v },
    /** Right foot, then left: where the part of the sole that bears is in the world, and whether it is on the ground. The same two objects every time. Call it after update(). */
    feet() {
      SIDES.forEach(([S], i) => {
        const b = bones[B['foot' + S]], t = bones[B['toe' + S]], o = soles[i], a = name === 'walk' ? FEET[i].pitch : 0; t.updateWorldMatrix(true, false); o.down = name === 'walk' ? f.down[i] : FLOOR.has(name)
        o.p.set(0, -SOLE, lerp(-0.05, HEEL, ss(0, 0.2, a))).applyMatrix4(b.matrixWorld); if (a < 0) o.p.lerp(v6.set(0, -HINGE, -0.04).applyMatrix4(t.matrixWorld), ss(0, 0.2, -a)) // on the heel, flat, on the toes
      }); return soles
    },
    get poseName() { return name },
    pose(p) { if (!POSES[p]) throw new Error('figure: no pose called ' + p); if (p !== name) { from.copy(now); woke = name === 'sleep'; was = name; name = p; since = 0 } return api },
    /** Hands the body to fn(pose, seconds), drawn on every frame because feet that touch a floor must not judder. */
    act(fn) { f.act = fn; return api.pose('act') },
    look(y = 0, p = 0) { wantYaw = clamp(y, -1.2, 1.2); wantPitch = clamp(p, -0.8, 0.8) },
    knock() { knockAt = clock; force = true },
    /** One knock on the glass. Call it once he has arrived in 'rap'; as close together as 0.18 s. */
    rap() { api.pose('rap'); rapAt = clock; force = true },
    update(t, dt = 1 / 60) {
      clock = t; const step = t - knockAt < 0.2 || t - rapAt < 0.42 || (WAKE[name] && since < (name === 'stir1' ? 0.8 : WAKE[name])) ? 1 / 24 : 1 / 12, gap = t - last // fast action is drawn on ones
      if (name === 'act' || name === 'walk') { last = t; force = false; draw(t, gap > 0 && gap < 1 ? gap : dt); return }
      if (force && rapAt > last && rapAt <= t && t - rapAt < 1 / 24) { const d = rapAt - last; last = rapAt; force = false; draw(rapAt, d < 1 ? d : dt); return } // counted from the call, so the hit is on time
      if (!force && gap >= 0 && gap < step - 1e-4) return
      const d = gap > 0 && gap < 1 ? gap : dt; last = force || gap > 1 || gap < 0 ? t : last + floor(gap / step + 1e-3) * step; force = false; draw(last, d)
    },
    setShadow(on) { for (const m of [clothes, suit, visor]) m.castShadow = m.receiveShadow = !!on },
  }
  dress(); draw(0, 0); first = true; force = true; return api
}

/* ------------------------------------------------------------------ try it: --set=pose=float,suit=1,view=ref */

export function demo({ scene, camera, params }) {
  const pose = params.pose || 'float', s = params.suit ?? '1', view = params.view || { float: 'ref', fly: 'chase', sit: 'desk', lean: 'desk', sleep: 'desk', stir1: 'desk', stir2: 'desk', listen: 'desk', rap: 'desk' }[pose] || 'back', fig = makeFigure(null, params.hair), { root } = fig; scene.add(starPoints(1500, 900))
  fig.suit = s === 'grow' ? 0 : +s; fig.pose(pose); if (params.shadow) fig.setShadow(true); if (params.laptop) fig.hands.set(0.1, 0.022, -0.1); if (params.yaw || params.pitch) fig.look(+(params.yaw || 0), +(params.pitch || 0)); scene.add(root)
  const key = new THREE.DirectionalLight(0xffffff, 2.7), amb = new THREE.AmbientLight(0xffffff, 0.22); scene.add(key, amb); let at = V(0, -0.02, 0), eye = { front: [0.5, 0.1, -3], back: [0.6, 0.35, 3], side: [3, 0.15, 0.2], close: [-0.75, 0.75, 1.25], far: [1.2, 4.2, 7.5], ref: [0.25, -0.95, -2.95], chase: [0.5, 1.5, 3.4], desk: [0.45, 0.62, 1.45], hand: [0.7, 0.5, -0.9], face: [0.25, 0.65, -1.2] }[view]
  if (pose === 'fly' && !params.upright) { root.rotation.x = -PI / 2; if (view === 'back') eye = [0.4, 0.5, 3.2] }
  if (view === 'ref') { root.rotation.set(-0.1, 0.3, -0.8); at = V(-0.12, 0.02, 0) }
  if (view === 'close' || view === 'face') at = V(0, 0.42, 0.05)
  if (view === 'hand') at = V(0.1, 0.12, -0.35)
  if (['sit', 'lean', 'sleep', ...Object.keys(WAKE)].includes(pose)) {
    root.position.y = SIT; const g = inkMaterial({ tone: 0.55, dir: [1, 0.1, 0.1] }), b = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), g); m.position.set(x, y, z); m.castShadow = m.receiveShadow = !!params.shadow; scene.add(m) }
    b(1.6, 0.04, 0.7, 0, 0.72, -0.65); b(0.44, 0.04, 0.42, 0, 0.48, 0); for (const x of [-0.19, 0.19]) for (const z of [-0.18, 0.18]) b(0.03, 0.46, 0.03, x, 0.23, z); b(6, 0.02, 6, 0, -0.01, 0); b(0.5, 0.02, 0.16, 0, 0.75, -0.5)
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.02), inkMaterial({ tone: 1, glow: 0.7 })); mon.position.set(0, 1.08, -0.85); if (view !== 'front') scene.add(mon); const l = new THREE.PointLight(0xffffff, 1.4); l.position.set(0, 1.05, -0.7); scene.add(l); key.intensity = params.key ? +params.key : 2.2; amb.intensity = 0.14
    at = view === 'hand' ? V(0.1, 0.78, -0.42) : V(0, 0.92, -0.15); if (view === 'front') at.set(0, 1.12, 0); eye = view === 'front' ? [0.12, 1.32, -1.42] : view === 'hand' ? [0.55, 1.1, -1.05] : [eye[0], eye[1] + (view === 'desk' ? 0.75 : SIT + 0.1), eye[2]]
  } else if (pose === 'stand' || pose === 'walk' || pose === 'kneel') { root.position.y = STAND - 0.96; const fl = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-PI / 2), inkMaterial({ tone: 0.3 })); fl.position.y = -0.96; if (view !== 'close') scene.add(fl) }
  camera.position.set(...eye); camera.lookAt(at); if (params.fov) { camera.fov = +params.fov; camera.updateProjectionMatrix() }
  const right = V(1, 0, 0).applyQuaternion(camera.quaternion), to = V(0, 0, 1).applyQuaternion(camera.quaternion); key.position.copy(right).multiplyScalar(-2.2).addScaledVector(to, 2.8).addScaledVector(V(0, 1, 0).applyQuaternion(camera.quaternion), 2.6); key.target.position.set(0, 0, 0); scene.add(key.target)
  if (params.shadow) { key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = key.shadow.camera.bottom = -1.6; key.shadow.camera.right = key.shadow.camera.top = 1.6; key.shadow.bias = -0.002 }
  if (params.lamp) { const l = visitorLight({ size: 0.5, power: 1.2 }); l.position.set(-0.7, 0.5, 0.7); scene.add(l) }
  let knocked = 0; return (t, dt) => { if (params.wake && t > +params.wake) fig.pose('sit'); if (s === 'grow') fig.suit = ss(0, 1, t - 1); fig.walkSpeed = +(params.speed || 1.2); fig.walkPhase = t * fig.walkSpeed / strideLength(fig.walkSpeed) * TAU; if (params.knock && t > +params.knock && !knocked) { knocked = 1; fig[pose === 'rap' ? 'rap' : 'knock']() } fig.update(t, dt) }
}
