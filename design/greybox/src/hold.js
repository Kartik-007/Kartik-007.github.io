// The hold: the cargo room at the bottom of the ship. Everything smaller he built, one open crate each, and empty crates for what comes next.
// Which projects are here comes from PROJECTS (hold: true). A project gets its object from OBJECTS; one without an object gets a tied-up parcel.
// It is night in here: one hard white light from the front left, the hull black behind, and the visitor's light is the only colour.
import * as THREE from 'three'
import { V, at, FLOOR, rbox, box, cyl, sph, tor, lathe, tube, plate, Kit, ink, INK, swarm, put, Spring, stage, world } from './worlds.js'
import { inkU, LAMP } from './ink.js'
import { PROJECTS } from './story.js'
import { clamp, lerp, ss, damp, rnd, TAU } from './util.js'

const CW = 4.75, CH = 4.5, FRONT = -20, LIGHT = -18.6 // one crate with the gap round it; where the crates' fronts are; how deep the light flies
const UP = 10, IN = 20 // added to a plank's tone: its grain runs upwards, or away from us, instead of across

// ---------------------------------------------------------------- wood, rope, hull

/** Old wood: streaks and knots along each plank, whichever way it was sawn. */
const makeWood = (each) => ink({ each, dir: [0.06, 1, 0.1], vertexHead: 'varying float vWay;', vertexBody: `vWay = floor(aTone / 10. + .01); vTone = (aTone - vWay * 10.)${each ? ' * aEach' : ''};`, fragmentHead: 'varying float vWay;',
  fragmentBody: `vec3 wq = vInkP * (vWay < .5 ? vec3(.55, 7., 7.) : vWay < 1.5 ? vec3(7., .55, 7.) : vec3(7., 7., .55)); float wg = n3(wq), wb = n3(wq * .31 + 7.);
inkToneV *= (.8 + .36 * wb) * (1. - .5 * smoothstep(.68, .76, wg));` })
/** A plank with worn edges. `way`: 0 lies across, 1 stands, 2 runs away from us. */
function plank(w, h, d, seed, way = 0, wear = 0.05) {
  const n = 5, g = new THREE.BoxGeometry(w, h, d, way === 0 ? n : 1, way === 1 ? n : 1, way === 2 ? n : 1), p = g.attributes.position, L = [w, h, d][way]
  for (let i = 0; i < p.count; i++) { const a = [p.getX(i), p.getY(i), p.getZ(i)], k = Math.round((a[way] / L + 0.5) * n); for (let j = 0; j < 3; j++) if (j !== way) a[j] += (rnd(k * 3.1 + seed * 7.7 + (a[j] > 0 ? 41 : 0) + j * 13) - 0.5) * wear; p.setXYZ(i, ...a) }
  return g
}
/** An open crate, 4.4 wide and 4.3 high, foot at y = 0, front at z = 0. `kind` changes what is worn, broken or missing. */
function crate(kind) {
  const k = new Kit(), s = kind * 100, W = 4.4, H = 4.25, D = 3.4, t = (i, a = 0.75, b = 0.3) => a + rnd(s + i) * b
  for (let i = 0; i < 5; i++) { if (!(kind === 2 && i === 3)) k.add(plank(W - 0.1, 0.78, 0.09, s + i), t(i, 0.5, 0.25), at(0, 0.45 + i * 0.85, -D + 0.05, 0, 0, (rnd(s + i) - 0.5) * 0.02)); for (const q of [-1, 1]) k.add(plank(0.1, 0.78, D - 0.1, s + i + 9 * q, 2), IN + t(i + 20 + q * 9, 0.6), at(q * (W / 2 - 0.05), 0.45 + i * 0.85, -D / 2)) }
  for (let i = 0; i < 4; i++) k.add(plank(W, 0.1, 0.8, s + i + 40), t(i + 40), at(0, 0.05, -0.42 - i * 0.85)).add(plank(W + 0.04, 0.1, 0.8, s + i + 50), t(i + 50, 0.85), at(0, H, -0.42 - i * 0.85, 0, (rnd(s + i) - 0.5) * 0.02))
  // The face: two uprights, a rail on top, a low board to stop things falling out.
  for (const q of [-1, 1]) { k.add(plank(0.4, H, 0.13, s + 60 + q, 1), UP + t(60 + q, 0.95, 0.15), at(q * (W / 2 - 0.2), H / 2, 0.07)); for (const y of [0.2, 0.65, H - 0.2]) for (const x of [-0.1, 0.1]) k.add(cyl(0.035, 0.035, 0.05, 6), 0.03, at(q * (W / 2 - 0.2) + x, y, 0.14, Math.PI / 2)) }
  k.add(plank(W, 0.4, 0.12, s + 70), t(70, 0.95, 0.15), at(0, H - 0.2, 0.01)); k.add(plank(W, 0.4, 0.12, s + 71), t(71, 0.95, 0.15), at(0, 0.22, 0.01)); if (kind !== 1) k.add(plank(W, 0.38, 0.12, s + 72, 0, 0.09), t(72, 0.95, 0.15), at(0, 0.66, 0.01, 0, 0, kind === 2 ? 0.025 : 0)); else k.add(plank(W * 0.56, 0.38, 0.12, s + 73, 0, 0.12), t(73, 0.95), at(-W * 0.21, 0.66, 0.01, 0, 0, -0.03)) // one board has snapped
  if (kind === 0) for (const q of [-1, 1]) for (const y of [0.24, H - 0.24]) k.add(box(0.56, 0.5, 0.05), 0.16, at(q * (W / 2 - 0.26), y, 0.15)).add(sph(0.05, 8, 6), 0.9, at(q * (W / 2 - 0.4), y, 0.18)).add(sph(0.05, 8, 6), 0.9, at(q * (W / 2 - 0.12), y, 0.18)) // iron corners
  // Stencils on the board: this way up, and a glass.
  const sx = kind === 1 ? -0.9 : 1.1; for (const x of [sx, sx + 0.36]) k.add(box(0.07, 0.34, 0.03), 0.04, at(x, 0.4, 0.09)).add(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 3), 0.04, at(x, 0.62, 0.09, Math.PI / 2, 0, 0)); if (kind !== 1) k.add(new THREE.CylinderGeometry(0.14, 0.06, 0.22, 10), 0.04, at(-1.2, 0.62, 0.02, 0, 0, 0, 1, 1, 0.75)).add(box(0.04, 0.2, 0.03), 0.04, at(-1.2, 0.42, 0.09)).add(box(0.2, 0.04, 0.03), 0.04, at(-1.2, 0.32, 0.09))
  // Wood wool, some of it hanging over the edge.
  for (let i = 0; i < 90; i++) { const x = (rnd(s + i) - 0.5) * 3.7, f = rnd(s + i + 200), over = f > 0.86 && kind !== 1; k.add(box(0.5 + rnd(i) * 0.4, 0.035, 0.035), 1.3 + rnd(i + 5) * 0.8, over ? at(x, 0.8, 0.1, 0.4, 0, 1.1 + rnd(i) * 0.9, 0.7) : at(x, 0.42 + rnd(s + i + 90) * 0.42 + (Math.abs(x) > 1.2 ? 0.12 : 0), -0.25 - f * 2.6, rnd(i + 2) * 0.8, rnd(i + 3) * 3, rnd(i + 4) - 0.5)) }
  return k.geo()
}
/** A nailed-up box, 1 on each side, foot at y = 0. */
const shut = () => { const k = new Kit(); for (let i = 0; i < 4; i++) k.add(plank(1, 0.235, 1, i + 5), 0.7 + rnd(i) * 0.3, at(0, 0.125 + i * 0.25, 0)); for (const s of [-1, 1]) for (const z of [-1, 1]) k.add(plank(0.13, 1, 0.05, s + z * 3, 1, 0.02), UP + 1, at(s * 0.42, 0.5, z * 0.51)); k.add(plank(0.12, 0.98, 0.045, 9, 1, 0.02), UP + 0.95, at(0, 0.5, 0.5, 0, 0, 0.72)); return k.geo() }
/** A net over any surface f(u, v) -> [x, y, z]. */
function net(k, f, nu, nv, r = 0.035, tone = 0.8, n = 18) { for (let i = 0; i <= nu; i++) k.add(tube(Array.from({ length: 9 }, (_, j) => f(i / nu, j / 8)), r, n, 4), tone); for (let j = 0; j <= nv; j++) k.add(tube(Array.from({ length: 9 }, (_, i) => f(i / 8, j / nv)), r, n, 4), tone); return k }
const chain = (k, x, y, z, n, s = 0.2, tone = 0.6) => { const l = tor(s, s * 0.27, 6, 12); for (let i = 0; i < n; i++) k.add(l, tone, at(x, y - i * s * 2.5, z, 0, i % 2 ? Math.PI / 2 : 0, 0, 0.75, 1.35, 0.9)); return k }

// The hull is a barrel vault: straight sides that lean over into a round roof.
const HW = 14.6, HH = 17.5, N = 30
const hull = Array.from({ length: N + 1 }, (_, i) => { const a = Math.PI * (1 - i / N), p = (v) => Math.sign(v) * Math.abs(v) ** 0.66; return [p(Math.cos(a)) * HW, p(Math.max(0, Math.sin(a))) * HH] })
const vault = (o) => hull.map(([x, y]) => [x * (1 - o / HW), FLOOR + y * (1 - o / HH)])
/** A strip between two outlines, facing into the room or towards one end of it. */
function strip(A, za, B, zb, flip) {
  const p = [], ix = []; A.forEach((a, i) => { p.push(a[0], a[1], za, B[i][0], B[i][1], zb); if (i) { const j = i * 2, q = [j - 2, j - 1, j, j - 1, j + 1, j]; ix.push(...(flip ? q : q.reverse())) } })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g
}

// ---------------------------------------------------------------- what stands in the crates. Each: (levels) -> { root, step(T, dt, on, P, S), hit?() }
// `on` is 0 to 1 while the light is on the crate. wake(here): the light has just come; here is false while the visitor is still outside. Feet at y = 0, about 3 wide, 3 high and 2 deep. P: the light, in the object's own space.

const still = (g, x = 0, y = 0, z = 0) => { g.position.set(x, y, z); return g }
/** Manhattan under glass. It always snows a little; the light makes it a storm. */
function snowGlobe() {
  const root = new THREE.Group(), k = new Kit(), R = 1.36, CY = 1.86, lit = { uWarm: { value: 0 } }
  k.add(lathe([[0, 0], [1.32, 0], [1.36, 0.1], [1.22, 0.24], [1.12, 0.34], [1.1, 0.5], [1.2, 0.6], [1.16, 0.7], [0.98, 0.76], [0, 0.76]], 40), 0.62).add(tor(1.17, 0.045, 6, 40), 1.1, at(0, 0.44, 0, Math.PI / 2)).add(rbox(0.9, 0.24, 0.08, 0.05), 1.15, at(0, 0.2, 1.3, -0.25)).line(-0.3, 0.21, 0.3, 0.21, 1.36, 0.04)
  k.add(sph(1, 32, 12), 1.35, at(0, 0.86, 0, 0, 0, 0, 1.1, 0.2, 1.1)) // the snow it stands in
  // Downtown to the left, midtown in the middle, low blocks between. Tone above 3 is a window.
  const tower = (x, z, w, h, tone, tip) => { const y = 0.9; k.add(box(w, h, w), tone, at(x, y + h / 2, z)).add(box(w * 1.06, 0.045, w * 1.06), 1.5, at(x, y + h, z)); if (tip) k.add(box(w * 0.66, h * 0.2, w * 0.66), tone, at(x, y + h * 1.1, z)).add(box(w * 0.7, 0.03, w * 0.7), 1.5, at(x, y + h * 1.2, z)).add(cyl(0.008, 0.035, h * 0.34, 6), 1.2, at(x, y + h * 1.36, z)); const n = Math.floor(h / 0.115), c = w > 0.2 ? 3 : 2; for (let r = 1; r < n; r++) for (let q = 0; q < c; q++) if (rnd(x * 31 + r * 7 + q * 3) > 0.34) k.add(box(w * 0.5 / c, 0.05, 0.012), rnd(r + q * 9 + x) > 0.35 ? 5 : 0.03, at(x + ((q + 0.5) / c - 0.5) * w * 0.86, y + r * 0.115, z + w / 2 + 0.004)) }
  tower(0.06, 0.02, 0.27, 1.12, 0.95, true); tower(0.42, 0.1, 0.2, 0.82, 0.8, true); tower(-0.3, 0.16, 0.22, 0.66, 0.7); tower(-0.66, 0.05, 0.2, 0.86, 0.9, true); tower(0.72, 0.12, 0.2, 0.5, 0.75); tower(0.24, 0.44, 0.22, 0.4, 0.95); tower(-0.13, 0.5, 0.2, 0.3, 0.8); tower(-0.48, 0.46, 0.2, 0.42, 0.95); tower(0.56, 0.5, 0.19, 0.28, 0.85); tower(-0.84, 0.32, 0.17, 0.4, 0.75); tower(-0.44, -0.34, 0.24, 0.95, 0.6); tower(0.3, -0.4, 0.26, 0.96, 0.6); tower(0.86, -0.2, 0.18, 0.6, 0.6)
  for (let i = 0; i < 5; i++) k.add(new THREE.ConeGeometry(0.09, 0.26, 7), 0.4, at(-0.28 + i * 0.17, 1.02, 0.78 + (i % 2) * 0.09)).add(new THREE.ConeGeometry(0.05, 0.1, 7), 1.6, at(-0.28 + i * 0.17, 1.12, 0.78 + (i % 2) * 0.09))
  const lampy = ink({ fragmentHead: 'uniform float uWarm;', fragmentBody: `if (vTone > 3.) { inkToneV = 1.; vec3 w = vec3(${new THREE.Color(LAMP).toArray().map((v) => v.toFixed(3))}) * uWarm * 1.2; outgoingLight = mix(vec3(.62), w, smoothstep(0., .4, uWarm)); inkLight = max(.6, dot(w, vec3(.3, .59, .11)) + .3 * uWarm); }`, uniforms: lit })
  root.add(k.mesh(true, lampy))
  const night = new THREE.Mesh(new THREE.SphereGeometry(R * 0.985, 40, 28), new THREE.MeshBasicMaterial({ color: 0x010101, side: THREE.BackSide })), rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.03, 8, 72), new THREE.MeshBasicMaterial({ color: 0xd8d8d8 })), shine = new THREE.Group(), white = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false })
  night.position.y = rim.position.y = shine.position.y = CY; night.renderOrder = -1; for (const [a, l, r, w] of [[2.15, 0.62, 1.2, 0.07], [2.95, 0.13, 1.2, 0.07], [5.5, 0.42, 1.24, 0.035]]) { const m = new THREE.Mesh(new THREE.RingGeometry(r - w, r, 20, 1, a, l), white); m.position.z = 0.55; m.renderOrder = 6; shine.add(m) } root.add(night, rim, shine)
  const F = 260, seed = new Float32Array(F * 3); for (let i = 0; i < F * 3; i++) seed[i] = rnd(i * 1.7); const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(seed, 3)); const u = { uFall: { value: 0 }, uTurn: { value: 0 }, uPx: inkU.uSpacing, uWarm: lit.uWarm }
  const snow = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: `uniform float uFall, uTurn, uPx; void main(){ float y = 1. - 2. * fract(position.y + uFall * (.6 + .8 * position.z)), r = sqrt(max(0., 1. - y * y)) * sqrt(position.x), a = position.z * 91. + uTurn * (.5 + position.x) + sin(y * 5. + position.x * 30.) * .4;
vec4 m = modelViewMatrix * vec4(vec3(cos(a) * r, y, sin(a) * r) * ${(R * 0.94).toFixed(2)} + vec3(0., ${CY}, 0.), 1.); gl_Position = projectionMatrix * m; gl_PointSize = y * ${R} + ${CY} < .92 ? 0. : clamp(uPx * 6.5 * (.6 + position.x) / -m.z, 1.4, 14.); }`, fragmentShader: `uniform float uWarm; void main(){ gl_FragColor = vec4(mix(vec3(.9), vec3(1., .74, .46), uWarm * .55), smoothstep(.5, .3, length(gl_PointCoord - .5))); }` })); snow.frustumCulled = false; snow.renderOrder = 4; root.add(snow)
  const tilt = new Spring(0, 70, 0.16); let storm = 0
  return { root, hit() { tilt.v += 4; storm = 1.6 }, wake() { tilt.v += 2.2; storm = Math.max(storm, 1) }, step(T, dt, on) { storm = damp(storm, on * 0.45, 0.9, dt); u.uFall.value += dt * (0.1 + storm * 0.32); u.uTurn.value += dt * (0.2 + storm * 4.5); lit.uWarm.value = damp(lit.uWarm.value, on, 5, dt); root.rotation.z = tilt.to(0, dt) * 0.55; root.position.y = Math.abs(Math.sin(root.rotation.z)) * 1.2; shine.rotation.z = -root.rotation.z } }
}
/** A gramophone. The horn swells with the beat, the record turns, and rings of sound come out. */
function gramophone(levels) {
  const root = new THREE.Group(), k = new Kit(), wood = makeWoodOnce()
  root.add(new Kit().add(rbox(2.5, 0.62, 2, 0.06), 0.75, at(0, 0.42, 0)).add(rbox(2.72, 0.14, 2.2, 0.05), 1, at(0, 0.09, 0)).add(rbox(2.66, 0.12, 2.14, 0.05), 1, at(0, 0.77, 0)).mesh(true, wood))
  k.add(cyl(0.98, 0.98, 0.05, 40), 0.3, at(0, 0.86, 0.05)).add(plate(1.5, 0.32, 0.03, 0.1, 0.03), 1.2, at(0, 0.44, 1.01)).add(tube([[0.95, 0.8, -0.7], [0.98, 1.25, -0.75], [0.4, 1.42, -0.95], [-0.5, 1.36, -0.95], [-0.96, 1.48, -0.64]], 0.09, 20, 10), 1.05); root.add(k.mesh())
  const disc = new Kit().add(cyl(0.92, 0.92, 0.05, 48), 0.09).add(cyl(0.3, 0.3, 0.06, 24), 1.2).add(cyl(0.04, 0.04, 0.16, 8), 0.6); for (const r of [0.45, 0.6, 0.75, 0.86]) disc.add(tor(r, 0.008, 4, 48), 0.9, at(0, 0.028, 0, Math.PI / 2)); disc.add(box(0.2, 0.065, 0.06), 0.05, at(0.16, 0, 0)); const plat = still(disc.mesh(), 0, 0.93, 0.05); root.add(plat)
  const arm = new Kit().add(tube([[0, 0, 0], [-0.2, 0.12, 0.35], [-0.42, 0.08, 0.75]], 0.045, 12, 8), 1.1).add(cyl(0.13, 0.13, 0.09, 16), 0.9, at(-0.44, 0.02, 0.8, 1.2)).add(cyl(0.01, 0.01, 0.12, 5), 0.2, at(-0.46, -0.05, 0.84)).mesh(); still(arm, 0.8, 1.05, -0.35); root.add(arm)
  const crank = new Kit().add(cyl(0.05, 0.05, 0.4, 8), 0.8, at(0.2, 0, 0, 0, 0, Math.PI / 2)).add(box(0.07, 0.5, 0.07), 0.8, at(0.4, 0.22, 0)).add(cyl(0.07, 0.07, 0.26, 10), 0.35, at(0.54, 0.44, 0, 0, 0, Math.PI / 2)).mesh(); still(crank, 1.24, 0.42, 0.2); root.add(crank)
  // The horn: eight petals, ribs between them, dark down its throat.
  const M = 64, prof = [[0.09, 0], [0.12, 0.35], [0.19, 0.7], [0.32, 1.02], [0.55, 1.3], [0.88, 1.5], [1.2, 1.58], [1.36, 1.55]], hornSide = (off, tone) => { const p = [], t = [], ix = []; prof.forEach(([r, h], i) => { const f = i / (prof.length - 1); for (let j = 0; j <= M; j++) { const a = j / M * TAU, q = 1 - 0.13 * f * f * (1 - Math.abs(Math.cos(a * 4)) ** 0.7), R = (r + off) * q; p.push(Math.cos(a) * R, Math.sin(a) * R, h - off * 0.4); t.push(tone * (0.25 + 0.75 * ss(0.15, 0.7, f)) * (1 - 0.3 * ss(0.55, 0.95, Math.abs(Math.sin(a * 4))))); if (i && j) { const b = i * (M + 1) + j, q4 = [b - M - 2, b - M - 1, b - 1, b - M - 1, b, b - 1]; ix.push(...(off ? q4.reverse() : q4)) } } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aTone', new THREE.Float32BufferAttribute(t, 1)); g.setIndex(ix); g.computeVertexNormals(); return g }
  const lip = Array.from({ length: 65 }, (_, j) => { const a = j / 64 * TAU, r = 1.37 * (1 - 0.13 * (1 - Math.abs(Math.cos(a * 4)) ** 0.7)); return [Math.cos(a) * r, Math.sin(a) * r, 1.55] }), hk = new Kit().add(hornSide(0, 1.15), 1).add(hornSide(0.03, 0.8), 1).add(tube(lip, 0.035, 128, 6), 1.25)
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) * TAU / 8, q = 0.87; hk.add(tube(prof.slice(2).map(([r, h]) => { const f = 0.94 * q; return [Math.cos(a) * r * lerp(1, f, ss(0.3, 1.2, r)), Math.sin(a) * r * lerp(1, f, ss(0.3, 1.2, r)), h + 0.02] }), 0.013, 14, 4), 0.05) }
  const uB = { uBeat: { value: 0 }, uWave: { value: 0 } }, horn = hk.mesh(true, ink({ dir: [0.1, 0.1, 1], uniforms: uB, vertexHead: 'uniform float uBeat, uWave;', vertexBody: 'transformed.xy *= 1. + uBeat * (.05 + .16 * smoothstep(.2, 1.5, position.z)) + uWave * .05 * sin(position.z * 9. - uBeat * 6.);' })); still(horn, -0.95, 1.5, -0.62); horn.rotation.set(-0.3, 0.92, 0, 'YXZ'); horn.scale.setScalar(0.9); root.add(horn)
  const rings = swarm(new Kit().add(tor(1, 0.02, 5, 48, 1.1), 1.3, at(0, 0, 0, 0, 0, -0.55)).add(tor(1, 0.02, 5, 48, 1.1), 1.3, at(0, 0, 0, 0, 0, Math.PI - 0.55)).geo(), 3, { cast: false }); horn.add(rings)
  const beat = new Spring(0, 260, 0.3); let spin = 0, was = 0, vol = 0, age = [9, 9, 9], turn = 0
  root.scale.setScalar(0.9); return { root, hit() { beat.v += 26; age[turn = (turn + 1) % 3] = 0 }, wake() { beat.v += 10 }, step(T, dt, on) {
    root.position.y = 0.22; root.rotation.y = -0.12; vol = damp(vol, on, 4, dt); const live = clamp(Number(levels?.(0, 34)) || 0), b = Math.floor(T * 2); if (on > 0.5 && b !== was) { beat.v += b % 4 ? 8 : 13; if (b % 2 === 0) age[turn = (turn + 1) % 3] = 0 } was = b; beat.to(live * vol, dt); uB.uBeat.value = beat.x * 0.9; uB.uWave.value = vol
    spin += dt * (0.25 + 5 * vol); plat.rotation.y = -spin; crank.rotation.x = spin * 0.6; arm.rotation.y = Math.sin(T * 0.3) * 0.03; arm.position.y = 1.05 + (1 - vol) * 0.05; horn.rotation.z = Math.sin(T * 2.1) * 0.03 * vol
    for (let i = 0; i < 3; i++) { age[i] += dt; const a = age[i], s = a > 0.9 ? 0.0001 : 1.0 + a * 0.85; put(rings, i, 0, 0, 1.6 + a * 0.6, 0, 0, 0, s, s, s * (1 - a)) }
  } }
}
let _wood = null; const makeWoodOnce = () => (_wood ||= makeWood(false))
/** A card index: thirteen saved prompts in a drawer. They hop up one after another, and the one under the light comes right out. */
function cardIndex() {
  const root = new THREE.Group(), k = new Kit(), C = 13, W = 2.5, wood = makeWoodOnce()
  k.add(plank(W + 0.3, 1.05, 0.14, 3), 1, at(0, 0.6, 1.02)).add(plank(W + 0.3, 1.25, 0.12, 4), 0.6, at(0, 0.7, -1.15)).add(plank(W + 0.4, 0.1, 2.3, 7), 0.8, at(0, 0.06, -0.06)); for (const s of [-1, 1]) k.add(plank(0.12, 1.05, 2.2, 5 + s, 2), IN + 0.9, at(s * (W / 2 + 0.1), 0.6, -0.06)); root.add(k.mesh(true, wood))
  root.add(new Kit().add(plate(1.0, 0.38, 0.05, 0.05, 0.05), 0.3, at(0, 0.76, 1.12)).add(box(0.9, 0.28, 0.03), 1.4, at(0, 0.76, 1.1)).line(-0.3, 0.8, 0.3, 0.8, 1.13, 0.035).line(-0.3, 0.71, 0.1, 0.71, 1.13, 0.035).add(tor(0.17, 0.045, 8, 20, Math.PI), 0.9, at(0, 0.46, 1.14, 0.5, 0, Math.PI)).add(sph(0.05, 8, 6), 0.5, at(-0.17, 0.46, 1.11)).add(sph(0.05, 8, 6), 0.5, at(0.17, 0.46, 1.11)).mesh())
  const face = (tab) => { const c = new Kit().add(plate(W - 0.12, 1.62, 0.035, 0.06), 1.12, at(0, 0.81, 0)).add(plate(0.62, 0.3, 0.035, 0.07), 1.12, at(tab, 1.7, 0)).line(tab - 0.18, 1.72, tab + 0.18, 1.72, 0.022, 0.045).line(-1.05, 1.42, -0.35, 1.42, 0.022, 0.09); for (let i = 0; i < 5; i++) c.line(-1.05, 1.18 - i * 0.2, [1, 0.8, 1.05, 0.6, 0.2][i], 1.18 - i * 0.2, 0.022, 0.035); return c.geo() }
  const packs = [-0.8, 0, 0.8].map((tab, t) => { const m = swarm(face(tab), Math.ceil((C - t) / 3)); root.add(m); return m }), up = Array.from({ length: C }, (_, i) => new Spring(0, 95 + (i % 3) * 12, 0.34)); let since = 9, pick = 4
  return { root, hit() { since = 0; for (const u of up) u.v += 3 }, wake() { since = 0 }, step(T, dt, on, P) {
    since += dt; pick = damp(pick, clamp(6 - P.x * 3.4 - (P.y - 1.6) * 1.6, 0, C - 1), 9, dt); const best = Math.round(pick)
    for (let i = 0; i < C; i++) { const d = Math.abs(i - pick), wave = on > 0.3 && since > (C - i) * 0.055 && since < (C - i) * 0.055 + 0.16 ? 0.8 : 0, goal = on > 0.3 && since > 0.75 ? (i === best ? 1.0 : 0.16 * Math.max(0, 1 - d / 3)) : wave, x = up[i].to(goal, dt), z = 0.78 - i * 0.145, j = i / 3 | 0; put(packs[i % 3], j, (rnd(i) - 0.5) * 0.06, 0.13 + x, z - 0.05, -0.13 - 0.02 * (i % 2) + x * 0.09 - 0.015 * i * (1 - x), 0, (rnd(i + 3) - 0.5) * 0.03 + up[i].v * 0.006) }
  } }
}
/** Agent Evolve's robot, just the head. It starts out knocked together from blocks. Each time the light comes, one more part is better than it was. */
function robotHead() {
  const root = new THREE.Group(), head = new THREE.Group(), body = new THREE.Group(); root.add(body); body.add(head); head.position.y = 1.62
  const rough = (w, h, d, seed, j = 0.08) => { const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.round(x * 50) * 3 + Math.round(y * 50) * 7 + Math.round(z * 50) * 13 + seed; p.setXYZ(i, x + (rnd(k) - 0.5) * j * w, y + (rnd(k + 1) - 0.5) * j * h, z + (rnd(k + 2) - 0.5) * j * d) } const q = g.toNonIndexed(); q.computeVertexNormals(); return q }
  const coil = Array.from({ length: 34 }, (_, i) => [Math.cos(i * 0.85) * 0.09, i * 0.0145, Math.sin(i * 0.85) * 0.09]), fine = new Kit(), R = {}, F = {}, PARTS = ['eyes', 'antenna', 'mouth', 'ears', 'head']
  R.head = new Kit().add(rough(2.2, 1.9, 1.8, 3, 0.07), 1.25).add(box(0.5, 0.34, 0.04), 0.5, at(0.72, 0.62, 0.9, 0, 0, 0.2)).line(0.55, 0.66, 0.62, 0.66, 0.93, 0.05); R.eyes = new Kit().add(rough(0.42, 0.42, 0.2, 4), 0.03, at(-0.48, 0.14, 0.92)).add(rough(0.28, 0.24, 0.2, 5), 0.03, at(0.46, 0.1, 0.92)); R.mouth = new Kit().add(rough(0.8, 0.14, 0.14, 6), 0.03, at(0.04, -0.46, 0.92, 0, 0, 0.09)); R.ears = new Kit().add(rough(0.26, 0.6, 0.5, 7), 0.4, at(-1.2, 0, 0)).add(rough(0.26, 0.5, 0.5, 8), 0.4, at(1.2, -0.12, 0)); R.antenna = new Kit().add(rough(0.12, 0.5, 0.12, 9), 0.35, at(0.05, 0.2, 0, 0, 0, 0.35))
  F.head = new Kit().add(rbox(2.3, 1.98, 1.84, 0.62, 5), 1.0).add(plate(1.84, 1.24, 0.1, 0.44), 0.72, at(0, 0.0, 0.9)).add(plate(1.96, 1.36, 0.1, 0.5, 0.07), 0.12, at(0, 0, 0.89)); F.eyes = new Kit(); F.ears = new Kit(); for (const s of [-1, 1]) { F.eyes.add(sph(0.33, 24, 16), 1.4, at(s * 0.46, 0.14, 0.94, 0, 0, 0, 1, 1, 0.42)).add(tor(0.33, 0.045, 8, 28), 0.04, at(s * 0.46, 0.14, 0.96)).add(sph(0.19, 18, 12), 0.02, at(s * 0.43, 0.13, 1.07, 0, 0, 0, 1, 1, 0.4)).add(sph(0.06, 8, 6), 6, at(s * 0.43 + 0.07, 0.21, 1.15)); F.ears.add(cyl(0.46, 0.52, 0.2, 28), 0.42, at(s * 1.2, 0, 0, 0, 0, Math.PI / 2)).add(cyl(0.29, 0.29, 0.18, 24), 1, at(s * 1.34, 0, 0, 0, 0, Math.PI / 2)) }
  F.mouth = new Kit().add(tor(0.4, 0.06, 8, 28, 2.2), 0.03, at(0, -0.12, 0.96, 0, 0, Math.PI + 0.47)); F.antenna = new Kit().add(cyl(0.19, 0.25, 0.13, 18), 0.3, at(0, 0.02, 0)).add(tube(coil, 0.03, 90, 5), 0.5).add(sph(0.19, 18, 12), 1.1, at(0, 0.66, 0))
  // Its stand: a collar on the straw.
  body.add(new Kit().add(lathe([[0, 0], [0.86, 0], [0.9, 0.1], [0.72, 0.24], [0.5, 0.34], [0.48, 0.7], [0, 0.7]], 28), 0.55).add(tor(0.5, 0.07, 8, 24), 0.95, at(0, 0.46, 0, Math.PI / 2)).add(tor(0.5, 0.07, 8, 24), 0.35, at(0, 0.6, 0, Math.PI / 2)).mesh())
  const geo = {}, part = {}, pop = {}; for (const p of PARTS) { geo[p] = [R[p].geo(), F[p].geo()]; const m = part[p] = new THREE.Mesh(geo[p][0], INK()); m.castShadow = m.receiveShadow = true; pop[p] = new Spring(1, 170, 0.22); head.add(m) } part.antenna.position.y = 0.93
  // The pen ring round the part that just got better.
  const RING = { eyes: [0, 0.14, 1.12, 1.05, 0.55], antenna: [0, 1.35, 0.3, 0.55, 0.6], mouth: [0, -0.42, 1.12, 0.62, 0.36], ears: [0, 0, 1.0, 1.66, 0.75], head: [0, 0, 1.0, 1.6, 1.3] }, ring = new Kit().add(tor(1, 0.028, 6, 60, TAU * 0.96), 2.2).mesh(false); head.add(ring)
  const hop = new Spring(0, 120, 0.3), wig = new Spring(0, 90, 0.12); let done = 0, since = 9, ry = 0, rx = 0, last = null, wink = 0
  const better = () => { if (done >= PARTS.length) { wink = 0.45; hop.v = 5; return } last = PARTS[done++]; since = 0; part[last].geometry = geo[last][1]; pop[last].x = 0.3; pop[last].v = 9; hop.v = 5; wig.v = 6 }
  return { root, hit: () => { hop.v = 8; wink = 0.5 }, wake(here) { if (here) better(); else hop.v = 4 }, reset() { done = 0; last = null; since = 9; for (const p of PARTS) part[p].geometry = geo[p][0] }, step(T, dt, on, P, here) {
    since += dt; if (here && on > 0.5 && since > 1.9 && done < PARTS.length) better() // staying pays too
    const h = hop.to(0, dt), sq = 1 - hop.v * 0.014; root.scale.setScalar(0.84); body.position.y = 0.4 + Math.abs(h) * 1.3; body.scale.set(2 - sq, sq, 2 - sq); ry = damp(ry, on > 0.3 ? clamp(P.x * 0.32, -0.55, 0.55) : Math.sin(T * 0.4) * 0.25, 7, dt); rx = damp(rx, on > 0.3 ? clamp((1.6 - P.y) * 0.16, -0.3, 0.3) : 0.08, 7, dt); head.rotation.set(rx, ry, Math.sin(T * 1.7) * 0.03 + (1 - on) * 0.07)
    for (const p of PARTS) part[p].scale.setScalar(pop[p].to(1, dt)); part.antenna.rotation.z = wig.to(0, dt) * 0.25 + Math.sin(T * 2.3) * 0.04; const b = (T * 0.36) % 1, shut2 = b < 0.03 || (b > 0.06 && b < 0.085); wink -= dt; part.eyes.scale.y *= shut2 || (wink > 0.15 && wink < 0.35) ? 0.1 : 1; part.eyes.position.y = 0.14 * (1 - part.eyes.scale.y)
    const r = last && RING[last]; ring.visible = !!r && since < 1.5 && on > 0.2; if (r) { const g = ss(0, 0.25, since), o = 1 - ss(1.1, 1.5, since); ring.position.set(r[0], r[1], r[2]); ring.scale.set(r[3] * (1.5 - 0.5 * g) , r[4] * (1.5 - 0.5 * g), Math.max(0.01, o)); ring.rotation.z = (1 - g) * 1.5 + (Math.floor(T * 5) % 3) * 0.03 }
  } }
}
/** For a project that has no object yet: a tied parcel with a label. */
function parcel(seed) {
  const root = new THREE.Group(), w = 2.3 + rnd(seed) * 0.6, h = 1.5 + rnd(seed + 1) * 0.6, k = new Kit(); k.add(rbox(w, h, 1.7, 0.07), 0.68, at(0, h / 2, 0)).add(box(w + 0.04, 0.09, 1.74), 1.3, at(0, h * 0.56, 0)).add(box(0.09, h + 0.04, 1.74), 1.3, at(-w * 0.16, h / 2, 0)); for (const s of [-1, 1]) k.add(tor(0.22, 0.04, 6, 18), 1.3, at(-w * 0.16 + s * 0.2, h * 0.56 + 0.06, 0.92, 0, 0, s * 0.4, 1.2, 0.7, 1)); k.add(sph(0.08, 8, 6), 1.3, at(-w * 0.16, h * 0.56, 0.92))
  k.add(plate(0.86, 0.5, 0.03, 0.06), 1.3, at(w * 0.24, h * 0.24, 0.88, 0, 0, -0.06)); for (let i = 0; i < 3; i++) k.line(w * 0.24 - 0.3, h * 0.24 + 0.13 - i * 0.12, w * 0.24 + 0.28 - i * 0.13, h * 0.24 + 0.1 - i * 0.12, 0.9, 0.035); root.add(k.mesh()); const hop = new Spring(0, 140, 0.25), sway = new Spring(0, 80, 0.15)
  return { root, hit() { hop.v = 7; sway.v = 5 }, wake() { hop.v = 4; sway.v = 3 }, step(T, dt, on) { root.position.y = Math.abs(hop.to(0, dt)) * 1.2; root.rotation.z = sway.to(0, dt) * 0.1; root.rotation.y = -0.15 + on * 0.08 } }
}
const OBJECTS = { 'christmas-map': snowGlobe, 'spotify-cli': gramophone, flowprompt: cardIndex, 'agent-evolve': robotHead }

// ---------------------------------------------------------------- the room

/** levels(i, n): loudness of the film's music, so the horn can follow it. ids: the projects kept here. */
function* building({ levels, ids = Object.keys(PROJECTS).filter((id) => PROJECTS[id].hold) } = {}) {
  const st = stage({ sky: 0x020202, sun: [-6.5, 6.2, 9.5], power: 2.5, ambient: 0.3, fill: 0.22, floor: 0.42, span: 14, lampPower: 46, lampSize: 2.7 }), { scene, lamp } = st, wood = makeWood(false); _wood = wood
  // --- where everything goes: the projects in a block in the middle, empty crates on top and to the sides
  const n = ids.length, cols = n <= 4 ? 2 : n <= 9 ? 3 : 4, rows = Math.max(2, Math.ceil(n / cols)), S = Math.min(1, 9.1 / (rows * CH), 14.4 / (cols * CW)), cw = CW * S, ch = CH * S, half = cols * cw / 2, BASE = FLOOR + 0.28, TOP = BASE + rows * ch
  const slots = []; for (let i = 0; i < rows * cols; i++) { const c = i % cols, r = rows - 1 - (i / cols | 0); slots.push({ id: ids[i], x: (c - (cols - 1) / 2) * cw + (rnd(i + 3) - 0.5) * 0.1, y: BASE + r * ch, z: FRONT + (rnd(i + 8) - 0.5) * 0.3, ry: (rnd(i + 14) - 0.5) * 0.05, s: S }) }
  const small = half * 2 / 4 / CW; for (let i = 0; i < 4; i++) slots.push({ x: (i - 1.5) * CW * small, y: TOP, z: FRONT - 0.5 - rnd(i) * 0.3, ry: [0.07, -0.05, 0.03, -0.1][i], s: small * 0.97 })
  for (const q of [-1, 1]) for (let i = 0; i < 2; i++) slots.push({ x: q * (half + 2.85 + i * 0.12), y: BASE + i * CH * 0.93, z: FRONT - 0.4 + i * 0.15, ry: -q * (0.3 - i * 0.12), s: 0.92 })
  const kinds = [0, 1, 2].map((k) => { const a = slots.filter((s, i) => (s.kind = i % 3) === k), m = swarm(crate(k), a.length, { each: true, mat: makeWoodEach() }); a.forEach((s, i) => { s.at = i }); scene.add(m); return m })
  for (const s of slots) { s.hop = new Spring(0, 150, 0.28); s.rock = new Spring(0, 110, 0.2); s.tone = 0.86 + rnd(s.x + s.y) * 0.2; s.lit = 0 }
  yield
  // --- the hull: skin, ribs with holes in them, stringers, pipes
  const h = new Kit(), out = vault(0), a = vault(0.02), b = vault(0.95); h.add(strip(out, -5.4, out, -50, true), 0.5)
  for (let z = -8.5, i = 0; z > -49; z -= 5.6, i++) { h.add(strip(b, z, b, z - 0.55, true), 1).add(strip(a, z, b, z, true), 0.72); const w = vault(0.5); for (let j = 1; j < N; j++) if (Math.hypot(w[j][0] - w[j - 1][0], w[j][1] - w[j - 1][1]) > 0.7) h.add(cyl(0.24, 0.24, 0.05, 12), 0.02, at(w[j][0], w[j][1], z, Math.PI / 2)) }
  for (const j of [3, 6, 9, 12, 18, 21, 24, 27]) { const [x, y] = vault(0.3)[j], l = j === 3 ? 30 : 44; h.add(box(0.24, 0.24, l), 0.8, at(x, y, -49.5 + l / 2)) } // the lowest one on the left stops short of the window
  for (const [x, y, r, t] of [[-11.2, 7.3, 0.34, 0.75], [-10.6, 8, 0.2, 1], [11.6, 5.2, 0.28, 0.75], [4.9, 11.15, 0.4, 0.8], [5.8, 10.9, 0.18, 1]]) { h.add(cyl(r, r, 44, 14, true), t, at(x, y, -27.5, Math.PI / 2)); for (let z = -11; z > -48; z -= 5.6) h.add(cyl(r + 0.08, r + 0.08, 0.35, 14), 0.35, at(x, y, z, Math.PI / 2)) }
  h.add(box(0.5, 0.75, 44), 0.6, at(-3.2, 10.7, -27.5)).add(box(1.0, 0.12, 44), 0.95, at(-3.2, 10.3, -27.5)).add(box(1.5, 0.7, 1.3), 0.8, at(-3.2, 9.95, -17.6)) // the rail the crane runs on
  for (let i = 0; i < 7; i++) h.add(box(28.4, 0.1, 5.3), 0.42 + rnd(i) * 0.14, at(0, FLOOR + 0.03, -15 - i * 5.6)); for (let i = 0; i < 30; i++) h.add(cyl(0.1, 0.1, 0.06, 8), 1, at(-9.6 + (i % 6) * 3.84, FLOOR + 0.1, -12.7 - (i / 6 | 0) * 5.6))
  yield
  // A round window in the left side, with Earth in it: where the white light comes from. From inside, the way back to the ship stands just there, so the film hides it (`port`).
  const WZ = -17.05, WY = 3.5, WX = -HW + 1.45, WR = 1.95; const port = new THREE.Group(), f = new Kit(); h.add(box(34, 26, 0.4), 0.3, at(0, 5, -49.6)); f.add(tor(WR + 0.2, 0.34, 10, 48), 1, at(WX, WY, WZ, 0, Math.PI / 2)).add(cyl(WR + 0.5, WR + 0.5, 1.8, 40), 0.5, at(WX - 0.95, WY, WZ, 0, 0, Math.PI / 2)); for (let i = 0; i < 12; i++) f.add(sph(0.11, 8, 6), 0.2, at(WX + 0.3, WY + Math.cos(i * TAU / 12) * (WR + 0.22), WZ + Math.sin(i * TAU / 12) * (WR + 0.22)))
  const shell = h.mesh(false); port.add(f.mesh(false)); scene.add(shell, port); for (const o of scene.children) if (o.isMesh) o.renderOrder = 2 // hull and floor are drawn after the cargo, so what it hides costs nothing
  const pane = new THREE.Mesh(new THREE.CircleGeometry(WR, 48), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); } void main(){ float d = length(v - vec2(1.6, -3.9)) - 3.9; vec2 c = floor(v * 5.), f = fract(v * 5.) - .5; float star = step(.8, h(c)) * smoothstep(.14, .05, length(f - (vec2(h(c + 3.), h(c + 7.)) - .5) * .6)); float cloud = .55 + .3 * step(.5, .5 + .5 * sin(v.x * 3.1 + sin(v.y * 7.) * 1.4 + v.y * 9.)); gl_FragColor = vec4(vec3(d < 0. ? mix(cloud, 1., smoothstep(-.2, 0., d)) * smoothstep(-3.6, -.1, d) : max(star * .8, .5 * exp(-d * 6.))), 1.); }' })); pane.position.set(WX + 0.02, WY, WZ); pane.rotation.y = Math.PI / 2; port.add(pane)
  yield
  // --- the rest of the cargo, nailed shut, along both sides and into the dark
  const cargo = []; for (let i = 0; i < 5; i++) for (const q of [-1, 1]) { const z = -28.5 - i * 4.1, s = 3 + rnd(i * 2 + q) * 0.8, x = q * (10.4 - rnd(i + q * 5) * 0.8); cargo.push([x, FLOOR + 0.08, z, s, q * 0.08]); if (rnd(i * 3 + q) > 0.25) cargo.push([x + q * 0.3, FLOOR + 0.08 + s, z, s * 0.8, -q * 0.15]); if (rnd(i * 5 + q) > 0.5) cargo.push([x - q * 3.3, FLOOR + 0.08, z - 0.6, 2.2, q * 0.3]) }
  cargo.push([-half - 2.6, BASE + CH * 1.86 + 0.02, -21.8, 1.7, 0.3], [-half - 4.3, BASE + CH * 1.86, -22.3, 1.2, -0.2], [half + 3.2, BASE + CH * 1.86, -21.9, 1.5, -0.35], [half * 0.84, TOP + CH * small, -21.4, 1.1, 0.25], [-half * 0.72, TOP + CH * small, -21.6, 1.0, -0.2], [-half * 0.72 + 1.2, TOP + CH * small, -21.8, 0.7, 0.4], [half + 5.9, FLOOR + 0.08, -19.2, 1.9, 0.5], [half + 5.8, FLOOR + 1.98, -19.3, 1.1, 0.2])
  const boxes = swarm(shut(), cargo.length, { each: true, mat: makeWoodEach() }); cargo.forEach(([x, y, z, s, r], i) => { put(boxes, i, x, y, z, 0, r, 0, s); boxes.tone(i, 0.6 + rnd(i) * 0.3) }); scene.add(boxes)
  yield
  // --- lashings, nets, rope, things leaning about
  const g = new Kit(), w = new Kit()
  for (const q of [-1, 1]) g.add(box(0.3, rows * ch + 1.2, 0.34), 0.5, at(q * (half + 0.24), BASE + rows * ch / 2 + 0.3, FRONT - 0.2)).add(box(0.46, 0.14, 0.5), 0.8, at(q * (half + 0.24), TOP + 0.95, FRONT - 0.2)) // two steel posts hold the block, and a strap runs across the top of every row
  for (let r = 0; r < rows; r++) { const y = BASE + r * ch + (CH - 0.42) * S; g.add(box(half * 2 + 0.7, 0.15, 0.05), 0.12, at(0, y, FRONT + 0.32)); const x = (r % 2 ? -1 : 1) * cw * 0.32; g.add(box(0.42, 0.22, 0.1), 0.6, at(x, y, FRONT + 0.37)).add(box(0.12, 0.42, 0.1), 0.6, at(x + 0.16, y, FRONT + 0.44, 0, 0, 0.3)).add(box(0.13, 0.7, 0.03), 0.12, at(x - 0.3, y - 0.38, FRONT + 0.36, 0, 0, 0.08)) }
  for (let i = 0; i < cols * 2; i++) w.add(plank(0.5, 0.26, 3.6, i, 2), IN + 0.7, at((i + 0.5 - cols) * cw / 2, FLOOR + 0.15, FRONT - 1.7))
  for (const q of [-1, 1]) { const x = q * (half + 2.9), y = BASE + CH * 1.86; for (const o of [-1.3, 1.3]) g.add(box(0.16, CH * 1.86, 0.04), 0.12, at(x + o + q * 0.05, BASE + CH * 0.93, FRONT + 0.05 + (o * q > 0 ? 0.35 : -0.35), 0, -q * 0.24, 0)) }
  // A net thrown over the right-hand stack.
  { const x0 = half + 0.9, y0 = BASE + CH * 1.86; net(g, (u, v) => { const x = x0 + u * 4.3, e = v * 6.2, over = Math.max(0, e - 2.6), sag = Math.sin(u * Math.PI * 3) * 0.12; return [x, y0 + 0.12 - over + (u > 0.3 && u < 0.72 && over === 0 ? 1.1 : 0) + sag * (over > 2 ? 1 : 0.3), FRONT - 2.9 + Math.min(e, 2.6) + 0.35 + (over ? 0.12 + sag : 0) - u * 0.5] }, 9, 9, 0.032, 0.95) }
  yield
  // Rope, a barrel, a lid and an iron bar against the crates.
  const coil = (x, z, r, m) => { for (let i = 0; i < m; i++) g.add(tor(r - (i % 2) * 0.05, 0.085, 7, 32), 0.75 + (i % 2) * 0.2, at(x + (rnd(i) - 0.5) * 0.08, FLOOR + 0.16 + i * 0.15, z, Math.PI / 2 + 0.03, 0, i)) }; coil(-half - 4.7, -17.6, 0.85, 5); coil(half + 3.9, -16.9, 0.7, 4); g.add(tube([[half + 3.3, FLOOR + 0.2, -16.6], [half + 2.4, FLOOR + 0.15, -16.2], [half + 1.7, FLOOR + 0.15, -16.9], [half + 0.8, FLOOR + 0.15, -16.4]], 0.085, 30, 7), 0.85)
  w.add(lathe([[0, 0], [0.82, 0], [0.98, 0.6], [1.04, 1.1], [0.98, 1.6], [0.82, 2.2], [0.7, 2.2], [0.7, 2.1], [0, 2.1]], 24), UP + 0.8, at(-half - 6.4, FLOOR + 0.08, -19.2)); for (const y of [0.3, 0.75, 1.5, 1.9]) g.add(tor(y === 0.3 || y === 1.9 ? 0.92 : 1.02, 0.05, 6, 28), 0.15, at(-half - 6.4, FLOOR + 0.08 + y, -19.2, Math.PI / 2, 0, 0, 1, 1, 2))
  { const lid = (x, z, r, s) => { for (let i = 0; i < 5; i++) w.add(plank(0.66 * s, 3.4 * s, 0.09, i + s * 9, 1), UP + 0.85 + rnd(i) * 0.2, at(x + (i - 2) * 0.7 * s, FLOOR + 1.62 * s, z, -0.24, 0, r)); for (const y of [0.7, 2.5]) w.add(plank(3.4 * s, 0.3, 0.09, y), 1, at(x, FLOOR + y * s, z + 0.32 - y * 0.24 * s + 0.12, -0.24, 0, r)) }; lid(half + 2.6, -18.75, 0.03, 0.62) }
  g.add(cyl(0.06, 0.06, 2.6, 8), 0.25, at(-half - 0.6, FLOOR + 1.3, FRONT + 0.75, -0.2, 0, 0.12)); scene.add(g.mesh(), w.mesh(true, wood))
  yield
  // --- what hangs: lamps that are off, a crane chain, a net full of sacks. They swing when the light goes past.
  const hangs = [], hang = (x, y, z, kit, long, free = 1) => { const o = new THREE.Group(); o.position.set(x, y, z); o.add(kit.mesh(true)); scene.add(o); hangs.push({ o, x: new Spring(0, 9.8 / long * 3, 0.05), z: new Spring(0, 9.8 / long * 3, 0.05), long, free, seed: hangs.length }) }
  const bulb = (l) => new Kit().add(cyl(0.03, 0.03, l, 6), 0.7, at(0, -l / 2, 0)).add(lathe([[0.1, 0.5], [0.2, 0.42], [0.24, 0.2], [0.5, 0.05], [1.02, -0.28], [1.05, -0.36]], 32), 0.85, at(0, -l, 0)).add(lathe([[1.03, -0.36], [0.98, -0.28], [0.46, 0.02], [0.05, 0.1]], 32), 0.35, at(0, -l, 0)).add(tor(1.04, 0.035, 6, 36), 1.1, at(0, -l - 0.36, 0, Math.PI / 2)).add(sph(0.2, 14, 10), 0.5, at(0, -l - 0.22, 0)).add(cyl(0.11, 0.14, 0.2, 10), 0.2, at(0, -l - 0.02, 0))
  hang(-half - 4.6, 11.5, -18, bulb(5.4), 5); hang(half + 1.3, 12, -18.2, bulb(4.9), 5); hang(-half - 2.2, 12, -29, bulb(4.2), 4.4); hang(half + 3.4, 12, -30, bulb(4), 4.4)
  hang(-3.2, 9.7, -17.6, chain(new Kit(), 0, 0, 0, 4).add(rbox(0.7, 0.8, 0.4, 0.12), 0.75, at(0, -2.75, 0)).add(tor(0.36, 0.11, 8, 22, 4.1), 0.95, at(0, -3.5, 0, 0, 0, -2.6)).add(cyl(0.1, 0.1, 0.3, 8), 0.9, at(0, -3.2, 0)), 3)
  hang(-12, 9.4, -19, chain(new Kit(), 0, 0, 0, 20, 0.17), 8, 0.6); hang(12.3, 8.6, -21, chain(new Kit(), 0, 0, 0, 16, 0.17), 7, 0.6)
  { const k = new Kit(), R = (v) => 1.75 * Math.sin(Math.PI * Math.min(1, v * 0.94 + 0.06) ** 1.5) ** 0.72; net(k, (u, v) => { const a = u * TAU, r = R(v) + 0.05; return [Math.cos(a) * r, -1.4 - v * 3.7, Math.sin(a) * r] }, 14, 8, 0.04, 1.1, 20); k.add(sph(1.05, 18, 12), 0.62, at(-0.5, -3.9, 0.3, 0, 0, 0.3, 1, 0.8, 0.9)).add(sph(0.95, 18, 12), 0.75, at(0.6, -3.7, 0.2, 0, 0, -0.4, 1, 0.85, 0.9)).add(rbox(1.2, 1, 1, 0.1), 0.85, at(0.05, -2.9, 0.1, 0.2, 0.5, 0.35)).add(tor(0.16, 0.06, 6, 14), 0.9, at(0, -1.25, 0)).add(cyl(0.045, 0.045, 1.3, 6), 0.8, at(0, -0.6, 0)); hang(half + 6.2, 10.4, -22.5, k, 4.5) }
  yield
  // Dust, which only shows where there is light.
  const DN = 320, dp = new Float32Array(DN * 3); for (let i = 0; i < DN; i++) dp.set([(rnd(i) - 0.5) * 24, FLOOR + rnd(i + 0.3) * 14, -11 - rnd(i + 0.7) * 14], i * 3); const du = { uT: { value: 0 }, uYou: { value: V() }, uOn: { value: 0 }, uPx: inkU.uSpacing }, dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3))
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: du, vertexShader: 'uniform float uT, uPx, uOn; uniform vec3 uYou; varying vec4 vC; void main(){ vec3 p = position; p += vec3(sin(uT * .21 + p.y * 3.), sin(uT * .17 + p.x * 2.), sin(uT * .13 + p.z)) * .7; float near = uOn * exp(-dot(p - uYou, p - uYou) * .09); vC = vec4(mix(vec3(.75), vec3(1., .6, .28), min(1., near * 3.)), .2 + .8 * near); vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(uPx * 4.5 * (.6 + fract(position.x * 7.)) / -m.z, 1., 7.); }', fragmentShader: 'varying vec4 vC; void main(){ gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(.5, .25, length(gl_PointCoord - .5))); }' })); dust.frustumCulled = false; scene.add(dust)
  // Wood wool that flies when a crate is pressed.
  const BITS = 28, bits = swarm(new Kit().add(box(0.42, 0.045, 0.045), 1.2).geo(), BITS, { cast: false }), fly = Array.from({ length: BITS }, () => ({ p: V(), v: V(), a: 9 })); for (let i = 0; i < BITS; i++) put(bits, i, 0, -50, 0); scene.add(bits)

  yield
  // --- the projects
  const kept = slots.filter((s) => s.id); for (const [i, s] of kept.entries()) { yield; s.thing = OBJECTS[s.id] ? OBJECTS[s.id](levels) : parcel(i * 3.7); s.seat = new THREE.Group(); s.seat.add(s.thing.root); scene.add(s.seat); s.on = 0 }
  let sel = null, over = null, flash = 0, here = false, been = false, hereFor = 0, phone = false; const A = V(), L = V(), me = V(1e3, 1e3, 0), ray = V()
  /** The project whose crate is at x, y on the crates' front. `room`: how far outside its crate still counts. */
  const crateAt = (x, y, room) => { let best = null, bd = room; for (const s of kept) { const d = Math.max(Math.abs(x - s.x) - cw / 2, Math.abs(y - s.y - ch / 2) - ch / 2); if (d < bd) { bd = d; best = s } } return best }
  const step = (T, dt, P, vel, aim, live) => {
    aim(FRONT, A); if (live > 0.5) been = true; else if (been && live < 0.1) here = been = false; hereFor = live > 0.5 ? hereFor + dt : 0
    if (!over || Math.max(Math.abs(A.x - over.x) - cw / 2, Math.abs(A.y - over.y - ch / 2) - ch / 2) > 0.22 * S) { const was = over; over = crateAt(A.x, A.y, 0.35); if (over && over !== was) { over.thing.wake?.(here); over.hop.v += 1.2; over.rock.v += 0.5 * Math.sign(vel.x || 1) } } if (over && hereFor > 0.25) sel = over
    for (const s of slots) {
      const near = !s.id && Math.abs(A.x - s.x) < CW * s.s / 2 && Math.abs(A.y - s.y - CH * s.s / 2) < CH * s.s / 2; if (near && !s.lit) { s.hop.v += 1.6; s.rock.v += 0.8 * Math.sign(vel.x || 1) } s.lit = near
      const y = Math.abs(s.hop.to(0, dt)) * 0.5, r = s.rock.to(0, dt) * 0.12; put(kinds[s.kind], s.at, s.x, s.y + y + Math.abs(r) * 0.9, s.z, 0, s.ry, r, s.s * 0.985); kinds[s.kind].tone(s.at, s.tone)
      if (!s.id) continue; s.on = damp(s.on, s === over ? 1 : 0, 7, dt); s.seat.position.set(s.x, s.y + y + Math.abs(r) * 0.9 + 0.52 * s.s, s.z - 1.35 * s.s); s.seat.rotation.set(0, s.ry, r); s.seat.scale.setScalar(s.s); L.copy(P).sub(s.seat.position).divideScalar(s.s); s.thing.step(T, dt, s.on, L, here)
    }
    for (const c of hangs) { const d = Math.exp(-((P.x - c.o.position.x) ** 2 + (P.y - c.o.position.y + c.long) ** 2) * 0.12) * dt * 0.09 * c.free; c.x.v += clamp(vel.x, -30, 30) * d; c.z.v += clamp(vel.y, -30, 30) * d; c.o.rotation.set(c.z.to(0, dt) + Math.sin(T * 0.5 + c.seed) * 0.012, 0, c.x.to(0, dt) + Math.sin(T * 0.62 + c.seed * 2) * 0.016) }
    flash = Math.max(0, flash - dt * 2.4); lamp.light.intensity *= 1 + flash * 1.6; lamp.glow.scale.multiplyScalar(1 + flash * 0.7)
    if (fly[0].a < 3) { fly.forEach((f, i) => { f.a += dt; f.v.y -= 11 * dt; f.v.multiplyScalar(1 - 1.4 * dt); f.p.addScaledVector(f.v, dt); if (f.p.y < FLOOR + 0.1) { f.p.y = FLOOR + 0.1; f.v.set(0, 0, 0) } const s = 1 - ss(2.2, 2.9, f.a); put(bits, i, f.p.x, f.p.y, f.p.z, f.a * 5 + i, i, f.v.y === 0 ? 0 : f.a * 4 + i, Math.max(0.001, s)) }) }
    du.uT.value = T; du.uYou.value.copy(P); du.uOn.value = live
  }
  // From outside, a light no one can see goes from crate to crate, so there is always something stirring.
  const ghost = (T, o) => { const s = kept[Math.floor(T / 2.6) % Math.max(1, kept.length)]; return s ? o.set(s.x + Math.sin(T * 1.3) * 0.7, s.y + ch * 0.55, LIGHT) : o.set(0, 0, LIGHT) }
  const it = world({ stage: st, centre: V(0, -0.3, -21), plane: LIGHT, ghost, ghostSpeed: 5, enter() { sel = over = null; here = true; for (const s of kept) s.thing.reset?.() }, step, readout: () => '' })
  const aspect = () => (typeof innerWidth === 'undefined' ? 1.8 : innerWidth / innerHeight)
  const wide = () => Math.max(0.425, (half + 0.4) / (16.6 * aspect() * 0.72)) // half the height of the picture, one metre away
  return Object.assign(it, {
    dark: true, lesson: 'crates', ids, port, picked: () => sel?.id ?? null,
    /** A press. from, dir: the line of sight under the finger, since the light itself lags behind it. Returns the project pressed, or null. */
    tap(from, dir) {
      if (from && dir) { const k = (FRONT - from.z) / Math.min(-1e-3, dir.z); ray.copy(from).addScaledVector(dir, k) } else ray.copy(A)
      const s = crateAt(ray.x, ray.y, 0.35); if (!s) return null; if (over !== s) { over = s; s.thing.wake?.(true) } sel = s; s.hop.v += 4.5; s.rock.v += 2.2 * (ray.x > s.x ? -1 : 1); s.thing.hit?.(); flash = 1; for (const o of slots) if (o !== s && Math.hypot(o.x - s.x, o.y - s.y) < 6) o.hop.v += 0.9
      fly.forEach((f, i) => { f.a = 0; f.p.set(s.x + (rnd(i) - 0.5) * cw * 0.7, s.y + 0.9 * s.s, FRONT + 0.1); f.v.set((rnd(i + 30) - 0.5) * 6, 3 + rnd(i + 60) * 5, 1 + rnd(i + 90) * 4) }); return s.id
    },
    /** Upright phones: the crates fill the width in the upper part, over the panel. Wide screens: a little right of the middle, beside it. */
    view({ x = 0, y = 0, slim = false }) {
      phone = slim; const a = aspect()
      if (slim) { const D = 20, t = (half + 0.95) / (D * a), l = V(x * 0.3, 0, FRONT); l.y = (BASE + TOP + 2) / 2 - 0.27 * t * D; return { p: V(x * 0.9, 0.9 + y * 0.8, FRONT + D), l, fov: 2 * Math.atan(t) * 180 / Math.PI / 1.42 } } // the film makes every angle 1.42 times wider on a phone
      const t = wide(), right = Math.min(1.9, 0.11 * a * t * 16.6); return { p: V(x * 2.4 - 0.4, 1.7 + y * 1.1, FRONT + 16.6), l: V(-right + x * 0.5, 1.05 + y * 0.3, FRONT), fov: 2 * Math.atan(t) * 180 / Math.PI }
    },
    /** He floats beside the crates, or over them where the picture is narrow, never in front of them. */
    you(t) { return phone || aspect() < 1.4 ? { p: V(half * 0.3, TOP + CH * small + 1.15 + Math.sin(t * 0.7) * 0.12, FRONT + 0.6), turn: 0.5 } : { p: V(Math.min(6.4, 8.6 * wide() * aspect() * 0.74), 1.0 + Math.sin(t * 0.7) * 0.16, -12.2), turn: 0.55 + 0.05 * Math.sin(t * 0.4) } },
  })
}
/** Built in small bites: next() does one and says whether that was the last, all() does what is left and gives the world. */
export function theHold(o) { const g = building(o); let r = {}; const next = () => { if (!r.done) r = g.next(); return r.done }; return { next, all() { while (!next()); return r.value } } }
let _each = null; const makeWoodEach = () => (_each ||= makeWood(true))
