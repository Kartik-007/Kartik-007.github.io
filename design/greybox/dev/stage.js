// One career scene by itself, with the real sea, light, camera, walker and timing: see stage-biz.js, stage-agility.js, stage-deloitte.js.
// node dev/shot.mjs dev/stage-agility.js /abs/out 0.5 1.5 2.5 4 --size=1600x900 [--set=stop=1.8,empty=1]
// The times are seconds of holding since just before the scene's slot. stop=1.8: the visitor lets go at 1.8 s, so he stands still while the scene plays on. empty=1: the sea without the scene, to see what the scene costs.
// Phone: --size=390x844 --dpr=2. Speed: --size=3440x1440, compare fpsWithoutVsync with empty=1.
import * as THREE from 'three'
import { Ocean, DEPTH, walkTo, monthAt, sunAt } from '../src/ocean.js'
import { makeCampus, CAMPUS } from '../src/uiuc.js'
import { makeFigure, strideLength } from '../src/figure.js'
import { visitorLight } from '../src/ink.js'
import { JOBS } from '../src/story.js'
import { lerp, ss, TAU } from '../src/util.js'
/** from: held seconds at which the stage begins. on: months [first, last) in which the scene is up. at: where its group stands. */
export const stage = (make, { from, on, at, campus: withCampus = false }) => async ({ scene, camera, renderer, params }) => {
  const ocean = new Ocean(), fig = makeFigure(), you = visitorLight({ size: 150, power: 0 }), sun = new THREE.Vector3(), slim = () => camera.aspect < 0.8; scene.add(ocean.group, you, fig.root); fig.suit = 1; ocean.reset(); camera.near = 0.25; camera.far = 3000
  const campus = withCampus ? await makeCampus({ like: fig }) : null, it = params.empty ? null : await make({ like: fig }); if (campus) ocean.group.add(campus.group); if (it) { it.group.position.set(...at); ocean.group.add(it.group); it.reset() }
  const o = document.createElement('div'); o.style.cssText = 'position:fixed;left:22px;bottom:104px;color:#ecebe8;font-family:Archivo,"Helvetica Neue",Arial;text-shadow:0 0 18px #000,0 0 5px #000'; document.body.append(o)
  if (campus) for (let i = 0; i < 180; i++) campus.update(i / 60, 1 / 60, { m: monthAt(from), day: 0.8, tall: slim(), renderer })
  let last = null; const splash = (x, y, z, power) => { const r = Math.random; ocean.drops.add(x, y, z, (r() - 0.5) * 1.6, 1.4 + r() * 3 * power, (r() - 0.5) * 1.6, 0.02 + r() * 0.035) }
  return (t, dt) => {
    const held = from + Math.min(t, +(params.stop || 99)), m = monthAt(held), z = -walkTo(m), speed = last === null ? 0 : Math.abs(z - last) / dt, cx = lerp(slim() ? -1.75 : CAMPUS.x, slim() ? -0.9 : -2.3, ss(46.2, 47.4, m)); last = z
    fig.root.position.set(0, -DEPTH + fig.heights.walk, z); fig.walkSpeed = speed; fig.walkPhase += ((speed * dt) / strideLength(speed)) * TAU; fig.pose(speed > 0.2 ? 'walk' : 'stand'); fig.update(t, dt)
    camera.fov = 42 * (slim() ? 1.42 : 1); const jb = ss(46.2, 47.4, m), own = sunAt(m); camera.position.set(cx, lerp(2.7, 3.3, jb), z + 10.8); camera.up.set(0, 1, 0); camera.lookAt(cx, lerp(1.86, 3.7, jb), z - 16); camera.updateProjectionMatrix(); camera.updateMatrixWorld()
    sun.set(own[0], own[1], 0.5).unproject(camera).sub(camera.position).normalize(); const day = ss(-0.05, 0.17, sun.y); you.position.copy(camera.position).addScaledVector(sun, 420)
    ocean.update(t, dt, { sun, day, you: you.position, power: 0, far: lerp(70, 115, day), fog: lerp(0.004, 0.36, day), eye: camera.position }); campus?.update(t + 3, dt, { m, day, tall: slim(), renderer }); it?.update(t, dt, { on: m >= on[0] && m < on[1], day, tall: slim(), splash }); ocean.wade(renderer, dt, fig)
    const j = JOBS.find((j) => m < j.to); o.innerHTML = params.words === '0' ? '' : `<div style="font-size:15px;margin-bottom:8px">${j.slab ? '' : j.who + ' ' + (j.when || '')}</div><div style="font-weight:800;font-size:clamp(27px,3.4vw,58px);line-height:1.02;letter-spacing:-.02em;max-width:14.5em;text-wrap:balance">${j.head}</div>`
  }
}
