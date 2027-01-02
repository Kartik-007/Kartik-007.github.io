// Everything drawn with a brush on top of the picture: arrows, the mouse and the finger. Each returns SVG text, drawn once.
import { rnd, TAU } from './util.js'

const WARM = '#ffb066', INK = '#050506', f1 = (v) => v.toFixed(1)
/** A stroke through points; w(t) is half its width along the way. dry: how many streaks of missing ink. */
export function brush(pts, w, fill, seed = 1, dry = 0) {
  const n = pts.length, L = [], R = [], side = (i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l] }
  for (let i = 0; i < n; i++) { const [x, y] = side(i), h = w(i / (n - 1)), a = h * (1 + (rnd(seed + i * 3.1) - 0.5) * 0.34), b = h * (1 + (rnd(seed + i * 5.7) - 0.5) * 0.34); L.push([pts[i][0] + x * a, pts[i][1] + y * a]); R.push([pts[i][0] - x * b, pts[i][1] - y * b]) }
  let s = `<path fill="${fill}" d="M${[...L, ...R.reverse()].map((p) => p.map(f1).join(' ')).join('L')}Z"/>`
  for (let j = 0; j < dry; j++) { const o = (rnd(seed + j * 9.3) - 0.5) * 1.3, from = Math.floor(n * (0.45 + rnd(seed + j) * 0.25)), to = Math.min(n - 1, from + Math.floor(n * (0.2 + rnd(seed + j * 2) * 0.3))), q = []; for (let i = from; i <= to; i++) { const [x, y] = side(i), h = w(i / (n - 1)) * o; q.push([pts[i][0] + x * h, pts[i][1] + y * h]) } if (q.length > 2) s += brush(q, (t) => Math.sin(t * Math.PI) * 1.1, INK, seed + j * 7) }
  return s
}
export const line = (x0, y0, x1, y1, bend = 0, n = 22) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, b = Math.sin(t * Math.PI) * bend, dx = x1 - x0, dy = y1 - y0; return [x0 + dx * t - dy * b, y0 + dy * t + dx * b] })
export const arc = (x, y, r, a0, a1, n = 60) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n, q = r * (1 + Math.sin(a * 3 + 1) * 0.012); return [x + Math.cos(a) * q, y + Math.sin(a) * q] })
const svg = (box, s) => `<svg viewBox="${box}" aria-hidden="true">${s}</svg>`, pen = (p, w = 2.6, seed = 1) => brush(p, (t) => w * (0.75 + 0.35 * Math.sin(t * 9 + seed)), WARM, seed)

/** The bold arrow, pointing right: one swept shaft and two quick strokes for the head. An ink edge keeps it readable on snow. */
export const arrow = () => { const s = (c) => brush(line(-42, 2, 27, 0, 0.035), (t) => 0.8 + 4.4 * t ** 0.55, c, 3, c === INK ? 0 : 2) + brush(line(7, -21, 33, 1, -0.05), (t) => 2.6 + 2.6 * Math.sin(t * 2.6), c, 7) + brush(line(33, -1, 6, 21, -0.05), (t) => 1.4 + 3.8 * (1 - t) ** 0.6, c, 11); return svg('-50 -32 100 64', `<g stroke="${INK}" stroke-width="5" stroke-linejoin="round">${s(INK)}</g>${s('currentColor')}`) }

/** A turn, clockwise, with its arrow head. */
const round = (x, y, r) => pen(arc(x, y, r, -1.1, 3.9, 40), 1.7, 4) + pen(line(x + Math.cos(3.9) * r - 9, y + Math.sin(3.9) * r + 4, x + Math.cos(3.9) * r + 1, y + Math.sin(3.9) * r - 1, 0, 6), 1.8, 6) + pen(line(x + Math.cos(3.9) * r + 5, y + Math.sin(3.9) * r + 10, x + Math.cos(3.9) * r + 1, y + Math.sin(3.9) * r - 1, 0, 6), 1.8, 8)
/** What to do with a mouse: click, move, hold or go round. */
function mouse(kind) {
  const body = Array.from({ length: 57 }, (_, i) => { const a = (i / 56) * TAU - Math.PI / 2, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * 17 * Math.abs(c) ** 0.72, Math.sign(s) * 25 * Math.abs(s) ** 0.72] })
  let g = kind === 'move' ? '' : `<path class="btn" fill="${WARM}" d="M-1.5 -23C-13 -24 -17 -16 -17 -5L-1.5 -5Z"/>`; g += pen(body, 1.7) + pen(line(-17, -4, 17, -4, 0.02), 1.3, 3) + pen(line(0, -24, 0, -5), 1.3, 5)
  if (kind === 'move') for (const d of [-1, 1]) g += pen(line(d * 26, 0, d * 42, 0, 0, 6), 1.7, d + 4) + pen(line(d * 35, -7, d * 43, 0, 0, 6), 1.7, d + 6) + pen(line(d * 35, 7, d * 43, 0, 0, 6), 1.7, d + 8)
  if (kind === 'hold') for (const i of [0, 1]) g += `<g class="ring">${pen(arc(-12, -19, 14 + i * 8, Math.PI * 0.98, Math.PI * 1.55, 14), 1.6, i + 2)}</g>`
  if (kind === 'letgo') g += pen(line(0, -32, 0, -47, 0, 6), 1.8, 4) + pen(line(-7, -40, 0, -48, 0, 6), 1.8, 6) + pen(line(7, -40, 0, -48, 0, 6), 1.8, 8)
  if (kind === 'circle') g += round(0, -1, 38)
  return g
}
/** The same with a finger. */
function finger(kind) {
  let g = `<path d="M-7 30C-16 20 -22 11 -19 7C-16 4 -11 8 -8 12L-8 -16C-8 -23 2 -23 2 -16L2 0C4 -3 9 -2 10 1C13 -1 17 0 18 4C21 3 24 5 24 9C24 20 22 25 19 31Z" fill="${INK}" stroke="${WARM}" stroke-width="3" stroke-linejoin="round"/>`
  if (kind === 'hold' || kind === 'click') g += `<g class="ring">${pen(arc(-3, -17, 15, Math.PI * 0.95, Math.PI * 2.05, 20), 1.6, 2)}</g>`; if (kind === 'hold') g += `<g class="ring">${pen(arc(-3, -17, 23, Math.PI * 1.05, Math.PI * 1.95, 20), 1.4, 3)}</g>`
  if (kind === 'move') for (const d of [-1, 1]) g += pen(line(d * 17 - 3, -17, d * 32 - 3, -17, 0, 6), 1.7, d + 4) + pen(line(d * 26 - 3, -23, d * 33 - 3, -17, 0, 6), 1.7, d + 6) + pen(line(d * 26 - 3, -11, d * 33 - 3, -17, 0, 6), 1.7, d + 8)
  if (kind === 'letgo') g += pen(line(-3, -30, -3, -47, 0, 6), 1.8, 4) + pen(line(-10, -40, -3, -48, 0, 6), 1.8, 6) + pen(line(4, -40, -3, -48, 0, 6), 1.8, 8)
  if (kind === 'circle') g += round(-3, -17, 27)
  return g
}
export const icon = (kind, touch) => svg('-46 -50 92 84', touch ? finger(kind) : mouse(kind)).replace('<svg', `<svg class="ic ${kind}"`)
/** The two buttons. Headphones, whose cups swell with the sound and which are crossed out when it is off; and a sheet of paper, for the version to read. */
const chalk = (p, w = 1.7, s = 1) => brush(p, (t) => w * (0.75 + 0.35 * Math.sin(t * 9 + s)), 'currentColor', s), cup = (d) => `<path class="cup" fill="currentColor" d="M${20 * d} 3C${21 * d} 1 ${12 * d} 0 ${12 * d} 3L${12 * d} 16C${12 * d} 19 ${19 * d} 19 ${20 * d} 15Z"/>`
export const phones = () => svg('-24 -24 48 48', chalk(arc(0, 3, 17, Math.PI, TAU, 30), 1.7, 2) + cup(-1) + cup(1) + `<g class="no">${brush(line(-19, 21, 19, -19), () => 4, INK, 5)}${chalk(line(-19, 21, 19, -19), 1.9, 5)}</g>`)
export const paper = () => { const go = (...q) => q.slice(1).map((b, i) => chalk(line(...q[i], ...b, 0.01, 10), 1.5, i + 3)).join(''); return svg('-24 -24 48 48', go([-14, -19], [6, -19], [15, -10], [15, 19], [-14, 19], [-14, -19]) + go([6, -19], [6, -10], [15, -10]) + [[-3, 9], [4, 9], [11, 3]].map(([y, x]) => chalk(line(-8, y, x, y), 1.2, y + 8)).join('')) }
export const tick = () => svg('-4 -4 38 36', pen(line(0, 14, 10, 26, 0, 6), 2.6, 3) + pen(line(9, 26, 30, 0, 0, 8), 2.6, 5))
/** The move itself, drawn large in the sky: a faint ring with a spark going round it clockwise, pulling a tail of light. */
export const ring = () => {
  const comet = brush(arc(0, 0, 100, -1.15, 0, 34), (t) => 0.3 + 3.6 * t ** 2.2, WARM, 5), star = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU, r = (i % 2 ? 5.4 : 10) * (1 + (rnd(i * 3.3) - 0.5) * 0.3); return `${f1(100 + Math.cos(a) * r)} ${f1(Math.sin(a) * r)}` }).join('L')
  return svg('-125 -125 250 250', `<g class="faint">${brush(arc(0, 0, 100, -1.5, TAU - 1.62, 110), (t) => 1.1 + 0.5 * Math.sin(t * 17), WARM, 9, 3)}</g><g class="goes">${comet}<circle cx="100" r="20" fill="${WARM}" opacity=".2"/><path d="M${star}Z" fill="${WARM}" stroke="${INK}" stroke-width="2.5" paint-order="stroke"/><circle cx="100" r="4.6" fill="#fff1dc"/></g>`).replace('<svg', '<svg class="round"')
}
/** The map itself, unfolded: four creased leaves of paper with the way from his city past the ship to the black hole on it, and the visitor's light where the way begins. */
export const chart = () => {
  const top = [[6, 17], [37, 6], [68, 17], [99, 6], [130, 17]], low = [[3, 77], [36, 65], [68, 78], [100, 65], [133, 77]], ink = (p, w = 1.1, s = 1) => brush(p, (t) => w * (0.7 + 0.5 * Math.sin(t * 7 + s)), INK, s), at = (i, u, v) => { const a = [0, 1].map((k) => top[i][k] + (top[i + 1][k] - top[i][k]) * u), b = [0, 1].map((k) => low[i][k] + (low[i + 1][k] - low[i][k]) * u); return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v] }
  let g = `<path d="M${[...top, ...[...low].reverse()].map((p) => p.join(' ')).join('L')}Z" fill="#ecebe8" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`
  for (const i of [1, 3]) { g += `<path d="M${[top[i], top[i + 1], low[i + 1], low[i]].map((p) => p.join(' ')).join('L')}Z" fill="#a9a8a6"/>`; for (let k = 0; k < 9; k++) g += ink([at(i, 0.02, 0.06 + k * 0.1), at(i, 0.16 + 0.16 * rnd(k + i * 7), 0.03 + k * 0.1)], 0.75, k + i) } // the leaves that turn away, in shadow
  for (let i = 0; i < 4; i++) g += ink(line(...top[i], ...top[i + 1], 0.015, 8), 1.5, i + 2) + ink(line(...low[i], ...low[i + 1], 0.015, 8), 1.7, i + 6); for (let i = 0; i < 5; i++) g += ink(line(...top[i], ...low[i], 0.01, 8), i % 4 ? 1.1 : 1.7, i + 11)
  for (const [u, h] of [[0.14, 0.13], [0.25, 0.24], [0.37, 0.4], [0.48, 0.2], [0.6, 0.29]]) { const a = at(0, u, 0.92), b = at(0, u, 0.92 - h); g += brush([a, b], () => 1.55, INK, u * 50) } // the city
  const way = [at(0, 0.5, 0.42), at(1, 0.1, 0.3), at(1, 0.6, 0.34), at(2, 0.1, 0.62), at(2, 0.6, 0.7), at(3, 0.1, 0.55)]; for (let i = 0; i < way.length - 1; i++) for (const t of [0.12, 0.62]) { const q = (k) => [0, 1].map((j) => way[i][j] + (way[i + 1][j] - way[i][j]) * k); g += ink([q(t), q(t + 0.28)], 1.15, i + t) }
  { const [x, y] = at(1, 0.62, 0.66); g += ink(arc(x, y, 7, -1, 5.4, 24), 1.3, 4) + ink(arc(x, y, 3.4, 0, TAU, 16), 0.8, 9) } // the ship's round door
  { const [x, y] = at(2, 0.5, 0.33); g += `<circle cx="${f1(x)}" cy="${f1(y)}" r="5.6" fill="${INK}"/>` + ink(arc(0, 0, 11, 0, TAU, 30).map(([a, b]) => [x + a, y + b * 0.3 - a * 0.25]), 0.95, 5) } // the years
  { const [x, y] = at(3, 0.58, 0.46); g += `<circle cx="${f1(x)}" cy="${f1(y)}" r="7.2" fill="${INK}"/>` + ink(arc(x, y, 10.4, 0.3, 6.1, 30), 1.5, 8) + ink(line(x - 16, y + 3, x + 16, y - 3, 0.05, 10), 1.2, 3) } // the black hole
  const [x, y] = at(0, 0.44, 0.36), star = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU, r = (i % 2 ? 4.4 : 8.6) * (1 + (rnd(i * 3.3) - 0.5) * 0.3); return `${f1(Math.cos(a) * r)} ${f1(Math.sin(a) * r)}` }).join('L')
  return svg('-3 -3 142 90', `${g}<g class="you" transform="translate(${f1(x)} ${f1(y)})"><path d="M${star}Z" fill="${WARM}" stroke="${INK}" stroke-width="2.6" paint-order="stroke" stroke-linejoin="round"/></g>`)
}
/** One knock to come, and one that has landed. */
export const mark = (seed) => svg('-18 -18 36 36', `<g class="todo">${brush(arc(0, 0, 13, -1.4, 4.75, 30), () => 1.5, WARM + 'aa', seed)}</g><g class="hit">${brush(arc(0, 0, 13, -1.4, 4.75, 30), () => 3.8, WARM, seed)}<circle r="6" fill="${WARM}"/></g>`)
