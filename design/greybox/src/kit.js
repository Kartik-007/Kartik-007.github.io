// Shapes for scenes that stand in the sea of the years, and a way to pack many of them into a few meshes.
import * as THREE from 'three'
import { inkMaterial } from './ink.js'
import { TAU, rnd } from './util.js'

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const { sin, cos, abs, max } = Math

/** An ink look for something that will be packed: how light it is, which way its lines run, how much it shines by itself. */
export const ink = (tone = 0.85, { dir = [0.12, 1, 0.08], glow = 0, both = false } = {}) => ({ tone, dir, glow, both })
export const mesh = (g, m, p, r) => { const o = new THREE.Mesh(g); o.userData.ink = m; if (p) o.position.set(...p); if (r) o.rotation.set(...r); return o }
export const box = (w, h, d, m, ...p) => mesh(new THREE.BoxGeometry(w, h, d), m, p)
export const rod = (a, b, r, m, r2 = r, n = 10, open = false) => { const d = b.clone().sub(a), o = mesh(new THREE.CylinderGeometry(r2, r, d.length(), n, 1, open), m); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o }
export const ball = (r, m, p, s = [1, 1, 1], n = 20) => { const o = mesh(new THREE.SphereGeometry(r, n, (n * 0.7) | 0), m, p); o.scale.set(...s); return o }
export const lathe = (pts, m, n = 48) => mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n), m)
export const put = (o, x, y, z, ry = 0, s = 1) => { o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); return o }
/** A surface from f(u, v), both 0 to 1. */
export function sheet(nu, nv, f) {
  const g = new THREE.BufferGeometry(), p = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...f(i / nu, j / nv))
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; ix.push(a, b, c, b, d, c) }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g
}
/** A flat drawing, w by h metres. draw(x, width, height) in pixels. `clear`: only what is drawn shows. again() draws it anew. */
export function flat(w, h, draw, { clear = false, px = 200 } = {}) {
  const c = document.createElement('canvas'); c.width = w * px; c.height = h * px; const x = c.getContext('2d'); x.textBaseline = 'middle'; x.lineJoin = x.lineCap = 'round'; draw(x, c.width, c.height)
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: clear, depthWrite: !clear })); o.again = () => { draw(x, c.width, c.height); t.needsUpdate = true }; return o
}
/** Broken white water round something standing in the sea. */
export function foam(rx, rz, square = 0) {
  const pts = [], ix = [], n = 120; for (const [k, w] of [[1.03, 0.05], [1.14, 0.022]]) { const o = pts.length / 3; for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, q = square ? 1 / max(abs(cos(a)), abs(sin(a))) : 1, j = 1 + 0.03 * sin(a * 9 + k * 7) + 0.02 * sin(a * 23), t = w * (0.4 + rnd(i * 3 + k * 50) * 1.2) * (k > 1.1 && sin(a * 7 + 1) < 0 ? 0 : 1); for (const e of [-t, t]) pts.push(cos(a) * (rx * q * k * j + e), 0, sin(a) * (rz * q * k * j + e)) } for (let i = 0; i < n; i++) { const a = o + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setIndex(ix); const o = new THREE.Mesh(g, FOAM); o.position.y = 0.09; return o
}
const FOAM = new THREE.MeshBasicMaterial({ color: 0xd8d8d8, side: THREE.DoubleSide })

const PACKED = { vertexHead: 'attribute vec2 aInk; varying vec2 vPack;', vertexBody: 'vPack = aInk;', fragmentHead: 'varying vec2 vPack; uniform float uSnow;', fragmentBody: 'inkToneV = vPack.x; inkLight += vPack.y; if (uSnow > .01) { float lie = smoothstep(.3, .52, vInkN.y - (1. - uSnow) * 1.1 + (n3(vInkP * 1.7) - .5) * .4); inkToneV = mix(inkToneV, 1., lie); inkLight = mix(inkLight, max(inkLight, 1.1), lie); }' }
/** Snow lying on everything packed with `snowy`, 0 to 1. */
export const uSnow = { value: 0 }
const none = { value: 0 }
/** The material packed shapes are drawn with. `more` may add to any part of it. */
export const packed = ({ dir = [0.12, 1, 0.08], both = false, snowy = false, vertexHead = '', vertexBody = '', uniforms = {} } = {}) => inkMaterial({ dir, side: both ? THREE.DoubleSide : THREE.FrontSide, ...PACKED, vertexHead: PACKED.vertexHead + vertexHead, vertexBody: PACKED.vertexBody + vertexBody, uniforms: { uSnow: snowy ? uSnow : none, ...uniforms } })
/** Everything made with mesh() under `root`, packed into one mesh for each way of drawing it, in root's own space. `extra(o)`: values the material needs, the same for a whole part, as { name: [numbers] }. */
export function pack(root, { snowy = false, extra, ...more } = {}) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = V(), kinds = new Map(), out = new THREE.Group()
  root.traverse((o) => { const k = o.userData.ink; if (!k) return; const id = k.dir.join() + k.both; if (!kinds.has(id)) kinds.set(id, []); kinds.get(id).push(o) })
  for (const list of kinds.values()) {
    let n = 0, m = 0; for (const o of list) { n += o.geometry.attributes.position.count; m += o.geometry.index.count }
    const p = new Float32Array(n * 3), q = new Float32Array(n * 3), t = new Float32Array(n * 2), ix = new Uint32Array(m), add = {}; let a = 0, b = 0
    for (const o of list) {
      const g = o.geometry, P = g.attributes.position, Q = g.attributes.normal, k = o.userData.ink, own = extra?.(o) || {}; M.multiplyMatrices(inv, o.matrixWorld); N.getNormalMatrix(M)
      for (const name in own) add[name] ||= [new Float32Array(n * own[name].length), own[name].length]
      for (let i = 0; i < P.count; i++) { const j = a + i; v.fromBufferAttribute(P, i).applyMatrix4(M).toArray(p, j * 3); v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize().toArray(q, j * 3); t[j * 2] = k.tone; t[j * 2 + 1] = k.glow; for (const name in own) add[name][0].set(own[name], j * own[name].length) }
      for (let i = 0; i < g.index.count; i++) ix[b++] = g.index.getX(i) + a; a += P.count; g.dispose()
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('aInk', new THREE.BufferAttribute(t, 2)); for (const name in add) g.setAttribute(name, new THREE.BufferAttribute(...add[name])); g.setIndex(new THREE.BufferAttribute(ix, 1))
    out.add(new THREE.Mesh(g, packed({ ...list[0].userData.ink, snowy, ...more })))
  }
  return out
}
