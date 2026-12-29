// How he gets from the chair to the window and out of it. The feeling is curiosity, with a little disbelief: he goes still, rises with his eyes on the light,
// takes one step before he knows it, catches himself, then hurries, puts a hand on the glass, slides it open and pushes off.
// Feet are planted in the room and the body is carried over them. How feet roll, knees bend and legs swing comes from measured walks (gait.js). All times are seconds with the button held.
import * as THREE from 'three'
import { clamp, lerp, ss } from './util.js'
import { ankle, roll, footPitch, kneeAngle, offAt, strideLength, under, soft, newFoot, THIGH, SHIN, HIP, SIDE, SOLE } from './gait.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { sin, cos, PI, sqrt, max, min, abs, exp } = Math
/** Smooth curve through [t, value] keys that never overshoots, so a pause is a real pause. */
function keys(...k) {
  const n = k.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]))
  for (let i = 0; i < n; i++) { const a = d[i - 1] ?? 0, b = d[i] ?? 0; m.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b)) }
  return (t) => { if (t <= k[0][0]) return k[0][1]; if (t >= k[n - 1][0]) return k[n - 1][1]; let i = 0; while (t > k[i + 1][0]) i++; const h = k[i + 1][0] - k[i][0], s = (t - k[i][0]) / h, s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * k[i][1] + (s3 - 2 * s2 + s) * h * m[i] + (3 * s2 - 2 * s3) * k[i + 1][1] + (s3 - s2) * h * m[i + 1] }
}
/** Smooth curve with no jumps in its pull either (a natural spline): a body with weight moves like this. */
function glide(...k) {
  const n = k.length, h = [], c = new Array(n).fill(0), l = [1], u = [0], z = [0]; for (let i = 0; i < n - 1; i++) h.push(k[i + 1][0] - k[i][0])
  for (let i = 1; i < n - 1; i++) { const a = 3 * ((k[i + 1][1] - k[i][1]) / h[i] - (k[i][1] - k[i - 1][1]) / h[i - 1]); l[i] = 2 * (h[i] + h[i - 1]) - h[i - 1] * u[i - 1]; u[i] = h[i] / l[i]; z[i] = (a - h[i - 1] * z[i - 1]) / l[i] }
  for (let i = n - 2; i > 0; i--) c[i] = z[i] - u[i] * c[i + 1]
  return (t) => { if (t <= k[0][0]) return k[0][1]; if (t >= k[n - 1][0]) return k[n - 1][1]; let i = 0; while (t > k[i + 1][0]) i++; const s = t - k[i][0]; return k[i][1] + s * ((k[i + 1][1] - k[i][1]) / h[i] - h[i] * (2 * c[i] + c[i + 1]) / 3 + s * (c[i] + s * (c[i + 1] - c[i]) / (3 * h[i]))) }
}

// ---------- when ----------
/** Where he can wait if the visitor lets go: in the chair, after the step that surprised him, at the glass. */
export const RESTS = [0, 2.3, 4.95], END = 7.5
/** He pushes the chair back; his hand meets the glass; the window slides; his toes leave the floor; the suit grows; he lies flat and flies. */
export const RISE = 0.72, GLASS = 4.5, OPEN = [5.0, 5.55], LIFT = 6.0, SUIT = [5.75, 6.95], FLY = 6.62

// ---------- footsteps: where the ankle stands, which way the foot points, when it lands and leaves. v: the walk this step is like; lift: how much of its heel and toe roll it has; bow: how far it swings round the other foot; peel: from when to when the heel comes up while he waits, and how far ----------
const plan = {
  R: [{ x: -0.96, z: -1.12, yaw: -0.2, on: -9, off: 0.3 }, { x: -0.99, z: -0.8, yaw: -0.16, on: 0.56, off: 1.5, v: 0.8, lift: 0 }, { x: -0.72, z: -0.64, yaw: -0.98, on: 1.98, off: 2.99, v: 0.8, lift: 0.8 }, { x: 0.4, z: -0.64, yaw: -1.6, on: 3.37, off: 3.95, v: 1.35, lift: 1 }, { x: 1.25, z: -1.46, yaw: -0.2, on: 4.33, off: LIFT, v: 1.2, lift: 0.85, bow: 0.17 }],
  L: [{ x: -1.24, z: -1.05, yaw: 0.2, on: -9, off: 0.42 }, { x: -1.2, z: -0.75, yaw: 0.1, on: 0.68, off: 2.5, v: 0.8, lift: 0, peel: [1.72, 2.24, 0.5] }, { x: -0.17, z: -0.82, yaw: -1.32, on: 2.9, off: 3.46, v: 1.2, lift: 1 }, { x: 0.88, z: -1.13, yaw: -0.72, on: 3.84, off: 4.42, v: 1.25, lift: 1 }, { x: 1.02, z: -1.47, yaw: 0.13, on: 4.8, off: LIFT, v: 0.8, lift: 0.5 }],
}
export const LANDINGS = [...plan.R, ...plan.L].filter((f) => f.on > 0).map((f) => f.on).sort((a, b) => a - b)
const strideTime = (v) => strideLength(v) / v, G = newFoot(), G0 = newFoot(), G1 = newFoot(), TIPTOE = 0.95
/** One foot: ankle place, yaw, tilt, toe bend, and air: 0 on the floor, up to 1 in the middle of its swing. */
function foot(S, t, out = {}) {
  const l = plan[S]; let i = l.length - 1; while (i > 0 && t < l[i].on) i--
  const a = l[i], b = l[i + 1]
  if (!b || t < a.off || t >= LIFT) { // standing on it: it rolls down off its heel, and later up onto its toes
    let p = 0; if (a.lift) p = max(0, footPitch(min(0.2, (t - a.on) / strideTime(a.v)), a.v)) * a.lift
    if (b?.lift) { const q = offAt(b.v) - (a.off - t) / strideTime(b.v); if (q > 0.25) p += min(0, footPitch(q, b.v)) * b.lift } else if (!b) p -= TIPTOE * ss(LIFT - 0.24, LIFT, t) ** 1.3
    if (a.peel) p = min(p, -a.peel[2] * ss(a.peel[0], a.peel[1], t))
    roll(G, p); out.x = a.x - sin(a.yaw) * G.f; out.z = a.z - cos(a.yaw) * G.f; out.y = G.y; out.yaw = a.yaw; out.pitch = p; out.toe = G.toe; out.air = 0; return out
  }
  const k = (t - a.off) / (b.on - a.off), v = b.v, off = offAt(v), q = b.lift, L = strideLength(v), p = off + k * (1 - off); ankle(G, min(p, 0.99999), v); ankle(G0, off + 1e-5, v); ankle(G1, 0.99999, v)
  const e = q ? clamp((G.f + L * p - G0.f - L * off) / (G1.f + L - G0.f - L * off), 0, 1) : k * k * k * (10 - 15 * k + 6 * k * k), p0 = q ? min(0, footPitch(off, v)) * q : 0, p1 = q ? max(0, footPitch(0, v)) * q : 0
  out.pitch = G.pitch * q; out.toe = G.toe * q; roll(G0, p0); const x0 = a.x - sin(a.yaw) * G0.f, z0 = a.z - cos(a.yaw) * G0.f, y0 = G0.y; roll(G0, p1); const x1 = b.x - sin(b.yaw) * G0.f, z1 = b.z - cos(b.yaw) * G0.f, y1 = G0.y
  const s = sin(PI * k), dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz) || 1, w = (b.bow || 0) * s * s
  out.x = lerp(x0, x1, e) - dz / d * w; out.z = lerp(z0, z1, e) + dx / d * w; out.yaw = lerp(a.yaw, b.yaw, ss(0.02, 0.88, k)); out.air = s
  ankle(G0, off + 1e-5, v); const low = SOLE + 0.025 * s, least = under(out) + 0.01 * s; out.y = least + soft(-least + lerp(low, G.y, q) + (1 - k) * (1 - k) * (y0 - lerp(SOLE, G0.y, q)) + k * k * (y1 - lerp(SOLE, G1.y, q)), 0.014 * s); return out
}

// ---------- the body, worked out once ----------
// At each landing the pelvis is halfway between the feet, as measured walks have it. In between it glides and never stops.
const PX = glide([0, -1.1], [0.9, -1.1], [1.4, -1.095], [1.98, -0.945], [2.3, -0.82], [2.55, -0.735], [2.9, -0.44], [3.37, 0.115], [3.84, 0.65], [4.33, 1.055], [4.8, 1.14], [5.1, 1.145], [6, 1.15], [END, 1.15])
const PZ = glide([0, -0.72], [0.55, -0.7], [0.95, -0.655], [1.4, -0.745], [1.98, -0.72], [2.3, -0.7], [2.55, -0.705], [2.9, -0.73], [3.37, -0.735], [3.84, -0.9], [4.33, -1.27], [4.8, -1.44], [5.1, -1.46], [5.45, -1.46], [5.72, -1.44], [6, -1.6], [6.2, -1.83], [6.4, -2.25], [6.62, -3.2], [6.95, -6], [END, -18])
const PY = glide([0, 0.62], [0.6, 0.62], [0.95, 0.63], [1.2, 0.72], [1.5, 0.865], [1.75, 0.94], [2, 0.95]), JUMP = glide([5.3, 0.95], [5.5, 0.89], [5.74, 0.775], [6, 1.035], [6.2, 1.28], [6.4, 1.41], [6.65, 1.49], [7, 1.6], [END, 1.8])
const YAW = keys([1.35, 0], [1.98, -0.68], [2.3, -0.86], [2.6, -1.05], [3.0, -1.4], [3.37, -1.44], [3.84, -1.02], [4.33, -0.42], [4.8, -0.03], [5.1, 0])
/** Forward lean. He sits up when he hears it, throws his weight forward to stand, draws back as he catches himself, and leans out to go. */
const LEAN = keys([0, 0.33], [0.18, 0.31], [0.5, 0.08], [0.68, 0.16], [1.02, 0.8], [1.14, 0.79], [1.65, 0.17], [1.98, 0.13], [2.3, 0.015], [2.6, 0.12], [3.0, 0.18], [3.8, 0.17], [4.35, 0.07], [4.75, 0.17], [5.3, 0.22], [5.72, 0.72], [6, 0.42], [6.35, 0.12], [END, 0])
const LIE = glide([0, 0], [5.8, 0], [6, 0.04], [6.2, 0.4], [6.45, 0.86], [6.75, 1.02], [7.1, 1], [END, 1])
/** Weight on the right leg, hip out to that side: how people stand when they wait. */
const EASY = keys([1.95, 0], [2.3, 1], [2.62, 0], [4.62, 0], [4.95, 1], [5.35, 0])

const HZ = 120, N = Math.ceil(END * HZ) + 2, track = () => new Float32Array(N), px = track(), py = track(), pz = track(), yaw = track(), lean = track(), drop = track(), twist = track(), arms = { R: track(), L: track() }, elbows = { R: track(), L: track() }
const blur = (a, secs) => { const r = Math.ceil(secs * HZ * 2.5), b = Float32Array.from(a), w = []; for (let k = -r; k <= r; k++) w.push(exp(-0.5 * (k / (secs * HZ)) ** 2)); for (let i = 0; i < N; i++) { let s = 0, q = 0; for (let k = -r; k <= r; k++) { const j = i + k < 0 ? 0 : i + k >= N ? N - 1 : i + k; s += b[j] * w[k + r]; q += w[k + r] } a[i] = s / q } return a }
const at = (a, t) => { const f = clamp(t * HZ, 0, N - 1.001), i = f | 0; return a[i] + (a[i + 1] - a[i]) * (f - i) }
{
  const F = { R: [], L: [] }, load = { R: track(), L: track() }, other = { R: 'L', L: 'R' }, end = Math.floor(LIFT * HZ)
  for (let i = 0; i < N; i++) { const t = i / HZ; for (const S of ['R', 'L']) F[S].push(foot(S, t)); px[i] = PX(t); pz[i] = PZ(t); yaw[i] = YAW(t); lean[i] = LEAN(t) }
  for (const S of ['R', 'L']) for (const a of plan[S]) for (let i = max(0, Math.floor(a.on * HZ)); i < min(N, a.off * HZ); i++) { const t = i / HZ; let on = 1, off = 1; for (const b of plan[other[S]]) { if (abs(b.off - a.on) < 0.35 && b.off > a.on) on = ss(a.on, b.off, t); if (abs(a.off - b.on) < 0.35 && a.off > b.on && a.off !== b.off) off = ss(a.off, b.on, t) } load[S][i] = on * off } // weight passes over while both feet are down
  for (let i = 0; i < N; i++) { const t = i / HZ, s = load.R[i] + load.L[i] || 1, w = (load.R[i] - load.L[i]) / s, go = ss(1.6, 2, t) * (1 - ss(4.75, 5.1, t)); drop[i] = w * 0.062 * go; twist[i] = w * 0.021 * go }
  blur(yaw, 0.05); blur(lean, 0.035); blur(drop, 0.06); blur(twist, 0.07)
  for (let i = 0; i < N; i++) { const c = cos(yaw[i]), s = sin(yaw[i]), t = i / HZ, w = twist[i] + 0.03 * EASY(t); px[i] += c * w; pz[i] -= s * w; twist[i] = 0 }
  // How far each leg reaches ahead gives the turn of the pelvis and the swing of the arms.
  const ahead = (S, i) => -((F[S][i].x - px[i]) * sin(yaw[i]) + (F[S][i].z - pz[i]) * cos(yaw[i]))
  for (let i = 0; i < N; i++) { const t = i / HZ; twist[i] = clamp((ahead('R', i) - ahead('L', i)) / 0.66, -1.1, 1.1) * ss(1.7, 2, t) * (1 - ss(5, 5.3, t)) } blur(twist, 0.03)
  // Pelvis height: whatever gives the leg he stands on the knee of a measured walk. Then no leg may be longer than it is.
  const sideAt = (S, i) => { const q = (S === 'R' ? 1 : -1) * SIDE, c = cos(yaw[i] + twist[i] * 0.085), s = sin(yaw[i] + twist[i] * 0.085); return Math.hypot(F[S][i].x - px[i] - c * q, F[S][i].z - pz[i] + s * q) }
  const tall = (S, i, knee) => { const D = sqrt(THIGH * THIGH + SHIN * SHIN + 2 * THIGH * SHIN * cos(knee)), r = sideAt(S, i), q = S === 'R' ? 1 : -1; return F[S][i].y + HIP + sqrt(max(0.04, D * D - r * r)) - q * SIDE * sin(drop[i] + 0.05 * EASY(i / HZ)) }
  const kneeOf = (S, t) => { const l = plan[S]; let i = l.length - 1; while (i > 0 && t < l[i].on) i--; const a = l[i], b = l[i + 1], v = a.lift ? a.v : 0.8, p = a.lift ? (t - a.on) / strideTime(v) : 0.35, q = b?.lift ? offAt(b.v) - (a.off - t) / strideTime(b.v) : 0; return p < 0.3 ? kneeAngle(p, v) : q > 0.38 ? kneeAngle(q, b.v) : max(0.07, kneeAngle(0.38, v)) }
  for (let i = 0; i < N; i++) { const t = i / HZ, a = load.R[i], b = load.L[i], s = a + b || 1; let y = PY(t); const walk = ss(1.6, 2, t); if (walk > 0 && i < end) y = lerp(y, (a * tall('R', i, kneeOf('R', t)) + b * tall('L', i, kneeOf('L', t))) / s, walk); py[i] = lerp(y, JUMP(t), ss(5.25, 5.45, t)) }
  blur(py, 0.04); for (let n = 0; n < 5; n++) { const cut = track(); for (let i = Math.floor(1.2 * HZ); i < end; i++) for (const S of ['R', 'L']) if (!F[S][i].air || F[S][i].y < 0.135) { const q = py[i] - tall(S, i, F[S][i].air ? 0.17 : 0.09); if (q > 0) for (let k = -5; k <= 5; k++) cut[i + k] = max(cut[i + k], q * 1.15) } blur(cut, 0.03); for (let i = 0; i < N; i++) py[i] -= cut[i] }
  // Arms hang from the shoulders and are swung by the walk: they lag, the forearm lags behind the upper arm, and they settle by themselves after he stops.
  for (const [S, q] of [['R', 1], ['L', -1]]) { let a = 0, va = 0, e = 0.3, ve = 0; for (let i = 0; i < N; i++) { const dt = 1 / HZ, w = 15.5, u = 12.5, sp = i > 1 && i < N - 1 ? -((px[i + 1] - 2 * px[i] + px[i - 1]) * sin(yaw[i]) + (pz[i + 1] - 2 * pz[i] + pz[i - 1]) * cos(yaw[i])) * HZ * HZ : 0; va += (w * w * (-0.045 - q * twist[i] * 0.29 - a) - 0.8 * w * va - clamp(sp, -4, 4) * 1.6) * dt; a += va * dt; ve += (u * u * (0.42 + 0.62 * a - e) - 1.1 * u * ve) * dt; e += ve * dt; arms[S][i] = a; elbows[S][i] = max(0.12, e) } }
}

export const feetAt = (t) => [foot('R', t), foot('L', t)]
/** Pelvis in the room, which way he faces, and how far he has tipped forward to fly (turn the root by -1.35 * lie round its own x). */
export function rootAt(t, out = {}) { out.x = at(px, t); out.y = at(py, t); out.z = at(pz, t); out.yaw = at(yaw, t); out.lie = t < 5.8 ? 0 : LIE(t); return out }
export const outside = { x: PX, y: JUMP, z: PZ, lie: LIE }
const seatOff = 0.98, seatZ = (t) => PZ(min(t, seatOff)) + 0.72
export const chairAt = (t) => ({ back: seatZ(t) + (t < seatOff ? 0 : 0.6 * (1 - (1 - clamp((t - seatOff) / 1.1)) ** 3)), turn: 0.5 * ss(seatOff, 2.3, t) })
/** How far the camera has gone along its own path. */
export const cameraAt = keys([0, 0], [0.8, 0.02], [1.8, 0.05], [2.5, 0.075], [3.4, 0.155], [4.4, 0.31], [4.95, 0.342], [5.7, 0.34], [6.35, 0.36], [6.8, 0.56], [END, 1])
/** It looks down a little while he walks, so you see his feet. */
export const cameraDown = keys([0.9, 0], [1.9, 0.26], [3.4, 0.28], [4.5, 0])
/** On a tall screen it also turns after him, or he would walk out of the picture. */
export const cameraFollow = keys([2.3, 0], [3.5, 0.62], [4.2, 0.62], [5.3, 0])
/** It also rises while he lifts off, so he goes out below it, not over it. */
export const cameraUp = keys([5.7, 0], [6.3, 0.62], [6.75, 0.5], [7.25, 0])

// ---------- the pose ----------
const R0 = {}, FT = { R: {}, L: {} }, T = V(), D = V(), F = V(), p1 = V(), d1 = V(), f1 = V(), knee = V(), pole = V(), idle = { t: -1, now: 0, k: 0 }
const tiltHead = keys([1.3, 0], [1.75, -0.1], [2.05, 0.02], [2.35, 0.17], [2.7, 0.03], [4.3, 0], [4.8, -0.12], [5.4, 0]), doubt = keys([1.95, 0], [2.3, 1], [2.55, 0.8], [2.95, 0])
const free = { R: (t) => (t < 3 ? ss(1.2, 1.62, t) : 1 - ss(4.02, GLASS, t) + ss(6.03, 6.3, t)), L: (t) => (t < 4 ? ss(2.32, 2.8, t) : 1 - ss(5.3, 5.6, t) + ss(6.03, 6.3, t)) } // 1: the arm just hangs; 0: the hand holds or touches something
/** Fills a Pose for moment t of the walk. `now` is real time, which keeps him breathing and shifting his weight while he waits. */
export function perform(P, t, now, open = 0) {
  const r = rootAt(t, R0), c = cos(r.yaw), s = sin(r.yaw), ca = cos(1.35 * r.lie), sa = sin(1.35 * r.lie)
  const dir = (o, x, y, z) => { const a = x * c - z * s, b = x * s + z * c; return o.set(a, y * ca - b * sa, y * sa + b * ca) }, here = (o, x, y, z) => dir(o, x - r.x, y - r.y, z - r.z)
  const dt = clamp(now - idle.now, 0, 0.1), wait = t === idle.t && t > 0; idle.k = lerp(idle.k, wait ? 1 : 0, 1 - exp(-dt * (wait ? 1.5 : 5))); idle.t = t; idle.now = now
  const L = at(lean, t), tw = at(twist, t), up = ss(1.1, 1.75, t), lead = clamp(at(yaw, t + 0.2) - r.yaw, -0.4, 0.4), easy = EASY(t), sway = (sin(now * 0.62) + 0.4 * sin(now * 1.37 + 1)) * idle.k, roll_ = at(drop, t) + 0.05 * easy + 0.012 * sway, turn = tw * 0.085, air = ss(LIFT, LIFT + 0.16, t)
  P.hip.set(0.011 * sway, -0.004 * abs(sway) - 0.003 * idle.k, 0.006 * sin(now * 0.41) * idle.k)
  P.rot('hips', -L * 0.38, turn, roll_).rot('spine', -L * 0.3, lead * 0.4 - turn * 0.8, -roll_ * 0.7).rot('chest', -L * 0.32, lead * 0.6 - turn * 0.95, -roll_ * 0.5 - 0.02 * easy).rot('neck', L * 0.33 + 0.3 * r.lie, -lead * 0.4 + turn * 0.4, roll_ * 0.1).rot('head', L * 0.33 + 0.42 * r.lie, -lead * 0.4 + turn * 0.35, tiltHead(t) + roll_ * 0.1)
  for (const [S, q] of SIDES) {
    const f = foot(S, t, FT[S]), rel = f.yaw - r.yaw - turn, limp = S === 'L' ? easy : 0 // the leg he isn't standing on goes soft
    if (air < 1) P.reach('leg', S, here(T, f.x, f.y, f.z), knee.set(q * lerp(0.25, 0.1, up) - sin(rel) * 0.55 - limp * 0.25, lerp(0.3, 0.1, up), -1)).flatFoot(S, -q * (f.yaw - r.yaw), f.pitch, f.toe)
    if (air > 0) { const k = ss(LIFT + 0.08, LIFT + 0.42, t); P.part('leg', S, air, () => P.leg(S, S === 'R' ? { fwd: lerp(-0.08, -0.1, k), out: 0.08, knee: lerp(0.06, 0.16, k), ankle: -0.95 } : { fwd: lerp(-0.02, 0.06, k), out: 0.1, knee: lerp(0.08, 0.46, k), ankle: -0.85 })).rot('toe' + S, f.toe * (1 - air)) }
    // arms: they hang and swing; on top of that the hands stop typing, push off the desk, hold on to it a moment, and later find the glass and the sill
    const d = S === 'R' ? doubt(t) : 0, w = clamp(1 - free[S](t)), fly = ss(LIFT + 0.12, LIFT + 0.55, t); let curl = lerp(0.42, 0.3, d)
    P.arm(S, { fwd: at(arms[S], t) + L * 0.85 + 0.16 * d - 0.3 * fly, out: 0.1 + 0.02 * easy + 0.55 * fly + 0.008 * sway, twist: 0.14 + 0.25 * d + 0.4 * fly, elbow: at(elbows[S], t) + 0.5 * d, wrist: 0.12 * at(arms[S], t - 0.1) + 0.12 * d })
    if (w > 0) {
      const z = here(p1, r.x, 0, -1.12).z; T.set(q * 0.105, 0.792 - r.y, z); D.set(-q * 0.22, -0.16, -1); F.set(-q * 0.12, -1, 0.1); let cu = 0.36
      const to = (k, cu1) => { if (k <= 0) return; T.lerp(p1, k); D.lerp(d1, k); F.lerp(f1, k); cu = lerp(cu, cu1, k) }
      p1.set(q * 0.13, 0.8 - r.y, z + 0.02); d1.set(-q * 0.2, -0.1, -1); f1.set(0, -1, 0); to(ss(0.06, 0.3, t), 0.22) // stops typing
      here(p1, -1.1 + q * 0.27, 0.82, -1.17); dir(d1, -q * 0.25, -0.3, -1); dir(f1, 0, -1, 0.1); to(ss(0.42, 0.72, t), 0.35) // both hands on the edge
      if (S === 'L') { here(p1, lerp(-1.33, -0.98, ss(1.5, 2.5, t)), 0.845, -1.1); dir(d1, 0.2, -0.6, -0.7); dir(f1, -0.1, -0.8, 0.4); to(ss(1.25, 1.7, t), 0.22) } // the left one lets go last
      else { here(p1, 1.36 + 0.23 * open, 1.45, -2.02); dir(d1, 0.05, 1, -0.06); dir(f1, 0, 0, -1); to(ss(3.9, 4, t), 0.06) }
      if (S === 'L' && t > 4) { T.set(-0.3, 0.1, -0.35); D.set(0.2, -0.3, -1); F.set(0, -1, 0); cu = 0.3 }
      here(p1, 1.15 + q * 0.3, 0.955, -2.0); dir(d1, q * 0.1, -0.35, -1); dir(f1, 0, -1, -0.15); to(ss(5.42, 5.7, t), 0.25) // on the sill, to push off
      P.part('arm', S, w, () => P.reach('arm', S, T, pole.set(q * 0.7, -0.9, 0.55)).aimHand(S, D, F)); curl = lerp(curl, cu, w)
    }
    P.curl(S, curl)
  }
}
const SIDES = [['R', 1], ['L', -1]]
