// The pointer: a small spark drawn by hand. A few drawings a second, like everything else in the film, but it is always exactly where you point.
// It wobbles when it rests, stretches into a comet when it moves, burns brighter while you hold, opens up over things that answer, and knocks when you click.
import { clamp, lerp, rnd, TAU } from './util.js'

const SIZE = 132, MID = SIZE / 2, WARM = '#ffb066', HOT = '#fff1dc', INK = '#0a0a0b'
export function makeCursor(canvas) {
  const k = Math.min(2, Math.max(1, devicePixelRatio || 1)), x = canvas.getContext('2d'); canvas.width = canvas.height = SIZE * k; canvas.style.width = canvas.style.height = SIZE + 'px'; x.scale(k, k); x.lineCap = x.lineJoin = 'round'
  const s = { px: null, py: 0, vx: 0, vy: 0, at: 0, frame: 0, hold: 0, open: 0, knock: 9, turn: 0 }
  const wob = (i, f) => rnd(i * 12.9 + f * 4.7) - 0.5
  /** A stroke that starts thin, swells and ends thin, like a nib. */
  const nib = (x0, y0, x1, y1, w, bend = 0) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, mx = (x0 + x1) / 2 + nx * bend, my = (y0 + y1) / 2 + ny * bend; x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo(mx + nx * w, my + ny * w, x1, y1); x.quadraticCurveTo(mx - nx * w, my - ny * w, x0, y0); x.fill() }
  function flame(r, long, f) { // a rough star; `long` pulls its tail out along -x
    x.beginPath(); const n = 14
    for (let i = 0; i <= n; i++) { const j = i % n, a = (j / n) * TAU, tip = j % 2 ? 0.52 : 1, back = Math.max(0, -Math.cos(a)) ** 3, q = r * (tip + wob(j, f) * 0.26) * (1 + back * long); const X = Math.cos(a) * q, Y = Math.sin(a) * q * (1 - 0.28 * clamp(long / 2.5)); i ? x.lineTo(X, Y) : x.moveTo(X, Y) }
    x.closePath()
  }
  function draw() {
    const f = ++s.frame, v = Math.hypot(s.vx, s.vy), long = clamp((v - 90) / 900) * 2.6 + s.hold * 0.5, dir = v > 60 ? Math.atan2(s.vy, s.vx) : s.dir ?? -Math.PI / 2; s.dir = dir
    x.clearRect(0, 0, SIZE, SIZE); x.save(); x.translate(MID, MID)
    if (s.open > 0.02) { // over something that answers: short strokes all round, slowly turning
      s.turn += 0.09; x.fillStyle = WARM; const n = 9, R = 13 + 7 * s.open; for (let i = 0; i < n; i++) { const a = s.turn + (i / n) * TAU + wob(i, f) * 0.09, l = (5 + 3 * rnd(i * 3 + f)) * s.open, w = 1.5; x.fillStyle = INK; nib(Math.cos(a) * (R - 1), Math.sin(a) * (R - 1), Math.cos(a) * (R + l + 1.5), Math.sin(a) * (R + l + 1.5), w + 1.3); x.fillStyle = WARM; nib(Math.cos(a) * R, Math.sin(a) * R, Math.cos(a) * (R + l), Math.sin(a) * (R + l), w) }
    }
    if (s.knock < 5) { // knock: three little arcs on each side, spreading
      const q = s.knock / 5; for (const side of [-1, 1]) for (let i = 0; i < 3; i++) { const R = 15 + q * 26 + i * 6, a = side > 0 ? 0 : Math.PI, w = 0.5 - i * 0.09; if (s.knock < i) continue; for (const [c, lw] of [[INK, 4.6], [WARM, 2.4 * (1 - q * 0.6)]]) { x.strokeStyle = c; x.lineWidth = lw; x.globalAlpha = 1 - q; x.beginPath(); x.arc(0, 0, R + wob(i, f) * 2, a - w, a + w); x.stroke() } x.globalAlpha = 1 } s.knock++
    }
    x.rotate(dir)
    if (long > 0.25) for (let i = 0; i < 4; i++) { const y = (i - 1.5) * 4 + wob(i, f) * 3, a = 10 + rnd(i + f * 3) * 8, l = (9 + 15 * rnd(i * 7 + f)) * clamp(long, 0, 1.6); x.fillStyle = INK; nib(-a + 1, y, -a - l - 2, y * 0.7, 2.6); x.fillStyle = WARM; nib(-a, y, -a - l, y * 0.7, 1.2) } // speed lines
    const r = lerp(8.6, 10.4, s.hold) * (1 - 0.15 * s.open); flame(r, long, f); x.lineWidth = 5; x.strokeStyle = INK; x.stroke(); x.fillStyle = WARM; x.fill()
    flame(r * lerp(0.5, 0.62, s.hold), long * 0.6, f + 3); x.fillStyle = HOT; x.fill()
    x.rotate(-dir); x.fillStyle = INK; for (let i = 0; i < 3; i++) { const o = 1.5 + i * 1.9; nib(o - 1, r * 0.55 - i * 1.5, o + 2.4, r * 0.2 - i * 1.3, 0.55) } // shading on its lower right
    x.restore()
  }
  return {
    move(px, py, t = performance.now()) { canvas.parentElement.style.translate = `${px}px ${py}px`; if (s.px !== null) { const dt = Math.max(4, t - s.t) / 1000, q = 0.4; s.vx = lerp(s.vx, (px - s.px) / dt, q); s.vy = lerp(s.vy, (py - s.py) / dt, q) } s.px = px; s.py = py; s.t = t },
    knock() { s.knock = 0; s.at = 0 },
    update(t, { hold, over }) { if (t - s.at < 1 / 14 || canvas.parentElement.hidden) return; s.at = t; s.vx *= 0.72; s.vy *= 0.72; s.hold = lerp(s.hold, hold ? 1 : 0, 0.5); s.open = lerp(s.open, over ? 1 : 0, 0.55); draw() },
  }
}
