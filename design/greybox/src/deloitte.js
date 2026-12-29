// Deloitte, 2025 to now: the slab is a gateway over a long walkway. People trudge in bent under their paper, an agent from his screen lifts it off them, and they walk out upright with the agent carrying it.
// Everyone's place follows the scene's own clock, so the procession has no beginning, no end and no loop. Seen from above there are more gateways behind, row upon row.
import * as THREE from 'three'
import { makeDesk } from './desk.js'
import { V, ink, mesh, box, rod, ball, put, sheet, foam, pack } from './kit.js'
import { rough, words } from './slab.js'
import { ankle, pelvisHeight, strideLength, THIGH, SHIN, SOLE, HIP } from './gait.js'
import { clamp, lerp, ss, rnd, TAU } from './util.js'

const { sin, cos, PI, abs, max, min, hypot, floor, ceil, acos, atan2, exp } = Math, TEXT = { name: 'Deloitte', role: 'AI engineer', when: '2025 to now' }
/** The gateway: where its middle is in depth, its width, height and depth, the height of the walkway and of the way through. */
const Z = -11, W = 8.8, H = 9.7, D = 3.2, Y = 1.5, OPEN = 4.3, DIP = 11
/** People: metres for one of theirs, seconds between two of them, their speed under the load and free of it (in their own metres), and how long they take to pick up. */
const K = 1.38, GAP = 1.95, SLOW = 0.82, FAST = 1.36, PICK = 1.3, MAX = 44, FAR = 58
/** The light goes on, the first agent leaves the screen, and the first lift that falls in the ordinary rhythm. Those who are through already when it starts are helped in one quick wave. */
const LIT = 0.32, BURST = 0.38, FIRST = 1.35, A = 1.32

// ---------- haze: ink shapes know nothing of the sea's fog, and the far gateways need it ----------
const HAZE = { uDay: { value: 1 }, uLit: { value: 0 }, uFar: { value: 0 }, uT: { value: 0 } }
const FOG = /* glsl */ `uniform float uDay, uLit; varying vec3 vAt; float haze(){ return 1. - exp(-pow(length(vAt - cameraPosition) / mix(70., 115., uDay), 2.2)); }`
/** Lets an ink material fade into the sea's haze. `see`: GLSL, how much of it can be seen at all. `light`: GLSL that may change inkLight. */
function hazy(m, { see = '1.', light = '' } = {}) {
  const old = m.onBeforeCompile, key = m.customProgramCacheKey; m.customProgramCacheKey = () => key() + 'haze' + see + light
  m.onBeforeCompile = (s) => {
    old(s); Object.assign(s.uniforms, HAZE); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 atW = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\natW = instanceMatrix * atW;\n#endif\nvAt = (modelMatrix * atW).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FOG}`).replace('gl_FragColor = vec4(inkTone(', `${light}\ngl_FragColor = vec4(inkTone(`).replace('#include <dithering_fragment>', `float hz = 1. - (1. - haze()) * (${see}); gl_FragColor = vec4(mix(gl_FragColor.rgb, vec3(mix(.004, .36, uDay)), hz), 1. - smoothstep(.2, .75, hz));`)
  }; return m
}
/** pack(), in the haze, drawn before the sea so that the sea has less to do. */
const still = (g, how, more) => { const p = pack(g, more); for (const c of p.children) { hazy(c.material, how); c.renderOrder = -1 } return p }
const crowd = (geometry, material, n, names) => { const o = new THREE.InstancedMesh(geometry, material, n); o.frustumCulled = false; o.renderOrder = -1; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (const k of names) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(k, a); o[k] = a.array } o.count = 0; o.send = () => { o.instanceMatrix.needsUpdate = true; for (const k of names) geometry.attributes[k].needsUpdate = true }; return o }

// ---------- people ----------
// Each point belongs to the trunk, a leg, an arm or the head, and the shader bends it there: ankle, knee, hip, elbow, shoulder, neck, back. The angles come from gait.js, a few numbers a person each frame.
const TURN = /* glsl */ `void turn(inout vec3 p, inout vec3 n, float y, float a){ float s = sin(a), c = cos(a); vec2 d = vec2(p.y - y, p.z); p.y = y + d.x * c + d.y * s; p.z = d.y * c - d.x * s; n.yz = vec2(n.y * c + n.z * s, n.z * c - n.y * s); }`
const BODY = { vertexHead: `attribute vec3 aPart; attribute vec4 iA, iB, iC, iT; ${TURN}`, vertexBody: /* glsl */ `{
  vec3 q = position, m = normal; float y = position.y, h1 = iA.x, h2 = iA.w; bool right = aPart.y > 0.;
  if (aPart.x > .5 && aPart.x < 1.5) { turn(q, m, ${SOLE}, (right ? iA.z : iB.y) * smoothstep(.13, .07, y)); turn(q, m, ${(SOLE + SHIN).toFixed(3)}, (right ? iA.y : iB.x) * smoothstep(.58, .42, y)); turn(q, m, .932, -(right ? h1 : h2) * smoothstep(1., .85, y)); }
  else {
    if (aPart.x > 2.5) turn(q, m, 1.5, iB.w * smoothstep(1.46, 1.58, y));
    else if (aPart.x > 1.5) { turn(q, m, 1.13, -(right ? iC.y : iC.w) * smoothstep(1.19, 1.07, y)); turn(q, m, 1.43, -(right ? iC.x : iC.z)); }
    else { float low = max(.93 - y, 0.); q.z -= sin(position.z < 0. ? max(h1, h2) : min(h1, h2)) * low * .95; } // the skirt of a coat goes with the legs
    turn(q, m, .95, iB.z * (aPart.x < .5 ? smoothstep(.88, 1.36, y) : 1.));
  }
  transformed = q; vNormal = normalize(normalMatrix * (mat3(instanceMatrix) * m)); vInkP = position + iT.w * 3.; // lines stick to the cloth, wherever he walks
  vPack.x *= aPart.z < .5 ? 1. : aPart.z < 1.5 ? iT.x : aPart.z < 2.5 ? iT.y : iT.z; }` }
/** A tube through rings [height, half width, half depth, x, z], from the bottom up. fold(v, a): how far the cloth stands out there. */
const loft = (keys, look, { nu = 18, nv = 14, fold } = {}) => mesh(sheet(nu, nv, (u, v) => { const a = -u * TAU, y = lerp(keys[0][0], keys.at(-1)[0], v); let i = 0; while (i < keys.length - 2 && y > keys[i + 1][0]) i++; const p = keys[i], q = keys[i + 1], t = clamp((y - p[0]) / (q[0] - p[0])), s = t * t * (3 - 2 * t), at = (k) => lerp(p[k] || 0, q[k] || 0, s), f = fold ? fold(y, a) : 0; return [at(3) + cos(a) * (at(1) + f), y, at(4) + sin(a) * (at(2) + f)] }), look)
/** Standing straight, arms down, 1.8 m, facing -z. coat: a long one, with short hair; otherwise a jumper and longer hair. No face. */
function walker(coat) {
  const g = new THREE.Group(), cloth = ink(1), skin = ink(1.02), shoe = ink(0.07), add = (o, kind, side, shade) => { o.userData.part = [kind, side, shade]; g.add(o) }, ripple = (at, w, k, n = 1) => (y, a) => k * exp(-(((y - at) / w) ** 2)) * sin(y * 95 + a * n)
  const cut = coat ? [[0.68, 0.184, 0.158], [0.8, 0.18, 0.152], [0.98, 0.17, 0.138], [1.08, 0.168, 0.13], [1.28, 0.194, 0.138, 0, -0.004], [1.4, 0.2, 0.128, 0, 0.004], [1.465, 0.15, 0.098, 0, 0.01], [1.52, 0.07, 0.066, 0, 0.012], [1.535, 0.03, 0.03, 0, 0.012]] : [[0.84, 0.16, 0.128], [0.88, 0.176, 0.142], [0.98, 0.17, 0.138], [1.1, 0.162, 0.13], [1.28, 0.186, 0.142, 0, -0.008], [1.4, 0.186, 0.122, 0, 0.004], [1.465, 0.138, 0.092, 0, 0.01], [1.51, 0.072, 0.068, 0, 0.012], [1.53, 0.03, 0.03, 0, 0.012]]
  add(loft(cut, cloth, { nu: 30, nv: 34, fold: (y, a) => 0.009 * sin(a * 7 + y * 5) * ss(1.0, 0.66, y) + 0.006 * sin(y * 70 + a * 2) * exp(-(((y - 1.03) / 0.09) ** 2)) + 0.005 * sin(a * 3 + y * 34) * ss(1.1, 1.25, y) * ss(1.45, 1.35, y) }), 0, 0, 1)
  if (coat) add(loft([[1.03, 0.172, 0.139], [1.07, 0.172, 0.137]], ink(0.25), { nv: 1 }), 0, 0, 0); else add(loft([[0.835, 0.166, 0.134], [0.885, 0.174, 0.142]], ink(0.7), { nv: 1, nu: 24 }), 0, 0, 1)
  add(loft([[1.455, 0.098, 0.088, 0, 0.012], [1.5, 0.082, 0.078, 0, 0.008], [1.55, 0.07, 0.07, 0, 0.004]], coat ? ink(0.8) : cloth, { nv: 4 }), 0, 0, 1) // collar
  add(loft([[1.44, 0.052, 0.054, 0, 0.008], [1.6, 0.05, 0.054, 0, -0.008]], skin, { nv: 3, nu: 12 }), 3, 0, 0)
  add(ball(1, skin, [0, 1.655, -0.022], [0.076, 0.112, 0.092], 16), 3, 0, 0); add(ball(1, skin, [0, 1.592, -0.058], [0.05, 0.048, 0.052], 12), 3, 0, 0); for (const k of [-1, 1]) add(ball(1, skin, [k * 0.077, 1.645, 0.004], [0.012, 0.03, 0.02], 8), 3, 0, 0)
  if (coat) { add(ball(1, cloth, [0, 1.69, 0.014], [0.088, 0.1, 0.098], 18), 3, 0, 2); add(ball(1, cloth, [0, 1.742, -0.062], [0.066, 0.04, 0.05], 12), 3, 0, 2); add(ball(1, cloth, [0, 1.62, 0.052], [0.066, 0.075, 0.05], 12), 3, 0, 2) }
  else { add(ball(1, cloth, [0, 1.688, 0.012], [0.092, 0.106, 0.104], 18), 3, 0, 2); add(loft([[1.5, 0.074, 0.04, 0, 0.066], [1.56, 0.094, 0.062, 0, 0.052], [1.68, 0.092, 0.08, 0, 0.034], [1.74, 0.05, 0.05, 0, 0.02]], cloth, { nu: 16, nv: 8, fold: (y, a) => 0.004 * sin(a * 9) }), 3, 0, 2); add(ball(1, cloth, [0, 1.74, -0.07], [0.068, 0.036, 0.04], 10), 3, 0, 2) }
  for (const k of [-1, 1]) {
    const leg = [[0.07, 0.056, 0.064, k * 0.098, 0.004], [0.11, 0.058, 0.066, k * 0.098, 0.006], [0.32, 0.062, 0.072, k * 0.097, 0.014], [0.5, 0.062, 0.068, k * 0.095], [0.72, 0.078, 0.088, k * 0.09], [0.9, 0.088, 0.108, k * 0.082, 0.006], [0.96, 0.07, 0.09, k * 0.075]], arm = [[0.86, 0.034, 0.04, k * 0.238, -0.012], [0.9, 0.04, 0.046, k * 0.238, -0.01], [1.13, 0.048, 0.054, k * 0.236], [1.3, 0.056, 0.062, k * 0.216], [1.4, 0.062, 0.066, k * 0.192], [1.462, 0.04, 0.044, k * 0.17], [1.475, 0.008, 0.01, k * 0.165]]
    add(loft(leg, cloth, { nu: 14, nv: 26, fold: (y, a) => ripple(0.5, 0.07, 0.006, 1)(y, a) + ripple(0.13, 0.06, 0.007, 2)(y, a) }), 1, k, 3); add(loft(arm, cloth, { nu: 12, nv: 24, fold: (y, a) => ripple(1.13, 0.08, 0.006, 1)(y, a) + ripple(0.93, 0.04, 0.004, 1)(y, a) }), 2, k, 1)
    add(ball(1, shoe, [k * 0.1, 0.045, -0.05], [0.046, 0.042, 0.125], 12), 1, k, 0); add(box(0.082, 0.022, 0.25, ink(0.4), k * 0.1, 0.011, -0.048), 1, k, 0); add(ball(1, skin, [k * 0.237, 0.82, -0.016], [0.022, 0.055, 0.036], 10), 2, k, 0); add(ball(1, skin, [k * 0.222, 0.83, -0.05], [0.013, 0.034, 0.014], 6), 2, k, 0)
  } return g
}

// ---------- paper ----------
const SHEETS = 20, THICK = 0.052, PILE = SHEETS * THICK
const STACK = { vertexHead: 'attribute vec3 aSheet; attribute vec4 iM;', vertexBody: /* glsl */ `{ // iM: untidiness, how far it has shrunk to half as many sheets, lean of the pile, which one it is
  float a = (fract(aSheet.y + iM.w) - .5) * iM.x * .8, c = cos(a), s = sin(a), up = aSheet.x / ${SHEETS}.; vec3 q = position; q.xz = mat2(c, s, -s, c) * q.xz; q.x += (fract(aSheet.z + iM.w * 1.7) - .5) * .13 * iM.x; q.z += (fract(aSheet.y * 7. + iM.w * 2.3) - .5) * .13 * iM.x + iM.z * up * up; q.y += (floor(aSheet.x * .5) - aSheet.x) * ${THICK} * iM.y; transformed = q; vInkP = position + iM.w * 5.; }` }
const pile = (n, seed, w) => { const g = new THREE.Group(); for (let i = 0; i < n; i++) { const b = box(w, 0.05, w * 0.78, ink(1.0 - 0.12 * (i % 3 === 1), { glow: 0.1 }), (rnd(i + seed) - 0.5) * 0.1, i * 0.054 + 0.025, (rnd(i * 3 + seed) - 0.5) * 0.08); b.rotation.y = (rnd(i * 5 + seed) - 0.5) * 0.5; g.add(b) } return g }

// ---------- agents ----------
/** A small round machine that floats, one lens for an eye, two thin arms. Faces +z. arms: where elbow and hand are on its right. */
function agent([b, c]) {
  const g = new THREE.Group(), shell = ink(1.15, { glow: 0.42 }), dark = ink(0.04), trim = ink(0.42), shine = ink(1.3, { glow: 1.2 }), eye = (o, k) => { o.userData.eye = [k]; g.add(o) }
  g.add(ball(0.3, shell, [0, 0, 0], [1, 0.94, 0.94], 26)); eye(ball(0.245, dark, [0, 0.03, 0.095], [1, 0.74, 0.9], 22), 1); eye(ball(0.082, shine, [0, 0.035, 0.305], [1, 1, 0.45], 14), 2); eye(ball(0.026, shine, [0.105, 0.105, 0.272], [1, 1, 0.5], 8), 1)
  eye(rod(V(0, 0.27, 0), V(0, 0.44, 0), 0.014, trim, 0.012, 6), 3); eye(ball(0.038, shine, [0, 0.46, 0], undefined, 10), 3)
  for (const k of [-1, 1]) { const f = ([x, y, z]) => V(k * x, y, z), a = V(k * 0.27, -0.06, 0.02), e = f(b), h = f(c); g.add(ball(0.05, trim, a.toArray(), undefined, 8), rod(a, e, 0.034, trim, 0.028, 8), ball(0.034, trim, e.toArray(), undefined, 8), rod(e, h, 0.027, trim, 0.022, 8), ball(0.05, shell, h.toArray(), undefined, 10)) } return g
}
const ARMS = { fly: [[0.44, -0.16, 0.02], [0.46, -0.24, -0.24]], hold: [[0.43, -0.2, 0.08], [0.3, -0.46, 0.08]], up: [[0.45, 0.12, 0.05], [0.3, 0.38, 0.05]] }
const AGENT = { vertexHead: 'attribute float aEye; attribute vec3 pHold, pUp; attribute vec4 iW; uniform float uT;', vertexBody: /* glsl */ `{ // iW: arms down, arms up, and where the lens looks: to its left, up
  vec3 q = position + iW.x * (pHold - position) + iW.y * (pUp - position), m = normal; float id = float(gl_InstanceID);
  if (aEye > .5 && aEye < 2.5) { if (aEye > 1.5) q.y = .035 + (q.y - .035) * (1. - .92 * smoothstep(.965, .985, sin(uT * (.8 + .11 * mod(id, 5.)) + id * 2.4))); float s = sin(iW.z), c = cos(iW.z); q.xz = vec2(q.x * c + q.z * s, q.z * c - q.x * s); m.xz = vec2(m.x * c + m.z * s, m.z * c - m.x * s); s = sin(iW.w); c = cos(iW.w); q.yz = vec2(q.y * c + q.z * s, q.z * c - q.y * s); m.yz = vec2(m.y * c + m.z * s, m.z * c - m.y * s); }
  if (aEye > 2.5) q.xz += (q.y - .27) * .35 * vec2(sin(uT * 5.1 + id), sin(uT * 4.3 + id * 2.)); // the aerial wobbles
  transformed = q; vNormal = normalize(normalMatrix * (mat3(instanceMatrix) * m)); vInkP = position + id; }` }

// ---------- the gateways behind ----------
/** Where they stand: rows on the way to the horizon, each row on its own long walkway, in a fan as wide as the picture. */
const ROWS = Array.from({ length: 9 }, (_, r) => ({ z: -33 - r * 15 - r * r * 0.7, half: 44 + r * 16, gap: 25 + r * 0.6, shift: (r % 2) * 0.5 + 0.08 * r }))
const FEW = /* glsl */ `attribute vec4 aLimb; attribute vec4 iG; uniform float uT, uFar; varying float vTone; varying vec3 vAt;
void main(){ // iG: the gate's x and z, this one's place in its procession, its size
  float L = 22., s = fract(iG.z + uT * .055) * L - L * .5, free = smoothstep(-.6, 1.2, s), ph = s * 2.6 + iG.z * 40., b = 1. - free; vec3 q = position, n = normal;
  float kind = aLimb.x, k = iG.w * ${K} * smoothstep(0., .8, L * .5 - abs(s));
  if (kind > .5 && kind < 1.5) q.x += aLimb.y * sin(ph) * (.92 - q.y) * .55; // legs
  else if (kind < .5) q.x += max(q.y - .93, 0.) * .62 * b; // back and head
  else if (kind < 2.5) { q.y = mix(q.y, .5 + q.y * .55, free) + free * 1.25; q.x += free * .55; } // its paper
  else { q += vec3(.55, 0., 0.) ; q *= step(.3, free); q.y += .12 * sin(uT * 2. + iG.z * 30.); } // the agent
  q *= k; q.x += iG.x + s; q.y += ${Y.toFixed(1)} - (1. - uFar) * 13.; q.z += iG.y; vTone = aLimb.z * (.55 + .45 * max(dot(n, normalize(vec3(-.45, .55, .7))), 0.)) * (kind < 1.5 ? mix(.6, 1.15, free) : 1.);
  vec4 w = modelMatrix * vec4(q, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
/** From the sea they would only clutter the picture, so they are under water until the camera climbs, and then come out of the haze. */
const GHOST = 'mix(.35, 1., smoothstep(3.8, 10., cameraPosition.y))'

/** Builds the scene. `like`: the film's figure. `rest`: awaited between parts, so that building it never holds up a frame. */
export async function makeDeloitte({ like, rest = async () => {} }) {
  const group = new THREE.Group(), gate = new THREE.Group(), way = new THREE.Group(), rock = ink(0.72, { dir: [0.1, 1, 0.15] }), dark = ink(0.05), k = { t: 0, up: 0, eye: 3.3, flash: 0 }

  // ---------- the slab, with a way through it from side to side ----------
  const o = new THREE.Group(), top = Y + OPEN; o.add(put(mesh(rough(W, H - top, D, 5), rock), 0, (H + top) / 2, 0)); for (const e of [-1, 1]) for (const d of [-1, 1]) o.add(put(mesh(rough(0.8, top + 1.5, 0.62, e * 3 + d), rock), e * (W / 2 - 0.42), top / 2 - 0.75, d * (D / 2 - 0.32)))
  const body = still(o), lamp = new THREE.Group(); lamp.add(box(W - 0.9, OPEN, 0.1, ink(1.2, { glow: 0.95 }), 0, Y + OPEN / 2, -D / 2 + 0.1), box(W - 1.7, 0.1, 0.16, ink(1.3, { glow: 1.2 }), 0, top - 0.06, D / 2 - 0.3)); for (const e of [-1, 1]) lamp.add(box(0.05, OPEN, 0.1, ink(1.2, { glow: 0.95 }), e * (W / 2 - 0.83), Y + OPEN / 2, D / 2 - 0.36))
  gate.add(body, still(lamp, { light: 'inkLight *= uLit; inkToneV = mix(.25, inkToneV, min(uLit, 1.));' })); body.children[0].onBeforeRender = (r, s, c) => { k.eye = c.position.y - (group.parent?.position.y || 0) }
  await rest(); const black = new THREE.MeshBasicMaterial({ color: 0x050505 }), face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.4, H - top - 0.36), black), text = words(W - 0.7, 3.1, TEXT); face.position.set(0, (H + top) / 2, D / 2 + 0.02); face.renderOrder = -1; gate.add(face); document.fonts?.ready.then(() => text.again()); group.add(gate, text); await rest()

  // ---------- the walkway, and the paper that lies about on it ----------
  const deck = new THREE.Group(); deck.add(box(FAR * 2 + 6, 0.24, 2.7, ink(0.72), 0, Y - 0.12, 0)); for (let i = -76; i <= 76; i++) deck.add(box(0.045, 0.25, 2.72, dark, i * 0.8, Y - 0.115, 0)); for (let i = -27; i <= 27; i++) for (const e of [-1.1, 1.1]) deck.add(rod(V(i * 2.2 + 1.1, -0.9, e), V(i * 2.2 + 1.1, Y - 0.2, e), 0.09, ink(0.36), 0.09, 7)); way.add(still(deck)); await rest()
  const old = new THREE.Group(); [[-5.3, 16, -1.05], [-7.3, 9, 1.05], [-9.2, 27, -1.05], [-10.9, 14, 1.05], [-13, 30, -1.05], [-14, 8, 1.05], [-15.6, 24, -1.05], [-17.4, 12, 1.05], [-20, 26, -1.0], [-23, 15, 1.0], [-27, 28, -1.0], [-32, 20, 1.0], [-38, 25, -1.0]].forEach(([x, n, z]) => old.add(put(pile(n, n * 7, 0.6), x, Y, z, rnd(n), 1.18)))
  for (let i = 0; i < 34; i++) { const b = box(0.42, 0.014, 0.32, ink(1.02, { glow: 0.12 }), -4.6 - 17 * rnd(i), Y + 0.012, (rnd(i * 3) - 0.5) * 2.4); b.rotation.y = rnd(i * 7) * 3; old.add(b) } const litter = still(old); way.add(litter); group.add(way); await rest()

  // ---------- everyone on it ----------
  const folk = []; for (const coat of [true, false]) { const p = still(walker(coat), undefined, { extra: (m) => ({ aPart: m.userData.part }), ...BODY }).children[0]; folk.push(crowd(p.geometry, p.material, MAX >> 1, ['iA', 'iB', 'iC', 'iT'])); await rest() }
  const S = new THREE.Group(); for (let i = 0; i < SHEETS; i++) { const m = mesh(new THREE.BoxGeometry(0.46, 0.048, 0.4), ink(1.02 - 0.14 * (rnd((i >> 1) * 3) > 0.66), { glow: 0.12 }), [0, (i + 0.5) * THICK, 0]); m.userData.sheet = [i, rnd(i * 5 + 1), rnd(i * 9 + 2)]; S.add(m) } const s0 = still(S, undefined, { extra: (m) => ({ aSheet: m.userData.sheet }), ...STACK }).children[0], stacks = crowd(s0.geometry, s0.material, MAX, ['iM'])
  const shapes = ['fly', 'hold', 'up'].map((n) => still(agent(ARMS[n]), undefined, { extra: (m) => ({ aEye: m.userData.eye || [0] }), ...AGENT, uniforms: { uT: HAZE.uT } }).children[0]), agents = crowd(shapes[0].geometry, shapes[0].material, MAX, ['iW']); agents.geometry.setAttribute('pHold', shapes[1].geometry.attributes.position); agents.geometry.setAttribute('pUp', shapes[2].geometry.attributes.position); group.add(...folk, stacks, agents); await rest()

  // sheets that the wind takes off the piles: up, over and down into the sea
  const page = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(0.44, 0.34, 4, 1), seeds = new Float32Array(54 * 3).map((_, i) => rnd(i * 1.7 + 3)); page.index = quad.index; page.setAttribute('position', quad.attributes.position); page.setAttribute('iS', new THREE.InstancedBufferAttribute(seeds, 3)); page.instanceCount = 54
  const loose = new THREE.Mesh(page, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT: HAZE.uT, uDay: HAZE.uDay }, vertexShader: /* glsl */ `attribute vec3 iS; uniform float uT; varying vec3 vN; varying vec2 vQ;
    void main(){ float l = fract(uT / (5. + 4. * iS.z) + iS.x), e = iS.y * 40.; vec3 q = position * smoothstep(0., .06, l); q.z += .09 * sin(q.x * 9. + uT * 7. + e); float a = l * 13. + e, b = .8 * sin(l * 17. + e), c = e * 3. + l * 5.; q.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.yz; q.xy = mat2(cos(b), sin(b), -sin(b), cos(b)) * q.xy; q.xz = mat2(cos(c), sin(c), -sin(c), cos(c)) * q.xz;
      vec3 at = vec3(-4.6 - 17. * iS.y * iS.y - 4.5 * l + .5 * sin(l * 11. + e), ${(Y + 1.6).toFixed(1)} + 1.4 * iS.z + (5.5 + 4. * iS.x) * l - (11. + 5. * iS.x) * l * l, (iS.z - .5) * 2. + 1.6 * l + .5 * cos(l * 9. + e)); vN = normalize(vec3(0., sin(a), cos(a))); vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(at + q, 1.); }`, fragmentShader: 'uniform float uDay; varying vec3 vN; varying vec2 vQ; void main(){ float c = mix(.2, .82, smoothstep(-.5, .5, vN.z)); if (vQ.x > .12 && vQ.x < .88 && fract(vQ.y * 5.) < .24 && vQ.y > .15 && vQ.y < .85) c *= .35; gl_FragColor = vec4(vec3(c * mix(.4, 1., uDay)), 1.); }' })); loose.frustumCulled = false; way.add(loose); await rest()

  // ---------- him, and what is on his screen ----------
  let beat = 0; const SW = 1.62, SH = 0.92, desk = makeDesk({ like, w: SW, h: SH, draw(x, w, h) {
    const c = [w / 2, h / 2]; x.fillStyle = '#070707'; x.fillRect(0, 0, w, h); x.lineWidth = 6; x.fillStyle = '#fff'; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU - PI / 2, q = [c[0] + cos(a) * w * 0.33, c[1] + sin(a) * h * 0.37], u = ((beat + i * 4) % 9) / 8; x.strokeStyle = '#8a8a8a'; x.beginPath(); x.moveTo(...c); x.lineTo(...q); x.stroke(); x.beginPath(); x.arc(...q, h * 0.055, 0, TAU); x.fill(); if (beat) { x.beginPath(); x.arc(lerp(c[0], q[0], u), lerp(c[1], q[1], u), h * 0.026, 0, TAU); x.fill() } } x.beginPath(); x.arc(...c, h * 0.1, 0, TAU); x.fill() } }); group.add(desk.group, desk.ring); await rest()

  // ---------- light that falls out of the opening, and white water ----------
  const soft = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.42)'); g.addColorStop(0.65, 'rgba(255,255,255,.09)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c) })()
  const shine = () => new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shine()), flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shine()); pool.rotation.x = -PI / 2; group.add(pool, flash)
  const feet = new THREE.InstancedMesh(foam(0.46, 0.38, 1).geometry, desk.ring.material, 4); feet.frustumCulled = false; group.add(feet)

  // ---------- row upon row behind ----------
  const g1 = new THREE.Group(); g1.add(box(W, H - top, D, rock, 0, (H + top) / 2, 0), box(W - 0.5, H - top - 0.5, 0.05, ink(0.02), 0, (H + top) / 2, D / 2 + 0.03), box(3.6, 0.62, 0.05, ink(1.2, { glow: 0.6 }), -1.9, H - 1.1, D / 2 + 0.07), box(2.2, 0.26, 0.05, ink(1.1, { glow: 0.4 }), -2.6, H - 1.95, D / 2 + 0.07), box(W - 0.8, OPEN, 0.1, ink(1.3, { glow: 1.1 }), 0, Y + OPEN / 2, -D / 2 + 0.1)); for (const e of [-1, 1]) for (const d of [-1, 1]) g1.add(box(0.75, top + 1, 0.6, rock, e * (W / 2 - 0.4), top / 2 - 0.5, d * (D / 2 - 0.3)))
  g1.add(box(24, 0.24, 2.7, ink(0.72), 0, Y - 0.12, 0)); for (let i = -5; i <= 5; i++) g1.add(rod(V(i * 2.2, -0.9, 1.1), V(i * 2.2, Y - 0.2, 1.1), 0.09, ink(0.3), 0.09, 5))
  const spots = ROWS.flatMap(({ z, half, gap, shift }, r) => { const out = [], n = ceil(half / gap); for (let i = -n; i <= n; i++) { const x = (i + shift) * gap + (rnd(i * 7 + r) - 0.5) * 3; if (abs(x) < half) out.push([x, z + (rnd(i * 5 + r * 3) - 0.5) * 4, 0.86 + 0.12 * rnd(i + r * 9)]) } return out })
  const far = still(g1, { see: GHOST }, { vertexHead: 'uniform float uFar;', vertexBody: 'transformed.y -= (1. - uFar) * 13.;', uniforms: { uFar: HAZE.uFar } }).children.map((c) => { const m = new THREE.InstancedMesh(c.geometry, c.material, spots.length); spots.forEach(([x, z, s], i) => m.setMatrixAt(i, new THREE.Matrix4().makeScale(s, s, s).setPosition(x, 0, z))); m.frustumCulled = false; m.renderOrder = -1; return m }); await rest()
  const g2 = new THREE.Group(), part = (o, kind, k = 0) => { o.userData.limb = [kind, k, o.userData.ink.tone, 0]; g2.add(o) }; part(rod(V(0, 0.85, 0), V(0, 1.46, 0), 0.17, ink(0.7), 0.15, 6), 0); part(ball(0.13, ink(0.1), [0, 1.66, 0], undefined, 6), 0); for (const e of [-1, 1]) part(rod(V(0, 0, e * 0.1), V(0, 0.95, e * 0.1), 0.075, ink(0.16), 0.1, 5), 1, e); part(box(0.42, 1.1, 0.46, ink(1), 0.62, 1.5, 0), 2); part(ball(0.34, ink(1.1), [0, 3.15, 0], undefined, 8), 3)
  const f0 = pack(g2, { extra: (m) => ({ aLimb: m.userData.limb }) }).children[0].geometry, few = new THREE.InstancedBufferGeometry(), PER = 11, iG = new Float32Array(spots.length * PER * 4); few.index = f0.index; for (const n of ['position', 'normal', 'aLimb']) few.setAttribute(n, f0.attributes[n]); spots.forEach(([x, z, s], i) => { for (let j = 0; j < PER; j++) iG.set([x, z, (j + 0.35 * rnd(i * 31 + j)) / PER + rnd(i), s], (i * PER + j) * 4) }); few.setAttribute('iG', new THREE.InstancedBufferAttribute(iG, 4)); few.instanceCount = spots.length * PER
  const tiny = new THREE.Mesh(few, new THREE.ShaderMaterial({ uniforms: HAZE, vertexShader: FEW, fragmentShader: `${FOG} varying float vTone; void main(){ float hz = 1. - (1. - haze()) * (${GHOST}); gl_FragColor = vec4(mix(vec3(vTone * vTone * .8), vec3(mix(.004, .36, uDay)), hz), 1. - smoothstep(.1, .4, hz)); }` })); tiny.frustumCulled = false; tiny.renderOrder = -1; const behind = new THREE.Group(); const rim = new THREE.Mesh(new THREE.RingGeometry(380, 2600, 48, 1), new THREE.ShaderMaterial({ uniforms: { uDay: HAZE.uDay }, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uDay; void main(){ gl_FragColor = vec4(vec3(mix(.004, .36, uDay)), 0.); }' })); rim.rotation.x = -PI / 2; rim.position.y = -1.2; behind.add(...far, tiny, rim); group.add(behind); group.visible = false; await rest() // the sea is drawn half a kilometre far: from high up its edge would show against the night under the sky

  // ---------- how they walk ----------
  // Distance and strides since the lift, worked out once: slow and steady before it, quick and steady after it, smooth in between.
  const TAB = 40, ran = [0], strides = [0], pace = (u) => lerp(SLOW, FAST, ss(0, PICK, u)); for (let i = 1; i <= TAB; i++) { const v = pace(((i - 0.5) / TAB) * PICK); ran.push(ran[i - 1] + (v * PICK) / TAB); strides.push(strides[i - 1] + ((v / strideLength(v)) * PICK) / TAB) }
  const along = (T, a, b, u) => { if (u <= 0) return u * a; if (u >= PICK) return T[TAB] + (u - PICK) * b; const f = (u / PICK) * TAB, i = min(TAB - 1, f | 0); return lerp(T[i], T[i + 1], f - i) }, before = -(FAR + 3) / (SLOW * K), after = (FAR + 3) / (FAST * K)
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = V(), P2 = V(), C1 = V(), C2 = V(), SZ = V(), ST = V(), foot = {}, seen = new Map(), arm = [0, 0], RIGHT = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -PI / 2)
  /** One leg, as angles, from where the foot is at part p of its stride. */
  const leg = (out, i, j, l, p, v, y) => { ankle(foot, p, v); const f = foot.f, d = y - foot.y, r = min(hypot(f, d), THIGH + SHIN - 0.002), kn = PI - acos(clamp((THIGH * THIGH + SHIN * SHIN - r * r) / (2 * THIGH * SHIN), -1, 1)), h = atan2(f, d) + acos(clamp((THIGH * THIGH + r * r - SHIN * SHIN) / (2 * THIGH * r), -1, 1)); out[0][i] = h; out[1][j] = kn; out[1][l] = -foot.pitch + h - kn; return h }
  /** Shoulder and elbow for a hand f forward and y up, with the back leaning. */
  const reach = (f, y, lean) => { const a = 0.3, b = 0.31, df = f - 0.48 * sin(lean), dy = 0.95 + 0.48 * cos(lean) - y, r = clamp(hypot(df, dy), 0.12, a + b - 0.004); arm[1] = PI - acos(clamp((a * a + b * b - r * r) / (2 * a * b), -1, 1)); arm[0] = atan2(df, dy) - acos(clamp((a * a + r * r - b * b) / (2 * a * r), -1, 1)) + lean; return arm }
  const A1 = [null, [0, 0, 0]]

  return {
    group, k,
    /** Everything back under the sea. */
    reset() { k.eye = 0; k.up = k.t = k.flash = 0; beat = 0; HAZE.uFar.value = HAZE.uLit.value = 0; seen.clear(); group.visible = false },
    /** on: the scene should be up. day: 0 night to 1. tall: a phone held upright. splash(x, y, z, power): throws up water, at a place in the world. */
    update(t, dt, { on, day = 1, tall, splash }) {
      if (!on && !k.up) return; const was = k.up; k.up = clamp(k.up + (on ? dt / 0.8 : -dt / 0.6)); if (!k.up) { this.reset(); return } group.visible = true; k.t += min(dt, 0.1); const T = k.t, out = (a, b) => { const u = clamp((k.up - a) / (b - a)); return on ? 1 + 1.9 * (u - 1) ** 3 + 0.9 * (u - 1) ** 2 : u * u * (3 - 2 * u) }
      // On a phone the camera stands further right, and the gate is narrower.
      const X = tall ? 1.4 : 0.1, wide = tall ? 0.66 : 1, sunk = -DIP * (1 - out(0, 0.85)), low = -8 * (1 - out(0.05, 0.95)), LIFT = X - (tall ? 1.05 : 1.75), edge = (W / 2) * wide; HAZE.uDay.value = day; HAZE.uT.value = t
      const climb = ss(5, 14, k.eye), f0 = HAZE.uFar.value; HAZE.uFar.value = on ? clamp(f0 + (k.eye > 3.9 ? dt / 0.7 : -dt / 0.5)) : min(f0, k.up)
      behind.visible = HAZE.uFar.value > 0; const li = T - LIT, lit = li < 0 ? 0 : li < 0.05 ? 0.7 : li < 0.1 ? 0.12 : li < 0.15 ? 0.8 : li < 0.19 ? 0.4 : 1 + 0.35 * exp(-(li - 0.19) * 7) + 0.015 * sin(t * 2.1); HAZE.uLit.value = lit * ss(0, 0.5, k.up)
      gate.position.set(X, sunk, Z); gate.scale.x = wide; const ts = tall ? 0.92 : 1; text.scale.setScalar(ts); text.position.set(X - edge + 0.32 + ((W - 0.7) * ts) / 2, sunk + H - 0.42 - 1.55 * ts, Z + D / 2 + 0.05); way.position.set(X, low, Z); litter.position.x = loose.position.x = W / 2 - edge
      const DS = tall ? 1.02 : 1.3, dz = -7.2, dy = lerp(-4.2, 0.3, out(0.25, 1)); desk.group.position.set(X, dy, dz); desk.group.scale.setScalar(DS); desk.ring.position.set(X, 0.09, dz - 0.35 * DS); desk.ring.scale.setScalar(DS); desk.ring.visible = k.up > 0.85; desk.update(t, dt)
      for (let i = 0; i < 4; i++) feet.setMatrixAt(i, M.makeTranslation(X + (i & 1 ? 1 : -1) * (edge - 0.42 * wide), 0, Z + (i & 2 ? 1 : -1) * (D / 2 - 0.32))); feet.instanceMatrix.needsUpdate = true; feet.visible = k.up > 0.3; feet.position.y = 0.09
      pool.position.set(X, 0.32, Z + 3.6); pool.scale.set(11 * wide, 9, 1); pool.material.opacity = 0.34 * HAZE.uLit.value * (1 - 0.6 * climb); pool.visible = lit > 0

      // everyone whose place is on the walkway now, and the agent of everyone who has one
      const view = k.eye > 6 ? FAR : tall ? 9 : 27, n0 = ceil((T - FIRST - after) / GAP), n1 = floor((T - FIRST - before) / GAP), SX = X, SY = dy + (0.98 + SH / 2) * DS, SZZ = dz - 0.86 * DS; let c0 = 0, c1 = 0, c2 = 0, c3 = 0, pops = 0
      for (let n = n0; n <= n1; n++) {
        const id = ((n % 997) + 997) % 997, r1 = rnd(id * 3.1), r2 = rnd(id * 5.3 + 1), r3 = rnd(id * 7.7 + 2), a = T - FIRST - n * GAP, x = LIFT + along(ran, SLOW, FAST, a) * K; if (abs(x - X) > view) continue; const whole = ss(view, view - 1.5, abs(x - X))
        // u: seconds since the paper was lifted off them. Those already through when the scene comes up are helped first, one after another.
        const lift = FIRST + n * GAP, h = n < 0 ? BURST + 0.48 + 0.11 * -n : lift, u = T - h, s = 0.93 + 0.13 * r1, G = K * s, v = pace(a) * (K / G), free = n < 0 ? ss(0.04, 0.6, u) : ss(0.08, 0.85, u), bent = 1 - free, back = [1, 0, 1, 1, 0, 0, 1, 0][id % 8] > 0
        const ph = along(strides, SLOW / strideLength(SLOW), FAST / strideLength(FAST), a) * (K / G) ** 0.56 + r3, hh = pelvisHeight(ph, v) - HIP - 0.055 * bent, z = Z + (r2 - 0.5) * 0.5
        const o = folk[id & 1], j = id & 1 ? c1++ : c0++, q = j * 4; A1[0] = o.iA.subarray(q, q + 4); const L1 = A1[1]
        let hr = leg([o.iA, L1], q, 0, 1, ph, v, hh); o.iA[q + 1] = L1[0]; o.iA[q + 2] = L1[1]; let hl = leg([o.iA, L1], q + 3, 0, 1, ph + 0.5, v, hh); o.iB[q] = L1[0]; o.iB[q + 1] = L1[1]
        const relief = exp(-(((u - 1.0) / 0.4) ** 2)), step = sin(ph * TAU * 2), lean = lerp(0.045 - 0.12 * relief, (back ? 0.78 : 0.44) + 0.02 * step, bent), neck = lerp(-0.03 - 0.3 * relief, back ? 0.12 : 0.3, bent) + 0.06 * free * sin(t * 0.6 + r3 * 9)
        o.iB[q + 2] = lean; o.iB[q + 3] = neck; const Bh = hh - 0.932
        // what they carry: a pile in both arms, or one on the back with their arms hanging
        const pf = back ? 0.07 : 0.64, py = back ? 1.27 : 0.86, sway = 0.05 * sin(ph * TAU * 2 + 1.2)
        for (const e of [1, -1]) { const hip = e > 0 ? hl : hr, sw = hip * 0.95 - 0.1, el = 0.28 + 0.45 * max(0, sw), w = e > 0 ? 0 : 2; if (back) { arm[0] = lean + sw * 0.6 + 0.12; arm[1] = 0.3 + 0.2 * max(0, sw) } else reach(pf - 0.13, py + 0.02, lean); let sh = lerp(sw, arm[0], bent), eb = lerp(el, arm[1], bent); if (e > 0 && r3 > 0.62) { const wave = ss(1.3, 1.8, u) * ss(4.2, 3.6, u); sh = lerp(sh, 2.35, wave); eb = lerp(eb, 0.55 + 0.28 * sin(t * 8), wave) } sh += 0.5 * relief * free; eb += 0.35 * relief * free; o.iC[q + w] = sh; o.iC[q + w + 1] = eb }
        o.iT[q] = lerp(0.4 + 0.2 * r1, [0.76, 1.12, 0.9, 1.02, 0.7][id % 5], free); o.iT[q + 1] = r3 < 0.25 ? 0.62 : 0.1 + 0.2 * r1; o.iT[q + 2] = 0.2 + 0.28 * rnd(id * 2.3); o.iT[q + 3] = r1
        o.setMatrixAt(j, M.compose(P.set(x, low + Y + Bh * G, z), RIGHT, SZ.setScalar(G * whole)))

        // the agent: out of the screen, over to the pile, up with it, and along beside them
        const far0 = abs(x - X), F = n < 0 ? 0.5 + 0.01 * far0 : 1.05, tidy = ss(0.5, 1.5, u), tall1 = 0.9 + 0.2 * r1, hgt = tall1 * (1 - 0.5 * tidy), over = (id >> 1) & 1, PH = PILE * hgt * K; ST.set(x + pf * G, low + Y + (Bh + py) * G, z)
        const bob = 0.07 * sin(t * 2.3 + r1 * 20), held = lerp(0.43, 0.39, over) * A
        if (u > -F) {
          const m = c3++, e = clamp((u + F) / F), up = ss(0.1, 0.75, u), go = ss(0.3, 1.5, u), sit = over * ss(0.7, 1.5, u); P2.set(ST.x, ST.y + PH + held, ST.z + 0.05)
          const fx = x + lerp(1.1, 0.35, over) * 1.05, fy = low + Y + lerp(3.3, 3.35, over) * (0.97 + 0.06 * r2), fz = Z + lerp(0.95, 0.55, over); P2.set(lerp(P2.x, fx, go), lerp(P2.y + 0.55 * up, fy, go) + bob * go, lerp(P2.z, fz, go))
          if (e < 1) { const w = e * e * (3 - 2 * e), i = 1 - w, side = Math.sign(P2.x - SX) || 1; C1.set(SX + side * 0.5, SY + 2.3, SZZ + 0.7); C2.set(P2.x - side * min(3, far0 * 0.5), P2.y + 1.0, max(P2.z, Z + 0.4) + 0.9); const a0 = i * i * i, a1 = 3 * i * i * w, a2 = 3 * i * w * w, a3 = w * w * w; P2.set(a0 * SX + a1 * C1.x + a2 * C2.x + a3 * P2.x, a0 * SY + a1 * C1.y + a2 * C2.y + a3 * P2.y, a0 * SZZ + a1 * C1.z + a2 * C2.z + a3 * P2.z) }
          let g = seen.get(n); if (!g) { seen.set(n, (g = { x: P2.x, y: P2.y, z: P2.z, vx: 0, vz: 0 })); if (T > 0.1) pops++ } const kv = 1 - exp(-dt * 9), wx = dt > 0 ? (P2.x - g.x) / dt : 0, wz = dt > 0 ? (P2.z - g.z) / dt : 0; g.vx += (clamp(wx, -14, 14) - g.vx) * kv; g.vz += (clamp(wz, -9, 9) - g.vz) * kv; g.x = P2.x; g.z = P2.z
          const air = e < 1 ? ss(0, 0.12, e) * ss(1, 0.8, e) : 0, yaw = lerp(0.62 + 0.25 * sin(t * 0.5 + r2 * 9), clamp(g.vx * 0.2, -1.15, 1.15), air), pop = clamp(e * F / 0.24), big = A * whole * (pop < 1 ? pop * (2.1 - 1.1 * pop) : 1); E.set(clamp(g.vz * 0.05, -0.4, 0.4) + 0.1 * up * (1 - go), yaw, clamp(-g.vx * 0.055, -0.5, 0.5) + 0.05 * sin(t * 1.7 + r3 * 9)); agents.setMatrixAt(m, M.compose(P2, Q.setFromEuler(E), SZ.set(big * (1 - 0.18 * air), big * (1 - 0.1 * air), big * (1 + 0.2 * air))))
          const w = m * 4, grab = ss(0.72, 1, e), peek = ss(0.55, 0.8, sin(t * 0.9 + r1 * 15)); agents.iW[w] = grab * (1 - sit); agents.iW[w + 1] = sit; agents.iW[w + 2] = lerp(0.35 * sin(t * 0.8 + r3 * 20), -0.75, peek) * go; agents.iW[w + 3] = lerp(lerp(0, -0.55, grab), lerp(0.05, -0.5, peek), go)
          if (u > 0) { const th = lerp(-PI / 2, PI / 2, sit), arc = cos(th) * (held + PH / 2), dyy = sin(th) * (held + PH / 2); ST.set(P2.x + arc * 0.8, P2.y + dyy - PH / 2, P2.z + arc * 0.5) }
        }
        { const m = c2++, w = m * 4; E.set(0, (r3 - 0.5) * 0.5 - (u > 0 ? 0.5 * ss(0.3, 1.2, u) : 0), 0); stacks.setMatrixAt(m, M.compose(ST, Q.setFromEuler(E), SZ.set(K, K * tall1, K).multiplyScalar(whole))); stacks.iM[w] = 1 - 0.75 * tidy; stacks.iM[w + 1] = tidy; stacks.iM[w + 2] = u > 0 ? 0.12 * sin(u * 9) * exp(-u * 1.6) : sway; stacks.iM[w + 3] = r2 }
      }
      folk[0].count = c0; folk[1].count = c1; stacks.count = c2; agents.count = c3; for (const o of [...folk, stacks, agents]) o.send(); if (seen.size > 90) for (const n of seen.keys()) if (n < n0) seen.delete(n)

      k.flash = max(k.flash * exp(-dt * 5), pops ? 1 : 0.0); flash.position.set(SX, SY, SZZ + 0.12); flash.scale.setScalar(2.2 + 2.2 * k.flash); flash.material.opacity = 0.7 * k.flash; flash.visible = k.flash > 0.02
      const b = floor(t * 4) + 1; if (b !== beat && T > LIT) { beat = b; desk.screen.again() }
      if (splash && k.up !== was && k.up < 0.9) { const g = group.position, q = rnd(t * 60), p = rnd(t * 91); splash(g.x + X + (q < 0.5 ? -1 : 1) * (edge - 0.4) + (p - 0.5) * 1.4, 0.1, g.z + Z + 1.9, 1); splash(g.x + X + (p - 0.5) * 4, 0.1, g.z + dz + 1.7, 0.6) }
    },
  }
}
