// The map: a drawn page over the film that says where you are and takes you anywhere. The ship comes closer to show its doors, and the hold its crates.
// Pictures and the places of the doors come from the film itself (window.MAP, made by dev/mapshots.mjs). Everything is laid out in pixels here, because the lines have to meet the pictures.
import { brush, line, arc } from './brush.js'
import { PROJECTS, HOLD } from './story.js'
import { clamp, lerp, rnd, TAU } from './util.js'

const WARM = '#ffb066', CHALK = '#ecebe8', INK = '#050506', GREY = '#8f8e8b', calm = matchMedia('(prefers-reduced-motion: reduce)').matches
// Space is where the way forks: it is the view above Earth, and the three places in it can be visited in any order. light: where in its picture the visitor's light is. brief: the kind, on a phone.
const PLACES = [
  { id: 'room', name: 'My room', kind: 'Where it starts', light: [0.78, 0.5] },
  { id: 'city', name: 'New York', kind: 'Home', light: [0.5, 0.52] },
  { id: 'space', name: 'Space', kind: 'Earth, the ship, the years and the black hole', brief: 'The view above Earth', light: [0.5, 0.12] },
  { id: 'ship', name: 'The ship', kind: 'Everything I built', light: [0.5, 0.525] },
  { id: 'water', name: 'The years', kind: 'My career', light: [0.5, 0.42] },
  { id: 'canyon', name: 'The black hole', kind: 'The ending starts here', light: [0.52, 0.42] },
  { id: 'home', name: 'The knock', kind: 'How it ends', light: [0.72, 0.6] },
]
// The way from place to place: where each line leaves one picture and meets the next, and how far it bends. First on a wide screen, then on a phone.
const WAYS = [
  ['room', 'city', [[0.78, 0.5], [0.5, 0.52], 0.2], [[0.78, 0.5], [0.42, 0.5], 0.16]],
  ['city', 'space', [[0.5, 0.52], [0.47, 0.13], 0.22], [[0.42, 0.5], [0.57, 0.18], 0.27]],
  ['space', 'ship', [[0.47, 0.06], [0.9, 0.85], -0.14], [[0.5, 0.05], [0.5, 0.97], 0.02]],
  ['space', 'water', [[0.55, 0.12], [0.02, 0.5], 0.14], [[0.57, 0.1], [0.62, 0.99], 0.34]],
  ['space', 'canyon', [[0.52, 0.05], [0.04, 0.66], 0.13], [[0.43, 0.1], [0.3, 0.86], -0.34]],
]
const CSS = `
#map { position: fixed; inset: 0; z-index: 5; background: var(--void); color: var(--chalk); overflow: hidden; overflow: clip; cursor: default; outline: 0; opacity: 0; transition: opacity .2s; user-select: none; -webkit-user-select: none; touch-action: manipulation; -webkit-tap-highlight-color: transparent }
#map.up { opacity: 1 } #map *, #map { box-sizing: border-box } #map button { position: absolute; text-align: inherit; touch-action: manipulation }
#map .m-top { position: absolute; z-index: 3; inset: 0 0 auto; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; pointer-events: none; padding: calc(18px + env(safe-area-inset-top, 0px)) max(22px, env(safe-area-inset-right, 0px)) 0 max(22px, env(safe-area-inset-left, 0px)) }
#map h2 { margin: 0; font-size: calc(40px * var(--m)); font-weight: 800; font-stretch: 122%; line-height: 1; letter-spacing: -.005em; text-transform: uppercase; white-space: nowrap }
#map nav { display: flex; gap: 24px; pointer-events: auto } #map nav button, #map .m-go { position: relative; min-height: 44px; padding: 0 2px; font-size: max(15px, calc(17px * var(--m))); font-weight: 600; white-space: nowrap } #map nav button { margin-top: -9px } #map.tall nav { gap: 16px } #map.many b svg { display: none } #map nav svg { display: inline-block; vertical-align: -.22em; width: 1.7em; margin-right: .35em; transform: scaleX(-1) }
#map .m-go { position: absolute; z-index: 2; color: var(--you); right: max(22px, env(safe-area-inset-right, 0px)); bottom: calc(18px + env(safe-area-inset-bottom, 0px)); font-size: max(17px, calc(22px * var(--m))); font-weight: 750; font-stretch: 112% } #map .m-go svg { display: inline-block; vertical-align: -.15em; width: 1.6em; margin-left: .45em } #map.tall .m-go { right: auto; left: 50%; translate: -50% 0; bottom: calc(8px + env(safe-area-inset-bottom, 0px)) }
#map img { display: block; width: 100%; height: 100%; pointer-events: none; -webkit-user-drag: none } #map svg { display: block; overflow: visible } #map .m-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none }
#map .m-place { mix-blend-mode: lighten; transition: opacity .2s; animation: m-in .24s both; animation-delay: var(--d, 0s) } #map .m-place img, #map .m-ship { opacity: 1; transition: opacity .2s } #map .m-place.far img { opacity: .46 } #map .m-ship.far { opacity: .72 } #map .m-place:is(:hover, :focus-visible) img, #map .m-ship.lit { opacity: 1 }
#map .m-ship { position: absolute; left: 0; top: 0; transform-origin: 0 0; mix-blend-mode: lighten; pointer-events: none; transition: transform .3s cubic-bezier(.3, .1, .2, 1), opacity .2s } #map .m-ship.gone { opacity: 0 } #map .m-ship.set { transition: none }
#map .m-name { position: absolute; width: max-content; white-space: nowrap; text-shadow: 0 0 9px #000, 0 0 3px #000, 0 0 2px #000 } #map b { display: block; font-size: calc(var(--n) * 1px); font-weight: 800; font-stretch: 118%; line-height: 1.08; text-transform: uppercase; transition: color .12s } #map small { display: block; margin-top: .22em; font-size: max(13px, calc(var(--n) * .62px)); font-weight: 500; line-height: 1.25; color: #d2d1ce } #map .far small { color: #b4b3b0 } #map .far b { color: #c4c3c0 } #map .m-name i { display: block; margin-top: .25em; font-style: normal; font-size: max(14px, calc(var(--n) * .72px)); font-weight: 750; font-stretch: 112%; color: var(--you) }
#map button:is(:hover, :focus-visible) b, #map nav button:hover, #map .twin b { color: var(--you) } #map .m-door.been b, #map .m-crate.been b { color: var(--you) } #map .m-go:hover { color: var(--chalk) } #map b svg { display: inline-block; width: .8em; margin-left: .35em; vertical-align: -.02em }
#map .m-credit { position: absolute; z-index: 2; margin: 0; left: max(22px, env(safe-area-inset-left, 0px)); bottom: calc(12px + env(safe-area-inset-bottom, 0px)); font-size: 12px; color: #8f8e8b; pointer-events: auto }
#map button:focus-visible { outline: 0 } #map nav button:focus-visible, #map .m-go:focus-visible { outline: 2px solid var(--you); outline-offset: 2px } #map .m-name u { position: absolute; left: -2%; width: 104%; top: 100%; height: .5em; clip-path: inset(-50% 100% -50% 0); transition: clip-path .18s } #map button:is(:hover, :focus-visible, .twin) .m-name u { clip-path: inset(-50% 0) } #map .m-name u svg { width: 100%; height: 100% }
#map .m-hit { border-radius: 50% } #map .m-door::after { content: ''; position: absolute; inset: -6px -8px } #map .m-door, #map .m-crate, #map .m-pic { animation: m-in .2s .1s both } #map .m-door .m-name { position: relative } #map .m-pic { position: absolute; mix-blend-mode: lighten; pointer-events: none }
#map .m-crate { z-index: 1; display: flex; align-items: center; gap: calc(var(--n) * .7px); text-align: left } #map .m-crate > svg { flex: none } #map .m-crate .m-name { position: relative; width: auto; min-width: 0; white-space: normal } #map .m-crate b { text-wrap: balance }
#map .m-draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: m-draw .24s var(--d, 0s) ease-out forwards } #map .m-say { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
@keyframes m-draw { to { stroke-dashoffset: 0 } } @keyframes m-in { from { opacity: 0 } } @keyframes m-blink { 0%, 49% { visibility: visible } 50%, 100% { visibility: hidden } } @keyframes m-blink2 { 0%, 49% { visibility: hidden } 50%, 100% { visibility: visible } } #map .m-spark .a { animation: m-blink .44s steps(1) infinite } #map .m-spark .b { visibility: hidden; animation: m-blink2 .44s steps(1) infinite }
@media (prefers-reduced-motion: reduce) { #map, #map * { animation: none !important; transition: none !important } #map .m-draw { stroke-dashoffset: 0 } }
`
const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; if (tag === 'button') e.type = 'button'; return e }
const svg = (box, s, more = '') => `<svg viewBox="${box}" aria-hidden="true" ${more}>${s}</svg>`
const UNDER = svg('0 0 200 10', brush(line(2, 5, 198, 4, 0.006), (t) => 1.1 + 1.7 * Math.sin(t * 2.7), WARM, 4), 'preserveAspectRatio="none"'), TICK = svg('0 0 34 30', brush(line(1, 15, 11, 27, 0, 6), () => 2.6, WARM, 3) + brush(line(10, 27, 32, 1, 0, 8), (t) => 3 - t, WARM, 5))
const ARROW = svg('0 0 60 40', brush(line(3, 20, 52, 20, 0.03), (t) => 1 + 2.2 * t, 'currentColor', 3) + brush(line(37, 6, 56, 20, -0.05), () => 2.4, 'currentColor', 7) + brush(line(56, 19, 37, 34, -0.05), (t) => 2.8 - t, 'currentColor', 9))
/** One crate, drawn by hand: a box, its lid and foot, and the round window of the film's crates. */
const crate = (seed, been, size) => { const c = been ? WARM : CHALK, s = (a, w = 1.5, k = 0) => brush(a.length > 23 ? a : a.filter((_, i) => i % 7 === 0), (t) => w * (0.8 + 0.3 * Math.sin(t * 8 + k)), c, seed + k), at = rnd(seed) * 1.6 - 0.8; let g = `<rect x="-26" y="-21" width="52" height="42" fill="#17171a"/>`; g += s(line(-27, -21, 27, -21 + at, 0.01, 21), 1.5) + s(line(27, -21, 26, 21, 0.01, 21), 1.4, 2) + s(line(26, 21, -26, 21 + at, 0.01, 21), 1.6, 3) + s(line(-26, 21, -27, -21, 0.01, 21), 1.4, 4) + s(line(-26, -14, 26, -14, 0, 21), 0.6, 5) + s(line(-26, 14.5, 26, 14.5, 0, 21), 0.6, 6) + s(arc(0, 0, 9.6, 0.4, 0.4 + TAU, 26), 1.7, 7); g += been ? `<circle r="7" fill="${WARM}" opacity=".85"/>` : s(line(-6, 5, 5, -6, 0, 21), 0.9, 8) + s(line(-1, 7, 7, -1, 0, 21), 0.7, 9); for (let i = 0; i < 6; i++) g += s(line(13 + i * 2.1, -11, 12 + i * 2.1, 12, 0.02, 7), 0.4, 11 + i); return svg('-30 -25 60 50', g, `style="width:${size}px"`) }
/** The visitor: the small warm star of the cursor. Two drawings, swapped a few times a second. */
const spark = ([x, y], r) => { const star = (q, f, c, more = '') => `<path fill="${c}" ${more} d="M${Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU, k = q * ((i % 2 ? 0.52 : 1) + (rnd(i * 12.9 + f * 4.7) - 0.5) * 0.24); return `${(Math.cos(a) * k).toFixed(1)} ${(Math.sin(a) * k).toFixed(1)}` }).join('L')}Z"/>`, one = (f, c) => `<g class="${c}">${star(r, f, WARM, `stroke="${INK}" stroke-width="${r * 0.42}" stroke-linejoin="round" paint-order="stroke"`)}${star(r * 0.5, f + 3, '#fff1dc')}</g>`; return `<g class="m-spark" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="${r * 5}" fill="url(#m-glow)"/>${one(1, 'a')}${calm ? '' : one(6, 'b')}</g>` }
const GLOW = `<radialGradient id="m-glow"><stop offset="0" stop-color="${WARM}" stop-opacity=".55"/><stop offset=".45" stop-color="${WARM}" stop-opacity=".16"/><stop offset="1" stop-color="${WARM}" stop-opacity="0"/></radialGradient><radialGradient id="m-lit"><stop offset="0" stop-color="#ffd9a8" stop-opacity=".95"/><stop offset=".5" stop-color="${WARM}" stop-opacity=".62"/><stop offset="1" stop-color="${WARM}" stop-opacity=".2"/></radialGradient>`
/** Something drawn along a line that draws itself in: the ink is there, and a mask runs along the middle of it. */
let masks = 0; const drawn = (pts, ink, wide, delay = 0) => { const id = 'm-k' + masks++; return `<mask id="${id}" maskUnits="userSpaceOnUse" x="-50" y="-50" width="9000" height="9000"><path class="m-draw" pathLength="1" fill="none" stroke="#fff" stroke-width="${wide}" stroke-linejoin="round" style="--d:${delay}s" d="M${pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}"/></mask><g mask="url(#${id})">${ink}</g>` }
const cased = (pts, w, seed, c = WARM) => `<g stroke="${INK}" stroke-width="5" stroke-linejoin="round">${brush(pts, w, INK, seed)}</g>${brush(pts, w, c, seed, c === WARM ? 2 : 0)}`
const between = ([x0, y0], [x1, y1], from, to) => line(lerp(x0, x1, from), lerp(y0, y1, from), lerp(x0, x1, to), lerp(y0, y1, to), 0.004, 16)

export function makeMap({ root, onPick, onClose }) {
  const M = window.MAP || { pics: {} }, pic = (id) => M.pics[id] || { w: 16, h: 9 }, tallness = (id) => pic(id).h / pic(id).w, doors = M.pics.ship?.doors || [], small = Object.keys(PROJECTS).filter((id) => PROJECTS[id].hold)
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }))
  const box = el('section'); box.id = 'map'; box.hidden = true; box.tabIndex = -1; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'm-title')
  const top = el('div', 'm-top'), title = el('h2'), nav = el('nav'), back = el('button', '', `${ARROW}<span></span>`), shut = el('button', '', 'Close'), stage = el('div'), over = el('div'), ship = el('img', 'm-ship set'), ink = el('div'), go = el('button', 'm-go'); title.id = 'm-title'; nav.setAttribute('aria-label', 'Map'); nav.append(back, shut); top.append(title, nav); ship.alt = ''; ship.draggable = false; stage.append(over, ship, ink); box.append(top, stage, go, el('p', 'm-credit', 'City data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>. Piano: <a href="https://archive.org/details/SalamanderGrandPianoV3" target="_blank" rel="noopener">Salamander Grand Piano</a> by Alexander Holm, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>, edited')); root.append(box)
  let isOpen = false, view = 'all', now = {}, opener = null, asleep = [], timer, W = 0, H = 0, m = 1, tall = false
  const known = (s) => (s instanceof Set ? s : new Set(s || [])), image = (id) => (pic(id).src ? `<img src="${pic(id).src}" alt="" draggable="false">` : '')
  const px = (e, x, y, w, h) => { e.style.left = x + 'px'; e.style.top = y + 'px'; if (w) e.style.width = w + 'px'; if (h) e.style.height = h + 'px' }
  const words = (name, kind, { here, been, more = '' } = {}) => `<span class="m-name"><b>${name}${been ? TICK : ''}</b><small>${kind}</small>${here ? '<i>You are here</i>' : ''}<span class="m-say">${been ? ', visited' : ''}${more}</span><u>${UNDER}</u></span>`

  // ---------------------------------------------------------------- where things go
  /** Places on the whole map: the middle and width of each picture, and its name. side: where the name stands next to it. */
  function spots() {
    const end = now.seen.has('home') || now.at === 'home', out = {}, put = (id, x, y, w, side, dx = 0, dy = 0) => { const h = w * tallness(id); out[id] = { x: x - w / 2, y: y - h / 2, w, h, side, dx, dy } }
    if (tall) { // from his room at the bottom up to Space, and from there round both sides of the ship. The names have a fixed height, the pictures share what is left
      const n = clamp(H / 46, 15, 18), words = (...ids) => n * 2.35 + 6 + (ids.includes(now.at) ? n * 1.2 : 0), y0 = top.getBoundingClientRect().bottom, foot = end ? 74 : 0, text = [words('canyon', 'water'), words('ship'), words('space'), words('room', 'city')]
      const tops = 126 * tallness('water'), k = Math.min((H - y0 - 26 - foot - text.reduce((a, b) => a + b) - 40) / (tops + 254 * tallness('ship') + 270 * tallness('space') + 176 * tallness('room')), W / 390)
      let y = y0 + text[0]; const row = (h, after) => { const mid = y + (h * k) / 2; y += h * k + after; return mid }, r1 = row(tops, 10 + text[1]), r2 = row(254 * tallness('ship'), 20), r3 = row(270 * tallness('space'), 10 + text[2]), r4 = row(176 * tallness('room'), 0)
      put('canyon', W * 0.28, r1, 208 * k, 'over', 0, (208 * tallness('canyon') - tops) * k / 2); put('water', W * 0.78, r1, 126 * k, 'over'); put('ship', W / 2, r2, 254 * k, 'over'); put('space', W / 2, r3, 270 * k, 'under'); put('room', W * 0.26, r4, 176 * k, 'under'); put('city', W * 0.75, r4, 196 * k, 'under'); if (end) put('home', 22 + 62, H - 16 - 30, 124, 'right', 162)
    } else { // as it looks from up there: Earth below, the ship on the left, the black hole ahead, the years on the right
      const X = W / 1720, Y = H / 720, u = m; put('room', Math.max(196 * X, 22 + 158 * u), 478 * Y, 316 * u, 'under'); put('city', 560 * X, 562 * Y, 400 * u, 'under', 0, -10); put('space', 968 * X, 548 * Y, 420 * u, 'under', 0, -6); put('ship', 742 * X, 278 * Y, 510 * u, 'over', 0, 16); put('canyon', 1264 * X, 196 * Y, 420 * u, 'under', 34, -14); put('water', 1518 * X, 458 * Y, 300 * u, 'under', 0, -4); if (end) put('home', 22 + 100 * u, 176 * Y, 200 * u, 'under') }
    return out
  }
  const nearby = () => (tall ? 1 : clamp(m, 0.55, 3)), spot = (s, [x, y]) => [s.x + s.w * x, s.y + s.h * y]
  /** Which side of the ship a door's name stands on: the last door of each row on the right, the rest on the left, so that no two lines cross. */
  function sides() {
    const mid = (Math.min(...doors.map((d) => d[2])) + Math.max(...doors.map((d) => d[2]))) / 2, up = doors.filter((d) => d[2] < mid).sort((a, b) => a[1] - b[1]), low = doors.filter((d) => d[2] >= mid).sort((a, b) => a[1] - b[1])
    return { up, low, right: [up.at(-1), low.at(-1)].filter(Boolean), left: [...up.slice(0, -1).reverse(), ...low.slice(0, -1)] }
  }

  // ---------------------------------------------------------------- the three pages
  function whole() {
    const at = spots(), here = (id) => now.seen.has(id) || id === now.at, up = PLACES.filter((p) => at[p.id]); let s = '', i = 0
    for (let j = 0; j < 90; j++) { const r = 0.4 + rnd(j * 3.3) ** 3 * 1.1; s += `<circle cx="${(rnd(j * 1.7) * W).toFixed()}" cy="${(rnd(j * 2.9) * H).toFixed()}" r="${(r * nearby()).toFixed(2)}" fill="#77767a"/>` }
    for (const p of up) {
      const q = at[p.id], far = !here(p.id), own = p.id === 'ship', b = el('button', 'm-place' + (far ? ' far' : ''), (own ? '' : image(p.id)) + words(p.name, (tall && p.brief) || p.kind, { here: p.id === now.at, more: `${far ? ', not seen yet' : ''}${own ? '. Shows its doors' : ''}` })), n = b.querySelector('.m-name'); b.dataset.id = p.id; b.style.setProperty('--d', i++ * 0.03 + 's'); px(b, q.x, q.y, q.w, q.h)
      Object.assign(n.style, q.side === 'under' ? { top: `calc(100% + ${8 * nearby() + q.dy * nearby()}px)`, left: `calc(50% + ${q.dx * m}px)`, translate: '-50%', textAlign: 'center' } : q.side === 'over' ? { bottom: `calc(100% + ${4 - q.dy * m}px)`, left: '50%', translate: '-50%', textAlign: 'center' } : { top: '50%', left: q.dx - q.x + 'px', translate: '0 -50%', textAlign: 'left' })
      if (q.side === 'right' && tall) { n.style.whiteSpace = 'normal'; n.style.maxWidth = W - q.dx - 14 + 'px' }
      if (own) { b.onpointerenter = () => ship.classList.add('lit'); b.onfocus = () => ship.classList.toggle('lit', b.matches(':focus-visible')); b.onpointerleave = b.onblur = () => ship.classList.remove('lit') }
      b.onclick = () => (own ? show('ship') : p.id === now.at && p.id !== 'space' ? close() : pick(p.id) /* anywhere in space, the view above Earth is still somewhere to go */); over.append(b)
      if (p.id === 'room' || p.id === 'home') { const c = [[-0.01, -0.012], [1.008, -0.02], [1.012, 1.012], [-0.012, 1.02], [-0.01, -0.012]].map((v) => spot(q, v)); for (let j = 0; j < 4; j++) s += drawn(line(...c[j], ...c[j + 1], 0.004, 10), brush(line(...c[j], ...c[j + 1], 0.004, 14), (t) => (p.id === 'room' ? 1.5 : 1) * nearby() * (0.8 + 0.3 * Math.sin(t * 7 + j)), far ? '#8f8e8b' : CHALK, j + 2), 12 * nearby(), j * 0.05) }
    }
    const q = at.ship, k = q.w; if (doors.length) for (const [id, x, y, r] of doors) if (been(id)) s += `<circle cx="${q.x + x * k}" cy="${q.y + y * q.h}" r="${r * k * 0.86}" fill="url(#m-lit)"/>`
    WAYS.forEach(([from, to, wide, slim], j) => { // the way: a warm stroke between places you have been to, short dashes for what is still to come
      const [a, b, bend] = tall ? slim : wide, A = spot(at[from], a), B = spot(at[to], b), pts = line(...A, ...B, bend, 40), w = nearby() * (tall ? 0.8 : 1), wait = 0.04 + Math.min(j, 2) * 0.06
      if (here(from) && here(to)) s += drawn(pts, cased(pts, (t) => w * (1.7 + Math.sin(t * 9 + j * 2) * 0.55), j * 5 + 2), 16 * w, wait)
      else { const L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(2, Math.round(L / (30 * w))), fine = line(...A, ...B, bend, n * 6); let d = ''; for (let i = 0; i < n; i++) d += brush(fine.slice(i * 6 + 1, i * 6 + 5), () => 1.2 * w, GREY, i + j * 9); s += drawn(pts, d, 16 * w, wait) }
    })
    if (at.home) { const A = spot(at.home, [1.03, 0.8]), B = spot(at.room, [0.86, -0.05]); if (!tall) { const p = line(...A, ...B, -0.24, 30); s += drawn(p, now.at === 'home' ? cased(p, () => 1.5 * nearby(), 7) : brush(p, () => 1.1 * nearby(), GREY, 7), 14 * nearby(), 0.1) } }
    const me = PLACES.find((p) => p.id === now.at), door = now.room && doors.find((d) => d[0] === behind(now.room)); if (me && at[me.id]) s += spark(spot(at[me.id], door ? [door[1], door[2]] : me.light), 11 * (tall ? 0.85 : nearby()))
    place(q, here('ship')); lines(s)
  }
  /** The door a room is behind: its own, or the hold's. */
  const behind = (id) => (small.includes(id) ? 'hold' : id)
  const been = (id) => now.rooms.has(id) || (id === 'hold' && small.some((s) => now.rooms.has(s)))
  /** Puts the one picture of the ship where a page wants it. Its real size is that of the close view, so it is sharpest there. */
  function place({ x, y, w }, bright) { const big = near(); ship.style.width = big.w + 'px'; ship.style.height = big.h + 'px'; ship.style.transform = `translate(${x}px, ${y}px) scale(${w / big.w})`; ship.classList.toggle('far', !bright) }
  function near() {
    const a = tallness('ship'); if (tall) { const y0 = top.getBoundingClientRect().bottom + 12, foot = 56, line = clamp((H - y0 - foot - W * a * 0.94) / 6, 44, 62), h = Math.min(W * a, H - y0 - foot - line * 6 + W * a * 0.06), w = h / a, spare = Math.max(0, H - y0 - foot - line * 6 - h * 0.94); return { x: (W - w) / 2, y: y0 + spare * 0.4 + line * 3 - h * 0.03, w, h, line } }
    const w = Math.min((H * 0.93) / a, W - 2 * (13.8 * Math.max(15, 25 * m) + 44)); return { x: (W - w) / 2 + 10 * m, y: H * 0.525 - (w * a) / 2, w, h: w * a }
  }
  function closer() {
    const q = near(), { up, low, left, right } = sides(), u = nearby(); let s = '', me = ''; place(q, true)
    const add = ([id, dx, dy, r], put, j) => {
      const p = PROJECTS[id] || (id === 'hold' ? HOLD : { name: id, kind: '' }), c = [q.x + dx * q.w, q.y + dy * q.h], R = r * q.w, on = been(id), mine = !!now.room && behind(now.room) === id, b = el('button', 'm-door' + (on ? ' been' : ''), words(p.name, p.kind, { been: on, here: mine, more: id === 'hold' ? '. Shows what is in it' : '' })), hit = el('button', 'm-hit'); b.dataset.id = id; hit.tabIndex = -1; hit.setAttribute('aria-hidden', 'true'); px(hit, c[0] - R * 1.2, c[1] - R * 1.2, R * 2.4, R * 2.4)
      over.append(b, hit); const go = () => (id === 'hold' ? show('hold') : enter(id)); b.onclick = hit.onclick = go; const ring = `m-ring-${j}`, light = (v) => () => { b.classList.toggle('twin', v); const g = ink.querySelector('#' + ring); if (g) g.style.opacity = v ? 1 : 0 }; for (const e of [b, hit]) { e.onpointerenter = light(true); e.onfocus = () => light(e.matches(':focus-visible'))(); e.onpointerleave = e.onblur = light(false) }
      if (on) s += `<circle cx="${c[0]}" cy="${c[1]}" r="${R * 0.86}" fill="url(#m-lit)"/>`; s += `<g id="${ring}" style="opacity:0;transition:opacity .12s">${brush(arc(...c, R * 1.13, -1.2, 5.0, 70), (t) => u * (1.4 + 1.5 * Math.sin(t * 3)), WARM, j + 3)}</g>`; if (mine) me = spark(c, 11 * u)
      const [from, to] = put(b, c, R), pts = between(from, to, 0, 1); s += drawn(pts, `<g stroke="${INK}" stroke-width="${3.4 * u}">${brush(pts, () => 0.9 * u, INK, j)}</g>` + brush(pts, () => (on ? 1.25 : 0.95) * u, on ? WARM : '#c9c8c5', j), 10 * u, 0.08 + j * 0.025)
    }
    if (tall) { // names over the ship for the upper doors, under it for the lower ones, each stepping aside for the lines that pass it
      const y0 = q.y + q.h * 0.03 - q.line * 3, y1 = q.y + q.h * 0.97, step = (row, y, dir) => row.forEach((d, i) => add(d, (b, c, R) => { const x = i ? q.x + row[i - 1][1] * q.w + 13 : 22, k = dir > 0 ? i : row.length - 1 - i, ty = y + k * q.line; px(b, x, ty); b.style.maxWidth = W - x - 10 + 'px'; const h = b.offsetHeight; if (c[0] < x + 4) c = [x + 8, c[1]]; return dir > 0 ? [[c[0], ty + h + 1], [c[0], c[1] - R * 1.12]] : [[c[0], ty - 1], [c[0], c[1] + R * 1.12]] }, i + (dir > 0 ? 0 : 3)))
      step(up, y0, 1); step(low, y1, -1)
    } else {
      const column = (list, right) => { const ys = list.map((d) => q.y + d[2] * q.h), gap = 92 * u, lo = 118 * m; // as near its door's height as the others allow
        if (right) ys.forEach((_, i) => { ys[i] -= (i ? -10 : 34) * u }); else { const n = list.length, a = Math.max(lo, H * 0.155), z = H * 0.86; ys.forEach((_, i) => { ys[i] = n > 1 ? lerp(a, z, i / (n - 1)) : ys[i] }) } for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + gap)
        list.forEach((d, i) => add(d, (b, c, R) => { const x = right ? q.x + q.w * 1.0 : q.x - 4 * u; b.style.maxWidth = (right ? W - x : x) - 24 + 'px'; b.style.textAlign = right ? 'left' : 'right'; b.querySelector('.m-name').style.cssText = 'white-space:normal;width:auto;display:block'; b.querySelector('b').style.textWrap = 'balance'; px(b, 0, ys[i]); if (right) b.style.left = x + 'px'; else { b.style.left = 'auto'; b.style.right = W - x + 'px' } const h = b.querySelector('b').offsetHeight * 0.5, f = [right ? x - 14 * u : x + 14 * u, ys[i] + h], v = [f[0] - c[0], f[1] - c[1]], l = Math.hypot(...v); if (!right && (i === 0 || i === list.length - 1) && list.length > 2) { const k = i ? 1 : -1; return [f, [c[0] + (i ? -0.18 : -0.62) * R * 1.14, c[1] + k * (i ? 1.3 : 0.8) * R * 1.14]] } return [f, [c[0] + (v[0] / l) * R * 1.14, c[1] + (v[1] / l) * R * 1.14]] }, i + (right ? 4 : 0))) }
      column(left, false); column(right, true)
    }
    lines(s + me)
  }
  function crates() {
    const u = nearby(), n = small.length, y0 = top.getBoundingClientRect().bottom, many = n > 6, a = tallness('hold'), p = el('div', 'm-pic', image('hold')); let s = '', q, X, Y, w, h, cols
    if (tall) { const ph = many ? 170 : 270; q = { w: ph / a, h: ph, x: (W - ph / a) / 2, y: y0 - 4 }; cols = many ? 2 : 1; X = many ? 16 : Math.max(22, W / 2 - 140); Y = q.y + ph * 0.96; w = (W - X * 2 + (many ? 8 : 0)) / cols; h = Math.min(92, (H - Y - 62) / Math.ceil(n / cols)) } else { const pw = Math.min(700 * m, W * 0.42); q = { w: pw, h: pw * a, x: 10 * m, y: H * 0.53 - (pw * a) / 2 }; cols = n <= 4 ? 2 : n <= 12 ? 3 : 4; X = q.x + pw * 1.02; Y = H * (n > 6 ? 0.2 : 0.27); w = (W - X - 22 * m) / cols; h = Math.min(200 * m, (H * 0.88 - Y) / Math.ceil(n / cols)) }
    px(p, q.x, q.y, q.w, q.h); over.append(p); ship.classList.add('gone'); const icon = Math.min(tall ? (many ? 40 : 66) : (n > 6 ? 78 : 122) * m, h * 0.86), door = [q.x + q.w * 0.515, q.y + q.h * 0.42]
    if (!tall) { const y = Y - 4 * m, A = [door[0] + q.w * 0.2, door[1] - q.h * 0.14], end = [X + (cols - 1) * w + icon / 2, y], r = [...line(...A, X + icon / 2, y, 0.12, 24), ...line(X + icon / 2, y, ...end, -0.012, 40).slice(1)]; s += drawn(r, brush(r, () => 1 * u, '#c9c8c5', 3), 10 * u, 0.05) } // the cable they hang from
    for (let c = 0; c < cols; c++) { const k = small.filter((_, i) => i % cols === c).length; if (!k) continue; const x = X + c * w + icon / 2, from = tall ? Y + 4 : Y - 4 * m, chain = [q.x + q.w * 0.53, q.y + q.h * (many ? 0.9 : 0.94)], pts = [...(tall ? line(...chain, x, from, x < chain[0] ? 0.12 : -0.12, 14).slice(0, -1) : []), ...line(x, from, x + 1, Y + (k - 1) * h + h / 2, 0.002, 20)]; s += drawn(pts, brush(pts, () => 0.9 * u, '#8f8e8b', c + 5), 8 * u, 0.1 + c * 0.03) }
    small.forEach((id, i) => { const t = PROJECTS[id], on = now.rooms.has(id), b = el('button', 'm-crate' + (on ? ' been' : ''), crate(i * 7 + 3, on, icon) + words(t.name, t.kind, { been: on, here: id === now.room })); b.dataset.id = id; b.onclick = () => enter(id); px(b, X + (i % cols) * w, Y + Math.floor(i / cols) * h, w - 10, h); if (n > 6) b.style.setProperty('--n', tall ? 14 : Math.max(15, 21 * m)); over.append(b) })
    lines(s)
  }
  const lines = (s) => { ink.innerHTML = svg(`0 0 ${W} ${H}`, `<defs>${GLOW}</defs>${s}`, 'class="m-svg"') }

  // ---------------------------------------------------------------- opening, moving about, closing
  function draw() {
    W = box.clientWidth; H = box.clientHeight; if (!W || !H) return; tall = W / H < 0.95; m = tall ? 1 : Math.min(W / 1720, H / 720) * clamp((H / W) * 2.39, 1, 1.12); box.classList.toggle('tall', tall); box.classList.toggle('many', tall && view === 'hold' && small.length > 6); box.style.setProperty('--m', tall ? 0.65 : Math.max(0.62, m)); box.style.setProperty('--n', tall ? (view === 'all' ? clamp(H / 46, 15, 18) : 17) : Math.max(15, (view === 'all' ? 28 : 25) * m))
    over.textContent = ''; ship.classList.remove('gone', 'lit'); title.textContent = { all: 'Where to?', ship: 'The ship', hold: HOLD.name }[view]; back.hidden = go.hidden = view === 'all'; back.lastElementChild.textContent = view === 'hold' ? 'The ship' : 'Whole map'; back.setAttribute('aria-label', view === 'hold' ? 'Back to the ship' : 'Back to the whole map'); go.innerHTML = (view === 'hold' ? 'Go into the hold' : 'Fly to the ship') + ARROW
    ;({ all: whole, ship: closer, hold: crates })[view]()
  }
  function show(next) { const was = view; view = next; ship.classList.remove('set'); draw(); const first = next === 'all' ? '.m-place[data-id="ship"]' : was === 'hold' ? '.m-door[data-id="hold"]' : '.m-door, .m-crate'; (over.querySelector(first) || shut).focus({ preventScroll: true }) }
  back.onclick = () => show(view === 'hold' ? 'ship' : 'all'); shut.onclick = () => close(); go.onclick = () => enter(view)
  const enter = (id) => (id === now.room ? close() : pick(id)) // already in there
  function key(e) { // the film listens to the whole window, so nothing gets past the map while it is open
    if (e.key === 'Escape') { e.preventDefault(); close() } else if (e.key === 'Tab') { const all = [...box.querySelectorAll('button')].filter((b) => b.tabIndex >= 0 && !b.hidden && !b.closest('[hidden]')), order = [...over.querySelectorAll('button')].filter((b) => b.tabIndex >= 0).concat(all.filter((b) => !over.contains(b)).sort((a, b) => (b === go) - (a === go))), i = order.indexOf(document.activeElement); e.preventDefault(); order[(i + (e.shiftKey ? -1 : 1) + order.length + (i < 0 && e.shiftKey ? 1 : 0)) % order.length]?.focus({ preventScroll: true }) }
    if (!e.metaKey && !e.ctrlKey && !e.altKey) e.stopPropagation()
  }
  function open({ at, room = null, seen, rooms } = {}) {
    if (isOpen) return; clearTimeout(timer); isOpen = true; now = { at, room, seen: known(seen), rooms: known(rooms) }; view = 'all'; opener = document.activeElement; box.hidden = false; box.style.pointerEvents = ''; if (!ship.src && pic('ship').src) ship.src = pic('ship').src; ship.classList.add('set'); draw()
    asleep = [...box.parentElement.children].filter((e) => e !== box && !e.inert && !/^(SCRIPT|STYLE|LINK)$/.test(e.tagName)); for (const e of asleep) e.inert = true; addEventListener('keydown', key, true); addEventListener('resize', again)
    void box.offsetWidth; box.classList.add('up'); (over.querySelector(`[data-id="${at}"]`) || over.querySelector('button') || shut).focus({ preventScroll: true })
  }
  const again = () => { if (!isOpen) return; const id = document.activeElement?.dataset?.id; ship.classList.add('set'); draw(); if (id && !box.contains(document.activeElement)) over.querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true }) }
  /** wait: how long the page stays up first, so that the film can go dark behind it before a jump. */
  function shutdown(wait, focus) { isOpen = false; removeEventListener('keydown', key, true); removeEventListener('resize', again); for (const e of asleep) e.inert = false; box.style.pointerEvents = 'none'; if (focus && opener && opener !== document.body) opener.focus?.({ preventScroll: true }); else document.activeElement?.blur?.(); timer = setTimeout(() => { box.classList.remove('up'); timer = setTimeout(() => { box.hidden = true; over.textContent = ink.innerHTML = '' }, calm ? 0 : 220) }, wait) }
  function close() { if (!isOpen) return; shutdown(0, true); onClose?.() }
  function pick(id) { if (!isOpen) return; shutdown(380, false); onClose?.(); onPick?.(id) }
  return { open, close, get isOpen() { return isOpen } }
}
