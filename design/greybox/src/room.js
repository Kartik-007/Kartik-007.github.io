// Kartik's room at night. The desk, window, lamp, computer and chair follow a photo of the real one; bed, shelf, door and plant are guesses.
// Everything still is baked into a few merged meshes, one per area and knock sound, so the whole room is about thirty draw calls.
// Room coordinates: floor y = 0, window wall z = -2, back wall z = 3.4, window to the right of the desk.
import * as THREE from 'three'
import { inkMaterial, starPoints, visitorLight, LAMP } from './ink.js'
import { clamp, lerp, ss, rnd, TAU, finish } from './util.js'

const X0 = -2.4, X1 = 2.6, Z0 = -2, Z1 = 3.4, H = 2.7
const WIN = { x0: 0.1, x1: 2.2, y0: 0.9, y1: 2.45 }
const SCREEN = { x: -1.1, y: 1.17, z: -1.709, w: 0.78, h: 0.44 }
// The figure's root sits at y = 0.62 here, on a seat 0.5 high.
const CHAIR = [-1.1, 0, -0.72], CLOCK = [-0.36, 2.06, -1.955], LAMP_AT = [-1.93, 0.74, -1.36]
const V = (a) => new THREE.Vector3(...a), Q = (x, y, z, order = 'XYZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, order))

// ---------- shapes ----------
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
const cyl = (r0, r1, h, n = 16) => new THREE.CylinderGeometry(r0, r1, h, n)
const lathe = (pts, n = 24) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n)
const tube = (pts, r, seg = 24, n = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V)), seg, r, n)
/** A box with rounded edges. */
function rbox(w, h, d, r = 0.01, s = 1) {
  const n = s * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, q = g.attributes.normal, v = new THREE.Vector3(), m = new THREE.Vector3(), half = 0.5 / n
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); m.set(v.x - Math.sign(v.x) * half, v.y - Math.sign(v.y) * half, v.z - Math.sign(v.z) * half).normalize()
    p.setXYZ(i, (w / 2 - r) * Math.sign(v.x) + m.x * r, (h / 2 - r) * Math.sign(v.y) + m.y * r, (d / 2 - r) * Math.sign(v.z) + m.z * r); q.setXYZ(i, m.x, m.y, m.z)
  }
  return g
}
/** A smooth sheet from f(u, v) -> [x, y, z]. Faces u cross v. */
function sheet(nu, nv, f, flip = false) {
  const g = new THREE.BufferGeometry(), p = [], uv = [], ix = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...f(i / nu, j / nv)); uv.push(i / nu, j / nv) }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; flip ? ix.push(a, c, b, b, c, d) : ix.push(a, b, c, b, d, c) }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g
}
/** A round bar from a to b. */
function rod(a, b, r, n = 8) {
  const A = V(a), B = V(b), d = B.clone().sub(A), g = cyl(r, r, d.length(), n)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return g
}
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), w = g * g * (3 - 2 * g), h = (a, b) => rnd(a * 1.37 + b * 57.31); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), w) }
/** Cloth creases: soft hills with a few sharper crests. 0 to 1. */
const crease = (x, y, s = 0) => { const wx = noise(x * 1.7 + s, y * 1.7) * 2.2, wy = noise(x * 1.5, y * 1.5 + s + 9) * 2.2, a = 1 - Math.abs(Math.sin(x * 5.1 + wx * 2.1 + y * 1.6 + s)), b = 1 - Math.abs(Math.sin(y * 4.3 + wy * 2.4 - x * 2.7 + s * 2)); return clamp(a * a * 0.6 + b * b * 0.45 + noise(x * 2 + s, y * 2) * 0.25) }

// ---------- baking ----------
const BACK = [0, 0, 1] // the wall we look through in the last scene: things on it keep only the faces that look into the room
// Each part keeps its own hatching direction: the shader reads ink coordinates that were turned so `dir` always points the same way.
const HEAD_V = 'attribute vec3 aInk, aInkN; attribute float aTone; varying vec3 vRoomP, vRoomN; varying float vTone; uniform vec3 uAt;'
const BODY_V = 'vInkP = aInk; vInkN = aInkN; vTone = aTone; vRoomP = position + uAt; vRoomN = normal;'
const HEAD_F = 'varying vec3 vRoomP, vRoomN; varying float vTone; uniform vec2 uNight;'
// uNight: how strongly pale scratch lines show in the dark, on things that face the window (x) and everywhere (y).
// A negative tone marks a wall. Each wall is one big triangle cut to size here, because two triangles leave a faint seam in the hatching.
const inside = (v) => v.x > X0 - 0.001 && v.x < X1 + 0.001 && v.y > -0.001 && v.y < H + 0.001 && v.z > Z0 - 0.4 && v.z < Z1 + 0.001 && !(Math.abs(v.z - Z0) < 0.004 && v.x > WIN.x0 && v.x < WIN.x1 && v.y > WIN.y0 && v.y < WIN.y1)
const BODY_F = `if (vTone < 0. && (vRoomP.x < ${X0 - 0.001} || vRoomP.x > ${X1 + 0.001} || vRoomP.y < -.001 || vRoomP.y > ${H + 0.001} || vRoomP.z < ${Z0 - 0.001} || vRoomP.z > ${Z1 + 0.001} || (vRoomP.z < ${Z0 + 0.004} && vRoomP.x > ${WIN.x0} && vRoomP.x < ${WIN.x1} && vRoomP.y > ${WIN.y0} && vRoomP.y < ${WIN.y1}))) discard;
vec3 toW = vec3(${(WIN.x0 + WIN.x1) / 2}, 1.7, -2.02) - vRoomP; float dW = length(toW); toW /= dW;
inkLight += uNight.y + uNight.x * (.3 * exp(-.6 * dW) + max(0., dot(normalize(vRoomN), toW)) * smoothstep(.0, .5, -toW.z) * 2.6 / (dW * dW + 1.6)); inkToneV *= abs(vTone);`
const night = { value: new THREE.Vector2(0.16, 0.03) }, nightOut = { value: new THREE.Vector2(0, 0.06) }
const ink = (at, extra = {}, u = night) => inkMaterial({ tone: 1, dir: [0.12, 1, 0.08], vertexHead: HEAD_V, vertexBody: BODY_V, fragmentHead: HEAD_F, fragmentBody: BODY_F, uniforms: { uAt: { value: V(at) }, uNight: u }, ...extra })

const MOVING = new Set(['chair', 'second', 'paneL', 'paneR', 'plant']) // these cast their own shadows, so they stay out of the still one
function makeBaker() {
  const bins = new Map(), shade = { p: [], i: [] }, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), nm = new THREE.Matrix3(), qi = new THREE.Quaternion(), v = new THREE.Vector3(), n = new THREE.Vector3(), w = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0)
  let seed = 0, mirror = 1
  /** zone: area. kind: knock sound. open: drops faces looking that way, so the room stays see-through from outside. uv: [u0, v0, u1, v1] in the drawings sheet. */
  function put(zone, kind, geo, at = [0, 0, 0], { rot = [0, 0, 0], quat, scale = one, tone = 0.75, dir = [0, 1, 0], open, uv, cast = true } = {}) {
    if (MOVING.has(zone)) cast = false
    const key = `${zone}|${kind}|${uv ? 'art' : ''}`; if (!bins.has(key)) bins.set(key, { zone, kind, art: !!uv, p: [], n: [], k: [], kn: [], t: [], uv: [], i: [] })
    const b = bins.get(key), P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, base = b.p.length / 3, sb = shade.p.length / 3, sc = Array.isArray(scale) ? V(scale) : scale, off = 3 + rnd(++seed) * 6
    quat ? q.copy(quat) : q.setFromEuler(e.set(...rot)); m.compose(V(at), q, sc); nm.getNormalMatrix(m); qi.setFromUnitVectors(w.set(...dir).normalize(), up)
    const wn = []
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); w.copy(v).multiply(sc).applyQuaternion(qi); b.k.push(w.x + off, w.y + off * 1.7, w.z + off * 0.6)
      w.copy(n).applyQuaternion(qi); b.kn.push(w.x, w.y, w.z); v.applyMatrix4(m); n.applyMatrix3(nm).normalize(); wn.push(n.x, n.y, n.z); v.x *= mirror; b.p.push(v.x, v.y, v.z); b.n.push(n.x * mirror, n.y, n.z); b.t.push(typeof tone === 'function' ? tone(v) : tone)
      if (uv) b.uv.push(lerp(uv[0], uv[2], U.getX(i)), lerp(uv[1], uv[3], U.getY(i))); if (cast) shade.p.push(v.x, v.y, v.z)
    }
    const I = geo.index, c = I ? I.count : P.count, at3 = (i) => (I ? I.getX(i) : i)
    for (let i = 0; i < c; i += 3) {
      const a = at3(i), d = at3(i + 1), f = at3(i + 2); if (open && wn[a * 3] * open[0] + wn[a * 3 + 1] * open[1] + wn[a * 3 + 2] * open[2] > (open === BACK ? -0.5 : 0.5)) continue
      const [g, h] = mirror < 0 ? [f, d] : [d, f]; b.i.push(a + base, g + base, h + base); if (cast) shade.i.push(a + sb, g + sb, h + sb)
    }
  }
  const bake = (b) => { const g = new THREE.BufferGeometry(), F = (k, s) => new THREE.BufferAttribute(new Float32Array(b[k]), s); g.setAttribute('position', F('p', 3)); g.setAttribute('normal', F('n', 3)); g.setAttribute('aInk', F('k', 3)); g.setAttribute('aInkN', F('kn', 3)); g.setAttribute('aTone', F('t', 1)); if (b.art) g.setAttribute('uv', F('uv', 2)); g.setIndex(b.i); return g }
  /** Swaps left and right for whatever is put while `draw` runs. */
  const mirrored = (draw) => { mirror = -1; draw(); mirror = 1 }
  return { put, mirrored, bins, shade, bake }
}

// ---------- drawings on paper ----------
// Two framed drawings, no words: a sea with one light above it, and three brush strokes.
const ART = { sea: [0, 0, 0.5, 1], strokes: [0.5, 0, 1, 1] }
function drawings() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 768; const x = c.getContext('2d'); let s = 0; const r = () => rnd(++s + 400)
  x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, 1024, 768); x.strokeStyle = x.fillStyle = '#0b0b0b'; x.lineCap = 'round'; x.beginPath(); x.arc(330, 172, 17, 0, TAU); x.fill()
  for (let i = 0; i < 34; i++) { const y = 300 + i * 12.6; x.lineWidth = 1.2 + i * 0.16; x.beginPath(); for (let k = 0; k <= 60; k++) { const u = k / 60, a = 1 + i * 0.42, px = 44 + u * 424, py = y + Math.sin(u * 13 + i * 0.7) * a + Math.sin(u * 31 - i * 1.3) * a * 0.4 - 90 * Math.exp(-(((u - 0.34 - i * 0.006) / 0.1) ** 2)) * ss(0, 14, i) * (1 - i / 40); k ? x.lineTo(px, py) : x.moveTo(px, py) } x.stroke() }
  for (let k = 0; k < 3; k++) for (let i = 0; i < 46; i++) { const px = 512 + 110 + k * 112 + i * 1.7, y0 = 90 + r() * 40 + k * 60, y1 = 640 - r() * 90 - (k === 1 ? 160 : 0); x.lineWidth = 1 + r() * 2.6; x.beginPath(); for (let j = 0; j <= 14; j++) { const t = j / 14, a = px + t * (22 - k * 20) + (r() - 0.5) * 5, b = lerp(y0, y1, t); j ? x.lineTo(a, b) : x.moveTo(a, b) } x.stroke() }
  x.beginPath(); x.arc(512 + 268, 610, 48, 0, TAU); x.fill()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}
/** The picture on his screens: a black hole in swirling brush strokes, in greys. */
function drawHole(x, X, Y, W, Hh) {
  const cx = X + W / 2, cy = Y + Hh * 0.47, R = Math.min(W, Hh) * 0.17, tilt = -0.42; let s = 77; const r = () => rnd(++s), grey = (v) => { const g = Math.round(clamp(v) * 255); return `rgb(${g},${g},${g})` }
  x.save(); x.beginPath(); x.rect(X, Y, W, Hh); x.clip(); x.fillStyle = '#17181a'; x.fillRect(X, Y, W, Hh); x.lineCap = 'round'
  const swirl = (q, a, len, squash, w, v) => { x.strokeStyle = grey(v); x.lineWidth = w; x.beginPath(); for (let i = 0; i <= 9; i++) { const t = a + (i / 9) * len, k = q * (1 + (i / 9) * 0.1), ex = Math.cos(t) * k, ey = Math.sin(t) * k * squash, px = cx + ex * Math.cos(tilt) - ey * Math.sin(tilt), py = cy + ex * Math.sin(tilt) + ey * Math.cos(tilt); i ? x.lineTo(px, py) : x.moveTo(px, py) } x.stroke() }
  for (let i = 0; i < 330; i++) { const d = r() ** 0.8, q = R * (1.5 + d * 4.2); swirl(q, r() * TAU, 0.35 + r() * 0.7, lerp(0.62, 0.9, d), R * (0.05 + r() * 0.11), (0.2 + r() * 0.42) * (1 - d * 0.55)) }
  for (let i = 0; i < 90; i++) swirl(R * (1.12 + r() * 0.75), r() * TAU, 0.5 + r(), 0.8 + r() * 0.15, R * (0.05 + r() * 0.09), 0.62 + r() * 0.4)
  x.fillStyle = '#000'; x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = R * 0.13; x.beginPath(); x.arc(cx, cy, R * 1.05, 0, TAU); x.stroke()
  for (let i = 0; i < 26; i++) swirl(R * (1.5 + r() * 1.5), 0.25 + r() * 1.6, 0.6 + r() * 0.7, 0.24 + r() * 0.05, R * (0.04 + r() * 0.07), 0.75 + r() * 0.25)
  x.restore()
}
/** Reflections and frost on a window pane: a few pale strokes on nothing. */
function glassTexture(seed, W = 420, amount = 1) {
  const c = document.createElement('canvas'); c.width = W; c.height = 720; const x = c.getContext('2d'); let s = seed; const r = () => rnd(++s)
  x.strokeStyle = '#fff'; x.lineCap = 'round'
  const slash = (cx, cy, l, w, a) => { x.globalAlpha = a; x.lineWidth = w; x.beginPath(); x.moveTo(cx, cy); x.quadraticCurveTo(cx + l * 0.27, cy - l * 0.42 + (r() - 0.5) * 8, cx + l * 0.5, cy - l * 0.86); x.stroke() }
  for (let i = 0; i < 7; i++) slash(W * 0.14 + i * 13 + r() * 6, 330 - i * 9 + r() * 50, 150 + r() * 150, 1 + r() * 2.2, 0.45)
  for (let i = 0; i < 5; i++) slash(W * 0.55 + i * 15 + r() * 6, 664 - i * 14 + r() * 40, 90 + r() * 130, 1 + r() * 1.8, 0.35)
  for (let i = 0; i < 260 * amount; i++) { const right = r() > 0.5, d = r() ** 2.2, a = r() * 1.57, px = d * 170 * Math.cos(a), py = d * 210 * Math.sin(a), l = 5 + r() * 12, t = a + (r() - 0.5) * 1.4; x.globalAlpha = 0.6 * (1 - d); x.lineWidth = 1.2; const ox = right ? W - px : px, oy = 720 - py; x.beginPath(); x.moveTo(ox, oy); x.lineTo(ox + Math.cos(t) * l * (right ? -1 : 1), oy - Math.sin(t) * l); x.stroke() }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}

// The plant bends as a whole (xy), and every leaf shivers on its own (z: how much, w: when).
const SWAY = 'float up = max(0., position.y - .22); transformed.xz += up * uSway.xy; float me = position.x * 23. + position.z * 31.; transformed += up * uSway.z * vec3(sin(uSway.w * 1.0 + me), .7 * sin(uSway.w * 1.31 + me * 1.7), sin(uSway.w * .87 + me * 2.3));'
const READ_ROW = 3, READ_Y = 1.24, BALL_R = 0.11

/** A football: 12 dark five-sided patches and 20 pale six-sided ones, worked out from the direction of each point. */
function footballMaterial() {
  const g = (1 + Math.sqrt(5)) / 2, n = (a) => { const v = V(a).normalize(); return `vec3(${v.toArray().map((x) => x.toFixed(5)).join()})` }, five = [], six = []
  for (const a of [-1, 1]) for (const b of [-g, g]) five.push([0, a, b], [a, b, 0], [b, 0, a])
  for (const a of [-1, 1]) for (const b of [-1, 1]) { for (const c of [-1, 1]) six.push([a, b, c]); six.push([a / g, 0, b * g], [0, b * g, a / g], [b * g, a / g, 0]) }
  return inkMaterial({ tone: 0.97, dir: [0.4, 1, 0.2], fragmentHead: `const vec3 FIVE[12] = vec3[12](${five.map(n)}); const vec3 SIX[20] = vec3[20](${six.map(n)});`,
    fragmentBody: 'vec3 bd = normalize(vInkP); float b1 = -9., b2 = -9., pent = 0.; for (int i = 0; i < 32; i++) { float d = i < 12 ? dot(bd, FIVE[i]) / 1.0265 : dot(bd, SIX[i - 12]); if (d > b1) { b2 = b1; b1 = d; pent = i < 12 ? 1. : 0.; } else if (d > b2) b2 = d; } inkToneV = pent > .5 ? .06 : mix(.12, .97, smoothstep(.006, .02, b1 - b2)); inkLight += .05;' })
}
/** The front of a book, drawn with the same few strokes as everything else. Without a title it is a blank book waiting for one. */
function coverTexture(b, i) {
  const c = document.createElement('canvas'); c.width = 360; c.height = 512; const x = c.getContext('2d'), dark = i % 2 === 0, bg = dark ? '#1b1b1d' : '#f1f0ec', fg = dark ? '#f1f0ec' : '#141416'; let s = 900 + i * 50; const r = () => rnd(++s)
  x.fillStyle = bg; x.fillRect(0, 0, 360, 512); x.strokeStyle = x.fillStyle = fg; x.lineCap = 'round'; x.lineWidth = 5; x.strokeRect(20, 20, 320, 472)
  for (let k = 0; k < 26; k++) { const y = 330 + k * 5.4; x.lineWidth = 1 + r() * 2.2; x.beginPath(); for (let j = 0; j <= 20; j++) { const u = j / 20, a = 40 + u * 280, q = y + Math.sin(u * (4 + i) + k * 0.25 + i) * (4 + k * 0.5); j ? x.lineTo(a, q) : x.moveTo(a, q) } x.stroke() }
  x.textAlign = 'center'; x.textBaseline = 'middle'; const put = (text, size, y0, weight) => { x.font = `${weight} ${size}px Archivo, Helvetica, Arial, sans-serif`; const words = text.split(' '), lines = ['']; for (const w of words) { const t = (lines.at(-1) + ' ' + w).trim(); if (x.measureText(t).width > 280 && lines.at(-1)) lines.push(w); else lines[lines.length - 1] = t } lines.forEach((l, k) => x.fillText(l, 180, y0 + k * size * 1.12)); return y0 + lines.length * size * 1.12 }
  if (b.title) { const y = put(b.title, 46, 90, 800); put(b.author || '', 26, y + 14, 500) } else put(String(i + 1), 190, 180, 800)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}

const WORDS = ["const night = open('window')", '', 'for await (const sound of night) {', "  if (sound === 'knock') {", '    listen(sound)', '  }', '}']

/** Finds what a ray hits first without trying every triangle: they are sorted into nested boxes once. `ok(point)` may turn a hit down. */
function quickRaycast(mesh, ok) {
  const g = mesh.geometry, P = g.attributes.position.array, I = g.index ? g.index.array : null, n = (I ? I.length : P.length / 3) / 3, cornerOf = (t, k) => (I ? I[t * 3 + k] : t * 3 + k) * 3
  const order = new Uint32Array(n), mid = new Float32Array(n * 3); for (let t = 0; t < n; t++) { order[t] = t; const a = cornerOf(t, 0), b = cornerOf(t, 1), c = cornerOf(t, 2); for (let k = 0; k < 3; k++) mid[t * 3 + k] = (P[a + k] + P[b + k] + P[c + k]) / 3 }
  const box = [], kids = [], build = (from, to) => { // a node: its box, then either two child numbers or minus the first triangle and how many
    const me = kids.length / 2; kids.push(0, 0); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], ml = [1e9, 1e9, 1e9], mh = [-1e9, -1e9, -1e9]
    for (let i = from; i < to; i++) { const t = order[i]; for (let v = 0; v < 3; v++) { const c = cornerOf(t, v); for (let k = 0; k < 3; k++) { const x = P[c + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x } } for (let k = 0; k < 3; k++) { const x = mid[t * 3 + k]; if (x < ml[k]) ml[k] = x; if (x > mh[k]) mh[k] = x } }
    box.push(...lo, ...hi); const wide = [0, 1, 2].map((k) => mh[k] - ml[k]), ax = wide[0] > wide[1] && wide[0] > wide[2] ? 0 : wide[1] > wide[2] ? 1 : 2
    if (to - from <= 6 || wide[ax] < 1e-6) { kids[me * 2] = -from - 1; kids[me * 2 + 1] = to - from; return me }
    const cut = (ml[ax] + mh[ax]) / 2; let i = from, j = to - 1; while (i <= j) { if (mid[order[i] * 3 + ax] < cut) i++; else { const q = order[i]; order[i] = order[j]; order[j--] = q } } if (i === from || i === to) i = (from + to) >> 1
    const l = build(from, i), r = build(i, to); kids[me * 2] = l; kids[me * 2 + 1] = r; return me }
  build(0, n); const B = new Float32Array(box), K = new Int32Array(kids), stack = new Int32Array(128), ray = new THREE.Ray(), inv = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), at = new THREE.Vector3(), best = new THREE.Vector3(), nor = new THREE.Vector3()
  mesh.raycast = (caster, hits) => {
    ray.copy(caster.ray).applyMatrix4(inv.copy(mesh.matrixWorld).invert()); const o = ray.origin, d = ray.direction, dx = 1 / d.x, dy = 1 / d.y, dz = 1 / d.z, both = mesh.material.side === THREE.DoubleSide; let top = 0, near = Infinity, tri = -1; stack[top++] = 0
    while (top) {
      const q = stack[--top], i = q * 6; let t0 = (B[i] - o.x) * dx, t1 = (B[i + 3] - o.x) * dx, lo = Math.min(t0, t1), hi = Math.max(t0, t1); t0 = (B[i + 1] - o.y) * dy; t1 = (B[i + 4] - o.y) * dy; lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1)); t0 = (B[i + 2] - o.z) * dz; t1 = (B[i + 5] - o.z) * dz; lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1))
      if (hi < Math.max(lo, 0) - 1e-7 || lo > near) continue; const k = K[q * 2]; if (k >= 0) { stack[top++] = k; stack[top++] = K[q * 2 + 1]; continue }
      for (let j = -k - 1, e = j + K[q * 2 + 1]; j < e; j++) { const t = order[j]; a.fromArray(P, cornerOf(t, 0)); b.fromArray(P, cornerOf(t, 1)); c.fromArray(P, cornerOf(t, 2)); if (!ray.intersectTriangle(a, b, c, !both, at)) continue; const l = at.distanceTo(o); if (l < near && (!ok || ok(at))) { near = l; tri = t; best.copy(at) } }
    }
    if (tri < 0) return; const point = best.clone().applyMatrix4(mesh.matrixWorld), distance = caster.ray.origin.distanceTo(point); if (distance < caster.near || distance > caster.far) return
    a.fromArray(P, cornerOf(tri, 0)); b.fromArray(P, cornerOf(tri, 1)); c.fromArray(P, cornerOf(tri, 2)); THREE.Triangle.getNormal(a, b, c, nor); hits.push({ distance, point, object: mesh, face: { a: cornerOf(tri, 0) / 3, b: cornerOf(tri, 1) / 3, c: cornerOf(tri, 2) / 3, normal: nor.clone(), materialIndex: 0 }, faceIndex: tri })
  }
}

/**
 * group, shell (outside of the tower, hidden at first), knockables, chair (pivot on the floor under the sitter), night (Vector2: strength of the scratch lines in the dark, near the window and everywhere)
 * setWindow(k), hideWall(k), flash(k), clock(seconds), moon (the light itself), lamp.set(k), screen.set(k, laptop = k), screen.ghost(k), screen.write(lines, { mirror, size, align })
 * screen.at { x, y, z, w, h }: the glass, in room coordinates. screen.ripple(x, y, power = 1, warm = false): a knock's rings running over the glass, seen from both sides. screen.glow(x, y, k): the visitor's light behind the glass, seen from the room. screen.type(text, k, { size, mirror }): the first k (0..1) of a text, written where the whole of it will stand. screen.calm(): no rings, no glow.
 * lamp.set goes a little past 1, up to 1.5. While shell.visible is true the moon is out: light the outside with your own key.
 * Lights are never switched off, only turned down to 0, so nothing recompiles in the middle of a shot.
 */
export const makeRoom = (o) => finish(roomParts(o))
export function* roomParts({ reads = [] } = {}) {
  const group = new THREE.Group(), B = makeBaker(), { put, mirrored } = B; group.name = 'room'
  const IN = { back: BACK, win: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] }

  // ---------- walls, floor, ceiling: single sided, facing in ----------
  const wallT = 0.74, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2, D = Z1 - Z0, W = X1 - X0
  const plane = (zone, w, h, at, rot, tone, dir) => { const g = new THREE.BufferGeometry(), a = w / 2, b = h / 2; g.setAttribute('position', new THREE.Float32BufferAttribute([-a, -b, 0, 3 * a, -b, 0, -a, 3 * b, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); put(zone, 'wood', g, at, { rot, tone: -tone, dir, cast: false }) }
  plane('wall', W, H, [cx, H / 2, Z0], [0, 0, 0], wallT, [0.5, 1, 0]); plane('room', D, H, [X0, H / 2, cz], [0, Math.PI / 2, 0], wallT, [0.5, 1, 0]); plane('room', D, H, [X1, H / 2, cz], [0, -Math.PI / 2, 0], wallT, [-0.5, 1, 0]); plane('room', W, H, [cx, H / 2, Z1], [0, Math.PI, 0], wallT, [0.5, 1, 0]); plane('room', W, D, [cx, H, cz], [Math.PI / 2, 0, 0], 0.8, [1, 0.3, 0])
  // floorboards with real gaps between them
  yield; for (let i = 0, x = X0; x < X1 - 0.01; i++, x += 0.125) for (let z = Z0 - rnd(i) * 1.1, k = 0; z < Z1; k++) {
    const l = 0.9 + rnd(i * 7 + k) * 1.2, a = Math.max(z, Z0), b = Math.min(z + l, Z1); z += l; if (b - a < 0.05) continue
    put('floor', 'wood', box(0.125 - 0.0045, 0.012, b - a - 0.004), [x + 0.0625, -0.006, (a + b) / 2], { tone: 0.42 + rnd(i * 3 + k * 5) * 0.16, dir: [1, 0, 0.1], open: IN.down, cast: false })
  }
  yield; put('floor', 'wood', new THREE.PlaneGeometry(W, D), [cx, -0.013, cz], { rot: [-Math.PI / 2, 0, 0], tone: 0.1, cast: false })
  // skirting, picture rail and cornice, with the outward faces left off
  const trim = (zone, x0, z0, x1, z1, open, low = true, high = true) => {
    const l = Math.hypot(x1 - x0, z1 - z0), alongX = Math.abs(x1 - x0) > 0.1, at = (y, o) => [(x0 + x1) / 2 - open[0] * o, y, (z0 + z1) / 2 - open[2] * o], b = (h, d) => (alongX ? box(l, h, d) : box(d, h, l)), dir = [0, 1, 0]
    if (low) { put(zone, 'wood', b(0.15, 0.022), at(0.075, 0.011), { tone: 0.82, dir, open }); put(zone, 'wood', b(0.022, 0.036), at(0.16, 0.018), { tone: 0.86, dir, open }) }
    if (high) { put(zone, 'wood', b(0.03, 0.026), at(2.47, 0.013), { tone: 0.82, dir, open, cast: false }); put(zone, 'wood', b(0.05, 0.075), at(H - 0.025, 0.037), { tone: 0.84, dir, open, cast: false }); put(zone, 'wood', b(0.045, 0.035), at(H - 0.072, 0.017), { tone: 0.84, dir, open, cast: false }) }
  }
  trim('wall', X0, Z0, X1, Z0, IN.win); trim('room', X0, Z0, X0, Z1, IN.left); trim('room', X1, Z0, X1, Z1, IN.right); trim('room', X0, Z1, X1, Z1, IN.back, false); trim('room', -1.13, Z1, X1, Z1, IN.back, true, false)

  // ---------- the window: dark thick frame, a wide pane on the left, a heavy post, a narrower pane ----------
  const wx = (WIN.x0 + WIN.x1) / 2, wy = (WIN.y0 + WIN.y1) / 2, ww = WIN.x1 - WIN.x0, wh = WIN.y1 - WIN.y0, deep = 0.25, zr = Z0 - deep / 2, dark = 0.24
  put('wall', 'wood', new THREE.PlaneGeometry(deep, wh), [WIN.x0, wy, zr], { rot: [0, Math.PI / 2, 0], tone: 0.32, cast: false }); put('wall', 'wood', new THREE.PlaneGeometry(deep, wh), [WIN.x1, wy, zr], { rot: [0, -Math.PI / 2, 0], tone: 0.32, cast: false })
  put('wall', 'wood', new THREE.PlaneGeometry(ww, deep), [wx, WIN.y0, zr], { rot: [-Math.PI / 2, 0, 0], tone: 0.4, dir: [0, 0, 1], cast: false }); put('wall', 'wood', new THREE.PlaneGeometry(ww, deep), [wx, WIN.y1, zr], { rot: [Math.PI / 2, 0, 0], tone: 0.3, dir: [0, 0, 1], cast: false })
  for (const s of [-1, 1]) { put('wall', 'wood', box(0.075, wh + 0.15, 0.05), [wx + s * (ww / 2 + 0.0375), wy, Z0 + 0.025], { tone: dark, dir: [1, 0, 0], open: IN.win }); put('wall', 'wood', box(0.022, wh + 0.15, 0.07), [wx + s * (ww / 2 + 0.064), wy, Z0 + 0.035], { tone: 0.3, dir: [1, 0, 0], open: IN.win }) }
  put('wall', 'wood', box(ww, 0.075, 0.05), [wx, WIN.y1 + 0.0375, Z0 + 0.025], { tone: dark, open: IN.win }); put('wall', 'wood', box(ww + 0.15, 0.075, 0.05), [wx, WIN.y0 - 0.0375, Z0 + 0.025], { tone: dark, open: IN.win }); put('wall', 'wood', rbox(ww + 0.16, 0.028, 0.11, 0.008), [wx, WIN.y0 - 0.004, Z0 + 0.05], { tone: 0.34, dir: [0, 0.2, 1] })
  // snow lying on the ledge outside
  put('wall', 'soft', sheet(60, 6, (u, v) => [lerp(WIN.x0, WIN.x1, u), WIN.y0 + (0.03 + noise(u * 14, v * 2) * 0.03) * Math.sin(Math.PI * clamp(v * 0.9 + 0.05)) ** 0.6 * ss(-0.02, 0.08, u) * ss(1.02, 0.9, u), lerp(-2.17, -2.33, v)]), [0, 0, 0], { tone: 1, dir: [0.2, 0, 1], cast: false })
  // The left pane slides left. The post and the right pane slide right together, so the whole width comes free.
  const paneW = { paneL: 1.3, paneR: 0.7 }, paneOff = { paneL: 0, paneR: 0.06 }, groupW = { paneL: 1.3, paneR: 0.82 }
  for (const z of ['paneL', 'paneR']) {
    const w = paneW[z], o = paneOff[z], t = 0.055
    for (const s of [-1, 1]) put(z, 'wood', box(t, wh, 0.045), [o + s * (w / 2 - t / 2), 0, 0], { tone: 0.3, dir: [1, 0, 0] })
    for (const s of [-1, 1]) put(z, 'wood', box(w - t * 2, t, 0.045), [o, s * (wh / 2 - t / 2), 0], { tone: 0.3 })
  }
  put('paneR', 'wood', box(0.13, wh, 0.12), [-0.345, 0, 0.035], { tone: dark, dir: [1, 0, 0] }); put('paneR', 'wood', box(0.05, wh, 0.03), [-0.345, 0, 0.11], { tone: 0.32, dir: [1, 0, 0] })
  put('paneL', 'metal', rbox(0.014, 0.12, 0.03, 0.005), [0.58, -0.3, 0.034], { tone: 0.6 }); put('paneR', 'metal', rbox(0.014, 0.12, 0.03, 0.005), [-0.255, -0.3, 0.034], { tone: 0.6 })
  // roller blind, rolled up, with its chain
  put('wall', 'soft', cyl(0.042, 0.042, ww + 0.1, 18), [wx, 2.53, -1.93], { rot: [0, 0, Math.PI / 2], tone: 0.88, dir: [1, 0.2, 0], cast: false }); for (const s of [-1, 1]) put('wall', 'metal', rbox(0.02, 0.11, 0.11, 0.008), [wx + s * (ww / 2 + 0.06), 2.53, -1.945], { tone: 0.35, cast: false })
  put('wall', 'soft', sheet(30, 6, (u, v) => [lerp(WIN.x0 - 0.03, WIN.x1 + 0.03, u), lerp(2.53, 2.33, v) - 0.006 * Math.sin(u * 5), -1.888 + 0.006 * Math.sin(u * 9 + v * 2) * v], true), [0, 0, 0], { tone: 0.86, dir: [0.1, 1, 0] }); put('wall', 'metal', rbox(ww + 0.06, 0.022, 0.018, 0.005), [wx, 2.325, -1.888], { tone: 0.8 })
  for (const dx of [0, 0.022]) for (let i = 0; i < 40; i++) put('wall', 'metal', box(0.007, 0.012, 0.007), [WIN.x0 - 0.055 + dx, 2.48 - i * 0.024, -1.9], { tone: 0.9, cast: false })

  // ---------- the air-conditioner box under the window ----------
  const ac = { x0: 0.6, x1: 2.34, y0: 0.13, y1: 0.7, z: -1.735 }, acw = ac.x1 - ac.x0, acx = (ac.x0 + ac.x1) / 2
  put('room', 'metal', rbox(acw, ac.y1 - ac.y0, ac.z - Z0, 0.016, 2), [acx, (ac.y0 + ac.y1) / 2, (Z0 + ac.z) / 2], { tone: 0.9, dir: [0, 1, 0.1] }); put('room', 'metal', box(acw - 0.1, ac.y0, 0.2), [acx, ac.y0 / 2, -1.9], { tone: 0.35 })
  put('room', 'metal', box(acw - 0.16, 0.012, 0.012), [acx, 0.545, ac.z + 0.002], { tone: 0.25, cast: false }); put('room', 'metal', box(0.012, 0.4, 0.012), [ac.x1 - 0.42, 0.34, ac.z + 0.002], { tone: 0.25, cast: false })
  put('room', 'metal', box(acw - 0.56, 0.004, 0.11), [acx - 0.18, ac.y1 + 0.001, -1.81], { tone: 0.08, cast: false }); for (let i = 0; i < 44; i++) put('room', 'metal', box(0.011, 0.014, 0.112), [ac.x0 + 0.12 + i * 0.0265, ac.y1 + 0.006, -1.81], { tone: 0.88, dir: [1, 0, 0], cast: false })
  for (let i = 0; i < 26; i++) put('room', 'metal', box(0.022, 0.075, 0.012), [ac.x0 + 0.13 + i * 0.0445, 0.615, ac.z + 0.003], { tone: 0.3, dir: [1, 0, 0], cast: false }); put('room', 'metal', rbox(0.2, 0.012, 0.1, 0.004), [ac.x1 - 0.2, ac.y1 + 0.005, -1.81], { tone: 0.6, cast: false }); for (let i = 0; i < 3; i++) put('room', 'metal', cyl(0.012, 0.012, 0.012, 12), [ac.x1 - 0.26 + i * 0.05, ac.y1 + 0.013, -1.81], { tone: 0.3, cast: false })

  // ---------- plant by the window ----------
  const pot = [0.26, 0, -1.6]
  put('plant', 'glass', lathe([[0, 0], [0.095, 0], [0.105, 0.01], [0.135, 0.22], [0.15, 0.222], [0.15, 0.255], [0.132, 0.255], [0.125, 0.22], [0, 0.215]], 28), [0, 0, 0], { tone: 0.8 })
  yield; for (let i = 0; i < 13; i++) {
    const a = i * 2.4 + rnd(i + 60) * 0.5, up = 0.4 + (i / 13) * 0.6, out = 0.1 + (1 - i / 13) * 0.16 + rnd(i + 30) * 0.05, L = 0.2 + rnd(i + 5) * 0.1, tip = [Math.cos(a) * out, up, Math.sin(a) * out]
    put('plant', 'soft', tube([[Math.cos(a) * 0.02, 0.2, Math.sin(a) * 0.02], [Math.cos(a) * out * 0.35, 0.2 + (up - 0.2) * 0.6, Math.sin(a) * out * 0.35], tip], 0.0055, 8, 5), [0, 0, 0], { tone: 0.5 })
    const leaf = (flip) => sheet(6, 10, (u, v) => { const s = (u - 0.5) * 2, w = Math.sin(Math.PI * v ** 0.72) ** 0.8 * L * 0.42, droop = v * v * L * 0.75; return [v * L * 0.95, 0.1 * L * v - droop + Math.abs(s) * w * 0.35, s * w] }, flip)
    for (const f of [true, false]) put('plant', 'soft', leaf(f), tip, { rot: [0, -a, 0.35 + rnd(i + 9) * 0.4], tone: 0.55 + rnd(i) * 0.25, dir: [1, 0, 0.55], cast: f })
  }

  // ---------- desk: worn wood with round corners on dark metal legs ----------
  yield; const dk = { x: -1.15, z: -1.575, w: 1.9, d: 0.75, y: 0.74, r: 0.07 }, S = SCREEN
  yield; { const sh = new THREE.Shape(), a = dk.w / 2, b = dk.d / 2, r = dk.r; sh.moveTo(-a + r, -b).lineTo(a - r, -b).absarc(a - r, -b + r, r, -Math.PI / 2, 0).lineTo(a, b - r).absarc(a - r, b - r, r, 0, Math.PI / 2).lineTo(-a + r, b).absarc(-a + r, b - r, r, Math.PI / 2, Math.PI).lineTo(-a, -b + r).absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5)
    put('desk', 'wood', new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 6 }), [dk.x, dk.y - 0.004, dk.z], { rot: [Math.PI / 2, 0, 0], tone: 0.36, dir: [0, 0, 1] })
    // The top itself, with the finish rubbed off in patches.
    const worn = (v) => { const g = noise(v.x * 1.6 + 5, v.z * 7) * 0.55 + noise(v.x * 5, v.z * 15 + 3) * 0.3, k = noise(v.x * 2.6 + 11, v.z * 3.4 + 4); return clamp(0.36 + g * 0.36 + ss(0.52, 0.7, k) * 0.26 - ss(0.4, 0.22, k) * 0.12, 0.2, 0.92) }
    put('desk', 'wood', sheet(110, 44, (u, v) => { const z = (v - 0.5) * dk.d, over = Math.max(0, Math.abs(z) - (b - r)), hx = a - r + Math.sqrt(Math.max(0, r * r - over * over)); return [(u - 0.5) * 2 * hx, 0, z] }, true), [dk.x, dk.y, dk.z], { tone: worn, dir: [0.04, 0, 1], cast: false }) }
  yield; for (const x of [-1.93, -0.37]) { put('desk', 'metal', rbox(0.09, 0.66, 0.065, 0.008), [x, 0.375, -1.6], { tone: 0.2, dir: [1, 0, 0.2] }); put('desk', 'metal', rbox(0.066, 0.34, 0.046, 0.006), [x, 0.53, -1.6], { tone: 0.3 }); put('desk', 'metal', rbox(0.07, 0.032, 0.66, 0.012, 2), [x, 0.022, -1.58], { tone: 0.24 }); put('desk', 'metal', box(0.06, 0.03, 0.6), [x, 0.69, -1.58], { tone: 0.24 }); put('desk', 'metal', cyl(0.05, 0.05, 0.05, 18), [x, 0.64, -1.555], { rot: [Math.PI / 2, 0, 0], tone: 0.2 }) }
  put('desk', 'metal', rbox(1.52, 0.07, 0.04, 0.006), [dk.x, 0.63, -1.6], { tone: 0.26 }); put('desk', 'metal', rbox(0.16, 0.05, 0.1, 0.01), [-0.62, 0.675, -1.32], { tone: 0.3 })
  // monitor
  put('mon', 'metal', rbox(0.83, 0.49, 0.026, 0.01), [S.x, S.y, S.z - 0.0145], { tone: 0.22 })
  for (const s of [-1, 1]) { put('mon', 'metal', box(0.02, 0.482, 0.01), [S.x + s * (S.w / 2 + 0.011), S.y, S.z + 0.004], { tone: 0.26 }); put('mon', 'metal', box(S.w, s < 0 ? 0.026 : 0.018, 0.01), [S.x, S.y + s * (S.h / 2) + (s < 0 ? -0.013 : 0.009), S.z + 0.004], { tone: 0.26 }) }
  put('mon', 'metal', rbox(0.36, 0.26, 0.04, 0.015), [S.x, S.y - 0.02, S.z - 0.045], { tone: 0.24 }); put('mon', 'metal', rbox(0.06, 0.36, 0.022, 0.006), [S.x, 0.93, S.z - 0.075], { tone: 0.35 }); put('mon', 'metal', rbox(0.27, 0.012, 0.19, 0.005), [S.x, 0.746, S.z - 0.04], { tone: 0.35 })
  // big dark mat with a pale seam
  const flat = (w, d, r) => { const s = new THREE.Shape(), a = w / 2, b = d / 2; s.moveTo(-a + r, -b).lineTo(a - r, -b).absarc(a - r, -b + r, r, -Math.PI / 2, 0).lineTo(a, b - r).absarc(a - r, b - r, r, 0, Math.PI / 2).lineTo(-a + r, b).absarc(-a + r, b - r, r, Math.PI / 2, Math.PI).lineTo(-a, -b + r).absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5); return new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: false, curveSegments: 5 }) }
  put('desk', 'soft', flat(0.98, 0.4, 0.03), [-1.0, 0.7445, -1.42], { rot: [Math.PI / 2, 0, 0], tone: 0.75, cast: false }); put('desk', 'soft', flat(0.966, 0.386, 0.025), [-1.0, 0.7455, -1.42], { rot: [Math.PI / 2, 0, 0], tone: 0.13, cast: false })
  // laptop, its lid low enough to leave the monitor clear
  const lap = { x: -1.0, y: 0.7475, z: -1.33, w: 0.31, d: 0.215, h: 0.198, open: 0.44, turn: 0.1 }, lq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, lap.turn, 0)), lidQ = lq.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-lap.open, 0, 0))), hinge = V([0, 0.016, -lap.d / 2 + 0.004]).applyQuaternion(lq).add(V([lap.x, lap.y, lap.z]))
  const onBase = (x, y, z) => V([x, y, z]).applyQuaternion(lq).add(V([lap.x, lap.y, lap.z])).toArray(), onLid = (x, y, z) => V([x, y, z]).applyQuaternion(lidQ).add(hinge).toArray()
  put('laptop', 'metal', rbox(lap.w, 0.014, lap.d, 0.005), onBase(0, 0.008, 0), { quat: lq, tone: 0.5 }); put('laptop', 'metal', rbox(lap.w, lap.h, 0.007, 0.003), onLid(0, lap.h / 2, -0.004), { quat: lidQ, tone: 0.5 }); put('laptop', 'metal', box(lap.w - 0.03, 0.002, 0.1), onBase(0, 0.0152, -0.035), { quat: lq, tone: 0.1, cast: false }); put('laptop', 'metal', box(0.11, 0.002, 0.068), onBase(0, 0.0152, 0.06), { quat: lq, tone: 0.62, cast: false })
  for (let r = 0; r < 5; r++) for (let i = 0; i < 13; i++) if (r < 4 || i < 3 || i > 8) put('laptop', 'metal', box(0.0185, 0.004, 0.016), onBase(-0.1295 + i * 0.0216, 0.018, -0.075 + r * 0.0195), { quat: lq, tone: 0.6, cast: false }); put('laptop', 'metal', box(0.125, 0.004, 0.016), onBase(-0.01, 0.018, -0.075 + 4 * 0.0195), { quat: lq, tone: 0.6, cast: false })
  // small pale keyboard pushed back, mouse on a dark tablet
  { const ky = 0.22, kq = [-1.5, -1.6], c = Math.cos(ky), sn = Math.sin(ky), on = (x, y, z) => [kq[0] + x * c + z * sn, 0.742 + y, kq[1] - x * sn + z * c]; put('desk', 'metal', rbox(0.3, 0.03, 0.11, 0.008), on(0, 0.016, 0), { rot: [0, ky, 0], tone: 0.92 }); for (let r = 0; r < 5; r++) for (let i = 0; i < 14; i++) put('desk', 'metal', box(0.0172, 0.012, 0.0165), on(-0.1326 + i * 0.0204, 0.035, -0.041 + r * 0.0205), { rot: [0, ky, 0], tone: 0.95, cast: false }) }
  put('desk', 'metal', rbox(0.27, 0.012, 0.19, 0.005), [-0.47, 0.747, -1.72], { rot: [0, -0.12, 0], tone: 0.2 }); put('desk', 'metal', new THREE.SphereGeometry(1, 20, 12), [-0.66, 0.75, -1.42], { scale: [0.031, 0.034, 0.056], rot: [0, 0.15, 0], tone: 0.95 }); put('desk', 'metal', box(0.003, 0.003, 0.04), [-0.663, 0.7825, -1.442], { rot: [0.25, 0.15, 0], tone: 0.1, cast: false }); put('desk', 'soft', rbox(0.24, 0.035, 0.045, 0.01), [-1.4, 0.76, -1.45], { rot: [0, 0.12, 0], tone: 0.2 })
  // cables: a dark tangle behind, one white charging lead in a loop, a few hanging below
  const cable = (pts, r = 0.004, tone = 0.25, seg = 40) => put('desk', 'soft', tube(pts, r, seg, 5), [0, 0, 0], { tone, dir: [1, 0.4, 0.3], cast: false }), y = 0.7455
  cable([[-1.12, 0.93, -1.79], [-1.2, 0.8, -1.83], [-1.32, y, -1.74], [-1.45, y, -1.8], [-1.38, y + 0.012, -1.68], [-1.24, y, -1.7], [-1.3, y, -1.83], [-1.55, y, -1.84], [-1.66, 0.8, -1.8]]); cable([[-1.0, 0.94, -1.78], [-0.93, 0.8, -1.8], [-0.86, y, -1.72], [-0.98, y, -1.64], [-1.2, y + 0.01, -1.67], [-1.42, y, -1.74], [-1.62, y, -1.7], [-1.67, y, -1.64]])
  cable([[-1.36, 0.77, -1.65], [-1.3, y, -1.72], [-1.1, y, -1.8], [-0.86, y, -1.86], [-0.8, 0.72, -1.96], [-0.86, 0.5, -1.97]]); cable([[-0.69, 0.752, -1.47], [-0.74, y, -1.56], [-0.7, y, -1.66], [-0.78, y, -1.8], [-0.72, 0.7, -1.965], [-0.8, 0.42, -1.95]], 0.0032)
  cable([[-1.155, 0.757, -1.37], [-1.26, 0.752, -1.31], [-1.45, y, -1.25], [-1.64, y, -1.235], [-1.78, y, -1.25], [-1.82, y, -1.3], [-1.76, y, -1.37], [-1.62, y, -1.36], [-1.5, y + 0.004, -1.29], [-1.52, y, -1.24], [-1.7, y, -1.215], [-1.95, y, -1.235], [-2.05, y, -1.33], [-2.07, y, -1.5], [-2.04, y, -1.68]], 0.0042, 1, 90)
  cable([[-0.5, 0.69, -1.6], [-0.75, 0.47, -1.62], [-1.05, 0.44, -1.64], [-1.4, 0.52, -1.63], [-1.62, 0.66, -1.6]], 0.005); cable([[-0.45, 0.69, -1.66], [-0.62, 0.36, -1.7], [-0.95, 0.3, -1.72], [-1.2, 0.5, -1.7], [-1.36, 0.68, -1.66]], 0.004); cable([[-1.9, 0.62, -1.52], [-1.86, 0.44, -1.46], [-1.82, 0.36, -1.48], [-1.8, 0.2, -1.56], [-1.72, 0.03, -1.7], [-1.4, 0.012, -1.86]], 0.005); cable([[-0.86, 0.5, -1.97], [-0.8, 0.2, -1.95], [-0.96, 0.03, -1.9], [-1.2, 0.03, -1.88]], 0.0045); put('desk', 'metal', rbox(0.34, 0.04, 0.06, 0.008), [-1.32, 0.022, -1.88], { tone: 0.8 })
  // ---------- the computer: white case, glass side, fans and two tubes, a toy car on top ----------
  const pc = { x: -1.885, y: 0.974, z: -1.825, w: 0.42, h: 0.44, d: 0.215 }, P3 = (x, y2, z) => [pc.x + x, pc.y + y2, pc.z + z], white = { tone: 0.96, dir: [0, 1, 0.1] }, t3 = 0.012
  for (const s of [-1, 1]) { put('desk', 'metal', box(t3, pc.h, pc.d), P3(s * (pc.w / 2 - t3 / 2), 0, 0), white); put('desk', 'metal', box(pc.w, t3, pc.d), P3(0, s * (pc.h / 2 - t3 / 2), 0), white); put('desk', 'metal', box(0.022, pc.h, 0.01), P3(s * (pc.w / 2 - 0.011), 0, pc.d / 2), white); put('desk', 'metal', box(pc.w - 0.04, s > 0 ? 0.022 : 0.075, 0.01), P3(0, s > 0 ? pc.h / 2 - 0.011 : -pc.h / 2 + 0.0375, pc.d / 2), white); put('desk', 'metal', rbox(0.05, 0.014, 0.18, 0.004), P3(s * 0.16, -pc.h / 2 - 0.007, 0), { tone: 0.2 }) }
  put('desk', 'metal', box(pc.w, pc.h, 0.01), P3(0, 0, -pc.d / 2 + 0.005), white); put('desk', 'metal', box(0.27, 0.3, 0.006), P3(-0.05, 0.03, -0.06), { tone: 0.3 }); put('desk', 'metal', box(pc.w - 0.03, 0.075, 0.17), P3(0, -pc.h / 2 + 0.045, 0), white)
  put('desk', 'metal', rbox(0.25, 0.042, 0.1, 0.006), P3(-0.065, -0.035, 0), { tone: 0.55 }); put('desk', 'metal', box(0.2, 0.008, 0.004), P3(-0.065, -0.035, 0.051), { tone: 0.1, cast: false }); for (let i = 0; i < 4; i++) put('desk', 'metal', box(0.007, 0.105, 0.03), P3(0.012 + i * 0.014, 0.1, -0.04), { tone: 0.8 })
  put('desk', 'metal', cyl(0.034, 0.034, 0.04, 22), P3(-0.06, 0.085, -0.03), { rot: [Math.PI / 2, 0, 0], tone: 0.25 }); put('desk', 'metal', new THREE.TorusGeometry(0.034, 0.004, 6, 24), P3(-0.06, 0.085, -0.01), { tone: 0.9 })
  for (const k of [0, 1]) put('desk', 'metal', tube([P3(-0.05 + k * 0.012, 0.075 - k * 0.022, -0.01), P3(0.0, 0.03 - k * 0.02, 0.035), P3(0.07, 0.05 - k * 0.012, 0.05), P3(0.115 - k * 0.01, 0.12, 0.045), P3(0.1 - k * 0.024, 0.19, 0.02)], 0.0085, 30, 8), [0, 0, 0], { tone: 0.12, dir: [1, 0.3, 0] })
  const fan = (x, yy, r) => { put('desk', 'metal', new THREE.TorusGeometry(r, 0.006, 6, 28), P3(x, yy, 0.03), { tone: 0.92 }); put('desk', 'metal', cyl(r * 0.34, r * 0.34, 0.02, 16), P3(x, yy, 0.03), { rot: [Math.PI / 2, 0, 0], tone: 0.9 }); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + x * 9; put('desk', 'metal', box(r * 0.42, r * 0.62, 0.003), P3(x + Math.cos(a) * r * 0.62, yy + Math.sin(a) * r * 0.62, 0.028), { quat: Q(0, 0.6, a - Math.PI / 2, 'ZYX'), tone: 0.5, cast: false }) } }
  for (const yy of [-0.085, 0.032, 0.149]) fan(0.145, yy, 0.052); fan(-0.15, 0.145, 0.042)
  { const cy = pc.y + pc.h / 2 + 0.001, cx1 = pc.x - 0.02, cz1 = pc.z + 0.01, side = (pts, w) => { const s = new THREE.Shape(); pts.forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b))); const g = new THREE.ExtrudeGeometry(s, { depth: w - 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.003, bevelSegments: 1 }); g.translate(0, 0, -(w - 0.012) / 2); return g }, o = { rot: [0, 0.16, 0] }, c = Math.cos(0.16), sn = Math.sin(0.16), at = (x, yy, z) => [cx1 + x * c + z * sn, cy + yy, cz1 - x * sn + z * c]
    put('desk', 'metal', side([[-0.112, 0.014], [0.112, 0.012], [0.118, 0.022], [0.085, 0.034], [0.04, 0.041], [-0.03, 0.045], [-0.1, 0.046], [-0.116, 0.038]], 0.098), at(0, 0, 0), { ...o, tone: 0.34, dir: [0, 1, 0] }); put('desk', 'metal', side([[0.05, 0.04], [0.008, 0.063], [-0.03, 0.064], [-0.092, 0.046]], 0.07), at(0, 0, 0), { ...o, tone: 0.16 })
    put('desk', 'metal', rbox(0.022, 0.004, 0.1, 0.0015), at(-0.104, 0.07, 0), { ...o, tone: 0.4 }); for (const z of [-0.03, 0.03]) put('desk', 'metal', box(0.012, 0.024, 0.003), at(-0.102, 0.057, z), { ...o, tone: 0.4 })
    for (const x of [-0.072, 0.072]) for (const z of [-0.045, 0.045]) { put('desk', 'metal', cyl(0.02, 0.02, 0.016, 20), at(x, 0.02, z), { rot: [Math.PI / 2, 0, -0.16], tone: 0.1 }); put('desk', 'metal', cyl(0.012, 0.012, 0.018, 12), at(x, 0.02, z), { rot: [Math.PI / 2, 0, -0.16], tone: 0.85, cast: false }) } }

  const mug = (zone, at, tone) => { put(zone, 'glass', lathe([[0, 0], [0.034, 0], [0.039, 0.006], [0.041, 0.095], [0.037, 0.097], [0.035, 0.02], [0, 0.018]], 24), at, { tone }); put(zone, 'glass', new THREE.TorusGeometry(0.026, 0.0055, 7, 16, Math.PI), [at[0] - 0.038, at[1] + 0.05, at[2]], { rot: [0, 0, Math.PI / 2], tone }) }
  mirrored(() => mug('desk', [0.34, 0.74, -1.47], 0.85))

  // ---------- books ----------
  /** One book standing with its spine towards `face` (0: -x, 1: up, lying flat). */
  const book = (zone, at, t, h, d, tone, rotX = 0) => {
    put(zone, 'paper', box(d, h, t), at, { rot: [rotX, 0, 0], tone, dir: [0, 1, 0.1] }); put(zone, 'paper', box(d - 0.012, h + 0.002, t - 0.007), [at[0] + 0.004, at[1] - 0.003, at[2]], { rot: [rotX, 0, 0], tone: 0.95, dir: [0, 0, 1], cast: false })
    if (t > 0.022) for (const y of [0.32, -0.36]) put(zone, 'paper', box(0.004, 0.012, t + 0.001), [at[0] - d / 2 - 0.0005, at[1] + y * h, at[2]], { rot: [rotX, 0, 0], tone: tone > 0.5 ? 0.15 : 0.9, cast: false })
  }
  const lying = (zone, at, list) => { let y = at[1]; list.forEach(([w, t, d, tone, turn], i) => { put(zone, 'paper', box(w, t, d), [at[0], y + t / 2, at[2]], { rot: [0, turn, 0], tone, dir: [0, 1, 0] }); put(zone, 'paper', box(w + 0.001, t - 0.008, d - 0.01), [at[0] + 0.004, y + t / 2, at[2]], { rot: [0, turn, 0], tone: 0.95, cast: false }); y += t + 0.0005 }); return y }

  // ---------- bookcase: a guess, on the left wall. From here on, `mirrored` parts are written with left and right swapped. ----------
  yield; mirrored(() => {
  const bz0 = -0.95, bz1 = 0.35, bx = 2.25, bd = 0.28, bh = 2.05, shelfY = [0.08, 0.5, 0.88, 1.24, 1.6]
  for (const z of [bz0, bz1]) put('case', 'wood', box(bd, bh, 0.024), [bx, bh / 2, z], { tone: 0.6, dir: [1, 0, 0] }); for (const y of [...shelfY, bh]) put('case', 'wood', box(bd, 0.024, bz1 - bz0), [bx, y - 0.012, (bz0 + bz1) / 2], { tone: 0.62, dir: [0.3, 1, 0] }); put('case', 'wood', new THREE.PlaneGeometry(bz1 - bz0, bh), [2.388, bh / 2, (bz0 + bz1) / 2], { rot: [0, -Math.PI / 2, 0], tone: 0.4 })
  shelfY.forEach((y, row) => {
    if (row === READ_ROW) return // kept clear for his favourites
    let z = bz0 + 0.03; const stop = bz1 - [0.36, 0.05, 0.5, 0.3, 0.62][row]; let i = 0
    while (z < stop) { const s = row * 40 + i++, t = 0.016 + rnd(s) * 0.034, h = 0.2 + rnd(s + 0.5) * 0.11, d = 0.15 + rnd(s + 0.7) * 0.06; if (z + t > stop) break; book('case', [2.14 + d / 2 + rnd(s + 0.2) * 0.012, y + h / 2, z + t / 2], t, h, d, [0.2, 0.42, 0.6, 0.78, 0.92][Math.floor(rnd(s + 0.9) * 5)]); z += t + 0.001 }
    const h = 0.24; book('case', [2.23, y + h / 2 - 0.004, z + 0.045], 0.03, h, 0.17, 0.5, -0.24)
  })
  lying('case', [2.24, 0.88, 0.1], [[0.2, 0.034, 0.26, 0.3, 0], [0.18, 0.026, 0.24, 0.8, 0.08], [0.18, 0.03, 0.22, 0.5, -0.06]])
  put('case', 'wood', rbox(0.15, 0.1, 0.2, 0.006), [2.23, 0.131, 0.18], { tone: 0.7 }); put('case', 'wood', rbox(0.156, 0.022, 0.206, 0.006), [2.23, 0.19, 0.18], { tone: 0.74 })
  put('case', 'glass', lathe([[0, 0], [0.035, 0], [0.062, 0.05], [0.066, 0.09], [0.04, 0.15], [0.024, 0.18], [0.03, 0.2], [0.02, 0.2], [0.012, 0.17], [0, 0.17]], 24), [2.23, 1.6, -0.08], { tone: 0.9 }); put('case', 'wood', rbox(0.075, 0.075, 0.075, 0.006), [2.2, 1.638, 0.1], { rot: [0, 0.5, 0], tone: 0.8 }); put('case', 'wood', rbox(0.05, 0.05, 0.05, 0.005), [2.19, 1.7, 0.095], { rot: [0, 0.1, 0], tone: 0.35 })
  put('case', 'metal', new THREE.SphereGeometry(0.075, 24, 16), [2.23, 1.365, 0.2], { tone: 0.8, dir: [0.4, 1, 0] }); put('case', 'metal', new THREE.TorusGeometry(0.088, 0.005, 6, 28, 3.6), [2.23, 1.365, 0.2], { rot: [0, Math.PI / 2, 1.2], tone: 0.4 }); put('case', 'metal', cyl(0.03, 0.045, 0.03, 16), [2.23, 1.255, 0.2], { tone: 0.4 })
  lying('case', [2.25, 2.05, -0.55], [[0.24, 0.05, 0.34, 0.85, 0.05], [0.22, 0.03, 0.3, 0.3, -0.1]]); put('case', 'paper', rbox(0.24, 0.17, 0.32, 0.004), [2.26, 2.135, 0.08], { tone: 0.7 }); put('case', 'paper', box(0.25, 0.03, 0.33), [2.26, 2.225, 0.08], { tone: 0.76 })

  })

  // ---------- on the walls ----------
  /** A framed drawing. n: which way it faces. */
  yield; const framed = (zone, at, w, h, uv, rotY, open, tone = 0.2) => {
    const c = Math.cos(rotY), s = Math.sin(rotY), P = (x, y, z) => [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c], f = 0.02, o = { rot: [0, rotY, 0], tone, open, cast: false }
    for (const k of [-1, 1]) { put(zone, 'wood', box(f, h + f * 2, 0.028), P(k * (w / 2 + f / 2), 0, 0.014), { ...o, dir: [1, 0, 0] }); put(zone, 'wood', box(w, f, 0.028), P(0, k * (h / 2 + f / 2), 0.014), o) }
    put(zone, 'paper', new THREE.PlaneGeometry(w, h), P(0, 0, 0.008), { rot: [0, rotY, 0], tone: 0.96, uv, dir: [0.6, 1, 0], cast: false })
  }
  framed('room', [X1, 1.62, 2.1], 0.6, 0.9, ART.strokes, -Math.PI / 2, IN.right); framed('room', [0.62, 1.72, Z1], 0.4, 0.6, ART.sea, Math.PI, IN.back, 0.3)
  // clock: rim, face, twelve marks and two hands. The second hand is its own mesh.
  put('wall', 'metal', new THREE.TorusGeometry(0.155, 0.013, 8, 48), [CLOCK[0], CLOCK[1], Z0 + 0.024], { tone: 0.3, cast: false }); put('wall', 'metal', cyl(0.155, 0.155, 0.02, 48), [CLOCK[0], CLOCK[1], Z0 + 0.01], { rot: [Math.PI / 2, 0, 0], tone: 0.94, dir: [0, 0, 1], cast: false })
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, r = i % 3 ? 0.13 : 0.123; put('wall', 'metal', box(i % 3 ? 0.006 : 0.011, i % 3 ? 0.018 : 0.03, 0.008), [CLOCK[0] + Math.sin(a) * r, CLOCK[1] + Math.cos(a) * r, Z0 + 0.024], { rot: [0, 0, -a], tone: 0.04, cast: false }) }
  for (const [a, l, w, z] of [[(2.78 / 12) * TAU, 0.075, 0.013, 0.03], [(47 / 60) * TAU, 0.112, 0.009, 0.037]]) put('wall', 'metal', box(w, l, 0.006), [CLOCK[0] + Math.sin(a) * l * 0.42, CLOCK[1] + Math.cos(a) * l * 0.42, Z0 + z], { rot: [0, 0, -a], tone: 0.04, cast: false })
  put('second', 'metal', box(0.0045, 0.165, 0.004), [0, 0.045, 0], { tone: 0.06 }); put('second', 'metal', cyl(0.009, 0.009, 0.01, 12), [0, 0, 0], { rot: [Math.PI / 2, 0, 0], tone: 0.06 })

  // ---------- chair: dark, round-backed, kept low so his back and shoulders show. Its own group. ----------
  put('chair', 'soft', rbox(0.5, 0.075, 0.48, 0.034, 2), [0, 0.463, 0.02], { tone: 0.26, dir: [0, 0.2, 1] })
  const backAt = (a, r, push) => { const c = Math.cos(a), n = Math.sin(a), k = (Math.abs(c) ** 2.5 + Math.abs(n) ** 2.5) ** (-1 / 2.5) * r, x = c * k, y = n * k; return [x * 0.235 * (1 - 0.06 * y), 0.725 + y * 0.205, 0.275 + 0.028 * (y + 1) - 0.055 * x * x + push * (1 - r ** 3)] }
  put('chair', 'soft', sheet(44, 8, (u, v) => backAt(u * TAU, Math.max(0.001, v), -0.022)), [0, 0, 0], { tone: 0.26, dir: [0, 1, 0] }); put('chair', 'soft', sheet(44, 8, (u, v) => backAt(u * TAU, Math.max(0.001, v), 0.03), true), [0, 0, 0.012], { tone: 0.28, dir: [0, 1, 0] })
  put('chair', 'metal', tube(Array.from({ length: 41 }, (_, i) => backAt((i / 40) * TAU, 1, 0)), 0.016, 90, 8), [0, 0, 0.005], { tone: 0.36 }); put('chair', 'metal', tube(Array.from({ length: 41 }, (_, i) => backAt((i / 40) * TAU, 0.72, 0.03)), 0.005, 80, 5), [0, 0, 0.012], { tone: 0.5, cast: false })
  put('chair', 'metal', tube([[0, 0.41, 0.06], [0, 0.42, 0.27], [0, 0.51, 0.345], [0, 0.72, 0.35]], 0.02, 16, 8), [0, 0, 0], { tone: 0.3 }); put('chair', 'metal', cyl(0.024, 0.03, 0.33, 14), [0, 0.255, 0], { tone: 0.5 }); put('chair', 'metal', rbox(0.2, 0.035, 0.24, 0.01), [0, 0.409, 0.02], { tone: 0.3 }); put('chair', 'metal', cyl(0.045, 0.05, 0.05, 14), [0, 0.1, 0], { tone: 0.35 })
  for (const s of [-1, 1]) { put('chair', 'soft', rbox(0.065, 0.028, 0.25, 0.012, 2), [s * 0.325, 0.652, 0.09], { tone: 0.24, dir: [0, 0, 1] }); put('chair', 'metal', tube([[s * 0.16, 0.415, 0.05], [s * 0.3, 0.43, 0.06], [s * 0.33, 0.52, 0.09], [s * 0.327, 0.64, 0.09]], 0.014, 14, 7), [0, 0, 0], { tone: 0.3 }) }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.35, c = Math.cos(a), s = Math.sin(a), axle = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-s, 0, c)); put('chair', 'metal', tube([[c * 0.03, 0.105, s * 0.03], [c * 0.16, 0.095, s * 0.16], [c * 0.29, 0.072, s * 0.29]], 0.017, 8, 7), [0, 0, 0], { tone: 0.38 }); for (const k of [-0.014, 0.014]) put('chair', 'metal', cyl(0.028, 0.028, 0.016, 14), [c * 0.29 - s * k, 0.029, s * 0.29 + c * k], { quat: axle, tone: 0.2 }) }

  yield; mirrored(() => {
  // ---------- bed, right at the back, slept in ----------
  const b0 = -2.55, b1 = -1.32, bzA = 1.22, bzB = 3.32, top = 0.5
  put('bed', 'wood', box(b1 - b0, 0.2, bzB - bzA), [(b0 + b1) / 2, 0.19, (bzA + bzB) / 2], { tone: 0.5, dir: [0, 1, 0] }); for (const [x, z] of [[b0 + 0.06, bzA + 0.06], [b1 - 0.06, bzA + 0.06], [b1 - 0.06, bzB - 0.1]]) put('bed', 'wood', box(0.07, 0.1, 0.07), [x, 0.05, z], { tone: 0.4 })
  put('bed', 'wood', rbox(b1 - b0 + 0.06, 0.75, 0.04, 0.01), [(b0 + b1) / 2, 0.55, Z1 - 0.045], { tone: 0.55, open: [0, 0, 1] }); put('bed', 'soft', rbox(b1 - b0 - 0.03, 0.2, bzB - bzA - 0.05, 0.05, 2), [(b0 + b1) / 2, 0.38, (bzA + bzB) / 2 - 0.01], { tone: 0.9 })
  const reach = 1.2, hang = 0.36
  put('bed', 'soft', sheet(96, 104, (u, v) => {
    const s = u * (reach + hang), edge = 2.36 + 0.34 * u + 0.09 * Math.sin(u * 7 + 1), z = lerp(bzA - 0.05, edge, v), c = crease(s * 1.25, z * 1.1, 3), over = ss(reach - 0.05, reach + 0.05, s)
    const roll = Math.exp(-(((v - 0.9) / 0.085) ** 2)) * (0.1 + 0.03 * Math.sin(u * 9)), puff = 0.045 + 0.075 * c * (1 - over) + 0.03 * noise(s * 3, z * 3), foot = ss(0.1, 0, v), endY = ss(1, 0.965, v), drop = Math.max(0, s - reach)
    return [b0 + 0.02 + Math.min(s, reach) + over * (0.05 + 0.045 * Math.sin(z * 13 + noise(z * 2, s * 3) * 5) * ss(0, 0.2, drop) + roll * 0.5), top - 0.01 + (puff * (1 - 0.7 * foot) + roll) * (1 - over) * endY + over * (0.05 - drop * (1 + 0.16 * Math.sin(z * 5.1))) - foot * 0.16, z - foot * 0.05 * (1 - over)]
  }, true), [0, 0, 0], { tone: 0.86, dir: [0.35, 0.3, 1] })
  // the turned-back lining
  put('bed', 'soft', sheet(70, 14, (u, v) => { const s = u * 1.19, e = 2.36 + 0.34 * ((s / (reach + hang)) * 1) + 0.09 * Math.sin((s / (reach + hang)) * 7 + 1); return [b0 + 0.02 + s, top + 0.145 - v * 0.04 + 0.03 * crease(s * 2, v * 0.5, 7) - ss(0.75, 1, v) * 0.09 - ss(0.12, 0, v) * 0.06, e - 0.16 - v * 0.27] }), [0, 0.012, 0], { tone: 0.55, dir: [0.2, 0, 1], cast: false })
  const pillow = (at, rot, w, d, t, s, tone) => { for (const k of [1, -1]) put('bed', 'soft', sheet(26, 20, (u, v) => { const a = u * 2 - 1, b = v * 2 - 1, h = Math.max(0, 1 - a ** 4) ** 0.55 * Math.max(0, 1 - b ** 4) ** 0.55, pin = 1 - 0.07 * (1 - Math.abs(b) ** 3), pin2 = 1 - 0.07 * (1 - Math.abs(a) ** 3); return [(a * pin * w) / 2, k * h * t * (0.78 + 0.32 * crease(a * 0.8 + s, b * 0.7, s)), (b * pin2 * d) / 2] }, k > 0), at, { rot, tone, dir: [1, 0.2, 0.5] }) }
  pillow([-2.24, 0.6, 2.98], [0.34, 0.12, 0.02], 0.62, 0.42, 0.095, 1, 0.98); pillow([-1.68, 0.585, 2.93], [0.24, -0.3, -0.05], 0.6, 0.42, 0.09, 4, 0.94)
  // night table: books, a glass, a lead
  put('bed', 'wood', box(0.36, 0.44, 0.34), [-2.4, 0.24, 0.95], { tone: 0.55 }); put('bed', 'wood', rbox(0.4, 0.024, 0.38, 0.006), [-2.4, 0.472, 0.95], { tone: 0.65, dir: [0, 0, 1] }); put('bed', 'wood', rbox(0.02, 0.16, 0.3, 0.005), [-2.215, 0.35, 0.95], { tone: 0.66 }); put('bed', 'metal', new THREE.SphereGeometry(0.014, 10, 8), [-2.198, 0.35, 0.95], { tone: 0.4 })
  lying('bed', [-2.45, 0.484, 0.92], [[0.15, 0.026, 0.21, 0.4, 0.2], [0.14, 0.02, 0.2, 0.85, -0.1]]); mug('bed', [-2.3, 0.484, 1.05], 0.7)

  // ---------- rug ----------
  const rx0 = -1.15, rx1 = 0.75, rz0 = -0.35, rz1 = 1.55, stripes = [0.04, 0.09, 0.12, 0.2, 0.24, 0.44, 0.48, 0.52, 0.56, 0.76, 0.8, 0.88, 0.91, 0.96, 1]
  let from = 0; stripes.forEach((to, i) => { put('room', 'soft', sheet(40, Math.max(2, Math.round((to - from) * 40)), (u, v) => { const x = lerp(rx0, rx1, u), z = lerp(rz0, rz1, lerp(from, to, v)); return [x + 0.02 * Math.sin(z * 4), 0.013 + 0.012 * noise(x * 3, z * 3) + 0.02 * Math.exp(-(((x - z * 0.4 + 0.1) / 0.05) ** 2)) * ss(0.7, 1.2, z), z] }, true), [0, 0, 0], { tone: i % 2 ? 0.3 : 0.85, dir: [0, 0, 1], cast: false }); from = to })
  for (let i = 0; i < 76; i++) for (const z of [rz0, rz1]) put('room', 'soft', box(0.008, 0.006, 0.055), [lerp(rx0, rx1, (i + 0.5) / 76) + 0.02 * Math.sin(z * 4), 0.008, z + Math.sign(z - 0.5) * 0.026], { rot: [0, (rnd(i + z) - 0.5) * 0.5, 0], tone: 0.85, cast: false })

  // ---------- back wall: door, hooks, coat, bag, shoes ----------
  const dx0 = 1.25, dx1 = 2.08, dh = 2.04, dm = (dx0 + dx1) / 2, bw = (x, y, z, w, h, d, o = {}) => put('back', 'wood', box(w, h, d), [x, y, Z1 - z - d / 2], { open: IN.back, tone: 0.84, ...o })
  bw(dx0 - 0.055, dh / 2 + 0.03, 0, 0.1, dh + 0.06, 0.035, { dir: [1, 0, 0] }); bw(dx1 + 0.055, dh / 2 + 0.03, 0, 0.1, dh + 0.06, 0.035, { dir: [1, 0, 0] }); bw(dm, dh + 0.06, 0, dx1 - dx0 + 0.26, 0.11, 0.042); bw(dm, dh / 2, 0, dx1 - dx0, dh, 0.012, { tone: 0.6 })
  for (const x of [dx0 + 0.05, dm, dx1 - 0.05]) bw(x, dh / 2, 0.012, 0.09, dh, 0.014, { tone: 0.76, dir: [1, 0, 0] }); for (const [y, h] of [[0.09, 0.18], [0.92, 0.13], [1.5, 0.09], [dh - 0.05, 0.1]]) bw(dm, y, 0.0125, dx1 - dx0 - 0.02, h, 0.0145, { tone: 0.76 })
  put('back', 'metal', new THREE.SphereGeometry(0.028, 18, 12), [dx0 + 0.055, 0.98, Z1 - 0.085], { tone: 0.6 }); put('back', 'metal', cyl(0.01, 0.024, 0.05, 14), [dx0 + 0.055, 0.98, Z1 - 0.05], { rot: [-Math.PI / 2, 0, 0], tone: 0.55 }); put('back', 'metal', rbox(0.09, 0.03, 0.02, 0.006), [dx0 + 0.07, 1.18, Z1 - 0.036], { tone: 0.6 })
  bw(1.02, 1.2, 0, 0.075, 0.115, 0.008, { tone: 0.95 }); bw(1.02, 1.2, 0.008, 0.014, 0.03, 0.01, { tone: 0.9 })
  // a rail with two coats, on the side wall so nothing hangs between him and the last scene's camera
  const hw = { rot: [0, Math.PI / 2, 0] }, hz = (z) => [2.4, 0, z]
  put('back', 'wood', box(0.92, 0.085, 0.022), [2.389, 1.72, 2.2], { ...hw, tone: 0.6, open: IN.right }); for (let i = 0; i < 4; i++) put('back', 'metal', tube([[-0.33 + i * 0.22, 1.74, -0.02], [-0.33 + i * 0.22, 1.7, -0.075], [-0.33 + i * 0.22, 1.75, -0.09]], 0.007, 8, 6), hz(2.2), { ...hw, tone: 0.35 })
  const hung = (z, y, len, r0, r1, tone, n, sd) => put('back', 'soft', sheet(72, 34, (u, v) => { const a = u * TAU, sh = ss(0, 0.13, v), r = lerp(0.03, r0, sh) + (r1 - r0) * v, f = Math.sin(a * n + noise(v * 3, sd) * 5 + sd) * 0.02 * ss(0.05, 0.5, v) + (crease(u * 3, v * 1.6, sd) - 0.4) * 0.022 * sh; return [Math.cos(a) * (r + f) * 1.25, y - v * len - 0.02 * Math.sin(a * 2 + sd) * ss(0.8, 1, v), -0.115 - Math.sin(a) * (r * 0.5 + f)] }), hz(z), { ...hw, tone, dir: [0.15, 1, 0.1] })
  hung(1.95, 1.76, 0.98, 0.15, 0.2, 0.4, 7, 2); hung(2.42, 1.76, 0.74, 0.14, 0.165, 0.82, 6, 5)
  for (const [z, s, tone, l, sd] of [[1.95, 1, 0.4, 0.62, 2], [1.95, -1, 0.4, 0.62, 3], [2.42, 1, 0.82, 0.58, 5], [2.42, -1, 0.82, 0.56, 6]]) put('back', 'soft', sheet(20, 26, (u, v) => { const a = u * TAU, r = lerp(0.062, 0.05, v) * (v > 0.94 ? 0.9 : 1) + (crease(u * 2 + sd, v * 2.6, sd) - 0.4) * 0.016; return [s * (0.17 + 0.05 * ss(0, 0.4, v)) + Math.cos(a) * r, 1.64 - v * l + 0.05 * Math.cos(a) * -s * (1 - v), -0.15 - 0.03 * v - Math.sin(a) * r] }), hz(z), { ...hw, tone, dir: [0, 1, 0.12] })
  // backpack on the floor
  const bp = [0.12, 0, 3.14]; put('back', 'soft', rbox(0.3, 0.42, 0.17, 0.07, 3), [bp[0], 0.21, bp[2]], { rot: [-0.13, 0.15, 0.02], tone: 0.38 }); put('back', 'soft', rbox(0.24, 0.2, 0.07, 0.03, 2), [bp[0] - 0.015, 0.15, bp[2] - 0.105], { rot: [-0.13, 0.15, 0.02], tone: 0.44 }); put('back', 'soft', tube([[bp[0] - 0.05, 0.41, bp[2] + 0.02], [bp[0] - 0.03, 0.48, bp[2] + 0.04], [bp[0] + 0.03, 0.48, bp[2] + 0.04], [bp[0] + 0.05, 0.41, bp[2] + 0.02]], 0.008, 14, 6), [0, 0, 0], { tone: 0.3 }); put('back', 'metal', box(0.2, 0.007, 0.006), [bp[0] - 0.02, 0.255, bp[2] - 0.133], { rot: [-0.13, 0.15, 0.02], tone: 0.85 })
  // shoes, kicked off
  const shoe = (at, ry, rz) => { const o = (e) => ({ rot: [0, ry, rz], ...e }); put('back', 'soft', sheet(26, 16, (u, v) => { const a = u * TAU, z = Math.sin(a), x = Math.cos(a), toe = z < 0 ? 1 : 0.8, h = 0.085 + 0.02 * ss(-0.2, 0.9, z), w = (1 - v) ** 0.45, open2 = ss(0.72, 1, v); return [x * 0.045 * toe * lerp(1, 0.62, v) * (v > 0.98 ? 0.9 : 1), 0.022 + h * Math.sin(v * 1.5708) * lerp(ss(-1.05, 0.15, z) * 0.75 + 0.42, 1, 0.2) - open2 * 0.012, z * 0.135 * lerp(1, 0.45, v ** 1.6) + v * 0.05 * (1 - w * 0.2)] }), at, o({ tone: 0.75, dir: [0, 0.4, 1] })); put('back', 'soft', rbox(0.092, 0.024, 0.275, 0.011, 2), [at[0], at[1] + 0.013, at[2]], o({ tone: 0.95 })) }
  shoe([0.62, 0, 3.05], 0.25, 0); shoe([0.79, 0.0, 3.12], -0.5, 0)
  // a cardboard box and a jumper on the floor by the bed
  put('back', 'paper', rbox(0.42, 0.3, 0.32, 0.006), [-0.72, 0.15, 3.17], { rot: [0, 0.08, 0], tone: 0.62 }); put('back', 'paper', box(0.42, 0.002, 0.07), [-0.72, 0.302, 3.17], { rot: [0, 0.08, 0], tone: 0.85, dir: [1, 0, 0] })
  for (const s of [-1, 1]) put('back', 'paper', box(0.42, 0.004, 0.16), [-0.72 + s * 0.012, 0.33, 3.17 + s * 0.21], { rot: [s * 0.55, 0.08, 0], tone: 0.6 })
  put('bed', 'soft', sheet(44, 34, (u, v) => { const a = u * TAU, r = v, R = 0.25 * (1 + 0.3 * Math.sin(a * 2 + 1) + 0.16 * Math.sin(a * 5)); return [-0.92 + Math.cos(a) * r * R, 0.012 + (1 - r ** 3) * (0.05 + 0.09 * crease(Math.cos(a) * r * 1.5, Math.sin(a) * r * 1.5, 11)), 1.95 + Math.sin(a) * r * R] }), [0, 0, 0], { tone: 0.72, dir: [1, 0.2, 0.4] })
  })
  // ceiling light, switched off
  yield; put('room', 'glass', lathe([[0, -0.1], [0.07, -0.094], [0.13, -0.066], [0.155, -0.03], [0.158, -0.014]], 32), [0.1, H, 0.85], { tone: 0.95, cast: false }); put('room', 'metal', cyl(0.17, 0.17, 0.016, 32), [0.1, H - 0.008, 0.85], { tone: 0.5, open: IN.up, cast: false })

  // ---------- lamp: an upright glowing cylinder with a dark cap and foot ----------
  put('desk', 'metal', lathe([[0, 0], [0.058, 0], [0.061, 0.004], [0.061, 0.036], [0.057, 0.04]], 36), LAMP_AT, { tone: 0.24, cast: false }); put('desk', 'metal', lathe([[0.057, 0.214], [0.061, 0.217], [0.061, 0.238], [0.057, 0.243], [0.02, 0.2445], [0, 0.2445]], 36), LAMP_AT, { tone: 0.24, cast: false }); put('desk', 'glass', cyl(0.0575, 0.0575, 0.178, 36), [LAMP_AT[0], LAMP_AT[1] + 0.127, LAMP_AT[2]], { tone: 0.92, cast: false })

  // ---------- the tower outside ----------
  yield; const shell = new THREE.Group(); yield; shell.visible = false; yield; shell.name = 'shell'; yield; mirrored(() => buildTower(put))

  // ---------- meshes ----------
  yield; const sway = { value: new THREE.Vector4() }
  yield; const zones = {}, knockables = [], art = drawings(), at = { plant: pot, chair: CHAIR, second: CLOCK, paneL: [WIN.x0 + groupW.paneL / 2, wy, -2.145], paneR: [WIN.x1 - groupW.paneR / 2, wy, -2.1] }, mats = {}
  yield; for (const b of B.bins.values()) {
    if (!zones[b.zone]) { const g = zones[b.zone] = new THREE.Group(); g.name = b.zone; if (at[b.zone]) g.position.set(...at[b.zone]); (b.zone.startsWith('tower') ? shell : group).add(g) }
    const tower = b.zone.startsWith('tower'), key = (at[b.zone] ? b.zone : tower ? 'tower' : 'room') + b.art + (b.zone === 'towerlit'), mat = mats[key] ||= ink(at[b.zone] || [0, 0, 0], b.art ? { map: art } : b.zone === 'towerlit' ? { glow: 0.62 } : b.zone === 'plant' ? { vertexHead: HEAD_V + 'uniform vec4 uSway;', vertexBody: BODY_V + SWAY, uniforms: { uAt: { value: V(pot) }, uNight: night, uSway: sway } } : {}, tower ? nightOut : night)
    yield; const mesh = new THREE.Mesh(B.bake(b), mat); mesh.name = `${b.zone}-${b.kind}`; mesh.receiveShadow = true; mesh.castShadow = !!at[b.zone] && b.zone !== 'second'; mesh.userData.kind = b.kind; mesh.userData.name = b.zone; zones[b.zone].add(mesh); if (!tower) { knockables.push(mesh); quickRaycast(mesh, b.kind === 'wood' && (b.zone === 'wall' || b.zone === 'room') ? inside : null) }
  }
  yield; group.add(shell)

  // Everything still goes into the depth first, with nothing drawn, so that no hidden wall, book or street is ever inked. It runs before the city's own first pass: most of the city is behind the wall round the window.
  const firstM = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }), firstly = (g, zone) => { const m = new THREE.Mesh(g, firstM); m.renderOrder = -3; m.name = 'first'; m.raycast = () => {}; zone.add(m); return m }
  yield; for (const z in zones) if (!z.startsWith('tower') && z !== 'plant' && z !== 'second') for (const m of [...zones[z].children]) {
    const src = m.geometry, I = src.index.array, T = src.attributes.aTone.array, keep = []; for (let i = 0; i < I.length; i += 3) if (T[I[i]] >= 0) keep.push(I[i], I[i + 1], I[i + 2]) // walls are cut to size by their shader, so they follow by hand
    if (keep.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', src.attributes.position); g.setIndex(keep); firstly(g, zones[z]) }
  }
  yield; { const sides = (list) => { const p = [], ix = []; for (const q of list) { const k = p.length / 3; for (const v of q) p.push(...v); ix.push(k, k + 1, k + 2, k, k + 2, k + 3) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g }, rect = (x0, x1, y0, y1) => [[x0, y0, Z0], [x1, y0, Z0], [x1, y1, Z0], [x0, y1, Z0]]
    firstly(sides([rect(X0, X1, 0, WIN.y0), rect(X0, X1, WIN.y1, H), rect(X0, WIN.x0, WIN.y0, WIN.y1), rect(WIN.x1, X1, WIN.y0, WIN.y1)]), zones.wall)
    firstly(sides([[[X0, 0, Z1], [X1, 0, Z1], [X1, 0, Z0], [X0, 0, Z0]], [[X0, 0, Z1], [X0, 0, Z0], [X0, H, Z0], [X0, H, Z1]], [[X1, 0, Z0], [X1, 0, Z1], [X1, H, Z1], [X1, H, Z0]]]), zones.room) }

  // ---------- things that answer when you touch them ----------
  const item = (m, name, kind) => { Object.assign(m.userData, { kind, name }); m.castShadow = m.receiveShadow = true; knockables.push(m); group.add(m); return m }
  yield; const football = item(new THREE.Mesh(new THREE.IcosahedronGeometry(BALL_R, 12), footballMaterial()), 'ball', 'soft'), BALL_HOME = [0.64, BALL_R, -1.28]
  yield; quickRaycast(football)
  yield; const books = reads.map((b, i) => {
    const cover = coverTexture(b, i), m = item(new THREE.Mesh(rbox(0.165, 0.235, 0.026, 0.003), inkMaterial({ tone: i % 2 ? 0.9 : 0.25 })), 'book', 'paper'), front = new THREE.Mesh(new THREE.PlaneGeometry(0.163, 0.233), inkMaterial({ tone: 1, map: cover, emissiveMap: cover })); front.position.z = 0.0136; front.receiveShadow = true; front.raycast = () => {}; m.add(front)
    m.userData.book = i; m.userData.home = V([-2.2, READ_Y + 0.119, 0.02 - i * 0.194]); m.userData.out = m.userData.near = 0; return m
  })
  yield; for (const z of ['paneL', 'paneR']) zones[z].children.forEach((m) => { m.userData.window = true })

  // Shadows come from extra meshes with every still thing in them, cut into a few boxes of space so that a light only draws the ones it is looking at. They are on layer 3, which only the lights see.
  // The walls in it stand a little outside the real ones, so they stop the moon without speckling the plaster.
  const still = B.shade.i.length; { const quad = (a, b, c, d) => { const k = B.shade.p.length / 3; B.shade.p.push(...a, ...b, ...c, ...d); B.shade.i.push(k, k + 1, k + 2, k, k + 2, k + 3) }, o = 0.09, z = Z0 - 0.06, L = X0 - o, R = X1 + o, T = H + o
    quad([L, -o, z], [WIN.x0, -o, z], [WIN.x0, T, z], [L, T, z]); quad([WIN.x1, -o, z], [R, -o, z], [R, T, z], [WIN.x1, T, z]); quad([WIN.x0, -o, z], [WIN.x1, -o, z], [WIN.x1, WIN.y0, z], [WIN.x0, WIN.y0, z]); quad([WIN.x0, WIN.y1, z], [WIN.x1, WIN.y1, z], [WIN.x1, T, z], [WIN.x0, T, z])
    quad([L, T, z], [R, T, z], [R, T, Z1], [L, T, Z1]); quad([L, -o, z], [L, T, z], [L, T, Z1], [L, -o, Z1]); quad([R, -o, z], [R, T, z], [R, T, Z1], [R, -o, Z1]); quad([L, -o, z], [R, -o, z], [R, -o, Z1], [L, -o, Z1]) }
  yield; { const P = new THREE.BufferAttribute(new Float32Array(B.shade.p), 3), I = B.shade.i, cells = new Map(), mat = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide, colorWrite: false, depthWrite: false }), box3 = new THREE.Box3(), at = new THREE.Vector3()
    for (let i = 0; i < I.length; i += 3) { const mid = (k) => (P.array[I[i] * 3 + k] + P.array[I[i + 1] * 3 + k] + P.array[I[i + 2] * 3 + k]) / 3, key = i >= still ? 'walls' : [0, 1, 2].map((k) => Math.floor(mid(k) / 0.95)).join(); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(I[i], I[i + 1], I[i + 2]) }
    for (const [key, list] of cells) { const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setIndex(list); box3.makeEmpty(); for (const i of list) box3.expandByPoint(at.fromBufferAttribute(P, i)); g.boundingSphere = box3.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, mat); m.name = 'shadows'; m.castShadow = true; m.layers.set(3); m.raycast = () => {}; m.frustumCulled = key !== 'walls'; group.add(m) } }

  // Layers are switched as well as visibility, because a Raycaster ignores `visible`.
  yield; const show = (o, on) => { o.visible = on; o.traverse((m) => { m.layers.mask = on ? 1 : 0 }) }
  // window glass
  for (const [z, seed] of [['paneL', 4], ['paneR', 35]]) { const w = paneW[z] - 0.11, h = wh - 0.11, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: glassTexture(seed, Math.round((720 * w) / h), z === 'paneL' ? 1 : 0.5), color: 0x9a9da0, opacity: 0.55, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })); m.position.x = paneOff[z]; m.renderOrder = 3; m.name = 'window glass'; Object.assign(m.userData, { kind: 'glass', window: true, name: 'window' }); zones[z].add(m); knockables.push(m) }
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(pc.w - 0.044, pc.h - 0.097), new THREE.MeshBasicMaterial({ map: glassTexture(90, 780, 0), color: 0x9a9da0, opacity: 0.4, transparent: true, depthWrite: false })); m.position.set(...P3(0, 0.0265, pc.d / 2 + 0.002)); m.renderOrder = 3; m.name = 'computer glass'; Object.assign(m.userData, { kind: 'glass', name: 'computer' }); group.add(m); knockables.push(m) }
  function slide(k) { zones.paneL.position.x = at.paneL[0] - (groupW.paneL + 0.03) * k; zones.paneR.position.x = at.paneR[0] + (groupW.paneR + 0.03) * k; for (const z of ['paneL', 'paneR']) if (zones[z].visible !== k < 0.995) show(zones[z], k < 0.995) }

  // ---------- light ----------
  const quiet = (l, map, bias, nb) => { l.castShadow = true; l.shadow.mapSize.set(map, map); l.shadow.bias = bias; l.shadow.normalBias = nb; l.shadow.radius = 1.5; l.shadow.needsUpdate = true }
  const moon = new THREE.DirectionalLight(0xf2f5fb, 4.2), md = V([-1, -0.68, 1]).normalize(), mc = V([0.1, 1, 0.4]); moon.position.copy(mc).addScaledVector(md, -9); moon.target.position.copy(mc); quiet(moon, 1024, -0.0008, 0.012); Object.assign(moon.shadow.camera, { left: -4.4, right: 4.4, top: 4, bottom: -4, near: 1, far: 17 }); moon.shadow.radius = 1; moon.name = 'moon'; group.add(moon, moon.target)
  // A directional light would reach the whole city, so the moon goes out while the tower is showing and comes back with the room.
  { let out = shell.visible, inIt = moon.intensity; Object.defineProperty(shell, 'visible', { get: () => out, set(v) { if (v === out) return; out = v; if (v) { inIt = moon.intensity; moon.intensity = 0 } else moon.intensity = inIt } }) }

  const bulbAt = [LAMP_AT[0], LAMP_AT[1] + 0.127, LAMP_AT[2]], bulbLight = new THREE.PointLight(LAMP, 0, 14, 1.25); bulbLight.position.set(...bulbAt); quiet(bulbLight, 512, -0.0004, 0.012); bulbLight.shadow.camera.near = 0.07; bulbLight.shadow.camera.far = 8; bulbLight.name = 'lamp'
  // What the wall behind the lamp sends back into the room.
  const bounce = new THREE.PointLight(LAMP, 0, 14, 0.9); bounce.position.set(-0.3, 1.8, 0.6); bounce.name = 'lamp bounce'
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.0582, 0.0582, 0.176, 36, 1, true), new THREE.MeshBasicMaterial({ color: 0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); core.position.set(...bulbAt); core.renderOrder = 2; core.name = 'lamp'; Object.assign(core.userData, { kind: 'glass', name: 'lamp' }); knockables.push(core)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); halo.position.set(...bulbAt); halo.scale.setScalar(0.85); halo.raycast = () => {}; halo.name = 'lamp glow'
  // Drawn a little nearer than the lamp, or the desk would cut the glow off in a straight line.
  const hp = new THREE.Vector3(), cp = new THREE.Vector3(); halo.onBeforeRender = (r, s, cam) => { hp.setFromMatrixPosition(halo.matrixWorld); cp.setFromMatrixPosition(cam.matrixWorld).sub(hp); halo.matrixWorld.setPosition(hp.addScaledVector(cp, Math.min(0.5, 0.32 / cp.length()))) }
  group.add(bulbLight, bounce, core, halo)
  const lamp = { light: bulbLight, bounce, k: 0, set(k) { k = clamp(k, 0, 1.5); lamp.k = k; bulbLight.intensity = 3.2 * k; bounce.intensity = 4 * k; core.material.color.setRGB(1.1 * k, 0.72 * k, 0.4 * k); halo.material.opacity = Math.min(1, 0.7 * k); halo.visible = k > 0.001 } }

  const flashLight = new THREE.PointLight(0xffffff, 0, 0, 0.75); flashLight.position.set(1.3, 2.32, 1.5); quiet(flashLight, 1024, -0.0002, 0.02); flashLight.shadow.camera.near = 0.08; flashLight.shadow.camera.far = 9; flashLight.name = 'flash'; group.add(flashLight)
  const flash = (k) => { k = clamp(k); flashLight.intensity = 8 * k }

  // ---------- screens ----------
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return [c.getContext('2d'), t] }, SW = 1280, SH = 722, [pen, tex] = canvas(SW, SH), [lapPen, lapTex] = canvas(640, 400)
  // What happens in the glass itself: the rings of up to six knocks and the light that waits behind it. Both sides of the glass share these numbers, so nothing is made or uploaded while it runs.
  const RINGS = 6, uRing = { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -99, 0)) }, uWarm = { value: new Float32Array(RINGS) }, uGlow = { value: V([0, 0, 0]) }, uNow = { value: 0 }; let nextRing = 0
  const live = (m, back) => { m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRing, uWarm, uGlow, uNow }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = position.xy;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec4 uRing[${RINGS}]; uniform float uWarm[${RINGS}], uNow; uniform vec3 uGlow; varying vec2 vOn;`).replace('#include <map_fragment>', `
      vec3 extra = vec3(0.); vec2 bend = vec2(0.);
      for (int i = 0; i < ${RINGS}; i++) {
        float a = uNow - uRing[i].z; if (a < 0. || a > 1.7) continue;
        vec2 to = vOn - uRing[i].xy; float d = length(to), r = .7 * (1. - exp(-2.1 * a)) + .012, w = .0045 + .009 * a, k = uRing[i].w * exp(-2.1 * a) * smoothstep(1.7, 1.2, a), v = 0.;
        for (int j = 0; j < 3; j++) { float e = (d - r + float(j) * (.03 + .03 * a)) / w; v += exp(-e * e) * (1. - .33 * float(j)) * step(float(j) * (.03 + .03 * a), r); }
        bend += to / max(d, 1e-3) * v * k * .022; vec3 c = mix(vec3(.92, .95, 1.), vec3(1., .74, .44), uWarm[i]);
        extra += c * k * (v * .95 + 1.6 * exp(-d * d / .0012) * exp(-7. * a) + .16 * smoothstep(r, r * .3, d) * exp(-3. * a))${back ? ' * .6' : ''};
      }
      ${back ? '' : 'float g = dot(vOn - uGlow.xy, vOn - uGlow.xy); extra += uGlow.z * (vec3(1.5, 1.3, 1.02) * exp(-g / .00028) + vec3(1., .6, .28) * (.75 * exp(-g / .0022) + .3 * exp(-g / .013)) + vec3(.9, .45, .18) * .13 * exp(-g / .07));'}
      vec4 sampledDiffuseColor = texture2D(map, vMapUv + bend / vec2(${S.w.toFixed(3)}, ${S.h.toFixed(3)})); diffuseColor *= sampledDiffuseColor;`).replace('#include <opaque_fragment>', 'outgoingLight += extra;\n#include <opaque_fragment>')
  }; m.customProgramCacheKey = () => 'his screen ' + back; return m }
  const show2 = (o, name) => { o.name = name; Object.assign(o.userData, { kind: 'glass', name, screen: true }); group.add(o); knockables.push(o); return o }
  const glass = show2(new THREE.Mesh(new THREE.PlaneGeometry(S.w, S.h), live(new THREE.MeshBasicMaterial({ map: tex, color: 0 }), false)), 'screen'); glass.position.set(S.x, S.y, S.z + 0.0005)
  const lapGlass = show2(new THREE.Mesh(new THREE.PlaneGeometry(lap.w - 0.012, lap.h - 0.014), new THREE.MeshBasicMaterial({ map: lapTex, color: 0 })), 'laptop'); lapGlass.position.set(...onLid(0, lap.h / 2 + 0.002, 0.0002)); lapGlass.quaternion.copy(lidQ)
  drawHole(lapPen, 0, 0, 640, 400); lapPen.fillStyle = '#b9bcbf'; lapPen.fillRect(0, 0, 640, 13); lapPen.fillStyle = '#2a2c2e'; lapPen.fillRect(0, 13, 640, 20); lapTex.needsUpdate = true
  // The same picture seen from inside the monitor. Invisible until ghost(k), but it can be knocked on while the wall is hidden.
  const ghost = show2(new THREE.Mesh(new THREE.PlaneGeometry(S.w, S.h), live(new THREE.MeshBasicMaterial({ map: tex, color: 0, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, transparent: true, depthWrite: false, side: THREE.BackSide }), true)), 'screen'); ghost.position.set(S.x, S.y, S.z + 0.002); ghost.renderOrder = 4
  const spill = new THREE.SpotLight(0xf3f6fa, 0, 14, 1.32, 1, 1.5); spill.position.set(S.x, S.y - 0.05, S.z + 0.03); spill.target.position.set(S.x, S.y - 0.17, 0); spill.name = 'screen light'; group.add(spill, spill.target)
  const FONT = 'ui-monospace, Menlo, Consolas, monospace', clear = () => { pen.setTransform(1, 0, 0, 1, 0, 0); pen.fillStyle = '#0c0d0e'; pen.fillRect(0, 0, SW, SH) }
  // His usual screen: file list, code, a side panel and a terminal on the left two thirds, the black hole on the right.
  function editor() {
    const x = pen, bar = (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(a, b, w, h) }; clear(); drawHole(x, 858, 26, SW - 858, SH - 26); bar(0, 0, SW, 22, '#b9bcbf'); bar(846, 0, 12, SH, '#8d9093'); bar(0, 22, 846, 30, '#1c1e20'); bar(150, 22, 190, 30, '#0c0d0e'); bar(0, 52, 150, SH - 52, '#151719'); bar(640, 52, 206, SH - 52, '#131517'); bar(150, 560, 490, 3, '#33373a')
    for (let i = 0; i < 24; i++) bar(16 + (i % 5 ? 14 : 0), 74 + i * 25, 40 + rnd(i + 2) * 66, 8, i === 6 ? '#c9cccf' : '#5d6266'); for (let i = 0; i < 22; i++) if (rnd(i + 70) > 0.2) bar(656, 78 + i * 28, 50 + rnd(i + 40) * 120, 8, rnd(i + 9) > 0.6 ? '#a9adb0' : '#5d6266'); for (let i = 0; i < 5; i++) bar(172, 586 + i * 26, 90 + rnd(i + 20) * 330, 9, i === 4 ? '#c9cccf' : '#6d7276')
    x.font = `600 25px ${FONT}`; x.textBaseline = 'middle'; x.textAlign = 'left'; WORDS.forEach((l, i) => { bar(162, 116 + i * 45, 12, 5, '#4d5256'); x.fillStyle = '#d9dcdf'; x.fillText(l, 190, 119 + i * 45) }); bar(190, 119 + WORDS.length * 45 - 14, 14, 28, '#d9dcdf')
  }
  let last
  const screen = {
    light: spill, k: 0, at: S,
    /** Brightness 0 to 1. The laptop follows unless given its own. */
    set(k, laptop = k) { k = clamp(k); laptop = clamp(laptop); screen.k = k; glass.material.color.setScalar(k); lapGlass.material.color.setScalar(laptop); spill.intensity = 1.2 * k + 0.5 * laptop },
    /** How strongly the writing shows from behind, over the view of him. */
    ghost(k) { ghost.material.color.setScalar(clamp(k)) },
    /** lines, with { mirror: flip left to right, size: letter height in canvas pixels of 722, align: 'left' or 'center' }. No lines: his code editor again. */
    write(lines, { mirror = false, size = 64, align = 'left' } = {}) {
      const id = JSON.stringify([lines, mirror, size, align]); if (id === last) return; last = id; if (!lines) editor(); else { clear(); if (mirror) pen.setTransform(-1, 0, 0, 1, SW, 0); pen.font = `500 ${size}px ${FONT}`; pen.textBaseline = 'middle'; pen.textAlign = align; pen.fillStyle = '#d9dcdf'; lines.forEach((l, i) => pen.fillText(l, align === 'center' ? SW / 2 : 96, SH / 2 + (i - (lines.length - 1) / 2) * size * 1.62)) }
      tex.needsUpdate = true
    },
    /** A knock on the glass at x, y (room coordinates, the same as his hand's or the light's): rings run out from there and the picture bends under them. The time is clock(t)'s. It needs neither set() nor ghost(), so it shows on a dark screen too. */
    ripple(x, y, power = 1, warm = false) { uRing.value[nextRing].set(x - S.x, y - S.y, uNow.value, power); uWarm.value[nextRing] = +warm; nextRing = (nextRing + 1) % RINGS },
    /** The visitor's light just behind the glass at x, y, as he sees it. k 0..1 and a little over. */
    glow(x, y, k) { uGlow.value.set(x - S.x, y - S.y, k) },
    /** Letter by letter: how much of `text` is there, k 0..1, with a block after the last letter. Letters never move. Returns how many letters there are, so the caller can sound a key for each. */
    type(text, k, { size = 130, mirror = false } = {}) {
      const n = Math.round(text.length * clamp(k)), id = `${text} ${n} ${size} ${mirror}`; if (id === last) return n; last = id; clear(); if (mirror) pen.setTransform(-1, 0, 0, 1, SW, 0)
      pen.font = `500 ${size}px ${FONT}`; pen.textBaseline = 'middle'; pen.textAlign = 'left'; pen.fillStyle = '#e6e8ea'; const w = pen.measureText(text).width, one = w / text.length, x0 = (SW - w - one * 0.7) / 2; pen.fillText(text.slice(0, n), x0, SH / 2); pen.fillRect(x0 + one * (n + 0.12), SH / 2 - size * 0.42, one * 0.62, size * 0.8); tex.needsUpdate = true; return n
    },
    calm() { for (const r of uRing.value) r.z = -99; uGlow.value.z = 0 },
  }

  // ---------- looking out from inside the monitor ----------
  const hole = new THREE.Shape(); hole.moveTo(-9, -8).lineTo(9, -8).lineTo(9, 8).lineTo(-9, 8).closePath(); { const p = new THREE.Path(), a = S.w / 2, b = S.h / 2, r = 0.012; p.moveTo(-a + r, -b).lineTo(a - r, -b).quadraticCurveTo(a, -b, a, -b + r).lineTo(a, b - r).quadraticCurveTo(a, b, a - r, b).lineTo(-a + r, b).quadraticCurveTo(-a, b, -a, b - r).lineTo(-a, -b + r).quadraticCurveTo(-a, -b, -a + r, -b); hole.holes.push(p) }
  const surround = new THREE.Mesh(new THREE.ShapeGeometry(hole, 6), new THREE.MeshBasicMaterial({ color: 0, side: THREE.BackSide })); surround.position.set(S.x, S.y, S.z + 0.004); surround.name = 'surround'; group.add(surround)
  let hidden, open = 0
  function hideWall(k) { const h = k >= 0.5; if (h === hidden) return; hidden = h; for (const o of [zones.wall, zones.paneL, zones.paneR, zones.mon, zones.laptop, zones.second, glass, lapGlass]) show(o, !h); show(surround, h); show(ghost, h); if (!h) slide(open) }

  // ---------- clock ----------
  function clock(t) { uNow.value = t; const s = Math.floor(t), f = t - s, kick = f < 0.09 ? 1 + 0.35 * Math.sin((f / 0.09) * Math.PI) : 1; zones.second.rotation.z = (-(s - 1 + kick) / 60) * TAU }

  // ---------- life ----------
  const ball = { p: V(BALL_HOME), v: V([0, 0, 0]), r: BALL_R, held: null }, axis = V([0, 0, 0]), dq = new THREE.Quaternion(), was = V([0, 0, 0]), off = new THREE.Vector3(), lean = { x: 0, z: 0, vx: 0, vz: 0, shiver: 0 }, face = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), show3 = new THREE.Quaternion(), spot3 = new THREE.Vector3(); let seenLight = false, wind = 0
  /** Moves the ball, the plant and the books. you: the light, in room coordinates. feet: where his feet are, so he can kick the ball. Returns what made a noise. */
  function life(dt, t, you, { feet = [], book = -1, open: opened = -1, eye = null, pull = 0 } = {}) {
    const noise = {}; dt = Math.min(dt, 0.05)
    // plant
    off.set(you.x - pot[0], you.y - 0.6, you.z - pot[2]); const near = ss(0.75, 0.2, off.length()), sp = seenLight ? Math.min(6, was.distanceTo(you) / Math.max(dt, 1e-3)) : 0, rx = seenLight ? (you.x - was.x) / Math.max(dt, 1e-3) : 0, rz = seenLight ? (you.z - was.z) / Math.max(dt, 1e-3) : 0; was.copy(you); seenLight = true
    lean.vx += (clamp(rx, -5, 5) * near * 2.4 - lean.x * 46 - lean.vx * 4.2) * dt; lean.vz += (clamp(rz, -5, 5) * near * 2.4 - lean.z * 46 - lean.vz * 4.2) * dt; lean.x += lean.vx * dt; lean.z += lean.vz * dt
    if (pull > 0) { lean.vx += pull * 9 * dt; lean.vz -= pull * 6 * dt; lean.shiver = Math.max(lean.shiver, pull * 0.45); if (!ball.held) { const px = 1.2 - ball.p.x, pz = -1.62 - ball.p.z, l = Math.hypot(px, pz); if (l > 0.12) { ball.v.x += (px / l) * pull * 1.5 * dt; ball.v.z += (pz / l) * pull * 1.5 * dt } } } // something outside draws everything to the window
    const stir = near * Math.min(1, sp / 1.6); if (stir > 0.3 && lean.shiver < 0.25) noise.rustle = stir; lean.shiver = Math.max(lean.shiver * Math.exp(-dt * 1.9), stir); wind += dt * (1.1 + lean.shiver * 17)
    sway.value.set(clamp(lean.x, -0.35, 0.35) + Math.sin(t * 0.7) * 0.012, clamp(lean.z, -0.35, 0.35) + Math.sin(t * 0.53 + 2) * 0.01, 0.012 + lean.shiver * 0.055, wind)
    // ball
    const b = ball, hit = (nx, nz, deep, vx = 0, vz = 0, bounce = 0.55) => { b.p.x += nx * deep; b.p.z += nz * deep; const k = (b.v.x - vx) * nx + (b.v.z - vz) * nz; if (k < 0) { b.v.x -= k * nx * (1 + bounce); b.v.z -= k * nz * (1 + bounce); if (k < -0.25) noise.bump = Math.max(noise.bump || 0, clamp(-k / 4)); return true } }
    const old = off.copy(b.p).clone(); if (b.held) { b.v.x = (b.held.x - b.p.x) * 14; b.v.z = (b.held.z - b.p.z) * 14; b.v.y = (b.held.y - b.p.y) * 14; if (b.v.length() > 7) b.v.setLength(7) } else { b.v.y -= 9.8 * dt; const drag = Math.exp(-dt * (b.p.y < b.r + 0.004 ? 0.75 : 0.1)); b.v.x *= drag; b.v.z *= drag; if (b.p.y < b.r + 0.004 && !pull && Math.hypot(b.v.x, b.v.z) < 0.03) b.v.x = b.v.z = 0 }
    b.p.addScaledVector(b.v, dt); if (b.p.y < b.r) { b.p.y = b.r; if (b.v.y < -0.5) { noise.bump = Math.max(noise.bump || 0, clamp(-b.v.y / 5)); b.v.y *= -0.58 } else b.v.y = 0 }
    if (b.p.x < X0 + b.r) hit(1, 0, X0 + b.r - b.p.x); if (b.p.x > X1 - b.r) hit(-1, 0, b.p.x - X1 + b.r); if (b.p.z < Z0 + b.r) hit(0, 1, Z0 + b.r - b.p.z); if (b.p.z > Z1 - b.r) hit(0, -1, b.p.z - Z1 + b.r); if (b.p.y > H - b.r) { b.p.y = H - b.r; b.v.y = -Math.abs(b.v.y) * 0.5 }
    const round = (x, z, r, vx, vz) => { const dx = b.p.x - x, dz = b.p.z - z, d = Math.hypot(dx, dz) || 1e-4; return d < r + b.r && hit(dx / d, dz / d, r + b.r - d, vx, vz) }
    if (b.p.y < 0.75) { if (round(pot[0], pot[2], 0.14)) { lean.vx += b.v.x * -0.7; lean.vz += b.v.z * -0.7; lean.shiver = Math.max(lean.shiver, 0.7); noise.rustle = 0.7 } if (b.p.y < 0.5) round(zones.chair.position.x, zones.chair.position.z, 0.27) }
    for (const f of feet) if (f.y < 0.4 && b.p.y < 0.35) round(f.x, f.z, 0.075, f.vx || 0, f.vz || 0)
    for (const [x0, x1, z0, z1, top] of [[-2.4, -2.1, -0.97, 0.37, 2.1], [0.6, 2.34, -2.2, -1.735, 0.7], [1.3, 2.56, 1.2, 3.35, 0.6], [2.2, 2.6, 0.75, 1.15, 0.5], [-2.0, -1.86, -1.93, -1.25, 0.7], [-0.44, -0.3, -1.93, -1.25, 0.7]]) if (b.p.y < top && b.p.x > x0 - b.r && b.p.x < x1 + b.r && b.p.z > z0 - b.r && b.p.z < z1 + b.r) { const d = [[b.p.x - x0 + b.r, -1, 0], [x1 + b.r - b.p.x, 1, 0], [b.p.z - z0 + b.r, 0, -1], [z1 + b.r - b.p.z, 0, 1]].sort((p, q) => p[0] - q[0])[0]; hit(d[1], d[2], d[0]) }
    old.sub(b.p).negate(); const roll = Math.hypot(old.x, old.z); if (roll > 1e-6) football.quaternion.premultiply(dq.setFromAxisAngle(axis.set(old.z / roll, 0, -old.x / roll), roll / b.r)); football.position.copy(b.p)
    // books
    for (const m of books) {
      const u = m.userData, k = 1 - Math.exp(-dt * 7); u.near += ((book === u.book ? 1 : 0) - u.near) * k; u.out += ((opened === u.book ? 1 : 0) - u.out) * (1 - Math.exp(-dt * 4.5)); m.position.copy(u.home); m.position.x += 0.07 * u.near * (1 - u.out); m.quaternion.setFromEuler(new THREE.Euler(-0.09 * (1 - u.near), Math.PI / 2 - 0.1 * u.near, 0, 'YXZ'))
      m.children[0].material.emissiveIntensity = 0.12 + 0.75 * u.out
      if (eye && u.out > 0.001) { m.position.lerp(eye.p, u.out); m.quaternion.slerp(show3.copy(eye.q), u.out) }
    }
    return noise
  }
  const calmDown = () => { ball.p.set(...BALL_HOME); ball.v.set(0, 0, 0); ball.held = null; seenLight = false; lean.shiver = 0 }
  calmDown(); football.quaternion.setFromEuler(new THREE.Euler(0.5, 0.3, 0.2)); life(0.016, 0, V([0, 1, 1]))

  /**
   * Shadows are only drawn again when something that throws them has moved, one light at a time, and for lights that stay put only on the sides where it moved.
   * He is drawn on twos, twelve times a second, so most pictures need no shadow work at all. Call the result before every picture.
   */
  function shades(renderer, fig, lights) {
    // For his shadow every bunch of corners within a centimetre counts as one: the same outline from a sixth of the triangles.
    fig.root.traverse((m) => {
      if (!m.isSkinnedMesh || !m.geometry.index) return; const g = m.geometry, P = g.attributes.position, I = g.index.array, cell = new Map(), to = new Uint32Array(P.count), out = [], fine = g.index
      for (let i = 0; i < P.count; i++) { const k = (Math.round(P.getX(i) * 100) + 500) * 1048576 + (Math.round(P.getY(i) * 100) + 500) * 1024 + Math.round(P.getZ(i) * 100) + 500; let a = cell.get(k); if (a === undefined) cell.set(k, (a = i)); to[i] = a }
      for (let i = 0; i < I.length; i += 3) { const a = to[I[i]], b = to[I[i + 1]], c = to[I[i + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c) }
      const rough = new THREE.BufferAttribute(new Uint32Array(out), 1); m.onBeforeShadow = () => { g.index = rough }; m.onAfterShadow = () => { g.index = fine }
    })
    const bones = fig.skeleton.bones, vw = new THREE.Vector3(), ball_ = new THREE.Sphere(), m4 = new THREE.Matrix4(), nothing = { intersectsObject: () => false }, clear = renderer.clear; let now = 1
    const mover = (o, r) => ({ o, r, was: new Float32Array(8), n: 0 }), man = { was: new Float32Array(bones.length * 4 + 14), n: 0 }, movers = [mover(zones.chair, 0.75), mover(football, 0.13), mover(zones.paneL, 1.3), mover(zones.paneR, 1.3), ...books.map((b) => mover(b, 0.2))]
    const put = (m, i, v) => { if (Math.abs(m.was[i] - v) > 2e-4) { m.was[i] = v; m.n = now } }, put7 = (m, i, o) => { const p = o.position, q = o.quaternion; put(m, i, p.x); put(m, i + 1, p.y); put(m, i + 2, p.z); put(m, i + 3, q.x); put(m, i + 4, q.y); put(m, i + 5, q.z); put(m, i + 6, q.w) }
    const look = () => { for (const m of movers) { put7(m, 0, m.o); put(m, 7, m.o.visible ? 1 : 0) } let i = 0; for (const b of bones) { const q = b.quaternion; put(man, i++, q.x); put(man, i++, q.y); put(man, i++, q.z); put(man, i++, q.w) } put7(man, i, fig.root); put7(man, i + 7, bones[0]) }
    const near = (fr, m) => { if (m === man) { for (const b of bones) { ball_.center.setFromMatrixPosition(b.matrixWorld); ball_.radius = 0.3; if (fr.intersectsSphere(ball_)) return true } return false } ball_.center.copy(m.o.getWorldPosition(vw)); ball_.radius = m.r; return fr.intersectsSphere(ball_) }, all = [man, ...movers]
    const jobs = lights.map((l) => {
      const s = l.shadow, j = { l, at: 0, pos: new THREE.Vector3(1e9, 0, 0), fixed: l !== lights[0], face: 0, drawn: new Float64Array(6), had: Array.from({ length: 6 }, () => new Uint8Array(all.length)) }; s.autoUpdate = false; s.camera.layers.enable(3); if (!l.isPointLight) return j
      const cam = s.getCamera.bind(s), fru = s.getFrustum.bind(s), seen = { fr: null, intersectsObject(o) { return o.isSkinnedMesh ? near(this.fr, man) : this.fr.intersectsObject(o) } }, own = Array.from({ length: 6 }, () => null)
      s.getCamera = (f) => { j.face = f; j.skip = false
        if (j.fixed && own[f] && j.drawn[f]) { j.skip = true; for (let k = 0; k < all.length; k++) { const m = all[k]; if (m.n <= j.drawn[f]) continue; if (j.had[f][k] || near(own[f], m)) { j.skip = false; break } } }
        if (j.skip) renderer.clear = () => {}; return cam(f) }
      s.getFrustum = (f) => { renderer.clear = clear; const fr = fru(f); if (j.skip) return nothing; if (j.fixed && !own[f]) own[f] = fr.clone(); for (let k = 0; k < all.length; k++) j.had[f][k] = near(fr, all[k]) ? 1 : 0; j.drawn[f] = now; seen.fr = fr; return seen }
      return j
    })
    return () => {
      now++; if (!renderer.shadowMap.autoUpdate) return; look(); let pick = null, latest = man.n; for (const m of movers) latest = Math.max(latest, m.n)
      for (const j of jobs) {
        const l = j.l, s = l.shadow; s.needsUpdate = false; if (l.intensity <= 0.01) continue
        if (!s.map) { s.needsUpdate = true; j.at = now; j.pos.copy(l.getWorldPosition(vw)); continue }
        if (latest <= j.at && (j.fixed || j.pos.distanceToSquared(l.getWorldPosition(vw)) < 4e-7)) continue
        if (!pick || j.at < pick.at) pick = j
      }
      if (pick) { pick.l.shadow.needsUpdate = true; pick.at = now; pick.l.getWorldPosition(pick.pos) }
    }
  }

  const corners = [[WIN.x0, WIN.y0], [WIN.x1, WIN.y0], [WIN.x1, WIN.y1], [WIN.x0, WIN.y1]].map(([x, y]) => V([x, y, Z0])), inWorld = corners.map(() => V([0, 0, 0])), eyeIn = V([0, 0, 0])
  /** The window's corners in world space while the camera is in the room and the wall is there, otherwise null. */
  const opening = (camera) => { if (hidden || shell.visible || !group.visible) return null; group.worldToLocal(eyeIn.setFromMatrixPosition(camera.matrixWorld)); if (eyeIn.x < X0 || eyeIn.x > X1 || eyeIn.y < 0 || eyeIn.y > H || eyeIn.z < Z0 + 0.12 || eyeIn.z > Z1) return null; corners.forEach((c, i) => group.localToWorld(inWorld[i].copy(c))); return inWorld }
  const api = { life, calmDown, shades, opening, shake: (k = 1) => { lean.shiver = Math.max(lean.shiver, k); lean.vx += 0.9 * k; lean.vz += 0.5 * k }, ball, books, group, shell, knockables, lamp, screen, flash, moon, clock, hideWall, setWindow: (k) => { open = clamp(k); if (!hidden) slide(open) }, chair: zones.chair, night: night.value, flashLight }
  hidden = true; hideWall(0); api.setWindow(0); lamp.set(0); flash(0); clock(0); screen.write(); screen.set(0); screen.ghost(0)
  return api
}

function haloTexture() { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,232,196,.95)'); g.addColorStop(0.12, 'rgba(255,196,130,.55)'); g.addColorStop(0.45, 'rgba(255,150,70,.12)'); g.addColorStop(1, 'rgba(255,130,50,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c) }

/** The outside: the top corner of a brick tower, down to the street, with snow on its ledges and a water tank. Open at the back, where the room's own back wall is. */
function buildTower(put) {
  const Z = -2.25, L = -3.42, R = 11.52, zEnd = 9.6, bottom = -58, pitch = 3.1, wide = [-1.15, 4.05, 9.25], slim = [1.45, 6.65], T = 'tower', nc = { cast: false }, tone = 0.6
  const floors = []; for (let y = 0; y > bottom - 0.5; y -= pitch) floors.push(y)
  // one side of the building. P maps (along, up, out) to room coordinates.
  const side = (P, rotY, a0, a1, wins) => {
    const quad = (u0, u1, v0, v1, d = 0, t = tone, ry = 0) => put(T, 'wood', new THREE.PlaneGeometry(u1 - u0, v1 - v0), P((u0 + u1) / 2, (v0 + v1) / 2, d), { rot: [0, rotY + ry, 0], tone: t, dir: [0, 1, 0], ...nc })
    const bar = (u, v, w, h, d, out, t, kind = 'wood') => put(T, kind, box(w, h, d), P(u, v, out), { rot: [0, rotY, 0], tone: t, ...nc })
    floors.forEach((y, f) => {
      const row = wins(f), y0 = y + WIN.y0, y1 = y + WIN.y1; quad(a0, a1, y1, f ? y + pitch + WIN.y0 : 3.95); let a = a0
      for (const [c, w, kind] of row) {
        const l = c - w / 2, r = c + w / 2; quad(a, l, y0, y1); a = r
        if (kind === 'ours') { bar(c, y1 + 0.13, w + 0.3, 0.24, 0.06, 0.03, 0.8); bar(c, y0 - 0.07, w + 0.3, 0.14, 0.14, 0.07, 0.8); bar(c, y0 + 0.02, w + 0.24, 0.05, 0.12, 0.075, 1); continue }
        if (kind === 'blind') { quad(l, r, y0, y1, -0.08, 0.5); continue }
        // Side of the recess, dark glass, bars, lintel, sill, snow.
        const seed = f * 17 + c * 3.1 + rotY, lit = f > 0 && rnd(seed) > 0.86
        put(T, 'wood', box(w, y1 - y0, 0.2), P(c, (y0 + y1) / 2, -0.1), { rot: [0, rotY, 0], scale: [-1, 1, 1], tone: 0.5, ...nc })
        put(lit ? 'towerlit' : T, 'glass', new THREE.PlaneGeometry(w, y1 - y0), P(c, (y0 + y1) / 2, -0.19), { rot: [0, rotY, 0], tone: lit ? 0.9 : 0.1, ...nc })
        bar(c, y0 + (y1 - y0) * 0.5, w, 0.06, 0.04, -0.15, 0.85); bar(c, (y0 + y1) / 2, 0.05, y1 - y0, 0.04, -0.15, 0.85); for (const s of [-1, 1]) bar(c + s * (w / 2 - 0.03), (y0 + y1) / 2, 0.06, y1 - y0, 0.05, -0.15, 0.85)
        if (rnd(seed + 4) > 0.55) bar(c, y1 - (y1 - y0) * (0.12 + rnd(seed + 5) * 0.2), w - 0.1, (y1 - y0) * (0.24 + rnd(seed + 5) * 0.4), 0.02, -0.175, 0.62)
        bar(c, y1 + 0.13, w + 0.3, 0.24, 0.06, 0.03, 0.8); bar(c, y0 - 0.07, w + 0.3, 0.14, 0.14, 0.07, 0.8); bar(c, y0 + 0.02, w + 0.24, 0.05, 0.12, 0.075, 1)
        if (w > 1 && rnd(seed + 8) > 0.86) { const q = c - w * 0.24; bar(q, y0 + 0.2, 0.62, 0.4, 0.42, 0.14, 0.72, 'metal'); bar(q, y0 + 0.42, 0.62, 0.05, 0.42, 0.14, 1); for (let i = 0; i < 6; i++) bar(q, y0 + 0.07 + i * 0.05, 0.54, 0.014, 0.01, 0.355, 0.2, 'metal') }
      }
      quad(a, a1, y0, y1); if (f % 5 === 4) { bar((a0 + a1) / 2, y + 2.86, a1 - a0 + 0.2, 0.16, 0.2, 0.09, 0.78); bar((a0 + a1) / 2, y + 2.965, a1 - a0 + 0.2, 0.05, 0.18, 0.09, 1) }
    })
    quad(a0, a1, bottom, floors[floors.length - 1] + WIN.y0)
    // heavy cornice and parapet
    bar((a0 + a1) / 2, 2.98, a1 - a0 + 0.36, 0.14, 0.24, 0.1, 0.8); bar((a0 + a1) / 2, 3.12, a1 - a0 + 0.6, 0.16, 0.42, 0.18, 0.84); bar((a0 + a1) / 2, 3.24, a1 - a0 + 0.56, 0.07, 0.38, 0.18, 1); for (let u = a0 + 0.2; u < a1; u += 0.42) bar(u, 2.96, 0.14, 0.2, 0.2, 0.2, 0.7)
    bar((a0 + a1) / 2, 3.98, a1 - a0 + 0.1, 0.1, 0.36, -0.12, 0.82); bar((a0 + a1) / 2, 4.06, a1 - a0 + 0.06, 0.08, 0.32, -0.12, 1); put(T, 'wood', new THREE.PlaneGeometry(a1 - a0, 1), P((a0 + a1) / 2, 3.55, -0.24), { rot: [0, rotY + Math.PI, 0], tone: 0.5, ...nc })
  }
  side((u, v, o) => [u, v, Z - o], Math.PI, L, R, (f) => [[wide[0], 2.1, f ? 'win' : 'ours'], [slim[0], 0.8, f ? 'win' : 'blind'], [wide[1], 2.1, 'win'], [slim[1], 0.8, 'win'], [wide[2], 2.1, 'win']])
  side((u, v, o) => [L - o, v, u], -Math.PI / 2, Z, zEnd, (f) => [[1, 1.5, f ? 'win' : 'blind'], [4.4, 1.5, 'win'], [7.6, 1.5, 'win']]); side((u, v, o) => [R + o, v, u], Math.PI / 2, Z, zEnd, () => [[1, 1.5, 'win'], [4.4, 1.5, 'win'], [7.6, 1.5, 'win']])
  // roof, snowed in, with a stair house, pipes and a tank
  put(T, 'soft', sheet(60, 48, (u, v) => { const x = lerp(L + 0.2, R - 0.2, u), z = lerp(Z + 0.2, zEnd, v); return [x, 3.05 + 0.16 * noise(x * 0.8, z * 0.8) + 0.07 * noise(x * 2.4, z * 2.4) + 0.25 * Math.exp(-(z - Z) * 1.6) + 0.2 * Math.exp(-(x - L) * 1.6), z] }, true), [0, 0, 0], { tone: 1, dir: [0.4, 0, 1], ...nc })
  put(T, 'wood', box(2.6, 2.5, 3.2), [8.9, 4.3, 5.2], { tone: 0.55, ...nc }); put(T, 'wood', box(2.9, 0.14, 3.5), [8.9, 5.6, 5.2], { tone: 0.8, ...nc }); put(T, 'soft', rbox(2.8, 0.16, 3.4, 0.06, 2), [8.9, 5.73, 5.2], { tone: 1, ...nc }); put(T, 'metal', box(0.9, 1.9, 0.05), [8.4, 4.0, 3.58], { tone: 0.35, ...nc })
  for (const [x, z, h, r] of [[-1.6, 2.6, 1.0, 0.1], [-1.2, 2.9, 0.7, 0.07], [6.2, 0.6, 0.9, 0.12]]) { put(T, 'metal', cyl(r, r, h, 14), [x, 3.1 + h / 2, z], { tone: 0.5, ...nc }); put(T, 'metal', cyl(r * 0.5, r * 2, 0.14, 14), [x, 3.16 + h, z], { tone: 0.6, ...nc }) }
  const tk = [3.4, 3.1, 2.6], r = 1.35, lift = 2.3
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(T, 'metal', box(0.13, lift, 0.13), [tk[0] + sx * 0.95, tk[1] + lift / 2, tk[2] + sz * 0.95], { tone: 0.42, ...nc })
  for (const s of [-1, 1]) for (const k of [-1, 1]) { put(T, 'metal', rod([tk[0] - 0.95 * k, tk[1] + 0.2, tk[2] + s * 0.95], [tk[0] + 0.95 * k, tk[1] + lift - 0.1, tk[2] + s * 0.95], 0.03), [0, 0, 0], { tone: 0.42, ...nc }); put(T, 'metal', rod([tk[0] + s * 0.95, tk[1] + 0.2, tk[2] - 0.95 * k], [tk[0] + s * 0.95, tk[1] + lift - 0.1, tk[2] + 0.95 * k], 0.03), [0, 0, 0], { tone: 0.42, ...nc }) }
  for (let i = 0; i < 7; i++) put(T, 'wood', box(2.7, 0.12, 0.2), [tk[0], tk[1] + lift + 0.05, tk[2] - 1.2 + i * 0.4], { tone: 0.55, ...nc })
  put(T, 'wood', sheet(168, 2, (u, v) => { const a = u * TAU, s = u * 28, gap = Math.exp(-(((s - Math.floor(s) - 0.5) / 0.09) ** 2)), q = (r - 0.05 * v) * (1 - 0.03 * gap); return [Math.cos(a) * q, v * 2.7, Math.sin(a) * q] }, true), [tk[0], tk[1] + lift + 0.12, tk[2]], { tone: 0.6, dir: [1, 0, 0.4], ...nc }); for (let i = 0; i < 7; i++) put(T, 'metal', new THREE.TorusGeometry(r - i * 0.007, 0.022, 5, 48), [tk[0], tk[1] + lift + 0.3 + i ** 0.9 * 0.45, tk[2]], { rot: [Math.PI / 2, 0, 0], tone: 0.4, ...nc })
  put(T, 'soft', lathe([[r + 0.14, 0], [r + 0.16, 0.05], [r * 0.6, 0.52], [0.12, 0.98], [0, 1.02]], 40), [tk[0], tk[1] + lift + 2.8, tk[2]], { tone: 1, dir: [0, 1, 0], ...nc }); put(T, 'wood', cyl(r + 0.12, r + 0.12, 0.08, 40), [tk[0], tk[1] + lift + 2.78, tk[2]], { tone: 0.4, ...nc })
  put(T, 'metal', rod([tk[0] - r - 0.1, tk[1], tk[2] - 0.3], [tk[0] - r - 0.1, tk[1] + lift + 2.8, tk[2] - 0.3], 0.025), [0, 0, 0], { tone: 0.5, ...nc }); put(T, 'metal', cyl(0.1, 0.1, lift, 12), [tk[0], tk[1] + lift / 2, tk[2]], { tone: 0.5, ...nc })
  // fire escape down the middle windows
  floors.forEach((y, f) => {
    const c = wide[1], y0 = y + 0.42, w = 2.7, d = 0.95, o = { tone: 0.32, ...nc }, m = (g, at) => put(T, 'metal', g, at, o), zf = Z - d
    if (f > 17) return
    for (let i = 0; i < 6; i++) m(box(w, 0.03, 0.07), [c, y0, Z - 0.12 - i * 0.16]); m(box(w, 0.07, 0.03), [c, y0, zf]); for (const h of [0.5, 0.95]) { m(box(w, 0.03, 0.03), [c, y0 + h, zf]); for (const s of [-1, 1]) m(box(0.03, 0.03, d), [c + (s * w) / 2, y0 + h, Z - d / 2]) }
    for (let i = 0; i <= 9; i++) m(box(0.018, 0.95, 0.018), [c - w / 2 + (i / 9) * w, y0 + 0.475, zf]); for (const s of [-1, 1]) m(rod([c + (s * w) / 2, y0, zf + 0.05], [c + (s * w) / 2, y0 - 0.75, Z], 0.02, 5), [0, 0, 0])
    put(T, 'soft', box(w, 0.035, 0.3), [c, y0 + 0.03, zf + 0.17], { tone: 1, ...nc })
    if (f < 17) { const s = f % 2 ? 1 : -1; for (const q of [0.36, 0.78]) m(rod([c + s * 1.0, y0, Z - q], [c - s * 0.95, y0 - pitch, Z - q], 0.025, 5), [0, 0, 0]); for (let i = 1; i < 11; i++) m(box(0.2, 0.02, 0.42), [c + s * lerp(1, -0.95, i / 11), y0 - (pitch * i) / 11, Z - 0.57]) }
  })
}

// ---------- on its own ----------
export function demo({ scene, camera, renderer, params }) {
  const t0 = performance.now(), room = makeRoom(); console.info(`built in ${Math.round(performance.now() - t0)} ms`); scene.add(room.group, starPoints(1500, 900));
  const { view = 'open', light = 'dark' } = params, g = new THREE.Group(), m = inkMaterial({ tone: 0.62, dir: [0.1, 1, 0.1] }), part = (geo, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o }
  // a plain hooded figure, only to judge the picture
  part(new THREE.CapsuleGeometry(0.16, 0.34, 8, 20), 0, 0.3, -0.05, -0.16).scale.set(1.15, 1, 0.8); const hood = part(new THREE.SphereGeometry(0.135, 24, 18), 0, 0.74, -0.16); hood.scale.set(0.95, 1.12, 1.05); part(new THREE.TorusGeometry(0.1, 0.045, 10, 20), 0, 0.6, -0.1, 1.2)
  for (const s of [-1, 1]) { part(new THREE.CapsuleGeometry(0.055, 0.24, 6, 14), s * 0.215, 0.36, -0.12, 0.35, s * 0.12); part(new THREE.CapsuleGeometry(0.045, 0.24, 6, 14), s * 0.17, 0.245, -0.37, 1.45, s * -0.25); part(new THREE.CapsuleGeometry(0.075, 0.34, 6, 14), s * 0.1, 0.0, -0.22, 1.57); part(new THREE.CapsuleGeometry(0.055, 0.32, 6, 14), s * 0.1, -0.26, -0.46, 0.1) }
  for (const s of [-1, 1]) part(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 18), s * 0.14, 0.74, -0.15, 0, Math.PI / 2); part(new THREE.TorusGeometry(0.15, 0.014, 8, 28, Math.PI), 0, 0.75, -0.15).scale.set(0.96, 1.1, 1.6); g.position.set(-1.1, 0.52, -0.72); scene.add(g)
  if (view === 'open') { camera.position.set(0.15, 1.42, 1.75); camera.lookAt(-0.35, 1.08, -1.7) } else if (view === 'behind') { room.hideWall(1); camera.position.set(-1.1, 1.17, -2.35); camera.lookAt(-1.1, 1.17, 3) } else if (view === 'far') { camera.position.set(-0.2, 1.4, +(params.d || 60)); camera.lookAt(-0.2, 1.4, 0) } else if (view === 'top') { camera.position.set(0.1, 6.4, 5.4); camera.lookAt(0.1, 0.6, 0.6) } else { room.shell.visible = true; camera.position.set(2, 2, -14); camera.lookAt(-1, 1.6, 0); if (params.high) { camera.position.set(16, 12, -26); camera.lookAt(-3, -4, 2) } }
  if (params.cam) { const c = params.cam.split('_').map(Number); camera.position.set(c[0], c[1], c[2]); camera.lookAt(c[3], c[4], c[5]) }
  room.setWindow(+(params.window || 0)); if (params.say) room.screen.write(params.say.split('_'), { mirror: !!params.mirror, size: 80, align: 'center' }); room.screen.ghost(+(params.ghost || 0))
  if (light === 'flash') room.flash(1); if (light === 'lamp') { room.lamp.set(1); room.screen.set(0.75) } if (params.screen) room.screen.set(+params.screen); if (params.moon) room.moon.intensity *= +params.moon
  const you = visitorLight({ size: 0.4, power: 5, cast: true }); you.light.shadow.bias = -0.0003; you.light.shadow.normalBias = 0.02; if (light === 'visitor') scene.add(you)
  if (view === 'outside') { const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(7, 9, -6); scene.add(key) }
  renderer.info.autoReset = false
  return (t) => { renderer.info.reset(); room.clock(t); const a = params.still ? 0 : t * 0.5; you.position.set(-0.1 + Math.sin(a) * 0.5, 1.25 + Math.sin(a * 1.7) * 0.15, -0.5 + Math.cos(a) * 0.4) }
}
