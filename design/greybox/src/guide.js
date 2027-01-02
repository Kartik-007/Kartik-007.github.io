// Signs that tell you where you could go: over the place itself, or at the edge of the screen when it is out of sight.
import * as THREE from 'three'
import { clamp, rnd } from './util.js'
import { arrow as drawn, icon } from './brush.js'

const v = new THREE.Vector3(), touch = matchMedia('(pointer: coarse)').matches
/** The mouse or finger to draw beside words that say what to do. */
const doing = (kind) => (kind === 'Click' || kind === 'Tap' ? icon('click', kind === 'Tap') : /( hold|Slide up)$/.test(kind) ? icon('hold', touch) : '')
/**
 * One sign for each place. On screen it sits over the place; off screen it waits at the nearest edge with an arrow. Always clickable. onPick(id, down): down when it is pressed, then again without it for the click.
 * put({ pos, on, k, sure }): k from 0 to 1 fills the line under the name while you head there; sure: this is the one, so it stays bright.
 * edge, middle: whether it may show when its place is out of sight, or in sight.
 * clear: [x, y, r] of the doors, which can be pressed themselves: a sign that would stand on one stays away.
 * begin(box): box { x, y, w, h } is a part of the screen, by its middle, that signs keep clear of.
 */
export function makeSigns(root, onPick) {
  const all = new Map(), taken = []
  const make = (id, name, kind) => { const e = document.createElement('button'); e.type = 'button'; e.tabIndex = -1; e.className = 'sign'; e.dataset.id = id; const arrow = document.createElement('i'), b = document.createElement('b'), small = document.createElement('small'), bar = document.createElement('u'); arrow.innerHTML = drawn(); b.textContent = name; small.textContent = kind; const how = doing(kind); if (how) small.insertAdjacentHTML('afterbegin', how); b.append(small, bar); e.append(arrow, b); e.onclick = () => onPick(id); e.onpointerdown = () => onPick(id, true); /* true: pressed, and maybe held */ root.append(e); const s = { e, arrow, bar, kind, words: small.lastChild, w: 0, h: 0 }; all.set(id, s); return s }
  return {
    begin(box) { taken.length = 0; if (box) taken.push([box.x, box.y, box.w, box.h]) },
    put(id, name, kind, pos, camera, { on = true, k = 0, sure = k > 0, edge = true, middle = true, clear = null } = {}) {
      const s = all.get(id) || make(id, name, kind); if (s.kind !== kind) { s.kind = s.words.data = kind; s.words.previousSibling?.remove(); const how = doing(kind); if (how) s.words.before(document.createRange().createContextualFragment(how)); s.w = 0 } if (!s.w && on) { s.w = s.e.offsetWidth; s.h = s.e.offsetHeight }
      v.copy(pos).applyMatrix4(camera.matrixWorldInverse); const behind = v.z > -0.1; let x = v.x * camera.projectionMatrix.elements[0], y = v.y * camera.projectionMatrix.elements[5]; const w = Math.max(0.1, Math.abs(v.z)); x /= w; y /= w
      const W = innerWidth, H = innerHeight, mx = 1 - (s.w / 2 + 26) / (W / 2), top = 1 - (W < 720 ? 120 : 168) / H, low = 1 - (W < 720 ? 330 : 240) / H, out = behind || Math.abs(x) > mx || y > top || y < -low
      if (behind) { const l = Math.hypot(x, y) || 1; x = (x / l) * 9; y = (y / l) * 9 }
      const show = on && (out ? edge : middle); if (s.shown !== show) { s.shown = show; s.e.classList.toggle('show', show) } if (!show) return
      let turn = 0; if (out) { const q = Math.max(Math.abs(x) / mx, y > 0 ? y / top : -y / low, 1e-3); turn = Math.atan2(-y * H, x * W); x /= q; y /= q; if (W > 720 && y < -low + 0.02 && Math.abs(x) < 0.45) x = x < -0.05 ? -0.45 : 0.45 }
      let X = ((x + 1) / 2) * W, Y = ((1 - y) / 2) * H; if (clear?.some(([a, b, r]) => Math.hypot(Math.max(0, Math.abs(X - a) - s.w / 2), Math.max(0, Math.abs(Y - b) - s.h / 2)) < r)) { if (s.shown) { s.shown = false; s.e.classList.remove('show') } return }
      for (const [a, b, c, d] of taken) if (Math.abs(X - a) < (s.w + c) / 2 + 8 && Math.abs(Y - b) < (s.h + d) / 2 + 4) Y = b + (Y >= b ? 1 : -1) * ((s.h + d) / 2 + 6); if (Y < s.h / 2 + 60) Y = Math.max(...taken.map((q) => q[1] + q[3] / 2)) + s.h / 2 + 6; taken.push([X, Y, s.w, s.h])
      if (s.out !== out) { s.out = out; s.e.classList.toggle('edge', out); s.w = 0 } s.e.style.transform = `translate(${X.toFixed(1)}px, ${Y.toFixed(1)}px) translate(-50%, -50%)`; if (out) s.arrow.style.rotate = `${turn.toFixed(2)}rad`; if (s.sure !== sure) { s.sure = sure; s.e.classList.toggle('sure', sure) } if (s.k !== k) { s.k = k; s.bar.style.scale = `${clamp(k).toFixed(3)} 1` }
    },
    hide() { for (const s of all.values()) if (s.shown) { s.shown = false; s.e.classList.remove('show') } },
  }
}

/**
 * The card beside an open door: its name, what it is, one line, and the way in. A thin warm line joins it to the ring.
 * put(it, x, y, r, side, others): it { id, name, kind, line }; the ring's middle and radius on the screen; side: where there is a choice, -1 left or 1 right; others: [x, y, r] of the rings it should rather not cover, since those can be pressed too.
 * It never stands over its own door: where nothing fits it stays away. box: where it stands now, by its middle, or null.
 */
export function makeCard(root, onPick) {
  const e = document.createElement('button'), wires = [0, 1].map(() => { const i = document.createElement('i'); i.className = 'wire'; root.append(i); return i }); e.type = 'button'; e.tabIndex = -1; e.className = 'card'; e.innerHTML = '<svg viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true"><path/></svg><b></b><small></small><span></span><u>Fly in</u>'; e.onclick = () => onPick(id); e.onpointerdown = () => onPick(id, true); root.append(e)
  { const p = [], N = 46; for (let i = 0; i <= N; i++) p.push([(i / N) * 400, 7 * rnd(i * 3.7)]); for (let i = 1; i < 12; i++) p.push([400 - 5 * rnd(i * 5.1), (i / 12) * 200]); for (let i = N; i >= 0; i--) p.push([(i / N) * 400, 200 - 8 * rnd(i * 7.3)]); for (let i = 11; i > 0; i--) p.push([5 * rnd(i * 9.7), (i / 12) * 200]); e.querySelector('path').setAttribute('d', 'M' + p.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z') } // torn along its edges, like a strip of black paper
  const [name, kind, line] = [...e.children].slice(1), box = { x: 0, y: 0, w: 0, h: 0 }; let id = null, place = null, next = null, shown = false, was = '', vw = 0
  const gone = () => parseFloat(getComputedStyle(e).opacity) < 0.05, show = (on) => { if (shown !== on) { shown = on; for (const o of [e, ...wires]) o.classList.toggle('show', on) } }
  const wire = (o, x0, y0, x1, y1) => { o.style.transform = `translate(${x0.toFixed(1)}px, ${y0.toFixed(1)}px) translateY(-50%) rotate(${Math.atan2(y1 - y0, x1 - x0).toFixed(4)}rad) scaleX(${(Math.hypot(x1 - x0, y1 - y0) / 100).toFixed(4)})` }
  return {
    get box() { return shown ? box : null }, get id() { return shown ? id : null },
    hide() { show(false) },
    put(it, x, y, r, side = -1, others = []) {
      if (id !== it.id) { if (shown) { show(false); return } if (!gone()) return; id = it.id; name.textContent = it.name; kind.textContent = it.kind; line.textContent = it.line; place = null; box.w = 0 } // the old one is gone before the next one comes
      const W = innerWidth, H = innerHeight; if (!box.w || vw !== W) { box.w = e.offsetWidth; box.h = e.offsetHeight; vw = W; place = null }
      const { w, h } = box, tall = W < H * 0.8, gap = tall ? 26 : clamp(W * 0.035, 34, 90), top = 62, low = H - 24
      /** Where it would stand. s: the side, up and down being 0; k: how far up or down along the ring. */
      const stand = ([s, k]) => (s ? [x + s * (r + gap + w / 2), clamp(y + r * k, top + h / 2, low - h / 2)] : [clamp(x, 24 + w / 2, W - 24 - w / 2), y + k * (r + gap + h / 2)]), fits = ([cx, cy], m) => cx - w / 2 > 23 - m && cx + w / 2 < W - 23 + m && cy - h / 2 > top - m && cy + h / 2 < low + m
      const over = ([cx, cy]) => others.reduce((q, [a, b, c]) => q + Math.max(0, Math.min(cx + w / 2, a + c) - Math.max(cx - w / 2, a - c)) * Math.max(0, Math.min(cy + h / 2, b + c) - Math.max(cy - h / 2, b - c)), 0) / (w * h)
      const best = () => { let q = null, low = 1e9; (tall ? [[0, -1], [0, 1]] : [side, -side].flatMap((s) => [[s, -0.42], [s, 0.55], [s, 1.5], [s, -1.5]]).concat([[0, -1], [0, 1]])).forEach((c, i) => { const at = stand(c), cost = over(at) + i * 0.03; if (cost < low && fits(at, 0)) { low = cost; q = c } }); return q }
      if (place) { const at = stand(place); if (!fits(at, 14) || (over(at) > 0.45 && (next = best()) && over(stand(next)) < 0.12)) { show(false); if (!gone()) return; place = null } }
      if (!place) { place = best(); was = ''; if (!place) return show(false) }
      [box.x, box.y] = stand(place); const key = box.x.toFixed(1) + ',' + box.y.toFixed(1) + ',' + r.toFixed(1); if (key !== was) { was = key; e.style.transform = `translate(${(box.x - w / 2).toFixed(1)}px, ${(box.y - h / 2).toFixed(1)}px)`
        if (place[0]) { const d = -place[0], x0 = box.x + d * (w / 2 + 6), y2 = y + clamp(box.y - y, -r * 0.6, r * 0.6), x2 = x - d * Math.sqrt(r * r - (y2 - y) ** 2), up = Math.sign(y2 - box.y) || -1, y0 = box.y + (Math.abs(y2 - box.y) < h * 0.3 ? -up : up) * h * 0.24, x1 = x0 + (x2 - x0) * 0.42; wire(wires[0], x0, y0, x1, y2); wire(wires[1], x1, y2, x2, y2) } else { const d = -place[1], y0 = box.y + d * (h / 2 + 4), y2 = y - d * r, m = (y0 + y2) / 2; wire(wires[0], box.x, y0, x, m); wire(wires[1], x, m, x, y2) } }
      show(true)
    },
  }
}
