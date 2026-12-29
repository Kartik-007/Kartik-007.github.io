// The slabs that come up out of the water, one for each job: rough edges, a black face, and the company, his role and the years cut into it.
import * as THREE from 'three'
import { V, ink, mesh, flat, foam, pack } from './kit.js'
import { rnd } from './util.js'
const { sin, abs } = Math, SANS = 'Archivo, "Helvetica Neue", Arial, sans-serif', MONO = '"Martian Mono", Menlo, monospace'
/** A box whose sides are broken like stone. */
export function rough(w, h, d, seed = 3) { const g = new THREE.BoxGeometry(w, h, d, 14, 40, 3), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const e = 0.03 + 0.1 * abs(sin(p.getY(k) * 4.6 + seed)) * (abs(p.getX(k)) > w * 0.47 ? 1 : 0.1); p.setX(k, p.getX(k) - Math.sign(p.getX(k)) * e * rnd(Math.round(p.getY(k) * 9) + seed)) } g.computeVertexNormals(); return g }
/** The words, w metres wide and h high, to lay on a black face. */
export const words = (w, h, { name, role, when }) => flat(w, h, (x, W, H) => { x.fillStyle = '#fff'; x.textBaseline = 'top'; let s = H * 0.4; do { x.font = `800 ${s}px ${SANS}`; s -= 3 } while (x.measureText(name).width > W * 0.94); x.fillText(name, W * 0.03, H * 0.04); x.font = `500 ${H * 0.16}px ${SANS}`; x.fillText(role, W * 0.035, H * 0.5); x.font = `500 ${H * 0.11}px ${MONO}`; x.fillText(when, W * 0.035, H * 0.76) }, { clear: true, px: 240 })
/** A whole slab, foot at y = 0 (it goes on 1 m below), front face at z = deep / 2. `ring`: the white water round it, not a child of `group`, so that it stays on the surface while the slab rises: put it at the same x and z. The words are redrawn once the fonts are there. */
export function makeSlab(w, h, text, { size = 1, deep = 0.9 } = {}) {
  const group = new THREE.Group(), body = new THREE.Group(); body.add(mesh(rough(w, h + 1, deep, text.name.length * 91), ink(0.8, { dir: [0.1, 1, 0.15] }), [0, (h - 1) / 2, 0])); group.add(pack(body))
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.3, h - 0.35), new THREE.MeshBasicMaterial({ color: 0x050505 })), t = words(w - 0.4, 2.1 * size, text), ring = foam(w / 2 + 0.12, deep / 2 + 0.12, 1); face.position.set(0, h / 2, deep / 2 + 0.012); t.position.set(0, h - 0.35 - 1.05 * size, deep / 2 + 0.03); group.add(face, t); document.fonts?.ready.then(() => t.again()); return { group, face, words: t, ring }
}
