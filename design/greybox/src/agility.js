// Agility Technologies, 2023 to 2025: the AI search he prototyped. He asks, a ripple runs over a wall of file drawers, one shoots open, and the one right page flies over to him with the private lines blacked out and the answer lit. Then the next question.
import * as THREE from 'three'
import { V, ink, box, flat, foam, pack } from './kit.js'
import { makeDesk } from './desk.js'
import { makeSlab } from './slab.js'
import { clamp, lerp, ss, rnd, TAU } from './util.js'

const { sin, cos, exp, max, min, floor } = Math
const W = 8.2, H = 8.6, NX = 10, NY = 7, DW = (W - 0.5) / NX, DH = 0.785, FACE = 0.47, LONG = 2.7 // the slab, its drawers, and how far one slides out
const cell = (i, j) => [(i - (NX - 1) / 2) * DW, 0.66 + j * DH]
// Which drawer answers each question. All stand right of the page, clear of the walker's helmet and under the camera's eye, so that one looks down into them.
const PICKS = [[6, 2], [8, 3], [5, 1], [8, 1], [6, 3]], PICKS_TALL = [[8, 2], [7, 3], [8, 1], [7, 2], [8, 3]]
// Seconds within one question. The first has to be over in 2 s, since that is all a visitor in a hurry sees. The later ones take their time, and begin with the old page going home.
const FIRST = { ask: 0.42, home: 0, shut: 0, swap: 0, shoot: 0.62, hit: 0.82, find: 1.0, open: 1.16, fly: 1.24, land: 1.62, bars: 1.6, gap: 0.075, answer: 1.88, tick: 2.12, end: 5.4 }
const LATER = { ask: 0.1, home: 0.35, shut: 1.15, swap: 1.5, shoot: 1.35, hit: 1.7, find: 2.15, open: 2.65, fly: 2.8, land: 3.6, bars: 3.65, gap: 0.16, answer: 4.4, tick: 4.8, end: 8.2 }
// Where things stand. A phone is looked at from further right (x = 1.4) and shows about 3.5 m either side of that, so there he sits in front of the slab.
const WIDE = { wall: [4.1, -9.2], desk: [-3.85, 0.66, -5.2, 1.5], bubble: [-4.6, 5.2, -6, 1.06], page: [-0.58, 3.66, -5.4, 1.16] }
const TALL = { wall: [1.4, -11.5], desk: [-0.35, 0.5, -5.4, 1.15], bubble: [-0.75, 4.3, -6.2, 0.72], page: [1.2, 3.55, -6, 0.74] }
/** 0 to 1 with a jump past the end. */
const pop = (x) => { x = clamp(x); return 1 + 2.9 * (x - 1) ** 3 + 1.9 * (x - 1) ** 2 }

// ---------- the pages: all three in one picture, drawn once, with the lit answers below them ----------
const PW = 2.55, PH = 3.25, AH = 0.21 // metres, and the answer's height as a part of the page's
/** bars: private lines [row, from, to]. at: top of the answer. */
const PAGES = [
  { at: 0.44, title: 0.52, bars: [[0.29, 0.09, 0.46], [0.35, 0.09, 0.62], [0.76, 0.3, 0.72], [0.88, 0.09, 0.54]] },
  { at: 0.34, title: 0.66, bars: [[0.2, 0.36, 0.9], [0.63, 0.09, 0.5], [0.69, 0.09, 0.7], [0.88, 0.44, 0.9]] },
  { at: 0.52, title: 0.4, bars: [[0.17, 0.09, 0.58], [0.29, 0.09, 0.36], [0.41, 0.48, 0.9], [0.82, 0.09, 0.66]] },
]
function paper() {
  const px = 260, w = 663, h = 845, ah = Math.round(h * AH), aw = w, c = document.createElement('canvas'); c.width = w * 3; c.height = h + ah; const x = c.getContext('2d')
  PAGES.forEach((p, k) => {
    const X = k * w, bar = (y, a, b, t, col) => { x.fillStyle = col; x.fillRect(X + w * a, y - t / 2, w * (b - a), t) }, end = (i) => 0.7 + 0.21 * rnd(i * 7 + k * 31)
    x.fillStyle = '#f2f2f2'; x.fillRect(X, 0, w, h); bar(h * 0.085, 0.09, p.title, h * 0.036, '#111')
    for (let i = 0; i < 13; i++) { const y = 0.17 + i * 0.06; if (y > p.at - 0.03 && y < p.at + AH + 0.03) continue; bar(h * y, 0.09, end(i), h * 0.015, '#777') }
    for (const [y, a, b] of p.bars) bar(h * y, a, b, h * 0.017, '#222') // what will be hidden stands there for a moment first
    for (let i = 0; i < 3; i++) { const b = [0.88, 0.9, 0.6][i] - 0.1 * rnd(k * 5 + i); bar(h * (p.at + 0.047 + i * 0.058), 0.1, b, h * 0.017, '#555'); bar(h + ah * (0.22 + i * 0.28), 0.12, b, h * 0.03, '#000') } // the answer: as plain as the rest, and once more, lit
    x.lineWidth = 15; x.strokeStyle = '#000'; const yy = h; x.save(); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(X, yy, w, ah); x.restore(); x.strokeRect(X + 8, yy + 8, aw - 16, ah - 16)
  })
  const map = new THREE.CanvasTexture(c); map.anisotropy = 8
  const cut = (gw, gh, k, y0, y1, nx) => { const g = new THREE.PlaneGeometry(gw, gh, nx, 1), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (k + u.getX(i)) / 3, 1 - lerp(y1, y0, u.getY(i)) / c.height); return g }
  return { map, sheets: PAGES.map((_, k) => cut(PW, PH, k, 0, h, 12)), answers: PAGES.map((_, k) => cut(PW, PH * AH, k, h + 0.5, h + ah, 1)) }
}

// ---------- light ----------
const soft = () => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [k, a] of [[0, 1], [0.12, 0.7], [0.35, 0.17], [0.7, 0.03], [1, 0]]) g.addColorStop(k, `rgba(255,255,255,${a})`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c) }
/** A stroke of light along a curve a, b, c. head: how far it has come, tail: how far behind that it begins. The curve is set by numbers, so one shape does for every flight. */
function stroke(width) {
  const n = 40, p = [], ix = []; for (let i = 0; i <= n; i++) { p.push(i / n, -1, 0, i / n, 1, 0); if (i < n) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const u = { a: { value: V() }, b: { value: V() }, c: { value: V() }, uSpan: { value: new THREE.Vector2() }, uW: { value: width } }
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: 'uniform vec3 a, b, c; uniform vec2 uSpan; uniform float uW; void main(){ float t = mix(uSpan.x, uSpan.y, position.x), s = 1. - t; vec3 p = (modelViewMatrix * vec4(a * s * s + b * 2. * s * t + c * t * t, 1.)).xyz, d = mat3(modelViewMatrix) * ((b - a) * s + (c - b) * t); p += normalize(cross(d, p)) * position.y * uW * pow(position.x, .8) * sqrt(max(0., 1. - pow(position.x, 12.))); gl_Position = projectionMatrix * vec4(p, 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }' }))
  o.frustumCulled = false; o.visible = false; o.renderOrder = 6; o.u = u; o.run = (head, tail) => { const from = clamp(head - tail), to = clamp(head); o.visible = to - from > 0.002; u.uSpan.value.set(from, to) }; return o
}
/** The other pages in the drawer, thrown up as it opens. They sail down onto the sea. Every path is worked out on the card from its age. */
function flurry(n) {
  const p = [], s = [], ix = []; for (let i = 0; i < n; i++) { for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { p.push(x, y, 0); s.push(rnd(i * 3 + 1), rnd(i * 5 + 2), rnd(i * 7 + 3)) } const a = i * 4; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(s, 3)); g.setIndex(ix); const u = { uO: { value: V() }, uAge: { value: 0 } }
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: /* glsl */ `attribute vec3 s; uniform vec3 uO; uniform float uAge; varying vec2 vQ; varying float vL;
mat2 r(float a){ float c = cos(a), d = sin(a); return mat2(c, d, -d, c); }
void main(){
  float a = max(0., uAge - s.x * .16), k = (1. - exp(-3. * a)) / 3.; vec3 v = vec3((s.y - .62) * 11., 4. + s.z * 5., 2. + s.x * 6.), q = vec3(position.xy * vec2(.27, .36) * (.75 + s.z * .5) * smoothstep(0., .1, a), 0.), e = vec3(0., 0., 1.);
  float t = a * (3.4 + s.y * 3.) * (.35 + exp(-a)); mat2 A = r(t + s.x * 6.), B = r(t * .7 + s.y * 6.), C = r(s.z * 3. + a * .8); q.xy = C * q.xy; q.yz = A * q.yz; e.yz = A * e.yz; q.xz = B * q.xz; e.xz = B * e.xz;
  vec3 at = uO + v * k + vec3(sin(a * 2.4 + s.z * 6.) * .35 * min(a, 1.), -.62 * a * a, 0.); vQ = position.xy; vL = .3 + .6 * abs(e.z * .8 + e.y * .5); gl_Position = projectionMatrix * modelViewMatrix * vec4(at + q, 1.); }`,
    fragmentShader: 'varying vec2 vQ; varying float vL; void main(){ float l = step(.35, fract(vQ.y * 3.5 + .1)) + step(.72, abs(vQ.x)) + step(.86, abs(vQ.y)); gl_FragColor = vec4(vec3(vL * vL * (l > .5 ? 1. : .35)), 1.); }' }))
  o.frustumCulled = false; o.visible = false; o.u = u; return o
}

/** Builds the scene. `like`: the film's figure. `rest`: awaited between parts, so that building it never holds up a frame. */
export async function makeAgility({ like, rest = async () => {} }) {
  const group = new THREE.Group(), wall = new THREE.Group(); group.visible = false
  const slab = makeSlab(W, H, { name: 'Agility', role: 'Salesforce developer', when: '2023 to 2025' }, { size: 1.1 }); wall.add(slab.group); await rest()

  // The drawers are one mesh. Each point knows the middle of its drawer, so the card itself rattles and lights them. uOut: the search running outwards from where the question struck, uIn: closing in on the one (x, y, radius, strength). uPick: the open one (x, y, how far open), left out here because it is a mesh of its own.
  const u = { uT: { value: 0 }, uOut: { value: new THREE.Vector4() }, uIn: { value: new THREE.Vector4() }, uPick: { value: V() } }, shut = new THREE.Group(), front = ink(0.4), brass = ink(0.8), card = ink(0.95, { glow: 0.12 })
  const fronts = (g, x, y, z, w = DW, h = DH) => g.add(box(w - 0.05, h - 0.05, 0.16, front, x, y, z), box(w * 0.52, 0.17, 0.02, card, x, y + 0.14, z + 0.09), box(w * 0.34, 0.05, 0.07, brass, x, y - 0.16, z + 0.1))
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const [x, y] = cell(i, j), n = shut.children.length; fronts(shut, x, y, FACE + 0.06); for (const o of shut.children.slice(n)) o.userData.cell = [x, y, rnd(i * 7 + j * 13)] }
  wall.add(pack(shut, { extra: (o) => ({ aCell: o.userData.cell }), uniforms: u, vertexHead: 'attribute vec3 aCell; uniform float uT; uniform vec4 uOut, uIn; uniform vec3 uPick;', vertexBody: `
float dO = length(aCell.xy - uOut.xy) - uOut.z, dI = length(aCell.xy - uIn.xy) - uIn.z, hit = max(uOut.w * exp(-dO * dO * 1.6), uIn.w * exp(-dI * dI * 2.6)), dP = length(aCell.xy - uPick.xy);
float idle = pow(max(0., sin(uT * (.35 + aCell.z * .3) + aCell.z * 50.)), 24.);
transformed.z += hit * (.2 + .13 * sin(uT * 47. + aCell.z * 40.)) + idle * (.13 + .02 * sin(uT * 31.)); transformed.x += hit * .025 * sin(uT * 61. + aCell.z * 90.);
float shine = hit * 1.1 + uPick.z * .33 * exp(-dP * dP * .4); vPack.x = mix(vPack.x, 1.1, min(1., shine)); vPack.y += shine * .8; if (dP < .1) transformed = vec3(0., 0., -.2);` })); await rest()

  // the drawer that answers, pulled out of the slab: it goes in through the face, so whatever is not out yet cannot be seen
  const tray = new THREE.Group(), kit = new THREE.Group(), side = ink(0.75), files = ink(1.05, { glow: 0.35 }), uLit = { value: 0 }; fronts(kit, 0, 0, 0.06); kit.add(box(DW - 0.08, 0.04, LONG, side, 0, -DH / 2 + 0.05, -LONG / 2)); for (const e of [-1, 1]) kit.add(box(0.04, DH * 0.74, LONG, side, e * (DW / 2 - 0.05), -0.08, -LONG / 2))
  for (let i = 0; i < 15; i++) { const b = box(DW - 0.17, DH * (0.74 + 0.1 * rnd(i)), 0.025, files, 0, 0.0, -0.16 - i * 0.17); b.rotation.x = -0.12 - 0.1 * rnd(i * 3); kit.add(b) }
  tray.add(pack(kit, { uniforms: { uLit }, vertexHead: 'uniform float uLit;', vertexBody: 'vPack.x = mix(vPack.x, 1.2, uLit); vPack.y += uLit * .75;' })); wall.add(tray); const burst = flurry(26); wall.add(burst); await rest()

  // the page
  const { map, sheets, answers } = paper(), uBend = { value: 0 }, leaf = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }), page = new THREE.Group()
  leaf.onBeforeCompile = (s) => { s.uniforms.uBend = uBend; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBend;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += uBend * (position.x * position.x * .35 + sin(position.x * 2. + position.y) * .16);') }; leaf.customProgramCacheKey = () => 'agility-page'
  const face = new THREE.Mesh(sheets[0], leaf), lit = new THREE.Mesh(answers[0], new THREE.MeshBasicMaterial({ map })), black = new THREE.MeshBasicMaterial({ color: 0x000000 }), unit = new THREE.BoxGeometry(1, 1, 0.03), bars = [0, 1, 2, 3].map(() => new THREE.Mesh(unit, black)); page.add(face, lit, ...bars); page.visible = false; await rest()

  // his desk, the chat on his screen, and the question over his head
  let chat = 0; const bubbleAt = (x, a, y, w, h, c, W0, H0) => { x.fillStyle = c; x.beginPath(); x.roundRect(a * W0, y * H0, w * W0, h * H0, 28); x.fill() }
  const desk = makeDesk({ like, draw: (x, w, h) => { // asked, being looked up, answered: three blank bubbles, the newest at the bottom
    const q = floor(chat / 3), k = chat % 3, a = (n) => 0.3 + 0.18 * rnd(n * 3 + 1), b = (n) => 0.4 + 0.18 * rnd(n * 5 + 2); x.fillStyle = '#060606'; x.fillRect(0, 0, w, h); const me = (n, y) => bubbleAt(x, 0.94 - a(n), y, a(n), 0.2, '#fff', w, h), it = (n, y, c = '#777', wide = b(n)) => bubbleAt(x, 0.06, y, wide, 0.2, c, w, h)
    if (k < 2) { it(q - 1, 0.1); me(q, 0.4); it(q, 0.7, k ? '#555' : '#1c1c1c', 0.2) } else { me(q, 0.12); bubbleAt(x, 0.06, 0.42, 0.62, 0.46, '#dcdcdc', w, h) }
  } }); await rest()
  const signs = (() => { const w = 598, h = 546, c = document.createElement('canvas'); c.width = w * 2; c.height = h; const x = c.getContext('2d'); for (const k of [0, 1]) { const X = k * w; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(X + w * 0.03, h * 0.03, w * 0.94, h * 0.76, 100); x.fill(); x.beginPath(); x.moveTo(X + w * 0.56, h * 0.75); x.lineTo(X + w * 0.68, h * 0.99); x.lineTo(X + w * 0.79, h * 0.75); x.fill() }
    x.lineCap = x.lineJoin = 'round'; x.strokeStyle = x.fillStyle = '#000'; x.lineWidth = 62; x.beginPath(); x.arc(w * 0.49, h * 0.285, h * 0.13, Math.PI * 1.03, Math.PI * 2.28); x.quadraticCurveTo(w * 0.5, h * 0.43, w * 0.5, h * 0.5); x.stroke(); x.beginPath(); x.arc(w * 0.5, h * 0.665, 38, 0, TAU); x.fill() // drawn, not set, so that it never waits for a font
    x.lineWidth = 74; x.beginPath(); x.moveTo(w * 1.3, h * 0.43); x.lineTo(w * 1.445, h * 0.59); x.lineTo(w * 1.72, h * 0.24); x.stroke()
    const map = new THREE.CanvasTexture(c); map.anisotropy = 8; const g = [0, 1].map((k) => { const g = new THREE.PlaneGeometry(2.3, 2.1), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, (k + u.getX(i)) / 2); g.translate(-0.42, 1.05, 0); return g }); return { g, map } })() // it grows out of the tip of its tail
  const bubble = new THREE.Mesh(signs.g[0], new THREE.MeshBasicMaterial({ map: signs.map, alphaTest: 0.5 })); await rest()

  const tex = soft(), halo = () => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); o.visible = false; return o }, shine = (o, size, a) => { o.visible = a > 0.01; o.scale.setScalar(size); o.material.opacity = a }
  const asked = stroke(0.13), trail = stroke(0.07), spark = halo(), warm = halo(), aura = halo(); group.add(wall, desk.group, desk.ring, slab.ring, page, bubble, asked, trail, spark, warm, aura)

  const k = { up: 0, q: 0, c: 0, on: false }, home = V(), rest0 = V(), from = V(), mid = V(), to = V()
  const drawer = (q, tall) => { const p = tall ? PICKS_TALL : PICKS; return cell(...p[q % p.length]) }, reset = () => { k.up = k.q = k.c = 0; k.on = false; chat = 0; desk.screen.again(); group.visible = false }
  return {
    group, k, reset,
    /** on: up, or on its way down. tall: a phone held upright. splash(x, y, z, power): throws up water. */
    update(t, dt, { on, tall, splash }) {
      if (on && !k.on && k.up === 0) k.q = k.c = 0 // from the start only if it was all the way under; turning round halfway carries on
      k.on = on; const before = k.up; k.up = clamp(k.up + (on ? dt / 0.8 : -dt / 0.6)); group.visible = k.up > 0; if (!group.visible) return
      k.c += dt; let E = k.q ? LATER : FIRST; if (k.c >= E.end) { k.c -= E.end; k.q++; E = LATER }
      const { q, c } = k, L = tall ? TALL : WIDE, e1 = 1 - (1 - k.up) ** 3, e2 = 1 - (1 - clamp(k.up * 1.25 - 0.1)) ** 3, sink = (1 - e1) * (H + 0.6)

      // the slab and his raft
      wall.position.set(L.wall[0], lerp(-H - 0.6, 0, e1), L.wall[1]); slab.ring.position.set(L.wall[0], 0.09, L.wall[1]); slab.ring.visible = e1 > 0.08
      const [dx, dy, dz, ds] = L.desk; desk.group.position.set(dx, lerp(-3.6 * ds, dy + 0.03 * sin(t * 1.1), e2), dz); desk.group.scale.setScalar(ds); desk.group.rotation.z = 0.006 * sin(t * 0.9); desk.ring.scale.setScalar(ds); desk.ring.position.set(dx, 0.09, dz - 0.35 * ds); desk.ring.visible = e2 > 0.7; desk.update(t, dt)
      if (splash && k.up !== before && e1 < 0.97) { const g = group.position, a = rnd(t * 61), b = rnd(t * 83); splash(g.x + L.wall[0] + (a - 0.5) * W, 0.1, g.z + L.wall[1] + 0.8, 0.9); splash(g.x + dx + (b - 0.5) * 3 * ds, 0.1, g.z + dz + 1.2 * ds, 0.5) }

      // what he sees in the chat: at most three redraws a question
      const said = q * 3 + (c < E.shoot ? (q ? -1 : 0) : c < E.answer ? 1 : 2) + (q && c >= E.ask && c < E.shoot ? 1 : 0); if (said !== chat) { chat = said; desk.screen.again() }

      // the question, and the tick that closes it. It turns over at the flat of a spin.
      const spin = (at) => { const x = (c - at) / 0.26; return x > 0 && x < 1 ? Math.abs(cos(x * Math.PI)) : 1 }, ticked = c > E.tick + 0.13 || (q > 0 && c < E.ask + 0.13), [bx, by, bz, bs] = L.bubble, born = q ? 1 : pop((c - E.ask) / 0.26), kick = 1 + 0.16 * exp(-(((c - E.shoot) / 0.09) ** 2)) + 0.2 * exp(-(((c - E.tick - 0.24) / 0.08) ** 2))
      bubble.geometry = signs.g[ticked ? 1 : 0]; bubble.visible = born > 0.01; bubble.scale.set(max(0.02, bs * born * kick * spin(E.tick) * (q ? spin(E.ask) : 1)), max(0.02, bs * born * kick), 1); bubble.position.set(bx + 0.42 * bs, by - 1.05 * bs + 0.05 * sin(t * 1.4) - sink, bz); bubble.rotation.z = 0.025 * sin(t * 1.1)

      // it shoots across, and the search runs over the drawers: outwards from where it struck, then closing in on one
      const now = q && c < E.swap ? q - 1 : q, [px, py] = drawer(now, tall), [nx, ny] = drawer(q, tall), hx = tall ? -2.6 : -2.3, hy = 4.4, go = (c - E.shoot) / (E.hit - E.shoot)
      asked.u.a.value.set(bx + 0.8 * bs, by + 0.1 - sink, bz + 0.05); asked.u.c.value.set(L.wall[0] + hx, hy - sink, L.wall[1] + FACE + 0.4); asked.u.b.value.copy(asked.u.a.value).lerp(asked.u.c.value, 0.5).y += 1.1; asked.run(clamp(go), 0.75 * clamp(1 - (go - 1) * 1.4))
      { const s = clamp(go), r = 1 - s, A = asked.u; spark.position.copy(A.a.value).multiplyScalar(r * r).addScaledVector(A.b.value, 2 * r * s).addScaledVector(A.c.value, s * s); shine(spark, 2.2 + 3 * clamp(go - 1), go > 0 ? clamp(2.2 - go) : 0) }
      const out = clamp((c - E.hit) / (E.open - E.hit)), near = clamp((c - E.find) / (E.open - E.find + 0.06)); u.uT.value = t % 600; u.uOut.value.set(hx, hy, out * 9.5, c > E.hit ? 1 - ss(0.75, 1, out) : 0); u.uIn.value.set(nx, ny, (1 - near) * 4.2, c > E.find ? ss(0, 0.25, near) * (1 - ss(E.open, E.open + 0.25, c)) : 0)

      // the drawer
      const pulled = now === q ? (c < E.open ? 0 : pop((c - E.open) / (q ? 0.42 : 0.24))) : 1 - ss(E.shut, E.swap, c), hot = max(now === q ? ss(E.open - 0.1, E.open + 0.06, c) * (1 - 0.35 * ss(E.answer, E.answer + 1, c)) : 0.65 * (1 - ss(E.shut, E.swap, c)), 0)
      u.uPick.value.set(px, py, hot * clamp(pulled)); uLit.value = hot; tray.position.set(px, py, FACE + 0.02 + pulled * (LONG - 0.35) + 0.02 * sin(t * 1.7) * clamp(pulled)); tray.scale.setScalar(1 + 0.42 * clamp(pulled))
      home.set(L.wall[0] + px, wall.position.y + py + 0.45, L.wall[1] + FACE + LONG * 0.62); warm.position.copy(home); warm.position.z += 0.4; shine(warm, 4.6, hot * clamp(pulled) * (0.5 + 0.05 * sin(t * 3.1)))
      const age = c - E.open - 0.05; burst.visible = age > 0 && age < 4 && now === q; burst.u.uAge.value = age; burst.u.uO.value.set(px, py + 0.35, FACE + LONG * 0.62)

      // the page: out of the drawer, over in an arc, and back again when the next question comes
      const back = q > 0 && c < E.swap, f = back ? 1 - ss(E.home, E.shut + 0.05, c) : clamp((c - E.fly) / (E.land - E.fly)), way = back ? f : 1 - (1 - f) ** 1.8, shown = back ? c < E.shut + 0.05 : c > E.fly, which = (back ? q - 1 : q) % PAGES.length, P = PAGES[which]
      page.visible = shown; const [lx, ly, lz, ls] = L.page; rest0.set(lx + 0.03 * sin(t * 0.8), ly + 0.07 * sin(t * 1.15) - sink, lz)
      const lightUp = back ? 1 - ss(E.ask, E.home, c) : clamp((c - E.answer) / 0.16); let thud = 0
      if (shown) {
        from.copy(home); to.copy(rest0); mid.copy(from).lerp(to, 0.5); mid.y += 0.7; mid.z += 0.9; /* low and small on the way, so that it never crosses the slab's words */ const r = 1 - way; page.position.set(0, 0, 0).addScaledVector(from, r * r).addScaledVector(mid, 2 * r * way).addScaledVector(to, way * way)
        face.geometry = sheets[which]; lit.geometry = answers[which]
        P.bars.forEach(([y, a, b], i) => { // each comes down out of the air, too large, and hits the paper
          const o = bars[i], s = back ? 1 : clamp((c - E.bars - i * E.gap) / 0.09); o.visible = s > 0; const z = (1 - s * s) * 1.1; o.position.set(((a + b) / 2 - 0.5) * PW, (0.5 - y) * PH, 0.03 + z); o.scale.set((b - a + 0.03) * PW * (1 + z * 0.4), 0.05 * PH * (1 + z), 1); if (!back) thud += exp(-(((c - E.bars - i * E.gap - 0.11) / 0.05) ** 2))
        })
        lit.visible = lightUp > 0.01; lit.position.set(0, (0.5 - P.at - AH / 2) * PH, 0.06 + 0.12 * lightUp); lit.scale.setScalar((back ? lerp(0.9, 1.08, lightUp) : lerp(0.8, 1.08, pop(lightUp)))); lit.material.color.setScalar(back ? lerp(0.75, 1, lightUp) : 1)
        page.scale.setScalar(ls * lerp(0.14, 1, back ? way * way : f ** 2.3 * (1 + 0.14 * sin(f * Math.PI)))); page.position.z -= 0.16 * thud; page.rotation.set(-0.05 + (1 - way) * 0.7 + 0.03 * sin(t * 0.9), (tall ? 0.04 : 0.16) + (1 - way) * -1.5 + 0.03 * sin(t * 0.7), 0.06 + sin(way * Math.PI) * 0.36 + 0.012 * sin(t * 1.3) + 0.02 * thud); uBend.value = sin(way * Math.PI) * 1.3; leaf.color.setScalar(lerp(1, 0.58, lightUp))
        trail.u.a.value.copy(from); trail.u.b.value.copy(mid); trail.u.c.value.copy(to)
      }
      trail.run(back ? 0 : way * 0.93, back ? 0 : max(0, 0.93 - 1.0 * clamp((c - E.land) / 0.5))); if (!shown) trail.visible = false
      aura.position.copy(page.position); aura.position.y += (0.5 - P.at - AH / 2) * PH * ls; aura.position.z -= 0.25; shine(aura, 7.5 * ls, shown ? lightUp * (0.5 + 0.05 * sin(t * 2.3)) : 0)
    },
  }
}
