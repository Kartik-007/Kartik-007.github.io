// How people really walk and run, as numbers. figure.js uses it for the endless walk, walk.js for the few steps to the window.
//
// Walking: hip, knee and ankle turns at their key moments, each a straight line in speed. Moissenet, Leboeuf & Armand 2019, "Lower limb sagittal gait
//   kinematics can be predicted based on walking speed, gender, age and BMI", Sci Rep 9:9510 (PMC6606631), for a man of 28 with a BMI of 23.
//   Their speed is v / sqrt(g * leg length). Their markers read a straight knee as about -5 degrees, so 5 are added to the knee.
// Running: largest hip, knee and ankle turns, stride length and cadence at 2.5, 3.5 and 4.5 m/s from Fukuchi, Fukuchi & Duarte 2017, PeerJ 5:e3298
//   (PMC5426356), less 14 degrees of pelvis tilt at the hip. The turns between those extremes are my own reading of the usual shape of a run.
// Pelvis: ranges and stride length from the healthy group in Gil-Agudo et al. 2011 (PMC3040131). Arms: ranges at 1 to 2 m/s from Kim et al. 2025, Appl Sci 15:6593.
import { clamp, lerp, ss } from './util.js'

const { PI, sin, cos, sqrt, max, min, abs, exp } = Math, TAU = PI * 2, RAD = PI / 180
/** The leg: thigh, shin, hip joint below and beside the pelvis, ankle above the sole. From the ankle: heel behind, ball ahead, tip of the toes ahead. */
export const THIGH = 0.43, SHIN = 0.42, HIP = 0.03, SIDE = 0.1, SOLE = 0.082, HEEL = 0.06, BALL = 0.12, TIP = 0.195, HINGE = 0.012 // HINGE: the toe joint's height over the floor
/** Toes bend this far before the foot goes up on their tips. */
const TOES = 38 * RAD

// ---------- the measured key moments: [% of the stride, + per unit of speed, degrees, + per unit of speed] ----------
const HIP_W = [[0, 0, 14.08, 20.45], [35.8, -10.92, -4.44, 7.02], [60.1, -14.77, -9.53, -17.1], [72.1, -21.82, 3.74, -29.62], [90.1, -3.16, 17.01, 13.83]]
const KNEE_W = [[0, 0, 0.79, 1.41], [10.4, 6.61, 2.14, 31.36], [36.3, 4.54, 5.39, -2.59], [54.7, -16.35, 10.23, -5.49], [72.1, -21.82, 43.37, -12.28], [75.5, -7.49, 48.69, 21.66], [93.2, -5.55, 4.7, 16.9]]
const ANKLE_W = [[0, 0, -0.18, 0], [6.2, 0, -6.05, 4.02], [35.8, -10.92, 8.58, 1.04], [52.5, -14.37, 15.56, -2.4], [71.4, -15.66, -7.88, -15.56], [83.9, 0, 6.51, -2.86]]
const walkSpeed = (v) => clamp(v, 0.5, 2.1) / 2.97, walkKeys = (k, v) => k.map(([t, dt, a, da]) => [(t + dt * walkSpeed(v)) / 100, a + da * walkSpeed(v)])
/** The same for a run: [part of the stride, degrees]. `o` is the moment the foot leaves. */
const runKeys = (v) => {
  const d = v - 2.5, o = offAt(v)
  return [[[0, 23 + 2.5 * d], [o * 0.42, 14 + d], [o + 0.03, -17.6 - 4.1 * d], [0.8, 29.8 + 8.4 * d], [0.92, 27 + 5 * d]],
    [[0, 13 + 1.5 * d], [o * 0.42, 41 + d], [o - 0.01, 19 - 1.5 * d], [0.66, 93.5 + 12.8 * d], [0.92, 25 + 4 * d]],
    [[0, 3], [o * 0.3, 15], [o * 0.55, 26.4 + 0.2 * d], [o + 0.02, -16.6 - 3.3 * d], [0.72, -2], [0.88, 5]]]
}
/** 0 is a walk, 1 is a run. */
export const running = (v) => ss(1.85, 2.4, v)
/** The part of a stride each foot spends on the ground. */
export const offAt = (v) => lerp((72.1 - 21.82 * walkSpeed(v)) / 100, 0.355 - 0.035 * (v - 2.5), running(v))
/** Metres in one stride: two steps, or 2 pi of walkPhase. */
export const strideLength = (v) => { v = clamp(v, 0.5, 4.8); return lerp(1.23 * v ** 0.44, 1.86 + 0.6 * (v - 2.5) - 0.05 * max(0, v - 2.5) * (v - 3.5) * 0.5, running(v)) }

/** Smooth closed curve through [part of the stride, value]. Level where the value turns round. */
function closed(k) {
  const n = k.length, at = (i) => [k[((i % n) + n) % n][0] + Math.floor(i / n), k[((i % n) + n) % n][1]], m = k.map((_, i) => { const [a, b, c] = [at(i - 1), at(i), at(i + 1)], p = (b[1] - a[1]) / (b[0] - a[0]), q = (c[1] - b[1]) / (c[0] - b[0]); return p * q <= 0 ? 0 : (2 * p * q) / (p + q) })
  return (t) => { t -= Math.floor(t); let i = n - 1; while (i > 0 && t < k[i][0]) i--; const [t0, a] = at(i), [t1, b] = at(i + 1), h = t1 - t0, s = (t - t0) / h, s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * a + (s3 - 2 * s2 + s) * h * m[i] + (3 * s2 - 2 * s3) * b + (s3 - s2) * h * m[(i + 1) % n] }
}

// ---------- worked out once, for every 0.2 m/s: each curve as a few waves, so it has no corners and costs little ----------
const WAVES = 7, V0 = 0.6, DV = 0.2, NV = 22, HIPS = 0, KNEE = 1, ANKLE = 2, W = 2 * WAVES + 1
const table = [], rise = [] // table[speed][curve]: waves; rise[speed]: waves of the pelvis height, twice a stride
const waves = (f) => { const M = 128, c = new Float64Array(W); for (let i = 0; i < M; i++) { const v = f(i / M); c[0] += v / M; for (let j = 1; j <= WAVES; j++) { const a = TAU * j * i / M; c[2 * j - 1] += v * cos(a) * 2 / M; c[2 * j] += v * sin(a) * 2 / M } } return c }
const sum = (c, p, n = WAVES) => { const a = TAU * p, C = cos(a), S = sin(a); let x = 1, y = 0, r = c[0]; for (let j = 1; j <= n; j++) { const q = x * C - y * S; y = y * C + x * S; x = q; r += c[2 * j - 1] * x + c[2 * j] * y } return r }
const mixed = (T, v, i, p, n) => { const f = clamp((v - V0) / DV, 0, NV - 1.001), k = f | 0, u = f - k; return i < 0 ? lerp(sum(T[k], p, n), sum(T[k + 1], p, n), u) : lerp(sum(T[k][i], p, n), sum(T[k + 1][i], p, n), u) }
/** Turns of the leg at part p of its stride, in radians, forward and bent positive. The hip is measured from the vertical. */
export const hipAngle = (p, v) => mixed(table, v, HIPS, p), kneeAngle = (p, v) => max(0.035, mixed(table, v, KNEE, p)), ankleAngle = (p, v) => mixed(table, v, ANKLE, p)
const tilt = (p, v) => hipAngle(p, v) - kneeAngle(p, v) + ankleAngle(p, v)
/** Tilt of the foot over the ground, toes up positive. A foot that is nearly flat is flat. */
export const footPitch = (p, v) => { const a = tilt(p, v); return a * ss(1.5 * RAD, 9 * RAD, abs(a)) }

/** Where a planted foot has its ankle, from where the ankle would be were it flat: rolls over the heel, the ball, then the tips of the toes. Fills o.f (forward), o.y (over the sole's floor), o.toe. */
export function roll(o, pitch) {
  if (pitch >= 0) { const c = cos(pitch), s = sin(pitch); o.f = HEEL * (c - 1) - SOLE * s; o.y = HEEL * s + SOLE * c; o.toe = 0; return o }
  const a = min(-pitch, TOES), b = -pitch - a, c = cos(a), s = sin(a), x = -BALL * c + (SOLE - HINGE) * s, y = HINGE + BALL * s + (SOLE - HINGE) * c, d = TIP - BALL, C = cos(b), S = sin(b)
  o.f = BALL + d + (x - d) * C + y * S; o.y = y * C - (x - d) * S; o.toe = a; return o
}

const twist = (p) => SIDE * sin(5 * RAD) * cos(TAU * p) // the turning pelvis carries the hip joint forward with the leg, and back
const r0 = {}, reachOf = (knee) => sqrt(THIGH * THIGH + SHIN * SHIN + 2 * THIGH * SHIN * cos(knee))
/** Ankle ahead of the hip at the start of a stride, if it were flat. */
const lands = (v) => { const h = hipAngle(0, v), k = kneeAngle(0, v); return twist(0) - 0.022 + THIGH * sin(h) + SHIN * sin(h - k) - roll(r0, footPitch(0, v)).f }
const landTab = [], swingTab = [] // per speed: landing place; [offset and speed offset at lift-off and landing, for x and y]
const planted = (o, p, v) => { roll(o, footPitch(p, v)); o.r = o.f; o.f += look1(landTab, v) - strideLength(v) * p; return o }
const look1 = (T, v) => { const f = clamp((v - V0) / DV, 0, NV - 1.001), k = f | 0; return lerp(T[k], T[k + 1], f - k) }
const hang = (o, p, v) => { const h = hipAngle(p, v), k = kneeAngle(p, v); o.f = twist(p) + THIGH * sin(h) + SHIN * sin(h - k); o.y = mixed(rise, v, -1, p * 2, 3) - HIP - THIGH * cos(h) - SHIN * cos(h - k); return o }
/** Height of the pelvis over the floor. p: part of the stride of either foot. */
export const pelvisHeight = (p, v) => mixed(rise, v, -1, p * 2, 3)

/** The ankle of one foot from the pelvis at part p of its stride, moving steadily at v. Fills o: f forward, r the part of f that comes from the foot rolling (it goes the way the foot points), y over the floor, pitch, toe, down (on the ground). */
export function ankle(o, p, v) {
  p -= Math.floor(p); const off = offAt(v); o.pitch = footPitch(p, v); o.down = p < off
  if (o.down) return planted(o, p, v)
  // in the air: hung from the hip by the measured turns, eased so that it leaves and meets the ground where the ground is, at the ground's speed
  const r1 = roll(o, footPitch(0, v)).f, r = roll(o, footPitch(off, v)).f, n = 1 - off, k = (p - off) / n, w = min(1, 0.26 / n), a = min(1, k / w), b = min(1, (1 - k) / w), f = clamp((v - V0) / DV, 0, NV - 1.001), i = f | 0, u = f - i, A = swingTab[i], B = swingTab[i + 1], g = (j) => lerp(A[j], B[j], u), a0 = (1 - a) ** 2, b0 = (1 - b) ** 2; hang(o, p, v); o.pitch = tilt(p, v); o.r = lerp(r, r1, ss(0, 1, k))
  o.f += a0 * ((1 + 2 * a) * g(0) + a * w * g(1)) + b0 * ((1 + 2 * b) * g(2) - b * w * g(3)); o.y += a0 * ((1 + 2 * a) * g(4) + a * w * g(5)) + b0 * ((1 + 2 * b) * g(6) - b * w * g(7))
  o.toe = min(TOES, max(0, -footPitch(off, v))) * (1 - ss(0.08, 0.62, k)); const low = under(o) + 0.012 * ss(0, 0.2, k) * ss(1, 0.8, k); o.y = low + soft(o.y - low, 0.022 * ss(0, 0.2, k) * ss(1, 0.85, k)); return o // toes clear the floor
}
/** How far the lowest part of the sole hangs below the ankle. */
export const under = (o) => { const a = -o.pitch, c = SOLE * cos(a); return a < 0 ? c + HEEL * sin(-a) : c + HINGE * (1 - cos(a)) + BALL * sin(a) + max(0, (TIP - BALL) * sin(a - o.toe)) }
/** x, but never below nought, with a rounded corner. */
export const soft = (x, e) => (e < 1e-5 ? x : (x + sqrt(x * x + 4 * e * e)) / 2)

/** Fits a level and three waves to samples [place 0..1, value, weight]. */
function fit(S) {
  const n = 7, A = Array.from({ length: n }, () => new Float64Array(n + 1)); for (const [p, y, w] of S) { const b = [1]; for (let j = 1; j <= 3; j++) b.push(cos(TAU * j * p), sin(TAU * j * p)); for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += w * b[i] * b[j]; A[i][n] += w * b[i] * y } }
  for (let i = 0; i < n; i++) A[i][i] += 1e-3 * (i + 1); for (let i = 0; i < n; i++) for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let j = i; j <= n; j++) A[r][j] -= f * A[i][j] } return Float64Array.from({ length: n }, (_, i) => A[i][n] / A[i][i])
}
for (let i = 0; i < NV; i++) {
  const v = V0 + DV * i, k = running(v), w = [HIP_W, KNEE_W, ANKLE_W].map((c) => closed(walkKeys(c, v))), r = runKeys(max(2.2, v)).map(closed), o = offAt(v), ow = (72.1 - 21.82 * walkSpeed(v)) / 100, or = offAt(max(2.4, v)), warp = (p, q) => (p < o ? p * q / o : q + (p - o) * (1 - q) / (1 - o)) // both gaits lift the foot at the same moment while they blend
  table.push([0, 1, 2].map((c) => waves((p) => RAD * lerp(w[c](warp(p, ow)), r[c](warp(p, or)), k)))); rise.push(new Float64Array(7))
}
for (let i = 0; i < NV; i++) landTab.push(lands(V0 + DV * i))
for (let i = 0; i < NV; i++) { // the pelvis rides at the height that gives the standing leg its measured knee; between two running steps it flies
  const v = V0 + DV * i, off = offAt(v), S = [], o = {}, M = 96, both = max(0.02, off - 0.5), hip = (p) => { planted(o, p, v); const D = reachOf(kneeAngle(p, v)), x = o.f - twist(p); return o.y + HIP + sqrt(max(0.2, D * D - x * x)) }
  for (let j = 0; j <= M * off; j++) { const p = j / M; S.push([(p * 2) % 1, hip(p), off > 0.5 ? ss(0, both, p) * ss(off, off - both, p) : 1]) }
  if (off < 0.5) { const T = strideLength(v) / v, a = hip(off - 0.01), b = hip(0.01); for (let j = 1; j < 12; j++) { const q = j / 12, t = q * (0.5 - off) * T, t1 = (0.5 - off) * T; S.push([((off + q * (0.5 - off)) * 2) % 1, lerp(a, b, q) + 4.9 * t * (t1 - t), 1.5]) } }
  let c, over; for (let n = 0; n < 9; n++) { c = fit(S); over = 0; for (let j = 0; j <= M * off; j++) { const p = j / M; planted(o, p, v); const x = o.f - twist(p), y = sum(c, p * 2, 3), q = y - HIP - o.y - sqrt(max(0.01, 0.848 ** 2 - x * x)); if (q > 0) { over = max(over, q); S.push([(p * 2) % 1, y - q * 1.6, 1.5]) } } } c[0] -= over; rise[i] = c // no leg may be longer than it is
}
for (let i = 0; i < NV; i++) {
  const v = V0 + DV * i, off = offAt(v), a = {}, b = {}, e = 0.004, n = 1 - off, d = (p) => { planted(a, p, v); hang(b, p, v); return [a.f - b.f, a.y - b.y] }, x0 = d(off), x1 = (() => { planted(a, 0, v); hang(b, 0, v); return [a.f - b.f, a.y - b.y] })()
  const slope = (p, q) => { const y = (t) => { planted(a, t, v); const f = a.f, h = a.y; hang(b, t, v); return [f - b.f, h - b.y] }, m = y(p), l = y(q); return [(l[0] - m[0]) / (q - p) * n, (l[1] - m[1]) / (q - p) * n] }, s0 = slope(off - e, off), s1 = slope(0, e)
  swingTab.push(Float64Array.of(x0[0], s0[0], x1[0], s1[0], x0[1], s0[1], x1[1], s1[1]))
}

// ---------- the rest of the body in a steady walk or run ----------
const ease = (a, b, k) => lerp(a, b, k)
/** Fills o for part p of the right foot's stride: pelvis turn, side drop and tilt, side shift, chest turn, lean, and for each arm its swing, elbow and wrist. Radians, metres. */
export function upper(o, p, v) {
  const k = running(v), a = TAU * p, brisk = clamp((v - 0.6) / 1.2)
  o.turn = RAD * ease(lerp(4.2, 5.6, brisk), 5.4 + (v - 2.5) * 0.7, k) * cos(a - 0.1); o.drop = RAD * lerp(lerp(3.2, 4.2, brisk), 4.3, k) * (cos(a - TAU * 0.17) + 0.18 * cos(3 * a)) / 1.1; o.tilt = -RAD * lerp(2, 6 + (v - 2.5), k) + RAD * 1.1 * cos(2 * a - 0.6)
  o.side = lerp(lerp(0.027, 0.019, brisk), 0.007, k) * cos(a - TAU * 0.29); o.chest = -RAD * lerp(lerp(2.6, 4.6, brisk), 9 + (v - 2.5) * 1.5, k) * cos(a - 0.45); o.lean = RAD * lerp(lerp(1, 3.2, brisk), 6 + 1.5 * (v - 2.5), k)
  for (const [S, q] of SIDES2) { const b = a + q, A = RAD * lerp(lerp(12, 15, brisk), 23 + 3 * (v - 2.5), k), arm = o[S]; arm.fwd = RAD * lerp(-3, -9, k) - A * (cos(b - 0.12) + 0.1 * cos(2 * b)) ; arm.elbow = RAD * (lerp(lerp(20, 27, brisk), 88 + 4 * (v - 2.5), k) - lerp(lerp(6.5, 8.6, brisk), 13, k) * cos(b - 0.62)); arm.wrist = RAD * 5 * cos(b - 1.1); arm.across = lerp(0.03, 0.22, k) - lerp(0.05, 0.2, k) * cos(b - 0.3) }
  return o
}
const SIDES2 = [['R', 0], ['L', PI]]
export const newBody = () => ({ turn: 0, drop: 0, tilt: 0, side: 0, chest: 0, lean: 0, R: { fwd: 0, elbow: 0, wrist: 0, across: 0 }, L: { fwd: 0, elbow: 0, wrist: 0, across: 0 } }), newFoot = () => ({ f: 0, r: 0, y: 0, pitch: 0, toe: 0, down: false })
