// Deloitte, 2025 to now: a wall of self-review cells, him at his desk, and nine AI agents that leave his screen as lights. The wall comes apart, its cells fly out over the sea after them, and each one comes down as a team's card with its results on it.
// Everything runs on the scene's own clock, k: seconds since it came up.
import * as THREE from 'three'
import { makeDesk } from './desk.js'
import { V, ink, box, flat, foam, pack } from './kit.js'
import { clamp, lerp, ss, rnd, TAU } from './util.js'

const { sin, cos, PI, max, min, hypot, floor } = Math, SANS = 'Archivo, "Helvetica Neue", Arial, sans-serif', MONO = '"Martian Mono", Menlo, monospace', PAPER = '#dcdcdc', INK = '#060606'
/** AGENTS: the true number. When they leave the screen and first come down, when the last card stands, how long a cell flies. */
const AGENTS = 9, LEAVE = 0.5, LAND = 1.25, DONE = 2.3, FLY = 0.72, STAMP = 1.66
/** The wall: columns and rows of cells, and how big a cell is. */
const COLS = 11, ROWS = 17, CW = 0.5, CH = 0.31, HEAD = 0.72, SIDE = 0.62
/** A team's card: width, height, thickness, and how far its foot is under water. */
const CARD = [1.55, 1.8, 0.08], FOOT = 0.32
const SLOTS = 3 // a light's last three hops are kept, so that a trail can fade while the light is off again

// Seen from high above, cards on edge would be thin lines, so they lean back as the camera climbs and go on facing it.
const LEAN = /* glsl */ `float leanBy(){ return -1.05 * smoothstep(5., 38., cameraPosition.y); }`
const CARD_V = /* glsl */ `attribute vec4 iPlace, iCell; attribute vec3 iNow, iWas, iTime; uniform float uK, uUp, uCells; uniform mat4 uSheet; uniform vec4 uTurn; varying vec2 vQ; varying vec3 vNow, vWas, vP, vS; varying vec4 vT; ${LEAN}
void main(){
  float cell = iCell.w * uCells, go = clamp((uK - iTime.x) / ${FLY.toFixed(2)} + 1., 0., 1.), e = cell > .5 ? go * go * (3. - 2. * go) : 1., a = leanBy(), s = iPlace.w;
  vec3 big = vec3(${CARD.map((v) => v.toFixed(3)).join(',')}) * s, size = mix(vec3(${CW}, ${CH}, .03), big, cell > .5 ? smoothstep(.1, .95, e) : 1.);
  float foot = -${FOOT.toFixed(2)} - a * .5 - (1. - uUp) * 3.4; if (cell < .5) { float r = clamp((uK - iTime.x) / .45 + 1., 0., 1.); foot -= (1. - r * (2. - r)) * 2.6; if (r <= 0.) size = vec3(0.); }
  vec3 to = vec3(iPlace.x, foot, iPlace.y) + vec3(0., cos(a), sin(a)) * big.y * .5, from = (uSheet * vec4(iCell.xy, .03, 1.)).xyz, c = mix(from, to, e);
  float lob = 4. * e * (1. - e); c.y += lob * (.5 + iTime.z * 1.5); c.x += lob * (iTime.z - .5) * 2.;
  float rx = a * e - cell * (iTime.z > .72 ? 6.2832 * e : lob * .7 * (iTime.z - .2)), ry = mix(uTurn.x, iPlace.z, e); vec3 q = position * size, n = normal;
  q = vec3(q.x, q.y * cos(rx) - q.z * sin(rx), q.y * sin(rx) + q.z * cos(rx)); q = vec3(q.x * cos(ry) + q.z * sin(ry), q.y, q.z * cos(ry) - q.x * sin(ry));
  vec4 w = modelMatrix * vec4(c + q, 1.); vP = w.xyz; vQ = position.xy + .5; vS = vec3(n.z, n.y, iCell.z); vNow = iNow; vWas = iWas; vT = vec4(uK - iTime.x, uK - iTime.y, cell > .5 ? step(.4, e) : 1., iTime.z); gl_Position = projectionMatrix * viewMatrix * w;
}`
const CARD_F = /* glsl */ `uniform sampler2D tDigits; uniform float uDay; varying vec2 vQ; varying vec3 vNow, vWas, vP, vS; varying vec4 vT;
float in1(float x, float a, float b, float f){ return clamp((min(x - a, b - x)) / f + .5, 0., 1.); } // 1 between a and b, soft over one pixel
void main(){
  vec2 f = fwidth(vQ) + 1e-5; float c = .72 + .1 * vT.w, d = length(vP - cameraPosition), fog = 1. - exp(-pow(d / mix(70., 115., uDay), 2.2));
  if (vS.x < .5) c = vS.y > .5 ? .8 : vS.x < -.5 ? .5 : .03;
  else if (vT.z < .5) { float e = min(min(vQ.x / (f.x * 1.1), (1. - vQ.x) / (f.x * 1.1)), min(vQ.y / (f.y * 1.1), (1. - vQ.y) / (f.y * 1.1))); c *= .25 + .75 * clamp(e, 0., 1.); if (vS.z > .5) c *= 1. - .97 * texture2D(tDigits, vec2((vS.z + .5 + clamp((vQ.x - .5) * 1.6, -.5, .5)) / 6., vQ.y)).r; }
  else {
    float fill = clamp(vT.x / .5, 0., 1.), turn = smoothstep(0., .7, vT.y), flash = exp(-max(vT.y, 0.) * 3.5) * step(0., vT.y); fill *= 2. - fill; vec3 v = mix(vWas, vNow, turn); float low = min(v.x, min(v.y, v.z));
    c = min(c + flash * .5, 1.); c = mix(c, .03, in1(vQ.y, .85, .92, f.y) * in1(vQ.x, .1, .52, f.x));
    for (int i = 0; i < 3; i++) { float y = .69 - .17 * float(i), at = in1(vQ.y, y - .05, y + .05, f.y), g = i == 0 ? v.x : i == 1 ? v.y : v.z; c = mix(c, .42, at * in1(vQ.x, .1, .9, f.x)); c = mix(c, g <= low + .001 ? .003 : .13, at * in1(vQ.x, .1, .1 + .8 * g * fill, f.x)); }
  }
  gl_FragColor = vec4(vec3(mix(c * mix(.45, 1., uDay), mix(.004, .36, uDay), fog)), 1. - .9 * smoothstep(.25, .8, fog));
}`
// A hop goes from aA to aB (xyz, and how far up a leaning card) over an arch. aP: how far its light is, how far the end of its trail is, how high the arch is, how big the light is.
const HOP = /* glsl */ `attribute vec4 aA, aB, aP; uniform float uUp; ${LEAN}
vec3 end(vec4 a, float s, float c){ return a.xyz + a.w * vec3(0., c, s); }
vec3 hop(float t){ float a = leanBy(), s = sin(a), c = cos(a); vec3 p = mix(end(aA, s, c), end(aB, s, c), t); p.y += 4. * t * (1. - t) * aP.z; return (modelMatrix * vec4(p, 1.)).xyz; }`
const TRAIL_V = /* glsl */ `${HOP} varying vec2 vQ; void main(){ float t = mix(aP.y, aP.x, position.x); vec3 p = hop(t), g = hop(t + .01) - hop(t - .01), v = cameraPosition - p; float d = length(v), w = max(.035, d * .0026) * (.35 + .65 * position.x) * uUp * step(aP.y + .002, aP.x); p += normalize(cross(g, v) + 1e-6) * position.y * w; vQ = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`
const LIGHT_V = /* glsl */ `${HOP} varying vec2 vQ; void main(){ vec3 p = hop(aP.x); vec4 c = viewMatrix * vec4(p, 1.); c.xy += position.xy * max(.13, -c.z * .0085) * 3. * aP.w * uUp; vQ = position.xy * 3.; gl_Position = projectionMatrix * c; c.z += 1.2; vec4 n = projectionMatrix * c; gl_Position.z = n.z / n.w * gl_Position.w; } // a little nearer than it is, or its own trail would cross it`

// Drawn over the finished sea. What they cover gets alpha 0, so that no outline of what is behind runs across a light.
const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }
/** The teams: rows that stand further apart the further off they are, in a fan as wide as the picture. */
function teams() {
  const out = []; let z = -11.4
  for (let r = 0; z > -118; r++) { const gap = 2.35 + r * 0.055, half = max(42, 8 - z * 1.06), n = floor(half / gap); for (let i = -n; i <= n; i++) { const id = r * 97 + i * 13, x = (i + (r % 2) * 0.5) * gap + (rnd(id) - 0.5) * 0.35; if (Math.abs(x) > half - 5 * rnd(id + 5)) continue; out.push({ x, z: z + (rnd(id + 1) - 0.5) * 0.5, ry: (rnd(id + 2) - 0.5) * 0.22, s: 0.94 + 0.12 * rnd(id + 3), id }) } z -= 2.9 + r * 0.16 }
  for (let r = 0; r < 5; r++) for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const id = 7001 + r * 97 + i * 13 + s * 40, x = s * (17 + (i + (r % 2) * 0.5) * 2.5 + (rnd(id) - 0.5) * 0.35); out.push({ x, z: -8.4 + r * 2.9, ry: (rnd(id + 2) - 0.5) * 0.22, s: 0.94 + 0.12 * rnd(id + 3), id }) } // beside the camera, so that the field has no near edge from above
  for (const o of out) o.land = LAND + 0.1 + (DONE - LAND - 0.3) * clamp((hypot(o.x * 0.5, o.z) - 11) / 100) ** 0.62 + 0.16 * rnd(o.id + 4)
  return out
}
const scores = (n) => { const weak = floor(rnd(n * 3.1) * 3); return [0, 1, 2].map((i) => (i === weak ? 0.16 + 0.22 * rnd(n + i * 7.3) : 0.55 + 0.42 * rnd(n + i * 5.1))) }

/** Builds the scene. `like`: the film's figure. `rest`: awaited between parts, so that building it never holds up a frame. */
export async function makeDeloitte({ like, rest = async () => {} }) {
  const group = new THREE.Group(), U = { uK: { value: 0 }, uUp: { value: 0 }, uDay: { value: 1 }, uCells: { value: 1 }, uSheet: { value: new THREE.Matrix4() }, uTurn: { value: new THREE.Vector4() } }

  // ---------- him ----------
  let beat = 0; const SW = 1.75, SH = 1.08, dot = (i) => { const a = (i / AGENTS) * TAU - PI / 2; return [cos(a) * SW * 0.36, -sin(a) * SH * 0.38] }
  const desk = makeDesk({ like, w: SW, h: SH, draw(x, w, h) {
    const c = [w / 2, h / 2]; x.fillStyle = '#070707'; x.fillRect(0, 0, w, h)
    for (let i = 0; i < AGENTS; i++) { const [a, b] = dot(i), q = [c[0] + (a / SW) * w, c[1] - (b / SH) * h], hot = (beat + i * 4) % 9 / 8; x.lineWidth = 6; x.strokeStyle = '#8c8c8c'; x.beginPath(); x.moveTo(...c); x.lineTo(...q); x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.arc(...q, h * 0.06, 0, TAU); x.fill(); if (beat) { x.beginPath(); x.arc(lerp(c[0], q[0], hot), lerp(c[1], q[1], hot), h * 0.024, 0, TAU); x.fill() } }
    x.fillStyle = '#fff'; x.beginPath(); x.arc(...c, h * 0.11, 0, TAU); x.fill()
  } }); group.add(desk.group, desk.ring); await rest()

  // ---------- the wall of cells ----------
  const W = COLS * CW + SIDE, H = ROWS * CH + HEAD, wall = flat(W, H, (x, w, h) => {
    const m = w / W; x.fillStyle = '#3a3a3a'; x.fillRect(0, 0, w, h); x.fillStyle = '#9a9a9a'; x.fillRect(0, HEAD * m, SIDE * m, h); x.strokeStyle = INK; x.lineWidth = 3
    for (let j = 0; j <= ROWS; j++) { const y = (HEAD + j * CH) * m; x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); x.fillStyle = INK; x.fillRect(0.12 * m, y + CH * m * 0.4, (0.2 + 0.2 * rnd(j)) * m, CH * m * 0.22) } for (let i = 0; i <= COLS; i++) { const X = (SIDE + i * CW) * m; x.beginPath(); x.moveTo(X, HEAD * m); x.lineTo(X, h); x.stroke() }
    x.fillStyle = INK; x.fillRect(0, 0, w, HEAD * m); x.fillStyle = '#fff'; x.font = `800 ${0.46 * m}px ${SANS}`; x.fillText('Self-review', 0.2 * m, HEAD * m * 0.53)
  }, { px: 130 }), wallFoam = foam(W / 2, 0.16, 1); group.add(wall, wallFoam); await rest()

  // ---------- a card for every team ----------
  const T = teams(), N = T.length, geo = new THREE.InstancedBufferGeometry(), slab = new THREE.BoxGeometry(1, 1, 1), attr = (n, count = N) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(count * n), n); a.setUsage(THREE.DynamicDrawUsage); return a }
  geo.index = slab.index; geo.setAttribute('position', slab.attributes.position); geo.setAttribute('normal', slab.attributes.normal); geo.instanceCount = N
  const place = attr(4), cell = attr(4), time = attr(3), now = attr(3), was = attr(3); for (const [k, a] of Object.entries({ iPlace: place, iCell: cell, iTime: time, iNow: now, iWas: was })) geo.setAttribute(k, a)
  // The cells nearest the lights go first, each to the team that is reached at that moment.
  const cells = []; for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) cells.push([i, j, COLS - i + rnd(i * 7 + j * 3) * 6]); cells.sort((a, b) => a[2] - b[2]); const first = T.map((o, i) => i).filter((i) => Math.abs(T[i].x) < 10 - T[i].z * 0.6).slice(0, cells.length).sort((a, b) => T[a].land - T[b].land), start = new Float32Array(N * 3)
  T.forEach((o, i) => { place.setXYZW(i, o.x, o.z, o.ry, o.s); start.set([o.land, o.land, rnd(o.id + 9)], i * 3) }); first.forEach((i, k) => { const [a, b] = cells[k], q = a * 5 + b * 11; cell.setXYZW(i, SIDE + (a + 0.5) * CW - W / 2, H / 2 - HEAD - (b + 0.5) * CH, rnd(q) > 0.16 ? 1 + floor(rnd(q + 3) * 5) : 0, 1) })
  const digits = (() => { const c = document.createElement('canvas'); c.width = 6 * 64; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 46px ${MONO}`; for (let i = 1; i < 6; i++) x.fillText(i, i * 64 + 32, 35); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t })()
  const cards = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...U, tDigits: { value: digits } }, vertexShader: CARD_V, fragmentShader: CARD_F })); cards.frustumCulled = false; cards.renderOrder = -1; group.add(cards); await rest() // drawn before the sea, which then has less to do

  // ---------- one card close up ----------
  const BW = 3.5, BH = 4.1, big = new THREE.Group(), legs = new THREE.Group(); for (const s of [-1, 1]) legs.add(box(0.16, 2, 0.1, ink(0.3), s * 1.2, -0.95, -0.08)); legs.add(box(BW + 0.1, BH + 0.1, 0.1, ink(0.3), 0, BH / 2, -0.07))
  const rows = [['Security', 0.86, '#8a8a8a'], ['Testing', 0.24, '#000'], ['Delivery', 0.7, '#8a8a8a']], rowAt = (i) => BH * (0.665 - i * 0.185), page = flat(BW, BH, (x, w, h) => { const m = w / BW; x.fillStyle = PAPER; x.fillRect(0, 0, w, h); x.fillStyle = INK; x.font = `800 ${0.5 * m}px ${SANS}`; x.fillText('Your team', 0.26 * m, 0.48 * m); rows.forEach(([n], i) => { const y = h - rowAt(i) * m; x.fillStyle = INK; x.font = `700 ${0.3 * m}px ${SANS}`; x.fillText(n, 0.26 * m, y - 0.31 * m); x.fillStyle = '#f6f6f6'; x.fillRect(0.26 * m, y - 0.13 * m, w - 0.52 * m, 0.26 * m); x.lineWidth = 0.03 * m; x.strokeStyle = INK; x.strokeRect(0.26 * m, y - 0.13 * m, w - 0.52 * m, 0.26 * m) }) }, { px: 170 }); page.position.y = BH / 2
  const line = new THREE.PlaneGeometry(1, 0.23); line.translate(0.5, 0, 0); const bars = rows.map(([, , c], i) => { const o = new THREE.Mesh(line, new THREE.MeshBasicMaterial({ color: c })); o.position.set(0.275 - BW / 2, rowAt(i), 0.02); return o })
  const stamp = flat(BW, 0.72, (x, w, h) => { x.fillStyle = INK; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `800 ${h * 0.45}px ${SANS}`; x.fillText('Improve testing first', w / 2, h * 0.53) }, { px: 220 }), bigFoam = foam(1.45, 0.14, 1); big.add(pack(legs), page, ...bars, stamp); group.add(big, bigFoam); await rest()

  // ---------- the nine lights ----------
  const M = AGENTS * SLOTS, aA = attr(4, M), aB = attr(4, M), aP = attr(4, M), hops = (g) => { const q = new THREE.InstancedBufferGeometry(); q.index = g.index; q.setAttribute('position', g.attributes.position); q.setAttribute('aA', aA); q.setAttribute('aB', aB); q.setAttribute('aP', aP); q.instanceCount = M; return q }
  const strip = new THREE.PlaneGeometry(1, 2, 28, 1); strip.translate(0.5, 0, 0)
  const trails = new THREE.Mesh(hops(strip), new THREE.ShaderMaterial({ uniforms: U, ...OVER, side: THREE.DoubleSide, vertexShader: TRAIL_V, fragmentShader: 'varying vec2 vQ; void main(){ gl_FragColor = vec4(vec3(abs(vQ.y) > .5 ? .002 : .3 + .6 * vQ.x), 1.); }' })), lights = new THREE.Mesh(hops(new THREE.PlaneGeometry(2, 2)), new THREE.ShaderMaterial({ uniforms: U, ...OVER, vertexShader: LIGHT_V, fragmentShader: 'varying vec2 vQ; void main(){ float r = length(vQ), f = fwidth(r), a = pow(max(1. - r / 3., 0.), 2.) * .9; float ring = smoothstep(1.2 + f, 1.2, r), white = smoothstep(1. + f, 1., r); gl_FragColor = vec4(vec3(mix(mix(1., .002, ring), 1., white)), max(a, ring)); }' })); for (const o of [trails, lights]) o.frustumCulled = false; trails.renderOrder = 5; lights.renderOrder = 6; group.add(trails, lights)
  const word = flat(3.3, 0.8, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `800 ${h * 0.72}px ${SANS}`; x.shadowColor = '#000'; x.shadowBlur = 14; x.fillText('AI agents', w / 2, h * 0.54); x.fillText('AI agents', w / 2, h * 0.54) }, { clear: true, px: 200 }); word.renderOrder = 7; word.onBeforeRender = (r, s, c) => { word.material.opacity = 1 - ss(5, 10, c.position.y) }; group.add(word) // it hangs in the air, so it goes when the camera climbs past it
  group.visible = false

  const k = { t: 0, up: 0, lay: 0, better: 0 }, tmp = V(), fly = Array.from({ length: AGENTS }, () => ({ n: 0, to: 0, end: 0, hops: Array.from({ length: SLOTS }, () => ({ t0: 0, dur: 1, lag: 0 })) })), soon = T.map((o, i) => i).filter((i) => T[i].z > -24 && Math.abs(T[i].x) < 13).sort((a, b) => T[a].land - T[b].land)
  /** The team nearest to a place, for a light to come down on. */
  const nearest = (x, z) => { let best = 0, d = 1e9; for (let i = 0; i < N; i++) { const q = hypot(T[i].x - x, T[i].z - z); if (q < d) { d = q; best = i } } return best }
  /** Sends light i on its next hop. The first four run back to the horizon with the wave of landings, after that it wanders among the teams for good. */
  const send = (i, from) => {
    const L = fly[i], s = i * SLOTS + (L.n % SLOTS), h = L.hops[L.n % SLOTS], r = rnd(i * 31 + L.n * 7.7), side = (((i * 4) % AGENTS) / (AGENTS - 1) - 0.5) * 2, spread = lerp(0.5, 0.24, k.lay), eye = k.lay * 1.4; let a, to
    if (!L.n) { const [x, y] = dot(i); tmp.set(x, 0.98 + SH / 2 + y, -0.88).applyMatrix4(desk.group.matrix); a = [tmp.x, tmp.y, tmp.z, 0] } else a = L.at
    const near = L.n ? 0 : 1, wave = L.n < 5, z = wave ? [-15, -24, -38, -58, -84][L.n] - r * 5 : -13 - 44 * r * r, X = wave ? eye + side * spread * (10 - z) * (near ? 0.95 : 1) : clamp(L.at[0] + (rnd(i * 17 + L.n * 3.3) - 0.5) * 16, -0.55 * (10 - z), 0.55 * (10 - z))
    if (i === 7 && (L.n === 0 || (L.n > 5 && L.n % 4 === 0))) { to = -1; L.at = [lerp(6.2, 4, k.lay), lerp(5.33, 5.11, k.lay), lerp(-4.8, -5.3, k.lay), 0] } else { to = nearest(X, z); L.at = [T[to].x, -FOOT, T[to].z, CARD[1] * T[to].s + 0.16] }
    const d = hypot(L.at[0] - a[0], L.at[2] - a[2]); h.t0 = L.n ? from + (wave ? 0.02 : 0.25 + r * 0.8) : LEAVE + i * 0.012; h.dur = L.n ? (wave ? 0.24 : 0.75 + d * 0.02) : LAND - LEAVE + (to < 0 ? -0.1 : r * 0.12); h.lag = L.n ? (wave ? 0.3 : 0.42) : 0.75; L.to = to; L.end = h.t0 + h.dur; L.n++
    aA.array.set(a, s * 4); aB.array.set(L.at, s * 4); aP.array[s * 4 + 2] = L.n === 1 ? (to < 0 ? 3 : 3.6 + 1.6 * r) : max(0.9, d * 0.2); aA.needsUpdate = aB.needsUpdate = true
  }
  /** A light has come down on a team: it is looked at again, and its bars change a little. */
  const land = (i) => { const to = fly[i].to; if (to < 0) { if (fly[i].n > 1) k.better = min(k.better + 0.03, 0.14); return } if (k.t < T[to].land + 0.6) return; const n = to * 3; was.array.set(now.array.subarray(n, n + 3), n); const s = scores(to * 1.7 + fly[i].n * 9.1); now.array.set(s, n); time.array[n + 1] = k.t; for (const a of [was, now, time]) { a.addUpdateRange(n, 3); a.needsUpdate = true } }
  const begin = () => { k.t = 0; k.better = 0; k.wet = 0; beat = 0; desk.screen.again(); time.array.set(start); for (let i = 0; i < N; i++) { const s = scores(T[i].id); now.array.set(s, i * 3); was.array.set(s, i * 3) } for (const a of [was, now, time]) { a.clearUpdateRanges(); a.needsUpdate = true } aP.array.fill(0); for (const L of fly) { L.n = 0; for (const h of L.hops) h.t0 = 1e9 } k.sent = false }
  begin()

  return {
    group, k,
    /** Everything back under the sea. */
    reset() { k.up = 0; group.visible = false; begin() },
    /** on: the scene should be up. day: 0 night to 1. tall: a phone held upright. splash(x, y, z, power): throws up water, at a place in the world. */
    update(t, dt, { on, day = 1, tall, splash }) {
      if (!on && !k.up) return; const was0 = k.up; k.up = clamp(k.up + (on ? dt / 0.7 : -dt / 0.6)); if (!k.up) { group.visible = false; begin(); return } group.visible = true; k.t += min(dt, 0.1); k.lay = tall ? 1 : 0
      const K = k.t, lay = k.lay, up = 1 - (1 - k.up) ** 3, rise = (a, b) => ss(a, b, k.up); U.uK.value = K; U.uUp.value = up; U.uDay.value = day; U.uCells.value = 1 - lay
      const D = desk.group, dive = rise(0, 0.8); D.position.set(lerp(-1.8, -0.35, lay), lerp(-4.6, 0.3, dive), lerp(-5.4, -4.8, lay)); D.scale.setScalar(lerp(1.6, 1.25, lay)); D.rotation.y = lerp(-0.06, 0.06, lay); D.updateMatrix(); desk.ring.position.set(D.position.x, 0.09, D.position.z - 0.35 * D.scale.x); desk.ring.scale.setScalar(D.scale.x); desk.ring.visible = dive > 0.9; desk.update(t, dt)

      // the wall goes back down once its cells have left
      const gone = ss(1.08, 1.65, K); wall.visible = !tall && gone < 1; wallFoam.visible = wall.visible && k.up > 0.4 && gone < 0.9; if (wall.visible) { wall.position.set(-6.1, lerp(-H / 2 - 0.4, H / 2 - 0.25, rise(0, 0.85)) - gone * (H + 1), -8.6); wall.rotation.y = 0.24; wall.updateMatrix(); wallFoam.position.set(wall.position.x, 0.09, wall.position.z); wallFoam.rotation.y = 0.24 } U.uSheet.value.copy(wall.matrix); if (gone) U.uSheet.value.elements[13] += gone * (H + 1); U.uTurn.value.x = 0.24

      const hit = K - STAMP, thump = hit > 0 ? Math.exp(-hit * 9) * sin(hit * 38) : 0; big.position.set(lerp(5.35, 3.4, lay), lerp(-5.4, lerp(1.05, 1.4, lay), rise(0.15, 1)) - max(0, thump) * 0.12, lerp(-5, -5.4, lay)); big.rotation.set(thump * 0.02, lerp(-0.2, -0.12, lay), 0); big.scale.setScalar(lerp(1, 0.87, lay)); bigFoam.position.set(big.position.x, 0.09, big.position.z); bigFoam.rotation.y = big.rotation.y; bigFoam.visible = k.up > 0.6
      rows.forEach(([, v], i) => { const f = ss(0, 1, clamp((K - LAND + 0.05 - i * 0.06) / 0.42)); bars[i].scale.x = max(0.001, (BW - 0.55) * f * (v + (i === 1 ? ss(0, 1, k.better / 0.14) * 0.14 : 0.02 * sin(t * 0.7 + i * 2)))) })
      const s = ss(0, 0.13, hit); stamp.visible = hit > 0; stamp.position.set(0, 0.36, lerp(1.6, 0.03, s)); stamp.scale.setScalar(lerp(1.5, 1, s))

      if (!k.sent && K >= LEAVE - 0.05) { k.sent = true; for (let i = 0; i < AGENTS; i++) send(i, 0) }
      if (k.sent) for (let i = 0; i < AGENTS; i++) {
        const L = fly[i]; for (let g = 0; g < 8 && K >= L.end; g++) { land(i); send(i, L.end) }
        L.hops.forEach((h, j) => { const a = clamp((K - h.t0) / h.dur), b = clamp((K - h.t0 - h.lag) / h.dur), n = (i * SLOTS + j) * 4, mine = j === (L.n - 1) % SLOTS; aP.array[n] = a * (1.5 - 0.5 * a * a * 1); aP.array[n + 1] = b * (1.5 - 0.5 * b * b); aP.array[n + 3] = mine && K >= LEAVE ? 1 : 0 })
      } aP.needsUpdate = true
      const pop = clamp((K - LEAVE - 0.08) / 0.22), full = pop >= 1; word.visible = pop > 0; word.position.set(lerp(-1.9, 0.9, lay), lerp(6.4, 8.1, lay) + sin(t * 0.8) * 0.04 - (1 - up) * 4, lerp(-7, -8.6, lay)); word.scale.setScalar(max(0.01, full ? 1 : pop * (2.2 - 1.2 * pop)) * lerp(1, 1.1, lay) * max(0.01, up))

      const b = K < LEAVE ? 0 : floor(t * 8) + 1; if (b !== beat && (b === 0 || floor(b / 2) !== floor(beat / 2))) { beat = b; desk.screen.again() }
      if (splash && on) { const g = group.position; if (k.up !== was0 && k.up < 0.85) { const w = rnd(t * 60); splash(g.x + D.position.x + (w - 0.5) * 4.6, 0.1, g.z + D.position.z + 1.6, 0.6); splash(g.x + (tall ? big.position.x : w < 0.5 ? -6.1 : 5.35) + (rnd(t * 90) - 0.5) * 4, 0.1, g.z + (w < 0.5 ? -8.3 : -4.8), 0.7) } for (let n = 0; n < 2 && k.wet < soon.length && T[soon[k.wet]].land < K; n++) { const o = T[soon[k.wet++]]; splash(g.x + o.x + (rnd(o.id) - 0.5), 0.1, g.z + o.z + 0.2, 0.8) } }
    },
  }
}
