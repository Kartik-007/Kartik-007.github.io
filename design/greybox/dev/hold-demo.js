// The hold on its own, with the astronaut and the panel where the film puts them: node dev/shot.mjs dev/hold-demo.js /tmp/x 3 --pointer=.5,.4 [--set=many=12,view=gate,tapAt=2,light=0]
// many: pretend there are this many projects. view=gate: seen through the ring from `far` metres. tapAt: press at that second. go=x1:y1:t|x2:y2:t: where the light is until each second.
import * as THREE from 'three'
import '../src/worlds.js'
import { theHold } from '../src/hold.js'
import { makeFigure } from '../src/figure.js'
import { inkMaterial } from '../src/ink.js'
export function demo({ camera, view, params }) {
  const t0 = performance.now(), base = ['christmas-map', 'flowprompt', 'spotify-cli', 'agent-evolve'], w = theHold(params.many ? { ids: Array.from({ length: +params.many }, (_, i) => base[i] || 'new-' + i) } : {}).all(); console.log('hold built in', (performance.now() - t0).toFixed(0), 'ms')
  const gate = params.view === 'gate', slim = innerWidth / innerHeight < 0.8, fig = makeFigure(), ray = new THREE.Raycaster(), you = new THREE.Vector3(), far = +(params.far || 40), path = (params.go || '').split('|').filter(Boolean).map((s) => s.split(':').map(Number)); let was = null, tapped = false; window.hold = w
  if (gate) { const ring = new THREE.Mesh(new THREE.TorusGeometry(5.35, 0.35, 16, 96), inkMaterial({ tone: 0.5 })), black = new THREE.Mesh(new THREE.RingGeometry(5.05, 900, 96, 1), new THREE.MeshBasicMaterial({ color: 0 })); black.position.z = -0.1; w.scene.add(ring, black); camera.position.set(0, far / 40, far); camera.lookAt(0, 0, 0); camera.updateMatrixWorld() } else { fig.pose('float'); fig.suit = 1; w.scene.add(fig.root) }
  if (params.panel) { const d = document.createElement('div'); d.style.cssText = slim ? 'position:fixed;left:22px;right:22px;bottom:62px;height:34%;background:#000;border:1px solid #888' : 'position:fixed;left:22px;bottom:60px;width:26%;height:36%;background:#000;border:1px solid #888'; document.body.append(d) }
  return {
    update(t, dt, p) {
      let { x, y } = p; for (const s of path) { x = s[0] * 2 - 1; y = 1 - s[1] * 2; if (t < s[2]) break }
      if (!gate) { const v = w.view({ x, y, slim }); camera.position.copy(v.p); camera.fov = v.fov * (slim ? 1.42 : 1); camera.lookAt(v.l); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); const m = w.you(t); fig.root.position.copy(m.p); fig.root.rotation.set(-0.2, m.turn, 0.1 * Math.sin(t * 0.5)); fig.update(t, dt) }
      ray.setFromCamera({ x, y }, camera); const { origin: o, direction: d } = ray.ray; you.copy(o).addScaledVector(d, (-17 - o.z) / d.z)
      if (params.tapAt && t > +params.tapAt && !tapped) { tapped = true; console.log('pressed', w.tap(o, d)) }
      w.update(t, dt, gate || params.light === '0' ? undefined : you, camera.position); if (w.picked() !== was) console.log(t.toFixed(2), 'picked', was = w.picked())
    },
    render() { view.render(w.scene, camera) },
  }
}
