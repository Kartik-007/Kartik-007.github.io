// Inside Superintelligence: a brain the size of a cathedral that grows like a tree, and the agents who stand on its roots and share it.
// Two ideas, told without words. Tell one of them something: the light runs down their root into the brain, the brain lights up, and every other root carries it out again, so all of them know.
// Then a job: one sends another a glowing letter, the courier runs it over, the other does the work, and the letter comes back with a tick.
// Everything below is placed as if the ground were y = 0; HOME moves all of it to where the ring looks in.
import * as THREE from 'three'
import { inkMaterial, visitorLight, starPoints } from './ink.js'
import { clamp, lerp, ss, damp, rnd, TAU } from './util.js'
import { makeFigure } from './figure.js' // only for the demo
import { sculptures } from './sculpt.js'
import { Kit, box, cyl, tor, lathe, tube, plate, at, Spring } from './worlds.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { sin, cos, min, max, abs, PI } = Math, HOME = V(-3.4, -5, -16.6), UP = V(0, 1, 0), HOT = 'vec3(1., .43, .13)'
const K = 7.6, B = V(4.6, 12.7, -18), STEM = V(B.x + 1.2, B.y - 5.6, B.z + 1) // how big the brain is, where it hangs, where the roots leave it
const WARM = 0xff9a45, rest = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r() }; c.port2.postMessage(0) })

// ---------------------------------------------------------------- roots

/** The middle line of a root: points, how far along each one is, and two directions across it that turn as little as they can. */
function line(pts, n) {
  const c = new THREE.CatmullRomCurve3(pts.map((q) => (q.isVector3 ? q : V(...q))), false, 'centripetal'), p = c.getPoints(n), d = new Float32Array(n + 1), u = [], v = [], t = V(); for (let i = 1; i <= n; i++) d[i] = d[i - 1] + p[i].distanceTo(p[i - 1])
  let a = V(1, 0, 0.3); for (let i = 0; i <= n; i++) { t.subVectors(p[min(n, i + 1)], p[max(0, i - 1)]).normalize(); a = a.clone().addScaledVector(t, -a.dot(t)).normalize(); u.push(a); v.push(t.clone().cross(a)) }
  return { p, d, u, v, n, long: d[n] }
}
const _t = V()
/** The place `s` metres along a line, and which way it goes there. */
function along(L, s, out, way) { s = clamp(s, 0, L.long); let a = 0, b = L.n; while (b - a > 1) { const m = (a + b) >> 1; L.d[m] <= s ? (a = m) : (b = m) } way?.subVectors(L.p[b], L.p[a]).normalize(); return out.lerpVectors(L.p[a], L.p[b], (s - L.d[a]) / (L.d[b] - L.d[a] || 1)) }
/** Many tubes in one mesh. Each may wind round its line like a strand of a rope: `off` metres out, starting at angle a0, turning `twist` in all. */
class Tubes {
  constructor(points) { this.P = new Float32Array(points * 3); this.N = new Float32Array(points * 3); this.X = new Float32Array(points * 2); this.I = new Uint32Array(points * 6); this.v = this.i = 0 }
  add(L, r0, r1, m, { off = 0, a0 = 0, twist = 0, wob = 0, slot = 0, tip = 0 } = {}) {
    const { P, N, X, I } = this, first = this.v
    for (let i = 0; i <= L.n; i++) {
      const k = i / L.n, c = L.p[i], u = L.u[i], v = L.v[i], a = a0 + twist * k, r = lerp(r0, r1, k) * (1 + wob * sin(i * 0.9)) * (tip ? Math.sqrt(min(1, (1 - k) / tip)) : 1), o = off * lerp(1, r1 / r0, k) * (tip ? min(1, (1 - k) / tip) : 1), ox = cos(a) * o, oy = sin(a) * o, x = c.x + u.x * ox + v.x * oy, y = c.y + u.y * ox + v.y * oy, z = c.z + u.z * ox + v.z * oy
      for (let j = 0; j <= m; j++) { const w = (j / m) * TAU, cw = cos(w), sw = sin(w), nx = u.x * cw + v.x * sw, ny = u.y * cw + v.y * sw, nz = u.z * cw + v.z * sw, q = this.v * 3; P[q] = x + nx * r; P[q + 1] = y + ny * r; P[q + 2] = z + nz * r; N[q] = nx; N[q + 1] = ny; N[q + 2] = nz; X[this.v * 2] = slot; X[this.v * 2 + 1] = L.d[i]; this.v++ }
    }
    for (let i = 0; i < L.n; i++) for (let j = 0; j < m; j++) { const a = first + i * (m + 1) + j, b = a + 1, c = a + m + 1, d = c + 1; I[this.i++] = a; I[this.i++] = b; I[this.i++] = c; I[this.i++] = b; I[this.i++] = d; I[this.i++] = c }
    return this
  }
  geo(extra) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, this.v * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, this.v * 3), 3)); if (extra) g.setAttribute('aRun', new THREE.BufferAttribute(this.X.slice(0, this.v * 2), 2)); g.setIndex(new THREE.BufferAttribute(this.I.slice(0, this.i), 1)); return g }
}

// ---------------------------------------------------------------- the agents

const geos = new Map()
/** A sculpture as geometry, ready to be moved by bones if it has them. */
function geometry(id, d) {
  if (geos.has(id)) return geos.get(id); const g = new THREE.BufferGeometry(), n = d.t.length; g.setAttribute('position', new THREE.BufferAttribute(d.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.n, 3)); g.setAttribute('aTone', new THREE.BufferAttribute(d.t, 1)); g.setIndex(new THREE.BufferAttribute(d.i, 1))
  if (d.b) { const s = new Uint8Array(n * 4), w = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { s[i * 4] = d.b[i * 3]; s[i * 4 + 1] = d.b[i * 3 + 1]; w[i * 4 + 1] = d.b[i * 3 + 2]; w[i * 4] = 255 - w[i * 4 + 1] } g.setAttribute('skinIndex', new THREE.BufferAttribute(s, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4, true)) }
  geos.set(id, g); return g
}
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = V(), v2 = V(), v3 = V(), m1 = new THREE.Matrix4(), e1 = new THREE.Euler(), one = V(1, 1, 1)
/** One swing of a hammer, u from 0 to 1: up and back, down hard, a little bounce. -0.2 is as far back as it goes, 1 is on the anvil. */
const strike = (u) => (u < 0.5 ? lerp(0.12, -0.22, ss(0, 0.45, u)) : u < 0.62 ? lerp(-0.22, 1, ((u - 0.5) / 0.12) ** 2) : lerp(1, 0.12, ss(0.66, 1, u)) + 0.1 * sin(clamp((u - 0.62) / 0.1) * PI))
class Agent {
  constructor(id, d, mat, { p, turn, size = 1.2, far = 0, slot = 0, d: down = 0 }) {
    const bones = d.bones.map(([name, , c]) => { const b = new THREE.Bone(); b.name = name; b.userData.at = c; return b }), top = new THREE.Group(); this.b = {}
    d.bones.forEach(([name, up, c], i) => { const o = bones[i], from = up < 0 ? [0, 0, 0] : d.bones[up][2]; o.position.set(c[0] - from[0], c[1] - from[1], c[2] - from[2]); o.userData.home = o.position.clone(); (up < 0 ? top : bones[up]).add(o); this.b[name] = o })
    top.updateMatrixWorld(true); const m = (this.mesh = new THREE.SkinnedMesh(geometry(id, d), mat)); m.add(bones[0]); m.bind(new THREE.Skeleton(bones), new THREE.Matrix4()); m.frustumCulled = false
    Object.assign(this, { id, at: p.clone(), turn, size, far, slot, down, ph: far * 2.37, yaw: 0, pitch: 0, awe: 0, busy: 0, glad: 0, wait: 0, squash: new Spring(1, 190, 0.32), high: 0, clock: far * 0.7 + slot * 0.3, gaze: null, hit: false, run: 0, stepped: 0, sit: id === 'writer', big: 0, ask: 0 }); m.position.copy(p); m.rotation.y = turn; m.scale.setScalar(size)
  }
  /** A place given in the agent's own measure, in the world of the roots. */
  spot(x, y, z, out = V()) { const c = cos(this.mesh.rotation.y), s = sin(this.mesh.rotation.y), k = this.size, p = this.mesh.position; return out.set(p.x + (x * c + z * s) * k, p.y + y * k, p.z + (-x * s + z * c) * k) }
  /** A small start: something reached them. */
  perk(f = 1) { this.squash.v += 2.6 * f }
  /** Turns the head, and a little of the body, toward `to`. */
  look(to, dt, idleYaw, idlePitch, quick = 6) {
    let y = idleYaw, p = idlePitch; if (to) { this.spot(0, this.sit ? 1.5 : 1.45, 0.3, v1); v1.subVectors(to, v1); y = Math.atan2(v1.x, v1.z) - this.mesh.rotation.y; y = ((y + PI * 3) % TAU) - PI; p = -Math.atan2(v1.y, Math.hypot(v1.x, v1.z)); if (abs(y) > 2.2) y *= 0.4 }
    this.yaw = damp(this.yaw, clamp(y, -1.25, 1.25), quick, dt); this.pitch = damp(this.pitch, clamp(p, -0.85, 0.5), quick, dt)
  }
  limb(a, b, ra, wa, rb, wb) { q1.setFromUnitVectors(ra, wa); this.b[a].quaternion.copy(q1); this.b[b].quaternion.copy(q1.invert()).multiply(q2.setFromUnitVectors(rb, wb)) }
  update(t, dt) {
    const b = this.b, T = t + this.ph, awe = ss(0, 0.35, this.awe), glad = ss(0, 0.2, this.glad); this.awe = max(0, this.awe - dt); this.glad = max(0, this.glad - dt); this.hit = false
    const g = awe > 0.05 ? this.sky : this.gaze; b.eyes.scale.y = (T * 0.27 + rnd(this.slot + this.far * 7)) % 1 < 0.035 ? 0.12 : 1
    this[this.id](T, dt, b, awe, g); const s = this.squash.to(1, dt), hop = glad * abs(sin(T * 9)) * (this.sit ? 0.06 : 0.2); this.mesh.scale.set(this.size * (2 - s) ** 0.5, this.size * s, this.size * (2 - s) ** 0.5); this.mesh.position.set(this.at.x, this.at.y + (this.high + hop) * this.size, this.at.z)
    b.head.rotation.set(this.pitch * 0.75 + (this.tip || 0), this.yaw * 0.72, sin(T * 0.8) * 0.03 + (this.lean || 0) + glad * 0.12 * sin(T * 9))
  }
  // Bent over the book; now and then a look at the sky for the next word.
  writer(T, dt, b, awe, g) {
    const u = (T * 0.16) % 1, think = ss(0.62, 0.68, u) * (1 - ss(0.88, 0.95, u)) * (1 - this.busy), w = (1 - awe) * (1 - think) * (g && !this.busy ? 0.35 : 1), f = 1 + this.busy * 1.1; this.clock += dt * f; const c = this.clock
    this.look(g, dt, think ? -0.5 : 0.12 * sin(c * 0.9), think ? -0.6 : 0.3, 5); b.torso.rotation.set(0.05 + 0.04 * sin(T * 1.6) + this.busy * 0.09 - awe * 0.12, this.yaw * 0.16, 0)
    const side = ((c * 0.45) % 1) * 2 - 1; b.armR.rotation.set(-0.05 * w, 0.05 * side * w, 0); b.foreR.rotation.set(-0.06 - 0.1 * awe - 0.25 * think, (0.1 * side + 0.05 * sin(c * 13)) * w, 0.05 * cos(c * 13) * w); b.quill.rotation.set((0.16 * sin(c * 13) - 0.1) * w, 0, 0.2 * sin(c * 13 + 1.4) * w - think * 0.25)
    b.armL.rotation.set(0, 0, 0.02 * sin(T * 1.6)); for (const [n, o] of [['shinL', 0], ['shinR', 1.9]]) b[n].rotation.set(0.12 + 0.2 * sin(T * 1.7 + o) + glad01(this) * 0.3 * sin(T * 11 + o * 2), 0, 0)
  }
  // Taps away at small things, and swings with the whole body when there is a job.
  builder(T, dt, b, awe, g) {
    const pace = lerp(0.62, 1.55, this.busy), was = this.clock % 1; if (awe < 0.3 && this.wait <= 0) this.clock += dt * pace; const u = this.clock % 1, k = strike(u) * lerp(0.5, 1, this.busy) * (1 - awe) * (this.wait > 0 ? 0 : 1); this.k = damp(this.k ?? k, k, 45, dt); if (was < 0.62 && u >= 0.62) this.hit = true
    const q = this.k; this.look(g, dt, 0.35, 0.28); b.torso.rotation.set(0.24 * q - awe * 0.14 + 0.02 * sin(T * 1.5), this.yaw * 0.2 + 0.12 * q, 0); this.tip = -0.18 * q; b.armR.rotation.set(1.25 * q + 0.1, -0.1 * q, 0); b.foreR.rotation.set(0.35 * q, 0, 0.1 * q); b.hammer.rotation.set(0.72 * q, 0, 0); b.armL.rotation.set(0.05 * sin(T * 1.5), 0, 0)
  }
  // Sweeps the sky. The wind is always in its ears and its scarf.
  scout(T, dt, b, awe, g) {
    const u = T * 0.42, scan = (sin(u) + 0.35 * sin(u * 2.3 + 1)) * lerp(0.34, 0.12, this.big) * (1 - this.busy * 0.4); this.turned = damp(this.turned || 0, scan * (1 - awe * 0.6) * (1 - this.ask), 3.5, dt); this.look(g, dt, 0, 0)
    b.torso.rotation.set(-0.05 * awe - 0.1 * this.busy + 0.03 * sin(T * 1.4) - 0.04 * this.big, this.turned + this.yaw * 0.1 * (1 - this.big), 0); const face = g ? 1 : 0; this.stare = damp(this.stare || 0, face, 6, dt); this.lean = 0.12 * this.stare
    // Looking away from the eyepiece: the arms and the telescope come down out of the way.
    const low = this.stare * (1 - this.big); b.armL.rotation.set(0.42 * low, 0.1 * low, 0); b.armR.rotation.set(0.42 * low, 0.1 * low, 0); b.scope.position.copy(b.scope.userData.home); b.scope.position.y -= 0.2 * low; b.scope.position.z -= 0.02 * low; b.scope.rotation.set(0.32 * low, 0, 0); b.scope.scale.setScalar(max(0.001, 1 - this.big))
    const gust = 0.6 + 0.4 * sin(T * 0.7) + awe * 0.3; for (const [n, o] of [['earL', 0], ['earR', 0.8]]) { b[n].rotation.set(-0.12 - 0.16 * gust - 0.1 * sin(T * 3.3 + o) + awe * 0.35, 0, (n === 'earL' ? -1 : 1) * 0.08 * sin(T * 2.6 + o)); b[n + '2'].rotation.set(-0.2 * gust - 0.2 * sin(T * 3.3 + o - 0.9), 0, 0) }
    for (let i = 1; i < 5; i++) b['scarf' + i].rotation.set(0.17 * sin(T * 4.6 - i * 1.15) * (0.6 + gust * 0.6), 0.2 * sin(T * 3.7 - i * 1.0) * gust, 0.1 * sin(T * 3 - i))
  }
  // Cannot stand still. `run` is how fast it goes, 0 to 1.
  courier(T, dt, b, awe, g) {
    const r = this.run; this.clock += dt * lerp(0.7, 2.3, r); const c = this.clock * TAU, hop = (1 - r) * (1 - awe); this.look(g, dt, 0.5 * sin(T * 0.7) * (1 - r), -0.05); let foot = 9
    for (const [n, o] of [['L', 0], ['R', PI]]) { const a = lerp(0.04 + 0.03 * sin(c + o), 0.12 + 0.95 * sin(c + o), r), k = lerp(0.1 + 0.16 * max(0, sin(c)) * hop, 0.35 + 1.25 * max(0, cos(c + o)), r); this.limb('thigh' + n, 'shin' + n, LEG[n][0], v1.set(0, -cos(a), sin(a)), LEG[n][1], v2.set(0, -cos(a - k), sin(a - k))); foot = min(foot, 0.52 - 0.34 * cos(a) - 0.34 * cos(a - k) - 0.075) }
    this.high = -foot + r * 0.1 * abs(sin(c)) + hop * 0.035 * max(0, sin(c * 2)); b.torso.rotation.set(0.24 * r - awe * 0.12, 0.1 * sin(c) * r + this.yaw * 0.15, 0); this.tip = -0.18 * r
    // One hand is always up: that is the hand that carries. The other swings.
    const up = 1 - this.ask; b.armL.rotation.set(0.06 * sin(c * 2) * r + 0.25 * (1 - this.ask) * (1 - r), 0, -0.9 * up * (1 - r) - 0.25 * up * r); b.foreL.rotation.set(0.1 * sin(c * 2 + 1) * r, 0, 0); b.letter.scale.setScalar(0.001)
    b.armR.rotation.set(-0.5 * sin(c) * r + 0.05 * sin(T * 2), 0, 0); b.wire.rotation.set(-0.3 * r + 0.18 * sin(c * 2) + awe * 0.2, 0, 0.12 * sin(T * 5))
    const f = (c / PI) | 0; this.hit = r > 0.6 && f !== this.stepped; this.stepped = f
  }
}
const glad01 = (a) => ss(0, 0.2, a.glad), dir = (...a) => V(...a).normalize(), LEG = { L: [dir(0.05, -0.06, 0.36), dir(0, -0.32, 0.06)], R: [dir(-0.04, -0.26, -0.16), dir(0, 0.12, -0.34)] }

// ---------------------------------------------------------------- what they make for each other

/** Three things the builder can make. Each stands at the origin, looking up +y; `lit` is the part that shines. */
const GIFTS = {
  scout() { const k = new Kit(), T = (r0, r1, a, l, tone) => k.add(cyl(r1, r0, l, 32), tone, at(0, a + l / 2)); T(0.12, 0.16, 0, 0.3, 0.3); T(0.24, 0.24, 0.3, 1.3, 0.95); T(0.31, 0.31, 1.5, 0.16, 0.35); T(0.36, 0.36, 1.66, 1.5, 0.95); T(0.45, 0.45, 3.1, 0.18, 0.35); T(0.5, 0.56, 3.28, 1.5, 0.95); T(0.64, 0.64, 4.7, 0.22, 0.4); return [k, new Kit().add(tor(0.6, 0.07, 10, 40), 1, at(0, 4.93, 0, PI / 2)).add(cyl(0.56, 0.56, 0.04, 32), 1, at(0, 4.9))] },
  writer() { const k = new Kit().add(lathe([[0, 0], [0.55, 0], [0.55, 0.1], [0.12, 0.2], [0, 0.2]], 28), 0.5).add(tube([[0, 0.1, 0], [-0.25, 1.6, 0], [0, 3.1, 0], [0.75, 3.75, 0.3], [1.35, 3.5, 0.6]], 0.075, 40), 0.95).add(lathe([[0.1, 0.42], [0.2, 0.4], [0.3, 0.2], [0.72, -0.18], [0.66, -0.18], [0.24, 0.16], [0, 0.2]], 36), 0.95, at(1.4, 3.35, 0.62, 0.25, 0, 0.3)); for (const [x, y] of [[-0.25, 1.6], [0.02, 3.12]]) k.add(new THREE.SphereGeometry(0.15, 16, 10), 0.35, at(x, y)); return [k, new Kit().add(new THREE.SphereGeometry(0.3, 20, 12), 1, at(1.36, 3.24, 0.58))] },
  courier() { const k = new Kit().add(cyl(0.09, 0.11, 1.5, 14), 0.6, at(0, 0.75)).add(box(0.8, 0.55, 1.2), 0.95, at(0, 1.75)).add(new THREE.CylinderGeometry(0.4, 0.4, 1.2, 28, 1, false, 0, PI).rotateZ(PI / 2).rotateY(PI / 2), 0.95, at(0, 2.02)).add(cyl(0.03, 0.03, 0.8, 8), 0.4, at(0.45, 2.2, -0.2)).add(box(0.62, 0.06, 0.03), 0.05, at(0, 1.98, 0.61)); return [k, new Kit().add(box(0.04, 0.3, 0.45), 1, at(0.46, 2.5, 0))] },
}

/** Who is told, then who asks whom, when nobody touches anything. The first round is the story to see. */
const ROUNDS = [['writer', 'scout', 'builder'], ['scout', 'builder', 'writer'], ['courier', 'writer', 'builder'], ['builder', 'writer', 'scout']]

/** sculpt: what sculptures() gives, or its promise, or nothing. The sky is there at once; the rest is built in small bites, and `ready` says when. */
export function superBrain(sculpt) {
  const scene = new THREE.Scene(), all = new THREE.Group(), key = new THREE.DirectionalLight(0xffffff, 2.5), rim = new THREE.DirectionalLight(0xffffff, 1.2); key.position.set(-7, 9, 7); rim.position.set(8, 5, -6); all.position.copy(HOME); scene.add(key, rim, new THREE.AmbientLight(0xffffff, 0.24), all)
  const stars = starPoints(1400, 420), lamp = visitorLight({ size: 2.6, power: 0, reach: 9.5 }); all.add(stars, lamp); lamp.glow.renderOrder = 10
  Object.assign(lamp.glow.material, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }) // where it shines, what is behind it gets no pen lines
  const u = { uWave: { value: -9 }, uHeat: { value: 0 }, uT: { value: 0 }, uLit: { value: Array.from({ length: 5 }, () => new THREE.Vector2(0, -9)) }, uTick: { value: 0 } }, lit = u.uLit.value, warm = new THREE.MeshBasicMaterial({ color: WARM })
  let A = {}, near = [], crowd = [], W, pages, fresh = [], letter, dots, bars, anvil, gifts = {}, legs, heads = [], built = false; const stop = {}

  // ── Building ──
  const ready = (async () => {
    const S = (await sculpt) || (await sculptures()), ink = inkMaterial({ tone: 0.95, dir: [0.2, 1, 0.3] }), TONED = { vertexHead: 'attribute float aTone; varying float vT;', vertexBody: 'vT = aTone;', fragmentHead: 'varying float vT;', fragmentBody: 'inkToneV = vT;' }; await rest()
    // Its folds. The sculpture says how far each point is from the middle of a groove, with a side, so the groove can be drawn as a clean line here however coarse the mesh is. The thought fills them from the stem outward.
    const brain = new THREE.Mesh(geometry('brain3', S.brain3), inkMaterial({ ...TONED, scale: K, uniforms: { uWave: u.uWave, uHeat: u.uHeat }, fragmentHead: 'varying float vT; uniform float uWave, uHeat;', fragmentBody: `
float g = min(1., abs(vT - 1.) * 1.31), far = length(vInkP - vec3(1.5, -7., 0.)), w = smoothstep(uWave, uWave - 3.5, far) * uHeat, front = w * smoothstep(uWave - 7., uWave - 1., far), groove = 1. - smoothstep(.12, .5, g);
inkToneV = .12 + g * .95; outgoingLight = mix(outgoingLight, outgoingLight * vec3(1., .72, .5), w * .85); outgoingLight = mix(outgoingLight, vec3(1., .42, .12) * (.35 + inkLight), front * smoothstep(uWave - 5., uWave - 2., far) * .8);
float river = (1. - smoothstep(.62 + .2 * front, .74 + .22 * front, g)) * w; diffuseColor.a = 1. - max(river, groove * .85); outgoingLight = mix(outgoingLight, mix(${HOT}, vec3(1., .62, .3), front) * 1.6, river); inkToneV = mix(inkToneV, 1., river); inkLight = mix(inkLight, 1., river);` })); brain.position.copy(B); brain.scale.setScalar(K); brain.rotation.set(0.1, -0.5, 0); all.add(brain); stop.brain = brain; await rest()

    // Four great roots, one for each of them, twisted like rope; forty-odd more that run off over the ground; and the one the courier runs along, which passes them all.
    const st = STEM.toArray(), main = { writer: [st, [6.3, 4.4, -16], [4.5, 1.6, -12], [0.6, 1.4, -7], [-3.2, 2.5, -2.2], [-6.4, 1.9, 0.2], [-13, 0, 2.5]], builder: [st, [6.8, 4.4, -15.6], [6, 1.6, -11], [3.6, 0.6, -6.5], [0.9, 0.35, -1.6], [-1.6, 0.2, 2.6], [-4, -0.3, 7]], scout: [st, [7.7, 5.2, -15], [9.6, 4.6, -10.5], [9.4, 4.7, -6], [7.4, 4.6, -2.6], [8.6, 2.4, 0.6], [12, 0, 3]], courier: [st, [7.2, 4.4, -15.4], [8, 1.4, -11], [7.6, 1, -5.5], [5.4, 1.1, -0.9], [4.4, 1.0, 1.6], [3.7, 0.2, 5.4], [1.6, -0.2, 9.8]] }
    const rope = new Tubes(62000), glow = new Tubes(26000), C = {}; let slot = 0
    for (const [id, pts] of Object.entries(main)) { const L = (C[id] = line(pts, 130)); rope.add(L, 0.55, 0.3, 12, { wob: 0.05, tip: 0.2 }); for (let j = 0; j < 5; j++) rope.add(L, 0.13, 0.08, 6, { off: 0.42 - j * 0.02, a0: j * 1.25, twist: 9 + j, tip: 0.2 }); for (const [a, r] of [[0.5, 0.085], [2.9, 0.06], [4.6, 0.05]]) glow.add(L, r, r, 5, { off: 0.6, a0: a, twist: 7, slot }); slot++; await rest() }
    for (let j = 0; j < 46; j++) { const a = (j / 46) * TAU + rnd(j) * 0.3, w = 0.7 + 0.8 * rnd(j + 3), b = a + 0.9, R = min(9 + 22 * rnd(j + 7), 25 / max(0.01, sin(b + 0.5))), [sx, , sz] = st, L = line([[sx + cos(a) * (1.5 + 1.2 * rnd(j + 9)), B.y - 5 + rnd(j + 5) * 0.6, sz + sin(a) * 2], [sx + cos(a) * 1.15, 5.9, sz + sin(a) * 1.15], [6.7 + cos(b) * w, 3.9, -16 + sin(b) * w], [6.7 + cos(b + 0.4) * 3, 1.5, -16 + sin(b + 0.4) * 3], [6.7 + cos(b + 0.6) * R * 0.6, 0.35 + rnd(j + 2) * 0.9, -16 + sin(b + 0.6) * R * 0.6], [6.7 + cos(b + 0.5) * R, -0.4, -16 + sin(b + 0.5) * R]], 64), r = 0.2 + 0.26 * rnd(j + 1); rope.add(L, r, 0.09, 7, { wob: 0.08, tip: 0.3 }); if (j % 2 === 0) glow.add(L, 0.055, 0.05, 4, { off: r * 1.12, a0: j, twist: 5, slot: 4 }); if (j % 8 === 7) await rest() }
    W = line([C.writer.p.find((q) => q.x < -2.9).clone().add(v1.set(0, 0.1, 0)), [-2.0, 1.75, -0.9], [-1.5, 1.35, -0.1], [-0.6, 0.85, 1.0], [1.0, 0.62, 1.75], [2.3, 0.8, 1.2], [3.6, 1.05, 0.75], [5.2, 1.7, 0.5], [6.5, 3.3, -0.5], [7.1, 4.75, -1.9]], 120); rope.add(W, 0.24, 0.22, 10, { wob: 0.05 }); for (let j = 0; j < 4; j++) rope.add(W, 0.1, 0.085, 6, { off: 0.21, a0: j * 1.6, twist: 13 }); await rest(); all.add(new THREE.Mesh(rope.geo(), ink)); await rest()
    const strands = new THREE.Mesh(glow.geo(true), new THREE.ShaderMaterial({ uniforms: { uLit: u.uLit, uT: u.uT }, vertexShader: 'attribute vec2 aRun; uniform vec2 uLit[5]; varying vec3 vR; void main(){ vec2 l = uLit[int(aRun.x + .5)]; vR = vec3(aRun.y, l); gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * .05 * smoothstep(3.5, 0., abs(l.y - aRun.y)), 1.); }', fragmentShader: 'varying vec3 vR; void main(){ if (vR.x < vR.y || vR.x > vR.z) discard; float h = max(smoothstep(4., 0., vR.z - vR.x), smoothstep(4., 0., vR.x - vR.y)); gl_FragColor = vec4(mix(vec3(1., .32, .06), vec3(1., .62, .28), h), 1.); }' })); strands.frustumCulled = false; all.add(strands)
    all.add(new THREE.Mesh(new THREE.PlaneGeometry(700, 350).rotateX(-PI / 2).translate(0, 0, -158.4), inkMaterial({ tone: 0.2, dir: [0.1, 0.1, 1] }))); await rest()

    // What it remembers: pages hung under it like leaves. A new one for everything they are told.
    { const n = 210, N = n + 10, g = new THREE.PlaneGeometry(0.62, 0.84), hot = new THREE.InstancedBufferAttribute(new Float32Array(N), 1), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sway = 'float sw = sin(uT * 1.3 + instanceMatrix[3].x * 1.7 + instanceMatrix[3].z) * .07;', T = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 4, 1, true), new THREE.MeshBasicMaterial({ color: 0x7a7a7a }), N); g.setAttribute('aHot', hot)
      pages = new THREE.InstancedMesh(g, inkMaterial({ tone: 1.25, side: THREE.DoubleSide, uniforms: { uT: u.uT, uWave: u.uWave, uHeat: u.uHeat }, vertexHead: 'attribute float aHot; varying float vHot; varying vec2 vPage; uniform float uT, uWave, uHeat;', vertexBody: `${sway} vPage = position.xy; transformed.x += sw * (1. - position.y); transformed.z += sw * .8 * position.x; vHot = max(aHot, uHeat * step(.72, fract(sin(instanceMatrix[3].x * 91.7) * 437.5)) * smoothstep(0., 3., uWave - 3.));`, fragmentHead: 'varying float vHot; varying vec2 vPage;', fragmentBody: `float rows = step(.55, fract(vPage.y * 9.5)) * step(abs(vPage.x), .22) * step(abs(vPage.y), .31); inkLight = max(mix(inkLight, 1., vHot), .06); inkToneV = mix(inkToneV, 1., vHot) * (1. - .75 * rows); outgoingLight = mix(outgoingLight, mix(vec3(1., .32, .07), vec3(1., .5, .2), vHot), vHot);` }), N)
      const hang = (j, x, z, top, l, s) => { const y = top - l; q.setFromEuler(e.set(0.1 * sin(j), (rnd(j + 70) - 0.5) * (s > 1 ? 0.5 : 2), 0.16 * sin(j * 2.1))); pages.setMatrixAt(j, m.compose(v1.set(x, y, z), q, v2.setScalar(s))); T.setMatrixAt(j, m.compose(v1.set(x, y + l / 2 + 0.6, z), q.identity(), v2.set(1, l + 1, 1))); return { j, p: V(x, y, z), q: q.setFromEuler(e).clone(), s } }
      for (let j = 0; j < n; j++) { const a = rnd(j * 3) * TAU, r = Math.sqrt(rnd(j * 3 + 1)), x = B.x + cos(a) * r * 10.6, z = B.z + sin(a) * r * 6.6 + 1, gone = Math.hypot(x - 6.8, z + 16.5) < 2.6; hang(j, x, gone ? 400 : z, B.y - 4.8 + r * 2.2, 0.8 + 4.6 * rnd(j * 3 + 2) * (0.35 + 0.65 * r), 1) }
      for (let i = 0; i < 10; i++) { const k = (i * 3) % 10, f = hang(n + i, B.x - 7.2 + k * 1.02, B.z + 6.6 + 0.8 * sin(k * 2), B.y - 3.6 - 0.8 * sin((k / 9) * PI), 2.1 + 1.1 * rnd(i + 40), 1.7); f.grow = new Spring(0, 130, 0.35); f.on = 0; f.warm = 0; fresh.push(f); pages.setMatrixAt(f.j, m.makeScale(0, 0, 0)) } // these wait to be written
      fresh.hot = hot; pages.frustumCulled = T.frustumCulled = false; all.add(pages, T); await rest() }

    // The four, each on their own root, and more of them far off, because there is no limit to how many can share it.
    const M = inkMaterial(TONED), stand = (id, x, up) => { const L = C[id]; let best = 0, bd = 9; for (let i = 52; i <= L.n; i++) { const d = abs(L.p[i].x - x); if (d < bd) { bd = d; best = i } } return { p: L.p[best].clone().addScaledVector(UP, up), d: L.d[best] } }
    ;[['writer', -3.7, 0.22, 0.45, 1.25], ['builder', 0.7, 0.42, 0.62, 1.2], ['scout', 7.4, 0.48, 1.05, 1.25], ['courier', 4.6, 0.5, -0.3, 1.2]].forEach(([id, x, up, turn, size], slot) => { const a = (A[id] = new Agent(id, S[id], M, { ...stand(id, x, up), turn, size, slot })); near.push(a); all.add(a.mesh); a.line = C[id]; a.sky = V(B.x - 1, B.y - 1, 0) }); await rest()
    ;[['courier', 0, -11.5, 2], ['builder', -3.5, -13, 1], ['writer', 12.5, -12, -0.6], ['scout', -14.5, -11, 1.1], ['courier', -11.5, -15, 0.9], ['builder', 16.5, -15, -0.9], ['scout', 19, -9, -1.6]].forEach(([id, x, z, turn], i) => { const a = new Agent(id, S[id], M, { p: V(x, id === 'writer' ? 0.75 : 0.35, z), turn, size: 1.15, far: i + 1, d: 14 + i * 2 }); a.sky = V(B.x, B.y - 2, B.z); crowd.push(a); all.add(a.mesh) }); await rest()
    // Where the courier stops for each of them, in metres along its root.
    const stopAt = (x) => { let best = 0, bd = 1e9; for (let i = 0; i <= W.n; i++) { const d = abs(W.p[i].x - x); if (d < bd) { bd = d; best = W.d[i] } } return best }; Object.assign(stop, { writer: 1.0, builder: stopAt(3.35), courier: stopAt(4.7), scout: W.long - 0.75 }); const k = A.courier; k.s = stop.courier; k.v = 0; along(W, k.s, k.at).y += 0.26

    // The anvil, on a stump that stands in front of the builder.
    const spot = A.builder.spot(0.95, 0, 1.42); anvil = { p: V(spot.x, 1.75, spot.z), mesh: new Kit().add(lathe([[0.62, -1.75], [0.44, -1.1], [0.36, -0.55], [0.4, -0.38], [0, -0.38]], 14), 0.45).add(box(0.42, 0.2, 0.42), 0.8, at(0, -0.3)).add(box(0.98, 0.22, 0.5), 1, at(0, -0.11)).add(cyl(0.02, 0.19, 0.5, 12), 1, at(-0.7, -0.09, 0, 0, 0, PI / 2)).mesh(false) }; anvil.mesh.position.copy(anvil.p); anvil.mesh.rotation.y = 0.5; all.add(anvil.mesh)
    for (const id in GIFTS) { const [k, l] = GIFTS[id](), g = new THREE.Group(); g.add(k.mesh(false), new THREE.Mesh(l.geo(), warm)); g.visible = false; all.add(g); gifts[id] = { g, size: 0, long: 0.3, at: 'none', k: 1, from: V(), q: new THREE.Quaternion() }; await rest() }
    { const kit = new Tubes(500); for (const [x, z] of [[-0.7, 0.7], [0.9, 0.5], [0.1, -0.9]]) kit.add(line([[0, 0, 0], [x * 0.5, -0.45, z * 0.5], [x, -1, z]], 12), 0.075, 0.06, 7); legs = new THREE.Mesh(kit.geo(), ink); legs.visible = false; all.add(legs) }

    // The letter, and small bright things: beads that mark where the courier has been, sparks, stars found, pages thrown.
    letter = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.64, 0.05), new THREE.ShaderMaterial({ uniforms: { uTick: u.uTick }, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 vP; uniform float uTick; float seg(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
void main(){ vec2 p = vec2(abs(vP.x), vP.y); float flap = seg(p, vec2(0., -.06), vec2(.46, .3)) - .026, tick = min(seg(vP.xy, vec2(-.19, 0.), vec2(-.05, -.15)), seg(vP.xy, vec2(-.05, -.15), vec2(.22, .19))) - .05, d = mix(flap, tick, step(.5, uTick)), w = fwidth(d); gl_FragColor = vec4(mix(vec3(.008, .003, .001), vec3(1., .325, .06), smoothstep(-w, w, d)), 1.); }` })); letter.visible = false; letter.big = new Spring(0, 160, 0.4); all.add(letter)
    dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), warm, 84); bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), warm, 24); for (const o of [dots, bars]) { o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.instanceMatrix.array.fill(0); all.add(o) }
    for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(lamp.glow.material.clone()); s.material.depthTest = false; s.scale.setScalar(0.001); s.renderOrder = 9; heads.push(s); all.add(s) }
    all.updateMatrixWorld(true); built = true
  })()

  // ── What goes on ──
  let T = 0, told = null, who = null, tell = null, job = null, queued = null, auto = null, idle = 9, here = false, was = false, lead = null, leadK = 0, depth = 9, focus = 0, live = 0, px = 0, py = 0, stir = 0, dwell = 0, over = null, pressed = 0, page = 0, wide = 1, trail = null, hush = 0, soft = 1, pan = 0; const aimed = V(), ray = { o: V(), d: V(0, 0, -1) }, P = V(), L = V(), sparks = Array.from({ length: 30 }, () => ({ p: V(), v: V(), life: 0 })), fly = [], sky = { k: 0, on: 0 }
  const api = { sound: null }, noise = (name, f) => { if (live > 0.5) api.sound?.(name, f) }
  const wait = function* (s) { let t = 0; while (t < s) t += yield }, until = function* (f) { while (!f()) yield }
  const burst = (p, n, f = 1) => { for (const s of sparks) if (s.life <= 0 && n-- > 0) { s.life = 0.35 + 0.4 * Math.random(); s.p.copy(p); s.v.set(Math.random() - 0.5, 0.5 + Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(5 * f) } }

  /** One of them learns something, `t` seconds ago. Everything that follows is worked out from that. */
  const startTell = (a) => { tell = { a, t: 0, seen: new Set() }; told = a; a.perk(1.3); burst(a.spot(0, 1, 0.8), 8, 0.7); for (const l of lit) l.set(0, -9); noise('tell') }
  function telling(dt) {
    const s = tell, t = (s.t += dt), a = s.a, w = t - 0.75, o = t - 1.3; lit[a.slot].set(a.down * (1 - ss(0, 0.85, t)), (a.down + 0.4) * (1 - ss(2.7, 3.7, t)) - (t > 3.7 ? 9 : 0)); u.uWave.value = w * 15; u.uHeat.value = ss(0, 0.2, w) * (1 - ss(2.7, 4.4, w))
    for (let i = 0; i < 5; i++) if (i !== a.slot || t > 9) lit[i].set(max(0, o - 2.4) * 24, o > 0 ? o * 26 : -9)
    const out = max(0, o) * 26; for (const q of [...near, ...crowd]) if (q !== a && !s.seen.has(q) && out > q.down) { s.seen.add(q); q.awe = 2.1 - 0.2 * rnd(q.slot + q.far); q.perk(0.7); q.shy = 0 }
    if (w > 0.2 && !s.first) { s.first = 1; a.awe = 1.7; stop.pulse = 1; noise('brain') } if (t > 2.05 && !s.page) { s.page = 1; const f = fresh[page++ % fresh.length]; for (const q of fresh) if (q !== f) q.keep = max(0, (q.keep || 0) - 0.3); f.on = 1; f.grow.x = 0; f.grow.v = 0; f.warm = f.keep = 1; burst(f.p, 10, 0.6); noise('page') }
    if (t > 5) { tell = null; for (const l of lit) l.set(0, -9); u.uHeat.value = 0; u.uWave.value = -9 }
  }

  /** The letter goes to a place in an arc. Places move, so they are asked for every frame. */
  const hand = { k: 1, from: V(), to: null, send(to, time = 0.4) { this.from.copy(letter.position); this.to = to; this.k = 0; this.time = time } }
  const above = (a) => (a.id === 'courier' ? (o) => a.spot(0.66, 1.83 + a.high, 0.41, o) : a.id === 'builder' ? (o) => o.copy(anvil.p).add(v3.set(-0.1, 0.42, 0)) : a.id === 'writer' ? (o) => a.spot(0.1, 2.45, 0.7, o) : (o) => a.spot(0.75, 1.9, 0.95, o))
  const mind = (a) => (a.id === 'builder' ? (o) => a.spot(0, 3.15, 0.3, o) : above(a))
  const go = function* (to, carry) { const k = A.courier; k.goal = to; if (carry) trail = { from: k.s, k: 1 }; yield* until(() => abs(k.s - to) < 0.12) }
  /** One asks another for something. */
  function* work(g, r) {
    const k = A.courier; retract(g.id); g.perk(); g.wait = 9; u.uTick.value = 0; mind(g)(letter.position); hand.to = mind(g); hand.k = 1; letter.big.x = 0; letter.on = 1; noise('ask'); if (g !== k) g.watch = k.mesh.position; focus = g.id === 'writer' || r.id === 'writer' ? 0 : 1
    if (g !== k) { k.perk(0.8); yield* wait(0.45); yield* go(stop[g.id]); k.ask = 1; hand.send(above(k), 0.35); yield* wait(0.38); k.perk(0.6) } else { k.ask = 1; yield* wait(0.6) }
    g.wait = 0; r.wait = 9; yield* go(stop[r.id], true); r.perk(0.8); if (r !== k) { hand.send(r.id === 'builder' ? above(r) : mind(r), 0.35); yield* wait(0.45); k.ask = 0 }
    // The work, which looks different for each of them.
    r.wait = 0; r.watch = null; r.working = 1; const done = hand.to
    if (r.id === 'builder') { r.clock = Math.floor(r.clock) + 0.2; letter.on = 0; const f = gifts[g.id]; Object.assign(f, { at: 'anvil', size: 0, long: 0.25, k: 1 }); f.g.visible = true; for (let i = 1; i < 5; i++) { yield* until(() => r.hit); f.size = i / 4; f.long = 0.25 + 0.11 * i; f.kick = 1; burst(anvil.p, 9); noise('strike', i / 4); yield } yield* wait(0.3); f.at = 'back'; f.k = 0; f.from.copy(f.g.position); letter.position.copy(anvil.p); letter.position.y += 0.5 }
    else if (r.id === 'writer') { letter.on = 0; for (let i = 0; i < 6; i++) { yield* wait(0.36); fly.push({ from: r.spot(0, 0.9, 0.9), to: fresh[(page + 5 + i) % 10].p.clone(), t: 0, time: 1.5, w: 0.5, h: 0.68 }); noise('page') } yield* wait(0.5) }
    else if (r.id === 'scout') { letter.on = 0; sky.on = 1; sky.k = 0; noise('stars'); yield* wait(2.6) }
    else { letter.on = 0; for (let i = 0; i < 7; i++) { yield* wait(0.24); const q = crowd[i]; r.perk(0.5); fly.push({ from: r.spot(0.6, 1.8, 0.4), to: q.spot(0, 1.6, 0.4), t: 0, time: 1.1, w: 0.62, h: 0.42, then: () => { q.glad = 1.4; q.perk() } }); noise('page') } yield* wait(0.9) }
    r.working = 0; r.glad = 0.9; hand.to = done; if (r !== k) done(letter.position); else above(k)(letter.position); u.uTick.value = 1; letter.on = 1; letter.big.x = 0; burst(letter.position, 8, 0.6); noise('tick'); yield* wait(0.55)
    // And back with a tick.
    if (r !== k) { hand.send(above(k), 0.35); k.ask = 1; yield* wait(0.38) } if (g !== k) g.watch = k.mesh.position; yield* go(stop[g.id], true); if (g !== k) { hand.send(mind(g), 0.35); yield* wait(0.4); k.ask = 0 }
    g.watch = null; g.glad = 1.6; g.perk(1.2); burst(letter.position, 10, 0.8); noise('done'); if (r.id === 'builder') { const f = gifts[g.id]; f.from.copy(f.g.position); f.q.copy(f.g.quaternion); f.at = 'home'; f.k = 0 } yield* wait(0.9); letter.on = 0; yield* wait(0.5); k.goal = stop.courier; k.ask = 0; who = null; yield* wait(0.4)
  }
  const retract = (id) => { const f = gifts[id]; if (f && f.at !== 'none') f.at = 'gone' }
  const startJob = (g, r) => { job = work(g, r); job.next() }
  /** The visitor's light touches one of them. */
  function touch(a) {
    if (job) { a.perk(0.8); a.shy = 0; if (a !== A.courier) queued = a; return } hush = 0; if (who && who !== a) startJob(who, a); else { startTell(a); who = a } }
  /** What happens if nobody does anything: the light goes and shows it. From outside the ring only the first half, over and over, so there is nothing to interrupt when they come in. */
  function* show() { for (let i = 0; ; i++) { const [a, g, r] = ROUNDS[here ? i % ROUNDS.length : (i * 3) % 4]; if (i && here) { for (const id in gifts) retract(id) } yield* wait(i ? 1.2 : 0.75); yield* until(() => !tell || tell.t > 3); lead = A[a]; yield* wait(0.6); startTell(A[a]); if (!here) { yield* wait(7); continue } yield* wait(4.3); lead = A[g]; yield* wait(0.55); startJob(A[g], A[r]); yield* wait(0.6); lead = A.courier; yield* until(() => !job); lead = A[g]; yield* wait(6) } }

  const move = (k, dt) => { // the courier, along its root
    const goal = k.goal ?? k.s, left = goal - k.s, fast = Math.sign(left) * min(5.6, Math.sqrt(2 * 13 * abs(left))); k.v = damp(k.v, abs(left) < 0.02 ? 0 : fast, 9, dt); k.s += k.v * dt; if (abs(left) < 0.02) k.s = goal; along(W, k.s, k.at, v2).y += 0.27; k.run = damp(k.run, clamp(abs(k.v) / 4.6), 12, dt)
    const want = abs(k.v) > 0.5 ? Math.atan2(v2.x * k.v, v2.z * k.v) : k.s > stop.scout - 1 ? 0.5 : k.s < 1.5 ? -0.5 : k.working || !job ? -0.25 : k.s < stop.builder + 1 ? -1.1 : -0.3; let d = ((want - k.mesh.rotation.y + PI * 3) % TAU) - PI; if (d < -PI) d += TAU; k.mesh.rotation.y += d * (1 - Math.exp(-11 * dt))
  }
  const bar = new THREE.Object3D(), Q = new THREE.Quaternion(), aim = V(), SKY = [[13, 14.4], [15.4, 16.4], [18, 15.4], [20.4, 17.2], [22.6, 15], [19.6, 12.6], [16.4, 12.4]].map(([x, y]) => V(x, y, -15)), JOIN = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 2], [5, 6]]
  function props(dt) { // letter, gifts, beads, sparks
    letter.big.to(letter.on ? 1 : 0, dt); const s = max(0, letter.big.x); letter.visible = s > 0.02; if (hand.to) { hand.k = min(1, hand.k + dt / (hand.time || 0.4)); hand.to(v2); letter.position.lerpVectors(hand.from, v2, ss(0, 1, hand.k)); if (hand.k >= 1) letter.position.copy(v2); letter.position.y += sin(PI * hand.k) * 0.8 * (hand.k < 1 ? 1 : 0) } letter.scale.setScalar(s * (1 + 0.04 * sin(T * 7)) * 1.05); letter.rotation.set(0, -0.12 + 0.12 * sin(T * 2.2), -0.14 + 0.05 * sin(T * 3.1))
    const k = A.courier, w = A.scout
    for (const id in gifts) {
      const f = gifts[id]; if (f.at === 'none') continue; f.kick = damp(f.kick || 0, 0, 7, dt); f.k = min(1, f.k + dt / (f.at === 'home' ? 0.75 : 0.45)); const e = ss(0, 1, f.k), g = f.g, home = f.at === 'home', S = f.spring ||= new Spring(0, 90, 0.42), Z = f.zoom ||= new Spring(0.25, 60, 0.4); let size = home ? HOMES[id].size : f.at === 'gone' ? 0 : (id === 'scout' ? 0.4 : 0.34) * f.size
      if (f.at === 'anvil') { g.position.copy(anvil.p); Q.setFromAxisAngle(v1.set(0.3, 0, -1).normalize(), id === 'scout' ? 1.32 : 0); g.position.x -= id === 'scout' ? 0.4 : 0; g.position.y += id === 'scout' ? 0.1 : 0; g.quaternion.copy(Q); f.q.copy(Q); S.x = damp(S.x, size * (1 + f.kick * 0.5), 20, dt); S.v = 0 } else S.to(size, dt); Z.to(home ? 1 : f.long, dt)
      if (f.at === 'back') { k.spot(-0.42, 0.75 + k.high, -0.4, v2); g.position.lerpVectors(f.from, v2, e); g.position.y += sin(PI * e) * 1.2 * (e < 1 ? 1 : 0); Q.setFromEuler(e1.set(-0.35, k.mesh.rotation.y, 0.35, 'YXZ')); g.quaternion.slerpQuaternions(f.q, Q, e) }
      if (home || f.at === 'gone') { HOMES[id].put(v2, Q); if (home) { g.position.lerpVectors(f.from, v2, e); g.position.y += sin(PI * e) * 1.4 * (e < 1 ? 1 : 0); g.quaternion.slerpQuaternions(f.q, Q, e) } else { g.position.copy(v2); g.quaternion.copy(Q) } }
      g.scale.set(max(0.001, S.x), max(0.001, S.x * (id === 'scout' ? Z.x : 1)), max(0.001, S.x)); g.visible = S.x > 0.01; if (f.at === 'gone' && S.x < 0.02) { f.at = 'none'; g.visible = false; S.x = S.v = 0; Z.x = 0.25 }
    }
    { const f = gifts.scout, on = f.at === 'home' && f.k > 0.7 ? 1 : 0; w.big = damp(w.big, f.at === 'home' && f.k > 0.25 ? 1 : 0, 7, dt); legs.k = damp(legs.k || 0, on, 5, dt); legs.visible = legs.k > 0.02; if (legs.visible) { HOMES.scout.put(v2, Q); v2.addScaledVector(v1.set(0, 1, 0).applyQuaternion(Q), 1.75); legs.position.copy(v2); legs.scale.set(1, (v2.y - 2.1) * legs.k, 1) } }
    let n = 0; const dot = (p, r) => { if (n < 84) dots.setMatrixAt(n++, m1.compose(p, q1.identity(), v3.setScalar(r))) }, stick = (p, q, x, y, z) => bars.setMatrixAt(bn++, m1.compose(p, q, v3.set(x, y, z))); let bn = 0
    if (trail) { const to = k.s, from = trail.from, way = Math.sign(to - from) || 1, long = abs(to - from), many = min(26, (long / 0.4) | 0); if (!(k.ask && abs(k.v) > 0.3)) trail.k -= dt * 0.7; for (let i = 1; i <= many; i++) { along(W, to - way * i * 0.4, v2).y += 0.42; dot(v2, 0.085 * clamp(trail.k * 2 - i / 26) * ss(0, 2, i)) } if (trail.k <= 0) trail = null }
    for (const q of sparks) if (q.life > 0) { q.life -= dt; q.v.y -= 11 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.1) q.v.y = abs(q.v.y) * 0.4; dot(q.p, 0.075 * min(1, q.life * 4)) }
    if (sky.on) { sky.k += dt; const out = 1 - ss(6.5, 8, sky.k); SKY.forEach((p, i) => { const g = ss(0, 0.25, sky.k - i * 0.24); if (g) dot(p, (0.2 + 0.1 * (i % 3) + 0.25 * (1 - ss(0.1, 0.6, sky.k - i * 0.24))) * g * out) }); JOIN.forEach(([a, b], i) => { const g = ss(0, 0.3, sky.k - i * 0.24 - 0.3) * out; if (!g) return; aim.subVectors(SKY[b], SKY[a]); const l = aim.length(); Q.setFromUnitVectors(v1.set(1, 0, 0), aim.normalize()); stick(v2.copy(SKY[a]).addScaledVector(aim, (l * g) / 2), Q, l * g, 0.045, 0.045) }); if (sky.k > 8) sky.on = 0 }
    for (let i = fly.length - 1; i >= 0; i--) { const f = fly[i]; f.t += dt / f.time; if (f.t >= 1) { f.then?.(); burst(f.to, 3, 0.5); fly.splice(i, 1); continue } const e = ss(0, 1, f.t); v2.lerpVectors(f.from, f.to, e); v2.y += sin(PI * e) * 1.7; Q.setFromEuler(e1.set(0.5 * sin(f.t * 7), 0.6 * sin(f.t * 9 + i), 0.5 * sin(f.t * 6), 'XYZ')); const z = min(1, f.t * 6) * (1 - 0.3 * e); stick(v2, Q, f.w * z, f.h * z, 0.03) }
    dots.count = max(1, n); bars.count = max(1, bn); if (!n) dots.setMatrixAt(0, m1.makeScale(0, 0, 0)); if (!bn) bars.setMatrixAt(0, m1.makeScale(0, 0, 0)); dots.instanceMatrix.needsUpdate = bars.instanceMatrix.needsUpdate = true
    let warmed = false; for (const f of fresh) if (f.on || f.warm > 0.001) { const g = f.grow.to(f.on, dt); f.warm = damp(f.warm, f.keep || 0, 1.6, dt); if (abs(f.last - g) > 1e-4 || f.last === undefined) { pages.setMatrixAt(f.j, m1.compose(f.p, f.q, v3.setScalar(max(0, g) * f.s))); pages.instanceMatrix.needsUpdate = true; f.last = g } if (abs(fresh.hot.array[f.j] - f.warm) > 0.004) { fresh.hot.array[f.j] = f.warm; warmed = true } } if (warmed) fresh.hot.needsUpdate = true
    heads.forEach((s, i) => { const l = lit[i], src = tell?.a.slot === i, a = near[i], p = src ? l.x : l.y, on = tell && (src ? l.x > 0.1 : p > 0 && p < 26); s.visible = !!on; s.material.depthTest = !here; if (on) { along(a.line, p, s.position); s.scale.setScalar(2) } })
  }
  const TALL = { writer: 2.35, builder: 3.0, scout: 2.45, courier: 2.7 }, HOMES = {
    scout: { size: 0.84, put(o, q) { const a = A.scout, y = a.mesh.rotation.y + a.turned + 0.12; a.spot(0, 1.46, 0, o); o.x += sin(y) * 0.78 * a.size * 0.62; o.z += cos(y) * 0.78 * a.size * 0.62; q.setFromUnitVectors(UP, v1.set(sin(y), 0.56 + 0.05 * sin(T * 0.5), cos(y)).normalize()) } },
    writer: { size: 1.12, put(o, q) { A.writer.spot(-1.35, -0.42, 0.25, o); q.setFromAxisAngle(UP, 0.25) } },
    courier: { size: 1.05, put(o, q) { along(W, stop.courier, o); o.x += 1.35; o.z += 0.9; o.y -= 0.7; q.setFromAxisAngle(UP, -0.5) } },
  }

  function pointing(dt) { // whom the light is on, and where it hangs
    let best = null, bd = 1; for (const a of near) { let d = 9; for (const h of a.sit ? [0, 0.8, 1.5] : [0.4, 1.1, 1.8]) { a.spot(0, h + a.high, 0.1, v1).sub(ray.o); const k = v1.dot(ray.d); d = min(d, v1.addScaledVector(ray.d, -k).length() / (0.62 * a.size + k * 0.018)); if (h > 0.7 && h < 1.2) a.away = k } if (d < bd) { bd = d; best = a } }
    // Off everyone, it lies on the brain when it points there, and otherwise among them.
    let far = (0.6 - ray.o.z) / min(-0.05, ray.d.z); if (!(far < 26)) far = 26; { v1.subVectors(ray.o, B); const s = [1 / 11.6, 1 / 9, 1 / 9.6]; v1.set(v1.x * s[0], v1.y * s[1], v1.z * s[2]); v2.set(ray.d.x * s[0], ray.d.y * s[1], ray.d.z * s[2]); const a = v2.lengthSq(), b = v1.dot(v2), c = v1.lengthSq() - 1, q = b * b - a * c; if (q > 0 && ray.o.y + ray.d.y * far > 5.5) far = (-b - Math.sqrt(q)) / a - 0.4 }
    depth = damp(depth, best ? best.away - 1.6 : far, 7, dt); if (depth !== depth) depth = 9; return best
  }

  function update(t, dt, you, from) {
    dt = clamp(dt || 0, 0, 0.05); T += dt; u.uT.value = T; here = !!you && you.z < -5 && Number.isFinite(you.x); live = damp(live, here ? 1 : 0, 4, dt); if (!built) return
    if (here) { ray.o.copy(from || v1.set(0, 1.5, -5)).sub(HOME); ray.d.copy(you).sub(HOME).sub(ray.o).normalize() } else { ray.o.set(3.4, 6.5, 12); ray.d.set(0, 0, -1) }
    if (here && !was) { auto = null; idle = 9; stir = 0; dwell = 0; depth = 11 } was = here; idle += dt; stir = max(0, stir - dt); pressed = max(0, pressed - dt); hush += dt
    // The visitor. A moment's rest on someone is a touch; a press is a touch at once. Nothing counts until they move, since the pointer may happen to lie on someone.
    // The light eases after the pointer, so a press waits until it has got there, or whoever it was on before would get it.
    const on = here ? pointing(dt) : null, calm = aimed.distanceTo(ray.d) < 0.3 * dt; aimed.copy(ray.d); if (on !== over) { over = on; dwell = 0 } if (on && idle < 2.5) { dwell += dt; const go = pressed > 0 ? pressed < 0.68 && calm && !(tell?.a === on && tell.t < 1) : dwell > 0.25 && dwell - dt <= 0.25; if (go) { pressed = 0; dwell = 1; auto = null; lead = null; touch(on) } }
    if (!auto && !job && (!tell || idle > 9) && idle > (hush > 20 || !told ? 3 : 8)) { who = null; auto = show(); auto.next() } if (auto && idle > 0.7) { const r = auto.next(dt); if (r.done) auto = null } else if (auto && job) auto.next(dt)
    if (tell) telling(dt); if (job && job.next(dt).done) { job = null; focus = 0; if (queued) { const a = queued; queued = null; who = null; if (!auto) touch(a) } }
    leadK = damp(leadK, here && auto && lead && idle > 0.7 ? 1 : 0, leadK > 0.5 ? 9 : 3.2, dt); P.copy(ray.o).addScaledVector(ray.d, depth); if (lead) { lead.spot(-0.6, TALL[lead.id], 0.7, v2); v2.y += lead.high; L.lerp(v2, 1 - Math.exp(-3.6 * dt)) } else L.copy(P); v2.lerpVectors(P, L, leadK); if (v2.y < 0.35) v2.y = 0.35; lamp.position.copy(v2); soft = damp(soft, on && leadK < 0.5 ? 0.42 : 1, 6, dt); const f = (1 + 0.05 * sin(T * 9) * sin(T * 5.3)) * live; lamp.light.intensity = 26 * f * soft; lamp.glow.scale.setScalar(max(0.001, 2.6 * f))
    // Who looks at what: the letter if it is for them, or the visitor's light when it comes close.
    move(A.courier, dt); for (const a of near) { const d = lamp.position.distanceTo(a.spot(0, 1.5, 0.3, v1)); a.shy = d < 2.9 * live ? (a.shy || 0) + dt : 0; const glance = a.shy > 0.05 && a.shy < 2.2 && !a.working && a.run < 0.3; a.look2 ||= V(); if (glance) a.look2.copy(lamp.position); const wants = a.wait > 0 && letter.on; if (wants) a.look2.copy(letter.position); a.gaze = glance || wants ? a.look2 : a.watch || null; a.wait = max(0, a.wait - dt); a.busy = damp(a.busy, a.working ? 1 : 0, 6, dt); a.update(T, dt); if (a.id === 'builder' && a.hit && !a.working && here) noise('tap', 0.2); if (a.id === 'courier' && a.hit) noise('step', 0.2) } for (const a of crowd) a.update(T, dt)
    stop.pulse = damp(stop.pulse || 0, 0, 2.5, dt); stop.brain.scale.setScalar(K * (1 + 0.012 * stop.pulse * sin(T * 11) + 0.003 * sin(T * 0.9))); wide = damp(wide, 1 - focus, 1.1, dt); props(dt)
    // On a phone held upright they don't all fit, so the camera leans toward whoever matters now.
    const star = job ? A.courier : (idle < 2.5 && over) || (auto && lead) || told || A.writer; pan = damp(pan, clamp(star.at.x - 2.4, -3.5, 2.9), here ? 1.6 : 9, dt)
  }

  // ── The camera and him ──
  const V0 = { p: V(0.4, 3.5, 10), l: V(0.7, 6, -8), fov: 53 }, V1 = { p: V(3.4, 3.4, 10.4), l: V(3.7, 5.0, -4), fov: 47 }, cam = { p: V(), l: V(), fov: 50 }, him = { p: V(), turn: new THREE.Euler() }
  /** x, y: the pointer, -1 to 1. aspect: the picture's, if the caller knows better than the window. */
  const view = ({ x = 0, y = 0, slim = false, aspect = innerWidth / innerHeight } = {}) => {
    if (Math.hypot(x - px, y - py) > 0.012) { idle = 0; stir = 1; px = x; py = y } const k = 1 - wide, h = 2.39 / clamp(aspect, 0.4, 2.39)
    if (slim) { cam.p.set(2.6 + pan + x * 1.2, 4.6 + y * 0.6, 14.5); cam.l.set(2.8 + pan + x * 1.6, 2.7, -4); cam.fov = 67 } else { cam.p.lerpVectors(V0.p, V1.p, k); cam.l.lerpVectors(V0.l, V1.l, k); cam.p.x += x * 1.3; cam.p.y += y * 0.7; cam.l.x += x * 0.5; cam.fov = (Math.atan(Math.tan((lerp(V0.fov, V1.fov, k) * PI) / 360) * h ** 0.75) * 360) / PI }
    cam.p.add(HOME); cam.l.add(HOME); return cam
  }
  const you = (t) => { him.p.set(lerp(1.4, -3.6, wide), lerp(6.1, 7.9, wide) + 0.22 * sin(t * 0.7), -1.4).add(HOME); him.turn.set(-0.1, -0.9 + 0.08 * sin(t * 0.4), 0.2 + 0.05 * sin(t * 0.5)); return him }
  Object.assign(api, { scene, update, centre: V(0.7, 6, -8).add(HOME), readout: () => '', plane: -16, lamp, dark: true, lesson: 'tell', view, you, ready, tap() { pressed = 0.8; idle = 0 }, /** true while the light is on someone who can be told something */ get over() { return !!over }, get busy() { return !!(tell || job) }, get agents() { return A } })
  return api
}

// node dev/shot.mjs src/brain.js /tmp/x 3 8 --size=1720x720 --set=touch=1:writer/5:scout
// touch: when the light goes to whom, by itself. view=gate looks in from outside, far=40 how far off. light=0: nobody inside. close=builder: right in front of one of them.
export async function demo({ scene: _, camera, view, renderer, params }) {
  const w = superBrain(); let worst = 0; { let on = true, n = performance.now(); const f = () => { const t = performance.now(); worst = max(worst, t - n); n = t; if (on) setTimeout(f, 0) }; f(); const t0 = n; await w.ready; on = false; console.log(`built in ${(performance.now() - t0).toFixed(0)} ms, longest bite ${worst.toFixed(0)} ms`) }
  const fig = makeFigure(), gate = params.view === 'gate', far = +(params.far || 40), ray = new THREE.Raycaster(), you = V(), plan = (params.touch || '').split('/').filter(Boolean).map((q) => q.split(':')), slim = innerWidth < innerHeight; let X = 0, Y = 0; const log = []; w.sound = (n) => log.push(n); fig.suit = 1; fig.pose('float'); fig.look(0.2, 0.3); w.scene.add(fig.root); fig.root.visible = !gate
  if (gate) { const ring = new THREE.Mesh(tor(5.35, 0.35, 16, 96), inkMaterial({ tone: 0.5 })), black = new THREE.Mesh(new THREE.RingGeometry(5.05, 900, 96, 1), new THREE.MeshBasicMaterial({ color: 0 })); black.position.z = -0.1; w.scene.add(ring, black); camera.position.set(+(params.side || 0), far / 40, far); camera.lookAt(0, 0, 0) }
  camera.near = 0.1; camera.far = 1500; camera.updateProjectionMatrix(); window.brain = w
  return { update(t, dt, p) {
    let { x, y } = p; const a = plan.filter(([s]) => +s <= t).pop(); if (a && w.agents[a[1]]) { w.agents[a[1]].spot(0, 1.1, 0.2, you).add(HOME).project(camera); x = you.x; y = you.y; if (a[2] === 'tap' && !a[3]) { a[3] = 1; w.tap() } } X = damp(X, x, 8, dt); Y = damp(Y, y, 8, dt)
    if (!gate) { const c = w.view({ x: X, y: Y, slim }); camera.position.copy(c.p); camera.fov = c.fov; camera.lookAt(c.l); if (params.close) { const q = w.agents[params.close]; camera.position.copy(q.spot(+(params.cx || 1), 1.7, 6)).add(HOME); camera.lookAt(q.spot(0.3, 1.2, 0).add(HOME)); camera.fov = 34 } camera.updateProjectionMatrix(); camera.updateMatrixWorld(); const h = w.you(t); fig.root.position.copy(h.p); fig.root.rotation.copy(h.turn); fig.root.scale.setScalar(0.95); fig.update(t, dt) }
    ray.setFromCamera({ x: X, y: Y }, camera); you.copy(ray.ray.origin).addScaledVector(ray.ray.direction, 5); w.update(t, dt, gate || params.light === '0' ? undefined : you, camera.position)
  }, render: () => view.render(w.scene, camera) }
}
