// The years: a shallow sea under a sun you move, with water that answers his steps. Also the rings that lead into projects.
import * as THREE from 'three'
import { INK_GLSL, inkU, inkMaterial, starPoints, InkView } from './ink.js'
import { clamp, lerp, ss, TAU, rnd } from './util.js'
import { YEARS, MONTHS } from './story.js'

export const R0 = 60, STEP = 0.8 // R0: height of the space scenes. STEP: metres walked per month
export const Z_NOW = -MONTHS * STEP, Z_END = Z_NOW - 920
// Time does not run evenly here: it slows where there is something to see. [month, seconds held to get there, metres walked]. Holding all the way takes him through his whole career in 15 to 20 seconds.
const COURSE = [[0, 0, 0], [30.5, 3.6, 3.6], [34, 4.4, 4.4], [36.6, 6.3, 5.7], [44, 7.1, 6.3], [46.2, 9.6, 7.8], [48.5, 11, 13.2], [60, 13.6, 22], [72, 14.8, 27.5], [MONTHS, 16.6, 34.5]]
/** A smooth curve through the course that never turns back. */
const along = (k) => {
  const n = COURSE.length, x = COURSE.map((c) => c[0]), y = COURSE.map((c) => c[k]), d = x.slice(1).map((v, i) => (y[i + 1] - y[i]) / (v - x[i])), s = x.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])))
  const f = (m, slope) => { if (m >= x[n - 1]) return slope ? s[n - 1] : y[n - 1] + (m - x[n - 1]) * s[n - 1]; let i = 0; while (m > x[i + 1]) i++; const h = x[i + 1] - x[i], t = (m - x[i]) / h, a = y[i], b = y[i + 1], p = s[i] * h, q = s[i + 1] * h; return slope ? ((6 * t * t - 6 * t) * (a - b) + (3 * t * t - 4 * t + 1) * p + (3 * t * t - 2 * t) * q) / h : (2 * t ** 3 - 3 * t * t + 1) * a + (t ** 3 - 2 * t * t + t) * p + (3 * t * t - 2 * t ** 3) * b + (t ** 3 - t * t) * q }; return f
}
const secs = along(1), metres = along(2)
/** Metres he has walked by month m, and how fast months pass there: 1 is the ordinary speed. */
export const walkTo = (m) => metres(Math.max(0, m)), rate = (m) => 1 / (5.5 * secs(Math.max(0, m), true))
/** When each stone is up, [from, to] in months, and how far along it stands. The first years have a scene of their own (uiuc.js), and the summer in between rises beside it and goes back down. */
const UP = [[1e9, 1e9], [27, 37.6], [46.7, 1e9], [62, 1e9]]
/** The sea bed is this far below the surface: ankle to shin. */
export const DEPTH = 0.3

// ---------- the water round him: a height field on the graphics card ----------
// SIDE metres of sea in N x N cells. The window moves with him by whole cells, so waves stay where they are in the world.
const N = 384, SIDE = 24, DX = SIDE / N, TICK = 1 / 120, WAVE = 1.7 /* sqrt(g * depth), m/s */, HITS = 32, AHEAD = 5.5, STONES = YEARS.length
const GRID = /* glsl */ `#define N ${N}
#define DX ${DX.toFixed(6)}
`
// State: height, speed of the surface, foam. Legs push aside as much water as they fill; hits are sudden pushes (footfalls, drops, stones, the light).
const SIM_F = /* glsl */ `${GRID} uniform highp sampler2D tS; uniform ivec2 uShift; uniform vec2 uOrg; uniform vec4 uA[2], uB[2], uHit[${HITS}], uRock[${STONES}]; uniform int uHits; uniform float uDt;
vec4 at(ivec2 p){ return any(lessThan(p, ivec2(0))) || any(greaterThanEqual(p, ivec2(N))) ? vec4(0.) : texelFetch(tS, p, 0); }
bool rock(vec2 w){ for (int i = 0; i < ${STONES}; i++) { vec4 r = uRock[i]; if (r.w <= 0.) continue; vec2 d = w - r.xy; float c = cos(r.z), s = sin(r.z); d = abs(vec2(d.x * c - d.y * s, d.x * s + d.y * c)); if (d.x < 1.4 * r.w && d.y < .4 * r.w) return true; } return false; }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy) + uShift; vec2 w = uOrg + gl_FragCoord.xy * DX; vec4 s = at(p); vec2 sum = vec2(0.);
  if (rock(w)) { gl_FragColor = vec4(0.); return; }
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { if (x == 0 && y == 0) continue; vec2 q = rock(w + vec2(x, y) * DX) ? s.rg : at(p + ivec2(x, y)).rg; sum += (q - s.rg) * (x == 0 || y == 0 ? 4. : 1.); }
  sum /= 6. * DX * DX; float h = s.r, v = s.g + (${(WAVE * WAVE).toFixed(3)} * sum.r + .012 * sum.g) * uDt, foam = s.b * exp(-1.15 * uDt);
  v *= exp(-.5 * uDt); h = (h + v * uDt) * exp(-.12 * uDt);
  for (int i = 0; i < 2; i++) { vec4 a = uA[i], b = uB[i]; vec2 da = w - a.xy, db = w - b.xy; if (dot(db, db) > 1.) continue; float gb = exp(-dot(db, db) / (b.w * b.w)); h += b.z * gb - a.z * exp(-dot(da, da) / (a.w * a.w)); foam += gb * b.z * min(length(b.xy - a.xy) * 22., .4); }
  for (int i = 0; i < uHits; i++) { vec4 k = uHit[i]; vec2 d = w - k.xy; float r = dot(d, d) / (k.z * k.z); if (r > 24.) continue; v += k.w * (exp(-r) - .25 * exp(-r * .25)); foam += abs(k.w) * exp(-r * .7) * step(.1, k.z) * .22; }
  vec2 e = min(gl_FragCoord.xy, float(N) - gl_FragCoord.xy) * DX; float edge = 1. - smoothstep(0., 2.2, min(e.x, e.y)), k = exp(-edge * edge * 12. * uDt);
  gl_FragColor = vec4(clamp(h, -.22, .22) * k, clamp(v, -3., 3.) * k, min(foam, 1.2) * k, 1.);
}`
// What the sea is drawn from: slope across, slope along, how sharply it is crested, foam. uRem carries the waves on to this very moment between ticks.
const DER_F = /* glsl */ `${GRID} uniform highp sampler2D tS; uniform float uRem; float H(ivec2 p){ vec2 s = texelFetch(tS, clamp(p, ivec2(0), ivec2(N - 1)), 0).rg; return s.r + s.g * uRem; }
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec4 s = texelFetch(tS, p, 0); float h = s.r + s.g * uRem, l = H(p - ivec2(1, 0)), r = H(p + ivec2(1, 0)), d = H(p - ivec2(0, 1)), u = H(p + ivec2(0, 1));
  gl_FragColor = vec4((r - l) / (2. * DX), (u - d) / (2. * DX), (4. * h - l - r - u - d) / (DX * DX), s.b); }`

class Pool {
  constructor() {
    const rt = () => new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), four = (n) => Array.from({ length: n }, () => new THREE.Vector4())
    this.a = rt(); this.b = rt(); this.d = rt(); this.cx = this.cz = 0; this.rem = 0; this.fresh = true
    this.u = { tS: { value: null }, uShift: { value: new THREE.Vector2() }, uOrg: { value: new THREE.Vector2() }, uA: { value: four(2) }, uB: { value: four(2) }, uHit: { value: four(HITS) }, uRock: { value: four(STONES) }, uHits: { value: 0 }, uDt: { value: TICK } }; this.du = { tS: { value: null }, uRem: { value: 0 } }
    const pass = (uniforms, fragmentShader) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, fragmentShader, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }' })); m.frustumCulled = false; return m }
    this.sim = pass(this.u, SIM_F); this.der = pass(this.du, DER_F); this.eye = new THREE.Camera(); this.from = four(2); this.to = four(2); this.win = new THREE.Vector4(0, 0, 1 / SIDE, 0)
  }
  /** A sudden push at a point: r metres wide, v m/s at the middle (down if negative). The water it moves comes back as a ring. */
  hit(x, z, r, v) { const u = this.u; if (u.uHits.value < HITS && Math.abs(x - this.cx * DX) < SIDE / 2 && Math.abs(z - this.cz * DX) < SIDE / 2) u.uHit.value[u.uHits.value++].set(x, z, r, v) }
  run(r, dt, x, z) {
    const u = this.u, cx = Math.round(x / DX), cz = Math.round((z - AHEAD) / DX); if (this.fresh) { for (const t of [this.a, this.b, this.d]) { r.setRenderTarget(t); r.setClearColor(0, 0); r.clear(true, false, false) } this.cx = cx; this.cz = cz; this.fresh = false }
    u.uShift.value.set(cx - this.cx, cz - this.cz); this.cx = cx; this.cz = cz; u.uOrg.value.set(cx * DX - SIDE / 2, cz * DX - SIDE / 2); this.win.x = u.uOrg.value.x; this.win.y = u.uOrg.value.y
    this.rem += Math.min(dt, 0.05); let n = Math.floor(this.rem / TICK), moved = u.uShift.value.x || u.uShift.value.y; this.rem -= n * TICK
    if (!n && moved) { n = 1; this.rem -= TICK } // the window moved between ticks: take the next one early
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < 2; i++) { u.uA.value[i].lerpVectors(this.from[i], this.to[i], k / n); u.uB.value[i].lerpVectors(this.from[i], this.to[i], (k + 1) / n) }
      u.tS.value = this.a.texture; r.setRenderTarget(this.b); r.render(this.sim, this.eye); const t = this.a; this.a = this.b; this.b = t; u.uHits.value = 0; u.uShift.value.set(0, 0)
    }
    if (n) for (let i = 0; i < 2; i++) this.from[i].copy(this.to[i])
    this.du.tS.value = this.a.texture; this.du.uRem.value = this.rem; r.setRenderTarget(this.d); r.render(this.der, this.eye); r.setRenderTarget(null)
  }
}

// ---------- drops of ink ----------
const DROPS = 360
class Drops {
  constructor(day) {
    const g = new THREE.InstancedBufferGeometry(), at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(DROPS * n), n); a.setUsage(THREE.DynamicDrawUsage); return a }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aP', this.p = at(4)); g.setAttribute('aV', this.v = at(3)); g.instanceCount = 0; this.n = 0
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uDay: day }, side: THREE.DoubleSide, vertexShader: `attribute vec4 aP; attribute vec3 aV; varying vec2 vQ; void main(){ vQ = position.xy; vec4 c = viewMatrix * vec4(aP.xyz, 1.); vec2 a = (mat3(viewMatrix) * aV).xy; float s = length(a); a = s > .05 ? a / s : vec2(0., 1.); c.xy += (a * position.y * (1. + min(s * .28, 1.6)) + vec2(a.y, -a.x) * position.x) * aP.w * .62; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `uniform float uDay; varying vec2 vQ; void main(){ float r = length(vec2(vQ.x * (1.25 + .5 * -vQ.y), vQ.y)); if (r > 1.) discard; gl_FragColor = vec4(vec3(r > .78 ? .002 : mix(.3, .85, uDay)), 0.); }` })); this.mesh.frustumCulled = false
  }
  add(x, y, z, vx, vy, vz, size) { if (this.n >= DROPS) return; const i = this.n++; this.p.array.set([x, y, z, size], i * 4); this.v.array.set([vx, vy, vz], i * 3) }
  update(dt, land) {
    const p = this.p.array, v = this.v.array, drag = Math.exp(-0.5 * dt)
    for (let i = 0; i < this.n; i++) {
      const a = i * 4, b = i * 3; v[b] *= drag; v[b + 2] *= drag; v[b + 1] -= 9.8 * dt; p[a] += v[b] * dt; p[a + 1] += v[b + 1] * dt; p[a + 2] += v[b + 2] * dt
      if (p[a + 1] < 0 && v[b + 1] < 0) { land(p[a], p[a + 2], p[a + 3], v[b + 1]); const l = --this.n; p.copyWithin(a, l * 4, l * 4 + 4); v.copyWithin(b, l * 3, l * 3 + 3); i-- }
    }
    this.p.needsUpdate = this.v.needsUpdate = true; this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0
  }
}

// ---------- the sea as it is drawn ----------
const WAVES = /* glsl */ `uniform float uT; uniform vec3 uMe;
float wave(vec2 p){ return .16 * sin(p.x * .35 + uT * 1.1) + .13 * sin(p.y * .5 - uT * .9 + p.x * .15) + .07 * sin(p.x * 1.1 - p.y * .8 + uT * 1.7) + .05 * sin(p.y * 1.7 + p.x * .6 + uT * 2.3); }
vec2 waveSlope(vec2 p){ float a = .056 * cos(p.x * .35 + uT * 1.1), b = .13 * cos(p.y * .5 - uT * .9 + p.x * .15), c = .07 * cos(p.x * 1.1 - p.y * .8 + uT * 1.7), d = .05 * cos(p.y * 1.7 + p.x * .6 + uT * 2.3); return vec2(a + .15 * b + 1.1 * c + .6 * d, .5 * b - .8 * c + 1.7 * d); }
float swell(vec2 p){ return mix(.16, 1., smoothstep(6., 46., length(p - uMe.xz))); } // shallow and quiet round him, open sea further out
`
const SEA_V = /* glsl */ `${WAVES} uniform highp sampler2D tS; uniform float uRem; uniform vec4 uWin; varying vec3 vP;
void main(){ vec3 p = (modelMatrix * vec4(position, 1.)).xyz; vec2 q = (p.xz - uWin.xy) * uWin.z; p.y = wave(p.xz) * swell(p.xz); if (q == clamp(q, 0., 1.)) { vec2 s = textureLod(tS, q, 0.).rg; p.y += s.r + s.g * uRem; } vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`
const SEA_F = /* glsl */ `${INK_GLSL} ${WAVES} uniform float uDay, uFar, uYouPower; uniform vec3 uSun, uFog, uYou; uniform vec4 uWin, uLeg[2], uRock[${STONES}]; uniform sampler2D tD; varying vec3 vP;
vec4 smoothly(vec2 q){ // four soft lookups in place of one, so rings are round and not made of little squares
  q = q * ${N}. - .5; vec2 i = floor(q), f = q - i, g = 1. - f, w0 = g * g * g / 6., w3 = f * f * f / 6., w1 = 2. / 3. - .5 * f * f * (2. - f), a = w0 + w1, b = 1. - a, p = (i - .5 + w1 / a) / ${N}., r = (i + 1.5 + w3 / b) / ${N}.;
  return (textureLod(tD, vec2(p.x, p.y), 0.) * a.x + textureLod(tD, vec2(r.x, p.y), 0.) * b.x) * a.y + (textureLod(tD, vec2(p.x, r.y), 0.) * a.x + textureLod(tD, vec2(r.x, r.y), 0.) * b.x) * b.y; }
void main(){
  vec3 dv = vP - cameraPosition; float d = length(dv), fog = 1. - exp(-pow(d / uFar, 2.2)); if (fog > .985) { gl_FragColor = vec4(uFog, 0.); return; }
  vec2 w = vP.xz, g = waveSlope(w) * swell(w), q = (w - uWin.xy) * uWin.z; vec3 V = -dv / d; vec4 s = vec4(0.); float close = 1. / (1. + d * d * .0025);
  float c1 = cos(w.x * 5.1 + w.y * 2.3 + uT * 3.1 + 1.6 * sin(w.y * .9 + uT * .3)), c2 = cos(w.y * 6.3 - w.x * 1.9 - uT * 3.4 + 1.8 * sin(w.x * 1.1 - uT * .4)), c3 = cos(w.y * 3.1 + w.x * 3.3 + uT * 2.2); // small wind ripples
  g += (vec2(.024, .011) * c1 + vec2(-.012, .038) * c2 + vec2(.02, .02) * c3) * close;
  if (q == clamp(q, 0., 1.)) { s = smoothly(q); g += s.xy * 1.25; }
  vec3 N1 = normalize(vec3(-g.x, 1., -g.y)); float spec = pow(max(dot(reflect(-V, normalize(vec3(-g.x * 2.2, 1., -g.y * 2.2))), uSun), 0.), 60.) * smoothstep(-.03, .05, uSun.y), face = max(dot(N1, uSun), 0.);
  float L = .10 + uDay * (.10 + .5 * face * face + .2 * smoothstep(.02, .3, vP.y) + .5 * clamp(s.y, -.3, .3)) + spec * 1.7;
  // his shadow, towards us
  vec2 sd = -normalize(uSun.xz + 1e-5), me = w - uMe.xz + g * .5; float al = dot(me, sd), len = min(1.7 / max(uSun.y, .02), 7.), ac = abs(dot(me, vec2(-sd.y, sd.x))), shade = 1. - .8 * uDay * smoothstep(.34, .2, ac) * step(0., al) * smoothstep(len, len * .6, al) * step(uMe.y, .5); L *= shade; spec *= shade;
  vec3 to = uYou - vP; float r2 = dot(to, to), warm = uYouPower * (.35 + .65 * max(dot(N1, normalize(to)), 0.)) / (1. + r2 * .07);
  vec3 col = inkTone(L + warm, vec3(w.x, vP.y, w.y + uT * .25 + vP.y * 1.6), vec3(0., 1., 0.), vec3(.05, .1, 1.), 1.);
  // ink on top: a pale line along each crest, a dark one in each trough, broken foam, and a white line round whatever stands in the water
  if (d < 26.) {
    float px = length(fwidth(w)) * .6, pen = n3(vec3(w * 2.6, uBoil * .37)), hi = .16 + .64 * uDay, t = .13 + d * .012, top = length(s.xy) / max(abs(s.z), 1e-3), white = 0., edge = 9.; // the slope is nought on a crest and grows away from it, so slope over bend is how far off the crest we are
    float thick = max(px * .95, (.004 + .008 * pen) * min(abs(s.z), 2.6)), line = smoothstep(thick + px, thick, top) * smoothstep(t, t + .5, s.z + pen * .5 - .25), low = smoothstep(thick * 1.3 + px, thick * 1.3, top) * smoothstep(t, t + .5, -s.z + pen * .5 - .25);
    if (s.w > .04) { float n = .65 * n3(vec3(w * 7., uT * .9)) + .35 * n3(vec3(w * 19., uT * 1.3)); white = smoothstep(.0, .05, s.w * .8 - n); }
    for (int i = 0; i < 2; i++) { vec2 e = w - uLeg[i].xy; if (dot(e, e) < .25) edge = min(edge, length(e) - uLeg[i].z); }
    for (int i = 0; i < ${STONES}; i++) { vec4 r = uRock[i]; if (r.w <= 0.) continue; vec2 e = w - r.xy; if (dot(e, e) > 6.) continue; float c = cos(r.z), k = sin(r.z); e = abs(vec2(e.x * c - e.y * k, e.x * k + e.y * c)) - vec2(1.36, .36) * r.w; edge = min(edge, length(max(e, 0.)) + min(max(e.x, e.y), 0.)); }
    if (edge < .3) { float n = n3(vec3(w * 11., uBoil * .4 + uT)), f = .03 + .04 * n; white = max(white, smoothstep(f + .012, f, edge)); low = max(low, smoothstep(f + .05, f + .03, edge)); }
    col = mix(col, vec3(.0015), low * .85 * (1. - white)); col = mix(col, vec3(hi + warm * .8), max(line * .9, white));
  }
  col *= mix(vec3(1.), vec3(1., .55, .2), clamp(warm * 1.4, 0., .85)); col += vec3(1., .5, .16) * spec * uDay * .8; gl_FragColor = vec4(mix(col, uFog, fog), 0.);
}`
/** A fan of sea in front of the camera: fine at his feet, coarse at the horizon, about even on screen. */
function fan(cols = 340, rows = 250, half = 1.02) {
  const p = new Float32Array((cols + 1) * (rows + 1) * 3), ix = new Uint32Array(cols * rows * 6); let k = 0
  for (let j = 0; j <= rows; j++) { const r = j ? 1.2 * 420 ** ((j - 1) / (rows - 1)) : 0; for (let i = 0; i <= cols; i++) { const a = (i / cols * 2 - 1) * half, n = (j * (cols + 1) + i) * 3; p[n] = Math.sin(a) * r; p[n + 2] = 0.8 - Math.cos(a) * r } }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; ix[k++] = a; ix[k++] = a + 1; ix[k++] = b; ix[k++] = b; ix[k++] = a + 1; ix[k++] = b + 1 }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g
}

const TOP = 4.2, LOW = -4.7, RISE = 1, K = new THREE.Vector3()
export class Ocean {
  constructor() {
    const g = this.group = new THREE.Group(), pool = this.pool = new Pool(), four = () => new THREE.Vector4(); this.legs = [0, 1].map(() => ({ x: 0, z: 0, y: -DEPTH, depth: 0, down: true, drip: 0, on: false })); this.time = 0; this.seed = 1
    this.u = { uT: { value: 0 }, uDay: { value: 1 }, uFar: { value: 90 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uFog: { value: new THREE.Color() }, uYou: { value: new THREE.Vector3() }, uYouPower: { value: 0 }, uMe: { value: new THREE.Vector3() }, tS: { value: null }, tD: { value: null }, uRem: pool.du.uRem, uWin: { value: pool.win }, uLeg: { value: [four(), four()] }, uRock: pool.u.uRock, ...inkU }
    this.sea = new THREE.Mesh(fan(), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: SEA_V, fragmentShader: SEA_F })); this.sea.frustumCulled = false; g.add(this.sea); this.drops = new Drops(this.u.uDay); g.add(this.drops.mesh); this.land = (x, z, size, v) => this.pool.hit(x, z, 0.085, clamp(v * size * 9, -0.9, 0))
    // Sky: engraved lines, brighter round the sun.
    const full = new THREE.BufferGeometry(); full.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.sky = new THREE.Mesh(full, new THREE.ShaderMaterial({ depthWrite: false, transparent: true, uniforms: this.u, vertexShader: 'varying vec3 vD; void main(){ vD = transpose(mat3(viewMatrix)) * vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.); gl_Position = vec4(position.xy, .999999, 1.); }',
      fragmentShader: `${INK_GLSL} uniform float uDay; uniform vec3 uSun, uFog; varying vec3 vD; void main(){ vec3 d = normalize(vD); float s = max(dot(d, uSun), 0.), up = max(d.y, 0.);
        float L = uDay * (.27 + .3 * pow(s, 9.) + .6 * pow(s, 90.)) - up * .3 * uDay; vec3 c = inkTone(clamp(L, 0., 1.), d * 90., vec3(0., 0., 1.), vec3(.03, 1., .05), 1.) * smoothstep(.0, .12, uDay);
        c *= mix(vec3(1.), vec3(1., .62, .3), pow(s, 14.) * .85); c = mix(uFog, c, smoothstep(.0, .1, d.y)); gl_FragColor = vec4(c, smoothstep(-.02, .0, d.y + .02)); }` })); this.sky.renderOrder = -10; this.sky.frustumCulled = false; g.add(this.sky)
    this.stars = starPoints(1600, 2300, 1.5, 5); this.stars.renderOrder = -11; g.add(this.stars)
    this.sun = new THREE.DirectionalLight(0xffffff, 2.4); this.fill = new THREE.AmbientLight(0xffffff, 0.3); g.add(this.sun, this.sun.target, this.fill)
    this.stones = YEARS.map((y, i) => this.stone(y, i))
  }
  stone(y, i) {
    const o = new THREE.Group(), geo = new THREE.BoxGeometry(2.8, 5.4, 0.8, 10, 26, 3), p = geo.attributes.position, idx = i * 91
    for (let k = 0; k < p.count; k++) { const e = 0.03 + 0.1 * Math.abs(Math.sin(p.getY(k) * 4.6 + idx)) * (Math.abs(p.getX(k)) > 1.3 ? 1 : 0.1); p.setX(k, p.getX(k) - Math.sign(p.getX(k)) * e * rnd(Math.round(p.getY(k) * 9) + idx)) }
    // While it drains, bright threads of water run down it.
    const uPour = { value: new THREE.Vector2() }; geo.computeVertexNormals(); const body = new THREE.Mesh(geo, inkMaterial({ tone: 0.8, dir: [0.1, 1, 0.15], uniforms: { uPour }, fragmentHead: 'uniform vec2 uPour;', fragmentBody: 'if (uPour.x > .01) inkLight = mix(inkLight, 1.1, smoothstep(.0, .05, uPour.x * .4 - n3(vec3(vInkP.x * 21., vInkP.y * 1.3 + uPour.y, vInkP.z * 21.))));' })); body.position.y = TOP - 2.7; o.add(body)
    const c = document.createElement('canvas'); c.width = 640; c.height = 660; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.textBaseline = 'top'
    let s = 128; do { x.font = `800 ${s}px Archivo, "Helvetica Neue", Arial, sans-serif`; s -= 4 } while (x.measureText(y.name).width > 580); x.fillText(y.name, 30, 40)
    x.font = '500 56px Archivo, "Helvetica Neue", Arial, sans-serif'; y.lines.forEach((l, k) => x.fillText(l, 32, 40 + s + 50 + k * 70)); x.font = '500 44px "Martian Mono", Menlo, monospace'; x.fillText(y.when, 32, 40 + s + 90 + y.lines.length * 70)
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; const back = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.62), new THREE.MeshBasicMaterial({ color: 0x050505 })), plate = new THREE.Mesh(new THREE.PlaneGeometry(2.44, 2.44 * 660 / 640), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); back.position.set(0, TOP - 1.5, 0.415); plate.position.set(0, TOP - 1.52, 0.43); o.add(back, plate)
    o.visible = false; o.userData = { side: Math.sign(y.x), m: y.m, k: 0, since: 9, uPour }; this.group.add(o); return o
  }
  /** Still water, every stone under it. */
  reset() { this.pool.fresh = true; this.pool.rem = 0; this.pool.u.uHits.value = 0; this.drops.n = 0; for (const l of this.legs) { l.on = false; l.drip = 0 } for (const s of this.stones) { s.userData.k = 0; s.userData.since = 9; s.visible = false } }
  rand() { return rnd(this.seed = (this.seed + 1) % 9973) }
  /** Light and sky, and the stones. m: months since the start. sun: direction to it. you, power: the visitor's light when it is down at the water. eye: camera position. tall: a phone held upright. early: hold the stones back. */
  update(t, dt, { m = 0, sun, day = 1, you, power = 0, far = 90, fog, eye, tall = false, early = false }) {
    const u = this.u; u.uT.value = t; u.uSun.value.copy(sun); u.uDay.value = day; u.uFar.value = far; u.uFog.value.setScalar(fog); u.uYou.value.copy(you); u.uYouPower.value = power
    this.sun.position.copy(sun).multiplyScalar(80); this.sun.intensity = 2.7 * Math.max(0.05, day); this.fill.intensity = 0.12 + 0.3 * day; this.stars.material.uniforms.uA.value = 1 - day; this.stars.position.z = eye.z; this.sea.position.set(eye.x, 0, eye.z)
    this.stones.forEach((s, i) => { // each comes up about 9 m ahead of him in its month, and goes back down if the years are wound back
      const d = s.userData, last = i === STONES - 1, up = m >= UP[i][0] && m < UP[i][1] && !early, // the last one stands further off, so it can still be read when he stops at "now"
        k0 = d.k, size = tall ? 0.8 : 1; d.k = clamp(d.k + (up ? dt : -dt) / RISE); d.since = d.k !== k0 ? 0 : d.since + dt; s.visible = d.k > 0
      s.scale.setScalar(size); s.position.set(tall ? (last ? 1.9 : i === 1 ? 0.5 : -2.05) : i === 1 ? -0.8 : d.side > 0 ? 3.9 : -3.4, lerp(LOW, 0, ss(0, 1, d.k)), i === 1 ? -9.6 : last ? -walkTo(MONTHS) - 2.2 : -walkTo(d.m) - 9); s.rotation.y = -d.side * 0.16
      const top = (s.position.y + TOP) * size, out = d.k > 0 && top > 0.02, wet = !out ? 0 : d.since === 0 ? 1 : ss(2.2, 0.2, d.since), c = Math.cos(s.rotation.y), n = Math.sin(s.rotation.y); u.uRock.value[i].set(s.position.x, s.position.z, s.rotation.y, out ? size : 0); d.uPour.value.set(wet, t * 2.6)
      const age = d.age = d.k > 0 ? (d.age || 0) + dt : 0, beat = Math.floor(age * 24) !== Math.floor((age - dt) * 24)
      if (beat && d.k > 0 && age < 4) { const push = age < 0.45 ? 0.75 : 0.95 * Math.sin((age - 0.45) * 6.4) * Math.exp(-(age - 0.45) * 0.75); for (let q = -2; q <= 2; q++) for (let f = out ? -0.62 : 0; f < 1; f += 1.24) this.pool.hit(s.position.x + (q * 0.62 * c + f * n) * size, s.position.z + (-q * 0.62 * n + f * c) * size, 0.42, push * (out ? 0.44 : 0.45)) }
      if (wet > 0.05) for (let q = wet * dt * 150 + this.rand(); q >= 1; q--) { const side = this.rand() < 0.4, a = (side ? Math.sign(this.rand() - 0.5) * 1.42 : (this.rand() * 2 - 1) * 1.38) * size, f = 0.46 * size, y = side ? top * this.rand() : Math.min(top, (TOP - 2.85) * size) * (0.3 + 0.7 * this.rand()); // off its edges and from under the words
        this.drops.add(s.position.x + a * c + f * n, y, s.position.z - a * n + f * c, (this.rand() - 0.5) * 0.8, -this.rand(), 0.3 + this.rand() * 0.7, 0.014 + 0.026 * this.rand()) }
    })
  }
  /** The visitor's light touching the water: v m/s, away metres from the camera, where it has to be bigger to be seen. */
  touch(x, z, v, away = 6) { this.pool.hit(x, z, 0.16 + away * 0.016, -v); for (let i = Math.round(v * 2.5); i > 0; i--) { const a = this.rand() * TAU, o = 0.4 + this.rand() * 0.7; this.drops.add(x, 0.03, z, Math.cos(a) * o, 1 + this.rand() * 1.4, Math.sin(a) * o, 0.012 + 0.016 * this.rand()) } }
  /** One footstep's worth of splash, thrown out in a crown and forward with the leg. */
  splash(x, z, vx, vz, power) {
    for (let i = 4 + Math.round(power * 13); i > 0; i--) { const a = this.rand() * TAU, out = (0.35 + this.rand() * 0.9) * (0.5 + power); this.drops.add(x + Math.cos(a) * 0.11, 0.03, z + Math.sin(a) * 0.11, Math.cos(a) * out + vx * 0.35, 0.7 + this.rand() * (0.7 + 1.9 * power), Math.sin(a) * out + vz * 0.35, 0.01 + 0.02 * this.rand() * (0.6 + power)) }
  }
  /** Call once a frame, after the figure has been posed: his legs, the drops and the waves. */
  wade(renderer, dt, fig) {
    const p = this.pool, feet = fig.feet(), me = this.u.uMe.value.copy(fig.root.position); if (dt < 1e-3) dt = 1e-3; me.y = Math.min(feet[0].p.y, feet[1].p.y) // above water: no shadow
    for (let i = 0; i < 2; i++) {
      const l = this.legs[i], f = feet[i], knee = (l.bone ||= fig.skeleton?.getBoneByName(i ? 'shinL' : 'shinR'))?.getWorldPosition(K); let x = f.p.x, z = f.p.z
      if (knee && f.p.y < 0) { const k = clamp(-f.p.y / Math.max(knee.y - f.p.y, 0.05)); x = lerp(x, knee.x, k); z = lerp(z, knee.z, k) } // where the shin comes through the surface
      const depth = clamp(-f.p.y / DEPTH, 0, 1.2), jump = !l.on || Math.hypot(x - l.x, z - l.z) > 0.8; if (jump) { l.x = x; l.z = z; l.y = f.p.y; l.depth = depth; l.down = f.down; l.on = true }
      const vx = (x - l.x) / dt, vz = (z - l.z) / dt, vy = (f.p.y - l.y) / dt, fast = Math.hypot(vx, vz)
      p.to[i].set(x, z, depth * 0.1, 0.15); if (jump) p.from[i].copy(p.to[i])
      if (l.depth < 0.12 && depth >= 0.12) { const k = clamp(-vy * 0.35 + fast * 0.08, 0.15, 1); p.hit(f.p.x, f.p.z, 0.17, -0.7 - 1.7 * k); this.splash(x, z, vx, vz, k) } // through the surface
      if (f.down && !l.down && depth > 0.3) { const k = clamp(0.25 + this.pace * 0.2, 0.25, 1); p.hit(f.p.x, f.p.z, 0.19, -1.1 - 1.3 * k); if (l.depth >= 0.12 && this.pace > 0.4) this.splash(x, z, vx, vz, k * 0.6) } // and onto the bed
      if (l.depth >= 0.05 && depth < 0.05) { p.hit(x, z, 0.13, 0.9); l.drip = 0.45 } // out again: it pulls the water up after it, then drips
      if (l.drip > 0) { l.drip -= dt; if (depth === 0) for (let q = dt * 70 * (l.drip + 0.2) + this.rand(); q >= 1; q--) this.drops.add(f.p.x + (this.rand() - 0.5) * 0.12, f.p.y + 0.02, f.p.z + (this.rand() - 0.5) * 0.24, vx * 0.45, vy * 0.3, vz * 0.45, 0.009 + 0.012 * this.rand()) }
      if (depth > 0.15 && fast > 1.4) for (let q = dt * 16 * (fast - 1.2) + this.rand(); q >= 1; q--) { const s = this.rand() < 0.5 ? -1 : 1, k = 0.3 + 0.35 * this.rand(); this.drops.add(x, 0.03, z, vx * k - s * vz * 0.16, 0.6 + this.rand() * Math.min(1.5, fast * 0.22), vz * k + s * vx * 0.16, 0.008 + 0.014 * this.rand()) } // spray off the shin
      l.x = x; l.z = z; l.y = f.p.y; l.depth = depth; l.down = f.down; this.u.uLeg.value[i].set(x, z, depth > 0.02 ? 0.095 : -9, 0)
    }
    this.pace = this.lastZ === undefined ? 0 : lerp(this.pace || 0, Math.min(8, Math.abs(me.z - this.lastZ) / dt), 0.2); this.lastZ = me.z
    this.drops.update(dt, this.land); p.run(renderer, dt, me.x, me.z); this.u.tS.value = p.a.texture; this.u.tD.value = p.d.texture
  }
}

/** A heavy ring to fly through. radius 5 × scale. Faces +z: you enter travelling along its -z. */
export function makeGate(scale = 2) {
  const group = new THREE.Group(), m = inkMaterial({ tone: 0.92, dir: [0, 0, 1] }), dark = inkMaterial({ tone: 0.5, dir: [0.2, 1, 0.1] }), add = (g, mat, f) => { const o = new THREE.Mesh(g, mat); f?.(o); group.add(o); return o }
  add(new THREE.TorusGeometry(5.35, 0.42, 14, 72), m); add(new THREE.TorusGeometry(6.0, 0.2, 10, 72), dark, (o) => { o.position.z = -0.5 })
  const spin = new THREE.Group(); group.add(spin)
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, o = new THREE.Mesh(new THREE.BoxGeometry(i % 3 ? 0.7 : 1.3, 0.75, 1.3), i % 3 ? dark : m); o.position.set(Math.cos(a) * 5.75, Math.sin(a) * 5.75, -0.15); o.rotation.z = a + Math.PI / 2; spin.add(o) }
  const u = { tex: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uOn: { value: 0 }, uT: { value: 0 }, ...inkU }
  const pane = add(new THREE.CircleGeometry(5.0, 64), new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `${INK_GLSL} uniform sampler2D tex; uniform vec2 uRes; uniform float uOn, uT; varying vec3 vP; void main(){ float r = length(vP.xy) / 5., a = atan(vP.y, vP.x); vec3 idle = inkTone(.62 - .3 * r + .1 * sin(r * 14. - uT * 2.), vec3(vP.xy, 0.), vec3(0., 0., 1.), vec3(cos(r * 3. + uT * .1), sin(r * 3. + uT * .1), 0.), 1.);
      vec3 c = gl_FrontFacing ? mix(idle, texture2D(tex, gl_FragCoord.xy / uRes).rgb, uOn) : idle * .4; gl_FragColor = vec4(c, 1.); }` }))
  pane.position.z = -0.05; group.scale.setScalar(scale)
  return { group, pane, u, spin, scale, radius: 5 * scale }
}

/** Shows a world live through the nearest gate, from exactly where the camera is. */
export class Doors {
  constructor(renderer) { this.view = new InkView(renderer); this.out = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, depthBuffer: false }); this.cam = new THREE.PerspectiveCamera(); this.m = new THREE.Matrix4(); this.s = new THREE.Vector3() }
  /** w, h: how many pixels the film is drawn for. `main`: the view the rings themselves are drawn in, whose size may change from frame to frame. */
  setSize(w, h) { this.w = w; this.h = h; const k = Math.min(1, 1500 / w); this.view.setTexture(w * k | 0, h * k | 0); this.out.setSize(w * k | 0, h * k | 0) }
  inside(gate, camera, cam = this.cam) {
    this.m.copy(gate.group.matrixWorld).invert().multiply(camera.matrixWorld).decompose(cam.position, cam.quaternion, this.s); cam.fov = camera.fov; cam.aspect = camera.aspect; cam.near = 0.1; cam.far = 600; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); return cam
  }
  draw(gate, world, camera, on, t) {
    const c = this.inside(gate, camera); gate.u.uT.value = t
    if (on <= 0 || c.position.z < 0.02) return
    const gap = inkU.uSpacing.value, pix = inkU.uPenPx.value, main = this.main?.rt; inkU.uSpacing.value = 5.2 * Math.max(1, this.main ? this.main.pen / this.main.page : 1)
    inkU.uPenPx.value = 1; this.view.u.uLine.value = 0.9; this.view.render(world.scene, c, null, { target: this.out, raw: true }); gate.u.tex.value = this.out.texture; gate.u.uRes.value.set(main?.width || this.w, main?.height || this.h); gate.u.uOn.value = on; inkU.uSpacing.value = gap; inkU.uPenPx.value = pix
  }
}
export { clamp }
