// The black hole: the way there through the asteroids, then the letting go. He can go no further, the visitor is holding on to him, and only the visitor can end it.
import { inkMaterial, LAMP } from './ink.js'

// The story clock of `letgo`. [part, from, to, seconds it takes left alone, seconds with the button held]
const PARTS = [['fall', 0, 6.5, 5, 3], ['visor', 6.5, 13.5, 5.5, 3.5], ['strain', 13.5, 20, 4.8, 3.8], ['open', 20, 22.4, 2.4, 2.4], ['thrown', 22.4, 24.8, 1.7, 1.7], ['watch', 24.8, 29.4, 3.6, 2.2], ['gone', 29.4, 34.6, 3.8, 2.4], ['dive', 34.6, 43, 6.5, 4]]
const EASY = 0.6 // how firmly the light lies in his hand when nobody is holding the button
const FAR = 13.7, LET = 17.5, SLIP = 14 // when each line comes on that clock, and how many seconds he waits to be let go of before the light slips off by itself
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

/** film: everything the scenes share, handed over by main.js. Things that change identity are read through it every time: film.ch (this scene's own state, new on every go()), film.T, film.city, film.rec. */
export function makeEdge(film) {
  const { THREE, B, fig, hole, canyon, ship, yearsWorld, earth, dust, score, camera, cam, eye, I, P, V, UP, E, Q, tmp, tmp2, youB, rooms, GATE, R0, TAU, LINES, coach, $, go, say, shoot, depth, stageB, steer, sizeHole, shipYou, slim, lens, clamp, lerp, ss, damp } = film
  const S = 60, O = hole.centre, END = O.z + S * 13.5, u = hole.u, lamp = hole.visorMaterial.uniforms.uLamp.value // S: metres to one hole radius. END: where the canyon hands over
  const WARM = new THREE.Color(LAMP), RED = new THREE.Color(0xff3a12), seed = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v) }

  // ---- his light, made of light: a glow that fades out without an edge
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap(THREE, ss), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); flare.visible = false; B.add(flare)

  // ---- bits of rock that streak past, so speed can be felt
  const N = 260, bits = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), inkMaterial({ tone: 0.8 }), N), bit = new Float32Array(N * 7), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V(), at = V()
  bits.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bits.frustumCulled = false; bits.visible = false; B.add(bits)
  for (let i = 0; i < N; i++) { const a = seed(i, 1) * TAU, r = 3.4 + seed(i, 2) ** 0.7 * 26; bit.set([Math.cos(a) * r, Math.sin(a) * r, seed(i, 3) * 90, 0.7 + seed(i, 5) * 0.6, 0.02 + seed(i, 4) ** 5 * 0.3, seed(i, 6), seed(i, 7)], i * 7) }
  /** way: metres gone by. long: how stretched they are. grow: 0 to 1, so that they can come up slowly. */
  const debris = (c, way, long, grow = 1) => {
    bits.visible = grow > 0; if (!bits.visible) return; const a = bits.instanceMatrix.array
    for (let i = 0; i < N; i++) {
      const j = i * 7, k = bit[j + 4] * grow, x = c.x + bit[j], y = c.y + bit[j + 1], z = c.z + ((bit[j + 2] + way * bit[j + 3]) % 90) - 45
      if (long > 1) { const o = i * 16; a.fill(0, o, o + 16); a[o] = a[o + 5] = k; a[o + 10] = k * long; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1 } else { q.setFromEuler(e.set(way * bit[j + 5], way * bit[j + 6], i)); m4.compose(at.set(x, y, z), q, sc.setScalar(k)).toArray(a, i * 16) }
    }
    bits.instanceMatrix.needsUpdate = true
  }

  // ---- the visitor's grip: light streaming back over his glove like the tail of a comet. It slides off from the wrist to the fingertips, and one last strand stretches and breaks.
  const WN = 54, WM = 44, wp = new Float32Array(WN * (WM + 1) * 6), wc = new Float32Array(WN * (WM + 1) * 6), wg = new THREE.BufferGeometry(), order = []; for (let n = 0; n < WN; n++) for (let i = 0; i < WM; i++) { const o = (n * (WM + 1) + i) * 2; order.push(o, o + 1, o + 2, o + 2, o + 1, o + 3) }
  wg.setAttribute('position', new THREE.BufferAttribute(wp, 3).setUsage(THREE.DynamicDrawUsage)); wg.setAttribute('color', new THREE.BufferAttribute(wc, 3).setUsage(THREE.DynamicDrawUsage)); wg.setIndex(order)
  const wisps = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); wisps.frustumCulled = false; wisps.visible = false; B.add(wisps)
  const strand = Array.from({ length: WN }, (_, n) => ({ phi: n ? seed(n, 11) * TAU : 1.4, far: seed(n, 12), g0: 0.02 + 0.3 * seed(n, 13), g1: 0.5 + 0.3 * seed(n, 14), b: 0.25 + 0.6 * seed(n, 15) ** 2, w: 0.0008 + 0.0017 * seed(n, 16) }))
  const bone = (n) => fig.skeleton.bones.find((b) => b.name === n), handB = bone('handR'), F = [0, 1, 2, 3, 4].map((i) => ({ f: bone(`f${i}R`), g: bone(`g${i}R`), a: V(), b: V(), tip: V() })), wrist = V(), along = V(), sideX = V(), sideY = V(), out = V(), light = V(), hand = V()
  const K = Array.from({ length: 9 }, () => V()), poly = new Float32Array(6 * 12), line = new Float32Array((WM + 2) * 3) // the points of one strand, its six smooth pieces, and where it runs
  /** Six cubic pieces through K[1..7], the same curve three.js calls centripetal. */
  const smooth = () => {
    K[0].copy(K[1]).multiplyScalar(2).sub(K[2]); K[8].copy(K[7]).multiplyScalar(2).sub(K[6])
    for (let i = 0; i < 6; i++) { const a = K[i], b = K[i + 1], c = K[i + 2], d = K[i + 3], d1 = Math.sqrt(Math.sqrt(b.distanceToSquared(c))) || 1; let d0 = Math.sqrt(Math.sqrt(a.distanceToSquared(b))), d2 = Math.sqrt(Math.sqrt(c.distanceToSquared(d))); if (d0 < 1e-4) d0 = d1; if (d2 < 1e-4) d2 = d1
      for (let k = 0; k < 3; k++) { const x0 = a.getComponent(k), x1 = b.getComponent(k), x2 = c.getComponent(k), x3 = d.getComponent(k), t0 = ((x1 - x0) / d0 - (x2 - x0) / (d0 + d1) + (x2 - x1) / d1) * d1, t1 = ((x2 - x1) / d1 - (x3 - x1) / (d1 + d2) + (x3 - x2) / d2) * d1, o = i * 12 + k * 4; poly[o] = x1; poly[o + 1] = t0; poly[o + 2] = -3 * x1 + 3 * x2 - 2 * t0 - t1; poly[o + 3] = 2 * x1 - 2 * x2 + t0 + t1 } }
  }
  /** off: 0 holding, 1 gone. grip: 0 the light lies loosely at his fingertips, 1 it has hold of him. burst: brighter, just as it takes hold. */
  const wind = (t, off, grip, burst = 0) => {
    wisps.visible = off < 1; if (!wisps.visible) return
    for (const f of F) { f.a.setFromMatrixPosition(f.f.matrixWorld).sub(P); f.b.setFromMatrixPosition(f.g.matrixWorld).sub(P); f.tip.copy(f.b).sub(f.a).multiplyScalar(0.95).add(f.b) } // measured from him, since numbers this far from the middle of the world are coarse
    wrist.setFromMatrixPosition(handB.matrixWorld).sub(P); along.copy(F[1].a).sub(wrist).normalize(); sideX.copy(UP).cross(along).normalize(); sideY.copy(along).cross(sideX); wisps.position.copy(P); wisps.updateMatrixWorld(); const l = tmp.copy(light).sub(P), ex = camera.position.x - P.x, ey = camera.position.y - P.y, ez = camera.position.z - P.z
    for (let n = 0; n < WN; n++) {
      const w = strand[n], last = n === 0, f = F[last ? 1 : n % 4]; out.copy(sideX).multiplyScalar(Math.cos(w.phi)).addScaledVector(sideY, Math.sin(w.phi))
      K[1].copy(l); K[2].copy(l).lerp(f.tip, 0.6).addScaledVector(out, 0.004); K[3].copy(f.tip).addScaledVector(out, 0.006); K[4].copy(f.b).addScaledVector(out, 0.0115); K[5].copy(f.a).addScaledVector(out, 0.015); K[6].copy(wrist).addScaledVector(along, 0.05).addScaledVector(out, 0.034); K[7].copy(wrist).addScaledVector(along, -0.01).addScaledVector(out, 0.044); smooth()
      // how far back over him this one reaches, and when it lets go
      const gone = last ? ss(0.55, 1, off) : ss(w.g0, w.g1, off), reach = (last ? 0.5 : 0.45 + 0.55 * w.far) * (1 - gone) * lerp(0.42, 1, grip), bright = (last ? 1.3 : w.b) * (1 - ss(0.75, 1, gone)) * lerp(last ? 1 : 0.3, 1, grip) * (1 + burst * 1.6)
      for (let i = 0; i <= WM + 1; i++) { const x = Math.min(0.99999, (i / WM) * reach) * 6, j = x | 0, y = x - j, o = j * 12; for (let k = 0; k < 3; k++) { const c = o + k * 4; line[i * 3 + k] = poly[c] + y * (poly[c + 1] + y * (poly[c + 2] + y * poly[c + 3])) } }
      let ux = 0, uy = 0, uz = 0
      for (let i = 0; i <= WM; i++) {
        const v = i / WM, j = i * 3, px = line[j], py = line[j + 1], pz = line[j + 2], tx = line[j + 3] - px, ty = line[j + 4] - py, tz = line[j + 5] - pz, cx = ex - px, cy = ey - py, cz = ez - pz; let sx = ty * cz - tz * cy, sy = tz * cx - tx * cz, sz = tx * cy - ty * cx; const len = Math.sqrt(sx * sx + sy * sy + sz * sz); if (len > 1e-12) { ux = sx / len; uy = sy / len; uz = sz / len }
        const wide = w.w * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.88)) ** 0.7 * (last ? 2.2 : 1) * (1 + burst * 0.5), o = (n * (WM + 1) + i) * 6, c = bright * (1 - v) ** 0.8 * (0.72 + 0.28 * Math.sin(v * 9 + t * 7 + n * 2.4)); sx = ux * wide; sy = uy * wide; sz = uz * wide
        wp[o] = px - sx; wp[o + 1] = py - sy; wp[o + 2] = pz - sz; wp[o + 3] = px + sx; wp[o + 4] = py + sy; wp[o + 5] = pz + sz; wc[o] = wc[o + 3] = c * 1.5; wc[o + 1] = wc[o + 4] = c * lerp(1.15, 0.55, v); wc[o + 2] = wc[o + 5] = c * lerp(0.8, 0.16, v)
      }
    }
    wg.attributes.position.needsUpdate = wg.attributes.color.needsUpdate = true
  }

  // ---- him: his right arm stretched to the light, the rest of him trailing
  const pose = { t: 0, stretch: 0, grip: 0.12, kick: 1, x: 0, y: 0 }, goal = V(), elbow = V(1, 0, 0.6), fingers = V(0.02, 1, -0.12), palm = V(-0.25, 0.1, -1), curl = [0, 0, 0, 0, 0], loose = [0.2, 0.32, 0.42, 0.5, 0.2], armL = { fwd: 0, out: 0, twist: 0.4, elbow: 0, wrist: 0.1 }, legR = { fwd: 0, out: 0.12, knee: 0, ankle: -0.6 }, legL = { fwd: 0, out: 0.2, knee: 0, ankle: -0.5 }
  const reaching = (p) => {
    const { t, stretch, kick, x, y } = pose, g = Math.max(0, pose.grip), a = Math.sin(t * 2.1), b = Math.sin(t * 2.7 + 1), c = Math.sin(t * 1.7 + 2)
    p.rot('hips', 0.05 * a * kick, 0, 0.06 * b * kick).rot('spine', 0.16, 0.1, 0.04 * a).rot('chest', 0.2, 0.22, -0.08).rot('neck', 0.32, -0.1).rot('head', 0.5 + 0.03 * b, -0.14)
    armL.fwd = 0.2 + 0.12 * c * kick; armL.out = 0.95 + 0.1 * a * kick; armL.elbow = 0.5 + 0.1 * b; p.arm('L', armL).curl('L', loose)
    curl[0] = 0.5 * g; curl[1] = 0.62 * g; curl[2] = 0.72 * g; curl[3] = 0.8 * g; curl[4] = 0.45 * g; p.reach('arm', 'R', goal.set(0.2 + 0.02 * b * kick + x, lerp(0.86, 1.02, stretch) + y * 0.4, -0.2 + 0.02 * a * kick - y), elbow).aimHand('R', fingers, palm).curl('R', curl)
    legR.fwd = -0.18 + 0.16 * a * kick; legR.knee = 0.35 + 0.12 * b * kick; legL.fwd = 0.3 - 0.16 * c * kick; legL.knee = 0.85 + 0.1 * a * kick; p.leg('R', legR).leg('L', legL)
  }
  /** Puts him at P, moves him, and says where the light goes: just past his fingertips. */
  const stand = (x, y, z, dt) => { fig.root.position.copy(P); fig.root.quaternion.setFromEuler(E.set(x, y, z)); fig.root.scale.setScalar(1); fig.update(film.T, dt); fig.root.updateMatrixWorld(true); hand.setFromMatrixPosition(F[1].f.matrixWorld); hand.addScaledVector(tmp.copy(hand).sub(tmp2.setFromMatrixPosition(handB.matrixWorld)), 0.75); light.copy(hand) }
  /** A pose for the first frame after a cut: there at once, not on his next drawing. */
  const cutTo = (name) => { fig.ease = 1e-3; if (name === 'act') fig.act(reaching); else fig.pose(name); fig.update(film.T + 2, 0.02) }

  // ---- light: the canyon's own three suns, turned and dimmed for each shot, so that no shader ever has to be written again
  const suns = canyon.lights.children.filter((l) => l.isDirectionalLight), soft = canyon.lights.children.find((l) => l.isAmbientLight), was = suns.map((l) => ({ p: l.position.clone().normalize(), i: l.intensity })), soft0 = soft.intensity
  const suns1 = (x, y, z, key, rim, w = 1) => {
    suns[0].position.set(x, y, z).normalize().multiplyScalar(w).addScaledVector(was[0].p, 1 - w); suns[1].position.set(-x * 0.8, y * 0.5, -Math.abs(z) - 1).normalize().multiplyScalar(w).addScaledVector(was[1].p, 1 - w); suns[0].intensity = lerp(was[0].i, key, w); suns[1].intensity = lerp(was[1].i, rim, w); suns[2].intensity = was[2].i * (1 - w); soft.intensity = lerp(soft0, 0.16, w)
  }
  const shine = (size, power, dim = 0, k = 1) => { flare.visible = size > 0; flare.position.copy(light); flare.scale.setScalar(Math.max(1e-3, size * 2.3)); flare.material.color.setRGB(1, 1, 1).lerp(RED, Math.min(1, dim * 1.5)).multiplyScalar(k * (1 - ss(0.45, 1, dim))); youB.position.copy(light); youB.light.intensity = power * (1 - dim); u.uYou.value.copy(light) }

  // ---- a soft shadow under the words, because the disc behind them is as white as they are
  const under = document.createElement('div'); under.style.cssText = 'position:absolute;inset:62% 0 0;z-index:-1;opacity:0;transition:opacity .5s;background:linear-gradient(#0000,#000c)'; $('hud').append(under); const words = (on) => { if (words.on !== on) { words.on = on; under.style.opacity = on ? 1 : 0 } }

  // ---- camera
  const shaken = V(), shake = (t, k) => (calm ? shaken.set(0, 0, 0) : shaken.set(Math.sin(t * 41) + Math.sin(t * 67) * 0.6, Math.sin(t * 47 + 1) + Math.sin(t * 59) * 0.6, 0).multiplyScalar(k))
  const rightC = V(), upC = V(), shot = (dt, fov, roll = 0) => { cam.up.set(Math.sin(roll), Math.cos(roll), 0); cam.fov = fov; cam.p.add(shaken); shoot(dt, Infinity); shaken.set(0, 0, 0); rightC.setFromMatrixColumn(camera.matrixWorld, 0); upC.setFromMatrixColumn(camera.matrixWorld, 1) }
  const lean = (k) => light.addScaledVector(rightC, I.sx * k).addScaledVector(upC, I.sy * k * 0.8) // the light follows the visitor's finger a little
  /** The first shot, from behind him, k 0 to 1. The canyon ends in it, so that nothing jumps. */
  const behind = (k) => {
    if (slim()) { cam.p.set(lerp(3.2, 2.3, k), lerp(2.7, 1.6, k), lerp(7, 4.2, k)); cam.l.set(lerp(-0.9, -1.9, k), 0.6, -10); cam.fov = 48 } else { cam.p.set(lerp(4.6, 3, k), lerp(2.2, 1.1, k), lerp(5.6, 2.9, k)); cam.l.set(lerp(-1.5, -1.2, k), 0.3, -10); cam.fov = 50 }
    cam.p.add(P); cam.l.add(P); return lerp(-0.12, 0.1, k)
  }

  const canyonScene = {
    enter({ carry }) {
      stageB('space'); depth(0.1, 9000); fig.suit = 1; fig.look(0.2, 0.1); score.mix('hole', 0.35); score.energy = 0; score.clock = false; Object.assign(film.ch, { stage: 'drift', z: GATE - 30, x: 0, y: 0, tilt: 0, life: 0, speed: carry ? clamp(carry, 40, 330) : 40, q0: null }); say(LINES.canyon, 8); if (!carry) this.update(1e-4, true)
      if (carry) { film.ch.z = film.ch.pz = P.z; film.ch.x = P.x; film.ch.y = P.y - R0; film.ch.q0 = fig.root.quaternion.clone() } // carries on from exactly where he is
    },
    update(dt, snap) {
      const s = film.ch, left = s.z - END, near = ss(300, 0, left); ship.group.visible = yearsWorld.mesh.visible = earth.mesh.visible = s.t < 1.6 && !snap // all behind him; only a glimpse while the view is still turning
      // Always on his way; holding is more than twice as fast. He brakes into the first shot of what follows.
      s.speed = Math.min(damp(s.speed, lerp(92, 236, I.push), 2.4, dt), 10 + left * 1.55); s.z = Math.max(END, s.z - s.speed * dt); const x0 = s.x, y0 = s.y, most = Math.max(45, s.speed * 0.6) * dt, ease = (v, to) => v + clamp(damp(v, to, lerp(0.8, 5, near), dt) - v, -most, most); s.x = ease(s.x, steer(I.x) * 9 * (1 - near)); s.y = ease(s.y, steer(I.y) * 6 * (1 - near)); P.set(s.x, R0 + s.y, s.z)
      s.tilt = damp(s.tilt, 1 - near, 1.2, dt); const w = s.tilt; fig.root.scale.setScalar(1); fig.root.position.copy(P); fig.root.quaternion.setFromEuler(E.set(-0.35 * w + Math.sin(film.T * 0.23) * 0.12 * w, (Math.PI * 0.86 + Math.sin(film.T * 0.17) * 0.25) * w, (0.95 + Math.sin(film.T * 0.19) * 0.1) * w)); if (s.q0 && s.t < 2) fig.root.quaternion.slerp(s.q0, 1 - ss(0, 2, s.t))
      if (left > 500) coach.ask('faster', { soon: true })
      // The light goes to his hand, and he reaches for it.
      if (near > 0.02) { s.life += dt; pose.t = s.life; pose.stretch = 0; pose.grip = 0.17; pose.kick = 1; pose.x = pose.y = 0; fig.act(reaching); fig.look(0, 0) } else fig.pose('float')
      const hold = ss(0.05, 0.75, near); if (hold > 0) { Q.setFromEuler(E.set(-1.32 + Math.sin(s.life * 0.6) * 0.08, 0, Math.sin(s.life * 0.42) * 0.42)); fig.root.quaternion.slerp(Q, hold) }
      const roll = behind(0) * near; tmp.copy(cam.p); tmp2.copy(cam.l); const fov = cam.fov, b = I.sx * 0.5; cam.p.set(P.x + Math.sin(b) * 8.5, P.y + 1.1 + I.sy * 1.6, P.z + Math.cos(b) * 8.5).lerp(tmp, near); cam.l.set(P.x, P.y, P.z - 10).lerp(tmp2, near); cam.fov = lerp(42, fov, near); cam.up.set(Math.sin(roll), Math.cos(roll), 0)
      if (!snap) { const dz = s.z - (s.pz ?? s.z); for (const v of [eye.p, eye.l]) { v.x += s.x - x0; v.y += s.y - y0; v.z += dz } } s.pz = s.z; shoot(dt, snap ? Infinity : lerp(2.4, 30, near ** 3))
      light.copy(P).add(tmp.set(I.sx * 5, 0.8 + I.sy * 3, -7)); if (hold > 0) { fig.update(film.T, dt); fig.root.updateMatrixWorld(true); hand.setFromMatrixPosition(F[1].f.matrixWorld); hand.addScaledVector(tmp.copy(hand).sub(tmp2.setFromMatrixPosition(handB.matrixWorld)), 0.75); light.lerp(hand, hold) }
      shine(hold > 0 ? 1.5 : 0, lerp(22, 0.5, ss(0, 0.6, hold)), 0, hold); youB.glow.scale.setScalar(Math.max(1e-3, 2.2 * (1 - hold))); suns1(4, 4, 2.5, 2.2, 1.6, near); canyon.update(film.T, dt, tmp.copy(light).sub(canyon.group.position)); sizeHole()
      if (ship.group.visible) ship.update(film.T, dt, ship.group.worldToLocal(shipYou.copy(light)), rooms); dust.update(dt, camera)
      if (s.z <= END + 0.02) go('letgo', { life: s.life })
    },
    leave(to) { if (to !== 'letgo') tidy() },
  }
  /** Puts back everything these two scenes borrowed. */
  const tidy = () => {
    lens(); words(false); score.hush(false); score.riseRate = 0.09; flare.visible = wisps.visible = bits.visible = false; fig.root.visible = true; fig.ease = 0.8; fig.look(0, 0); suns.forEach((l, i) => { l.position.copy(was[i].p); l.intensity = was[i].i }); soft.intensity = soft0; dust.points.visible = ship.group.visible = yearsWorld.mesh.visible = earth.mesh.visible = true
    youB.glow.visible = true; youB.glow.scale.setScalar(2.4); youB.light.position.set(0, 0, 0); youB.light.intensity = 30; u.uRotate.value.x = 0.15; u.uYouA.value = 1; u.uYou.value.set(0, 0, 0); lamp.copy(WARM); canyon.group.visible = canyon.lights.visible = false
  }

  const SOUND = { // what is heard as each part begins
    fall: () => { score.mix('fall', 0.5); score.riseRate = -0.35 }, visor: () => { score.mix('hole', 0.5); score.riseRate = 0.05 }, strain: () => { score.mix('strain', 0.5); score.riseRate = 0.3 },
    open: () => { score.mix('silence', 0.06); score.hush(true) }, thrown: () => { score.hush(false); score.whoosh(0.9); score.knock('soft', 1) }, watch: () => { score.mix('hole', 0.5); score.riseRate = 0 }, gone: () => score.mix('silence', 0.5), dive: () => { score.mix('fall', 0.5); score.riseRate = -0.5; score.whoosh(0.7) },
  }
  const letgo = {
    enter({ life = 0 }) {
      const s = film.ch; stageB('space'); ship.group.visible = yearsWorld.mesh.visible = earth.mesh.visible = false; youB.glow.visible = false; depth(0.1, 9000); fig.suit = 1; fig.look(0, 0); fig.root.visible = true; score.energy = 0; score.clock = false; say('')
      Object.assign(s, { c: 0, part: -1, stage: '', q: 0, wait: 0, slip: 0, grip: I.hold ? 1 : EASY, burst: 0, told: false, press: false, held: false, life, way: 0, dull: 0, idle: 0 }); if (fig.poseName !== 'act') cutTo('act'); this.update(1e-4)
    },
    /** The light leaves his hand. */
    release() { const s = film.ch; s.c = PARTS[3][1]; say(''); words(false) },
    tap() { if (film.ch.told) film.ch.press = true },
    clock(s, dt) { // moves the story on. By itself, faster when held, except where it waits for the visitor
      const [name, a, b, free, fast] = PARTS[Math.max(0, s.part)]; let c = Math.min(b, s.c + dt * (b - a) * lerp(1 / free, 1 / fast, I.push))
      if (name === 'strain') {
        if (s.c < FAR && c >= FAR) { say(LINES.far, 0); words(true) }
        if (!s.told) {
          c = Math.min(c, LET); if (c >= LET) { s.told = true; say(LINES.let, 0) }
        } else { // one thing to do, whichever way they came: whoever is holding takes the finger off, anyone else clicks. Nobody is asked to hold on first
          if (I.hold) s.press = true; else if (s.press || (s.slip += dt) > SLIP) return this.release(); coach.ask(I.hold ? 'let' : 'loose')
        }
        if (c >= b) { c = b - 1e-4; s.wait += dt } // and here it stays, for as long as they hold
      }
      s.c = c
    },
    update(dt) {
      const s = film.ch; if (s.part >= 0) this.clock(s, dt); if (s.c >= 43 - 1e-6) { go('home', { fell: true }); return }
      let n = 0; while (n < PARTS.length - 1 && s.c >= PARTS[n + 1][1]) n++; const [name, from, to] = PARTS[n], t = s.c - from, k = t / (to - from), T = slim(), fresh = n !== s.part, h = tmp2
      if (fresh) { s.part = n; s.way = 0; SOUND[name](); this.cut(name) } s.stage = name === 'strain' && s.told ? 'let' : name
      if (I.hold && !s.held && s.grip < 0.8) s.burst = 1; s.held = I.hold; s.grip = damp(s.grip, I.hold ? 1 : EASY, I.hold ? 9 : 2.2, dt); s.burst *= Math.exp(-dt * 3); if (n < 3) s.grip0 = s.grip
      const speed = dt * (to - from) / lerp(PARTS[n][3], PARTS[n][4], I.push); s.life += name === 'open' ? dt * 0.08 : dt; const L = s.life; pose.t = L; wisps.visible = false; youB.light.position.set(0, 0, 0); u.uYouA.value = 1; lamp.copy(WARM)

      if (name === 'fall') { // from behind: falling towards it, reaching for the light
        P.set(0, O.y, O.z + S * lerp(13.5, 8.6, (s.c / 20) ** 1.25)); pose.stretch = 0; pose.grip = 0.12 + 0.05 * Math.sin(L * 2.3); pose.kick = 1; pose.x = I.sx * 0.12; pose.y = I.sy * 0.1; stand(-1.32 + Math.sin(L * 0.6) * 0.08, 0, Math.sin(L * 0.42) * 0.42, dt); const roll = behind(k); shake(film.T, 0.006 * ss(0, 0.15, k)); shot(dt, cam.fov, roll)
        lean(0.16); if (s.grip < 1) light.y += (1 - s.grip) * 0.05 * Math.sin(L * 3); suns1(4, 4, 2.5, 2.2, 1.6); s.way += speed * 26; debris(P, s.way, 5, ss(0, 0.25, k)); shine(1.5, 0.5); wind(L, 0, s.grip, s.burst); canyon.update(film.T, dt, tmp.copy(light).sub(canyon.group.position)); dust.update(dt, camera)
      } else if (name === 'visor') { // his face is the hole, and the light he is holding on to
        P.set(0, O.y, O.z + S * lerp(13.5, 8.6, (s.c / 20) ** 1.25)); pose.stretch = 0; pose.grip = 0.12 + 0.05 * Math.sin(L * 2.3); pose.kick = 1; pose.x = pose.y = 0; stand(-0.95, 0, 0.1 + Math.sin(L * 0.5) * 0.06, dt); fig.head.getWorldPosition(h); const z = ss(0, 0.92, k), d = T ? lerp(2.3, 0.62, z) : lerp(1.7, 0.42, z)
        light.set(h.x + lerp(0.55, 0.34, z) + I.sx * -0.12, h.y + 0.24 + I.sy * 0.1, h.z - lerp(0.95, 0.75, z)); cam.p.set(h.x + lerp(-0.6, -0.05, z), h.y + lerp(-0.12, 0, z), h.z - d); cam.l.copy(h); shake(film.T, 0.0012); shot(dt, 42, lerp(0.14, 0, z)); suns1(3, 3, -3, 1.5, 0.5); s.way += speed * 26; debris(P, s.way, 5, 1 - ss(0.3, 0.45, k)); shine(0.26, 0.22)
      } else if (name === 'strain' || name === 'open') { // over his shoulder: his hand and the light stand in the black, inside the ring
        const open = name === 'open'; s.q = open ? s.q + (1 - s.q) * (1 - Math.exp(-dt * 0.7)) : Math.max(s.q, k); const w = s.q, more = 1 - Math.exp(-s.wait / 9), hum = calm ? 0 : more; P.copy(T ? PULL_TALL : PULL).multiplyScalar(S * (lerp(10, 8, ss(0, 1.07, w)) - 0.55 * more)).add(O); u.uRotate.value.x = 0.35
        pose.stretch = ss(0, 1, w); pose.grip = open ? lerp(0.12, 0, ss(0.1, 0.6, t)) + 0.95 * ss(1.25, 2.1, t) : 0.12 + 0.05 * Math.sin(L * 2.3) - 0.06 * more; pose.kick = open ? 0.5 : 1.5 + 0.4 * more; pose.x = I.sx * 0.05; pose.y = I.sy * 0.04; stand(-0.42, 0.12, 0.06 + Math.sin(L * 0.6) * 0.03, dt)
        if (T) { cam.p.set(lerp(0.5, 0.3, w), lerp(-0.05, -0.13, w), lerp(1.9, 1.05, w) - 0.1 * more); cam.l.set(lerp(-0.1, -0.05, w), lerp(0.05, 0.06, w), 0) } else { cam.p.set(lerp(0.95, 0.56, w), lerp(-0.12, -0.2, w), lerp(2, 0.86, w) - 0.1 * more); cam.l.set(lerp(-0.05, 0, w), lerp(-0.06, 0, w), 0) }
        cam.p.add(hand); cam.l.add(hand); if (!open) shake(film.T, 0.002 + 0.012 * w * w * (1 + 0.35 * hum)); shot(dt, T ? 58 : lerp(46, 40, w), lerp(0.05, -0.12, w) + 0.02 * hum * Math.sin(L * 0.5))
        lean(0.02 * (open ? 1 - ss(0, 0.8, t) : 1)); light.addScaledVector(upC, (1 - s.grip0) * (0.03 + 0.012 * Math.sin(L * 3.1)) + more * (0.034 + 0.004 * Math.sin(L * 7))) // loosely held it lifts off his fingertips; held too long it is drawn out of his hand, and the streams stretch
        if (open) { light.lerp(O, (2.6 * ss(0.35, 2.4, t) ** 1.7) / tmp.copy(light).sub(O).length()); light.x += 0.05 * ss(0.3, 1.6, t); light.y += 0.3 * ss(0.3, 1.9, t) }
        suns1(-3, 3, 2, 2, 1.6); s.way += Math.max(speed, open ? 0 : dt * 0.8) * (open ? 3.7 : 46); debris(P, s.way, 12); wind(L, open ? clamp(t / 1.7) : 0, open ? s.grip0 : s.grip, s.burst)
        const warmth = open ? 1 - ss(0.1, 1.5, t) : 1, beat = open ? 0 : Math.sin(L * 9) * 0.04 * more; shine(lerp(0.34, 0.3, pose.stretch) * (1 + beat + s.burst * 0.35) * lerp(0.8, 1, open ? 1 : s.grip), 0); youB.light.position.copy(camera.position).sub(light).setLength(0.16 * warmth); youB.light.position.y += 0.07 * warmth; youB.light.position.z += 0.06 * warmth; youB.light.intensity = lerp(0.02, (0.045 + 0.006 * Math.sin(L * 6)) * lerp(0.6, 1, s.grip0) + 0.03 * s.burst, warmth)
        if (!open) score.press(Math.min(1, 0.45 * w + 0.55 * more)) // the sound tightens with it
      } else if (name === 'thrown') { // the light's own eyes, looking back at him
        const d = 1.75 + 700 * ss(0.14, 1.45, k) ** 3.4, x = I.sx * 0.05, y = I.sy * 0.04; u.uRotate.value.x = 0.15; light.set(0, O.y, O.z + S * 5.6); P.set(light.x + 0.1 + d * 0.04, light.y - 0.75 + d * 0.06, light.z + d); pose.stretch = 1; pose.grip = 0; pose.kick = 1; pose.x = pose.y = 0; stand(-0.95 + k * 1.3, 0, 0.1 + k * 1.5, dt); light.set(0, O.y, O.z + S * 5.6); suns1(2.5, 3, -4, 2, 1.6)
        cam.p.copy(light); cam.l.set(light.x + 0.05 - x * d ** 0.1, light.y + 0.03 + y * d ** 0.1 - (T ? 0.12 * (1 - ss(0, 0.4, k)) : 0), light.z + 1); shot(dt, T ? lerp(54, 66, k) : lerp(56, 74, k), k * 0.2); shine(0, 1.2); debris(light, (100 - t * t * 3) * 90, lerp(4, 60, k), k > 0.1 ? 1 : 0)
      } else if (name === 'watch') { // from behind him: he is so small, and the light smaller still
        const j = 1 - Math.exp(-t * 1.05); P.set(0, O.y - 1.2, O.z + S * 13 + t * 1.6); stand(-0.35, 0.3, -0.62 + t * 0.05, dt); light.set(lerp(-0.6, -1.72 * S, j), O.y + lerp(0.4, 1.78 * S, j), O.z + lerp(S * 12.6, 0, j)); suns1(-3, 3, 3, 1.3, 1.6)
        cam.p.set(P.x + (T ? 0.9 : 1.6), P.y + 0.9, P.z + 10.5); cam.l.set(T ? -0.9 * S : 0, O.y + 6, O.z); shot(dt, 42, 0.03); lean(2 * (1 - j)); const far = camera.position.distanceTo(light); shine(far * lerp(0.07, 0.034, j), 0, 0.42 * ss(1.2, 4.6, t)); s.way += dt * 0.05; debris(P, s.way, 1)
      } else if (name === 'gone') { // the light goes out behind the glass
        P.set(0, O.y - 1.2, O.z + S * 13.2); stand(0.05, 0, -0.1, dt); fig.head.getWorldPosition(h); const z = ss(0, 5, t), dim = ss(0.4, 3.8, t), d = lerp(0.72, 0.56, z) * (T ? 1.32 : 1); suns1(3, 3, -3, 1.4, 0.4); light.set(h.x - 0.36, h.y + 0.3, h.z - 1.15)
        cam.p.set(h.x + lerp(0.34, 0.12, z), h.y - 0.01, h.z - d); cam.l.copy(h); shot(dt, 42); shine(0, 0); u.uYouA.value = lerp(0.8, 0, dim); lamp.lerp(RED, ss(0, 0.6, dim)); bits.visible = false
      } else { // in, then turning round to see everything there is close to a point
        const r = k < 0.52 ? lerp(8.6, 1.52, (k / 0.52) ** 0.8) : 1 + 0.52 * (1 - ss(0.52, 0.99, k)) ** 2.6 + 0.0004, free = 1 - ss(0.6, 0.8, k), turn = ss(0.34, 0.72, k) * Math.PI - I.sx * 0.13 * free, tip = I.sy * 0.09 * free; P.set(0, O.y + S * r * 0.1, O.z + S * r)
        cam.p.copy(P); shake(film.T, 0.02 * (1 - k)); cam.l.set(P.x + Math.sin(turn), P.y + 0.05 * Math.sin(turn) - 0.1 * Math.cos(turn) + tip, P.z - Math.cos(turn)); cam.l.add(shaken); shot(dt, T ? lerp(48, 66, ss(0, 0.5, k)) : lerp(58, 88, ss(0, 0.5, k)), lerp(0, 0.5, ss(0, 0.8, k)) - I.sx * 0.05 * free); light.set(0, 0, 1e5); shine(0, 0); s.way += speed * 90; debris(P, s.way, 40, k < 0.3 ? 1 : 0)
        if (k > 0.6) { const c = clamp((k - 0.6) / 0.385), R = Math.hypot(innerWidth, innerHeight) * 0.52 * (1 - ss(0, 1, c ** 0.8)) ** 1.5 + 1.5; lens({ scale: Math.min(1, (R / Math.min(innerWidth, innerHeight)) * 2.04), circle: R }) } if (k > 0.905 && !s.still) { s.still = true; score.mix('silence', 0.06); score.hush(true) }
      }
      sizeHole()
    },
    cut(name) { // what changes at once between two shots
      if (name === 'visor') { canyon.group.visible = dust.points.visible = false; depth(0.05, 6000) } else if (name === 'thrown') cutTo('act'); else if (name === 'watch') cutTo('float'); else if (name === 'dive') fig.root.visible = false
    },
    leave() { tidy() },
  }
  const PULL = V(0.44, -0.2, 0.88), PULL_TALL = V(0.33, -0.2, 0.92) // which way he hangs from the hole, so that his hand stands inside the ring
  return { canyon: canyonScene, letgo }
}

/** Bright in the middle, then falling away to nothing well before the edge of the picture. */
function glowMap(THREE, ss) {
  const n = 256, d = new Uint16Array(n * n * 4), half = THREE.DataUtils.toHalfFloat
  for (let i = 0; i < n * n; i++) { const r = Math.hypot(((i % n) + 0.5) / n - 0.5, (Math.floor(i / n) + 0.5) / n - 0.5) * 2, c = Math.max(0, 1 - r) ** 2 * (0.0035 / (r * r + 0.0035)), h = ss(0.1, 0.05, r); d[i * 4] = half(Math.min(1, c * 1.9 + h)); d[i * 4 + 1] = half(Math.min(1, c * 1.15 + h * 0.95)); d[i * 4 + 2] = half(Math.min(1, c * 0.6 + h * 0.8)); d[i * 4 + 3] = half(1) }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t
}
