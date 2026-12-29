// The seated man in his real room, for dev/acting.mjs: the poses at the end, from any of the cameras that see them.
import * as THREE from 'three'
import { makeFigure } from '../src/figure.js'
import { makeRoom } from '../src/room.js'
import { visitorLight, starPoints } from '../src/ink.js'
const hand = [-0.995, 1.12, -1.709], add = (a, b) => a.map((v, i) => v + b[i])
export const CAMS = { open: [[0.15, 1.42, 1.75], [-0.35, 1.08, -1.7]], openclose: [[-0.6, 1.4, 0.35], [-1.0, 1.0, -1.7]], glass: [[-1.1, 1.17, -2.0], [-1.1, 1.17, 0]], glassphone: [[-1.08, 1.17, -2.33], [-1.08, 1.17, 0]], glass2: [[-1.1, 1.17, -2.1], [-1.1, 1.17, 0]], side: [add(hand, [0.55, 0.15, 0.35]), hand], knuckles: [[-0.75, 1.2, -1.75 + 0.12], hand], right: [[0.35, 1.15, -1.25], [-1.1, 1.0, -1.15]], left: [[-2.3, 1.3, -0.6], [-1.1, 0.95, -1.2]], top: [[-1.1, 2.6, -1.15], [-1.1, 0.7, -1.2]], desk: [[-0.35, 0.86, -1.0], [-1.1, 0.8, -1.25]] }
export function stage({ scene, camera, renderer }) {
  const room = makeRoom(), fig = makeFigure(), you = visitorLight({ size: 0.42, power: 1, cast: true }); scene.add(room.group, starPoints(1500, 900), fig.root, you); fig.root.position.set(-1.1, 0.62, -0.72); fig.suit = 0; fig.setShadow(true); fig.hands.set(0.1, 0.022, -0.1); room.setWindow(0); you.light.shadow.bias = -0.0003; you.light.shadow.normalBias = 0.02
  const light = (k) => { if (k === 'dark') { room.lamp.set(0); room.screen.set(0); you.position.set(-0.75, 1.25, -1.35); you.light.intensity = 1.6 } else { room.lamp.set(0.9); room.screen.set(0.8); you.position.set(-1.35, 1.32, -1.5); you.light.intensity = 0.8 } }
  light('home'); return { room, fig, you, light, cam: (k) => { const [p, l] = CAMS[k]; camera.fov = 42; camera.up.set(0, 1, 0); if (k === 'top') camera.up.set(0, 0, -1); camera.position.set(...p); camera.lookAt(...l); camera.updateProjectionMatrix(); room.hideWall(k.startsWith('glass') ? 1 : 0); you.glow && (you.glow.visible = false) } }
}
