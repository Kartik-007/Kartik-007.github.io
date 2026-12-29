// A summer in the middle of college, at BizAnalytica: how much a database was used runs into his screen, stands up out of the sea as a row of bars, and a dotted line leaps on from the last one. The forecast.
// It happens in front of the campus, which stays up: he sits at the desk he already had (src/uiuc.js), so only what is on his screen changes.
import * as THREE from 'three'
import { V, ink, mesh, box, rod, lathe, put, flat, foam, pack, packed } from './kit.js'
import { clamp, lerp, ss, rnd, TAU } from './util.js'

const { sin, cos, PI, min, max } = Math, SANS = 'Archivo, "Helvetica Neue", Arial, sans-serif'
/** The chart in its own metres: usage so far, then what is coming. DEEP: how far everything goes on under the water. */
const USED = [0.95, 1.55, 1.3, 2.05, 2.5, 3.2], NEXT = [3.75, 4.4, 5.1], DEEP = 2.4, W = 8.1, H = 5.75, BAR = 0.6, X = (i) => 0.75 + i * 0.8
/** Seconds after it begins: when bar i sets off, how long it takes, and when the line leaps on. */
const SETS = (i) => 0.1 + i * 0.085, RISE = 0.34, LEAPS = 0.62, LEAP = 0.42, GONE = 0.6
/** Up, a little too far, and back. */
const surge = (k) => { k = clamp(k) - 1; return 1 + 2.4 * k * k * k + 1.4 * k * k }
/** Where he sits and where the rest goes, wide and on a phone held upright: see update() in src/uiuc.js for his raft. */
const LAY = [
  { chart: [0.95, 0, -7.5, 0.96], drum: [-5.2, 0, -4.3, 1], raft: [-1.15, 0.3, -3.6, 1.8] },
  { chart: [-2.75, 1.5, -9.6, 1.16], drum: [-1.4, 0, -7, 0.68], raft: [1.05, 0.3, -4.2, 1.2] },
]

/** Data on the move: white dashes running through black cables, so that they show against the pale statue as well as the dark sea. Drawn up to uFill. */
function stream(curves, r) {
  const p = [], q = [], ix = []; let from = 0
  curves.forEach((c, k) => { const g = new THREE.TubeGeometry(c, 26, r, 5), n = g.attributes.position.count, l = c.getLength(); p.push(...g.attributes.position.array); for (let i = 0; i < n; i++) q.push(g.attributes.uv.getX(i), l, rnd(k * 7 + 3)); for (const i of g.index.array) ix.push(i + from); from += n; g.dispose() })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(ix); return g
}

export async function makeBiz({ like, rest = async () => {} }) {
  const group = new THREE.Group(), chart = new THREE.Group(), store = new THREE.Group(); group.add(chart, store); group.visible = false

  // the board: black, so that white bars stand out from the pale auditorium behind it
  const board = new THREE.Group(), back = new THREE.Group(), pale = ink(0.95, { glow: 0.35 }), black = ink(0); back.add(box(W, H + DEEP, 0.12, black, W / 2, (H - DEEP) / 2, -0.55), box(W, 0.09, 0.2, pale, W / 2, H, -0.55)); for (const x of [0, W]) back.add(box(0.09, H + DEEP, 0.2, pale, x, (H - DEEP) / 2, -0.55)); for (let i = 1; i < 5; i++) back.add(box(W - 0.3, 0.018, 0.02, ink(0.3), W / 2, i * 1.1, -0.48)); board.add(pack(back)); chart.add(board)
  const white = packed(), bars = USED.map((h, i) => { const o = box(BAR, h + DEEP, BAR, ink(1.05, { glow: 0.12 }), 0, (h - DEEP) / 2, 0), p = pack(new THREE.Group().add(o)).children[0]; p.material.dispose(); p.material = white; p.position.x = X(i); chart.add(p); return p }); await rest()
  const ghosts = NEXT.map((h, i) => { // only an outline, in dashes: it has not happened yet
    const g = new THREE.Group(), m = ink(1.1, { glow: 1 }), s = BAR / 2 - 0.05, dash = (a, b) => { const n = Math.round(a.distanceTo(b) / 0.24); for (let k = 0; k < n; k++) g.add(rod(a.clone().lerp(b, k / n), a.clone().lerp(b, (k + 0.6) / n), 0.044, m, 0.044, 5)) }
    dash(V(-s, h, 0), V(-s, -DEEP, 0)); dash(V(s, h, 0), V(s, -DEEP, 0)); dash(V(-s, h, 0), V(s, h, 0)); g.add(box(BAR - 0.1, h + DEEP - 0.05, 0.1, ink(0.55), 0, (h - DEEP) / 2 - 0.02, -0.1)); const p = pack(g); p.position.x = X(6 + i); chart.add(p); return p
  }); await rest()
  const M = new THREE.Matrix4()

  // the forecast: dots that keep running up out of the last bar, and an arrow at the head of them
  const plain = new THREE.MeshBasicMaterial({ color: 0xffffff }), path = new THREE.CatmullRomCurve3([V(X(5), USED[5] + 0.2, 0.36), V(X(6), NEXT[0] + 0.3, 0.36), V(X(7), NEXT[1] + 0.34, 0.36), V(X(8) + 0.12, NEXT[2] + 0.5, 0.36)]), DOTS = 15, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.095, 12, 8), plain, DOTS), tip = mesh(new THREE.ConeGeometry(0.29, 0.62, 18), null), at = V(), dir = V(), UP = V(0, 1, 0)
  tip.material = plain; dots.frustumCulled = false; chart.add(dots, tip); path.getLength()
  const word = (s, size) => { const o = flat(size * 4.6, size * 1.3, (x, w, h) => { x.clearRect(0, 0, w, h); x.font = `800 ${h * 0.76}px ${SANS}`; x.textAlign = 'center'; x.fillStyle = '#fff'; x.fillText(s, w / 2, h * 0.54) }, { clear: true }); o.renderOrder = 5; chart.add(o); return o }
  const usage = word('Usage', 0.86), forecast = word('Forecast', 0.86); await rest()

  // the database, small, beside his raft
  // three thick discs with gaps between them, leaning towards us so that the round top shows: upright it was an oil barrel
  const drum = new THREE.Group(), dark = ink(0.14), rim = ink(1, { glow: 0.25 }), lid = ink(0.8), core = ink(0); drum.add(lathe([[0, -1], [1.02, -1], [1.02, 2.3], [0, 2.3]], core, 40)); for (let i = 0; i < 3; i++) drum.add(put(lathe([[1.02, 0], [1.2, 0], [1.2, 0.62]], dark, 56), 0, i * 0.82, 0), put(lathe([[1.2, 0.62], [1.23, 0.64], [1.23, 0.7], [1.19, 0.72], [i === 2 ? 0 : 1.02, 0.72]], i === 2 ? lid : rim, 56), 0, i * 0.82, 0))
  const drums = pack(drum), drumFoam = foam(1.24, 1.24), name = flat(2, 0.5, (x, w, h) => { x.clearRect(0, 0, w, h); x.font = `800 ${h * 0.8}px ${SANS}`; x.textAlign = 'center'; x.fillStyle = '#fff'; x.fillText('Database', w / 2, h * 0.52, w) }, { clear: true, px: 300 }); drums.rotation.x = 0.2
  name.geometry.dispose(); name.geometry = new THREE.CylinderGeometry(1.215, 1.215, 0.5, 24, 1, true, -0.6, 1.7); name.position.y = 1.13; name.renderOrder = 5; drums.add(name); store.add(drums, drumFoam)

  // his screen, over the one he had; and what runs into it, and out of it to the bars
  const draw = (all) => (x, w, h) => { x.fillStyle = '#080808'; x.fillRect(0, 0, w, h); x.fillStyle = '#f2f2f2'; USED.forEach((q, i) => x.fillRect(w * (0.06 + i * 0.1), h * (0.9 - q * 0.17), w * 0.07, h * q * 0.17)); if (!all) return; for (let i = 0; i < 7; i++) { x.beginPath(); x.arc(w * (0.655 + i * 0.045), h * (0.32 - i * 0.034), h * 0.019, 0, TAU); x.fill() } }
  const screen = flat(1.15, 0.72, draw(true), { px: 400 }); group.add(screen)
  const u = { uT: { value: 0 }, uFill: { value: 0 } }, u2 = { uT: u.uT, uFill: { value: 0 } }, run = (uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: 'attribute vec3 q; varying vec3 vQ; void main(){ vQ = q; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 vQ; uniform float uT, uFill; void main(){ if (vQ.x > uFill) discard; gl_FragColor = vec4(vec3(step(fract(vQ.x * vQ.y * 1.5 - uT * (2.2 + vQ.z) + vQ.z * 9.), .6)), 1.); }' }), into = run(u), outof = run(u2)
  const flows = LAY.map(({ raft: [rx, ry, rz, s], drum: [dx, , dz, d], chart: [cx, cy, cz, c] }) => {
    const g = new THREE.Group(), sx = rx - 0.6 * s, ex = rx + 0.6 * s, sy = ry + 1.34 * s, sz = rz - 0.9 * s
    g.add(new THREE.Mesh(stream([0, 1, 2, 3].map((k) => { const y = (0.5 + k * 0.55) * d, a = V(dx + 1.12 * d, y, dz + (0.5 + k * 0.06) * d), b = V(sx, sy + (k - 1.2) * 0.13 * s, sz + 0.05); return new THREE.CatmullRomCurve3([a, a.clone().lerp(b, 0.4).add(V(0, 0.75 * d, 0.1)), a.clone().lerp(b, 0.75).add(V(0, 0.45 * d, 0.05)), b]) }), 0.06 * max(0.7, d)), into))
    if (s > 1.5) g.add( // on a phone the bars stand right behind him
      new THREE.Mesh(stream([0, 1, 2].map((k) => { const a = V(ex, sy + (k - 1) * 0.16 * s, sz + 0.05), b = V(cx + (X(k) - 0.1) * c, cy + (USED[k] + 0.08) * c, cz); return new THREE.CatmullRomCurve3([a, a.clone().lerp(b, 0.5).add(V(0, 0.35 + k * 0.16, 0)), b]) }), 0.055), outof)); group.add(g); return g
  })

  let clock = 0, gone = 1, begun = false
  const place = (o, [x, y, z, s]) => { o.position.set(x, y, z); o.scale.setScalar(s) }
  return {
    group,
    reset() { clock = 0; gone = 1; begun = false; group.visible = false },
    update(t, dt, { on, tall, splash }) {
      if (on) { if (!begun) { begun = true; clock = 0; gone = 0 } gone = max(0, gone - dt / 0.35); clock += dt } else gone = min(1, gone + dt / GONE)
      if (gone >= 1) { begun = false; group.visible = false; return } group.visible = true
      const L = LAY[tall ? 1 : 0], c = L.chart, down = gone * gone * 8.5, s = clock, live = ss(1.3, 2.6, s); place(chart, c); place(store, L.drum)
      chart.position.y -= down; board.position.y = lerp(-H - 2, 0, surge(s / 0.42))
      const wet = (x, z, p) => splash?.(group.position.x + x, 0.1, group.position.z + z, p)
      bars.forEach((b, i) => { const k = (s - SETS(i)) / RISE; b.visible = k > 0; b.position.y = lerp(-USED[i] - 1.9, 0, surge(k)) + live * 0.07 * sin(t * (1.1 + rnd(i) * 0.7) + i * 2.1); if (k > 0 && k < 0.7 && on) wet(c[0] + (X(i) + (rnd(t * 91 + i) - 0.5) * 0.8) * c[3], c[2] + 0.4, 0.9) })
      ghosts.forEach((g, i) => { const k = (s - LEAPS - 0.02 - i * 0.09) / 0.32; g.visible = k > 0; g.position.y = lerp(-NEXT[i] - 1.9, 0, surge(k)) + live * 0.05 * sin(t * 1.3 - i * 0.9) })
      const f = ss(0, 1, (s - LEAPS) / LEAP), nudge = live * 0.05 * (1 + sin(t * 3.1)); let n = 0
      for (let i = 0; i < DOTS && f > 0; i++) { const k = (i + ((t * 1.5) % 1)) / DOTS; if (k > f) break; path.getPointAt(k, at); const z = min(1, k * DOTS * 0.8); dots.setMatrixAt(n++, M.makeScale(z, z, z).setPosition(at)) } dots.count = n; dots.visible = n > 0; dots.instanceMatrix.needsUpdate = true
      tip.visible = f > 0; if (f > 0) { path.getPointAt(f, tip.position); path.getTangentAt(f, dir); tip.quaternion.setFromUnitVectors(UP, dir); tip.position.addScaledVector(dir, 0.2 + nudge); tip.scale.setScalar(min(1, f * 3)) }
      const a = surge((s - 0.3) / 0.3), b = surge((s - LEAPS - 0.12) / 0.3); usage.visible = s > 0.3; usage.position.set(1.95, 3.35, 0.4); usage.scale.setScalar(max(0.01, a)); forecast.visible = s > LEAPS + 0.12; forecast.position.set(3.55, 4.95, 0.4); forecast.scale.setScalar(max(0.01, b))
      drums.position.y = lerp(-3.6, -0.1, surge(s / 0.45)) - down * 0.5; drumFoam.visible = s > 0.3 && gone < 0.3; if (s < 0.4 && on) wet(L.drum[0] + cos(t * 50) * L.drum[3], L.drum[2] + 0.8 * L.drum[3], 0.7)
      const [rx, ry, rz, k] = L.raft, lit = ss(0.12, 0.3, s) * (1 - ss(0, 0.4, gone)); screen.visible = lit > 0.01; screen.position.set(rx, ry + 1.34 * k, rz - 0.89 * k); screen.scale.set(k * 1.01, k * 1.01 * max(0.02, lit), k)
      u.uT.value = t; u.uFill.value = ss(0.2, 0.5, s) * (1 - ss(0, 0.35, gone)); u2.uFill.value = ss(0.3, 0.6, s) * (1 - ss(0, 0.35, gone)); flows.forEach((g, i) => { g.visible = u.uFill.value > 0 && i === (tall ? 1 : 0) })
    },
  }
}
