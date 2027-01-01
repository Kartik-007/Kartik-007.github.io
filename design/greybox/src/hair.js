// His hair, two styles of it: 'a' loose curls, 'b' soft waves swept from a parting. Every lock is a ribbon that follows the skull, and carries what the ink needs to draw strands along it.
import * as THREE from 'three'
import { clamp, lerp, ss, rnd, TAU } from './util.js'

/** The style he wears. `?hair=a` or `?hair=b` in the address shows the other one. */
export const HAIR = 'a'
export const hairAsked = () => new URLSearchParams(globalThis.location?.search || '').get('hair') || HAIR

const { sin, cos, abs, min, max, sqrt, hypot } = Math
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const C = V(0, 0.712, 0), R = V(0.077, 0.108, 0.096) // the skull: middle and half sizes
/** Which way hair grows from: true where the scalp (a direction from the middle of the skull) has hair. */
export const hairy = (x, y, z) => (y > 0.52 ? true : y > -0.18 ? z > lerp(-0.22, -0.78, (y + 0.18) / 0.7) : y > -0.78 && z > 0.12)

const W2 = V()
/** Keeps a point of hair out of the way of the headphones: under the band, round the cups. `t`: how thick the lock is there. */
const press = (p, t) => {
  const dz = abs(p.z - 0.006), x = p.x, y = p.y - 0.75, r = hypot(x, y)
  if (y > -0.01 && dz < 0.05) { const top = lerp(0.1, 0.112, clamp(y / 0.11)) - t + 0.9 * max(0, dz - 0.012); if (r > top) { p.x *= top / r; p.y = 0.75 + (y * top) / r } }
  const u = p.y - 0.704, w = p.z - 0.008, q = hypot(u, w) || 1e-6, out = 0.05 + t; if (abs(x) > 0.066 && q < out) { p.y += (u / q) * (out - q); p.z += (w / q) * (out - q) }
  W2.set(p.x, p.y - 0.719, p.z + 0.002); const far = W2.length() + t; if (far > 0.172) p.addScaledVector(W2, 0.172 / far - 1) // inside the helmet
}

const N = V(), T = V(), S = V(), O = V(), W = V(), A = V(), Bq = V()
/**
 * Gathers ribbons. Each vertex has [number of the ribbon * 2 + place across it 0..1, place along it 0..1, how far out of the depths 0..1, how much it catches the light 0..1].
 * A ribbon starts at the scalp in direction `d` and follows `flow(p, along, to)`; it lifts to `up` and winds round its own path: `turns`, sideways `amp`, outwards `rise`, its face turning by `rollBy`. w, thick, root, tip, blunt: its width, thickness and taper. nu, na: how finely it is cut. dark, shine: for the ink.
 */
class Locks {
  p = []; n = []; c = []; t = []; id = 0
  add(d, { flow, L, up, w, thick = 0.3, turns = 1, amp = 0.01, rise = 0.6, phase = 0, side = 0, nu = 22, na = 6, tip = 0.03, root = 0.6, rollBy = 0.55, quick = 0.35, blunt = 2.4, dark = 0, shine = 1 }) {
    const mid = [], out = [], off = [], p = d.clone().multiply(R).add(C), h = L / nu, id = this.id++
    for (let i = 0; i <= nu; i++) {
      const l = i / nu; N.copy(p).sub(C).divide(R); const k = N.length(); N.divide(R).normalize()
      const lift = up * ss(-0.08, quick, l) + 0.003, want = 1 + lift / 0.09, free = ss(-0.25, -0.6, (p.y - C.y) / R.y) * (p.z > 0 ? 1 : 0.6) // free: hangs in the air instead of clinging to the skull
      const kk = k < want ? want : lerp(want, k, clamp(free)); p.sub(C).multiplyScalar(kk / k).add(C)
      flow(p, l, T); T.addScaledVector(N, -T.dot(N) * (1 - free)).normalize(); S.crossVectors(N, T).normalize()
      const f = phase + turns * TAU * l, e = ss(0, 0.3, l), a = amp * e
      W.copy(p).addScaledVector(S, sin(f) * a + side * ss(0.1, 1, l)).addScaledVector(N, (cos(f) * 0.5 + 0.5) * a * rise); press(W, w * 0.35)
      mid.push(W.clone()); out.push(N.clone().addScaledVector(S, sin(f) * rollBy * e)); off.push([cos(f) * 0.5 + 0.5, N.clone(), lift / 0.03])
      p.addScaledVector(T, h)
    }
    for (let k = 0; k < 2; k++) for (let i = 1, was = mid[0].clone(); i < nu; i++) { A.copy(mid[i]); mid[i].multiplyScalar(2).add(was).add(mid[i + 1]).multiplyScalar(0.25); was.copy(A) } // no kinks
    const o = this.p.length / 3
    for (let i = 0; i <= nu; i++) {
      const l = i / nu, c = mid[i], a = mid[max(0, i - 1)], b = mid[min(nu, i + 1)]; T.subVectors(b, a).normalize(); O.copy(out[i]); O.addScaledVector(T, -O.dot(T)).normalize(); S.crossVectors(O, T)
      const g = l < 0.3 ? lerp(root, 1, ss(0, 0.3, l)) : lerp(1, tip, ((l - 0.3) / 0.7) ** blunt), [crest, up1, high] = off[i]
      for (let j = 0; j < na; j++) {
        const q = (j / na) * TAU, cu = cos(q), su = sin(q), y = cu * (cu > 0 ? 1 : 0.4) * w * thick * g, x = su * w * 0.55 * g
        this.p.push(c.x + O.x * y + S.x * x, c.y + O.y * y + S.y * x, c.z + O.z * y + S.z * x)
        A.copy(O).multiplyScalar(cu).addScaledVector(S, su * 0.8).addScaledVector(up1, 0.7).normalize(); this.n.push(A.x, A.y, A.z)
        this.c.push(id * 2 + su * 0.5 + 0.5, l, clamp((0.25 + 0.75 * crest) * ss(-0.05, 0.4, l) * min(1, 0.45 + high * 0.6) * (0.55 + 0.45 * cu) - dark), shine * crest * ss(0.08, 0.3, l) * ss(1, 0.75, l) * max(0, cu * 0.6 + 0.4))
      }
      if (i < nu) for (let j = 0; j < na; j++) { const k = o + i * na + j, m = o + i * na + ((j + 1) % na); this.t.push(k, m, k + na, m, m + na, k + na) }
    }
  }
}

const CROWN = V(0.1, 0.84, 0.52).normalize()
/** Calls f(direction, number, random) for roots spread evenly over the scalp. */
const spread = function* (n, seed, f) { for (let i = 0; i < n; i++) { const y = 1 - ((i + 0.5) / n) * 1.8, r = sqrt(1 - y * y), a = i * 2.39996 + seed, d = V(cos(a) * r, y, sin(a) * r); if (hairy(d.x, d.y, d.z) && !(abs(d.x) > 0.74 && abs(d.y) < 0.46 && abs(d.z) < 0.52)) { f(d, i, (k) => rnd(i * 5.17 + k * 2.9 + seed)); if (i % 8 === 0) yield } } }
/** A slow wander over the head, -1 to 1, so that neighbouring locks go the same way. */
const wander = (d, k = 0) => sin(d.x * 3.1 + d.z * 2.3 + k) * 0.6 + sin(d.y * 4.3 - d.z * 3.7 + d.x * 1.9 + k * 2.1) * 0.4

function* curls(H) {
  const fall = (turn, down = 0.45) => (p, l, to) => { const s = sin(turn), c = cos(turn); A.copy(p).sub(C).divide(R).normalize(); to.copy(A).addScaledVector(CROWN, -1).normalize(); to.y -= down + l * 0.5; to.addScaledVector(A, -to.dot(A)).normalize(); Bq.crossVectors(A, to); const m = 1 - l * 0.6; to.multiplyScalar(lerp(1, c, m)).addScaledVector(Bq, s * m) }
  yield* spread(76, 1, (d, i, j) => H.add(d, { flow: fall(wander(d) * 1.2 + j(1) - 0.5), L: lerp(0.07, 0.1, j(2)), up: lerp(0.012, 0.02, j(3)), w: lerp(0.026, 0.036, j(4)), turns: 0.8, phase: j(5) * TAU, amp: 0.008, nu: 14, dark: 0.45, shine: 0.25, root: 0.8 }))
  // A curl is one broad ribbon and two thin ones that part from it. Neighbours coil the same way at nearly the same moment, so they nest instead of tangling.
  const coil = (d, j) => ({ turns: (wander(d, 4) > 0 ? 1 : -1) * lerp(0.85, 1.35, j(5)), phase: 2.2 + wander(d, 1) * 2.4 + (j(7) - 0.5) * 1.6 })
  const add = (d, o, j) => { H.add(d, o); for (const k of [0, 1]) H.add(d, { ...o, w: o.w * lerp(0.3, 0.5, j(14 + k)), phase: o.phase + (k ? -0.5 : 0.45), side: (k ? -1 : 1) * lerp(0.003, 0.014, j(9 + k)), up: o.up + 0.004 * (1 - k), L: o.L * lerp(0.85, 1.12, j(11 + k)), nu: 17, na: 4 }) }
  yield* spread(132, 2, (d, i, j) => add(d, { ...coil(d, j), flow: fall(wander(d) * 1.1 + (j(1) - 0.5) * 0.5), L: lerp(0.072, 0.105, j(2)) * (d.y < -0.1 ? 0.8 : d.z < -0.35 && d.y < 0.72 ? 0.62 : 1), up: lerp(0.02, 0.034, j(3)) + max(0, d.y) * 0.008, w: lerp(0.017, 0.028, j(6)), amp: lerp(0.01, 0.016, j(8)), rise: 0.8 }, j))
  for (let i = 0; i < 20; i++) { // the fringe
    const j = (k) => rnd(i * 3.3 + k * 7.7 + 50), x = (((i * 0.618) % 1) - 0.5) * 1.5, y = lerp(0.68, 0.88, j(1)), d = V(x, y, -sqrt(max(0.05, 1 - x * x - y * y))).normalize()
    add(d, { ...coil(d, j), flow: (p, l, to) => to.set(0.35 + (j(11) - 0.5) * 0.5 + x * 0.5, -1, -0.5 * (1 - l)), L: lerp(0.055, 0.076, j(2)) * (1 - 0.25 * abs(x)), up: lerp(0.014, 0.03, j(3)), w: lerp(0.013, 0.023, j(5)), amp: lerp(0.011, 0.015, j(8)), rise: 0.8, shine: 0.85 }, j)
  }
  yield* strays(H, 70, (d, j) => ({ flow: fall((j(1) - 0.5) * 3), L: lerp(0.06, 0.1, j(2)), turns: (j(3) - 0.5) * 3, amp: 0.013, up: lerp(0.034, 0.048, j(4)) }))
}

const PART = 0.42 // where the parting runs, on his right
function* waves(H) {
  const sweep = (turn) => (p, l, to) => { A.copy(p).sub(C).divide(R).normalize(); const s = clamp((A.x - PART) / 0.08, -1, 1), side = ss(0.45, 0.95, abs(A.x)), back = ss(-0.1, 0.75, A.z); to.set(s * lerp(1, 0.3, back) + turn * 0.4 * back, -0.15 - side * 0.9 - back * 1.1, lerp(0.5, 0.25, back) + turn * 0.6) }
  const o = (d, j) => ({ flow: sweep(wander(d) * 0.3 + (j(1) - 0.5) * 0.3), turns: lerp(0.9, 1.4, j(12)), phase: 1 + wander(d, 2) * 2 + d.y * 2 + j(13) * 1.5, amp: lerp(0.005, 0.009, j(5)), rise: 0.5, rollBy: 0.3, quick: 0.2 }), size = (d) => lerp(0.42, 1, ss(-0.5, 0.45, d.y)) * lerp(1, 0.6, ss(0.5, 0.8, abs(d.x)) * ss(0.3, -0.1, d.z))
  yield* spread(90, 1, (d, i, j) => H.add(d, { ...o(d, j), L: lerp(0.09, 0.12, j(2)) * size(d), up: lerp(0.012, 0.02, j(3)), w: lerp(0.028, 0.038, j(4)), nu: 16, dark: 0.45, shine: 0.25, root: 0.9 }))
  yield* spread(110, 2, (d, i, j) => {
    const q = { ...o(d, j), L: lerp(0.1, 0.15, j(2)) * size(d), up: lerp(0.022, 0.032, j(3)) + (d.z > 0.1 ? 0.004 : 0.014) * max(0, d.y), w: lerp(0.018, 0.029, j(4)), nu: 22, root: 0.8 }
    H.add(d, q); H.add(d, { ...q, w: q.w * 0.42, side: (j(9) - 0.5) * 0.03, up: q.up + 0.004, L: q.L * lerp(0.85, 1.1, j(10)), nu: 16, na: 4 })
  })
  for (let i = 0; i < 26; i++) { // from the parting, up and over the forehead
    const j = (k) => rnd(i * 3.3 + k * 7.7 + 50), s = i % 5 ? -1 : 1, x = PART + s * lerp(0.02, s > 0 ? 0.2 : 0.75, j(1) ** 1.4), y = lerp(0.6, 0.8, j(2)), d = V(x, y, -sqrt(max(0.05, 1 - x * x - y * y))).normalize()
    H.add(d, { flow: (p, l, to) => to.set(s, 0.35 - l * 1.7, -0.5 * (1 - l) + l * 0.6), L: lerp(0.085, 0.13, j(3)) * (s > 0 ? 0.5 : 1), up: lerp(0.022, 0.044, j(4)) * (s > 0 ? 0.6 : 1), w: lerp(0.014, 0.027, j(5)), turns: s > 0 ? 0.5 : 1.1, phase: 1 + d.x * 2 + j(6) * 1.5, amp: s > 0 ? 0.004 : 0.007, rise: 0.6, rollBy: 0.3, quick: 0.25, nu: 22, root: 0.8 })
  }
  yield* strays(H, 60, (d, j) => ({ ...o(d, j), L: lerp(0.08, 0.13, j(2)) * size(d), phase: j(6) * TAU, amp: 0.011, up: lerp(0.034, 0.044, j(4)) }))
}
/** Loose single hairs that break the outline. */
const strays = (H, n, f) => spread(n, 5, (d, i, j) => H.add(d, { ...f(d, j), w: 0.0022, thick: 1, nu: 14, na: 3, root: 1, tip: 0.5 }))

/** All of his hair as one shape. */
export function* hairParts(style = HAIR) { const H = new Locks(); yield* (style === 'b' ? waves : curls)(H); return H }

/** GLSL: draws a pixel of hair. f: what Locks gives. l: light on it. Lines run along the strands and swell into solid black in the depths; where the light catches a lock the paper shows between them. */
export const HAIR_GLSL = /* glsl */ `
float hairLine(float l, vec4 f){ return mix(.04, .8, smoothstep(.2, .6, l * f.z)) * smoothstep(.7, .2, fwidth(f.x)); } // how strongly a lock is outlined: hardly at all in the depths and from afar, or it all turns to scribble
vec3 hairInk(float l, vec4 f){
  float id = floor(f.x * .5), s = f.x - id * 2., px = max(fwidth(s), 1e-5), near = smoothstep(.45, .12, px); // near: 1 when a lock is wide enough on screen to show strands
  float rim = min(s, 1. - s); s += (n3(vec3(f.y * 4., id * 5.3, 2.)) - .5) * .16;
  float k = floor(s * 9.), rk = n3(vec3(k * 4.1 + .5, id * 7.3 + .5, 4.5)) - .5; // one of nine strands
  if (f.y > 1. - (.04 + (rk + .5) * .22) * near) discard; // strands end at their own lengths
  l = l / (1. + 1.1 * l) + .05 * smoothstep(.004, .04, l); // dark hair: a strong lamp whitens the crests, never the whole lock
  float v = l * (.12 + .42 * f.z + 1.05 * f.w * f.w * f.w) * (1. + rk * 1.3 * near) * mix(1., smoothstep(-.1, .25, rim), near);
  float fill = v > .66 ? .8 : v > .42 ? .56 : v > .22 ? .38 : v > .1 ? .25 : .15;
  float want = log2(1. / (px * uSpacing * .62)), lo = exp2(max(0., floor(want))), q = want < 0. ? 0. : fract(want), press = .5 + n3(vec3(f.y * 7., id * 2.3 + s * 6., uBoil * .11)), w = clamp((1. - v * 1.2) * .74, .06, .8) * press * smoothstep(-.6, .6, want);
  float ink = max(inkLine(s * lo, w, px * lo), inkLine(s * lo * 2., w * smoothstep(.2, 1., q), px * lo * 2.));
  return vec3(pow(fill * smoothstep(-.02, .06, v) * (1. - .93 * ink) + .012, 2.2));
}`
