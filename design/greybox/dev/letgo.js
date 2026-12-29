// Concept only, not part of the film: the black hole scene "Let go", played against the clock so it can be watched as a short video.
// node dev/letgo.mjs /abs/out still 3 9 16      (pictures)      node dev/letgo.mjs /abs/out film      (video with sound)
import * as THREE from 'three'
import { inkMaterial, visitorLight, starPoints, inkU } from '../src/ink.js'
import { makeHole } from '../src/space.js'
import { makeFigure } from '../src/figure.js'
import { makeRoom } from '../src/room.js'
import { clamp, lerp, ss } from '../src/util.js'

export const CUT = { fall: 0, visor: 6.5, strain: 13.5, open: 20, thrown: 22.4, watch: 24.8, gone: 29.4, dive: 34.6, room: 43, end: 56 }
export const KNOCKS = [48.2, 48.8, 49.4]
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), S = 60, TAU = Math.PI * 2
const WORDS = [[13.7, 17.1, 'This is as far as he can go.'], [17.5, 20.05, 'Let go of him.'], [52, 55.4, 'Get up and look.']]

// How long each part lasts, in seconds, by itself and with the button held. [where it starts in the uncut version, by itself, held]
const PARTS = [[0, 5, 3], [6.5, 5.5, 3.5], [13.5, 4.8, 3.8], [20, 2.4, 2.4], [22.4, 1.7, 1.7], [24.8, 3.6, 2.2], [29.4, 3.8, 2.4], [34.6, 6.5, 4], [43, 3.4, 2.2], [47.7, 2.3, 2.3], [50, 4.5, 4.5], [56]]
/** Seconds on the clock to a moment of the uncut version, and back. */
export const pace = (held) => { let at = 0; const k = held ? 2 : 1, list = PARTS.slice(0, -1).map((p, i) => { const o = { a: p[0], b: PARTS[i + 1][0], from: at, len: p[k] }; at += p[k]; return o }); return { total: at, list, to: (c) => { const o = list.findLast((o) => o.from <= c + 1e-9); return Math.min(o.b - 1e-4, o.a + ((c - o.from) / o.len) * (o.b - o.a)) }, clock: (t) => { const o = list.findLast((o) => o.a <= t); return o.from + ((t - o.a) / (o.b - o.a)) * o.len } } }

export function demo({ scene, camera, view, renderer, held: fast = true }) {
  const hole = makeHole(), u = hole.u; hole.centre.set(0, 0, 0); hole.scale = S
  const man = makeFigure(); man.suit = 1; man.visor.material = hole.visorMaterial; man.ease = 0.01
  const you = visitorLight({ size: 1, power: 3 }), key = new THREE.DirectionalLight(0xffffff, 2), rim = new THREE.DirectionalLight(0xffffff, 1), amb = new THREE.AmbientLight(0xffffff, 0.16)
  scene.add(man.root, you, key, key.target, rim, rim.target, amb); const warm = new THREE.Color(0xffffff), red = new THREE.Color(0xff3a12), grey = new THREE.Color(0xffb066)
  { const n = 256, d = new Float32Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r2 = Math.hypot(((i % n) + 0.5) / n - 0.5, (Math.floor(i / n) + 0.5) / n - 0.5) * 2, f = Math.max(0, 1 - r2) ** 2, c = f * (0.0035 / (r2 * r2 + 0.0035)), h = ss(0.1, 0.05, r2); d.set([Math.min(1, c * 1.9 + h), Math.min(1, c * 1.15 + h * 0.95), Math.min(1, c * 0.6 + h * 0.8), 1], i * 4) } const tx = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.FloatType); tx.magFilter = tx.minFilter = THREE.LinearFilter; tx.needsUpdate = true; you.glow.material = you.glow.material.clone(); you.glow.material.map = tx } // a glow without an edge
  // Debris that streaks past, so speed can be felt.
  const N = 260, bits = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), inkMaterial({ tone: 0.8 }), N), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); bits.frustumCulled = false; scene.add(bits)
  const seed = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v) }
  const debris = (at, t, speed, long, on) => { bits.visible = on; if (!on) return; for (let i = 0; i < N; i++) { const a = seed(i, 1) * TAU, r = 3.4 + seed(i, 2) ** 0.7 * 26, z = ((seed(i, 3) * 90 + t * speed * (0.7 + seed(i, 5) * 0.6)) % 90) - 45, k = 0.02 + seed(i, 4) ** 5 * 0.3; q.setFromEuler(e.set(t * seed(i, 6), t * seed(i, 7), a)); if (long > 1) q.identity(); m4.compose(V(at.x + Math.cos(a) * r, at.y + Math.sin(a) * r, at.z + z), q, V(k, k, k * long)); bits.setMatrixAt(i, m4) } bits.instanceMatrix.needsUpdate = true }

  // The visitor's grip: light streaming back over his glove like the tail of a comet. off 0 = holding, 1 = gone. It slides off from the wrist to the fingertips, and one last strand stretches and breaks.
  const WN = 54, WM = 44, wp = new Float32Array(WN * (WM + 1) * 6), wc = new Float32Array(WN * (WM + 1) * 6), wg = new THREE.BufferGeometry(), wi = []; for (let n = 0; n < WN; n++) for (let i = 0; i < WM; i++) { const o = (n * (WM + 1) + i) * 2; wi.push(o, o + 1, o + 2, o + 2, o + 1, o + 3) }
  wg.setAttribute('position', new THREE.BufferAttribute(wp, 3)); wg.setAttribute('color', new THREE.BufferAttribute(wc, 3)); wg.setIndex(wi)
  const wisps = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); wisps.frustumCulled = false; scene.add(wisps)
  const wind = (t, off, on) => {
    wisps.visible = on && off < 1; if (!wisps.visible) return
    const at = (n) => man.skeleton.bones.find((b) => b.name === n).getWorldPosition(V()), W = at('handR'), K = at('f1R'), a = K.clone().sub(W).normalize(), x = V(0, 1, 0).cross(a).normalize(), y = a.clone().cross(x), F = [0, 1, 2, 3, 4].map((i) => [at(`f${i}R`), at(`g${i}R`)]), tan = V(), side = V(), p = V(), q0 = V()
    for (let n = 0; n < WN; n++) {
      const last = n === 0, f = last ? 1 : n % 4, [f0, g0] = F[f], phi = last ? 1.4 : seed(n, 11) * TAU, out = x.clone().multiplyScalar(Math.cos(phi)).addScaledVector(y, Math.sin(phi)), tip = g0.clone().sub(f0).multiplyScalar(0.95).add(g0), put = (c, r) => c.clone().addScaledVector(out, r)
      const line = new THREE.CatmullRomCurve3([light.clone(), light.clone().lerp(tip, 0.6).addScaledVector(out, 0.004), put(tip, 0.006), put(g0, 0.0115), put(f0, 0.015), put(W.clone().addScaledVector(a, 0.05), 0.034), put(W.clone().addScaledVector(a, -0.01), 0.044)], false, 'centripetal')
      // how far back over him this one reaches, and when it lets go
      const go = last ? ss(0.55, 1, off) : ss(0.02 + 0.3 * seed(n, 13), 0.5 + 0.3 * seed(n, 14), off), reach = (last ? 0.5 : 0.45 + 0.55 * seed(n, 12)) * (1 - go), bright = (last ? 1.3 : 0.25 + 0.6 * seed(n, 15) ** 2) * (1 - ss(0.75, 1, go))
      for (let i = 0; i <= WM; i++) {
        const v = i / WM, u_ = v * reach; line.getPoint(Math.min(1, u_), p); line.getPoint(Math.min(1, u_ + 0.012), q0); tan.copy(q0).sub(p); side.copy(tan).cross(q0.copy(camera.position).sub(p)).normalize()
        const w = (0.0008 + 0.0017 * seed(n, 16)) * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.88)) ** 0.7 * (1 + (last ? 1.2 : 0)), o = (n * (WM + 1) + i) * 6, flow = 0.72 + 0.28 * Math.sin(v * 9 + t * 7 + n * 2.4), c = bright * (1 - v) ** 0.8 * flow
        wp[o] = p.x - side.x * w; wp[o + 1] = p.y - side.y * w; wp[o + 2] = p.z - side.z * w; wp[o + 3] = p.x + side.x * w; wp[o + 4] = p.y + side.y * w; wp[o + 5] = p.z + side.z * w
        for (const k of [0, 3]) { wc[o + k] = c * 1.5; wc[o + k + 1] = c * lerp(1.15, 0.55, v); wc[o + k + 2] = c * lerp(0.8, 0.16, v) }
      }
    }
    wg.attributes.position.needsUpdate = wg.attributes.color.needsUpdate = true
  }

  const den = new THREE.Scene(), room = makeRoom(), him = makeFigure(man), glow = visitorLight({ size: 0.4, power: 0 }); den.add(room.group, starPoints(1500, 900), him.root, glow); room.hideWall(1); room.setWindow(0); him.root.position.set(-1.1, 0.62, -0.72); him.pose('sleep'); him.setShadow(true); const moon = room.moon.intensity

  // Words, and the visitor's finger, so it is clear what they are doing at each moment.
  const css = document.createElement('style'); css.textContent = `@import url('https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,300..900&display=swap'); body{overflow:hidden;background:#000;font-family:Archivo,sans-serif;color:#f2f1ee}
  body::after{content:'';position:fixed;inset:62% 0 0;background:linear-gradient(transparent,rgba(0,0,0,.82));pointer-events:none;opacity:var(--d,0)} #w,#f{z-index:1} #ring{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);border-radius:50%;border:3px solid #f4f2ec;box-sizing:border-box} #w{position:fixed;left:0;right:0;bottom:12.5%;text-align:center;font-size:3.1vw;font-weight:500;letter-spacing:-.01em;text-shadow:0 0 18px #000,0 0 5px #000}
  #f{position:fixed;left:50%;bottom:4.2%;transform:translateX(-50%);display:flex;align-items:center;gap:.7vw;font-size:1.15vw;color:#c9c7c2;text-shadow:0 0 8px #000} #f i{width:1.5vw;height:1.5vw;border-radius:50%;border:2px solid #ffb066;box-sizing:border-box}`
  const words = Object.assign(document.createElement('div'), { id: 'w' }), finger = Object.assign(document.createElement('div'), { id: 'f' }); finger.innerHTML = '<i></i><span></span>'; document.head.append(css); document.body.append(words, finger)
  const ring = Object.assign(document.createElement('div'), { id: 'ring' }); document.body.append(ring); const dot = finger.firstChild, says = finger.lastChild, canvas = renderer.domElement

  let which = 'fall'; const P = V(), hand = V(), look = V(), light = V()
  /** His right arm stretched to the light, the rest of him trailing. grip 1 closed, 0 open. */
  const reach = (stretch, grip, kick) => (p, t) => {
    const a = Math.sin(t * 2.1), b = Math.sin(t * 2.7 + 1), c = Math.sin(t * 1.7 + 2)
    p.rot('hips', 0.05 * a * kick, 0, 0.06 * b * kick).rot('spine', 0.16, 0.1, 0.04 * a).rot('chest', 0.2, 0.22, -0.08).rot('neck', 0.32, -0.1).rot('head', 0.5 + 0.03 * b, -0.14)
    p.arm('L', { fwd: 0.2 + 0.12 * c * kick, out: 0.95 + 0.1 * a * kick, twist: 0.4, elbow: 0.5 + 0.1 * b, wrist: 0.1 }).curl('L', [0.2, 0.32, 0.42, 0.5, 0.2])
    p.reach('arm', 'R', V(0.2 + 0.02 * b * kick, lerp(0.86, 1.02, stretch), -0.2 + 0.02 * a * kick), V(1, 0, 0.6)).aimHand('R', V(0.02, 1, -0.12), V(-0.25, 0.1, -1)).curl('R', grip < 0 ? 0 : [0.5 * grip, 0.62 * grip, 0.72 * grip, 0.8 * grip, 0.45 * grip])
    p.leg('R', { fwd: -0.18 + 0.16 * a * kick, out: 0.12, knee: 0.35 + 0.12 * b * kick, ankle: -0.6 }).leg('L', { fwd: 0.3 - 0.16 * c * kick, out: 0.2, knee: 0.85 + 0.1 * a * kick, ankle: -0.5 })
  }
  const handAt = () => { man.root.updateMatrixWorld(true); const b = man.skeleton.bones.find((b) => b.name === 'handR'), g = man.skeleton.bones.find((b) => b.name === 'f1R'), a = b.getWorldPosition(V()), c = g.getWorldPosition(V()); return c.add(c.clone().sub(a).multiplyScalar(0.75)) }
  const lightUp = (size, power, dim = 0) => { you.position.copy(light); you.glow.scale.setScalar(size * 2.3); you.light.intensity = power * (1 - dim); you.glow.material.color.copy(warm).lerp(red, Math.min(1, dim * 1.5)).multiplyScalar(1 - ss(0.45, 1, dim)); u.uYou.value.copy(light) }
  const aim = (x, y, z) => { key.position.copy(P).add(V(x, y, z)); key.target.position.copy(P); rim.position.copy(P).add(V(-x * 0.8, y * 0.5, -Math.abs(z) - 1)); rim.target.position.copy(P) }
  const eye = (p, l, fov, roll = 0) => { camera.position.copy(p); camera.up.set(Math.sin(roll), Math.cos(roll), 0); camera.lookAt(l); camera.fov = fov; camera.updateProjectionMatrix() }

  function update(t, dt) {
    const at = (a, b) => ss(a, b, t), shake = (k) => V(Math.sin(t * 41) + Math.sin(t * 67) * 0.6, Math.sin(t * 47 + 1) + Math.sin(t * 59) * 0.6, 0).multiplyScalar(k)
    which = Object.keys(CUT).filter((k) => CUT[k] <= t + 1e-6).at(-1); if (which === 'end') which = 'room'
    const s = t - CUT[which], up = { x: 0 }; u.uTime.value = 20 + t; u.uRotate.value.x = 0.15; u.uYouA.value = 1; u.uStars.value = 1; hole.visorMaterial.uniforms.uLamp.value.copy(grey); man.root.visible = you.visible = true; inkU.uScratch.value = 1; view.u.uVeilA.value = 0; let scale = 1, R = 0; wisps.visible = false; amb.intensity = 0.16; key.intensity = 2; rim.intensity = 1.6
    if (['fall', 'visor', 'strain', 'open'].includes(which)) {
      const slow = which === 'open' ? 0.08 : 1, tt = which === 'open' ? CUT.open + s * slow : t, pull = at(13.5, 20)
      if (tt < CUT.strain) P.set(0, 0, S * lerp(13.5, 8.6, clamp(tt / 20) ** 1.25)); else { P.set(0.44, -0.2, 0.88).multiplyScalar(S * lerp(10, 8, ss(13.5, 20.5, tt))); u.uRotate.value.x = 0.35 } /* his hand stands in the black, inside the ring */ man.root.position.copy(P); man.root.rotation.set(-1.32 + Math.sin(tt * 0.6) * 0.08, 0, Math.sin(tt * 0.42) * (which === 'fall' ? 0.42 : 0.14)); if (which === 'visor') man.root.rotation.set(-0.95, 0, 0.1 + Math.sin(t * 0.5) * 0.06)
      if (which === 'strain' || which === 'open') man.root.rotation.set(-0.42, 0.12, 0.06 + Math.sin(tt * 0.6) * 0.03); man.act(reach(pull, which === 'open' ? lerp(0.12, 0, ss(0.1, 0.6, s)) + 0.95 * ss(1.25, 2.1, s) : 0.12 + 0.05 * Math.sin(t * 2.3), which === 'open' ? 0.5 : which === 'strain' ? 1.5 : 1)); man.update(tt, dt); hand.copy(handAt()); light.copy(hand)
      if (which === 'fall') { aim(4, 4, 2.5); key.intensity = 2.2; const k = s / 6.5; eye(P.clone().add(V(lerp(4.6, 3.0, k), lerp(2.2, 1.1, k), lerp(5.6, 2.9, k))).add(shake(0.006)), P.clone().add(V(lerp(-1.5, -1.2, k), 0.3, -10)), 50, lerp(-0.12, 0.1, k)); debris(P, t, 26, 5, true) }
      if (which === 'visor') { const h = man.head.getWorldPosition(V()), k = ss(0, 6.4, s), d = lerp(1.7, 0.42, k); aim(3, 3, -3); key.intensity = 1.5; rim.intensity = 0.5; light.set(h.x + lerp(0.55, 0.34, k), h.y + 0.24, h.z - lerp(0.95, 0.75, k)); eye(h.clone().add(V(lerp(-0.6, -0.05, k), lerp(-0.12, 0.0, k), -d)).add(shake(0.0012)), h, 42, lerp(0.14, 0, k)); debris(P, t, 26, 5, s < 3) }
      if (which === 'strain' || which === 'open') { const k = which === 'open' ? 1 : s / 6.5, c = which === 'open' ? ss(0, 2.4, s) : 0; aim(-3, 3, 2); eye(hand.clone().add(V(lerp(0.95, 0.56, k), lerp(-0.12, -0.2, k), lerp(2.0, 0.86, k))).add(shake(which === 'open' ? 0 : 0.002 + 0.012 * k * k)), hand.clone().add(V(lerp(-0.05, 0.0, k), lerp(-0.06, 0.0, k), 0)), lerp(46, 40, k), lerp(0.05, -0.12, k)); if (which === 'open') light.lerp(V(0, 0, 0), (2.6 * ss(0.35, 2.4, s) ** 1.7) / light.length()).add(V(0.05 * ss(0.3, 1.6, s), 0.3 * ss(0.3, 1.9, s), 0)); debris(P, tt, 46, 12, true) }
      wind(tt, which === 'open' ? clamp(s / 1.7) : 0, which !== 'visor'); lightUp(which === 'visor' ? 0.26 : which === 'fall' ? 1.5 : lerp(0.34, 0.3, pull), which === 'visor' ? 0.22 : 0.5); if (which === 'strain' || which === 'open') { const warmth = which === 'open' ? 1 - ss(0.1, 1.5, s) : 1; you.light.position.copy(camera.position).sub(light).setLength(0.16 * warmth).add(V(0, 0.07 * warmth, 0.06 * warmth)); you.light.intensity = lerp(0.02, 0.045 + 0.006 * Math.sin(t * 6), warmth) } else you.light.position.set(0, 0, 0)
    } else if (which === 'thrown') { // the light's own eyes, looking back at him
      const k = s / 2.4, d = 1.75 + 700 * ss(0.14, 1.45, k) ** 3.4; light.set(0, 0, S * 5.6); P.copy(light).add(V(0.1 + d * 0.04, -0.75 + d * 0.06, d)); man.root.position.copy(P); man.root.rotation.set(-0.95 + k * 1.3, 0.0, 0.1 + k * 1.5); man.act(reach(1, 0, 1)); man.update(t, dt); aim(2.5, 3, -4); eye(light, light.clone().add(V(0.05, 0.03, 1)), lerp(56, 74, k), k * 0.2); lightUp(0.01, 1.2); you.glow.scale.setScalar(1e-3); debris(light, 100 - s * s * 3, 90, lerp(4, 60, k), k > 0.1)
    } else if (which === 'watch') { // from behind him: so small, and the light smaller still
      P.set(0, -1.2, S * 13 + s * 1.6); man.root.position.copy(P); man.root.rotation.set(-0.35, 0.3, -0.62 + s * 0.05); man.pose('float'); man.update(t, dt); const k = 1 - Math.exp(-s * 1.05); light.set(lerp(-0.6, -1.72 * S, k), lerp(0.4, 1.78 * S, k), lerp(S * 12.6, 0, k)); aim(-3, 3, 3); key.intensity = 1.3
      eye(P.clone().add(V(1.6, 0.9, 10.5)), V(0, 6, 0), 42, 0.03); lightUp(camera.position.distanceTo(light) * lerp(0.07, 0.034, k), 0, 0.42 * ss(1.2, 4.6, s)); debris(P, t * 0.05, 1, 1, true)
    } else if (which === 'gone') {
      P.set(0, -1.2, S * 13.2); man.root.position.copy(P); man.root.rotation.set(0.05, 0, -0.1); man.pose('float'); man.update(t, dt); const h = man.head.getWorldPosition(V()), k = ss(0, 5, s); aim(3, 3, -3); key.intensity = 1.4; rim.intensity = 0.4; light.set(h.x - 0.36, h.y + 0.3, h.z - 1.15)
      eye(h.clone().add(V(lerp(0.34, 0.12, k), -0.01, -lerp(0.72, 0.56, k))), h, 42, 0); const dim = ss(0.4, 3.8, s); lightUp(1e-3, 0); u.uYouA.value = lerp(0.8, 0, dim); hole.visorMaterial.uniforms.uLamp.value.copy(grey).lerp(red, ss(0, 0.6, dim)); debris(P, 0, 0, 1, false)
    } else if (which === 'dive') { // in, then turning to see everything there is close to a point
      man.root.visible = false; const k = s / 8.4, r = k < 0.52 ? lerp(8.6, 1.52, (k / 0.52) ** 0.8) : 1 + 0.52 * (1 - ss(0.52, 0.99, k)) ** 2.6 + 0.0004, turn = ss(0.34, 0.72, k) * Math.PI; P.set(0, S * r * 0.1, S * r); const f = V(Math.sin(turn), 0.05 * Math.sin(turn) - 0.1 * Math.cos(turn), -Math.cos(turn)); eye(P.clone().add(shake(0.02 * (1 - k))), P.clone().add(f), lerp(58, 88, ss(0, 0.5, k)), lerp(0, 0.5, ss(0, 0.8, k))); light.set(0, 0, 1e5); lightUp(1e-3, 0); debris(P, s, 90, 40, k < 0.3); if (k > 0.6) { const c = clamp((k - 0.6) / 0.385); R = innerWidth * 0.6 * (1 - ss(0, 1, c ** 0.8)) ** 1.5 + 1.5; scale = Math.min(1, (R / innerHeight) * 2.04) }
    } else { // the same small light, now a screen in the dark
      const grow = ss(0.2, 5, s); scale = lerp(0.012, 1, grow ** 2.2); camera.near = 0.05; const n = KNOCKS.filter((k) => k <= t), last = n.at(-1), f = last === undefined ? 0 : Math.exp(-(t - last) * 3.2)
      camera.position.set(-1.1, 1.2, -1.98).add(V(Math.sin(t * 70), Math.cos(t * 63), 0).multiplyScalar(0.004 * f)); camera.up.set(0, 1, 0); camera.lookAt(-1.1, 1.08, 0); camera.fov = 46; camera.updateProjectionMatrix()
      if (t > KNOCKS[2] + 0.35) { him.pose('sit'); him.look(0, t > 51 ? 0.12 : -0.1) } else if (n.length) him.look(0, 0.25 * n.length); else { him.pose('sleep'); him.look(0, 0) } him.update(t, dt)
      room.lamp.set(0); room.screen.set(0.1 + 0.12 * n.length + 0.25 * ss(49.6, 51, t)); room.moon.intensity = moon * 0.35; room.clock(t); room.flash(f * 0.25); glow.position.set(-1.1, 1.3, -1.5); glow.light.intensity = 0.07 + f * 0.6 + 0.16 * ss(49.6, 51, t); glow.glow.scale.setScalar(1e-3); inkU.uScratch.value = 0.5
      up.x = f
    }
    canvas.style.transform = `scale(${scale})`; canvas.style.clipPath = R ? `circle(${R / scale}px)` : 'none'; ring.style.cssText = R ? `display:block;width:${R * 2}px;height:${R * 2}px` : 'display:none'; canvas.style.opacity = which === 'room' ? ss(0.1, 0.5, s) : 1
    const w = WORDS.find(([a, b]) => t >= a && t < b); words.textContent = w ? w[2] : ''; words.style.opacity = w ? Math.min(ss(w[0], w[0] + 0.45, t), 1 - ss(w[1] - 0.25, w[1], t)) : 0
    document.body.style.setProperty('--d', w ? words.style.opacity : which === 'room' && s > 4.6 ? 0.8 : 0); const before = t < 20.05, holds = before ? fast || t > 12.5 : fast && t > 25.2 && t < 47.2, tap = t > KNOCKS[0] - 0.5 && t < KNOCKS[2] + 0.8, gone = t >= 20.05 && t < 24; finger.style.opacity = holds || tap || gone ? 1 : 0; says.textContent = tap ? 'Visitor knocks' : gone ? 'Visitor has let go' : before ? 'Visitor is holding on' : 'Visitor holds to go faster'; dot.style.background = holds || up.x > 0.35 ? '#ffb066' : 'transparent'; dot.style.transform = `scale(${1 + 0.5 * (up.x || 0)})`; if (!w && +finger.style.opacity) document.body.style.setProperty('--d', 0.75)
  }
  const back = (r) => hole.draw(r, camera); back.first = (r) => hole.prepare(r, camera)
  return { update, render: () => (which === 'room' ? view.render(den, camera) : view.render(scene, camera, back)) }
}
