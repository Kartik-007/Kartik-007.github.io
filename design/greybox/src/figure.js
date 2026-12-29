// Kartik: a man in a hoodie who turns into an astronaut. We mostly see his back, never his face.
// Two skinned skins (clothes, suit) share one skeleton, so he costs four draw calls. Folds are modelled, and the crease of every fold is also inked by the shader.
import * as THREE from 'three'
import { inkMaterial, inkU, starPoints, visitorLight } from './ink.js'
import { clamp, lerp, ss, rnd, TAU } from './util.js'
import { ankle, upper, pelvisHeight, strideLength, running, newBody, newFoot, BALL, SOLE, HEEL, HINGE } from './gait.js'
export { strideLength } // metres for each 2 pi of walkPhase

const { PI, sin, cos, abs, min, max, sqrt, hypot, sign, exp, floor } = Math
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
class Kit {
  constructor() { this.a = { position: [], normal: [], skinIndex: [], skinWeight: [], aA: [], aF: [], aD: [], aC: [] }; this.i = [] }
  /** mark: cloth with the print on it, or a part of the helmet. bone: a bone name or (x, y, z) => [name, weight, name, weight]. core: where the part comes out of when it grows. wait: when it starts, 0 to 0.55. */
  add(g, { m, bone, tone = 0.95, dir = [0.1, 1, 0.06], core = (x, y, z) => [x * 0.5, y, z * 0.5], wait = 0, hard = !g.c, mark = 0 }) {
    const { a, i } = this, o = a.position.length / 3, N = g.p.length / 3, p = Float32Array.from(g.p), n = new Float32Array(N * 3), v = V(), q = V(), w = V(), e = V(), nm = m && new THREE.Matrix3().getNormalMatrix(m), D = V(...dir)
    for (let k = 0; k < N; k++) { v.fromArray(p, k * 3); if (m) v.applyMatrix4(m); v.toArray(p, k * 3); if (g.n) { v.fromArray(g.n, k * 3); if (nm) v.applyNormalMatrix(nm); v.toArray(n, k * 3) } }
    if (m) D.transformDirection(m)
    const mid = V(); for (let k = 0; k < N; k++) mid.add(v.fromArray(p, k * 3)); mid.divideScalar(N)
    let vol = 0; for (let k = 0; k < g.t.length; k += 3) { v.fromArray(p, g.t[k] * 3).sub(mid); q.fromArray(p, g.t[k + 1] * 3).sub(mid); w.fromArray(p, g.t[k + 2] * 3).sub(mid); vol += v.dot(e.crossVectors(q, w)); if (!g.n) { q.sub(v); w.sub(v); e.crossVectors(q, w); for (let j = 0; j < 3; j++) for (let l = 0; l < 3; l++) n[g.t[k + j] * 3 + l] += e.getComponent(l) } }
    const s = vol < 0 ? -1 : 1
    for (let k = 0; k < g.t.length; k += 3) s < 0 ? i.push(o + g.t[k], o + g.t[k + 2], o + g.t[k + 1]) : i.push(o + g.t[k], o + g.t[k + 1], o + g.t[k + 2])
    for (let k = 0; k < N; k++) {
      const x = p[k * 3], y = p[k * 3 + 1], z = p[k * 3 + 2], b = typeof bone === 'string' ? [bone, 1] : bone(x, y, z); v.fromArray(n, k * 3).normalize(); if (!g.n) v.multiplyScalar(s)
      a.position.push(x, y, z); a.normal.push(v.x, v.y, v.z); a.skinIndex.push(B[b[0]], b[2] ? B[b[2]] : 0, 0, 0); a.skinWeight.push(b[1], b[2] ? b[3] : 0, 0, 0)
      a.aA.push(tone, typeof wait === 'number' ? wait : wait(x, y, z), +hard, mark); a.aF.push(...(g.c ? g.c.slice(k * 4, k * 4 + 4) : [1, 0, 1, 0])); a.aD.push(D.x, D.y, D.z); a.aC.push(...core(x, y, z))
    }
  }
  build() {
    const g = new THREE.BufferGeometry(), size = { position: 3, normal: 3, skinIndex: 4, skinWeight: 4, aA: 4, aF: 4, aD: 3, aC: 3 }
    for (const k in this.a) g.setAttribute(k, k === 'skinIndex' ? new THREE.Uint16BufferAttribute(this.a[k], 4) : new THREE.Float32BufferAttribute(this.a[k], size[k]))
    g.setIndex(this.i); return g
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

/* ------------------------------------------------------------------ clothes */

/** Which way hair grows from: true where the scalp (a direction from the middle of the skull) has hair. */
const hairy = (x, y, z) => (y > 0.52 ? true : y > -0.18 ? z > lerp(-0.22, -0.78, (y + 0.18) / 0.7) : y > -0.78 && z > 0.12)
const SKULL = V(0, 0.712, 0), scalp = (d, k = 1) => V(d.x * 0.077 * k, SKULL.y + d.y * 0.108 * k, d.z * 0.096 * k)

/** Kartik at the desk: oversized pale hoodie with the hood down, dark curls, headphones, glasses. The print on the back is drawn by the shader. */
const makeClothes = () => {
  const kit = new Kit(), CLOTH = 0.92, JEAN = 0.3, STAY = 9, core = (x, y, z) => [x * 0.8, y, z * 0.8] // STAY: does not shrink when the suit comes
  const T = curve([-0.075, 0.178, 0.135, 0.138], [-0.03, 0.186, 0.142, 0.144], [0.03, 0.216, 0.17, 0.172], [0.14, 0.208, 0.158, 0.166], [0.28, 0.212, 0.146, 0.16], [0.38, 0.212, 0.13, 0.148], [0.43, 0.198, 0.108, 0.126], [0.47, 0.158, 0.09, 0.104], [0.5, 0.11, 0.082, 0.092], [0.53, 0.085, 0.07, 0.076])
  kit.add(trunk({ K: T, y0: -0.035, y1: 0.53, nu: 80, na: 76, fold: folds({ len: 0.05, warp: 1.7, seed: 3, gate: 0.32, tilt: 10, k: 8 }), amp: (y, a) => 0.02 * (0.35 + 0.9 * ss(0.2, 0.02, y) + 0.25 * ss(0.3, 0.42, y)) * (sin(a) > 0 ? lerp(1, 0.35, ss(0.13, 0.22, y)) : 1) }), { bone: spineBone, tone: CLOTH, core, mark: 1 })
  kit.add(grid(6, 96, (u, a) => { const y = lerp(-0.092, -0.026, u), q = trunkAt(T, max(y, -0.075), a), r = 1.0 + 0.012 * abs(sin(a * 24)) - (u === 0 || u === 1 ? 0.12 : 0); return [q[0] * r, y, q[2] * r, cos(a * 48), 0.5] }), { bone: 'hips', tone: CLOTH * 0.82, core })
  kit.add(patch((u, v) => { const y = lerp(0.17, 0.0, u), a = PI * lerp(1.27, 1.73, v), q = trunkAt(T, y, a), l = hypot(q[0], q[2]); return [q, [q[0] / l, 0, q[2] / l]] }, 8, 14, 0.012), { bone: spineBone, tone: CLOTH, core })
  // the hood, down: a thick roll round the neck that hangs as a pouch at the back
  const roll = (u, a) => { const s = sin(a), b = ss(-0.35, 1, s), f = ss(0.25, -1, s), top = lerp(lerp(0.556, 0.592, b), 0.545, f), low = lerp(lerp(0.47, 0.3, b ** 3.2), 0.435, f), ro = lerp(lerp(0.138, 0.188, b ** 1.4), 0.118, f), ri = lerp(0.068, 0.076, b); return curve([0, ri * 0.92, 0.47], [0.16, ri, top - 0.022], [0.32, lerp(ri, ro, 0.38), top], [0.54, ro * 0.92, lerp(top, low, 0.24)], [0.8, ro, lerp(top, low, 0.72)], [0.93, ro * 0.93, low], [1, ro * 0.66, low + 0.025])(u) }
  const hf = folds({ len: 0.034, warp: 1.9, seed: 21, gate: 0.12, k: 8 }), hoodDown = { bone: (x, y) => mixBone('chest', 'neck', 0.6 * ss(0.5, 0.58, y)), tone: CLOTH, core: (x, y, z) => [x * 0.6, lerp(0.42, y, 0.6), z * 0.5], wait: -0.12 }
  kit.add(grid(44, 76, (u, a) => { const [r, y] = roll(u, a), b = ss(0, 1, sin(a)), f = hf(cos(a) * 0.14, u * lerp(0.17, 0.36, b), sin(a) * 0.14), d = (f[0] - 0.7) * 0.02 * ss(0.12, 0.3, u) * ss(1, 0.9, u); return [cos(a) * (r + d) * 1.04, y + d * 0.3, sin(a) * (r + d), f[1], f[2] * ss(0.1, 0.2, u), f[3], f[4] * ss(0.1, 0.2, u) * b] }), hoodDown)
  const lip = []; for (let i = 0; i <= 26; i++) { const a = -PI / 2 + lerp(0.3, TAU - 0.3, i / 26), e = ss(3, 0, min(i, 26 - i)), [r, y] = roll(0.27, a); lip.push([cos(a) * (r + e * 0.012) * 1.04, y + 0.004 - e * 0.02, sin(a) * (r + e * 0.018)]) }
  kit.add(sweep(lip, 64, 8, (p) => V(p.x * 0.4, 0.08, p.z * 0.4), (u, a) => { const q = u === 0 || u === 1 ? 0.3 : 1; return [cos(a) * 0.0105 * q, sin(a) * 0.0145 * q, sin(a - 0.5), 0.6] }), hoodDown)
  // neck, and a face that is only a shape
  const skin = { wait: STAY, tone: 0.17, bone: (x, y) => mixBone('neck', 'head', ss(0.53, 0.6, y)) }
  kit.add(grid(8, 24, (u, a) => [cos(a) * 0.054, lerp(0.44, 0.65, u), sin(a) * 0.057 + 0.012]), { ...skin, tone: 0.26 })
  const shell = (k, f) => grid(28, 36, (u, a) => { const y = cos(u * PI), r = sin(u * PI), d = V(cos(a) * r, y, sin(a) * r), j = ss(0, -1, y), q = scalp(d, k * f(d)); return [q.x * (1 - 0.14 * j), q.y - 0.014 * j, q.z * (d.z > 0 ? 1 - 0.42 * j : 1) - 0.034 * ss(-0.3, -1, y)] })
  kit.add(shell(1, () => 1), skin); kit.add(shell(1.07, (d) => (hairy(d.x, d.y, d.z) ? 1 : 0.86)), { ...skin, tone: 0.16, hard: 2, bone: 'head' })
  // curls: fat wavy locks, flat like brush strokes, that lift off the scalp and fall away from the crown; then a fringe
  const crown = V(0.1, 0.84, 0.52).normalize(), taper = curve([0, 0.7], [0.35, 1], [0.7, 0.72], [1, 0.03])
  const lock = (d, i, { L, up, turn, w = 1, way }) => {
    const j = (n) => rnd(i * 7.31 + n * 3.7), N = V(d.x / 0.077, d.y / 0.108, d.z / 0.096).normalize(), t = way || crown.clone().negate().add(V(0, -0.3, 0)); t.addScaledVector(N, -t.dot(N)).normalize().applyAxisAngle(N, turn)
    const S = N.clone().cross(t), p = scalp(d, 1.03), c = (noise(d.x * 3 + 7, d.y * 3, d.z * 3) > 0.5 ? 1 : -1) * L * lerp(0.12, 0.26, j(5)), R = lerp(0.016, 0.0235, j(6)) * w, at = (n, l, s) => { const q = p.clone().addScaledVector(N, n * up).addScaledVector(t, l * L).addScaledVector(S, s * c); return [q.x, q.y, q.z] }
    kit.add(sweep([at(-0.4, 0, 0), at(0.7, 0.18, 0.5), at(1, 0.42, 1), at(0.85, 0.66, 0.1), at(0.55, 0.86, -0.9), at(0.7, 1, -0.4)], 12, 8, () => N.clone(), (u, a) => { const q = R * taper(u)[0]; return [cos(a) * q * 0.62, sin(a) * q * 1.1, sin(a - 0.55), u < 0.9 ? 0.7 : 0, sin(a + 0.4), u > 0.25 && u < 0.8 ? 0.45 : 0] }), { bone: 'head', wait: STAY, hard: 2, tone: lerp(0.24, 0.42, j(7)) })
  }
  for (let i = 0; i < 190; i++) {
    const y = 1 - ((i + 0.5) / 190) * 2, r = sqrt(1 - y * y), d = V(cos(i * 2.39996) * r, y, sin(i * 2.39996) * r), j = (n) => rnd(i * 5.17 + n * 2.9); if (!hairy(d.x, d.y, d.z)) continue
    const cup = abs(d.x) > 0.74 && abs(d.y) < 0.46 && abs(d.z) < 0.52, band = abs(d.z) < 0.24 && d.y > 0.1, low = d.y < -0.1
    lock(d, i, { L: lerp(0.062, 0.105, j(2)) * (cup ? 0.5 : low ? 1.05 : d.z < -0.3 && d.y < 0.85 ? 0.68 : 1), up: (0.014 + 0.026 * j(3) ** 1.6 + 0.014 * max(0, d.y)) * (cup ? 0.2 : band ? 0.7 : low ? 0.8 : 1), turn: (noise(d.x * 2.3 + 4, d.y * 2.3 + 9, d.z * 2.3) - 0.5) * 4 + (j(1) - 0.5) * 0.6 })
  }
  for (let i = 0; i < 18; i++) { const x = (((i * 0.618) % 1) - 0.5) * 1.5, y = lerp(0.62, 0.78, rnd(i + 3)); lock(V(x, y, -sqrt(max(0.05, 1 - x * x - y * y))).normalize(), 900 + i, { L: lerp(0.042, 0.062, rnd(i + 40)), up: 0.012 + 0.012 * rnd(i + 60), turn: x * 0.5 + (rnd(i + 80) - 0.5) * 0.7, w: 0.9, way: V(0.25, -1, -0.3) }) }
  // headphones
  const phones = { bone: 'head', wait: STAY, hard: 1 }
  kit.add(strap([[-0.107, 0.72, 0.006], [-0.107, 0.77, 0.006], [-0.088, 0.826, 0.006], [-0.046, 0.86, 0.006], [0, 0.869, 0.006], [0.046, 0.86, 0.006], [0.088, 0.826, 0.006], [0.107, 0.77, 0.006], [0.107, 0.72, 0.006]], 0.03, 0.013, (p) => V(p.x, p.y - 0.75, 0), 40), { ...phones, tone: 0.42 })
  for (const [S, s] of SIDES) {
    const cup = M(s * 0.078, 0.704, 0.008, 0, s * 0.08, -s * PI / 2 - s * 0.04, 1.2, 1, 1)
    kit.add(lathe([[0.02, 0], [0.038, 0], [0.043, 0.005], [0.043, 0.014], [0.037, 0.019], [0.02, 0.019]], 28), { ...phones, m: cup, tone: 0.16 })
    kit.add(lathe([[0.034, 0.017], [0.0405, 0.021], [0.0405, 0.034], [0.035, 0.043], [0.026, 0.045], [0.026, 0.042], [0, 0.042]], 28), { ...phones, m: cup, tone: 0.32 })
    kit.add(box(0.012, 0.05, 0.02, 0.004), { ...phones, m: M(s * 0.111, 0.752, 0.006), tone: 0.45 })
    // glasses: the rims are what catches the light
    const rim = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU, c = cos(a), q = sin(a), x = s * 0.0345 + sign(c) * abs(c) ** 0.72 * 0.028; rim.push([x, 0.714 + sign(q) * abs(q) ** 0.72 * 0.0225, -0.107 + abs(x) * 0.16]) }
    const wire = { ...phones, tone: 1.7 }, thin = (r) => (u, a) => [cos(a) * r, sin(a) * r]; kit.add(sweep(rim, 40, 6, (p) => V(p.x - s * 0.0345, p.y - 0.714, 0).normalize(), thin(0.0026)), wire)
    kit.add(sweep([[s * 0.0625, 0.721, -0.097], [s * 0.076, 0.722, -0.07], [s * 0.083, 0.718, -0.02]], 10, 6, () => V(0, 1, 0), thin(0.0024)), wire); if (s > 0) kit.add(sweep([[-0.008, 0.718, -0.106], [0, 0.722, -0.109], [0.008, 0.718, -0.106]], 6, 6, () => V(0, 1, 0), thin(0.0024)), wire)
    kit.add(sweep([[s * 0.036, 0.52, -0.12], [s * 0.043, 0.45, -0.137], [s * 0.045, 0.38, -0.147], [s * 0.043, 0.31, -0.157]], 20, 6, () => V(0, 0, -1), (u, a) => { const r = u > 0.9 ? 0.005 : 0.0032; return [cos(a) * r, sin(a) * r] }), { bone: 'chest', tone: 1, core }) // drawstrings
    // sleeves: wide, bunched at the elbow and over the cuff, with the shoulder seam dropped
    const x = 0.187 * s, R = curve([0, 0.084], [0.1, 0.081], [0.2, 0.078], [0.28, 0.081], [0.37, 0.079], [0.44, 0.074], [0.48, 0.063], [0.5, 0.05], [0.515, 0.036])
    kit.add(limb({ x, y: 0.415, R, top: 0.66, slope: 0.62, len: 0.515, nu: 92, na: 44, ring: 0.062, fold: folds({ len: 0.042, warp: 2.6, seed: 31 + s, gate: 0.2, tilt: 14, k: 12 }), amp: (m) => 0.0135 * (0.45 + 1.0 * exp(-(((m - 0.28) / 0.08) ** 2)) + 0.9 * ss(0.36, 0.46, m)) }), { bone: armBone(S), tone: CLOTH, core: (a, b, c) => [x + (a - x) * 0.6, b, c * 0.6] })
    kit.add(grid(6, 44, (u, a) => { const r = (0.042 + 0.0016 * abs(sin(a * 11))) * (u === 0 || u === 1 ? 0.8 : 1); return [0.2 * s + cos(a) * r, lerp(-0.055, -0.112, u), sin(a) * r, cos(a * 22), 0.5] }), { bone: 'fore' + S, tone: CLOTH * 0.82, core: (a, b, c) => [0.2 * s + (a - 0.2 * s) * 0.6, b, c * 0.6] })
    hand(kit, S, s, { r: 0.0088, pw: 0.03, ph: 0.102, pd: 0.082, tone: 0.74, wait: 0 })
    // trousers and socks
    const lx = 0.1 * s, PR = curve([0, 0.096], [0.1, 0.093], [0.25, 0.083], [0.43, 0.071], [0.55, 0.069], [0.7, 0.064], [0.79, 0.063], [0.825, 0.06], [0.835, 0.03])
    kit.add(limb({ x: lx, y: -0.03, R: PR, len: 0.835, nu: 108, na: 36, fold: folds({ len: 0.036, warp: 3, seed: 50 + s, gate: 0.36, tilt: 13 }), amp: (m) => 0.011 * (0.35 + 0.8 * exp(-(((m - 0.43) / 0.07) ** 2)) + 0.7 * exp(-(((m - 0.05) / 0.07) ** 2)) + 1.1 * ss(0.7, 0.8, m)), seam: 0.9 }), { bone: legBone(S), tone: JEAN, core: (a, b, c) => [lx + (a - lx) * 0.7, b, c * 0.7] })
    kit.add(grid(22, 24, (u, a) => { const q = footShape(0.86, 0.95, 0.072, -0.178, -0.078)(u, a); return [...q, sin(u * 40), u > 0.2 && u < 0.4 ? 0.4 : 0, (u - 0.8) * 9, 0.8] }), { bone: toeBone(S), tone: 0.9, m: M(lx, -0.88, 0), dir: [0, 0.2, 1], core: (a, b, c) => [lx + (a - lx) * 0.7, lerp(-0.88, b, 0.8), c * 0.8] })
  }
  const J = curve([-0.15, 0.001, 0.001, 0.001], [-0.14, 0.06, 0.05, 0.05], [-0.11, 0.125, 0.092, 0.1], [-0.05, 0.168, 0.115, 0.126], [0.04, 0.16, 0.112, 0.118])
  kit.add(trunk({ K: J, y0: -0.15, y1: 0.03, nu: 22, na: 48, fold: folds({ len: 0.04, seed: 77, gate: 0.4, tilt: 12, k: 9 }), amp: () => 0.007 }), { bone: 'hips', tone: JEAN, core })
  const { position: P, aA } = kit.a; for (let i = 0; i < P.length / 3; i++) if (aA[i * 4 + 1] === STAY) P[i * 3 + 1] -= 0.014 * ss(0.54, 0.6, P[i * 3 + 1]) // settle the head on the neck
  return kit.build()
}

/* ------------------------------------------------------------------ suit */

const makeSuit = () => {
  const kit = new Kit(), WHITE = 0.96, HARD = 0.86, METAL = 0.68, DARK = 0.26, late = (x, y) => 0.1 * ss(0.15, 0.35, abs(y - 0.28))
  const T = curve([-0.15, 0.001, 0.001, 0.001], [-0.14, 0.07, 0.06, 0.06], [-0.105, 0.145, 0.115, 0.125], [-0.04, 0.196, 0.143, 0.152], [0.05, 0.206, 0.152, 0.156], [0.13, 0.196, 0.15, 0.15], [0.24, 0.208, 0.16, 0.156], [0.35, 0.218, 0.155, 0.152], [0.43, 0.222, 0.138, 0.14], [0.475, 0.188, 0.124, 0.128], [0.51, 0.142, 0.122, 0.125], [0.53, 0.13, 0.12, 0.12])
  kit.add(trunk({ K: T, y0: -0.15, y1: 0.53, nu: 104, na: 84, fold: folds({ len: 0.036, warp: 2.8, seed: 5, gate: 0.26, tilt: 10, k: 9 }), amp: (y) => 0.012 * (0.75 + 0.5 * exp(-(((y - 0.1) / 0.09) ** 2))) }), { bone: spineBone, tone: WHITE, wait: late, core: (x, y, z) => [x * 0.7, y, z * 0.65] })
  // neck: soft ribs, then a metal ring that turns with the helmet
  kit.add(grid(24, 48, (u, a) => { const w = sin(u * 4 * PI), r = lerp(0.158, 0.146, u) + 0.009 * (sqrt(abs(w)) - 0.6); return [cos(a) * r, lerp(0.455, 0.553, u), sin(a) * r * 0.97, w, 0.9] }), { bone: (x, y) => mixBone('chest', 'head', ss(0.475, 0.55, y)), tone: HARD, wait: 0.2, core: (x, y, z) => [x * 0.6, 0.46, z * 0.6] })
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
  makePack(kit, { WHITE, HARD, METAL, DARK })
  // chest: strap yoke, small box, control box with knobs, hoses round to the pack
  const chest = { bone: 'chest', core: (x, y, z) => [x * 0.6, lerp(0.3, y, 0.7), z * 0.5] }, knob = (x, y, z, r, tone, h = 0.02) => { const m = M(x, y, z, -PI / 2, 0, 0); kit.add(lathe([[r * 1.35, 0], [r * 1.35, 0.005], [r, 0.005], [r * 0.92, h], [0, h]], 16), { ...chest, m, tone, wait: 0.34 }); kit.add(box(r * 0.3, 0.004, r * 1.5, 0.001), { ...chest, m: M(x, y, z - h, -PI / 2, 0, 0).multiply(M(0, 0, 0, 0, x * 40, 0)), tone: 0.95, wait: 0.34 }) }
  kit.add(box(0.225, 0.13, 0.085, 0.014, 2), { ...chest, m: M(0, 0.285, -0.18), tone: HARD, wait: 0.24 })
  kit.add(box(0.19, 0.1, 0.012, 0.004), { ...chest, m: M(0, 0.283, -0.224), tone: WHITE, wait: 0.28 })
  knob(-0.055, 0.303, -0.23, 0.0165, DARK); knob(0.002, 0.303, -0.23, 0.0165, DARK); knob(-0.055, 0.257, -0.23, 0.0165, DARK); knob(0.058, 0.257, -0.23, 0.012, METAL)
  kit.add(box(0.05, 0.03, 0.008, 0.002), { ...chest, m: M(0.058, 0.304, -0.231), tone: 0.1, wait: 0.3 })
  for (const x of [-0.012, 0.003, 0.018]) kit.add(box(0.006, 0.02, 0.018, 0.002), { ...chest, m: M(x, 0.256, -0.236, 0.4, 0, 0), tone: METAL, wait: 0.34 })
  kit.add(box(0.12, 0.066, 0.055, 0.01, 2), { ...chest, m: M(0, 0.39, -0.165, 0.18, 0, 0), tone: HARD, wait: 0.26 }); kit.add(box(0.075, 0.034, 0.01, 0.002), { ...chest, m: M(0, 0.392, -0.194, 0.18, 0, 0), tone: 0.12, wait: 0.3 })
  kit.add(box(0.09, 0.022, 0.05, 0.006), { ...chest, m: M(0, 0.21, -0.175), tone: METAL, wait: 0.28 })
  for (const [S, s] of SIDES) {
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
  return kit.build()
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

const VERT_HEAD = /* glsl */ `attribute vec4 aA, aF; attribute vec3 aD, aC; uniform float uGrow, uWorn; varying vec4 vF; varying vec3 vD; varying float vTone, vHard, vMark, vLid;`
// The suit swells out of its core, a little past its size and back; the clothes shrink under it; the helmet closes upwards from the neck ring, round the hair.
const VERT_BODY = /* glsl */ `vLid = 0.; { float s = smoothstep(aA.y, aA.y + .42, uGrow), g = uWorn > .5 ? 1. - smoothstep(aA.y + .3, aA.y + .6, uGrow) : s + s * (1. - s) * s * .9; transformed = mix(aC, position, g);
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
// Hair: flat greys, no hatching; the strands are drawn by the creases.
vec3 hairTone(float l){ return vec3(pow(l > .5 ? .55 : l > .26 ? .4 : l > .12 ? .29 : l > .045 ? .185 : .03, 2.2)); }
float crease(float c, float g, float px){ float w = fwidth(c) + 1e-5, k = px * g; return (1. - smoothstep(w * (k - .45), w * (k + .45), abs(c))) * step(.12, g) * (1. - smoothstep(.45, 1.1, w)); }
vec3 figTone(float L, vec3 p, vec3 n, vec3 dir, float tone){
  if (vLid > .999) discard; // the part of the helmet that is not there yet
    float t = tone * vTone, px = uSpacing / 5.2 * (.55 + .8 * n3(p * 23. + uBoil * .17)), ln = max(crease(vF.x, vF.y, px), crease(vF.z, vF.w, px)); L *= mix(1.12, 1., min(vHard, 1.)); vec3 c = vHard > 1.5 ? hairTone(L * t) : vHard > .5 ? hardTone(L * t, p, n) : inkTone(L, p, n, vD, t);
  if (vMark > .5 && p.z > .04) { // the print: a dark block, and lines too small to read
    vec2 q = p.xy + (vec2(n3(p * 70.), n3(p * 70. + 9.)) - .5) * .004; float r = (q.y - .052) / .0175, i = floor(r), f = fract(r);
    if (abs(q.x) < .1 && abs(q.y - .262) < .09) { t *= .14; c = inkTone(L, p, n, vec3(.6, .8, 0.), t); ln = 0.; }
    else if (i >= 0. && i < 6. && f > .34 && f < .7 && q.x > -.1 && q.x < -.03 + .06 * h3(vec3(i, 3., 1.)) && n3(vec3(q.x * 150., i * 7., 0.)) > .3) ln = 1.;
  }
  return L * t > (vHard > 1.5 ? .05 : .13) ? mix(c, vec3(.0008), ln) : max(c, vec3(.05) * ln * uScratch * smoothstep(-.02, .1, L * t + .03));
}
#define inkTone figTone
`
const VISOR_FRAG = /* glsl */ `varying vec2 vUv; uniform float uBoil; float h(float n){ return fract(sin(n * 91.7) * 4371.5); }
void main(){ vec2 p = vUv * 2. - 1.; p += vec2(h(uBoil), h(uBoil + 5.)) * .008; float r = length(p), a = atan(p.y, p.x), px = fwidth(r);
  float main = smoothstep(px, 0., abs(r - .8) - .06 * smoothstep(.62, .0, abs(a - 2.25))) * step(abs(a - 2.25), .62), dash = smoothstep(px, 0., abs(r - .8) - .035) * step(abs(a - 1.38), .1), low = smoothstep(px, 0., abs(r - .86) - .014 * smoothstep(.5, 0., abs(a + .85))) * step(abs(a + .85), .5);
  gl_FragColor = vec4(vec3(max(max(main, dash) * .78, low * .22)), 1.); }`

/** One skin on the skeleton. */
const skin = (geo, skeleton, uGrow, worn) => {
  const uniforms = { uGrow, uWorn: { value: worn } }, m = new THREE.SkinnedMesh(geo, inkMaterial({ tone: 1, vertexHead: VERT_HEAD, vertexBody: 'vF = aF; vD = aD; vTone = aA.x; vHard = aA.z; vMark = uWorn * aA.w;\n' + VERT_BODY, fragmentHead: FRAG_HEAD, uniforms }))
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

const BODY = newBody(), FEET = [newFoot(), newFoot()], v6 = V(), v7 = V(), FLOOR = new Set(['stand', 'sit', 'lean', 'sleep', 'kneel', 'stir1', 'stir2', 'listen', 'rap'])
// The end, at his real desk (src/room.js), measured from where he sits. Changes between these poses are planned hand by hand (see `carry`), so nothing goes through the desk.
// WAKE: seconds each takes to arrive (fig.ease 0.8 is normal speed). GLASS: where his knuckles meet the monitor. RAP: how far they are from it, one number for each drawing after rap(), then resting.
const DESK = 0.74 - SIT, WAKE = { stir1: 0.3, stir2: 0.95, listen: 0.34, rap: 0.9 }, GLASS = V(0.08, 0.515, -0.989), RAP = [0.055, 0.085, 0, 0.026, 0.034], NEAR = 0.028, RAP_HIT = 2 / 24
const FIST = [V(-0.42, -0.85, -0.42), V(-0.6, -0.65, 0.35)].map((d, i, a) => { const at = V(...THUMB).normalize(), q = a.map((e) => new THREE.Quaternion().setFromUnitVectors(at, e.clone().normalize())); return i ? q[0].invert().multiply(q[1]) : q[0] }) // the thumb, folded under the fingers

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
    const n = floor(f.rap * 24 + 0.05), far = n < RAP.length ? RAP[n] : lerp(RAP.at(-1), NEAR, ss(0.2, 0.4, f.rap)), back = (far - NEAR) / 0.057, b = sin(t * 1.4) * 0.008
    P.hip.set(-0.03, 0.13, -0.09); P.rot('hips', -0.5, 0.08, 0.03).rot('spine', -0.32 + b, 0.1, 0.04).rot('chest', -0.26, 0.14 - 0.06 * back, 0.03).rot('neck', 0.32, -0.14).rot('head', 0.33 - 0.03 * back, -0.12)
    P.reach('leg', 'R', V(0.16, 0.082 - SIT, -0.3), V(0.25, 0.1, -1)).flatFoot('R', 0.2); P.reach('leg', 'L', V(-0.15, 0.082 - SIT, -0.12), V(-0.25, 0.1, -1)).flatFoot('L', 0.25)
    P.reach('arm', 'L', V(-0.24, DESK + 0.055, -0.62), V(-1, 0.1, 0.5)).aimHand('L', V(-0.12, -0.1, -1), V(0, -1, 0)).curl('L', 0.05)
    const dir = V(-0.1, 0.42 + 0.3 * back, -1), palm = V(-0.3, -1, -0.3), T = v8.set(0.11, 0.5, -0.85), pole = V(0.95, -0.85, 0.3); P.curl('R', [1.3, 1.26, 1.32, 1.42, 0.9], 1.35); P.q[B.f4R].copy(FIST[0]); P.q[B.g4R].copy(FIST[1])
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

/** `like`: another figure whose shapes to share, instead of making them all again. */
export function makeFigure(like) {
  const root = new THREE.Group(), bones = BONES.map((b, i) => { const o = new THREE.Bone(); o.name = b[0]; o.position.copy(OFF[i]); return o }); bones.forEach((o, i) => (UP[i] < 0 ? root : bones[UP[i]]).add(o)); root.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(bones), uGrow = { value: 0 }, clothes = skin(like ? like.skins[0].geometry : makeClothes(), skeleton, uGrow, 1), suit = skin(like ? like.skins[1].geometry : makeSuit(), skeleton, uGrow, 0)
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
    for (const [S, s] of SIDES) { const i = B['arm' + S]; bones[i].position.copy(OFF[i]).add(shrug(show, S, s, br)) }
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
  const pose = params.pose || 'float', s = params.suit ?? '1', view = params.view || { float: 'ref', fly: 'chase', sit: 'desk', lean: 'desk', sleep: 'desk', stir1: 'desk', stir2: 'desk', listen: 'desk', rap: 'desk' }[pose] || 'back', fig = makeFigure(), { root } = fig; scene.add(starPoints(1500, 900))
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
