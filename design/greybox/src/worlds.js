// The little worlds behind the portals. Each one shows what a project does, as something you play with using your light.
// Outside is black space, so in here it is day: pale paper, dark drawings, long shadows. Your light is still the only colour.
// The ring is a circle of radius 5 at the origin and we come in along -z. Everything here lives beyond z = -5.
import * as THREE from 'three'
import { inkMaterial, INK_GLSL, inkU, visitorLight, LAMP } from './ink.js'
import { clamp, lerp, ss, damp, rnd, TAU } from './util.js'
import { superBrain } from './brain.js'
import { theHold } from './hold.js'

// ---------------------------------------------------------------- small tools

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const at = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz))
const FLOOR = -5

/** Box with soft edges and smooth normals: 108 triangles at s = 1. */
function rbox(w, h, d, r = 0.06, s = 1) {
  const n = s * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, q = g.attributes.normal, half = 0.5 / n, v = V(), k = V(); r = Math.min(r, w / 2, h / 2, d / 2)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); k.set(v.x - Math.sign(v.x) * half, v.y - Math.sign(v.y) * half, v.z - Math.sign(v.z) * half).normalize(); q.setXYZ(i, k.x, k.y, k.z)
    p.setXYZ(i, (w / 2 - r) * Math.sign(v.x) + k.x * r, (h / 2 - r) * Math.sign(v.y) + k.y * r, (d / 2 - r) * Math.sign(v.z) + k.z * r)
  }
  return g
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
const cyl = (r1, r2, h, n = 24, open = false) => new THREE.CylinderGeometry(r1, r2, h, n, 1, open)
const sph = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h)
const tor = (R, r, a = 10, b = 32, arc = TAU) => new THREE.TorusGeometry(R, r, a, b, arc)
const lathe = (pts, n = 32) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n)
const tube = (pts, r, n = 24, m = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n, r, m)
/** A flat rounded plate, or a frame when `hole` is given. */
function plate(w, h, d, r = 0.2, hole) {
  const round = (S, w, h, r) => { const a = w / 2, b = h / 2; S.moveTo(-a + r, -b); S.lineTo(a - r, -b); S.absarc(a - r, -b + r, r, -Math.PI / 2, 0); S.lineTo(a, b - r); S.absarc(a - r, b - r, r, 0, Math.PI / 2); S.lineTo(-a + r, b); S.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI); S.lineTo(-a, -b + r); S.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5); return S }
  const s = round(new THREE.Shape(), w, h, r); if (hole) s.holes.push(round(new THREE.Path(), w - hole * 2, h - hole * 2, Math.max(0.02, r - hole * 0.6)))
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -d / 2)
}

/** Collects parts, each with its own tone, into one geometry: one draw call for a whole object. */
class Kit {
  parts = []
  add(geo, tone = 0.9, m) { this.parts.push([geo, tone, m]); return this }
  /** A pen line between two points, lying on a surface that faces +z. */
  line(x1, y1, x2, y2, z = 0, w = 0.05, tone = 0.04) { const l = Math.hypot(x2 - x1, y2 - y1); return this.add(box(l + w * 0.6, w, 0.03), tone, at((x1 + x2) / 2, (y1 + y2) / 2, z, 0, 0, Math.atan2(y2 - y1, x2 - x1))) }
  geo() {
    let nv = 0, ni = 0; for (const [g] of this.parts) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), T = new Float32Array(nv), I = new Uint32Array(ni), v = V(), nm = new THREE.Matrix3(), id = new THREE.Matrix4(); let a = 0, b = 0
    for (const [g, tone, m = id] of this.parts) {
      const p = g.attributes.position, n = g.attributes.normal, flip = m.determinant() < 0; nm.getNormalMatrix(m)
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(P, (a + i) * 3); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(N, (a + i) * 3); T[a + i] = tone * (g.attributes.aTone ? g.attributes.aTone.getX(i) : 1) }
      const c = g.index ? g.index.count : p.count; for (let i = 0; i < c; i++) { const j = flip ? i - (i % 3) + [0, 2, 1][i % 3] : i; I[b + i] = a + (g.index ? g.index.getX(j) : j) } a += p.count; b += c
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aTone', new THREE.BufferAttribute(T, 1)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g
  }
  mesh(cast = true, mat = INK()) { const m = new THREE.Mesh(this.geo(), mat); m.castShadow = cast; m.receiveShadow = true; return m }
}

/** Ink that takes its tone from the geometry, and sticks its lines to the thing even when that thing is a moving instance. */
const ink = ({ vertexHead = '', vertexBody = '', fragmentHead = '', fragmentBody = '', each = false, ...o } = {}) => inkMaterial({
  ...o, vertexHead: `attribute float aTone; varying float vTone; ${each ? 'attribute float aEach;' : ''}\n${vertexHead}`, vertexBody: `vTone = aTone${each ? ' * aEach' : ''}; vInkP = position * uInkScale + aTone * 9.;\n${vertexBody}`,
  fragmentHead: `varying float vTone;\n${fragmentHead}`, fragmentBody: `inkToneV = vTone;\n${fragmentBody}`,
})
const once = (f) => { let v; return () => (v ??= f()) }
const INK = once(() => ink()), INK_EACH = once(() => ink({ each: true }))

/** Many copies of one geometry. With `each`, every copy can have its own tone: s.tone(i, v). */
function swarm(geo, n, { each = false, cast = true, mat } = {}) {
  const m = new THREE.InstancedMesh(geo, mat || (each ? INK_EACH() : INK()), n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true
  if (each) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1); geo.setAttribute('aEach', a); m.tone = (i, v) => { if (a.array[i] !== v) { a.array[i] = v; a.needsUpdate = true } } }
  return m
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = V(), _s = V()
const put = (mesh, i, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz))); mesh.instanceMatrix.needsUpdate = true }

/** A weight on a spring. `z` below 1 overshoots. */
class Spring {
  constructor(x = 0, k = 120, z = 0.45) { this.x = x; this.v = 0; this.k = k; this.c = 2 * z * Math.sqrt(k) }
  to(goal, dt) { const n = Math.ceil(dt / 0.008) || 1, h = dt / n; for (let i = 0; i < n; i++) { this.v += ((goal - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h } return this.x }
}

// ---------------------------------------------------------------- the stage they all share

const EYE = V(0, 1.5, -5)
/** The film's own glow is additive, which vanishes on pale paper. This one is painted on, with a long soft edge. */
const halo = once(() => { const n = 128, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.hypot((i % n) / (n - 1) - 0.5, (i / n | 0) / (n - 1) - 0.5) * 2, core = ss(0.1, 0.05, r), a = Math.max(core, 0.95 * Math.exp(-r * r * 26) + 0.4 * Math.max(0, 1 - r) ** 3); d.set([255, lerp(112, 246, Math.max(core, 0.45 * Math.exp(-r * r * 150))), lerp(36, 222, core), clamp(a) * 255], i * 4) } const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t })
/** Only one world is ever drawn at a time, so they share one picture for their shadows (34 MB each otherwise). Whoever draws next after someone else draws theirs again first. */
const shared = { map: null, owner: null }
const share = (key) => Object.defineProperty(key.shadow, 'map', { get: () => shared.map, set: (m) => { shared.map = m }, configurable: true })
/** Daylight, a floor with a horizon, and one low sun. Every world has the same four lights so they share shaders. */
function stage({ sky = 0xdedede, sun = [-10, 8.5, -3.5], power = 2.7, ambient = 1.1, fill = 0.55, floor = 1.25, span = 15, lampPower = 38, lampSize = 3.4 } = {}) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(sky)
  const key = new THREE.DirectionalLight(0xffffff, power); key.position.set(sun[0] * 3, sun[1] * 3 - 1, sun[2] * 3 - 24); key.target.position.set(0, -1, -24)
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.035; key.shadow.radius = 1.4; share(key)
  Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 5, far: 90 }); key.shadow.camera.updateProjectionMatrix() // three.js only does this for a light that gets a picture of its own
  const front = new THREE.DirectionalLight(0xffffff, fill); front.position.set(5, 4, 12)
  scene.add(key, key.target, front, new THREE.AmbientLight(0xffffff, ambient))
  if (floor) {
    // It drops away just inside the ring, so you come in over the brow of a hill and never see an edge.
    const zs = [-5.3, -6, -7, -8, -9, -10, -11.5, -13, -16, -20, -26, -34, -50, -90, -180, -420], xs = [-400, -120, -45, -22, -11, 0, 11, 22, 45, 120, 400], p = [], ix = []
    zs.forEach((z, j) => xs.forEach((x, i) => { p.push(x, FLOOR - 4.5 * Math.max(0, (z + 13) / 7.7) ** 2, z); if (i && j) { const a = j * xs.length + i; ix.push(a - xs.length - 1, a - xs.length, a, a - xs.length - 1, a, a - 1) } }))
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals()
    const m = new THREE.Mesh(g, inkMaterial({ tone: floor, dir: [0.75, 0.1, 0.62] })); m.receiveShadow = true; scene.add(m)
  }
  const lamp = visitorLight({ size: lampSize, power: lampPower, reach: 13 }); Object.assign(lamp.glow.material, { map: halo(), blending: THREE.NormalBlending }); lamp.glow.renderOrder = 10; scene.add(lamp)
  return { scene, key, lamp, lampPower, lampSize }
}

/**
 * Wraps a world. The visitor's light is moved along the line of sight to the depth where this world wants it, so whatever plane the caller uses, pointing at a thing means that thing.
 * While the visitor is still outside the ring (no `you`, or you.z > -5) the world plays by itself, following ghost(), and shows no light.
 */
function world({ stage: { scene, key, lamp, lampPower, lampSize }, centre, plane = -20, place, ghost, ghostSpeed = 2.2, enter, step, readout, ...more }) { // more: the extras the film asks for: tap, picked, dark, lesson, view, you
  const P = ghost(0, V()).clone(), goal = V(), last = P.clone(), vel = V(), eye = EYE.clone(), dir = V(); let T = 0, live = 0, was = false, turn = 0; key.shadow.autoUpdate = false // shadows are drawn on twos, like everything drawn by hand, and it halves their cost; seen through the door from outside, less often still
  const aim = (z, out = V()) => out.copy(P).sub(eye).multiplyScalar((z - eye.z) / Math.min(-0.5, P.z - eye.z)).add(eye); aim.eye = eye
  const update = (t, dt, you, from) => {
    dt = clamp(dt || 0, 0, 0.05); T += dt; const here = !!you && you.z < -5 && Number.isFinite(you.x); if (here && !was) enter?.(); was = here
    if (here) { eye.copy(from || EYE); dir.copy(you).sub(eye); if (place) place(eye, dir, goal); else goal.copy(eye).addScaledVector(dir, (plane - eye.z) / Math.min(-0.5, dir.z)) } else ghost(T, goal)
    const k = here ? 16 : ghostSpeed; P.set(damp(P.x, goal.x, k, dt), damp(P.y, goal.y, k, dt), damp(P.z, goal.z, k, dt)); if (P.y < FLOOR + 0.35) P.y = FLOOR + 0.35
    if (dt) vel.lerp(goal.copy(P).sub(last).divideScalar(dt), 1 - Math.exp(-14 * dt)); last.copy(P)
    live = damp(live, here ? 1 : 0, 5, dt); lamp.position.copy(P); const flick = 1 + 0.05 * Math.sin(T * 9) * Math.sin(T * 5.3); lamp.light.intensity = lampPower * live * flick; lamp.glow.scale.setScalar(Math.max(0.001, lampSize * live * flick))
    step(T, dt, P, vel, aim, live); if (!(turn++ % (here ? 2 : 6))) key.shadow.needsUpdate = true
  }
  // The film switches shadow drawing off in some chapters. A world asks for its own, and says so when it needs them again.
  scene.onBeforeRender = (r) => { if (shared.owner !== key) { shared.owner = key; key.shadow.needsUpdate = true } if (key.shadow.needsUpdate) r.shadowMap.needsUpdate = true }
  update(0, 0.016); return { ...more, scene, update, centre, readout, plane, lamp }
}

// ---------------------------------------------------------------- 1. skill-smith

function skillSmith() {
  const st = stage({ sun: [-9, 9, 4.5] }), { scene } = st, LEDGE = -2.75, BELT = -2.6, L1 = 4.6, L2 = 4.3, SY = 0.35
  // The bench: a ledge in front for the snacks, a belt behind it for the box.
  const b = new Kit(); b.add(rbox(44, 0.3, 1.9, 0.08), 1.1, at(0, LEDGE - 0.15, -19.75)).add(rbox(44, 0.34, 2.9, 0.1), 0.72, at(0, BELT - 0.17, -22.15)).add(box(44, 0.12, 0.14), 0.7, at(0, BELT + 0.03, -20.72)).add(box(44, 2.0, 0.3), 0.6, at(0, -3.95, -19.4))
  for (let i = -9; i <= 9; i++) b.add(rbox(2.02, 1.35, 0.12, 0.05), 1.0, at(i * 2.2, -3.85, -19.2)).add(rbox(0.7, 0.1, 0.12, 0.04), 0.2, at(i * 2.2, -3.45, -19.1))
  const cleats = swarm(new Kit().add(box(0.09, 0.05, 2.7), 0.3).geo(), 34, { cast: false }); scene.add(b.mesh(), cleats); let belt = 0

  // The arm.
  const base = new Kit().add(lathe([[0, 0], [1.9, 0], [1.9, 0.3], [1.5, 0.55], [1.2, 0.8], [1.12, 2.3], [1.35, 2.5], [1.35, 2.8], [0, 2.8]], 40), 0.7, at(0, FLOOR, -25.6, 0, 0, 0, 1, (SY + 4) / 2.8, 1)).add(tor(1.22, 0.07), 0.2, at(0, FLOOR + 2.6, -25.6, Math.PI / 2))
  for (let i = 0; i < 12; i++) base.add(cyl(0.09, 0.09, 0.16, 8), 0.3, at(Math.cos(i / 12 * TAU) * 1.7, FLOOR + 0.4, -25.6 + Math.sin(i / 12 * TAU) * 1.7))
  scene.add(base.mesh())
  const yaw = new THREE.Group(); yaw.position.set(0, SY, -25.6)
  const turret = new Kit().add(cyl(1.12, 1.25, 0.6, 36), 0.9, at(0, -0.85, 0)); for (const s of [-1, 1]) turret.add(plate(1.5, 1.75, 0.3, 0.7), 0.8, at(s * 0.82, -0.05, 0, 0, Math.PI / 2)).add(cyl(0.34, 0.34, 0.16, 20), 0.25, at(s * 1.02, 0.05, 0, 0, 0, Math.PI / 2))
  turret.add(tube([[1.0, -0.75, 0.5], [1.5, -0.4, 0.75], [1.45, 0.0, 0.45], [1.05, 0.05, 0]], 0.08), 0.15); yaw.add(turret.mesh())
  const shoulder = new THREE.Group(), elbow = new THREE.Group(), wrist = new THREE.Group(); yaw.add(shoulder); shoulder.add(elbow); elbow.position.y = L1; elbow.add(wrist); wrist.position.y = L2
  const up = new Kit().add(cyl(0.72, 0.72, 1.25, 32), 0.6, at(0, 0, 0, 0, 0, Math.PI / 2)).add(cyl(0.6, 0.6, 1.1, 28), 0.6, at(0, L1, 0, 0, 0, Math.PI / 2))
  for (const s of [-1, 1]) up.add(plate(1.08, L1 + 1.1, 0.2, 0.54), 0.95, at(s * 0.44, L1 / 2, 0, 0, Math.PI / 2)).add(plate(0.5, L1 - 1.6, 0.06, 0.25), 0.4, at(s * 0.56, L1 / 2, 0, 0, Math.PI / 2)).add(cyl(0.22, 0.22, 0.12, 6), 0.2, at(s * 0.62, L1, 0, 0, 0, Math.PI / 2))
  up.add(cyl(0.15, 0.15, 2.2, 14), 0.3, at(0, 1.6, -0.55)).add(cyl(0.08, 0.08, 1.7, 10), 0.95, at(0, 3.2, -0.55)); shoulder.add(up.mesh())
  const fo = new Kit().add(lathe([[0, 0.3], [0.4, 0.3], [0.46, 0.7], [0.4, 1.1], [0.3, L2 - 0.8], [0.36, L2 - 0.6], [0.36, L2 - 0.35], [0, L2 - 0.35]], 28), 0.95).add(tor(0.42, 0.06), 0.25, at(0, 1.3, 0, Math.PI / 2)).add(tor(0.36, 0.05), 0.25, at(0, 2.1, 0, Math.PI / 2)).add(cyl(0.33, 0.33, 0.72, 24), 0.45, at(0, L2, 0, 0, 0, Math.PI / 2)).add(tube([[0.1, 0.1, -0.6], [0.35, 1.1, -0.72], [0.2, 2.4, -0.55], [0.05, L2 - 0.4, -0.38]], 0.07), 0.15); elbow.add(fo.mesh())
  const hand = new Kit().add(cyl(0.26, 0.26, 0.4, 20), 0.5, at(0, 0.3, 0)).add(rbox(1.05, 0.42, 0.72, 0.14, 2), 0.95, at(0, 0.66, 0)).add(tor(0.27, 0.06, 8, 28), 0.2, at(0, 0.66, -0.36)); wrist.add(hand.mesh())
  // One eye, with a lid.
  const eye = new Kit().add(sph(0.25, 24, 16), 0.05).add(sph(0.06, 10, 8), 6, at(-0.09, 0.12, -0.21)).mesh(false); eye.position.set(0, 0.66, -0.34); const lid = new Kit().add(new THREE.SphereGeometry(0.29, 24, 10, 0, TAU, 0, Math.PI / 2), 0.9).mesh(false); lid.position.copy(eye.position); wrist.add(eye, lid)
  const fin = new Kit().add(rbox(0.2, 0.62, 0.34, 0.06), 0.6, at(0.1, 0.26, 0, 0, 0, -0.35)).add(rbox(0.2, 0.6, 0.34, 0.06), 0.6, at(0.12, 0.72, 0, 0, 0, 0.32)).add(rbox(0.1, 0.42, 0.4, 0.04), 0.12, at(0, 0.8, 0, 0, 0, 0.32)), fingers = [-1, 1].map((s) => { const m = fin.mesh(); m.position.set(s * 0.36, 0.84, 0); m.scale.x = s; m.userData.s = s; wrist.add(m); return m })
  scene.add(yaw); const arm = [new Spring(0, 90, 0.62), new Spring(1, 90, 0.62), new Spring(-21, 90, 0.7)], grip = new Spring(0.35, 260, 0.5), nod = new Spring(0, 90, 0.3)

  // Six snacks, each standing on y = 0.
  const zig = (k, w, y, z, tone) => { for (let i = 0; i < 9; i++) k.add(box(w / 9 * 0.8, 0.13, 0.12), tone, at((i - 4) * w / 9, y, z)); return k }
  const donut = new Kit().add(tor(0.4, 0.21, 16, 36), 0.85, at(0, 0.62, 0)).add(tor(0.4, 0.2, 16, 36), 0.3, at(0, 0.62, 0.05, 0, 0, 0, 1.03)); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + rnd(i), r = 0.3 + rnd(i + 9) * 0.2; donut.add(rbox(0.14, 0.045, 0.045, 0.02), 1.4, at(Math.cos(a) * r, 0.62 + Math.sin(a) * r, 0.25, 0, 0, rnd(i + 30) * 3)) }
  const apple = new Kit().add(lathe([[0, 0.1], [0.2, 0.02], [0.42, 0.12], [0.6, 0.45], [0.62, 0.75], [0.48, 1.02], [0.25, 1.1], [0.08, 1.0], [0, 0.95]], 32), 0.42).add(tube([[0, 0.95, 0], [0.03, 1.15, 0], [0.12, 1.35, 0]], 0.04, 8, 6), 0.08).add(sph(0.2, 12, 8), 0.75, at(0.32, 1.28, 0, 0, 0, 0.5, 1, 0.22, 0.5))
  const cookie = new Kit().add(cyl(0.6, 0.62, 0.2, 40), 0.72, at(0, 0.6, 0, Math.PI / 2)); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.17 * Math.sqrt(i) ; cookie.add(sph(0.085, 10, 8), 0.1, at(Math.cos(a) * r, 0.6 + Math.sin(a) * r, 0.11, 0, 0, 0, 1, 1, 0.7)) }
  const juice = new Kit().add(rbox(0.82, 1.0, 0.5, 0.04), 0.95, at(0, 0.5, 0)).add(rbox(0.84, 0.42, 0.52, 0.04), 0.35, at(0, 0.42, 0)).add(sph(0.15, 16, 10), 0.95, at(0, 0.42, 0.26, 0, 0, 0, 1, 1, 0.3)).add(rbox(0.82, 0.1, 0.16, 0.03), 0.7, at(0, 1.05, 0)).add(tube([[0.2, 0.95, 0.1], [0.22, 1.3, 0.1], [0.26, 1.42, 0.1], [0.48, 1.52, 0.1]], 0.045, 14, 8), 0.5)
  const choc = new Kit(); for (let i = 0; i < 6; i++) choc.add(rbox(0.36, 0.28, 0.2, 0.05), 0.24, at((i % 2 - 0.5) * 0.39, 1.12 - (i >> 1) * 0.3, 0)); zig(choc.add(rbox(0.92, 0.62, 0.28, 0.06), 0.95, at(0, 0.32, 0)), 0.92, 0.66, 0.08, 0.95).add(rbox(0.6, 0.12, 0.03, 0.01), 0.15, at(0, 0.32, 0.15))
  const puff = (s) => { const g = new THREE.PlaneGeometry(1, 1.3, 14, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * 2, y = p.getY(i) / 0.52; p.setXYZ(i, p.getX(i) * (1 - 0.1 * Math.max(0, 1 - y * y)), p.getY(i), 0.02 + 0.27 * Math.max(0, 1 - Math.abs(x) ** 2.6) * Math.sqrt(Math.max(0, 1 - y ** 4)) + (Math.abs(y) > 1.02 ? Math.abs((i % 15) % 2) * 0.05 : 0)) } g.computeVertexNormals(); return g }
  const crisps = new Kit().add(puff(), 1.0, at(0, 0.65, 0)).add(puff(), 1.0, at(0, 0.65, 0, 0, Math.PI)).add(cyl(0.26, 0.26, 0.05, 28), 0.16, at(0, 0.66, 0.28, Math.PI / 2)).add(sph(0.17, 14, 8), 1.1, at(0, 0.66, 0.31, 0.2, 0, 0.5, 1.1, 0.75, 0.25)).add(rbox(0.5, 0.09, 0.05, 0.02), 0.16, at(0, 0.27, 0.23, 0.35))
  const snacks = [donut, juice, apple, crisps, cookie, choc].map((k, i) => { const mesh = k.mesh(), x = [-5.6, -4.0, -2.45, 2.45, 4.0, 5.6][i]; scene.add(mesh); return { mesh, home: V(x, LEDGE, -19.7 + (i % 2) * 0.12), tilt: (rnd(i + 3) - 0.5) * 0.5, slot: V((i % 3 - 1) * 1.02, 0.16, i < 3 ? -0.42 : 0.42), st: 'rest', t: 0, pop: new Spring(1, 170, 0.35), flat: new Spring(1, 300, 0.35), v: V(), hops: 0 } })

  // The box.
  const crate = new THREE.Group(); crate.position.set(0, BELT, -22.1); const cb = new Kit().add(box(3.5, 0.1, 2.1), 0.6, at(0, 0.05, 0)); for (const s of [-1, 1]) cb.add(box(3.5, 1.35, 0.08), 0.78, at(0, 0.7, s * 1.04)).add(box(0.08, 1.35, 2.1), 0.78, at(s * 1.72, 0.7, 0))
  cb.add(box(1.1, 0.4, 0.04), 0.97, at(0.95, 0.7, 1.09)).line(0.55, 0.78, 1.3, 0.78, 1.12, 0.05).line(0.55, 0.64, 1.1, 0.64, 1.12, 0.05).add(tor(0.2, 0.03, 6, 20), 0.1, at(-1.1, 0.7, 1.09)); crate.add(cb.mesh())
  const flaps = [[0, 1.02, 0, 3.4], [0, -1.02, Math.PI, 3.4], [1.7, 0, Math.PI / 2, 2.0], [-1.7, 0, -Math.PI / 2, 2.0]].map(([x, z, ry, w]) => { const g = new THREE.Group(), m = new Kit().add(box(w, w > 3 ? 1.0 : 0.95, 0.06), 0.85, at(0, 0.5, 0)).mesh(); g.position.set(x, 1.37, z); g.rotation.y = ry; g.add(m); crate.add(g); return m })
  const bump = new Spring(0, 200, 0.25), flap = new Spring(1, 90, 0.4); scene.add(crate)

  // The board where lessons go.
  const board = new Kit().add(rbox(5.0, 3.3, 0.22, 0.08), 0.85, at(-4.9, 2.7, -28.4)).add(plate(5.3, 3.6, 0.36, 0.12, 0.2), 0.42, at(-4.9, 2.7, -28.35)); for (const s of [-1, 1]) board.add(rbox(0.22, 7.6, 0.22), 0.3, at(-4.9 + s * 2.1, -1.2, -28.6, 0.04)); scene.add(board.mesh())
  const paper = () => { const k = new Kit().add(box(1.7, 2.05, 0.05), 1.05, at(0, -0.9, 0)); for (let i = 0; i < 3; i++) k.line(-0.6, -1.4 - i * 0.18, [0.6, 0.45, 0.1][i], -1.4 - i * 0.18, 0.04, 0.05); return k }
  const drawn = [
    paper().add(tor(0.24, 0.035, 6, 24), 0.04, at(0, -0.65, 0.04)).line(-0.72, -0.65, -0.36, -0.65, 0.04).line(-0.36, -0.65, -0.5, -0.53, 0.04).line(-0.36, -0.65, -0.5, -0.77, 0.04).line(0.72, -0.65, 0.36, -0.65, 0.04).line(0.36, -0.65, 0.5, -0.53, 0.04).line(0.36, -0.65, 0.5, -0.77, 0.04),
    paper().line(-0.05, -0.75, -0.05, -1.12, 0.04).line(-0.05, -1.12, 0.6, -1.12, 0.04).line(0.6, -1.12, 0.6, -0.75, 0.04).add(tor(0.42, 0.03, 6, 20, 2.4), 0.04, at(-0.12, -0.78, 0.04, 0, 0, 0.6)).line(0.24, -0.55, 0.26, -0.75, 0.04).line(0.24, -0.55, 0.05, -0.5, 0.04).add(sph(0.09, 10, 6), 0.04, at(-0.48, -0.62, 0.04, 0, 0, 0, 1, 1, 0.4)),
  ]
  const notes = drawn.map((k, i) => { const g = new THREE.Group(), pin = new Kit().add(sph(0.12, 14, 10), 0.08, at(0, 0, 0.18)).add(cyl(0.03, 0.03, 0.2, 6), 0.3, at(0, 0, 0.08, Math.PI / 2)).mesh(); g.add(k.mesh(), pin); g.visible = false; scene.add(g); return { g, pin, to: V(-6.1 + i * 2.3, 3.75 - i * 0.12, -28.18), t: -1, from: V(), swing: new Spring(0, 60, 0.12) } })
  const bits = swarm(new Kit().add(new THREE.IcosahedronGeometry(0.11, 0), 0.7).geo(), 28), bit = Array.from({ length: 28 }, () => ({ p: V(0, -99, 0), v: V(), t: 9 }))

  let phase = 'pack', pt = 0, picked = 0, packed = 0, cool = 0, sad = 0, said = '', round = 0, slack = 0; const lesson = [false, false], tip = V(), aimAt = V(), w = V(), g = V()
  const write = (i, words) => { lesson[i] = true; sad = 2.6; said = words; notes[i].t = -0.9; nod.v = -9 }
  const step = (T, dt, P, vel) => {
    // Which snack is the light on?
    cool -= dt; sad = Math.max(0, sad - dt); pt += dt; let near = 9, hit = null
    for (const s of snacks) if (s.st === 'rest') { const d = Math.hypot(P.x - s.home.x, (P.y - s.home.y - 0.6) * 0.85); if (d < near) { near = d; hit = s } }
    if (phase === 'pack' && cool <= 0 && near < 0.95) { picked++; hit.st = !lesson[0] && picked === 2 ? 'crush' : !lesson[1] && picked === 4 ? 'slip' : 'hop'; hit.t = 0; hit.from = hit.mesh.position.clone(); cool = hit.st === 'hop' ? 0.5 : 1.9 }
    // The box: fold, leave, and a new one comes.
    const go = (p) => { phase = p; pt = 0 }
    if (phase === 'pack' && snacks.every((s) => s.st === 'in' || s.st === 'gone') && pt > 0.4) go('close')
    if (phase === 'close') { if (pt > 0.25 && pt - dt <= 0.25) nod.v = 7; if (pt > 0.95) go('leave') }
    if (phase === 'leave' && pt > 1.05) { go('arrive'); round++; for (const s of snacks) { s.st = 'wait'; s.t = 0; s.pop.x = 0; s.flat.x = 1 } }
    if (phase === 'arrive' && pt > 0.95) { go('pack'); picked = packed = 0; snacks.forEach((s, i) => { s.st = 'rest'; s.t = -i * 0.07 }); cool = 0.6; bump.v = 2 }
    const x0 = crate.position.x; crate.position.x = phase === 'leave' ? 17 * (pt / 1.05) ** 2.4 : phase === 'arrive' ? -17 * (1 - ss(0, 0.95, pt)) ** 1.6 : 0; if (phase !== 'pack' && Math.abs(crate.position.x - x0) < 3) belt += crate.position.x - x0
    crate.position.y = BELT + Math.abs(bump.to(0, dt)) * 0.12; crate.rotation.z = bump.x * 0.05; crate.scale.y = 1 - bump.x * 0.06
    flap.to(phase === 'close' ? 1 - ss(0, 0.4, pt) : phase === 'leave' || (phase === 'arrive' && pt < 0.55) ? 0 : 1, dt); flaps.forEach((f, i) => { f.rotation.x = lerp(-Math.PI / 2 - (i < 2 ? 0 : -0.04), i < 2 ? 0.95 : 0.8, flap.x); f.position.y = i < 2 ? 0.02 : 0 })
    for (let i = 0; i < 34; i++) { const c = ((i * 1.3 + belt) % 44 + 44) % 44 - 22; put(cleats, i, c, BELT + 0.02, -22.15) }
    // The snacks.
    for (const s of snacks) {
      const m = s.mesh; s.t += dt; let squash = 1
      if (s.st === 'rest' || s.st === 'wait') { s.pop.to(s.st === 'rest' && s.t > 0 ? 1 : 0, dt); const lift = Math.max(0, 1 - Math.hypot(P.x - s.home.x, P.y - s.home.y - 0.6) / 2.2); m.position.copy(s.home); m.position.y += lift * 0.1; m.rotation.set(-0.12, s.tilt + Math.sin(T * 9 + s.home.x) * lift * 0.12, Math.sin(T * 13 + s.home.x) * lift * 0.05); m.scale.setScalar(Math.max(0.001, s.pop.x)); s.flat.x = 1; s.flat.v = 0; continue }
      w.copy(crate.position).add(s.slot); const grab = 0.17, u = clamp((s.t - grab) / 0.68)
      const arc = (u) => { m.position.lerpVectors(s.from, w, u * u * (3 - 2 * u)); m.position.y += 3.1 * 4 * u * (1 - u) * 0.9; m.rotation.x = -0.12 - ss(0, 1, u) * TAU; m.rotation.z = Math.sin(u * 3.1) * 0.5 * Math.sign(s.home.x) }
      if (s.st === 'hop') { squash = s.t < grab ? 1 - 0.2 * Math.sin(s.t / grab * 3.14) : 1 + 0.22 * Math.sin(u * 3.14); arc(u); if (u >= 1) { s.st = 'in'; packed++; bump.v = 3.4; s.flat.x = 0.6 } }
      if (s.st === 'in') { m.position.copy(w); m.rotation.set(-0.25, s.tilt * 0.6, 0); squash = s.flat.to(1, dt) * 0.92 }
      if (s.st === 'crush') { m.position.copy(s.from); squash = s.flat.to(s.t < 0.1 ? 1 : 0.2, dt); if (s.t >= 0.16 && s.t - dt < 0.16) { write(0, 'crushed one. writing that down'); bit.forEach((q, i) => { q.t = 0; q.p.copy(s.home).y += 0.4; q.v.set((rnd(i) - 0.5) * 7, 2 + rnd(i + 50) * 5, (rnd(i + 90) - 0.2) * 4) }) } if (s.t > 1.5) s.pop.to(0, dt); if (s.t > 2.1) s.st = 'gone'; m.scale.set(s.pop.x * (1.5 - squash * 0.5), s.pop.x * squash, s.pop.x * (1.5 - squash * 0.5)); m.visible = s.pop.x > 0.02; continue }
      if (s.st === 'slip') {
        if (s.t < grab + 0.36) { arc(u); s.v.set(Math.sign(s.home.x) * 1.6, 2.2, 2.7); s.hops = 0 }
        else { if (!s.hops) { s.hops = 1; write(1, 'dropped one. writing that down') } s.v.y -= 21 * dt; m.position.addScaledVector(s.v, dt); m.rotation.x += s.v.z * 1.4 * dt; m.rotation.z -= s.v.x * 1.8 * dt; const rest = m.position.z < -18.7 ? LEDGE : FLOOR; if (m.position.y < rest && s.v.y < 0 && m.position.y > rest - 0.6) { m.position.y = rest; s.v.y *= -0.5; s.v.x *= 0.7; s.flat.x = 0.65 } squash = s.flat.to(1, dt); if (s.t > 2.6) s.st = 'gone' }
      }
      m.visible = s.st !== 'gone'; m.scale.set(1.5 - squash * 0.5, squash, 1.5 - squash * 0.5)
    }
    for (const s of snacks) if (s.st === 'rest') s.mesh.visible = true
    bit.forEach((q, i) => { q.t += dt; if (q.t < 2) { q.v.y -= 20 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < LEDGE + 0.06 && q.p.z < -18.8 && q.v.y < 0) { q.p.y = LEDGE + 0.06; q.v.y *= -0.35; q.v.x *= 0.6; q.v.z *= 0.6 } } const k = 1 - ss(1.4, 2, q.t); put(bits, i, q.p.x, q.p.y, q.p.z, q.t * 5 + i, i, 0, Math.max(0.001, k * (0.5 + rnd(i) * 0.9))) })
    // The arm goes where the light is, and droops when it has got something wrong.
    const busy = snacks.find((s) => (s.st === 'hop' || s.st === 'slip') && s.t < 0.5), hang = ss(2.6, 2.2, sad) * ss(0, 0.7, sad); slack = damp(slack, hang, 6, dt)
    aimAt.copy(P); aimAt.y += 0.42; aimAt.z -= 0.25; if (busy) aimAt.lerp(busy.mesh.position, 0.5).y += 0.6
    if (slack > 0.01) aimAt.lerp(g.set(P.x * 0.5 - 0.6, -0.4 + Math.sin(T * 7) * 0.08, -22), slack); if (phase === 'close') aimAt.lerp(g.set(0, 1.0, -21.6), ss(0, 0.35, pt) * 0.9); if (phase === 'leave') aimAt.lerp(g.set(crate.position.x * 0.4, 1.4, -21.6), 0.8)
    tip.set(arm[0].to(aimAt.x, dt), arm[1].to(aimAt.y, dt), arm[2].to(aimAt.z, dt)); nod.to(0, dt)
    const dx = tip.x - yaw.position.x, dz = tip.z - yaw.position.z, ry = Math.atan2(dx, dz), point = 2.55 - nod.x * 0.12 - slack * 0.25 + clamp((tip.y - 1) * -0.07, -0.35, 0.3), reach = 1.55
    const r = Math.max(0.6, Math.hypot(dx, dz) - Math.sin(point) * reach), h = tip.y - Math.cos(point) * reach - yaw.position.y, d = clamp(Math.hypot(r, h), 1.2, L1 + L2 - 0.03)
    const a1 = Math.atan2(h, r) + Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), bend = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)), phi = Math.PI / 2 - a1
    yaw.rotation.y = ry; shoulder.rotation.x = phi; elbow.rotation.x = bend; wrist.rotation.x = point - phi - bend; wrist.rotation.z = clamp(-vel.x * 0.02, -0.3, 0.3)
    const holding = snacks.some((s) => s.st !== 'rest' && s.st !== 'in' && s.st !== 'gone' && s.st !== 'wait' && s.t < 0.2); grip.to(holding ? -0.12 : near < 2.2 ? 0.75 : 0.3, dt); for (const f of fingers) f.rotation.z = -f.userData.s * grip.x
    const blink = Math.max(0, 1 - Math.abs((T * 0.27) % 1 - 0.5) * 60); lid.rotation.x = lerp(1.1, -0.45, Math.max(blink, slack * 0.75))
    // Paper notes fly to the board and swing on their pins.
    for (const n of notes) { if (n.t < 0 && !n.g.visible && !lesson[notes.indexOf(n)]) continue; n.t += dt; if (n.t < 0) { wrist.getWorldPosition(n.from); continue } const u = clamp(n.t / 0.85), e = ss(0, 1, u); n.g.visible = true; n.g.position.lerpVectors(n.from, n.to, e); n.g.position.y += Math.sin(u * 3.14) * 1.6; n.g.position.z += Math.sin(u * 3.14) * 2.2; if (u >= 1 && n.t - dt < 0.85) n.swing.v = 3.2; n.swing.to(0, dt); n.g.rotation.set((1 - e) * 5, (1 - e) * 4, n.swing.x + (1 - e) * 2 + [0.05, -0.06][notes.indexOf(n)]); n.g.scale.setScalar(0.3 + 0.7 * e); n.pin.position.z = 1.4 * (1 - ss(0.85, 0.95, n.t)); n.pin.visible = n.t > 0.8 }
  }
  const ghost = (T, out) => { const s = snacks?.find((s) => s.st === 'rest'); if (phase === 'pack' && s && (T % 1.5) > 0.7) return out.set(s.home.x, s.home.y + 0.6, -19.8); return out.set(Math.sin(T * 0.8) * 2.4, 0.4 + Math.sin(T * 1.7) * 0.5, -20) }
  return world({ stage: st, centre: V(0, 0.3, -24), plane: -19.9, ghost, ghostSpeed: 5, step, readout: () => (sad > 0.2 ? said : phase === 'close' || phase === 'leave' ? `${packed} of 6 packed${round ? '. same model, ' + lesson.filter(Boolean).length + ' notes' : ''}` : `${packed} of 6 packed`) })
}

// ---------------------------------------------------------------- 2. small-model

function smallModel() {
  const st = stage({ sun: [-11, 7.5, 3.5], ambient: 1.25, floor: 0, lampPower: 26 }), { scene } = st, N = 1319, BEFORE = 1147, AFTER = 1196, fmt = (n) => n.toLocaleString('en-US')
  const hill = (x, z) => FLOOR - 0.7 + 13.4 * ss(-11, -40, z) + 0.45 * Math.sin(x * 0.17 + 1) * ss(-14, -24, z) + 0.3 * Math.sin(z * 0.3 + x * 0.12) - 5 * Math.max(0, (z + 13) / 7.7) ** 2 - ss(-39, -62, z) * 6 - (x * x) * 0.006 * ss(-20, -36, z)
  const nx = 60, nz = 44, p = [], ix = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = (i / nx - 0.5) * (56 + j * 3), z = -5.3 - (j / nz) ** 1.15 * 62; p.push(x, hill(x, z), z); if (i && j) { const a = j * (nx + 1) + i; ix.push(a - nx - 2, a - nx - 1, a, a - nx - 2, a, a - 1) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const land = new THREE.Mesh(g, inkMaterial({ tone: 1.15, dir: [0.2, 1, 0.3] })); land.receiveShadow = true; scene.add(land)
  // One ball for each test question, laid out like the seeds of a sunflower. Shuffled by hash so the wrong ones are scattered.
  const balls = Array.from({ length: N }, (_, i) => { const r = Math.sqrt((i + 0.5) / N), a = i * 2.399963, x = Math.cos(a) * r * 10.6, z = -25.6 + Math.sin(a) * r * 8.3; return { x, z, y: hill(x, z), h: rnd(rnd(i + 0.5) * 977 + 3), up: 1, lean: 0, dh: 9, dox: 0, dk: 0 } })
  const wrong = [...balls].sort((a, b) => a.h - b.h).slice(0, N - BEFORE), learn = [...wrong].sort((a, b) => Math.abs(a.x) - Math.abs(b.x)).filter((b) => Math.abs(b.x) < 9).sort((a, b) => rnd(a.h * 99) - rnd(b.h * 99)).slice(0, AFTER - BEFORE).sort((a, b) => a.x - b.x)
  for (const b of wrong) b.up = 0; for (const b of learn) { b.s = new Spring(0, 150, 0.28); b.learns = true }
  // Taught from left to right, evenly, so every bit of travel does something.
  learn.forEach((b, i) => { b.at = lerp(-8, 8, (i + 0.5) / learn.length) })
  const ball = swarm(new Kit().add(new THREE.IcosahedronGeometry(0.2, 1), 1).geo(), N, { each: true, cast: false }), stem = swarm(new Kit().add(cyl(0.022, 0.03, 1, 4, true), 0.12).geo(), N, { cast: false })
  { const n = ball.geometry.attributes, v = V(); for (let i = 0; i < n.position.count; i++) { v.fromBufferAttribute(n.position, i).normalize(); n.normal.setXYZ(i, v.x, v.y, v.z) } }
  const shade = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), N); shade.instanceMatrix = ball.instanceMatrix; shade.castShadow = true; shade.frustumCulled = false; scene.add(ball, stem, shade)
  let right = BEFORE; const waves = Array.from({ length: 5 }, () => ({ x: 0, z: 0, t: 9 })); let wi = 0
  const step = (T, dt, P, vel) => {
    right = BEFORE
    for (const b of learn) { const on = P.x > b.at + (b.on ? -0.25 : 0.05); if (on && !b.on) { const w = waves[wi++ % 5]; w.x = b.x; w.z = b.z; w.t = 0 } b.on = on; if (on) right++; b.up = b.s.to(on ? 1 : 0, dt) }
    for (const w of waves) w.t += dt
    for (let i = 0; i < N; i++) { // most of the 1319 balls lie still, and those are left alone
      const b = balls[i], dx = b.x - P.x, dz = b.z - P.z, near = Math.exp(-(dx * dx + dz * dz * 0.64) * 0.35); let hop = 0
      for (const w of waves) if (w.t < 1.1) { const r = Math.sqrt((b.x - w.x) ** 2 + (b.z - w.z) ** 2), k = r - w.t * 5; if (r < 4) hop += Math.exp(-k * k * 5) * (1 - w.t / 1.1) * 0.28 }
      const up = b.up, h = 0.33 * Math.max(0, up) + (up > 0.5 ? hop + near * 0.22 : 0), ox = up > 0.3 ? clamp(dx, -1, 1) * near * 0.3 : 0, y = b.y - 0.05 + h
      const k = lerp(1.3, 1, clamp(up)) + (b.learns ? Math.max(0, Math.sin(clamp(up) * 3.14)) * 0.5 : 0); if (Math.abs(b.dh - h) + Math.abs(b.dox - ox) + Math.abs(b.dk - k) < 2e-4) continue; b.dh = h; b.dox = ox; b.dk = k; put(ball, i, b.x + ox, y, b.z, 0, 0, 0, k); ball.tone(i, up > 0.5 ? 1.1 : 0.1); put(stem, i, b.x + ox * 0.5, b.y + h / 2 - 0.15, b.z, 0, 0, -ox * 0.9, 1, Math.max(0.01, h + 0.1), 1)
    }
  }
  // The light rolls over the hillside.
  const place = (eye, dir, out) => { let t = 0; const k = 1 / Math.min(-0.2, dir.z); for (let i = 0; i < 90; i++) { t = 8 + i * 0.3; out.copy(eye).addScaledVector(dir, -t * k); if (out.y < hill(out.x, out.z) + 1.15 || out.z < -36) break } return out }
  const ghost = (T, out) => { const x = -Math.cos(T * 0.35) * 9; return out.set(x, hill(x, -22) + 1.1, -22 + Math.sin(T * 0.7) * 3) }
  return world({ stage: st, centre: V(0, 0, -24), plane: -22, place, ghost, step, readout: () => `${fmt(right)} of ${fmt(N)} right` })
}

// ---------------------------------------------------------------- 3. keywatch

function keywatch() {
  const st = stage({ sun: [-10, 8, 4.5], power: 2.3, ambient: 0.85, fill: 0.35, lampPower: 40 }), { scene } = st, C = 9, R = 6, PX = 1.58, PY = 1.52, Z = -23, Y0 = FLOOR + 0.35
  const wall = new Kit().add(box(C * PX + 0.3, R * PY + 0.3, 0.2), 0.12, at(0, Y0 + R * PY / 2 - 0.1, Z - 1.6)); for (let c = 0; c <= C; c++) wall.add(box(0.13, R * PY + 0.25, 1.75), 0.5, at((c - C / 2) * PX, Y0 + R * PY / 2 - 0.05, Z - 0.7)); for (let r = 0; r <= R; r++) wall.add(box(C * PX + 0.35, 0.14, 1.85), 0.62, at(0, Y0 + r * PY - 0.08, Z - 0.65)); wall.add(box(C * PX + 0.6, 0.35, 2.1), 0.4, at(0, FLOOR + 0.12, Z - 0.65)).add(rbox(C * PX + 0.7, 0.3, 2.2, 0.08), 0.55, at(0, Y0 + R * PY + 0.1, Z - 0.65)); scene.add(wall.mesh())
  // Two kinds of box: a server with slots and lamps, a repo with its little branching line.
  const W = 1.26, H = 1.2, front = () => new Kit().add(rbox(W, H, 0.12, 0.04), 0.66, at(0, H / 2, 0.02)), server = front(), repo = front()
  for (let i = 0; i < 4; i++) server.add(rbox(0.72, 0.07, 0.05, 0.02), 0.06, at(-0.14, 0.3 + i * 0.19, 0.09)); for (let i = 0; i < 2; i++) server.add(sph(0.05, 8, 6), 1.3, at(0.45, 0.3 + i * 0.2, 0.09)); server.add(rbox(0.12, 0.3, 0.1, 0.03), 0.25, at(0.45, 0.86, 0.12))
  repo.line(-0.25, 0.3, -0.25, 0.92, 0.09, 0.055, 0.06).line(-0.25, 0.45, 0.22, 0.66, 0.09, 0.055, 0.06).line(0.22, 0.66, 0.22, 0.72, 0.09, 0.055, 0.06); for (const [x, y] of [[-0.25, 0.27], [-0.25, 0.93], [0.22, 0.8]]) repo.add(tor(0.095, 0.03, 6, 16), 0.06, at(x, y, 0.1))
  const shell = new Kit(); for (const s of [-1, 1]) shell.add(box(0.05, H, 1.25), 0.6, at(s * (W / 2 - 0.03), H / 2, -0.66)).add(box(W, 0.05, 1.25), 0.6, at(0, s < 0 ? 0.03 : H - 0.03, -0.66)); shell.add(box(W, H, 0.05), 0.05, at(0, H / 2, -1.28))
  const n = C * R, KEYS = [[1, 1], [2, 3], [4, 2], [6, 3], [7, 1], [3, 0], [5, 4], [0, 4], [8, 4], [4, 5], [6, 0], [2, 5]], cells = Array.from({ length: n }, (_, i) => { const c = i % C, r = i / C | 0, k = KEYS.findIndex(([a, b]) => a === c && b === r); return { c, r, x: (c - (C - 1) / 2) * PX + (rnd(i) - 0.5) * 0.08, y: Y0 + r * PY, key: k, open: new Spring(0, 70, 0.32), shy: new Spring(0, 260, 0.14), hold: 0, was: false, yaw: (rnd(i + 70) - 0.5) * 0.07, kind: rnd(i * 3 + 1) > 0.5 ? 1 : 0, found: false } })
  const kinds = [0, 1].map((k) => cells.filter((c) => c.kind === k)), doors = [server, repo].map((k, i) => { const m = swarm(k.geo(), kinds[i].length); scene.add(m); return m }), shells = swarm(shell.geo(), n); scene.add(shells)
  const key = new Kit().add(tor(0.24, 0.075, 12, 28), 1, at(0, 0.32, 0)).add(tor(0.11, 0.035, 8, 20), 0.2, at(0, 0.32, 0)).add(cyl(0.065, 0.065, 0.75, 12), 1, at(0, -0.26, 0)).add(cyl(0.1, 0.1, 0.08, 14), 0.5, at(0, 0.06, 0)).add(box(0.24, 0.09, 0.08), 1, at(0.14, -0.55, 0)).add(box(0.18, 0.09, 0.08), 1, at(0.11, -0.4, 0)), keys = swarm(key.geo(), KEYS.length); scene.add(keys)
  // Spending: coins stack up beside some of the keys. One of them runs away.
  const PILES = [{ k: 1, n: 2 }, { k: 3, n: 3 }, { k: 4, n: 1 }, { k: 2, n: 2, wild: true }], MAX = 18, coins = swarm(new Kit().add(cyl(0.2, 0.2, 0.075, 20), 0.95).add(cyl(0.13, 0.13, 0.09, 16), 0.45).geo(), PILES.length * MAX), ring = Array.from({ length: 3 }, () => { const m = new Kit().add(tor(1, 0.028, 6, 48), 0.02).mesh(false); m.visible = false; scene.add(m); return m }); scene.add(coins)
  for (const p of PILES) Object.assign(p, { cell: cells.find((c) => c.key === p.k), t: 0, start: p.n, c: Array.from({ length: MAX }, () => ({ y: 0, v: 0, on: false, p: V(), w: V(), free: false })), rush: -3, alarm: 0 })
  let alarm = 0, quake = 0; const A = V()
  const step = (T, dt, P, vel, aim) => {
    aim(Z + 0.2, A); quake = damp(quake, 0, 3, dt)
    cells.forEach((c, i) => {
      const d = Math.hypot(A.x - c.x, A.y - c.y - 0.6), on = d < 0.98; if (on && !c.was) { if (c.key < 0) c.shy.v += 6 * (vel.x > 0 ? 1 : -1); else { c.found = true; if (c.open.x < 0.1) c.open.v += 2 } } c.was = on; c.hold = on && c.key >= 0 ? 14 : Math.max(0, c.hold - dt)
      c.open.to(c.hold > 0 ? 1 : 0, dt); if (c.open.x < 0) { c.open.x = 0; c.open.v *= -0.3 } c.shy.to(0, dt); const wob = c.shy.x * 0.25 + Math.sin(T * 50 + i) * quake * 0.02; put(shells, i, c.x, c.y, Z, 0, c.yaw + wob, 0); const l = kinds[c.kind].indexOf(c); put(doors[c.kind], l, c.x + Math.sin(c.yaw + wob) * 0.03, c.y + 0.02, Z + 0.03, c.open.x * 1.52 + Math.max(0, c.shy.x) * 0.3, c.yaw + wob, 0)
      if (c.key >= 0) { const o = clamp(c.open.x, 0, 1.15), e = ss(0.35, 1, o), hot = PILES.find((p) => p.k === c.key && p.wild), sh = hot ? alarm : 0; put(keys, c.key, c.x - (hot || PILES.some((p) => p.k === c.key) ? 0.24 : 0) + Math.sin(T * 60) * 0.05 * sh, c.y + 0.7 + (0.12 + Math.sin(T * 1.6 + i) * 0.08) * e + sh * 0.25, Z - 0.75 + e * 1.65, Math.sin(T * 1.1 + i) * 0.12, T * (1.3 + sh * 9) + i, Math.sin(T * 45) * 0.14 * sh, Math.max(0.001, 0.5 + 0.8 * e)) }
    })
    alarm = 0; ring.forEach((m) => { m.visible = false })
    PILES.forEach((p, j) => {
      const c = p.cell, open = c.open.x > 0.8, bx = c.x + 0.33, by = c.y + 0.17, bz = Z + 0.68; p.t += dt * (open ? 1 : 0); if (open && p.rush < 0) p.rush += dt * (p.wild ? 1 : 0)
      const wild = p.wild && p.rush >= 0; if (wild) p.rush += dt; const gap = wild ? 0.07 : 1.9 + j * 0.4, count = p.c.filter((q) => q.on && !q.free).length
      if (open && count < (p.wild ? (wild ? MAX : 4) : 9) && (count < p.start || p.t > gap) && !(wild && p.rush > 2.6)) { const q = p.c.find((q) => !q.on); if (q) { Object.assign(q, { on: true, free: false, slot: count, y: count < p.start ? count * 0.09 : count * 0.09 + 1.1, v: 0 }); p.t = 0 } }
      if (wild) { alarm = ss(0, 0.2, p.rush) * (1 - ss(2.4, 2.8, p.rush)); if (p.rush < 0.3) quake = 1
        ring.forEach((m, i) => { const u = (p.rush * 1.25 + i / 3) % 1; m.visible = p.rush < 2.6; m.position.set(c.x - 0.2, c.y + 1.1, Z + 1.0); const k = 0.6 + u * 1.9; m.scale.set(k, k, 1.4 * (1 - u) + 0.01) })
        if (p.rush > 2.6 && !p.spilt) { p.spilt = true; p.c.forEach((q, i) => { if (q.on) { q.free = true; q.p.set(bx, by + q.y, bz); q.w.set((rnd(i + T) - 0.4) * 4, 1 + rnd(i + 5) * 4, 1.5 + rnd(i + 9) * 3) } }) } if (p.rush > 6) { p.rush = -5; p.spilt = false; for (const q of p.c) q.on = q.free = false } }
      p.c.forEach((q, i) => {
        const id = j * MAX + i, o = ss(0.5, 1, c.open.x); if (!q.on) return put(coins, id, 0, -99, 0, 0, 0, 0, 0.001); if (q.free) { q.w.y -= 18 * dt; q.p.addScaledVector(q.w, dt); if (q.p.y < FLOOR + 0.05 && q.w.y < 0) { q.p.y = FLOOR + 0.05; q.w.y *= -0.4; q.w.x *= 0.7; q.w.z *= 0.5 } return put(coins, id, q.p.x, q.p.y, q.p.z, q.w.y * 0.4, 0, q.w.x * 0.3 * (Math.abs(q.w.y) > 0.4 ? 1 : 0)) }
        const goal = q.slot * 0.09; if (q.y > goal) { q.v -= 20 * dt; q.y += q.v * dt; if (q.y < goal) { q.y = goal; q.v = 0 } } put(coins, id, bx + (rnd(i + j * 40) - 0.5) * 0.06 + Math.sin(T * 40 + i) * 0.02 * alarm * (p.wild ? 1 : 0) * q.slot * 0.2, by + q.y, bz, 0, 0, 0, Math.max(0.001, o)); if (c.open.x < 0.3) q.on = false
      })
    })
  }
  const ghost = (T, out) => { const u = T * 0.55 - 0.3, k = KEYS[Math.floor(Math.max(0, u)) % KEYS.length]; if (u < 0) return out.set(-10, 5.5, -20.6); return out.set((k[0] - 4) * PX * 0.85, (Y0 + k[1] * PY + 0.6 - 1.5) * 0.86 + 1.5, -20.6) }
  return world({ stage: st, centre: V(0, 0, -24), plane: -20.6, ghost, step, enter: () => { for (const c of cells) { c.found = false; c.hold = 0 } }, readout: () => { const f = cells.filter((c) => c.found).length; return alarm > 0.3 ? 'one of them is spending fast' : f === KEYS.length ? `all ${f} keys found` : `${f} of ${KEYS.length} keys found` } })
}

// ---------------------------------------------------------------- 4. flowprompt

function flowprompt() {
  const st = stage({ sun: [-9, 9, 5] }), { scene } = st, N = 48, GAP = 0.4, CW = 2.3, CH = 2.9, BASE = FLOOR + 0.35, ZC = -21
  // The menu bar, with one small card among the icons, and a text field hanging from it.
  const bar = new Kit().add(box(60, 0.72, 0.5), 0.16, at(0, 5.95, -26)), icon = (x) => ({ x, y: 5.95, z: -25.72 }); for (let i = 0; i < 3; i++) bar.add(tor(0.09 + i * 0.09, 0.02, 5, 14, 1.7), 9, at(5.2, 5.8, -25.73, 0, 0, 0.72)); bar.add(plate(0.5, 0.26, 0.04, 0.06, 0.035), 9, at(6.3, 5.95, -25.72)).add(box(0.26, 0.14, 0.04), 9, at(6.24, 5.95, -25.72)).add(box(0.03, 0.12, 0.04), 9, at(6.58, 5.95, -25.72))
  for (let i = 0; i < 4; i++) bar.add(rbox(0.5 + rnd(i) * 0.4, 0.09, 0.04, 0.02), 9, at(-7 + i * 1.15, 5.95, -25.72)); bar.add(box(0.05, 1.0, 0.05), 0.1, at(-3.2, 5.1, -25.9)).add(box(0.05, 1.0, 0.05), 0.1, at(3.2, 5.1, -25.9)); scene.add(bar.mesh())
  const chip = new Kit().add(plate(0.62, 0.42, 0.05, 0.08), 9).add(box(0.36, 0.05, 0.03), 0.05, at(-0.04, 0.07, 0.035)).add(box(0.24, 0.05, 0.03), 0.05, at(-0.1, -0.06, 0.035)).mesh(false); chip.position.set(3.9, 5.95, -25.7); scene.add(chip)
  const field = new THREE.Group(); field.position.set(-0.9, 2.95, -25.9); field.add(new Kit().add(plate(9.2, 3.4, 0.3, 0.5), 1.05).add(plate(9.6, 3.8, 0.42, 0.6, 0.24), 0.2).mesh()); scene.add(field)
  const cursor = new Kit().add(box(0.1, 0.62, 0.05), 0.03).mesh(false); field.add(cursor); const words = swarm(new Kit().add(rbox(1, 0.16, 0.05, 0.05), 0.05, at(0.5, 0, 0)).geo(), 3, { cast: false }); field.add(words)
  // The hotkey.
  const keycap = new THREE.Group(); keycap.position.set(6.1, 2.55, -25.6); keycap.rotation.set(0.12, -0.28, 0); const well = new Kit().add(plate(2.7, 2.7, 0.5, 0.45), 0.24, at(0, 0, -0.2)).mesh(), cap = new Kit().add(rbox(2.2, 2.2, 0.7, 0.3, 3), 1.0).add(plate(1.75, 1.75, 0.1, 0.3), 1.05, at(0, 0, 0.34)); for (const x of [-1, 1]) for (const y of [-1, 1]) cap.add(tor(0.17, 0.045, 8, 20, Math.PI * 1.5), 0.05, at(x * 0.36, y * 0.36, 0.42, 0, 0, x > 0 ? (y > 0 ? -Math.PI / 2 : Math.PI) : y > 0 ? 0 : Math.PI / 2)); for (const s of [-1, 1]) cap.add(box(0.09, 0.74, 0.07), 0.05, at(s * 0.19, 0, 0.42)).add(box(0.74, 0.09, 0.07), 0.05, at(0, s * 0.19, 0.42)); const capM = cap.mesh(); keycap.add(well, capM); scene.add(keycap)
  // The tray, and forty-eight cards standing in it.
  const tray = new Kit().add(rbox(50, 1.55, 0.22, 0.06), 0.62, at(0, BASE + 0.45, ZC + 1.7)).add(rbox(50, 1.55, 0.22, 0.06), 0.3, at(0, BASE + 0.45, ZC - 1.6)).add(box(50, 0.2, 3.4), 0.2, at(0, BASE - 0.2, ZC)); for (let i = -4; i <= 4; i++) tray.add(plate(1.9, 0.8, 0.08, 0.1, 0.09), 0.12, at(i * 4.4, BASE + 0.5, ZC + 1.84)).add(box(1.7, 0.6, 0.04), 1, at(i * 4.4, BASE + 0.5, ZC + 1.83)).line(i * 4.4 - 0.55, BASE + 0.5, i * 4.4 + 0.3, BASE + 0.5, ZC + 1.87, 0.07); scene.add(tray.mesh())
  const LINES = 6, look = (i) => ({ n: 3 + (rnd(i + 5) * 3 | 0), len: (k) => 0.75 + rnd(i * 7 + k) * 0.95, tab: i % 4 })
  const decks = Array.from({ length: LINES }, (_, v) => { const L = look(v), k = new Kit().add(box(CW, CH, 0.055), 1.0, at(0, CH / 2, 0)).add(plate(0.52, 0.42, 0.055, 0.08), 0.62, at(-0.8 + L.tab * 0.53, CH + 0.08, 0)); k.line(-0.92, CH - 0.45, -0.92 + L.len(0) * 0.8, CH - 0.45, 0.035, 0.13); for (let j = 1; j <= L.n; j++) k.line(-0.92, CH - 0.55 - j * 0.3, -0.92 + L.len(j), CH - 0.55 - j * 0.3, 0.035, 0.055); const m = swarm(k.geo(), Math.ceil(N / LINES)); scene.add(m); return m })
  const cards = Array.from({ length: N }, (_, i) => ({ x: (i - (N - 1) / 2) * GAP, v: i % LINES, j: i / LINES | 0, lift: new Spring(0, 130, 0.5), turn: new Spring(i < N / 2 ? 1 : -1, 110, 0.5), slide: new Spring(0, 110, 0.6), back: new Spring(1, 120, 0.4) }))
  let sel = -1, over = false, dwell = 0, fly = null, lastSent = -1; const press = new Spring(0, 400, 0.4), thud = new Spring(0, 220, 0.25), wake = new Spring(0, 160, 0.3), from = V(), to = V(), A = V()
  const step = (T, dt, P, vel, aim) => {
    aim(ZC + 0.8, A); over = A.y < 1.4; const i = clamp(Math.round(A.x / GAP + (N - 1) / 2), 0, N - 1); if (i !== sel) { sel = i; dwell = 0 } else if (over && Math.abs(vel.x) < 2.5) dwell += dt; if (!over) dwell = 0
    if (!fly && dwell > 0.55 && sel !== lastSent) { fly = { i: sel, t: 0 }; lastSent = sel; press.v = 26; wake.v = 9 } if (dwell > 5) { lastSent = -1; dwell = 0 }
    cards.forEach((c, i) => {
      const d = i - (A.x / GAP + (N - 1) / 2), near = over ? 1 : 0.35, s = clamp(d * 0.9, -1, 1), mine = i === sel && over, away = fly && fly.i === i
      c.turn.to(mine ? 0 : s || 0.01, dt); c.slide.to(Math.sign(d) * Math.exp(-Math.abs(d) * 0.16) * 0.85 * near * (mine ? 0 : 1), dt); c.lift.to(mine ? 1.55 : Math.exp(-d * d * 0.05) * 0.3 * near, dt); if (!away) c.back.to(1, dt)
      let x = c.x + c.slide.x, y = BASE + c.lift.x, z = ZC + (mine ? 0.55 : 0) * clamp(c.lift.x), ry = -c.turn.x * 1.02 * 1, rx = -0.1 - c.lift.v * 0.012, k = Math.max(0.001, c.back.x)
      if (away) { const u = clamp((fly.t - 0.12) / 0.75), e = u * u * (3 - 2 * u); if (u <= 0) { c.lift.x += dt * 2.2; from.set(x, y, z) } to.set(-0.9, 2.95 - CH * 0.42, -25.6); if (u > 0) { x = lerp(from.x, to.x, e); y = lerp(from.y, to.y, e) + Math.sin(u * 3.14) * 1.5; z = lerp(from.z, to.z, e) + Math.sin(u * 3.14) * 1.2; ry = e * TAU; rx = -Math.sin(u * 3.14) * 0.5; k = lerp(1, 0.84, e) } if (u >= 1) { const q = ss(0.87, 1.05, fly.t); k = 0.84 * (1 - q); y += CH * 0.42 * q; c.back.x = 0; c.back.v = 0; c.lift.x = 0 } if (k < 0.01) k = 0.001 }
      put(decks[c.v], c.j, x, y, z, rx, ry, 0, k)
    })
    if (fly) { const was = fly.t; fly.t += dt; if (was < 0.87 && fly.t >= 0.87) thud.v = -5; if (fly.t > 3.6) fly = null }
    thud.to(0, dt); field.position.z = -25.9 + thud.x * 0.8; field.rotation.x = -thud.x * 0.12; press.to(0, dt); capM.position.z = 0.15 - Math.min(0.42, Math.abs(press.x) * 0.5); wake.to(0, dt); chip.scale.setScalar(1 + Math.abs(wake.x) * 1.2); chip.position.y = 5.95 - Math.abs(wake.x) * 0.3
    // The prompt writes itself into the field, waits, and clears.
    const L = look((fly ? fly.i : 0) % LINES), full = fly ? ss(0.95, 1.5, fly.t) * (1 - ss(3.2, 3.5, fly.t)) : 0; let cx = -4.05, cy = 0.95
    for (let k = 0; k < 3; k++) { const len = (L.len(k) * (k ? 4.2 : 3)) * clamp(full * 3 - k), y = 0.95 - k * 0.8; put(words, k, -4.05, y, len > 0.05 ? 0.2 : -0.5, 0, 0, 0, Math.max(0.001, len), k ? 1 : 1.7, 1); if (len > 0.05) { cx = -4.05 + len + 0.22; cy = y } } cursor.position.set(cx, cy, 0.2); cursor.visible = (T * 1.7) % 1 < 0.6 || (fly && full > 0 && full < 1);
  }
  const ghost = (T, out) => { const u = T / 2.3, k = Math.floor(u); return out.set((rnd(k * 1.7 + 2) - 0.5) * 11, -2.6, -19.8) }
  return world({ stage: st, centre: V(0, 0.5, -24), plane: -19.8, ghost, ghostSpeed: 3, step, readout: () => (fly && fly.t > 0.9 ? `prompt ${fly.i + 1} of ${N}, pasted` : over || fly ? `prompt ${(fly ? fly.i : sel) + 1} of ${N}` : `${N} prompts, one key away`) })
}

// ---------------------------------------------------------------- 5. spotify-cli

function spotifyCli(levels) {
  const st = stage({ sun: [-9, 7, 4], ambient: 0.9, lampPower: 40 }), { scene } = st, COLS = 34, ROWS = 12, GAP = 0.56
  // A terminal the size of a building, with the music standing in front of it.
  const T0 = new Kit().add(rbox(19, 11.2, 0.6, 0.35, 3), 0.1, at(0, 0.55, -31.4)).add(rbox(19.05, 0.95, 0.64, 0.3, 2), 0.72, at(0, 5.72, -31.38)); for (let i = 0; i < 3; i++) T0.add(cyl(0.2, 0.2, 0.1, 20), [0.2, 0.45, 0.95][i], at(-8.8 + i * 0.62, 5.72, -31.02, Math.PI / 2))
  T0.add(rbox(3.2, 0.14, 0.05, 0.04), 0.3, at(0, 5.72, -31.04)).add(rbox(0.5, 5, 0.5), 0.4, at(-7, -3, -31.9)).add(rbox(0.5, 5, 0.5), 0.4, at(7, -3, -31.9)); scene.add(T0.mesh())
  const chalk = ink({ glow: 1.1 }), sign = new Kit().line(-0.32, 0.42, 0.24, 0, 0, 0.17, 1).line(-0.32, -0.42, 0.24, 0, 0, 0.17, 1).mesh(false, chalk), caret = new Kit().add(box(0.5, 0.95, 0.05), 1).mesh(false, chalk), typed = swarm(new Kit().add(rbox(1, 0.2, 0.05, 0.08), 1, at(0.5, 0, 0)).geo(), 12, { cast: false, mat: chalk })
  sign.position.set(-7.9, 4.1, -31.05); scene.add(sign, caret, typed); const CMDS = [[0.9, 0.5, 1.5], [0.9, 1.2], [0.9, 0.7, 0.4, 1.1], [0.9, 2.0]]
  // Bars bend like grass: the push grows with height.
  const push = { uYou: { value: V(0, 0, -20) }, uLag: { value: V(0, 0, -20) } }, head = 'attribute float aH; uniform vec3 uYou, uLag;', bend = `transformed.y *= aH; { vec2 root = instanceMatrix[3].xz, a = root - uYou.xz, b = root - uLag.xz; float up = max(0., transformed.y); up = up * up / (up + 1.2);
    a.y *= .8; b.y *= .8; vec2 k = normalize(a + 1e-4) * exp(-dot(a, a) * .28) * .95 - normalize(b + 1e-4) * exp(-dot(b, b) * .22) * .42; transformed.xz += k * up * .6; transformed.y -= dot(k, k) * up * .22; }`
  const bg = new Kit().add(new THREE.BoxGeometry(0.4, 1, 0.4, 1, 10, 1).translate(0, 0.5, 0), 1).geo(), aH = new THREE.InstancedBufferAttribute(new Float32Array(COLS * ROWS), 1); aH.setUsage(THREE.DynamicDrawUsage); bg.setAttribute('aH', aH)
  const bars = swarm(bg, COLS * ROWS, { each: true, mat: ink({ each: true, vertexHead: head, vertexBody: `${bend}\nvInkP = vec3(position.x, position.y * aH, position.z) + aEach * 5.;`, uniforms: push }) }), deep = new THREE.MeshDepthMaterial(); deep.onBeforeCompile = (s) => { Object.assign(s.uniforms, push); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${head}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${bend}`) }; bars.customDepthMaterial = deep; scene.add(bars)
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const i = r * COLS + c; put(bars, i, (c - (COLS - 1) / 2) * GAP + (r % 2 ? 0.14 : -0.14), FLOOR, -18.7 - r * 0.86); bars.tone(i, [0.98, 0.5, 0.78][(r + (c >> 2)) % 3]) }
  const PAST = 48, past = Array.from({ length: PAST }, () => new Float32Array(COLS)); let head0 = 0, acc = 0, top = 0, tops = new Float32Array(3), loud = 0; const lag = [new Spring(0, 30, 0.22), new Spring(-20, 30, 0.22)], A = V()
  const step = (T, dt, P, vel, aim) => {
    acc += dt; while (acc > 1 / 60) { acc -= 1 / 60; head0 = (head0 + 1) % PAST; const now = past[head0], prev = past[(head0 + PAST - 1) % PAST]; tops.fill(0); loud = 0
      for (let c = 0; c < COLS; c++) { const f = Math.abs(c - (COLS - 1) / 2) / (COLS / 2) * COLS | 0, v = clamp(Number(levels?.(Math.min(COLS - 1, f), COLS)) || 0), rest = 0.1 + 0.05 * Math.sin(T * 1.7 + c * 0.4) + 0.04 * Math.sin(T * 1.1 - c * 0.23); now[c] = Math.max(rest, v, prev[c] - 0.028); loud += v / COLS; tops[Math.min(2, f * 3 / COLS | 0)] += v } }
    if (loud > 0.02) { const m = tops.indexOf(Math.max(...tops)); if (tops[m] > tops[top] * 1.25) top = m }
    for (let r = 0; r < ROWS; r++) { const old = past[(head0 + PAST - r * 3) % PAST], tall = lerp(1.1, 6.8, (r / (ROWS - 1)) ** 0.8); for (let c = 0; c < COLS; c++) aH.array[r * COLS + c] = 0.12 + old[c] * tall } aH.needsUpdate = true
    // The light stands in the field at the depth of the bars it is pointing at.
    aim(lerp(-19.5, -26, clamp((P.y + 4) / 6)), A); push.uYou.value.set(A.x, P.y, A.z); push.uLag.value.set(lag[0].to(A.x, dt), 0, lag[1].to(A.z, dt))
    const cyc = T % 5.5, cmd = CMDS[Math.floor(T / 5.5) % CMDS.length], chars = Math.floor(clamp((cyc - 0.7) / 1.5) * 24); let x = -7.2, left = chars * 0.18; for (let i = 0; i < 12; i++) { const w = i < cmd.length ? clamp(left, 0, cmd[i]) : 0; left -= cmd[i] || 0; put(typed, i, x, 4.1, -31.05, 0, 0, 0, Math.max(0.001, w), w ? 1 : 0.001, 1); if (w > 0) x += w + 0.26 } caret.position.set(x + 0.3, 4.1, -31.05); caret.visible = (T * 1.6) % 1 < 0.55 || (cyc > 0.7 && cyc < 2.2)
  }
  const ghost = (T, out) => out.set(Math.sin(T * 0.7) * 6, -1.8 + Math.sin(T * 1.1), -19.6)
  return world({ stage: st, centre: V(0, 0.3, -24), plane: -19.6, ghost, step, readout: () => (loud > 0.02 ? `loudest right now: ${['the bass', 'the middle', 'the high notes'][top]}` : 'waiting for a command') })
}

// ---------------------------------------------------------------- 6. agent-evolve

function agentEvolve() {
  const st = stage({ sun: [-8, 9, 6.5] }), { scene } = st, G = 8, PX = 1.92, BIG = 1.24, WORDS = { eyes: 'new eyes', neck: 'a new neck', antenna: 'a new antenna', head: 'a new head', mouth: 'a new mouth', ears: 'new ears', body: 'a new body' }, ORDER = ['eyes', 'neck', 'antenna', 'head', 'mouth', 'ears', 'body']
  const rough = (w, h, d, seed, j = 0.07) => { const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.round(x * 50) * 3 + Math.round(y * 50) * 7 + Math.round(z * 50) * 13 + seed; p.setXYZ(i, x + (rnd(k) - 0.5) * j * w, y + (rnd(k + 1) - 0.5) * j * h, z + (rnd(k + 2) - 0.5) * j * d) } const q = g.toNonIndexed(); q.computeVertexNormals(); return q }
  // Every part comes rough and finished. Heads sit with their middle at y = 0.
  const R = {
    body: new Kit().add(rough(1.35, 1.05, 0.9, 1), 0.6, at(0, 0.52, 0)), neck: new Kit().add(rough(0.5, 0.42, 0.5, 2), 0.35, at(0, 1.2, 0)), head: new Kit().add(rough(1.3, 1.2, 1.15, 3, 0.09), 0.85),
    eyes: new Kit().add(rough(0.24, 0.2, 0.16, 4), 0.05, at(-0.3, 0.12, 0.6)).add(rough(0.24, 0.2, 0.16, 5), 0.05, at(0.3, 0.12, 0.6)), mouth: new Kit().add(rough(0.56, 0.12, 0.12, 6), 0.05, at(0, -0.3, 0.6)), ears: new Kit().add(rough(0.2, 0.42, 0.36, 7), 0.45, at(-0.72, 0, 0)).add(rough(0.2, 0.42, 0.36, 8), 0.45, at(0.72, 0, 0)), antenna: new Kit().add(rough(0.13, 0.5, 0.13, 9), 0.3, at(0, 0.82, 0)),
  }
  const spring = Array.from({ length: 40 }, (_, i) => [Math.cos(i * 0.8) * 0.09, 0.6 + i * 0.012, Math.sin(i * 0.8) * 0.09]), dome = rbox(1.36, 1.26, 1.18, 0.5, 4)
  const F = {
    body: new Kit().add(lathe([[0, 0], [0.4, 0], [0.46, 0.08], [0.42, 0.22], [0.6, 0.55], [0.68, 0.8], [0.56, 1.0], [0.3, 1.08], [0, 1.08]], 32), 0.95, at(0, 0, 0, 0, 0, 0, 1, 1, 0.78)).add(tor(0.3, 0.05, 8, 28), 0.2, at(0, 1.06, 0, Math.PI / 2)).add(cyl(0.17, 0.17, 0.08, 20), 0.2, at(0, 0.66, 0.5, Math.PI / 2 - 0.15)).add(sph(0.09, 12, 8), 1.5, at(0, 0.66, 0.53)), neck: new Kit(), head: new Kit().add(dome, 0.98).add(plate(1.02, 0.8, 0.1, 0.3), 0.7, at(0, -0.02, 0.555)),
    eyes: new Kit(), mouth: new Kit().add(tor(0.27, 0.045, 8, 24, 2.3), 0.04, at(0, -0.13, 0.6, 0, 0, Math.PI + 0.42)), ears: new Kit(), antenna: new Kit().add(tube(spring, 0.025, 120, 5), 0.2).add(sph(0.14, 16, 12), 0.95, at(0, 1.18, 0)).add(cyl(0.12, 0.16, 0.1, 16), 0.3, at(0, 0.62, 0)),
  }
  for (let i = 0; i < 4; i++) F.neck.add(tor(0.21 + (i % 2) * 0.03, 0.06, 8, 24), i % 2 ? 0.75 : 0.35, at(0, 1.07 + i * 0.095, 0, Math.PI / 2)); for (const s of [-1, 1]) { F.eyes.add(sph(0.19, 20, 14), 1.25, at(s * 0.3, 0.12, 0.58, 0, 0, 0, 1, 1, 0.45)).add(tor(0.19, 0.03, 8, 24), 0.05, at(s * 0.3, 0.12, 0.6)).add(sph(0.1, 14, 10), 0.03, at(s * 0.28, 0.12, 0.65, 0, 0, 0, 1, 1, 0.4)).add(sph(0.032, 8, 6), 6, at(s * 0.28 + 0.04, 0.17, 0.69)); F.ears.add(cyl(0.3, 0.33, 0.13, 24), 0.4, at(s * 0.71, 0, 0, 0, 0, Math.PI / 2)).add(cyl(0.19, 0.19, 0.1, 20), 0.95, at(s * 0.8, 0, 0, 0, 0, Math.PI / 2)) }
  const geo = {}; for (const k in R) geo[k] = [R[k].geo(), F[k].geo()]
  const top = (i) => FLOOR + 0.5 + i * 0.7, team = Array.from({ length: G }, (_, i) => {
    const g = new THREE.Group(), h = top(i) - FLOOR + 0.02, block = new Kit().add(rbox(PX - 0.06, h, 4.2, 0.05), 0.86, at(0, -h / 2, -1.1)).add(rbox(PX - 0.02, 0.16, 4.3, 0.05), 0.95, at(0, -0.08, -1.1)); for (let k = 0; k <= i; k++) block.add(box(0.05, 0.26, 0.04), 0.05, at((k - i / 2) * 0.13, -0.46, 1.01)); g.position.set((i - (G - 1) / 2) * PX, top(i), -25); g.add(block.mesh())
    const bot = new THREE.Group(), head = new THREE.Group(), parts = {}; head.position.y = 2.02; bot.add(head); g.add(bot); for (const k in geo) { const fine = ORDER.indexOf(k) < i, m = new THREE.Mesh(geo[k][fine ? 1 : 0], INK()); m.castShadow = m.receiveShadow = true; (k === 'body' || k === 'neck' ? bot : head).add(m); parts[k] = m } scene.add(g)
    return { g, bot, head, parts, i, new: ORDER[i - 1], out: new Spring(0, 70, 0.5), hop: new Spring(0, 130, 0.3), pop: new Spring(1, 160, 0.22), rx: 0, ry: 0 }
  })
  // The bubble it thinks in, and the pen ring round the one part that changed.
  const bubble = new THREE.Group(), skin = new Kit().add(plate(2.3, 1.15, 0.16, 0.5), 1.05).add(plate(2.46, 1.31, 0.12, 0.56), 0.05, at(0, 0, -0.06)).add(new THREE.ConeGeometry(0.2, 0.5, 3), 0.05, at(-0.5, -0.74, -0.04, 0, 0.5, 2.7)).mesh(false); bubble.add(skin); const dots = [0, 1, 2].map((i) => { const m = new Kit().add(sph(0.15, 14, 10), 0.05).mesh(false); m.position.set((i - 1) * 0.5, 0, 0.16); bubble.add(m); return m }), halo = new Kit().add(tor(1, 0.035, 6, 56, TAU * 0.96), 0.02).add(tor(1.05, 0.028, 6, 40, 2.2), 0.02, at(0.02, 0, 0, 0, 0, 1)).mesh(false); scene.add(bubble, halo)
  const RING = { eyes: [0.62, 0.12, 0.8], mouth: [0.52, -0.28, 0.8], antenna: [0.55, 0.9, 0.3], head: [0.98, 0, 0.8], ears: [1.02, 0, 0.5], neck: [0.55, -0.72, 0.7], body: [0.95, -1.45, 0.9] }
  let sel = -1, since = 0; const talk = new Spring(0, 150, 0.35), A = V(), H = V(), draw = new Spring(0, 90, 0.4)
  const step = (T, dt, P, vel, aim) => {
    aim(-23.4, A); const i = clamp(Math.round(A.x / PX + (G - 1) / 2 + (sel >= 0 ? clamp(sel - (A.x / PX + (G - 1) / 2), -1, 1) * 0.12 : 0)), 0, G - 1); since += dt; if (i !== sel) { sel = i; since = 0; team[i].hop.v = 5; talk.x = 0; draw.x = 0; draw.v = 0 }
    for (const b of team) {
      const on = b.i === sel; b.out.to(on ? 1 : 0, dt); b.hop.to(0, dt); b.g.position.z = -25 + b.out.x * 2.1; b.bot.position.y = Math.abs(b.hop.x) * 1.4 + Math.sin(T * 2 + b.i * 0.8) * 0.02; const sq = 1 - b.out.v * 0.018; b.bot.scale.set(2 - sq, sq, 2 - sq).multiplyScalar(BIG * (1 + b.out.x * 0.08)); b.bot.rotation.y = clamp((A.x - b.g.position.x) * 0.05, -0.3, 0.3) * (1 - b.out.x)
      b.head.getWorldPosition(H); const ty = on ? Math.sin(T * 1.3) * 0.14 + clamp((P.x - H.x) * 0.3, -0.5, 0.5) : clamp(Math.atan2(P.x - H.x, 4), -0.9, 0.9), tx = clamp((H.y - P.y) * 0.13, -0.35, 0.35); b.ry = damp(b.ry, ty, 7 - Math.abs(b.i - sel) * 0.5, dt); b.rx = damp(b.rx, tx, 6, dt); b.head.rotation.set(b.rx, b.ry, on ? Math.sin(T * 1.9) * 0.04 : 0)
      if (on && since > 0.32 && since - dt <= 0.32 && b.new) b.pop.v = 7; b.pop.to(1, dt); if (b.new) { const m = b.parts[b.new], k = b.pop.x; m.scale.setScalar(k); if (b.new === 'neck') m.position.y = 1.2 * (1 - k); if (b.new === 'eyes' || b.new === 'mouth') m.position.z = 0.6 * (1 - k) }
      b.parts.eyes.scale.y = b.parts.eyes.scale.x * (Math.abs((T * 0.31 + b.i * 0.37) % 1 - 0.5) < 0.012 ? 0.12 : 1)
    }
    const b = team[sel]; b.head.getWorldPosition(H); talk.to(since > 0.25 ? 1 : 0, dt); const side = -1; { const k = clamp(talk.x, 0, 1.2); bubble.position.set(H.x + side * (0.9 + 1.1 * k), H.y + 0.9 + 1.05 * k, H.z + 0.5) }; bubble.scale.setScalar(Math.max(0.001, talk.x)); skin.scale.x = side; dots.forEach((d, i) => { d.position.y = Math.max(0, Math.sin(T * 6 - i * 0.9)) * 0.2 - 0.04 })
    const r = b.new && RING[b.new]; draw.to(r && since > 0.45 ? 1 : 0, dt); halo.visible = !!r && draw.x > 0.01; if (r) { halo.position.set(H.x + Math.sin(b.ry) * r[2] * 0.9, H.y + r[1] * 1.34, H.z + r[2]); halo.position.lerp(aim.eye, 0.045); halo.scale.set(r[0] * (2 - draw.x) * 1.34, r[0] * (2 - draw.x) * 1.25 * (b.new === 'eyes' || b.new === 'mouth' ? 0.62 : 1), 1); halo.rotation.z = (1 - draw.x) * 2 + Math.floor(T * 5) % 3 * 0.03 }
  }
  const ghost = (T, out) => { const u = T * 0.45, k = Math.floor(u) % 14, i = k < 8 ? k : 14 - k; return out.set((i - 3.5) * PX * 0.88, top(i) * 0.7 + 1.4, -21) }
  return world({ stage: st, centre: V(0, 0, -24), plane: -21, ghost, ghostSpeed: 4, step, readout: () => `version ${sel + 1} of ${G}: ${sel > 0 ? WORDS[team[sel].new] : 'where it started'}` })
}

// ---------------------------------------------------------------- 7. no-heat

function noHeat() {
  const st = stage({ sky: 0xb2b2b2, sun: [-9, 10, 7], power: 1.6, ambient: 1.0, fill: 0.2, floor: 1.3, lampPower: 30, lampSize: 2.8 }), { scene } = st, C = 8, R = 5, PX = 1.66, PY = 1.86, Z = -24, W = C * PX + 0.5, BASE = 1.95, Y0 = FLOOR + BASE, WW = 0.98, WH = 1.42, X = (c) => (c - (C - 1) / 2) * PX, Y = (r) => Y0 + r * PY + PY / 2, TOP = Y0 + R * PY
  // The wall is built round its windows, so they sit back in it.
  const wall = new Kit().add(box(W, BASE + (PY - WH) / 2, 1), 0.55, at(0, FLOOR + (BASE + (PY - WH) / 2) / 2, Z - 0.5)).add(box(W, 0.2, 1.2), 0.6, at(0, Y0 + 0.02, Z - 0.42)); for (let c = 0; c <= C; c++) { const edge = c === 0 || c === C, w = edge ? (PX - WW) / 2 + 0.25 : PX - WW, x = c === 0 ? -W / 2 + w / 2 : c === C ? W / 2 - w / 2 : (c - C / 2) * PX; wall.add(box(w, R * PY, 1), 0.66, at(x, Y0 + R * PY / 2, Z - 0.5)) }
  for (let r = 0; r <= R; r++) wall.add(box(W, r === 0 || r === R ? (PY - WH) / 2 : PY - WH, 0.98), 0.66, at(0, r === 0 ? Y0 + (PY - WH) / 4 : r === R ? TOP - (PY - WH) / 4 : Y0 + r * PY, Z - 0.51)); wall.add(box(W, R * PY, 0.1), 0.02, at(0, Y0 + R * PY / 2, Z - 1.2))
  // Cornice, with brackets and a cap of snow.
  wall.add(box(W + 0.3, 0.45, 1.3), 0.7, at(0, TOP + 0.22, Z - 0.4)).add(box(W + 0.7, 0.22, 1.7), 0.9, at(0, TOP + 0.92, Z - 0.3)).add(box(W + 0.4, 0.4, 1.35), 0.6, at(0, TOP + 0.64, Z - 0.4)); for (let i = 0; i < 17; i++) wall.add(rbox(0.2, 0.55, 0.5, 0.06), 0.95, at((i - 8) * (W / 16.6), TOP + 0.55, Z + 0.35)); wall.add(rbox(W + 0.7, 0.3, 1.6, 0.14, 2), 1.3, at(0, TOP + 1.14, Z - 0.32))
  // Stoop and door.
  const DX = X(0) + PX / 2; wall.add(rbox(1.0, 1.5, 0.2, 0.05), 0.14, at(DX, FLOOR + 1.0, Z + 0.06)).add(plate(1.36, 1.66, 0.3, 0.08, 0.17), 0.95, at(DX, FLOOR + 1.02, Z + 0.12)).add(plate(0.6, 0.62, 0.05, 0.06, 0.05), 0.5, at(DX, FLOOR + 1.36, Z + 0.17)).add(sph(0.05, 8, 6), 1.2, at(DX + 0.36, FLOOR + 0.95, Z + 0.2)); for (let i = 0; i < 2; i++) wall.add(box(2.0, 0.13, 1.4 - i * 0.55), 0.85, at(DX, FLOOR + 0.06 + i * 0.13, Z + 0.7 - i * 0.27)).add(rbox(2.04, 0.07, 0.5, 0.03), 1.3, at(DX, FLOOR + 0.15 + i * 0.13, Z + 1.15 - i * 0.55)); scene.add(wall.mesh())
  const brick = swarm(new Kit().add(box(0.34, 0.12, 0.06), 0.9).geo(), 260, { cast: false }); for (let i = 0; i < 260; i++) { const x = (rnd(i) - 0.5) * (W - 0.5), y = FLOOR + 0.4 + rnd(i + 400) * (TOP - FLOOR - 0.6), c = Math.abs(((x / PX + 40) % 1) - 0.5), f = Math.abs((((y - Y0) / PY + 40) % 1) - 0.5), clear = c > WW / PX / 2 + 0.13 || f > WH / PY / 2 + 0.1; put(brick, i, clear ? x : (Math.round(x / PX)) * PX + (rnd(i + 9) - 0.5) * 0.2, Math.round(y / 0.17) * 0.17, Z + 0.01) } scene.add(brick)
  // Forty windows: sash, sill, lintel. They take on a little of the glow inside.
  const warm = new Float32Array(C * R), aWarm = new THREE.InstancedBufferAttribute(warm, 1); aWarm.setUsage(THREE.DynamicDrawUsage)
  const sash = new Kit().add(plate(WW, WH, 0.12, 0.02, 0.07), 0.95, at(0, 0, -0.3)).add(box(WW, 0.08, 0.14), 0.95, at(0, 0.02, -0.28)).add(rbox(WW + 0.36, 0.17, 0.5, 0.04), 1.0, at(0, -WH / 2 - 0.05, 0.08)).add(rbox(WW + 0.3, 0.2, 0.3, 0.04), 1.0, at(0, WH / 2 + 0.12, 0.02)).add(rbox(WW + 0.3, 0.13, 0.42, 0.06, 2), 1.5, at(0, -WH / 2 + 0.08, 0.1)).geo(); sash.setAttribute('aWarm', aWarm)
  const LC = new THREE.Color(LAMP), sashes = swarm(sash, C * R, { mat: ink({ vertexHead: 'attribute float aWarm; varying float vWarm; varying float vLow;', vertexBody: 'vWarm = aWarm; vLow = position.y;', fragmentHead: 'varying float vWarm; varying float vLow; uniform vec3 uLamp;', fragmentBody: 'outgoingLight += uLamp * vWarm * vWarm * (vLow < -.3 ? .95 : .35); inkLight = dot(outgoingLight, vec3(.299, .587, .114));', uniforms: { uLamp: { value: LC } } }) })
  // The glass. Frost melts from the middle, and somebody is standing there.
  const glass = new THREE.PlaneGeometry(WW - 0.1, WH - 0.1); glass.setAttribute('aWarm', aWarm); glass.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(C * R).map((_, i) => i), 1)); const uT = { value: 0 }
  const panes = new THREE.InstancedMesh(glass, new THREE.ShaderMaterial({ uniforms: { ...inkU, uT, uLamp: { value: LC } }, vertexShader: 'attribute float aWarm, aSeed; varying float vW, vS; varying vec2 v; void main(){ vW = aWarm; vS = aSeed; v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: `${INK_GLSL}
varying float vW, vS; varying vec2 v; uniform float uT; uniform vec3 uLamp;
float cap(vec2 p, vec2 a, vec2 b, float r){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }
float fuse(float a, float b, float k){ float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
float body(vec2 p, float s){ float d = length((p - vec2(0., .02)) * vec2(1.06, .88)) - .11; d = fuse(d, cap(p, vec2(0., -.1), vec2(0., -.22), .045), .04); d = fuse(d, cap(p, vec2(-.11, -.29), vec2(.11, -.29), .085), .07); d = fuse(d, cap(p, vec2(-.165, -.33), vec2(-.2, -.6), .055), .03); d = fuse(d, cap(p, vec2(.165, -.33), vec2(.2, -.6), .055), .03); return min(d, max(abs(p.x) - .15, p.y + .3)) * s; }
float cat(vec2 p){ float d = length((p - vec2(0., -.44)) * vec2(1.05, 1.)) - .1; d = min(d, cap(p, vec2(-.07, -.38), vec2(-.075, -.32), .025)); d = min(d, cap(p, vec2(.07, -.38), vec2(.075, -.32), .025)); d = min(d, cap(p, vec2(0., -.58), vec2(0., -.7), .13)); return min(d, cap(p, vec2(.12, -.66), vec2(.27 + .03 * sin(uT * 2.), -.5 + .03 * cos(uT * 2.)), .025)); }
void main(){
  float kind = mod(vS * 5. + floor(vS / 8.) * 3., 7.), w = clamp(vW, 0., 1.), rise = (1. - smoothstep(.25, .75, w)) * .75; vec2 p = v; p.y -= -.7; p /= kind > 1.5 && kind < 2.5 ? 1.5 : 1.22; p.y -= kind > 1.5 && kind < 2.5 ? .7 : .81; p += vec2((h3(vec3(vS, 1., 2.)) - .5) * .14 + .02 * sin(uT * .9 + vS), rise);
  float d; if (kind < .5) { d = body(p + vec2(.06, 0.), 1.); float a = .35 * sin(uT * 7. + vS) - .2; vec2 e = vec2(.29, -.2); d = fuse(fuse(d, cap(p, vec2(.13, -.3), e, .05), .04), cap(p, e, e + .2 * vec2(sin(a) - .1, cos(a)), .042), .03); d = fuse(d, length(p - e - .25 * vec2(sin(a) - .1, cos(a))) - .05, .02); }
  else if (kind < 1.5) { d = min(body(p + vec2(.12, -.05), 1.), body((p - vec2(.19, -.22)) * 1.35, .75)); } else if (kind < 2.5) d = cat(p); else if (kind < 3.5) { d = min(body(p, 1.), length(p - vec2(0., .17)) - .055); }
  else if (kind < 4.5) d = min(body(p + vec2(.16, -.03), 1.), body((p - vec2(.17, .03)) * 1.05, .95)); else if (kind < 5.5) d = min(body(p + vec2(.1, .0), 1.), cat(p * 1.1 - vec2(.27, -.04))); else { d = body(p, 1.); d = min(d, cap(p, vec2(.16, -.34), vec2(.05, -.2), .05)); d = min(d, max(abs(p.x - .03) - .055, abs(p.y + .17) - .05)); }
  // Fern frost: how long each spot holds out.
  float n = n3(vec3(v * 5., vS)) * .5 + n3(vec3(v * 13., vS + 4.)) * .3 + n3(vec3(v * 34., vS)) * .2, edge = length(v / vec2(.44, .66)) * .72 + (n - .5) * .75, ice = smoothstep(-.03, .05, edge + .12 - w * 1.35), rim = smoothstep(.1, .0, abs(edge + .1 - w * 1.35)) * step(.02, w);
  float fern = smoothstep(.52, .6, n3(vec3(v * vec2(26., 9.) + n * 6., vS))) * smoothstep(.35, 1.1, edge + .25), grey = .13 + .3 * fern + .16 * n;
  vec3 room = uLamp * mix(.62, 1.25, smoothstep(.75, -.2, length(v - vec2(0., .3)))) * smoothstep(.05, .55, w); float cloth = step(.36 + .03 * sin(v.y * 9. + vS), abs(v.x)); room *= 1. - .45 * cloth; room *= 1. - .3 * inkHatch(vec3(v * 1., vS), vec3(.3, 1., 0.), .22, 2.); room = mix(vec3(.004), room, smoothstep(-.004, .008, d));
  vec3 col = mix(room, vec3(pow(grey, 1.9)) * mix(vec3(1.), uLamp * 1.6, w * .8), ice); col = mix(col, vec3(.75) * mix(vec3(1.), uLamp, .5), rim * .7 * (1. - smoothstep(.75, 1., w)));
  gl_FragColor = vec4(col, 1.);
}` }), C * R); panes.frustumCulled = false; scene.add(sashes, panes)
  for (let i = 0; i < C * R; i++) { const c = i % C, r = i / C | 0; put(sashes, i, X(c), Y(r), Z); put(panes, i, X(c), Y(r), Z - 0.33) }
  // The fire escape down the middle.
  const fe = new Kit(), FX = 0, FW = 4.5, FZ = Z + 1.35, tone = 0.09, bars = (x, y, z, w, h, d, t = tone) => fe.add(box(w, h, d), t, at(x, y, z))
  for (let r = 1; r < R; r++) { const y = Y(r) - WH / 2 - 0.32; bars(FX, y, FZ - 0.62, FW, 0.07, 1.25); for (const s of [0, 1]) bars(FX, y + 0.38 + s * 0.42, FZ, FW, 0.05, 0.05); for (let i = 0; i <= 18; i++) bars(FX + (i / 18 - 0.5) * FW, y + 0.4, FZ, i % 6 ? 0.03 : 0.07, 0.82, 0.03); for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) bars(FX + s * FW / 2, y + 0.4, FZ - i * 0.35, 0.035, 0.82, 0.035); bars(FX + s * FW / 2, y + 0.8, FZ - 0.6, 0.05, 0.05, 1.2); fe.add(box(0.06, 1.35, 0.06), tone, at(FX + s * (FW / 2 - 0.2), y - 0.45, FZ - 0.7, -0.95)) }
    fe.add(rbox(FW - 0.1, 0.11, 1.05, 0.05), 1.4, at(FX, y + 0.09, FZ - 0.6)); fe.add(rbox(FW, 0.06, 0.09, 0.03), 1.4, at(FX, y + 0.85, FZ))
    if (r > 1) { const d = r % 2 ? 1 : -1, x1 = d * 1.7, x2 = -d * 0.9, yb = y - PY; for (const z of [-0.12, -0.52]) { const L = Math.hypot(x2 - x1, PY); fe.add(box(L, 0.09, 0.04), tone, at(FX + (x1 + x2) / 2, yb + PY / 2 + 0.05, FZ + z, 0, 0, Math.atan2(PY, x2 - x1))) } for (let i = 1; i < 9; i++) bars(FX + lerp(x1, x2, i / 9), yb + 0.05 + PY * i / 9, FZ - 0.32, 0.2, 0.035, 0.42) } }
  { const y = Y(1) - WH / 2 - 0.32; for (const s of [-0.22, 0.22]) bars(1.5 + s, y - 1.0, FZ - 0.1, 0.05, 2.2, 0.05); for (let i = 0; i < 6; i++) bars(1.5, y - 0.15 - i * 0.34, FZ - 0.1, 0.44, 0.04, 0.04) } scene.add(fe.mesh())
  // Neighbours to either side, a bare tree, drifts, and the snow itself.
  const rest = new Kit().add(box(12, 9.5, 6), 0.42, at(-W / 2 - 6.1, FLOOR + 4.75, Z - 4)).add(rbox(12.2, 0.3, 6.2, 0.14), 1.3, at(-W / 2 - 6.1, FLOOR + 9.6, Z - 4)).add(box(12, 13.5, 6), 0.42, at(W / 2 + 6.1, FLOOR + 6.75, Z - 4)); for (let i = 0; i < 24; i++) rest.add(box(0.8, 1.2, 0.1), 0.03, at((i % 2 ? 1 : -1) * (W / 2 + 1.1 + (i % 6 >> 1) * 1.6), FLOOR + 2 + (i / 6 | 0) * 2, Z - 1)); for (let i = 0; i < 9; i++) rest.add(sph(1, 16, 8), 1.05, at((rnd(i) - 0.5) * 22, FLOOR - 0.1, Z + 0.9 + rnd(i + 20) * 1.4, 0, 0, 0, 1.4 + rnd(i + 5) * 1.6, 0.28 + rnd(i + 8) * 0.3, 0.8))
  const limb = (x, y, z, a, len, r, d) => { const x2 = x + Math.sin(a) * len, y2 = y + Math.cos(a) * len; rest.add(cyl(r * 0.62, r, len, 7, true), 0.07, at((x + x2) / 2, (y + y2) / 2, z, 0, 0, -a)); if (d) for (let i = 0; i < 2 + (d > 2 ? 1 : 0); i++) limb(x2, y2, z + (rnd(x * 9 + i) - 0.5) * 0.3, a + (i - 0.5 - (d > 2 ? 0.5 : 0)) * 0.75 + (rnd(x2 * 7 + i) - 0.5) * 0.4, len * (0.68 + rnd(y2 + i) * 0.15), r * 0.6, d - 1) }; limb(6.7, FLOOR, -20.6, -0.06, 2.1, 0.17, 4); scene.add(rest.mesh())
  const SN = 700, sp = new Float32Array(SN * 3); for (let i = 0; i < SN; i++) sp.set([(rnd(i) - 0.5) * 30, rnd(i + 0.3) * 18, -9 - rnd(i + 0.7) * 17], i * 3); const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); const snow = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT, uPx: inkU.uSpacing }, vertexShader: 'uniform float uT, uPx; void main(){ vec3 p = position; p.y = mod(p.y - uT * (.8 + fract(p.x * 7.) * .7), 18.) - 5.5; p.x += sin(uT * .7 + position.y * 3.) * .5; vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(uPx * 9. / -m.z * (1. + fract(position.x * 3.)), 1.6, 9.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(vec3(.9), smoothstep(.5, .3, length(gl_PointCoord - .5))); }' })); snow.frustumCulled = false; scene.add(snow)
  const A = V(), WHITE = new THREE.Color(0.85, 0.85, 0.85); let count = 0
  const step = (T, dt, P, vel, aim, live) => { uT.value = T; aim(Z - 0.2, A); count = 0; LC.set(LAMP).lerp(WHITE, 0.94 * (1 - live)); // the colour comes in with you
    for (let i = 0; i < C * R; i++) { const d = Math.hypot(A.x - X(i % C), A.y - Y(i / C | 0)), heat = ss(2.15, 0.6, d); warm[i] = heat > 0.02 && warm[i] < heat ? Math.min(heat, warm[i] + dt * 1.9 * (0.4 + heat)) : Math.max(0, warm[i] - dt / 15); if (warm[i] > 0.45) count++ } aWarm.needsUpdate = true }
  const ghost = (T, out) => out.set(Math.sin(T * 0.5) * 4.4, 0.6 + Math.sin(T * 0.83 + 1) * 2.8, -21.2)
  return world({ stage: st, dark: true, centre: V(0, 0.7, -24), plane: -21.4, ghost, step, readout: () => `${count} of ${C * R} homes warm` })
}

// ---------------------------------------------------------------- 8. christmas-map

/** Stands in until the real one arrives: an island of blocks under glass. 2.6 across the middle, like the real one. */
function plainGlobe() {
  const g = new THREE.Group(), k = new Kit().add(lathe([[0, -0.72], [2.2, -0.72], [2.5, -0.74]], 48), 1.1, at(0, 0, 0));
  for (let i = 0; i < 260; i++) { const u = rnd(i), v = rnd(i + 300) - 0.5, along = (u - 0.5) * 3.7, w = 0.62 * Math.sqrt(1 - (u * 2 - 1) ** 4), tall = 0.1 + 0.75 * Math.exp(-((u - 0.55) ** 2) * 60) * rnd(i + 5) + 0.8 * Math.exp(-((u - 0.12) ** 2) * 160) * rnd(i + 7) + rnd(i + 11) * 0.12; if (u > 0.64 && u < 0.82 && Math.abs(v) < 0.16) continue; k.add(box(0.1, tall, 0.13), 0.45 + rnd(i + 2) * 0.5, at(along * 0.93 + v * w * 0.6, -0.86 + tall / 2, -along * 0.32 + v * w * 1.9, 0, 0.34)) }
  g.add(k.mesh()); return g
}
function christmasMap(globe) {
  const st = stage({ sun: [-10, 8, 4.5], lampPower: 46 }), { scene } = st; let given = null; try { given = globe?.() } catch (e) { console.warn('worlds: the globe would not build, using the plain one', e) }
  const inner = given || plainGlobe(); let R = 2.6, cy = 0, ground = -0.7, cut = Math.PI, foot = 9; if (given) { ground = 0.04; cut = Math.PI * 0.6; inner.traverse((o) => { if (o.geometry?.type === 'SphereGeometry' && o.material.transparent) { R = o.geometry.parameters.radius; cy = o.position.y; cut = o.geometry.parameters.thetaLength } if (o.geometry?.type === 'LatheGeometry') { o.geometry.computeBoundingBox(); foot = Math.min(foot, o.geometry.boundingBox.min.y + o.position.y) } }) }
  const based = foot < 0, S = based ? 9.2 / (cy + R - foot) : 1.95, UPY = based ? FLOOR - foot * S : 0.55, // the city packs its corners into numbers, so its bounding box means nothing: measure the wood and the glass
    shaker = new THREE.Group(), body = new THREE.Group(); shaker.scale.setScalar(S); shaker.add(inner); body.add(shaker); body.position.set(0, FLOOR, -24); shaker.position.y = UPY - FLOOR; scene.add(body)
  if (inner.userData.uniforms?.uWarmR) inner.userData.uniforms.uWarmR.value = 2900 // under a light this close, the whole island should warm
  // Night inside the glass, so the snow shows.
  const night = new THREE.Mesh(new THREE.SphereGeometry(R * 0.985, 48, 32, 0, TAU, 0, cut), inkMaterial({ tone: 0.3, side: THREE.BackSide, dir: [0.3, 1, 0.2] })); night.position.y = cy; night.renderOrder = -1; shaker.add(night)
  if (!based) shaker.add(new Kit().add(lathe([[0, -2.95], [2.15, -2.95], [2.2, -2.8], [2.05, -2.62], [1.9, -2.5], [1.86, -2.2], [1.98, -2.1], [1.9, -1.95], [1.7, -1.92]], 56), 0.6).add(tor(1.97, 0.05, 8, 56), 0.85, at(0, -2.3, 0, Math.PI / 2)).add(rbox(1.5, 0.3, 0.1, 0.05), 0.95, at(0, -2.32, 1.9, -0.05)).line(-0.5, -2.32, 0.5, -2.32, 1.97, 0.05).mesh())
  const shine = new THREE.Group(), white = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }); if (!given) for (const [a, l, r] of [[2.05, 0.75, R * 0.885], [2.95, 0.16, R * 0.885], [5.6, 0.4, R * 0.905]]) { const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.07, r, 24, 1, a, l), white); m.renderOrder = 6; shine.add(m) } if (!given) shine.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.022, 6, 96), new THREE.MeshBasicMaterial({ color: 0x050505 }))); shine.position.y = cy; shaker.add(shine)
  // Presents on the table, far bigger than the city.
  const gift = (x, z, w, h, d, ry, tone) => { const k = new Kit().add(rbox(w, h, d, 0.08), tone, at(0, h / 2, 0)).add(rbox(w + 0.12, h * 0.16, d + 0.12, 0.05), tone * 1.2, at(0, h * 0.94, 0)).add(box(w * 0.14, h * 1.03 + 0.03, d + 0.15), 1.1, at(0, h * 0.52, 0)).add(box(w + 0.15, h * 1.03 + 0.03, d * 0.14), 1.1, at(0, h * 0.52, 0)); for (const s of [-1, 1]) k.add(tor(w * 0.17, 0.07, 8, 20), 1.1, at(s * w * 0.16, h * 1.13, 0, 0, 0.5 * s, s * 0.5, 1.2, 0.75, 1)); const m = k.mesh(); m.position.set(x, FLOOR, z); m.rotation.y = ry; scene.add(m) }
  gift(-8.8, -29.5, 4.2, 3.6, 4, 0.35, 0.6); gift(9.4, -30.5, 5, 5.4, 4.4, -0.3, 0.8); gift(7.2, -25.2, 2.5, 1.7, 2.4, 0.5, 0.45); const cane = new Kit().add(tube([[0, 0, 0], [0, 2.6, 0], [0, 4.4, 0], [0.35, 5.3, 0], [1.15, 5.6, 0], [1.85, 5.1, 0], [2, 4.3, 0]], 0.3, 60, 12), 1.1); const cv = cane.mesh(true, ink({ fragmentBody: 'inkToneV *= step(.0, sin(vInkP.y * 5.5 + vInkP.x * 4.)) * .85 + .15;' })); cv.position.set(-8.2, FLOOR + 0.3, -23.4); cv.rotation.set(-1.45, 0.2, 0.5); scene.add(cv)
  // The snow in the water: it swirls, slows, sinks and settles.
  const N = 1500, pos = new Float32Array(N * 3), vel3 = new Float32Array(N * 3), size = new Float32Array(N); for (let i = 0; i < N; i++) { const a = rnd(i) * TAU, r = Math.sqrt(rnd(i + 0.5)) * 2.25; pos.set([Math.cos(a) * r, ground + rnd(i + 0.2) * 0.12, Math.sin(a) * r], i * 3); size[i] = 0.6 + rnd(i + 0.9) }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); pg.setAttribute('s', new THREE.BufferAttribute(size, 1)); const flakes = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uPx: inkU.uSpacing }, vertexShader: 'attribute float s; uniform float uPx; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(uPx * 15. * s / -m.z, 1.5, 12.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(vec3(.93), smoothstep(.5, .34, length(gl_PointCoord - .5))); }' })); flakes.frustumCulled = false; flakes.renderOrder = 4; shaker.add(flakes)
  let stir = 0.6, spin = 0, seen = 0; const tilt = [new Spring(0, 90, 0.16), new Spring(0, 90, 0.16), new Spring(0, 120, 0.2)], old = V()
  const step = (T, dt, P, vel, aim, live) => {
    const speed = Math.min(40, vel.length()), jerk = _p.copy(vel).sub(old).length(); old.copy(vel); const kick = ss(7, 26, speed) * Math.min(1, jerk * 0.4 + 0.25); stir = clamp(stir + kick * dt * 4.5 - dt * 0.13 * (0.25 + stir)); spin = damp(spin, clamp(vel.x * 0.12, -3, 3) * (kick > 0 ? 1 : 0.2), 1.6, dt)
    tilt[0].v += clamp(vel.x, -30, 30) * kick * dt * 1.9; tilt[1].v += clamp(vel.y, -30, 30) * kick * dt * 1.5; tilt[2].v += kick * dt * 16; body.rotation.z = -Math.tanh(tilt[0].to(0, dt) * 0.8) * 0.3; body.rotation.x = -Math.tanh(tilt[1].to(0, dt) * 0.6) * 0.16; body.position.x = Math.tanh(tilt[0].x * 0.8) * 1.3; body.position.y = FLOOR + Math.abs(tilt[2].to(0, dt)) * 0.8 + Math.abs(Math.sin(body.rotation.z)) * 4.6; shine.rotation.z = -body.rotation.z * 0.7
    const LIM = (R * 0.92) ** 2, flow = stir * stir * 3.4 + 0.02, sw = spin * (0.3 + stir);
    for (let i = 0; i < N; i++) {
      const j = i * 3, x = pos[j], y = pos[j + 1], z = pos[j + 2], yc = y - cy, r2 = x * x + yc * yc + z * z, low = y < ground + 0.08, calm = low && stir < 0.32 + rnd(i) * 0.25 ? 0 : 1, e = i * 0.37
      const ax = (Math.sin(y * 2.3 + T * 1.7 + e) + Math.cos(z * 1.9 - T * 1.1)) * flow - z * sw, ay = (Math.sin(x * 2.1 - T * 1.4) * Math.cos(z * 1.7 + T + e)) * flow * 1.3 - 0.26 - rnd(i + 3) * 0.2 + (low ? stir * 3 : 0), az = (Math.cos(x * 2.2 + T * 1.3) + Math.sin(y * 1.8 - T * 1.6 + e)) * flow + x * sw, k = 1 - Math.exp(-3 * dt)
      vel3[j] += (ax * calm - vel3[j]) * k; vel3[j + 1] += (ay * calm - vel3[j + 1]) * k; vel3[j + 2] += (az * calm - vel3[j + 2]) * k; pos[j] = x + vel3[j] * dt; pos[j + 1] = y + vel3[j + 1] * dt; pos[j + 2] = z + vel3[j + 2] * dt
      if (r2 > LIM) { const q = Math.sqrt(LIM / r2); pos[j] *= q; pos[j + 1] = cy + (pos[j + 1] - cy) * q; pos[j + 2] *= q } const fl = ground + size[i] * 0.03; if (pos[j + 1] < fl) { pos[j + 1] = fl; vel3[j] *= 0.8; vel3[j + 2] *= 0.8 }
    }
    pg.attributes.position.needsUpdate = true; if (stir > 0.45) seen = 3; else seen = Math.max(0, seen - dt); inner.userData.set?.({ you: P, power: 0.25 + live * 1.5 }); if (given) inner.rotation.y = -1.15 + Math.sin(T * 0.11) * 0.3
  }
  const ghost = (T, out) => { const u = T % 7; return u < 1.3 ? out.set(Math.sin(u * 15) * 5, 1 + Math.sin(u * 9), -22) : out.set(Math.sin(T * 0.4) * 3, 1, -22) }
  return world({ stage: st, centre: V(0, 0, -24), plane: -22.6, ghost, ghostSpeed: 9, step, readout: () => (stir > 0.45 ? 'snowing over Manhattan' : seen > 0 ? 'the snow is settling' : 'shake it') })
}

// ---------------------------------------------------------------- all of them

/** The tools, for the worlds that live in files of their own (brain.js, hold.js). */
export { V, at, FLOOR, rbox, box, cyl, sph, tor, lathe, tube, plate, Kit, ink, INK, INK_EACH, swarm, put, Spring, stage, world }

export const WORLD_IDS = ['skill-smith', 'small-model', 'keywatch', 'flowprompt', 'spotify-cli', 'agent-evolve', 'no-heat', 'christmas-map', 'superintelligence', 'hold']
/**
 * levels(i, n): loudness 0..1 of band i of n. globe(): a THREE.Group about 2.6 in radius, or nothing.
 * Returns worlds by id, each built the first time you ask for it: { scene, update(t, dt, you, eye?), centre, readout(), plane, lamp }.
 * sculpt is read when its world is built, not before, so it may still be on its way when this is called.
 */
export function makeWorlds(film = {}) {
  const { levels, globe } = film, crates = once(() => theHold({ levels }))
  const make = { 'skill-smith': skillSmith, 'small-model': smallModel, keywatch, flowprompt, 'spotify-cli': () => spotifyCli(levels), 'agent-evolve': agentEvolve, 'no-heat': noHeat, 'christmas-map': () => christmasMap(globe), superintelligence: () => superBrain(film.sculpt), hold: () => crates().all() }, out = {}
  for (const id of WORLD_IDS) { const get = once(make[id]); Object.defineProperty(out, id, { enumerable: true, get }) }
  Object.defineProperty(out, 'ahead', { value: async (id, rest) => { if (id === 'hold') while (!crates().next()) await rest() } }) // the big one, built a bite at a time before anyone asks for it
  return out
}

// node dev/shot.mjs src/worlds.js /tmp/x 3 --set=id=keywatch,view=inside --pointer=.4,.5
// path=sweep moves the light by itself, path=shake waves it about, view=gate looks in from outside, light=0 leaves the visitor outside.
export function demo({ scene: _, camera, view, params }) {
  const id = params.id || 'skill-smith', beat = (T, i, n) => { const f = i / n, b = Math.exp(-((T * 2) % 1) * 5), h = Math.exp(-((T * 4 + 0.5) % 1) * 7); return clamp((f < 0.25 ? b * (1 - f * 2) : 0) + 0.45 * Math.max(0, Math.sin(T * 1.9 + i * 0.7) * Math.sin(T * 0.8 + i * 0.31)) * (1 - f * 0.5) + (f > 0.6 ? h * 0.4 : 0) + rnd(i + Math.floor(T * 12)) * 0.08) }; let T = 0
  const t0 = performance.now(), w = makeWorlds({ levels: params.quiet ? undefined : (i, n) => beat(T, i, n), globe: params.globe })[id]; console.log(id, 'built in', (performance.now() - t0).toFixed(0), 'ms')
  const gate = params.view === 'gate', eye = V(), you = V(), ray = new THREE.Raycaster(), far = +(params.far || 40)
  if (gate) { const ring = new THREE.Mesh(tor(5.35, 0.35, 16, 96), inkMaterial({ tone: 0.5 })), black = new THREE.Mesh(new THREE.RingGeometry(5.05, 900, 96, 1), new THREE.MeshBasicMaterial({ color: 0 })); black.position.z = -0.1; w.scene.add(ring, black); camera.position.set(0, 1 * far / 40, far); camera.lookAt(0, 0, 0) }
  camera.updateMatrixWorld()
  return {
    update(t, dt, p) {
      T = t; let { x, y } = p; if (params.path === 'sweep') { x = Math.sin(t * 0.9 - 1.5) * 0.62; y = Math.sin(t * 1.7) * 0.3 - 0.15 } if (params.path === 'shake') { x = Math.sin(t * 9) * 0.4 * (t < 1.6 ? 1 : 0); y = Math.sin(t * 7) * 0.2 * (t < 1.6 ? 1 : 0) }
      if (!gate) { eye.set(x * 2.2, 1.5 + y * 1.2, -5); camera.position.copy(eye); camera.lookAt(w.centre); camera.updateMatrixWorld() }
      ray.setFromCamera({ x, y }, camera); you.copy(ray.ray.origin).addScaledVector(ray.ray.direction, (w.centre.z + 3 - ray.ray.origin.z) / ray.ray.direction.z)
      w.update(t, dt, params.light === '0' ? undefined : you, camera.position)
    },
    render() { view.render(w.scene, camera); if (params.say) { console.log(w.readout()) } },
  }
}
