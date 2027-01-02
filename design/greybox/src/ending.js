// The last thing on screen. Out of the black the visitor's light writes a thank you by hand, and the writing falls back into it. Then three knocks, and each one shows more of the sky. Then the light comes up over the edge of the Earth.
// One piece of music runs under all of it (dev/score/score.py, `ending`) and is written to these times: it thins to a breath for the three knocks, and comes home to F exactly at GO.
import { HAND } from './hand.js'
const TAU = Math.PI * 2, cl = (v) => Math.max(0, Math.min(1, v)), ss = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v) }, mix = (a, b, k) => a + (b - a) * k, rnd = (i) => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s) }
const MAIL = 'kartik.mehra919@gmail.com', WARM = '#ffb066'
// Seconds from the black. The light writes from A to WROTE, it stands until PULL, and from PULL to DOT all of it falls into one point. KN: the knocks. DAWN: the edge of the Earth begins to show. GO: the light breaks over it, with the last line.
export const BEATS = { A: 0.7, WROTE: 4.2, PULL: 6.45, DOT: 7.5, KN: [7.9, 8.8, 9.7], DAWN: 10.9, GO: 13.3, OFF: 17.4, CARD: 17.9 }
const CSS = `#end { background: #000; overflow: hidden; cursor: default; --d: 180px } #end canvas { position: absolute; inset: 0; width: 100%; height: 100% }
#end .e-say { position: absolute; left: 50%; top: 50%; translate: -50% -50%; margin: 0; text-align: center; text-wrap: balance; opacity: 0 }
#e-go { margin-top: -9vh !important; width: min(92vw, 15em); font-size: clamp(34px, min(5.6vw, 10.5vh), 128px); font-weight: 800; font-stretch: 116%; line-height: 1.04; letter-spacing: -.02em }
#end .heard { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); margin: 0 }
#end .last { position: absolute; inset: 0; opacity: 0 } #knock-back { position: absolute; left: 50%; top: 40%; translate: -50% -50%; width: var(--d); height: var(--d); border-radius: 50%; display: grid; place-items: center; text-align: center; text-decoration: none; color: ${WARM}; font-size: clamp(21px, 2.2vmax, 32px); font-weight: 650; line-height: 1.1; transition: color .18s } #knock-back:hover { color: #fff } #knock-back:focus-visible { outline: 2px solid #ecebe8; outline-offset: 10px }
#end .who { position: absolute; left: 0; right: 0; top: calc(40% + var(--d) / 2 + 4vh); text-align: center; padding: 0 16px } #end h1 { margin: 0; font-size: clamp(28px, 3.4vw, 54px); font-weight: 800; font-stretch: 122%; line-height: 1.05 } #end .role { margin: 8px 0 0; color: #a3a2a0; font-size: clamp(16px, 1.3vw, 20px) } #mail { margin: 14px 0 0; height: 1.5em; font-size: 16.5px; color: ${WARM}; user-select: text; opacity: 0; transition: opacity .3s } #mail.on { opacity: 1 }
#end nav { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 8px; margin-top: 1.4vh; font-size: 16.5px } #end nav > * { font: inherit; color: #ecebe8; background: none; border: 0; cursor: pointer; padding: 10px; text-decoration: none } #end nav > *:hover { text-decoration: underline; text-underline-offset: 4px } #end nav.small { margin-top: 0; font-size: 15px } #end nav.small > * { color: #a3a2a0 }`

export function makeEnding(root, lines, links) {
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }))
  root.innerHTML = `<canvas class="far" aria-hidden="true"></canvas><canvas class="near" aria-hidden="true"></canvas><canvas class="now" aria-hidden="true"></canvas><p class="heard">Thank you for watching.</p>${lines.map((l) => `<p class="e-say" id="e-go">${l}</p>`).join('')}<div class="last" hidden><a id="knock-back" href="mailto:${MAIL}?subject=Knock%20knock">Knock<br>back</a><div class="who"><h1>Kartik Mehra</h1><p class="role">AI engineer, New York</p><p id="mail" role="status"></p><nav aria-label="Find Kartik">${links.map(([n, to]) => `<a href="${to}"${to.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${n}</a>`).join('')}</nav><nav class="small" aria-label="More"><button id="e-facts" type="button">Everything about Kartik</button><button id="again" type="button">Watch it again</button></nav></div></div>`
  const [far, near, c] = root.querySelectorAll('canvas'), say = root.querySelector('.e-say'), card = root.querySelector('.last'), mail = root.querySelector('#mail'), { A, WROTE, PULL, DOT, KN, DAWN, GO, OFF, CARD } = BEATS; let x = c.getContext('2d'), W = 0, H = 0, R1, y, next = 0, sky = []
  root.querySelector('#knock-back').addEventListener('click', () => { mail.textContent = MAIL; mail.classList.add('on') }) // for whoever has no mail app set up
  const size = () => { if (W === innerWidth && H === innerHeight) return; const d = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); R1 = Math.max(62, Math.min(W, H) * 0.105); root.style.setProperty('--d', R1 * 2 + 'px'); for (const e of [far, near]) { e.width = c.width; e.height = c.height } y = far.getContext('2d'); y.scale(d, d); kept = still = whole = false; lay(); paint(d); sky = [0, 1, 2].map((i) => stars(i, d)) }
  /** A pen stroke along a circle, thin at both ends. */
  function pen(cx, cy, r, a0, a1, w, col, al, seed) { if (al <= 0.003 || r < 2) return; const n = Math.max(8, Math.ceil((Math.abs(a1 - a0) * r) / 7)); x.fillStyle = col; x.globalAlpha = al; x.beginPath(); for (const s of [1, -1]) for (let j = 0; j <= n; j++) { const k = (s > 0 ? j : n - j) / n, a = mix(a0, a1, k), q = r + Math.sin(a * 3 + seed) * r * 0.002 + (s * w * (0.35 + 0.65 * Math.sin(k * Math.PI)) * (0.75 + 0.25 * Math.sin(a * 5 + seed))) / 2; x[s > 0 && !j ? 'moveTo' : 'lineTo'](cx + Math.cos(a) * q, cy + Math.sin(a) * q) } x.fill(); x.globalAlpha = 1 }
  function glow(px, py, r, al) { const g = x.createRadialGradient(px, py, 0, px, py, r); for (let i = 0; i <= 24; i++) { const k = (i / 24) ** 2, w = Math.exp(-k * 26), a = (0.8 * Math.exp(-k * 11) + 0.2 * Math.exp(-k * 3.2)) * (1 - k) ** 1.5; g.addColorStop(k, `rgba(255,${(176 + 60 * w) | 0},${(102 + 108 * w) | 0},${(a * al).toFixed(4)})`) } x.globalCompositeOperation = 'lighter'; x.fillStyle = g; x.fillRect(px - r, py - r, 2 * r, 2 * r); x.globalCompositeOperation = 'source-over' }
  const set = (e, v) => { v = v.toFixed(3); if (e.v !== v) { e.v = v; e.style.opacity = v } }
  /** The sky, dot by dot, in three parts: one for each knock. The band of the Milky Way comes with the last two. */
  function stars(part, d) {
    const e = document.createElement('canvas'), q = e.getContext('2d'); e.width = W * d; e.height = H * d; q.scale(d, d); q.fillStyle = '#ecebe8'
    const area = (W * H) / 1.15e6, big = Math.max(1, H / 1000), dot = (i, px, py, r, al) => { q.globalAlpha = al; q.beginPath(); q.arc(px, py, r * big, 0, TAU); q.fill() }, s = part * 9999
    for (let i = 0; i < [170, 330, 620][part] * Math.sqrt(area) * (area > 1 ? 1.25 : 1); i++) { const b = rnd(s + i * 3.1) ** 7; dot(i, rnd(s + i * 1.7 + 5) * W, rnd(s + i * 2.3 + 9) * H, 0.55 + b * 1.7, 0.45 + 0.55 * rnd(s + i + 2)) }
    const L = Math.hypot(W, H), a = W > H ? -0.42 : -0.95
    if (part) for (let i = 0; i < [0, 5000, 15000][part] * Math.sqrt(area); i++) { // thick in the middle, torn by dark lanes
      const u = rnd(s + i * 1.3 + 1) - 0.5, g = (rnd(s + i * 2.9) + rnd(s + i * 4.7) + rnd(s + i * 7.3) - 1.5) / 1.5, bulge = 0.5 + 0.9 * Math.exp(-((u - 0.08) ** 2) * 26), v = g * 0.17 * bulge, lane = Math.abs(v - 0.012 * Math.sin(u * 21) - 0.008 * Math.sin(u * 57)); if (lane < 0.013 * bulge * (0.6 + 0.6 * Math.sin(u * 33 + 1)) && rnd(i + s) < 0.85) continue
      const px = W / 2 + Math.cos(a) * u * L * 1.1 - Math.sin(a) * v * L, py = H * 0.4 + Math.sin(a) * u * L * 1.1 + Math.cos(a) * v * L; dot(i, px, py, 0.4 + 0.6 * rnd(s + i * 5.1) ** 4, (0.24 + 0.66 * rnd(s + i * 6.1) ** 2) * (1 - 0.55 * Math.abs(g)))
    }
    return e
  }
  /** Where every point of the handwriting stands on this screen, and when the light is there. On an upright phone it takes two lines. */
  let pts = []
  function lay() {
    const tall = W < H * 0.9, row = (w) => (tall && w > 1 ? 1 : 0), box = [[1e9, -1e9], [1e9, -1e9]]; for (const s of HAND) for (let i = 1; i < s.length; i += 3) { const b = box[row(s[0])]; b[0] = Math.min(b[0], s[i]); b[1] = Math.max(b[1], s[i]) }
    const k = tall ? (W * 0.84) / Math.max(box[0][1] - box[0][0], box[1][1] - box[1][0]) : Math.min((W * 0.72) / 4437, (H * 0.52) / 830); pts = []; let t = 0, last
    for (const s of HAND) { const r = row(s[0]), mid = (box[r][0] + box[r][1]) / 2; for (let i = 1; i < s.length; i += 3) { const p = { x: W / 2 + (s[i] - mid) * k, y: H / 2 + (s[i + 1] + (tall ? (r ? 360 : -360) : 0)) * k, w: Math.max(0.55, s[i + 2] * k), up: i === 1, t: 0 }; if (last) { const d = Math.hypot(p.x - last.x, p.y - last.y) / k; t += p.up ? 14 * Math.sqrt(d) * (last.word === s[0] ? 0.55 : 1) : d } p.t = t; last = Object.assign(p, { word: s[0] }); pts.push(p) } }
    for (const p of pts) { const u = p.t / t; p.t = A + (WROTE - A) * (u + 0.022 * Math.sin(u * TAU * 4)); p.far = Math.hypot(p.x - W / 2, p.y - H / 2) / Math.hypot(W / 2, H / 2) }
  }
  /** The handwriting: each bit of line glows as the light leaves it and cools to chalk, and at PULL all of it falls into the middle, the nearest first. */
  function write(t) {
    const fall = t > PULL, cx = W / 2, cy = H / 2; x.lineCap = 'round'; let nib = pts[0], px, py
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]; if (p.t > t) { const o = pts[i - 1] || p, k = cl((t - o.t) / (p.t - o.t || 1)); nib = { x: mix(o.x, p.x, k), y: mix(o.y, p.y, k) - (p.up ? Math.sin(k * Math.PI) * 6 : 0) }; break } nib = p
      let qx = p.x, qy = p.y, w = p.w, hot = Math.exp(-(t - p.t) * 2.6)
      if (fall) { const k = cl((t - PULL - p.far * 0.42) / 0.62) ** 2.6, a = k * 1.5, dx = (p.x - cx) * (1 - k), dy = (p.y - cy) * (1 - k); qx = cx + dx * Math.cos(a) - dy * Math.sin(a); qy = cy + dx * Math.sin(a) + dy * Math.cos(a); w *= 1 - 0.75 * k; hot = Math.max(hot, Math.min(1, k * 2.2)); if (k >= 1) { px = qx; py = qy; continue } }
      if (!p.up) { x.strokeStyle = `rgb(${mix(236, 255, hot) | 0},${mix(235, 190, hot) | 0},${mix(232, 120, hot) | 0})`; x.lineWidth = w * 2; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke() } px = qx; py = qy
    }
    return nib
  }
  /** The edge of the Earth, black against the stars, and the visitor's light coming up behind it. Drawn once for this screen, in parts that are then only brought up: the ground, its edge in the first light, the same edge in full light, and the light itself. */
  let art; const level = (rest) => H * mix(0.8, W < H * 0.9 ? 0.95 : 0.9, rest)
  function paint(d) {
    const top = level(0), R = Math.max(W * 1.15, H * 1.3), m = Math.min(W, H), over = 24, tallest = Math.ceil(H - top + over), T = -Math.PI / 2, screen = x, reach = m * 1.25
    const page = (w, h, k, fn) => { const e = document.createElement('canvas'); e.width = w * k; e.height = h * k; x = e.getContext('2d'); x.scale(k, k); fn(); x = screen; return e }, cx = W / 2, cy = over + R
    const edge = (wide, lit) => page(W, tallest, d, () => {
      const along = (al, rgb) => { const g = x.createLinearGradient(cx - wide, 0, cx + wide, 0); for (let i = 0; i <= 16; i++) { const k = Math.abs(i / 8 - 1); g.addColorStop(i / 16, `rgba(${rgb},${(al * (1 - k) ** 1.8).toFixed(4)})`) } return g }, a = Math.asin(Math.min(1, wide / R)); x.globalCompositeOperation = 'lighter'
      for (const [off, w, al, rgb] of [[3, 16, 0.1, '255,150,70'], [1.5, 6, 0.3, '255,176,102'], [0, 1.8, 1, '255,232,205']]) { x.strokeStyle = along(al, rgb); x.lineWidth = w * (0.6 + 0.4 * (m / 800)); x.beginPath(); x.arc(cx, cy, R + off, T - a, T + a); x.stroke() }
      x.lineCap = 'round'; x.strokeStyle = '#ecebe8'; for (let i = 0; i < 90; i++) { // the ground just inside the edge, in pen strokes, where the light grazes it
        const u = rnd(i + 400) * 2 - 1, q = rnd(i + 500) ** 1.7, r = R - 5 - q * H * 0.085, mid = T + (u * wide * 0.85) / R, l = ((0.03 + 0.1 * rnd(i + 600)) * W) / R; x.globalAlpha = 0.5 * lit * (1 - q) ** 1.5 * (1 - Math.abs(u)) ** 1.3; x.lineWidth = (0.8 + rnd(i + 700) * 1.1) * Math.max(1, H / 1000); x.beginPath(); x.arc(cx, cy, r, mid - l / 2, mid + l / 2); x.stroke() }
      if (lit === 1) { const w = W * 0.5, g = x.createLinearGradient(cx - w, 0, cx + w, 0); for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, `rgba(255,214,170,${(0.5 * (1 - Math.abs(i / 6 - 1)) ** 3).toFixed(4)})`); x.globalAlpha = 1; x.fillStyle = g; x.fillRect(cx - w, over - 0.8, 2 * w, 1.6) }
    })
    art = { over, tallest, reach, ground: page(W, tallest, d, () => { x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.fill() }), first: edge(W * 0.3, 0.35), full: edge(W * 0.62, 1), light: page(2 * reach, reach + tallest, 0.5, () => { glow(reach, reach, m * 0.85, 1); glow(reach, reach, reach, 0.34) }) }
  }
  /** up: how far the dawn is, out: how far the light is out, rest: how far it has sunk to make room for the card. */
  function earth(up, out, rest) {
    const top = level(rest), { over, tallest, reach, ground, first, full, light } = art, put = (e, al) => { if (al > 0.003) { x.globalAlpha = al; x.drawImage(e, 0, top - over, W, tallest) } }, k = mix(0.3, 1, out) * (1 - 0.3 * rest)
    x.globalCompositeOperation = 'lighter'; x.globalAlpha = (0.25 * up + 0.75 * out) * (1 - 0.15 * rest); x.drawImage(light, W / 2 - reach * k, top - reach * k, 2 * reach * k, (reach + tallest) * k)
    x.globalCompositeOperation = 'source-over'; put(ground, Math.min(1, up * 5)); x.globalCompositeOperation = 'lighter'; put(first, up * (1 - out)); put(full, out); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1
  }
  /** The button's own ring, in the visitor's colour. Now and then it is knocked on. */
  function ring(t, on, cx, cy) {
    if (on <= 0) return; const b = (t - CARD) % 9, a = t * 0.35; for (let i = 0; i < 4; i++) pen(cx, cy, R1 * (1 + (i - 1.5) * 0.022), a + i * 1.7, a + i * 1.7 + TAU * 0.93, 1.6 + rnd(i) * 2, WARM, on * (0.5 + 0.4 * rnd(i + 5)), i * 2)
    const k = Math.max(...[1, 1.9, 2.8].map((k) => (b > k ? 0.7 * Math.exp(-(b - k) * 3) : 0))); if (k > 0.01) glow(cx, cy, R1 * 2.6, 0.34 * k * on)
  }
  let kept = false, /* the sunrise stands still while its line is read */ still = false, whole = false // the edge of the Earth is at rest and has its own picture; the stars have theirs
  const behind = (al, z) => { far.style.opacity = al.toFixed(3); far.style.transform = `scale(${z.toFixed(5)})` }
  /** The picture, t seconds after the black. */
  function draw(t) {
    size(); const over = t > CARD + 1.3, on = ss(CARD, CARD + 1.1, t), cx = W / 2, mid = H / 2, m = Math.min(W, H), rest = ss(OFF, CARD + 1.2, t), cy = H * 0.4
    if (!kept || t > OFF) x.clearRect(0, 0, W, H); if (over && still) { ring(t, on, cx, cy); return } // by now only the ring moves
    const slow = 11.3 * (1 - (1 - cl((t - KN[0]) / 11.3)) ** 2) // the sky comes slowly closer, and has come to rest when the card is up
    // each knock is the light itself, struck: up at once, slowly down again. What it lights stays lit
    const z = 1 + 0.006 * slow; let f = 0; if (t > KN[0]) KN.forEach((k, i) => { const q = t - k; if (q <= 0) return; const hit = Math.min(1, q / 0.03) * Math.exp(-q * 3.4); f = Math.max(f, 0.7 * hit); if (t > DAWN) return; x.globalAlpha = Math.min(1, 0.46 * Math.min(1, q / 0.05) + 0.5 * hit); x.drawImage(sky[i], cx - (W / 2) * z, mid - (H / 2) * z, W * z, H * z) }); x.globalAlpha = 1
    if (t > DAWN && !over) { if (!whole) { whole = true; y.clearRect(0, 0, W, H); for (const s of sky) y.drawImage(s, 0, 0, W, H) } behind(mix(0.46, 1, ss(DAWN, GO + 1.5, t)) * (1 - 0.45 * rest), z) } // all the stars are out: from here on they are one picture, behind this one
    const held = t > GO + 1.7 && t < OFF; if (held !== !!kept) { const q = near.getContext('2d'); q.clearRect(0, 0, near.width, near.height); kept = held; if (held) { earth(1, 1, 0); q.drawImage(c, 0, 0); x.clearRect(0, 0, W, H) } }
    if (t > DAWN && !held) earth(ss(DAWN, GO + 0.6, t), ss(GO - 0.35, GO + 1.6, t), rest)
    if (t < DOT) {
      const nib = write(t), gone = ss(WROTE, WROTE + 0.6, t); if (gone < 1) { const al = ss(A - 0.45, A, t) * (1 - gone), r = 0.13 * m + 26; glow(nib.x, nib.y, r, al); glow(nib.x, nib.y, r * 2.6, 0.16 * al) }
    }
    if (t > PULL) { const in_ = ss(PULL + 0.25, DOT, t); if (t < KN[2] + 1.5) glow(cx, mid, 26 + 30 * f + 40 * in_ * Math.exp(-Math.max(0, t - DOT) * 5), Math.max(0.55 * in_ * (1 - ss(KN[2] + 0.1, KN[2] + 1.4, t)), Math.min(1, f * 1.6))); if (f > 0.004 && t < GO) { const big = Math.hypot(W, H) * 0.5; glow(cx, mid, big * (0.35 + 0.65 * f), 0.5 * f); glow(cx, mid, big * 0.22 * (0.5 + f), 0.7 * f) } }
    if (over) { still = true; near.getContext('2d').drawImage(c, 0, 0); x.clearRect(0, 0, W, H) } ring(t, on, cx, cy)
    set(say, ss(GO - 0.1, GO + 0.8, t) * (1 - ss(OFF - 0.6, OFF, t))); set(card, on); if (card.hidden !== !(on > 0)) card.hidden = !(on > 0)
  }
  return {
    draw, get done() { return !card.hidden },
    /** How many of the three knocks are due by t and not struck yet. */
    due(t) { let n = 0; while (next < 3 && t >= KN[next]) { next++; n++ } return n },
    reset() { next = 0; kept = still = whole = false; size(); near.getContext('2d').clearRect(0, 0, near.width, near.height); behind(0, 1); card.hidden = true; mail.textContent = ''; mail.classList.remove('on'); x.clearRect(0, 0, W, H); set(say, 0) },
  }
}
