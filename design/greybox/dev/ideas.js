// Ideas for three career scenes without a single word, number, chart or app screen in them: a wave seen before it comes, water let into a field, a fleet put right.
// Pictures only, nothing in the film uses this. node dev/shot.mjs dev/ideas.js /abs/out 1 --size=1600x900 --dpr=2 --set=s=wave      s: wave, field, fleet
import * as THREE from 'three'
import { Ocean, DEPTH } from '../src/ocean.js'
import { makeCampus } from '../src/uiuc.js'
import { makeDesk } from '../src/desk.js'
import { makeFigure } from '../src/figure.js'
import { visitorLight } from '../src/ink.js'
import { V, ink, mesh, box, rod, ball, lathe, put, sheet, foam, pack } from '../src/kit.js'
import { clamp, lerp, ss, rnd, TAU } from '../src/util.js'

const { sin, cos, PI, abs, max, min } = Math
const SHINE = new THREE.MeshBasicMaterial({ color: 0xffffff }), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler()
const halo = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.1, 'rgba(255,255,255,.8)'); g.addColorStop(0.3, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); return (s, a = 1) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: a })); o.scale.setScalar(s); return o } })()
const line = (pts, r = 0.03, seg = 200) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 6), SHINE)
/** A person a few metres tall on screen, simple. arms: 'down', 'work' or 'up'. */
function person(arms = 'down', tone = 0.85) {
  const g = new THREE.Group(), top = ink(tone), leg = ink(0.24), hair = ink(0.12); g.add(ball(0.21, top, [0, 1.2, 0], [1, 1.45, 0.74], 14), ball(0.115, hair, [0, 1.66, 0], [0.92, 1.1, 1], 12))
  for (const s of [-1, 1]) { g.add(rod(V(s * 0.1, 0.92, 0), V(s * 0.13, 0.05, s * 0.08), 0.088, leg, 0.06, 8)); const a = V(s * 0.23, 1.38, 0), b = arms === 'up' ? V(s * 0.36, 1.95, -0.1) : arms === 'work' ? V(s * 0.12, 1.25, -0.52) : V(s * 0.27, 0.82, 0); g.add(rod(a, b, 0.062, top, 0.045, 7)) } return g
}

// ---------- a wave you see before it comes ----------
// The height of the sea along x: what he has drawn, and what then comes.
const SWELL = [[-0.2, 0.05], [0.9, 0.12], [2.1, 1.15], [3.2, 0.72], [4.9, 1.95], [6.3, 1.2], [8.4, 2.75], [10, 1.9], [12.4, 3.2], [14.5, 2.5], [17, 3.3], [20, 2.4]], RISE = new THREE.CatmullRomCurve3(SWELL.map(([x, y]) => V(x, y, 0)), false, 'centripetal'), TABLE = RISE.getPoints(900), high = (x) => { let a = 0, b = 900; while (b - a > 1) { const m = (a + b) >> 1; TABLE[m].x < x ? (a = m) : (b = m) } return TABLE[a].y }
function wave(g) {
  const Z = -6.2, came = (x) => ss(3.1, 5.1, x), ragged = (x, k = 1) => 0.5 + 0.28 * sin(x * 5.3 * k) + 0.16 * sin(x * 13.7 * k + 1) + 0.1 * sin(x * 31 * k), o = new THREE.Group()
  // across the wave, from far behind it, up over the crest, which leans forward, and down the hollow face to the water in front
  const cut = new THREE.CatmullRomCurve3([[-5, 0], [-3.4, 0.1], [-1.9, 0.4], [-0.8, 0.8], [-0.1, 1], [0.24, 0.97], [0.36, 0.86], [0.2, 0.76], [-0.02, 0.55], [-0.02, 0.32], [0.22, 0.13], [0.75, 0.03], [1.5, -0.03]].map(([z, y]) => V(z, y, 0))), P = cut.getPoints(300)
  const at = (x, v, out = 0) => { const q = P[Math.min(300, Math.round(v * 300))], H = high(x) * came(x), wob = 0.1 * sin(x * 1.3) + 0.05 * sin(x * 4.1); return [x + 0.05 * H * sin(x * 7 + q.y * 5) * (1 - q.y), q.y * H + out * 0.03 - 0.02, Z + q.x * (0.45 + 0.42 * H) + wob * q.y * H * 0.5 + out * 0.05] }
  o.add(mesh(sheet(420, 90, (u, v) => at(lerp(2.6, 19.5, u), v)), ink(0.34, { dir: [0.35, 1, 0.5], both: true })))
  o.add(mesh(sheet(700, 12, (u, v) => { const x = lerp(3.4, 19.5, u); return at(x, lerp(0.47 - 0.05 * ragged(x, 0.7), 0.575 + (0.03 + 0.1 * ragged(x, 2.2) ** 3) * ss(3.4, 6, x), v), 1) }), ink(1.2, { glow: 0.6, both: true }))) // white water spilling down from the crest
  for (let i = 0; i < 6; i++) o.add(mesh(sheet(260, 2, (u, v) => { const x = lerp(4.4, 19, u), a = 0.69 + i * 0.042 + 0.012 * sin(x * 3 + i * 2) + 0.006 * sin(x * 9 + i), w = 0.007 * max(0, sin(x * 1.7 + i * 2.3)); return at(x, a + (v - 0.5) * w * 2, 0.6) }), ink(1.1, { glow: 0.35, both: true }))) // streaks of foam drawn up the face
  o.add(mesh(sheet(500, 3, (u, v) => { const x = lerp(3.6, 19.5, u), q = at(x, 0.955); return [x, 0.075, q[2] + (v - 0.5) * (0.12 + 0.3 * ragged(x, 1.4)) * came(x)] }), ink(1.2, { glow: 0.5, both: true })))
  for (let i = 0; i < 90; i++) { const x = lerp(5, 19, rnd(i * 3)), q = at(x, 0.52), H = high(x); o.add(ball(0.018 + 0.03 * rnd(i), ink(1.2, { glow: 0.8 }), [x + (rnd(i * 9) - 0.6) * 0.6, q[1] + H * 0.16 * rnd(i * 5) ** 2, q[2] + 0.2], undefined, 5)) } g.add(pack(o))
  // his line: out of the screen, down to the water, and on along the shape of what is coming
  const path = [V(-0.12, 2.42, -5.15), V(0.32, 1.6, -5.1), V(0.55, 0.5, -5.1), V(0.95, 0.2, -5.2)]; for (let x = 1.25; x < 18; x += 0.12) path.push(V(x, high(x) + 0.1, Z + 0.3 + 0.36 * (0.45 + 0.42 * high(x)))); g.add(line(path, 0.045, 900))
  const blank = new THREE.Mesh(new THREE.PlaneGeometry(2.06, 1.28), new THREE.MeshBasicMaterial({ color: 0x020202 })); blank.position.set(-1.15, 2.72, -5.17); g.add(blank, line(path.slice(4).filter((q) => q.x < 14).map((q) => V(-2.1 + (q.x - 1.2) * 0.152, 2.35 + q.y * 0.24, -5.15)), 0.016, 300))
  const tip = halo(1.3, 0.75); tip.position.copy(path[3]); g.add(tip)
}

// ---------- water let into a field ----------
function field(g) {
  const S = 2.1, Z0 = -5.6, soil = ink(0.5, { dir: [1, 0.3, 0.12] }), wood = ink(0.72), dark = ink(0.3), N = 24, open = (i) => i > 0, land = new THREE.Group(), gates = new THREE.Group()
  // ridges of earth with a channel between each pair: water in the ones that are open, cracked mud in the others
  for (let i = -N; i <= N; i++) {
    const x = i * S - S / 2; land.add(mesh(sheet(90, 10, (u, v) => { const z = Z0 - 0.35 - u ** 2.2 * 130, a = v * PI, n = 0.05 * sin(z * 2.3 + i) + 0.04 * sin(z * 5.1 + v * 9 + i * 3); return [x + cos(a) * (0.62 + n), sin(a) * (0.42 + n * 1.3) - 0.03, z] }), soil))
    if (!open(i) && i !== 0) land.add(mesh(sheet(120, 6, (u, v) => { const z = Z0 - 0.3 - u ** 2.2 * 130, w = v * 2 - 1; return [i * S + w * 0.62, 0.1 + 0.05 * w * w + 0.035 * sin(z * 6 + i) * sin(w * 8 + z * 2), z] }), ink(0.34, { dir: [0.4, 1, 0.9] })))
  }
  for (let i = -5; i <= 5; i++) { // a wooden gate at the head of each channel
    const x = i * S, up = i === 0 ? 0.62 : open(i) ? 0.95 : 0, k = i === 0 ? 0.95 : 0.74; for (const s of [-1, 1]) gates.add(box(0.13 * k, 2.3 * k, 0.16, wood, x + s * 0.66, 0.8 * k, Z0)); gates.add(box(1.62, 0.13, 0.2, wood, x, 1.92 * k, Z0)); for (let j = 0; j < 3; j++) gates.add(box(1.2, 0.23, 0.07, dark, x, 0.16 + j * 0.25 + up, Z0 + 0.02)); gates.add(box(0.08, 0.8, 0.06, wood, x, 0.95 + up, Z0 + 0.07), box(0.42, 0.08, 0.08, wood, x, 1.36 + up, Z0 + 0.07))
  }
  gates.add(box(60, 0.4, 0.5, soil, 0, -0.08, Z0 + 0.05)); g.add(pack(land), pack(gates))
  // wheat on the rows the water has reached, standing taller the longer it has had it
  const tuft = new THREE.Group(); for (let j = 0; j < 7; j++) { const a = rnd(j * 3) * TAU, r = 0.13 * rnd(j * 5), b = V(cos(a) * r, 0, sin(a) * r), t = V(b.x + (rnd(j) - 0.3) * 0.3, 0.8 + 0.25 * rnd(j * 7), b.z + (rnd(j + 9) - 0.5) * 0.24); tuft.add(rod(b, t, 0.013, ink(0.95, { glow: 0.12 }), 0.011, 3)); const d = t.clone().sub(b).normalize(), h = ball(0.05, ink(1.2, { glow: 0.45 }), t.clone().addScaledVector(d, 0.08).toArray(), [0.85, 3.6, 0.85], 6); h.quaternion.setFromUnitVectors(V(0, 1, 0), d); tuft.add(h) }
  const T = pack(tuft).children[0], spots = []; for (let i = 1; i <= N; i++) for (let n = 0; n < 330; n++) { const u = rnd(n * 3 + i * 7), z = Z0 - 0.7 - u ** 1.7 * 62, x = i * S + S / 2 - S * 0 + (rnd(n * 5 + i) - 0.5) * 0.95; spots.push([x, z, lerp(0.75, 1.75, ss(0, 4, i)) * (0.8 + 0.4 * rnd(n))]) } for (let n = 0; n < 120; n++) spots.push([S / 2 + (rnd(n) - 0.5) * 0.9, Z0 - 0.7 - rnd(n * 3) ** 1.7 * 40, 0.35 + 0.25 * rnd(n * 5)])
  const wheat = new THREE.InstancedMesh(T.geometry, T.material, spots.length); spots.forEach(([x, z, h], i) => wheat.setMatrixAt(i, M.compose(V(x, 0.3, z), Q.setFromAxisAngle(V(0, 1, 0), rnd(i) * TAU), V(1.35, h * 1.25, 1.35)))); wheat.frustumCulled = false; g.add(wheat)
  // stubble on the dry side
  const stick = new THREE.Group(); stick.add(rod(V(), V(0.03, 0.2, 0.02), 0.014, ink(0.6), 0.008, 4)); const K = pack(stick).children[0], dry = new THREE.InstancedMesh(K.geometry, K.material, 900); for (let i = 0; i < 900; i++) dry.setMatrixAt(i, M.compose(V(-(1 + (i % 12)) * S + S / 2 + (rnd(i) - 0.5) * 0.7, 0.33, Z0 - 0.7 - rnd(i * 3) ** 2 * 45), Q.setFromEuler(E.set((rnd(i) - 0.5) * 0.9, 0, (rnd(i + 5) - 0.5) * 0.9)), V(1, 1 + rnd(i * 7), 1))); dry.frustumCulled = false; g.add(dry)
  // the farm, far off
  const farm = new THREE.Group(), pale = ink(0.9), roof = ink(0.35), barn = (w, h, d) => { const o = new THREE.Group(); o.add(box(w, h, d, pale, 0, h / 2, 0)); for (const s of [-1, 1]) { const r = box(w * 0.36, 0.3, d + 0.8, roof, s * w * 0.41, h + w * 0.13, 0); r.rotation.z = -s * 1.05; const q = box(w * 0.4, 0.3, d + 0.8, roof, s * w * 0.18, h + w * 0.335, 0); q.rotation.z = -s * 0.42; o.add(r, q) } o.add(box(w * 0.8, w * 0.24, d - 0.2, pale, 0, h + w * 0.1, 0), box(w * 0.42, w * 0.2, d - 0.2, pale, 0, h + w * 0.28, 0), box(w * 0.3, h * 0.72, 0.3, roof, 0, h * 0.36, d / 2), box(w * 0.13, w * 0.13, 0.3, roof, 0, h + w * 0.2, d / 2)); return o }
  farm.add(put(barn(11, 6, 14), -25, 0, -62, 0.35)); for (const [x, h] of [[-15.5, 13], [-12, 10.5]]) farm.add(put(lathe([[1.6, 0], [1.6, h], [1.45, h + 0.7], [0.9, h + 1.4], [0, h + 1.7]], pale, 24), x, 0, -64))
  const mill = new THREE.Group(); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) mill.add(rod(V(a * 1.5, 0, b * 1.5), V(a * 0.2, 11, b * 0.2), 0.12, dark, 0.08, 5)); for (let i = 1; i < 5; i++) { const k = lerp(1.5, 0.2, i / 5), y = i * 2.2; mill.add(box(k * 2, 0.12, 0.12, dark, 0, y, k), box(k * 2, 0.12, 0.12, dark, 0, y, -k)) } for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, o = box(0.5, 2, 0.06, pale, cos(a) * 1.5, 11.4 + sin(a) * 1.5, 0.7); o.rotation.z = a - PI / 2; mill.add(o) } mill.add(box(0.1, 0.9, 2.4, pale, 0, 11.4, -1.6)); farm.add(put(mill, 17, 0, -58, -0.3)); g.add(pack(farm))
  // him, at the middle gate, hauling it up
  const f = makeFigure(); f.act((P) => { P.rot('hips', 0.16).rot('spine', 0.12).rot('chest', 0.1).rot('neck', 0.08).rot('head', 0.12); P.leg('R', { out: 0.16, knee: 0.34, fwd: 0.42 }).leg('L', { out: 0.2, knee: 0.5, fwd: 0.05 }).flatFoot('R', 0.2).flatFoot('L', 0.3).ground(); for (const [S, k] of [['R', 1], ['L', -1]]) P.reach('arm', S, V(k * 0.17, 0.36, -0.44), V(k, -0.5, 0.5)).aimHand(S, V(-k * 0.3, 0.6, -0.8), V(0, -0.8, -0.5)).curl(S, 1) }); for (let i = 0; i < 20; i++) f.update(i / 10, 0.1)
  g.add(put(f.root, 0, 0.3 + f.heights.stand * 1.5, Z0 + 1.0, 0, 1.5)); const plank = new THREE.Group(); plank.add(box(2.6, 0.16, 1.3, wood, 0, 0.2, Z0 + 1.0)); for (let j = -2; j <= 2; j++) plank.add(box(0.03, 0.17, 1.3, dark, j * 0.48, 0.205, Z0 + 1.0)); plank.add(rod(V(-0.5, 2.27, Z0 + 0.32), V(0.5, 2.27, Z0 + 0.32), 0.05, dark), rod(V(0, 2.27, Z0 + 0.32), V(0, 1.4, Z0 + 0.08), 0.045, dark)); g.add(pack(plank))
  const rush = new THREE.Group(); for (let i = 0; i < 200; i++) { const u = rnd(i * 3) ** 1.5; rush.add(ball(0.05 + 0.09 * rnd(i), ink(1.15, { glow: 0.5 }), [(rnd(i * 5) - 0.5) * 1.05, 0.08 + 0.32 * (1 - u) * rnd(i * 7), Z0 - 0.15 - u * 9], [1, 0.8, 1.5], 7)) } g.add(pack(rush))
}

// ---------- a fleet put right ----------
/** A small two-masted ship, bow to +x, 9 m long. sailing: sails up and lamps lit, or bare and dark. */
function ship(sailing) {
  const g = new THREE.Group(), hull = ink(sailing ? 0.62 : 0.3, { dir: [0.1, 1, 0.3], both: true }), pale = ink(0.95), spar = ink(sailing ? 0.7 : 0.4), cloth = ink(1.12, { dir: [0.2, 1, 0.1], glow: 0.3, both: true })
  const beam = (u) => 1.25 * sin(clamp(u * 0.86 + 0.14) * PI) ** 0.55 * (u > 0.8 ? 1 - ((u - 0.8) / 0.2) ** 2 * 0.92 : 1), sheer = (u) => 1.35 + 0.9 * (u - 0.42) ** 2 * 3
  g.add(mesh(sheet(40, 14, (u, v) => { const a = v * PI, x = lerp(-4.2, 4.6, u) + (u > 0.7 ? sin(a) * -0.9 * (u - 0.7) : 0), k = abs(cos(a)) ** 0.5 * Math.sign(cos(a)); return [x, sheer(u) - sin(a) ** 0.8 * (sheer(u) + 0.7), k * beam(u)] }), hull), mesh(sheet(40, 2, (u, v) => [lerp(-4.2, 4.6, u), sheer(u) - 0.18, (v * 2 - 1) * beam(u)]), ink(0.5, { both: true })))
  for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 20; i++) { const u = i / 20; pts.push(V(lerp(-4.2, 4.6, u), sheer(u), s * beam(u))) } g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.07, 6), pale)) }
  g.add(box(1.7, 0.8, 1.3, ink(sailing ? 0.8 : 0.35), -2.6, 1.85, 0), rod(V(4.2, 1.9, 0), V(6.3, 2.7, 0), 0.08, spar, 0.04))
  for (const [x, h] of [[1.5, 8.4], [-1.5, 7.2]]) { g.add(rod(V(x, 1, 0), V(x, h, 0), 0.11, spar, 0.05)); for (const [y, w] of [[h * 0.42, 2.1], [h * 0.68, 1.65], [h * 0.9, 1.1]]) { g.add(rod(V(x, y, -w), V(x, y, w), 0.05, spar, 0.05, 6)); if (!sailing) g.add(rod(V(x, y - 0.1, -w * 0.9), V(x, y - 0.1, w * 0.9), 0.1, ink(0.45), 0.1, 6)) } if (sailing) for (const [y0, y1, w0, w1] of [[h * 0.42, h * 0.18, 2.0, 2.2], [h * 0.68, h * 0.44, 1.6, 2.0], [h * 0.9, h * 0.7, 1.05, 1.55]]) g.add(mesh(sheet(12, 10, (u, v) => { const w = lerp(w0, w1, v), q = u * 2 - 1; return [x + 0.12 + 0.75 * (1 - q * q) * sin(v * PI * 0.8 + 0.3), lerp(y0, y1, v), q * w] }), cloth)) }
  if (sailing) g.add(mesh(sheet(8, 8, (u, v) => { const a = V(6.2, 2.7, 0), b = V(1.6, 7.6, 0), c = V(2.2, 2.4, 0), p = a.lerp(b, u).lerp(c, v * (1 - u * 0.05)); return [p.x, p.y, 0.45 * sin(u * PI) * sin(v * PI)] }), cloth)); return g
}
function fleet(g) {
  const lit = pack(ship(true)), dim = pack(ship(false)), out = [[], []], lamps = []; const n = 9 // rows running back into the fog; the lights have reached everything on the right and near, not yet the far left
  for (let r = 0; r < 22; r++) for (let i = -16; i <= 16; i++) { const z = -26 - r * 9 - r * r * 0.25, x = i * 15 + (r % 2) * 7.5 + (rnd(r * 31 + i) - 0.5) * 5 + 2; if (abs(x) > 26 + -z * 0.8) continue; const done = x / -z > -0.22 + 0.16 * (rnd(r * 7 + i * 3) - 0.5) - r * 0.006; out[done ? 0 : 1].push([x, z, done]); if (done) lamps.push([x, z]) }
  for (const [kind, list] of [[lit, out[0]], [dim, out[1]]]) for (const part of kind.children) { const o = new THREE.InstancedMesh(part.geometry, part.material, list.length); list.forEach(([x, z, done], i) => { E.set(done ? 0 : 0.2 + 0.16 * rnd(i), (rnd(i * 3) - 0.5) * 0.5 + (done ? 0.35 : 2.9), done ? 0.02 : -0.05 - 0.05 * rnd(i)); o.setMatrixAt(i, M.compose(V(x, done ? 0 : -0.5, z), Q.setFromEuler(E), V(1, 1, 1))) }); o.frustumCulled = false; g.add(o) }
  const p = new Float32Array(lamps.length * 6); lamps.forEach(([x, z], i) => p.set([x - 2.6, 2.9, z + 0.9, x + 3.4, 2.7, z + 0.6], i * 6)); const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(p, 3)); const pts = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.55, sizeAttenuation: true })); pts.frustumCulled = false; g.add(pts)
  // one ship close by: a light has found the hole in its side, and the crew are closing it
  const near = new THREE.Group(), big = pack(ship(false)), crew = new THREE.Group(); near.add(big); const hole = new THREE.Group(), side = 1.27; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, r = 0.36 + 0.16 * rnd(i * 5); hole.add(ball(0.2, ink(0.02), [cos(a) * r * 0.8, sin(a) * r * 0.6, 0], [1.2, 1.1, 0.25], 8)) } hole.position.set(0.7, 0.62, side); near.add(pack(hole)); const pour = new THREE.Group(); for (let i = 0; i < 26; i++) { const u = rnd(i * 3); pour.add(ball(0.05 + 0.05 * rnd(i), ink(1.15, { glow: 0.6 }), [0.7 + (rnd(i * 7) - 0.5) * 0.5, 0.45 - u * 0.55, side + 0.12 + u * 0.35], [0.8, 2, 0.8], 7)) } near.add(pack(pour))
  crew.add(put(person('work'), -0.5, 0.5, side + 0.62, -0.95, 0.85), put(person('work'), 1.95, 0.5, side + 0.6, 0.95, 0.85), box(4.4, 0.2, 1, ink(0.85), 0.72, 0.38, side + 0.62)); const patch = box(1.15, 0.22, 0.07, ink(1.05, { glow: 0.2 }), 0.72, 1.02, side + 0.1); patch.rotation.z = 0.12; crew.add(patch); near.add(pack(crew)); put(near, 6.9, -0.1, -12.6, -0.2, 1.02); near.rotation.x = 0.06; g.add(near)
  // him, and the nine lights
  const d = makeDesk({ draw: (x, w, h) => { x.fillStyle = '#060606'; x.fillRect(0, 0, w, h); const c = [w / 2, h / 2]; for (let i = 0; i < n; i++) { const a = (i / n) * TAU - PI / 2; x.beginPath(); x.arc(c[0] + cos(a) * w * 0.3, c[1] + sin(a) * h * 0.34, h * 0.035, 0, TAU); x.fillStyle = '#fff'; x.fill() } x.beginPath(); x.arc(...c, h * 0.07, 0, TAU); x.fill() } }); put(d.group, -2.6, 0.3, -4.8, 0, 1.65); put(d.ring, -2.6, 0.09, -5.4, 0, 1.65); for (let i = 0; i < 20; i++) d.update(i / 10, 0.1); g.add(d.group, d.ring); const from = V(-2.6, 2.95, -6.4)
  near.updateMatrixWorld(true); const holeAt = near.localToWorld(V(0.72, 0.95, side + 1.1)), ends = [holeAt, V(-9, 3.2, -28), V(-15, 4.4, -38), V(-5.5, 3.4, -36), V(-20, 5.4, -56), V(-9, 5, -60), V(3.5, 4, -34), V(13.5, 5.2, -44), V(1, 5, -70)]
  ends.forEach((e, i) => { const m = from.clone().lerp(e, 0.5); m.y = (i ? 7.5 : 6.2) + i * 0.45; g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, m, e), 60, i ? 0.055 + 0.0007 * -e.z : 0.035, 5), SHINE)); const far = 1 + -e.z * 0.028; g.add(put(new THREE.Mesh(new THREE.SphereGeometry(0.15 * far, 16, 12), SHINE), e.x, e.y, e.z)); const h = halo(2.6 * far, 0.8); h.position.copy(e); g.add(h) })
  // the first light shines on what is wrong
  const cone = new THREE.Mesh(new THREE.CircleGeometry(1.5, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending })); cone.position.copy(near.localToWorld(V(0.72, 0.7, side + 0.16))); cone.scale.setScalar(0.85); cone.rotation.y = -0.2; g.add(cone)
}

export async function demo({ scene, camera, renderer, params }) {
  const which = params.s || 'wave', ocean = new Ocean(), g = new THREE.Group(), you = visitorLight({ size: 150, power: 0 }), him = makeFigure(), sun = V(); scene.add(ocean.group, you, g, him.root); him.suit = 1
  const campus = which === 'wave' ? await makeCampus({ like: him }) : null; if (campus) { campus.group.position.set(0, 0, 0); g.add(campus.group) } ({ wave, field, fleet })[which](g)
  const set = { wave: { cam: [0, 2.7, 11.7], walk: [3.6, 1.9], sun: [0.1, 0.4], day: 0.9 }, field: { cam: [0.2, 3.5, 7.2], walk: [4.6, -2.2], sun: [0.32, 0.47], day: 0.9 }, fleet: { cam: [0, 3.1, 9.6], walk: [2.1, 0.4], sun: [-0.02, 0.3], day: 0.75 } }[which]
  him.pose('walk'); him.walkPhase = 1.1; him.walkSpeed = 1.1; him.root.position.set(set.walk[0], -DEPTH + him.heights.walk, set.walk[1]); camera.near = 0.25; camera.far = 3000; camera.fov = 42; camera.position.set(...set.cam); camera.lookAt(set.cam[0], set.cam[1] - 0.95, set.cam[2] - 29.6); camera.updateProjectionMatrix(); camera.updateMatrixWorld()
  return (t, dt) => {
    him.update(t, dt); sun.set(...set.sun, 0.5).unproject(camera).sub(camera.position).normalize(); you.position.copy(camera.position).addScaledVector(sun, 420); ocean.update(t, dt, { sun, day: set.day, you: V(0, 40, -90), power: 0, far: which === 'fleet' ? 95 : 115, fog: 0.3, eye: camera.position }); ocean.wade(renderer, dt, him)
    if (campus) { for (let i = 0; i < 4; i++) campus.update(t + i * 0.03, 0.08, { m: 35, day: set.day, tall: false, renderer }); campus.group.traverse((o) => { if (o.isInstancedMesh && o.count === 11) { o.visible = false; o.parent.children.at(-1).visible = false } }) }
  }
}
