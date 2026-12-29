// The people and the agents in his career: whole bodies with joints, made of kit parts, so that pack() can turn them into one mesh. Nobody has a face.
import * as THREE from 'three'
import { V, ink, box, rod, ball } from './kit.js'
import { rnd } from './util.js'
const { sin, cos, abs } = Math

/** lean: forward. step: how far the legs are apart. hands: where each hand goes [x, y, z], right then left. Faces -z, 1.8 m. */
export function human({ lean = 0, step = 0.3, hands, tone = 0.9, trousers = 0.22, bow = 0 } = {}) {
  const g = new THREE.Group(), top = ink(tone), leg = ink(trousers), skin = ink(0.5), hair = ink(0.1), tilt = (y, z = 0) => V(0, 0.93 + (y - 0.93) * cos(lean), z - (y - 0.93) * sin(lean)), hip = V(0, 0.93, 0), chest = tilt(1.3), neck = tilt(1.5), head = tilt(1.68).add(V(0, -0.1 * bow, -0.09 - 0.12 * bow))
  const limb = (a, b, c, r0, r1, r2, m) => { g.add(rod(a, b, r0, m, r1, 12), rod(b, c, r1, m, r2, 12), ball(r1 * 1.03, m, b.toArray(), undefined, 12), ball(r0 * 1.02, m, a.toArray(), undefined, 12)) }
  const w = rod(hip, chest, 0.15, top, 0.185, 16), u = rod(chest, neck, 0.185, top, 0.1, 16); w.scale.z = u.scale.z = 0.7; g.add(w, u, ball(0.155, leg, [0, 0.92, 0], [1, 0.75, 0.75], 14), rod(neck, head, 0.055, skin, 0.05, 8), ball(0.105, skin, head.toArray(), [0.88, 1.12, 1], 16), ball(0.116, hair, [head.x, head.y + 0.03, head.z + 0.018], [0.92, 1.04, 1], 16))
  for (const k of [1, -1]) {
    const f = k * step, foot = V(k * 0.1, 0.07 + (f < 0 ? 0.1 * abs(f) : 0), -f), knee = V(k * 0.105, 0.5, -f * 0.5 - 0.09); limb(V(k * 0.09, 0.9, 0), knee, foot, 0.095, 0.068, 0.048, leg); g.add(ball(0.062, ink(0.06), [foot.x, foot.y - 0.02, foot.z - 0.07], [0.8, 0.7, 1.9], 10))
    const sh = tilt(1.43).add(V(k * 0.19, 0, 0)), h = hands ? V(...hands[k > 0 ? 0 : 1]) : V(k * 0.27, 0.86, k * step * 0.8), el = sh.clone().lerp(h, 0.5).add(V(k * 0.07, -0.09, 0.09)); limb(sh, el, h, 0.066, 0.052, 0.038, top); g.add(ball(0.05, skin, h.toArray(), undefined, 10))
  } return g
}
/** A pile of n sheets, its foot at y = 0. */
export const paperPile = (n, seed, tone = 1.05, w = 0.46) => { const g = new THREE.Group(); for (let i = 0; i < n; i++) { const b = box(w, 0.05, w * 0.74, ink(tone, { glow: 0.12 }), (rnd(i + seed) - 0.5) * 0.09, i * 0.054, (rnd(i * 3 + seed) - 0.5) * 0.07); b.rotation.y = (rnd(i * 5 + seed) - 0.5) * 0.45; g.add(b) } return g }
/** An agent: a small round machine that floats, one lens for an eye, two thin arms. Faces +z. */
export function agent(arms = 'out') {
  const g = new THREE.Group(), shell = ink(1.15, { glow: 0.45 }), dark = ink(0.04), trim = ink(0.5); g.add(ball(0.3, shell, [0, 0, 0], [1, 0.94, 0.94], 26), ball(0.245, dark, [0, 0.03, 0.095], [1, 0.74, 0.9], 24), ball(0.075, ink(1.3, { glow: 1.2 }), [0, 0.035, 0.31], [1, 1, 0.4], 14), rod(V(0, 0.27, 0), V(0, 0.44, 0), 0.014, trim, 0.012, 6), ball(0.036, ink(1.3, { glow: 1.2 }), [0, 0.46, 0], undefined, 10))
  for (const k of [-1, 1]) { const a = V(k * 0.28, -0.05, 0.02), b = arms === 'up' ? V(k * 0.4, 0.18, 0.05) : arms === 'carry' ? V(k * 0.36, -0.2, 0.14) : V(k * 0.44, -0.16, 0.12), c = arms === 'up' ? V(k * 0.24, 0.42, 0.08) : arms === 'carry' ? V(k * 0.22, -0.34, 0.26) : V(k * 0.46, -0.2, 0.36); g.add(rod(a, b, 0.032, trim, 0.026, 8), rod(b, c, 0.026, trim, 0.022, 8), ball(0.045, shell, c.toArray(), undefined, 10)) } return g
}
