import * as THREE from 'three'
import { inkMaterial, starPoints, visitorLight } from '../src/ink.js'
export function demo({ scene, camera }) {
  scene.add(starPoints(1800, 900)); const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-3, 5, 4); scene.add(key, new THREE.AmbientLight(0xffffff, 0.25))
  const suit = inkMaterial({ tone: 0.95 }), rock = inkMaterial({ tone: 0.7, flat: false, dir: [0.4, 0.8, 0.3] })
  const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.8, 12, 32), suit); limb.position.set(-1.2, 0, 0); limb.rotation.z = 0.5; scene.add(limb)
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.6, 48, 32), suit); ball.position.set(0.3, 0.7, 0); scene.add(ball)
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), suit); box.position.set(0.4, -0.8, 0); box.rotation.set(0.4, 0.7, 0); scene.add(box)
  const g = new THREE.IcosahedronGeometry(1.4, 24), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let n = 0; for (let k = 1, a = 1; k < 5; k++, a *= 0.5) n += Math.abs(Math.sin(v.x * 3 * k + k * 7) * Math.cos(v.y * 4 * k + k) * Math.sin(v.z * 3.4 * k + 2 * k)) * a; v.multiplyScalar(1.1 + n * 0.55); p.setXYZ(i, v.x, v.y, v.z) } g.computeVertexNormals()
  const r = new THREE.Mesh(g, rock); r.position.set(2.8, -0.4, -0.5); scene.add(r); const r2 = new THREE.Mesh(g, rock); r2.position.set(-3.6, -0.2, -0.8); r2.rotation.set(1, 2, 3); scene.add(r2)
  const you = visitorLight({ size: 0.9, power: 2.2 }); you.position.set(1.4, 0.2, 1); scene.add(you)
  camera.position.set(0, 0.3, 6.5); camera.lookAt(0, 0, 0)
}
