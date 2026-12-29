// Two years at Agility Technologies: on a video call, a client at the USDA says what is wrong with the budget, and he puts it right, row by row.
// One clock runs while the scene is up. On the left the sheet as it was, torn and full of errors; the good rows fly out of his screen into the sheet on the right, the missing one last, and the total adds up.
import * as THREE from 'three'
import { makeDesk } from './desk.js'
import { V, flat, foam } from './kit.js'
import { clamp, lerp, ss, rnd, TAU } from './util.js'

const { sin, cos, PI, abs, exp, floor, max } = Math, SANS = 'Archivo, "Helvetica Neue", Arial, sans-serif'
const PAPER = '#f4f4f4', INK = '#060606', ROWS = [['Staff', '412,000'], ['Equipment', '96,500'], ['Travel', '38,200'], ['Software', '74,900'], ['Training', '21,400']], SUMS = ROWS.map((r) => +r[1].replace(',', ''))
/** A sheet is W by H metres before scaling, its foot at y = 0. Rows lie at these heights, STRIP high. */
const W = 4.1, H = 5, rowY = (i) => 0.235 + i * 0.118, STRIP = 0.118, TOTAL = 0.885
/** When each row leaves his screen, in seconds, and how long it flies. The missing one goes last, so that the hole is there until the end. */
const LEAVES = [0.5, 0.6, 1.06, 0.7, 0.8], FLIES = [0.36, 0.36, 0.44, 0.36, 0.36], LANDS = LEAVES.map((a, i) => a + FLIES[i]), DONE = LANDS[2], ORDER = [0, 1, 3, 4, 2]

const pen = (x, w, c = INK) => { x.strokeStyle = c; x.lineWidth = w }
const line = (x, ...p) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) x[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); x.stroke() }
const say = (x, text, X, Y, size, { weight = 700, col = INK, side = 'left' } = {}) => { x.font = `${weight} ${size}px ${SANS}`; x.fillStyle = col; x.textAlign = side; x.fillText(text, X, Y) }
/** Up with a little too much swing, then settled. */
const spring = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - exp(-6 * k) * cos(k * 8.5) * (1 - k))

/** What both sheets share: the name, the line under it and the total nobody knows yet. */
const form = (x, w, h) => { x.fillStyle = PAPER; x.fillRect(0, 0, w, h); say(x, 'Budget', w * 0.07, h * 0.092, h * 0.098, { weight: 800 }); pen(x, 8); line(x, w * 0.07, h * 0.16, w * 0.93, h * 0.16); x.fillStyle = INK; x.fillRect(w * 0.05, h * (TOTAL - 0.06), w * 0.9, h * 0.12); say(x, 'Total', w * 0.09, h * TOTAL, h * 0.066, { weight: 800, col: '#fff' }); say(x, '???', w * 0.91, h * TOTAL, h * 0.072, { weight: 800, col: '#fff', side: 'right' }) }
const clean = (x, w, h) => { form(x, w, h); x.setLineDash([16, 14]); pen(x, 4, '#9b9b9b'); for (let i = 0; i < 5; i++) x.strokeRect(w * 0.07, h * (rowY(i) - 0.045), w * 0.86, h * 0.09); x.setLineDash([]) }
const torn = (x, w, h) => {
  form(x, w, h); ROWS.forEach(([a, b], i) => { if (i === 2) return; const y = h * rowY(i); say(x, a, w * 0.07, y, h * 0.056, { weight: 650 }); if (i !== 1 && i !== 3) say(x, b, w * 0.93, y, h * 0.056, { side: 'right' }); pen(x, 3); line(x, w * 0.07, y + h * 0.055, w * 0.93, y + h * 0.055) })
  x.globalCompositeOperation = 'destination-out'; x.beginPath(); for (let i = 0; i <= 26; i++) x.lineTo((w * i) / 26, h * (rowY(2) - 0.043 + (rnd(i) - 0.5) * 0.028)); for (let i = 26; i >= 0; i--) x.lineTo((w * i) / 26, h * (rowY(2) + 0.043 + (rnd(i + 40) - 0.5) * 0.028)); x.fill(); x.globalCompositeOperation = 'source-over'
}
const strip = (i, tail = true) => (x, w, h) => { x.fillStyle = PAPER; x.fillRect(0, 0, w, h); const k = 1 / 0.96, l = (v) => (v - 0.02) * w * k; say(x, ROWS[i][0], l(0.07), h * 0.5, h * 0.475, { weight: 650 }); say(x, ROWS[i][1], l(0.8), h * 0.5, h * 0.475, { side: 'right' }); if (tail) { pen(x, 3); line(x, l(0.07), h * 0.965, l(0.93), h * 0.965) } }

// ---------- the call ----------
const CW = 2.7, CH = 1.9
const wall = (x, w, h) => {
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); const e = w * 0.022; x.save(); x.beginPath(); x.rect(e, e, w - 2 * e, h - 2 * e); x.clip(); x.fillStyle = '#a4a4a4'; x.fillRect(0, 0, w, h)
  pen(x, 2, '#7c7c7c'); for (let i = 0; i < 70; i++) line(x, 0, (i * h) / 46, w, (i * h) / 46 - 40)
  x.fillStyle = '#e9e9e9'; x.fillRect(w * 0.09, h * 0.13, w * 0.2, h * 0.36); pen(x, 7); x.strokeRect(w * 0.09, h * 0.13, w * 0.2, h * 0.36); line(x, w * 0.19, h * 0.13, w * 0.19, h * 0.49); line(x, w * 0.09, h * 0.31, w * 0.29, h * 0.31) // the window of an office
  pen(x, 7); line(x, w * 0.74, h * 0.4, w * 0.96, h * 0.4); for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#e0e0e0' : '#2a2a2a'; const a = h * (0.13 + rnd(i) * 0.05); x.fillRect(w * (0.752 + i * 0.033), h * 0.4 - a, w * 0.027, a - 3); x.lineWidth = 3; x.strokeRect(w * (0.752 + i * 0.033), h * 0.4 - a, w * 0.027, a - 3) } // and a shelf
  x.restore()
}
/** A dark shape with light along one edge: somebody, without a face. */
const shoulders = (x, w, h) => {
  x.clearRect(0, 0, w, h); const c = w / 2; x.beginPath(); x.moveTo(w * 0.03, h); x.bezierCurveTo(w * 0.05, h * 0.42, w * 0.2, h * 0.34, w * 0.4, h * 0.2); x.lineTo(w * 0.41, 0); x.lineTo(w * 0.59, 0); x.lineTo(w * 0.6, h * 0.2); x.bezierCurveTo(w * 0.8, h * 0.34, w * 0.95, h * 0.42, w * 0.97, h); x.closePath(); x.fillStyle = '#0b0b0b'; x.fill(); x.save(); x.clip()
  pen(x, 9, '#f2f2f2'); x.beginPath(); x.moveTo(w * 0.6, h * 0.17); x.bezierCurveTo(w * 0.79, h * 0.34, w * 0.93, h * 0.42, w * 0.955, h); x.stroke(); pen(x, 3, '#cfcfcf'); for (let i = 0; i < 13; i++) { const q = i / 12, a = w * lerp(0.65, 0.93, q), b = h * lerp(0.31, 0.8, q ** 1.4); line(x, a, b, a - w * (0.05 + 0.05 * rnd(i)), b + h * (0.1 + 0.12 * rnd(i + 9))) } x.restore()
  pen(x, 5, '#8f8f8f'); line(x, c - w * 0.12, h * 0.24, c, h * 0.62, c + w * 0.12, h * 0.24); line(x, c, h * 0.62, c, h)
}
const head = (x, w, h) => {
  x.clearRect(0, 0, w, h); const c = w / 2; x.beginPath(); x.ellipse(c, h * 0.5, w * 0.27, h * 0.37, 0, 0, TAU); x.fillStyle = '#0b0b0b'; x.fill(); x.save(); x.clip(); pen(x, 9, '#f2f2f2'); x.beginPath(); x.ellipse(c, h * 0.5, w * 0.255, h * 0.355, 0, -0.75, 1.15); x.stroke(); pen(x, 3, '#cfcfcf'); for (let i = 0; i < 9; i++) { const a = -0.35 + i * 0.17; line(x, c + cos(a) * w * 0.24, h * 0.5 + sin(a) * h * 0.34, c + cos(a) * w * (0.2 - 0.06 * rnd(i)), h * 0.5 + sin(a) * h * 0.34 + h * 0.03) } x.restore()
  for (const [wide, col] of [[24, INK], [13, '#f4f4f4']]) { pen(x, wide, col); x.beginPath(); x.ellipse(c, h * 0.47, w * 0.315, h * 0.415, 0, PI * 1.02, PI * 1.98); x.stroke() } // the headset
  for (const s of [-1, 1]) { x.beginPath(); x.roundRect(c + s * w * 0.315 - w * 0.06, h * 0.41, w * 0.12, h * 0.22, 12); x.fillStyle = '#f4f4f4'; x.fill(); pen(x, 6); x.stroke() }
  for (const [wide, col] of [[17, INK], [8, '#f4f4f4']]) { pen(x, wide, col); x.beginPath(); x.moveTo(c - w * 0.315, h * 0.62); x.quadraticCurveTo(c - w * 0.29, h * 0.79, c - w * 0.09, h * 0.765); x.stroke() } x.beginPath(); x.ellipse(c - w * 0.07, h * 0.76, w * 0.06, h * 0.033, -0.1, 0, TAU); x.fillStyle = '#f4f4f4'; x.fill(); pen(x, 5); x.stroke()
}
const strap = (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); say(x, 'USDA client', w * 0.035, h * 0.53, h * 0.62, { col: '#fff' }); x.beginPath(); x.arc(w * 0.93, h * 0.5, h * 0.36, 0, TAU); x.fillStyle = '#fff'; x.fill(); pen(x, h * 0.13); x.beginPath(); x.arc(w * 0.93, h * 0.72, h * 0.25, PI * 1.2, PI * 1.8); x.stroke() }
/** How loudly the client talks at a moment of the scene: sentences with pauses in between. */
const voice = (s) => { const p = s % 4.6; return ss(0.35, 0.55, p) * (1 - ss(2.9, 3.15, p)) * (0.55 + 0.45 * abs(sin(s * 7.3) * cos(s * 3.1 + 0.4))) }

const report = (x, w, h) => { x.fillStyle = PAPER; x.fillRect(0, 0, w, h); say(x, 'Report', w * 0.1, h * 0.12, h * 0.13, { weight: 800 }); pen(x, 6); line(x, w * 0.1, h * 0.215, w * 0.9, h * 0.215); [0.32, 0.45, 0.4, 0.55].forEach((v, i) => { x.fillStyle = i === 3 ? INK : '#8a8a8a'; x.fillRect(w * (0.12 + i * 0.2), h * (0.92 - v), w * 0.15, h * v) }); line(x, w * 0.1, h * 0.92, w * 0.9, h * 0.92) }

export async function makeAgility({ like, rest = async () => {} }) {
  const group = new THREE.Group(), all = new THREE.Group(); group.add(all)

  // the sheet as it was: two halves, the upper one hanging crooked
  const old = new THREE.Group(), whole = flat(W, H, torn, { clear: true }), M0 = whole.material, cut = 1 - rowY(2); M0.transparent = false; M0.alphaTest = 0.5; M0.depthWrite = true; whole.geometry.dispose()
  const half = (a, b) => { const g = new THREE.PlaneGeometry(W, H * (b - a)), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, lerp(a, b, uv.getY(i))); return new THREE.Mesh(g, M0) }
  const top = new THREE.Group(), upper = half(cut, 1), lower = half(0, cut); top.position.set(-W / 2, H, 0); upper.position.set(W / 2, (H * (cut - 1)) / 2, 0); lower.position.y = (H * cut) / 2; top.add(upper); old.add(top, lower); await rest()
  const wrong = flat(1.62, 0.44, (x, w, h) => { x.fillStyle = INK; x.fillRect(0, 0, w, h); say(x, '#ERROR', w / 2, h * 0.53, h * 0.66, { weight: 800, col: '#fff', side: 'center' }) }), wrong2 = new THREE.Mesh(wrong.geometry, wrong.material); top.add(wrong); old.add(wrong2)
  // the row that came off, on the water
  const lost = flat(W, 0.56, strip(2, false)); lost.material.color.setScalar(0.72); await rest()
  // the sheet as he makes it
  const made = new THREE.Group(), blank = flat(W, H, clean); blank.position.y = H / 2; const foot = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.7), new THREE.MeshBasicMaterial({ color: PAPER })), foot2 = new THREE.Mesh(foot.geometry, foot.material); foot.position.y = foot2.position.y = -0.35; made.add(blank, foot); old.add(foot2) // blank paper down to the water, for him to walk past; await rest()

  const rows = []; for (let i = 0; i < 5; i++) { rows.push(flat(W * 0.96, H * STRIP, strip(i))); all.add(rows[i]); if (i % 2) await rest() }
  const tick = flat(0.42, 0.42, (x, w, h) => { pen(x, w * 0.17); line(x, w * 0.14, h * 0.52, w * 0.4, h * 0.8, w * 0.88, h * 0.2) }, { clear: true }), ticks = rows.map((r, i) => { const o = i ? new THREE.Mesh(tick.geometry, tick.material) : tick; o.position.set(W * 0.385, 0.01, 0.012); r.add(o); return o })

  // the total turns like the wheels of a counter: six windows onto one ribbon of figures
  const ribbon = flat(0.3, 0.42 * 11, (x, w, h) => { x.fillStyle = INK; x.fillRect(0, 0, w, h); for (let i = 0; i < 11; i++) say(x, String(i % 10), w / 2, (h * (i + 0.53)) / 11, h * 0.078, { weight: 800, col: '#fff', side: 'center' }) }), wheels = new THREE.BufferGeometry(), PW = 0.225, uv = new THREE.BufferAttribute(new Float32Array(48), 2)
  { const p = [], ix = [], x0 = [0, 1, 2, 3.42, 4.42, 5.42]; for (let i = 0; i < 6; i++) { const a = x0[i] * PW, o = i * 4; p.push(a, -0.21, 0, a + PW, -0.21, 0, a + PW, 0.21, 0, a, 0.21, 0); ix.push(o, o + 1, o + 2, o, o + 2, o + 3) } wheels.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); wheels.setAttribute('uv', uv); wheels.setIndex(ix); ribbon.geometry.dispose(); ribbon.geometry = wheels }
  const total = new THREE.Group(), under = flat(1.62, 0.5, (x, w, h) => { x.fillStyle = INK; x.fillRect(0, 0, w, h); say(x, ',', w * 0.1 + ((PW * 3.21) / 1.62) * w, h * 0.55, h * 0.72, { weight: 800, col: '#fff', side: 'center' }) }); ribbon.position.set(-0.81 + 0.162, 0, 0.003); total.add(under, ribbon); total.position.set(W * 0.41 - 0.72, H * (1 - TOTAL), 0.02); let shown = -1
  const count = (n) => { if (n === shown) return; shown = n; for (let i = 0; i < 6; i++) { const v = n / 10 ** (5 - i), d = floor(v + 1e-7) % 10, r = d + (i === 5 ? 0 : ss(0.86, 1, v - floor(v + 1e-7))), a = 1 - (r + 1) / 11, b = 1 - r / 11, o = i * 4, l = 0.5 - PW / 0.6, q = 0.5 + PW / 0.6; uv.setXY(o, l, a); uv.setXY(o + 1, q, a); uv.setXY(o + 2, q, b); uv.setXY(o + 3, l, b) } uv.needsUpdate = true }; await rest()

  // the call
  const call = new THREE.Group(), back = flat(CW, CH, wall, { px: 260 }), body = flat(1.5, 0.75, shoulders, { clear: true, px: 260 }), face = flat(0.86, 1.05, head, { clear: true, px: 300 }), name = flat(CW, 0.34, strap, { px: 260 }), white = new THREE.MeshBasicMaterial({ color: 0xffffff }), one = new THREE.PlaneGeometry(1, 1); name.position.set(0, -CH / 2 + 0.17, 0.05); await rest()
  const halo = new THREE.Mesh(one, white), gap = new THREE.Mesh(one, new THREE.MeshBasicMaterial({ color: 0x000000 })), bars = Array.from({ length: 7 }, (_, i) => { const o = new THREE.Mesh(one, white); o.position.set(0.32 + i * 0.09, name.position.y, 0.06); call.add(o); return o }); halo.position.z = -0.03; gap.position.z = -0.02; call.add(halo, gap, back, body, face, name)
  // the thud: strokes that jump out from behind the sheet when the missing row goes in
  const burst = flat(W * 1.5, 2.6, (x, w, h) => { for (const [col, fat] of [[INK, 1.7], ['#fff', 1]]) for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, a = (rnd(i) - 0.5) * 1.5, b = 0.66 + rnd(i + 7) * 0.09, e = b + 0.09 + rnd(i + 3) * 0.16, X = w / 2 + s * w * 0.5 * b, Y = h / 2 + a * h * 0.42; x.beginPath(); x.moveTo(X, Y - 5 * fat); x.lineTo(w / 2 + s * w * 0.5 * e, h / 2 + a * h * 0.42 * (e / b)); x.lineTo(X, Y + 5 * fat); x.fillStyle = col; x.fill() } }, { clear: true }); all.add(burst)
  const page = flat(0.95, 1.2, report); await rest()

  // him
  const desk = makeDesk({ like, draw: (x, w, h) => { x.fillStyle = '#e8e8e8'; x.fillRect(0, 0, w, h); say(x, 'Budget', w * 0.06, h * 0.12, h * 0.13, { weight: 800 }); ROWS.forEach(([a, b], i) => { const y = h * (0.3 + i * 0.145); say(x, a, w * 0.07, y, h * 0.088, { weight: 600 }); say(x, b, w * 0.93, y, h * 0.088, { weight: 600, side: 'right' }) }) } }); await rest()
  let at = 2, typed = 0; const SH = 0.86, hot = flat(1.46, 0.135, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); const s = ROWS[at][1].slice(0, typed); say(x, ROWS[at][0], w * 0.06, h * 0.53, h * 0.66, { col: '#fff' }); say(x, s + (typed < ROWS[at][1].length ? '|' : ''), w * 0.945, h * 0.53, h * 0.66, { col: '#fff', side: 'right' }) }, { px: 400 }); desk.group.add(hot)

  const foams = [foam(W / 2, 0.16, 1), foam(W / 2, 0.16, 1), desk.ring]; all.add(old, made, lost, total, call, page, desk.group, ...foams); group.visible = false

  // ---------- the clock ----------
  let T = 0, sunk = 0, up = false, wasT = 0; const from = V(), to = V(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), E = new THREE.Euler()
  const reset = () => { T = wasT = 0; sunk = 0; up = false; at = 2; typed = 0; hot.again(); count(0); group.visible = false }
  return {
    group, reset,
    update(t, dt, { on, tall, splash }) {
      if (on && !up && !group.visible) { T = 0; sunk = 0 } up = on
      if (on) { wasT = T; T += dt; sunk = max(0, sunk - dt / 0.5) } else if (group.visible) { wasT = T; sunk += dt / 0.62; if (sunk >= 1) { reset(); return } } else return
      group.visible = true; all.position.y = -9.5 * sunk * sunk * (1.6 - 0.6 * sunk)
      const hit = (i) => (T > LANDS[i] ? exp(-(T - LANDS[i]) * 9) * cos((T - LANDS[i]) * 34) : 0), thud = hit(2), taps = hit(0) + hit(1) + hit(3) + hit(4), fixed = ss(DONE - 0.05, DONE + 0.2, T), loud = voice(T), spot = tall ? PHONE : WIDE
      const rise = (o, k, dip, s) => { o.position.set(s[0], lerp(dip, s[1], spring(k)), s[2]); o.rotation.set(0, s[3], 0); o.scale.setScalar(s[4]) }

      rise(old, T / 0.75, -6.5, spot.old); rise(made, (T - 0.12) / 0.75, -7, spot.made); made.visible = !tall; foot2.visible = !!tall; const sheet = tall ? old : made
      sheet.rotation.z = sin(t * 0.7) * 0.004 + thud * 0.02; sheet.rotation.x = -abs(thud) * 0.05 - taps * 0.008; sheet.position.y -= max(0, thud) * 0.12
      top.rotation.z = tall ? lerp(-0.045 + sin(t * 1.3) * 0.006, 0, ss(LANDS[0] - 0.05, LANDS[0] + 0.05, T)) : -0.05 + sin(t * 1.1) * 0.009; M0.color.setScalar(tall ? lerp(0.74, 1, fixed) : 0.7); if (tall) foot.material.color.set(PAPER).multiply(M0.color)
      // the errors shake while the client names them. On a phone they are knocked off their rows and float before the sheet, so that what was wrong can still be seen
      TAGS.forEach(([i, x, y, fx], n) => { const o = n ? wrong2 : wrong, q = tall ? clamp((T - LANDS[i]) / 0.55) : 0, drop = n ? 0 : H, sea = -(sheet.position.y - 0.12) / sheet.scale.y - drop; o.position.set(lerp(x, fx + (n ? 0 : W / 2), q), lerp(y, sea, q * q) + (q === 1 ? sin(t * 1.4 + n * 2) * 0.03 : 0), 0.02 + 1.5 * sin((q * PI) / 2)); o.rotation.set(-0.85 * q, 0, lerp(sin(t * (41 - n * 4)) * loud * 0.03, (n ? 0.12 : -0.14) + sin(t * 0.9 + n) * 0.05, q)); o.scale.setScalar(1 + 0.15 * q) })
      rise(desk.group, (T - 0.05) / 0.7, -4.2, spot.desk); desk.update(t, dt); desk.him.look(0.1 * loud, loud > 0.1 && T > 2 ? -0.28 : 0.05)
      rise(call, (T - 0.18) / 0.6, -4, spot.call); call.position.y += sin(t * 0.9) * 0.05
      rise(lost, (T - 0.25) / 0.5, -1.2, spot.lost); lost.rotation.set(-1.18 + sin(t * 1.2) * 0.05, 0, 0.1 + sin(t * 0.8) * 0.04); lost.position.y += sin(t * 1.5) * 0.04; lost.visible = !tall || T < LEAVES[2]
      ;[[old, W / 2, T > 0.1], [made, W / 2, T > 0.25 && !tall], [desk.group, 0, T > 0.4]].forEach(([o, , seen], i) => { const f = foams[i]; f.visible = seen && sunk < 0.05; f.position.set(o.position.x, 0.09, o.position.z - (i === 2 ? 0.35 * o.scale.x : 0)); f.rotation.y = o.rotation.y; f.scale.setScalar(o.scale.x) })
      if (splash && on && T < 0.6) for (const o of tall ? [old] : [old, made]) { const a = (rnd(t * 60 + o.id) - 0.5) * W; splash(group.position.x + o.position.x + a, 0.1, group.position.z + o.position.z + 0.2, 0.8) }

      // the rows: out of his screen, over in a bow, and home
      sheet.updateMatrix(); desk.group.updateMatrix(); Q1.copy(sheet.quaternion); Q0.copy(desk.group.quaternion); let sum = 0
      for (let i = 0; i < 5; i++) {
        const r = rows[i], k = (T - LEAVES[i]) / FLIES[i]; r.visible = k > 0; if (!r.visible) continue
        to.set(0, H * (1 - rowY(i)), 0.012).applyMatrix4(sheet.matrix); if (k < 1) { const q = k ** 1.5, bow = sin(q * PI); from.set(0, 0.98 + SH * (0.7 - i * 0.145), -0.8).applyMatrix4(desk.group.matrix); r.position.lerpVectors(from, to, q); r.position.y += bow * spot.bow; r.position.z += bow * 0.8; r.quaternion.slerpQuaternions(Q0, Q1, q).multiply(Q2.setFromEuler(E.set(0, 0, bow * 0.16))); r.scale.setScalar(lerp(0.36, sheet.scale.x, q ** 0.7) * (i === 2 ? 1 + bow * 0.25 : 1)) } else { r.position.copy(to); r.quaternion.copy(Q1); r.scale.setScalar(sheet.scale.x); sum += SUMS[i] }
        const beat = ss(0, 1, 1 - abs(((T - i * 0.13) % 5.2) - 3) / 0.16); ticks[i].scale.setScalar(max(0.001, spring((T - LANDS[i] - 0.03) / 0.35)) * (1 + (T > 2.5 ? 0.45 * beat : 0)))
        if (splash && i === 2 && wasT < LANDS[2] && T >= LANDS[2]) for (let j = 0; j < 5; j++) splash(group.position.x + sheet.position.x + (j / 4 - 0.5) * W, 0.1, group.position.z + sheet.position.z + 0.3, 1.3)
      }
      let n = 0; for (const i of ORDER) n += SUMS[i] * (i === 0 ? 1 : ss(0, i === 2 ? 0.24 : 0.12, T - LANDS[i])); count(Math.round(n / 100) * 100); total.visible = T > LANDS[0]; if (total.visible) { total.position.set(W * 0.41 - 0.72, H * (1 - TOTAL), 0.012).applyMatrix4(sheet.matrix); total.quaternion.copy(Q1); total.scale.setScalar(sheet.scale.x) }

      const jolt = (T - DONE) / 0.26; burst.visible = jolt > 0 && jolt < 1; if (burst.visible) { burst.position.set(0, H * (1 - rowY(2)), -0.05).applyMatrix4(sheet.matrix); burst.quaternion.copy(Q1); burst.scale.setScalar(sheet.scale.x * (0.96 + 0.2 * jolt)) }

      // the client talks: the head moves, the bars jump, the frame opens up
      const talk = loud * (0.6 + 0.4 * sin(T * 9)); body.position.set(sin(t * 0.8) * 0.02, -0.42, 0.01); face.position.set(sin(t * 0.8) * 0.03 + sin(T * 2.3) * 0.03 * loud, 0.23 + talk * 0.025, 0.02); face.rotation.z = sin(t * 0.8) * 0.02 + sin(T * 3.4) * 0.07 * loud
      const wide = 0.05 + loud * 0.09; gap.scale.set(CW + wide, CH + wide, 1); halo.scale.set(CW + wide + 0.09, CH + wide + 0.09, 1); halo.visible = gap.visible = loud > 0.05; for (let i = 0; i < 7; i++) bars[i].scale.set(0.045, 0.03 + 0.21 * loud * abs(sin(T * (11 + i * 1.7) + i * 2.1)), 1)

      // he types: the missing row first, then he goes over the others
      const turn = floor(max(0, T - 2.4) / 2.3), s = T < 2.4 ? T - 0.2 : (T - 2.4) % 2.3, row = T < 2.4 ? 2 : [3, 4, 0, 1, 2][turn % 5], len = clamp(floor(s * (T < 2.4 ? 8 : 6)), 0, ROWS[row][1].length); if (row !== at || len !== typed) { at = row; typed = len; hot.again() } hot.position.set(0, 0.98 + SH * (0.7 - at * 0.145), -0.9)

      // now and then a report goes from his screen to the client
      const p = T < 3.4 ? -1 : (T - 3.4) % 6.9; page.visible = p > 0 && p < 2.9; if (page.visible) { const a = ss(0, 0.8, p), b = ss(2.2, 2.9, p); from.set(0.2, 1.4, -0.85).applyMatrix4(desk.group.matrix); to.set(...spot.page); page.position.lerpVectors(from, to, a); to.copy(call.position); to.z += 0.15; page.position.lerp(to, b); page.position.y += sin(t * 2) * 0.03; page.rotation.set(0, spot.page[3] * (1 - b), 0.08 * sin(t * 1.4) * (1 - b)); page.scale.setScalar(lerp(0.2, spot.page[4], a) * (1 - b * 0.85)) }
    },
  }
}
/** The two errors: their row, where they stand on their half of the sheet, and where they float from its middle. */
const TAGS = [[1, W * 0.73, -H * rowY(1), 1.75], [3, W * 0.23, H * (1 - rowY(3)), -1.15]]
const Q2 = new THREE.Quaternion()
/** Where things stand when they are up: x, y, z, turn, size. On a phone the torn sheet itself is mended, because two do not fit. */
const WIDE = { old: [-6.6, -0.2, -9.2, 0.24, 1.08], made: [5.85, 0.45, -9, -0.2, 1.2], desk: [-1.4, 0.3, -5.4, 0, 1.6], call: [-0.35, 5.5, -8, -0.03, 1.3], lost: [-4.7, 0.14, -4.6, 0, 0.62], page: [2.35, 4.9, -7.6, -0.15, 1], bow: 1.5 }
const PHONE = { old: [2.95, 0.55, -9, -0.12, 0.97], made: [2.95, -9, -9, 0, 1], desk: [-0.3, 0.3, -5.2, 0, 1.08], call: [1.35, 7.15, -8.4, 0, 1.4], lost: [1.3, 0.14, -4, 0, 0.45], page: [-1, 4.4, -7.6, 0.1, 1], bow: 0.9 }
