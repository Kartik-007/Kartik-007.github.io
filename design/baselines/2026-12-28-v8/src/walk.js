// How he gets from the chair to the window. The feeling is curiosity, with a little disbelief: he goes still, looks before he moves,
// stands up without taking his eyes off the light, takes two careful steps, stops to be sure, then hurries, and touches the glass.
// Feet are planted in the room and the body is carried over them, so nothing slides. All times are seconds with the button held.
import * as THREE from 'three'
import { clamp, lerp, ss } from './util.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { sin, cos, PI, sqrt, max, min, abs, exp } = Math
/** Smooth curve through [t, value] keys that never overshoots, so a pause is a real pause. */
function keys(...k) {
  const n = k.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]))
  for (let i = 0; i < n; i++) { const a = d[i - 1] ?? 0, b = d[i] ?? 0; m.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b)) }
  return (t) => { if (t <= k[0][0]) return k[0][1]; if (t >= k[n - 1][0]) return k[n - 1][1]; let i = 0; while (t > k[i + 1][0]) i++; const h = k[i + 1][0] - k[i][0], s = (t - k[i][0]) / h, s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * k[i][1] + (s3 - 2 * s2 + s) * h * m[i] + (3 * s2 - 2 * s3) * k[i + 1][1] + (s3 - s2) * h * m[i + 1] }
}

/** Where he can wait if the visitor lets go: in the chair, on his feet, halfway, at the glass. */
export const RESTS = [0, 2.95, 5.2, 9.25], OPEN = [9.35, 10.5], LIFT = 10.2, END = 13.6, LANDINGS = [1.02, 1.22, 3.82, 4.66, 5.98, 6.5, 7.04, 7.68, 8.3]
/** How far the camera has gone along its own path. */
export const cameraAt = keys([0, 0], [1.2, 0.02], [3, 0.1], [5.2, 0.19], [8.3, 0.335], [9.3, 0.35], [10.4, 0.34], [11.4, 0.35], [12.3, 0.55], [END, 1])
/** It also rises while he lifts off, so he goes out below it, not over it. */
export const cameraUp = keys([10.2, 0], [11.2, 0.62], [12, 0.5], [13, 0])
/** From the window sill out into the night. */
export const outside = { x: keys([LIFT, 1.12], [END, 1.15]), y: keys([LIFT, 0.945], [11.3, 1.3], [12.1, 1.35], [END, 1.8]), z: keys([LIFT, -1.58], [11.0, -1.66], [11.7, -3], [12.5, -7.5], [END, -18]), lie: keys([10.3, 0], [11.25, 1]) }
const path = new THREE.CatmullRomCurve3([V(-1.1, 0, -0.77), V(-0.4, 0, -0.62), V(0.5, 0, -0.82), V(1.12, 0, -1.58)], false, 'centripetal'), LEN = path.getLength()
const yawAt = keys([2.85, 0], [3.4, -0.4], [3.95, -1.05], [4.75, -1.38], [5.3, -1.3], [6.2, -1.32], [6.9, -1.02], [7.6, -0.45], [8.35, -0.04])

// ---------- footsteps: which foot, when it lifts, when it lands, how far along the way ----------
const WALK = [['R', 3.15, 3.82, 0.36], ['L', 4.0, 4.66, 0.7], ['R', 5.42, 5.98, 1.18], ['L', 6.0, 6.5, 1.7], ['R', 6.53, 7.04, 2.18], ['L', 7.12, 7.68, LEN - 0.03], ['R', 7.82, 8.3, LEN]]
const place = (S, d, yaw) => { const p = path.getPointAt(clamp(d / LEN)), o = S === 'R' ? 0.095 : -0.095; return { x: p.x + cos(yaw) * o, z: p.z - sin(yaw) * o, yaw } }
const plan = { R: [{ x: -0.96, z: -1.12, yaw: -0.2, on: -9 }, { x: -1.0, z: -0.79, yaw: -0.12, off: 0.75, on: 1.02 }], L: [{ x: -1.24, z: -1.05, yaw: 0.2, on: -9 }, { x: -1.21, z: -0.73, yaw: 0.14, off: 0.95, on: 1.22 }] }
const carried = [[2.5, 0]], far = { R: 0, L: 0 }
for (const [S, off, on, d] of WALK) { const yaw = yawAt(on + 0.2) - (S === 'R' ? 0.13 : -0.13); plan[S].push({ ...place(S, d, yaw), off, on }); far[S] = d; carried.push([on + 0.02, (far.R + far.L) / 2]) }
carried.splice(3, 0, [5.3, carried[2][1] + 0.05]) // while he waits, his weight creeps towards the light
const along = keys(...carried)

const HEEL = 0.055, SOLE = 0.082
/** Ankle position, turn and tilt of one foot. The heel peels off before the step and lands first after it. */
function foot(S, t) {
  const l = plan[S]; let i = l.length - 1; while (i > 0 && t < l[i].off) i--
  const a = l[i], b = l[i + 1], slide = i === 0, out = { x: a.x, y: SOLE, z: a.z, yaw: a.yaw, pitch: 0, air: 0 }; let from = l[i - 1]
  const roll = (k) => { out.x -= sin(out.yaw) * 0.055 * k; out.z -= cos(out.yaw) * 0.055 * k } // the foot rolls over its toes, so the ankle goes forward
  if (from && t < a.on) { // in the air
    const k = (t - a.off) / (a.on - a.off), e = k * k * (3 - 2 * k) * 0.75 + k * 0.25, long = Math.hypot(a.x - from.x, a.z - from.z), high = i === 1 ? 0.018 : 0.03 + long * 0.075
    out.air = sin(PI * k); out.x = lerp(from.x, a.x, e); out.z = lerp(from.z, a.z, e); out.yaw = lerp(from.yaw, a.yaw, ss(0, 0.9, k)); const peel = i === 1 ? 0 : 0.5, strike = i === 1 ? 0 : 0.2 * clamp(long / 0.6)
    out.pitch = lerp(-peel * (1 - ss(0, 0.6, k)), strike, ss(0.45, 0.95, k)); out.y = SOLE + high * sin(PI * k) ** 1.2 + 0.055 * (peel / 0.5) * (1 - ss(0, 0.5, k)) + strike * HEEL * k; if (peel) roll(1 - ss(0, 0.5, k)); return out
  }
  const land = from && i > 1 ? 1 - ss(0, 0.13, t - a.on) : 0; if (land > 0) { out.pitch = 0.2 * land * clamp(Math.hypot(a.x - from.x, a.z - from.z) / 0.6); out.y += out.pitch * HEEL }
  if (b && !slide && i >= 1) { const k = ss(b.off - 0.3, b.off, t); if (k > 0) { out.pitch = -0.5 * k; out.y = SOLE + 0.055 * k; roll(k) } }
  return out
}

// ---------- the body ----------
const hipX = keys([0, -1.1], [2.5, -1.1]), hipZ = keys([0, -0.72], [0.62, -0.72], [1.2, -0.5], [1.5, -0.53], [2.15, -0.74], [2.5, -0.77]), hipY = keys([0, 0.62], [1.32, 0.62], [1.6, 0.665], [2.2, 0.9], [2.6, 0.94])
/** Forward lean. He sits up when he hears it, throws his weight forward to stand, and cranes towards the light when he stops. */
const lean = keys([0, 0.33], [0.28, 0.33], [0.62, 0.1], [1.0, 0.2], [1.5, 0.98], [1.75, 0.92], [2.35, 0.2], [2.8, 0.06], [3.6, 0.12], [4.6, 0.08], [4.95, 0.02], [5.35, 0.22], [6, 0.2], [7, 0.24], [7.9, 0.12], [8.4, 0.08], [9.2, 0.24])
const tiltHead = keys([2.3, 0], [2.85, -0.17], [3.5, -0.1], [4.7, -0.02], [5.15, 0.2], [5.6, 0.06], [8.2, 0], [9.0, -0.14])
const eager = keys([3, 0.1], [4.6, 0.16], [5.4, 0.2], [6.1, 0.85], [7.2, 0.75], [8, 0]) // how freely the arms swing
const desk = keys([0.5, 0], [0.85, 1], [1.95, 1], [2.3, 0]), trail = keys([2.0, 0], [2.4, 1], [3.7, 1], [4.2, 0]), glass = keys([7.95, 0], [8.8, 1]), raise = keys([4.5, 0], [5.1, 1], [5.6, 0.25], [6.2, 0])

const LEG = 0.842, hipAt = (t) => {
  if (t < 2.5) return { x: hipX(t), z: hipZ(t) }
  const p = path.getPointAt(clamp(along(t) / LEN)), y = yawAt(t), a = foot('R', t), b = foot('L', t), w = 0.032 * (b.air - a.air); return { x: p.x + cos(y) * w, z: p.z - sin(y) * w }
}
// Hip height: as tall as both legs allow at every moment, then smoothed. The rise and fall of a real walk comes out of this by itself.
const STEP = 1 / 60, N = Math.ceil(LIFT / STEP) + 60, raw = [], tall = []
for (let i = 0; i < N; i++) {
  const t = i * STEP, h = hipAt(t), y = yawAt(t); let top = lerp(hipY(t), 0.948, ss(2.4, 2.8, t))
  if (t > 1.9) for (const [S, s] of [['R', 1], ['L', -1]]) { const f = foot(S, t), jx = h.x + cos(y) * 0.1 * s, jz = h.z - sin(y) * 0.1 * s, r = Math.hypot(f.x - jx, f.z - jz); top = min(top, f.y + sqrt(max(0.05, LEG * LEG - r * r)) + 0.03) }
  raw.push(top)
}
for (let i = 0; i < N; i++) { let a = 0, b = 0; for (let k = -5; k <= 5; k++) { const w = exp(-k * k / 9); a += (raw[clamp(i + k, 0, N - 1)]) * w; b += w } tall.push(a / b) }
const height = (t) => { const f = clamp(t / STEP, 0, N - 1.001), i = f | 0; return lerp(tall[i], tall[i + 1], f - i) }

export const chairAt = (t) => ({ back: t < 1.3 ? hipZ(t) + 0.72 : lerp(hipZ(1.3) + 0.72, 0.64, 1 - (1 - clamp((t - 1.3) / 1.2)) ** 3), turn: 0.5 * ss(1.4, 2.9, t) })
export const feetAt = (t) => [foot('R', t), foot('L', t)]
/** Pelvis in the room, and which way he faces. */
export function rootAt(t) { const h = hipAt(t); return { x: h.x, y: height(t), z: h.z, yaw: yawAt(t) } }

/** Fills a Pose for moment t of the walk. `now` is real time, which keeps him breathing while he waits. */
export function perform(P, t, now, open = 0) {
  const r = rootAt(t), c = cos(r.yaw), s = sin(r.yaw), here = (x, y, z) => { const dx = x - r.x, dz = z - r.z; return V(dx * c - dz * s, y - r.y, dx * s + dz * c) }, dir = (x, y, z) => V(x * c - z * s, y, x * s + z * c)
  const L = lean(t), fr = foot('R', t), fl = foot('L', t), roll = 0.05 * (fr.air - fl.air), up = ss(1.6, 2.4, t), lead = clamp(yawAt(t + 0.3) - r.yaw, -0.45, 0.45), idle = sin(now * 0.9) * 0.012 * up, sway = 0.09 * eager(t) * clamp((here(fr.x, 0, fr.z).z - here(fl.x, 0, fl.z).z) / 0.4, -1, 1)
  P.rot('hips', -L * 0.38, sway, roll + idle).rot('spine', -L * 0.3, lead * 0.4 - sway * 0.8, -roll * 0.6 - idle).rot('chest', -L * 0.32, lead * 0.6 - sway * 1.1, -roll * 0.5).rot('neck', L * 0.36, lead * 0.3).rot('head', L * 0.34, 0, tiltHead(t))
  for (const [S, q] of [['R', 1], ['L', -1]]) {
    const f = S === 'R' ? fr : fl, rel = f.yaw - r.yaw, knee = V(q * lerp(0.25, 0.1, up) - sin(rel) * 0.7, lerp(0.3, 0.1, up), -1)
    P.reach('leg', S, here(f.x, f.y, f.z), knee).flatFoot(S, -q * rel, f.pitch)
    // arms: hands stop typing, push off the desk, one hand keeps hold of it, then a small careful swing that grows as he hurries
    const other = S === 'R' ? fl : fr, swing = clamp(here(other.x, 0, other.z).z / 0.32, -1, 1) * eager(t), care = 1 - eager(t)
    const hang = V(q * (0.245 + 0.02 * care), 0.42 - 0.465 + 0.03 * care - 0.05 * abs(swing), 0.0 + swing * 0.27 - 0.07 - 0.07 * care), at = V(q * 0.105, 0.792 - r.y, 0).add(here(r.x, r.y, -1.12).setX(0)), T = at.clone(), D = V(-q * 0.22, -0.16, -1), F = V(-q * 0.12, -1, 0.1); let curl = 0.36
    const to = (w, p, d, f2, cu) => { if (w <= 0) return; T.lerp(p, w); D.lerp(d, w); F.lerp(f2, w); curl = lerp(curl, cu, w) }
    to(ss(0.1, 0.4, t) * 0.999, V(q * 0.13, 0.80 - r.y, at.z + 0.02), V(-q * 0.2, -0.1, -1), V(0, -1, 0), 0.22)
    to(desk(t), here(-1.1 + q * 0.27, 0.82, -1.17), dir(-q * 0.25, -0.3, -1), dir(0, -1, 0.1), 0.35)
    to(ss(1.95, 2.45, t), hang, V(-q * 0.03, -1, -0.16 - swing * 0.25), V(-q, 0, 0.12), 0.46)
    if (S === 'L') to(trail(t), here(lerp(-1.32, -0.82, ss(2.9, 4, t)), 0.87, -1.08), dir(0.25, -0.75, -0.55), dir(-0.3, -0.5, 0.5), 0.2)
    if (S === 'R') { to(raise(t) * 0.75, V(0.2, 0.17, -0.3), V(-0.15, 0.25, -1), V(-0.6, -0.7, 0), 0.4); to(glass(t), here(1.33 + 0.24 * ss(0, 0.45, open), 1.43, -2.02), dir(0.05, 1, -0.06), dir(0, 0, -1), 0.06) }
    P.reach('arm', S, T, V(q * 0.7, -0.9, 0.55)).aimHand(S, D, F).curl(S, curl)
  }
}
