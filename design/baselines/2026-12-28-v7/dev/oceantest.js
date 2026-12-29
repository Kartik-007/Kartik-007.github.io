import * as THREE from 'three'
import { Ocean, bend, STEP, Z_NOW } from '../src/ocean.js'
import { visitorLight } from '../src/ink.js'
export function demo({ scene, camera, params }) {
  const o = new Ocean(), you = visitorLight({ size: 150, power: 0 }), roll = +(params.roll || 0), m = +(params.m ?? 2); scene.add(o.group, you); o.setRoll(roll); camera.near = .25; camera.far = 3000; camera.fov = roll > .5 ? 54 : 42; camera.updateProjectionMatrix()
  return (t, dt, p) => { const z = -m * STEP - (params.dz || 0); if (roll > .5) { bend(0, z + 9, 15, roll, camera.position); const l = new THREE.Vector3(); bend(0, z - 20, 13, roll, l); camera.lookAt(l) } else { camera.position.set(1.7, 1.75, z + 6.2); camera.lookAt(.5, 1.75, z - 16) } camera.updateMatrixWorld()
    const sun = new THREE.Vector3(p.x, p.y, .5).unproject(camera).sub(camera.position).normalize(), day = Math.min(1, Math.max(0, (sun.y + .05) / .22)) * (1 - roll); you.position.copy(camera.position).addScaledVector(sun, 420); you.visible = roll < .3
    o.update(t, dt, { m: +(params.m ?? 2), sun: roll > .5 ? new THREE.Vector3(-.5, .75, .6).normalize() : sun, day: Math.max(day, .55 * roll), you: new THREE.Vector3(2, 14, z - 8), power: roll, far: roll > .5 ? 1500 : 70 + 45 * day, fog: roll > .5 ? 0 : .004 + .356 * day, open: roll }); o.follow(camera.position.z) }
}
