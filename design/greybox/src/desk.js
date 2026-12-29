// Him at his desk on a raft in the sea, facing away, so that his screen can be read over his shoulder. Every job has one, so every scene shows the same person at work.
import * as THREE from 'three'
import { makeFigure } from './figure.js'
import { V, ink, box, rod, flat, foam, pack } from './kit.js'
import { TAU } from './util.js'

/** The raft's top is at y = 0 of `group`, its middle 0.35 m behind the origin, 3 m by 3 m before scaling. Put `group` at y = 0.3 when it is up, and `ring` (white water, not a child) at the raft's middle on the water, scaled the same.
 * like: the film's figure, whose shapes he shares. draw(x, w, h): what is on the screen, in pixels; call screen.again() to draw it anew (a few times a second at most). w, h: the screen's size in metres. */
export function makeDesk({ like, draw, w = 1.5, h = 0.86 }) {
  const group = new THREE.Group(), kit = new THREE.Group(), timber = ink(0.7), dark = ink(0.3), cy = 0.98 + h / 2
  kit.add(box(3, 0.5, 3, ink(0.5), 0, -0.27, -0.35), box(1.9, 0.05, 0.75, timber, 0, 0.72, -0.68), box(0.46, 0.05, 0.44, dark, 0, 0.47, 0), rod(V(0, 0, 0), V(0, 0.47, 0), 0.035, dark), box(0.5, 0.02, 0.16, timber, 0, 0.755, -0.5), box(0.07, 0.3, 0.05, dark, 0, 0.86, -0.95), box(0.36, 0.02, 0.2, dark, 0, 0.755, -0.93), box(w + 0.07, h + 0.07, 0.04, dark, 0, cy, -0.93))
  for (const x of [-0.88, 0.88]) for (const z of [-0.36, -0.98]) kit.add(box(0.05, 0.72, 0.05, dark, x, 0.36, z)); for (let i = 0; i < 5; i++) kit.add(rod(V(0, 0.08, 0), V(Math.cos((i / 5) * TAU) * 0.28, 0.03, Math.sin((i / 5) * TAU) * 0.28), 0.02, dark))
  const screen = flat(w, h, draw, { px: 500 }), him = makeFigure(like), ring = foam(1.5, 1.5, 1); screen.position.set(0, cy, -0.905); him.pose('sit'); him.root.position.y = him.heights.sit; group.add(pack(kit), screen, him.root)
  return { group, screen, him, ring, update(t, dt) { him.update(t, dt) } }
}
