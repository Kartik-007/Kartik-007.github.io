// The way back: the round door he came in by, in the upper left of the picture, or small in the lower right where the picture needs the room (the years), with the place behind it showing through.
// It is drawn after the room, right in front of the camera, by a camera of its own that is moved aside instead of turned, so it is round wherever it stands. The picture inside is still; only the ink round it swirls.
// Where it stands and how big it is are pixels on the page, so it is in the same place in every room.
import * as THREE from 'three'
import { inkMaterial, inkU, INK_GLSL, LAMP } from './ink.js'
import { clamp, lerp, ss, damp, rnd, TAU } from './util.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), OUTER = 6.4 // OUTER: from the middle to the end of the blocks on the rim; the opening itself is 5
const NAMES = { ship: 'to the ship', hold: 'to the hold', space: 'to space' }, FIT = { ship: ['ship', 0.94], space: ['space', 2.15, 0.62] } // which picture of the map, and how much of the opening its width takes, and how far down its middle is
const IN = 0.5, GROW = [0.44, 1.12], OUT = 0.94, AWAY = 9 // seconds: he is through; the door comes over us; the next place is sent for. AWAY: how far off the door seems to him, in metres

export function makeDoorway({ renderer, root, bar, I, camera, fig, coach, score, calm }) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), door = new THREE.Group(), spin = new THREE.Group(), warm = new THREE.PointLight(LAMP, 0, 0, 0), key = new THREE.DirectionalLight(0xffffff, 2.6), uHot = { value: 0 }
  cam.matrixAutoUpdate = false; key.position.set(-0.5, 0.9, 0.8); scene.add(door, warm, key, new THREE.AmbientLight(0xffffff, 1.1)); door.add(spin)
  const iron = (tone) => inkMaterial({ tone, dir: [0, 0, 1], uniforms: { uHot }, fragmentHead: 'uniform float uHot;', fragmentBody: `outgoingLight += vec3(1., .43, .13) * uHot * .5; inkLight += uHot * .22;` }), pale = iron(0.95), dark = iron(0.42)
  const add = (to, g, m, f) => { const o = new THREE.Mesh(g, m); f?.(o); o.frustumCulled = false; to.add(o) }
  add(door, new THREE.TorusGeometry(5.5, 0.56, 14, 96), pale); add(door, new THREE.TorusGeometry(6.15, 0.2, 10, 96), dark, (o) => { o.position.z = -0.5 })
  for (const [every, m, w] of [[0, pale, 1.7], [1, dark, 0.7]]) { const n = every ? 8 : 4, b = new THREE.InstancedMesh(new THREE.BoxGeometry(w, 1.05, 1.4), m, n), at = new THREE.Object3D(); let k = 0; for (let i = 0; i < 12; i++) if (!!(i % 3) === !!every) { const a = (i / 12) * TAU; at.position.set(Math.cos(a) * 5.95, Math.sin(a) * 5.95, -0.1); at.rotation.z = a + Math.PI / 2; at.updateMatrix(); b.setMatrixAt(k++, at.matrix) } b.frustumCulled = false; spin.add(b) }
  const u = { tex: { value: null }, uHas: { value: 0 }, uOpen: { value: 0 }, uSpin: { value: 0 }, uHot, uLook: { value: new THREE.Vector2() }, uAt: { value: new THREE.Vector2(9, 9) }, ...inkU }
  add(door, new THREE.CircleGeometry(5.05, 96), new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 vP; void main(){ vP = position.xy / 5.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `${INK_GLSL} uniform sampler2D tex; uniform float uHas, uOpen, uSpin, uHot; uniform vec2 uLook, uAt; varying vec2 vP; mat2 turn(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void main(){ float r = length(vP), a = atan(vP.y, vP.x), arm = sin(a * 7. + r * 17. + uSpin * 2.), edge = mix(.76, .93, uOpen) + .05 * (1. - .5 * uOpen) * arm; vec2 q = turn(-uSpin * .4) * vP;
  vec3 ink = inkTone(.4 + .5 * arm, vec3(q * 5., 0.), vec3(0., 0., 1.), vec3(cos(r * 3.4), sin(r * 3.4), 0.), 1.);
  vec3 far = min(texture2D(tex, .5 + .5 * vP + uLook).rgb * 1.7, .95);
  float in_ = uHas * smoothstep(edge + .012, edge - .012, r), lip = smoothstep(.14, 0., abs(r - edge)); vec3 c = mix(ink * mix(vec3(1.), vec3(1.5, .72, .3), uHot), far, in_); c *= 1. - .9 * uHas * smoothstep(.035, .0, abs(r - edge - .01)) * (1. - uHot);
  c += vec3(1., .43, .13) * uHot * (lip * .18 + .05 * exp(-dot(vP - uAt, vP - uAt) * 6.)); gl_FragColor = vec4(c, 1.); }` }), (o) => { o.position.z = -0.05 })

  const pics = {}, name = document.createElement('div'); name.className = 'way'; name.setAttribute('aria-hidden', 'true'); name.innerHTML = '<b>Exit</b><small></small>'; root.append(name)
  let s = null, side = 1, x = 0, y = 0, R = 0, over = false, focus = false; const q0 = V(), q1 = V(), way = V(), quat = new THREE.Quaternion(), turned = new THREE.Quaternion(), look = new THREE.Matrix4()
  /** Below the name of the film, in from the left edge; low: small, in the lower right, its name level with the map's. A phone has his job there, so it stays above. */
  function place() { const w = innerWidth, h = innerHeight; side = 1; if (s?.low && w > 720) { side = -1; R = clamp(h * 0.078, 34, 120); const u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 1; x = w - 22 - Math.max(R * 1.15, 40 * u); y = h * 0.945 - 6 - Math.max(40, 46 * u) - R * 1.2; name.style.left = x + 'px'; name.style.top = y + R * 1.2 + 'px'; return } const b = bar.firstElementChild.getBoundingClientRect(), pad = parseFloat(getComputedStyle(bar.parentElement).paddingLeft) || 22; R = s?.low ? 34 : h < 560 ? 36 : clamp(Math.min(w * 0.13, h * 0.16), 46, 250); x = pad + R * 1.06 + Math.min(R * 0.12, 20); y = b.bottom + 6 + R * 1.1; name.style.left = x + 'px'; name.style.top = y + R * 1.2 + 'px' }
  addEventListener('resize', place)
  const on = (px, py, more = 1) => !!s && Math.hypot(px - x, py - y) < Math.max(R * 1.2, 44) * more
  const stay = () => document.body.classList.remove('leaving')
  const api = {
    /** Pointed at, and long enough that it isn't just a hand passing by. */
    get over() { return over },
    get going() { return !!s?.out },
    get at() { return [x, y, R] }, get to() { return s?.to },
    /** leave(): sends for the next place. passing: here the hand goes round and round, so only a click counts, never a hold, and a pass of the cursor does nothing. */
    enter({ to, leave, passing = false, low = false }) { stay(); s = { to, leave, passing, low, t: 0, rest: 0, hot: 0, out: null, moved: false, big: 0 }; place(); over = false; name.lastChild.textContent = NAMES[to]; name.classList.remove('show'); name.classList.add('there'); const p = pics[to]; u.tex.value = p?.texture || null; u.uHas.value = p ? 1 : 0; warm.intensity = 0 },
    hide() { stay(); s = null; over = false; name.classList.remove('show', 'there') },
    focus(v) { focus = v },
    /** A press. True when it was on the door, and then it is nobody else's. */
    press() { if (!s) return false; if (s.out) return true; if (!on(((I.x + 1) / 2) * innerWidth, ((1 - I.y) / 2) * innerHeight, I.touch ? 1.25 : 1)) return false; s.down = s.t; return true },
    drop() { if (!s || s.down === undefined) return; const quick = s.t - s.down < 0.5; s.down = undefined; if (quick && on(((I.x + 1) / 2) * innerWidth, ((1 - I.y) / 2) * innerHeight, 1.4)) { coach.learn('leave'); api.go() } },
    /** He flies out through it. */
    go() { if (!s || s.out) return; s.out = { t: 0 }; document.body.classList.add('leaving'); s.down = undefined; name.classList.remove('there'); score.whoosh(0.3) },
    update(dt) {
      if (!s) return; s.t += dt; if (I.moved) s.moved = true; const px = ((I.x + 1) / 2) * innerWidth, py = ((1 - I.y) / 2) * innerHeight, near = s.moved && !I.park && (!I.touch || s.down !== undefined) && on(px, py); s.rest = near ? s.rest + dt : 0; over = near && s.rest > (s.passing ? 0.18 : 0)
      if (s.down !== undefined && !s.passing && s.t - s.down > 0.5) { coach.learn('leave'); api.go() } // holding on to it does the same
      const told = coach.showing('leave') > 0, o = s.out, want = o || over || focus ? 1 : told ? 0.6 + 0.25 * Math.sin(s.t * 4) : 0; s.hot = damp(s.hot, want, 7, dt); s.big = damp(s.big, ss(0.25, 0.3, s.t), 5, dt); uHot.value = s.hot; u.uOpen.value = s.hot; u.uSpin.value += dt * lerp(0.35, 2.6, s.hot); spin.rotation.z -= dt * lerp(0.1, 0.9, s.hot); u.uLook.value.set(-I.sx * 0.02, -I.sy * 0.02)
      const show = !o && (over || focus || told); if (s.named !== show) { s.named = show; name.classList.toggle('show', show) }
      // Where it is now. As he leaves it comes to the middle and over the whole picture.
      let cx = x, cy = y, r = R * s.big * (1 + 0.1 * s.hot); if (o) { o.t += dt; if (!calm) { const k = ss(...GROW, o.t), all = (Math.hypot(innerWidth, innerHeight) / 2) * (OUTER / 4.4); r *= Math.pow(all / R, k * k); cx = lerp(x, innerWidth / 2, k); cy = lerp(y, innerHeight / 2, k) } if (!o.sent && o.t > (calm ? 0.25 : OUT)) { o.sent = true; s.leave() } }
      s.cx = (cx / innerWidth) * 2 - 1; s.cy = 1 - (cy / innerHeight) * 2; s.r = r; u.uAt.value.set((px - cx) / r, (cy - py) / r).multiplyScalar(OUTER / 5); warm.intensity = 2.2 * s.hot; s.wx = clamp((px - cx) / r, -1.2, 1.2); s.wy = clamp((cy - py) / r, -1.2, 1.2)
      door.rotation.set(-0.12 * (1 - s.hot) + I.sy * 0.05, side * 0.3 * (1 - s.hot) + I.sx * 0.06, 0)
    },
    /** Takes him from where he is to the door and through it. Everything on the way is brought so near to the camera that nothing in the room is in front of it; it looks the same. */
    carry() {
      const o = s?.out; if (!o || calm) return; const f = fig.root, h = Math.tan((camera.fov * Math.PI) / 360), k = NEAR() / AWAY; quat.copy(camera.quaternion).invert()
      if (!o.from) { o.from = f.position.clone().sub(camera.position).applyQuaternion(quat); o.q = quat.clone().multiply(f.quaternion); o.size = f.scale.x }
      q1.set((x / innerWidth * 2 - 1) * h * camera.aspect, (1 - y / innerHeight * 2) * h, -1).multiplyScalar(AWAY); const t = clamp(o.t / IN), e = t * t * (1.6 - 0.6 * t); q0.lerpVectors(o.from, q1, e); q0.y += Math.sin(Math.PI * e) * 0.5; way.copy(q1).sub(o.from).normalize(); q0.addScaledVector(way.set(0, 0, -1), 3.4 * ss(0.62, 1, t))
      look.lookAt(o.from, q1, V(0, 1, 0)); turned.setFromRotationMatrix(look).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -1.25)); o.q2 ||= o.q.clone(); f.quaternion.copy(camera.quaternion).multiply(o.q2.slerpQuaternions(o.q, turned, ss(0, 0.45, t)))
      f.position.copy(q0).multiplyScalar(k).applyQuaternion(camera.quaternion).add(camera.position); f.scale.setScalar(o.size * k * lerp(1, 0.45, ss(0.55, 1, t))); f.visible = t < 1; fig.pose('fly'); fig.look(0, 0)
    },
    /** The view calls this once the room is drawn. */
    last(r) {
      if (!s || s.r < 1) return; const h = Math.tan((camera.fov * Math.PI) / 360), D = NEAR(), size = ((s.r / innerHeight) * 2 * h * D) / OUTER
      cam.projectionMatrix.copy(camera.projectionMatrix); const e = cam.projectionMatrix.elements; e[8] = -s.cx; e[9] = -s.cy; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); door.position.z = -D; door.scale.setScalar(size); warm.position.set(s.wx * size * OUTER, s.wy * size * OUTER, -D + size * 4); r.render(scene, cam)
    },
    /** Gets the pictures and the shaders ready while there is time. hold: the room of that name, which is photographed as it stands. */
    async ready(warmer, view, hold) {
      for (const [id, [pic, wide, mid = 0.5]] of Object.entries(FIT)) { const p = window.MAP?.pics?.[pic]; if (!p || pics[id]) continue; const im = new Image(); im.src = p.src; await im.decode(); const n = 1024, w = Math.round(n * wide), c = await createImageBitmap(im, { resizeWidth: w, resizeHeight: Math.round((w * p.h) / p.w), resizeQuality: 'high' }), g = document.createElement('canvas'); g.width = g.height = n; await warmer.rest(); const a = g.getContext('2d'); a.fillStyle = '#000'; a.fillRect(0, 0, n, n); if (id === 'space') for (let i = 0; i < 70; i++) { a.fillStyle = `rgba(255,255,255,${0.4 + 0.6 * rnd(i * 3.7)})`; a.beginPath(); a.arc(rnd(i * 1.3 + 5) * n, rnd(i * 2.9 + 1) * n * 0.55, 1.5 + 6 * rnd(i * 7.1) ** 5, 0, TAU); a.fill() } a.globalCompositeOperation = 'lighten'; a.drawImage(c, (n - c.width) / 2, n * mid - c.height / 2); c.close(); await warmer.rest()
        const t = new THREE.CanvasTexture(g); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; renderer.initTexture(t); pics[id] = { texture: t }; await warmer.rest() }
      if (hold && !pics.hold) { const n = 768, rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), c = new THREE.PerspectiveCamera(46, 1, 0.1, 600); c.position.set(0, 1.6, 1.5); c.lookAt(0, 0.6, -18); c.updateMatrixWorld(); view.render(hold.scene, c, null, { target: rt, raw: true }); pics.hold = rt; await warmer.rest() }
      if (!api.made) { api.made = true; cam.projectionMatrix.copy(camera.projectionMatrix); door.position.z = -1; door.scale.setScalar(0.1); await warmer.compile(scene, cam); await warmer.paint((r) => r.render(scene, cam)) } if (s && !u.uHas.value && pics[s.to]) { u.tex.value = pics[s.to].texture; u.uHas.value = 1 }
    },
  }
  const NEAR = () => camera.near * 5; api.before = Object.assign(() => {}, { last: api.last }); return api
}
