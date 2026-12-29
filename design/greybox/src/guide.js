// Signs that tell you where you could go: over the place itself, or at the edge of the screen when it is out of sight.
import * as THREE from 'three'
import { clamp } from './util.js'

const v = new THREE.Vector3()
/**
 * One sign for each place. On screen it sits over the place; off screen it waits at the nearest edge with an arrow. Always clickable.
 * put({ pos, on, k }): k from 0 to 1 fills the line under the name while you head there.
 */
export function makeSigns(root, onPick) {
  const all = new Map(), taken = []
  const make = (id, name, kind) => { const e = document.createElement('button'); e.type = 'button'; e.tabIndex = -1; e.className = 'sign'; const arrow = document.createElement('i'), b = document.createElement('b'), small = document.createElement('small'), bar = document.createElement('u'); arrow.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M3.5 12.6C8 11.7 13 12.2 19 11.8M13.2 5.6c1.8 2.6 3.9 4.6 6.6 6.2-2.7 1.5-4.8 3.500-6.200 6.700"/></svg>'; b.textContent = name; small.textContent = kind; b.append(small, bar); e.append(arrow, b); e.onclick = () => onPick(id); root.append(e); const s = { e, arrow, bar, kind, words: small.firstChild, w: 0, h: 0 }; all.set(id, s); return s }
  return {
    begin() { taken.length = 0 },
    put(id, name, kind, pos, camera, { on = true, k = 0, edge = true } = {}) {
      const s = all.get(id) || make(id, name, kind); if (s.kind !== kind) { s.kind = s.words.data = kind; s.w = 0 } if (!s.w && on) { s.w = s.e.offsetWidth; s.h = s.e.offsetHeight }
      v.copy(pos).applyMatrix4(camera.matrixWorldInverse); const behind = v.z > -0.1; let x = v.x * camera.projectionMatrix.elements[0], y = v.y * camera.projectionMatrix.elements[5]; const w = Math.max(0.1, Math.abs(v.z)); x /= w; y /= w
      const W = innerWidth, H = innerHeight, mx = 1 - (s.w / 2 + 26) / (W / 2), top = 1 - 168 / H, low = 1 - (W < 720 ? 460 : 330) / H, out = behind || Math.abs(x) > mx || y > top || y < -low
      if (behind) { const l = Math.hypot(x, y) || 1; x = (x / l) * 9; y = (y / l) * 9 }
      const show = on && (!out || edge); if (s.shown !== show) { s.shown = show; s.e.classList.toggle('show', show) } if (!show) return
      let turn = 0; if (out) { const q = Math.max(Math.abs(x) / mx, y > 0 ? y / top : -y / low, 1e-3); turn = Math.atan2(-y * H, x * W); x /= q; y /= q; if (W > 720 && y < -low + 0.02 && Math.abs(x) < 0.45) x = x < -0.05 ? -0.45 : 0.45 }
      let X = ((x + 1) / 2) * W, Y = ((1 - y) / 2) * H; for (const [a, b, c] of taken) if (Math.abs(X - a) < (s.w + c) / 2 + 8 && Math.abs(Y - b) < s.h + 4) Y = b + (Y >= b ? 1 : -1) * (s.h + 6); taken.push([X, Y, s.w])
      if (s.out !== out) { s.out = out; s.e.classList.toggle('edge', out) } s.e.style.transform = `translate(${X.toFixed(1)}px, ${Y.toFixed(1)}px) translate(-50%, -50%)`; if (out) s.arrow.style.rotate = `${turn.toFixed(2)}rad`; if (s.k !== k) { s.k = k; s.bar.style.scale = `${clamp(k).toFixed(3)} 1` }
    },
    hide() { for (const s of all.values()) if (s.shown) { s.shown = false; s.e.classList.remove('show') } },
  }
}
