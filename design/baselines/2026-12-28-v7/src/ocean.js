// The years: a sea under a sun you move. Also the rings that lead into projects. (The sea can still roll up into a tube; the film no longer uses that.)
import * as THREE from 'three'
import { INK_GLSL, inkU, inkMaterial, starPoints, InkView } from './ink.js'
import { clamp, lerp, ss, TAU, rnd } from './util.js'
import { YEARS, MONTHS } from './story.js'

export const R0 = 60, STEP = 7 // metres walked per month
export const Z_NOW = -MONTHS * STEP, Z_END = Z_NOW - 920
/** Where a point of the flat sea ends up once it's rolled by k: x across, h above the water. Returns the roll angle. */
export function bend(x, z, h, k, out) {
  if (k < 1e-4) { out.set(x, h, z); return 0 }
  const a = (x * k) / R0, r = R0 / k; out.set((r - h) * Math.sin(a), r - (r - h) * Math.cos(a), z); return a
}

const SEA_V = /* glsl */ `uniform float uK, uT; varying vec3 vP, vN, vW; 
float wave(vec2 p){ return .16 * sin(p.x * .35 + uT * 1.1) + .13 * sin(p.y * .5 - uT * .9 + p.x * .15) + .07 * sin(p.x * 1.1 - p.y * .8 + uT * 1.7) + .05 * sin(p.y * 1.7 + p.x * .6 + uT * 2.3); }
void main(){
  float calm = 1. - .75 * uK; vec2 p = position.xz; float e = .35, h = wave(p) * calm, gx = (wave(p + vec2(e, 0.)) * calm - h) / e, gz = (wave(p + vec2(0., e)) * calm - h) / e;
  float a = p.x * uK / ${R0.toFixed(1)}; vec2 q = vec2(p.x, h);
  if (uK > .0001) { float r = ${R0.toFixed(1)} / uK; q = vec2((r - h) * sin(a), r - (r - h) * cos(a)); }
  vec3 n = normalize(vec3(-gx, 1., -gz)); vN = vec3(n.x * cos(a) - n.y * sin(a), n.x * sin(a) + n.y * cos(a), n.z);
  vP = vec3(p.x, h, p.y); vW = vec3(q, p.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`
const SEA_F = /* glsl */ `${INK_GLSL} uniform float uK, uT, uDay, uFar, uYouPower; uniform vec3 uSun, uFog, uYou; varying vec3 vP, vN, vW;
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), dv = vW - cameraPosition; float d = length(dv);
  float spec = pow(max(dot(reflect(-V, normalize(mix(vec3(0., 1., 0.), N, 2.2))), uSun), 0.), 60.) * smoothstep(-.03, .05, uSun.y), face = max(dot(N, uSun), 0.);
  float crest = smoothstep(.02, .3, vP.y), sea = .10 + uDay * (.06 + .5 * face * face + .2 * crest) + spec * 1.7;
  // The station's wall: long strips of plating between strips of sea.
  float strip = fract(vP.x / ${(TAU * R0 / 6).toFixed(3)} + .25), solid = smoothstep(.5, .505, strip) * smoothstep(1., .995, strip); vec2 cell = vec2(vP.x / 5.236, vP.z / 11.), f = abs(fract(cell) - .5); float id = h3(vec3(floor(cell), 3.));
  float plate = .3 + .34 * id + .25 * smoothstep(-.2, .8, N.y * -.3 - N.x * .5 + .2); float seam = max(smoothstep(.485, .49, f.x), smoothstep(.492, .495, f.y));
  float lampOn = step(.93, id) * step(f.x, .12) * step(f.y, .05);
  float roll = smoothstep(.25, .95, uK), L = mix(sea, mix(.2 + spec + .14 * sin(vP.z * .02 + uT * .2), plate, solid), roll);
  vec3 to = uYou - vW; float r2 = dot(to, to), warm = uYouPower * (.35 + .65 * max(dot(N, normalize(to)), 0.)) / (1. + r2 * .012);
  vec3 lines = mix(vec3(.05, .1, 1.), vec3(1., .02, .1), solid * roll);
  vec3 col = inkTone(L + warm, vP + vec3(0., 0., uT * .25 * (1. - solid * roll)), vec3(0., 1., 0.), lines, 1.);
  col = mix(col, vec3(.001), seam * solid * roll * .9); col = mix(col, vec3(.8), lampOn * solid * roll);
  col *= mix(vec3(1.), vec3(1., .55, .2), clamp(warm * 1.4, 0., .85)); col += vec3(1., .5, .16) * spec * uDay * .8;
  float fog = 1. - exp(-pow(d / uFar, 2.2)); gl_FragColor = vec4(mix(col, uFog, fog), smoothstep(.8, 1., uK)); }`

export class Ocean {
  constructor() {
    const g = this.group = new THREE.Group(); this.k = 0; this.v = new THREE.Vector3()
    const L = 1560 + 60, geo = new THREE.PlaneGeometry(TAU * R0, L, 160, 620); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, 60 - L / 2)
    this.u = { uK: { value: 0 }, uT: { value: 0 }, uDay: { value: 1 }, uFar: { value: 90 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uFog: { value: new THREE.Color() }, uYou: { value: new THREE.Vector3() }, uYouPower: { value: 0 }, ...inkU }
    this.sea = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: SEA_V, fragmentShader: SEA_F, side: THREE.DoubleSide })); this.sea.frustumCulled = false; g.add(this.sea)
    // Sky: engraved lines, brighter round the sun. Gone once the sea has closed overhead.
    this.skyU = { ...this.u, uA: { value: 1 } }
    const full = new THREE.BufferGeometry(); full.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.sky = new THREE.Mesh(full, new THREE.ShaderMaterial({ depthWrite: false, transparent: true, uniforms: this.skyU, vertexShader: 'varying vec3 vD; void main(){ vD = transpose(mat3(viewMatrix)) * vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.); gl_Position = vec4(position.xy, .999999, 1.); }',
      fragmentShader: `${INK_GLSL} uniform float uDay, uA; uniform vec3 uSun, uFog; varying vec3 vD; void main(){ vec3 d = normalize(vD); float s = max(dot(d, uSun), 0.), up = max(d.y, 0.);
        float L = uDay * (.27 + .3 * pow(s, 9.) + .6 * pow(s, 90.)) - up * .3 * uDay; vec3 c = inkTone(clamp(L, 0., 1.), d * 90., vec3(0., 0., 1.), vec3(.03, 1., .05), 1.) * smoothstep(.0, .12, uDay);
        c *= mix(vec3(1.), vec3(1., .62, .3), pow(s, 14.) * .85); c = mix(uFog, c, smoothstep(.0, .1, d.y)); gl_FragColor = vec4(c, uA * smoothstep(-.02, .0, d.y + .02)); }` })); this.sky.renderOrder = -10; this.sky.frustumCulled = false; g.add(this.sky)
    this.stars = starPoints(1600, 2300, 1.5, 5); this.stars.renderOrder = -11; g.add(this.stars)
    this.sun = new THREE.DirectionalLight(0xffffff, 2.4); this.fill = new THREE.AmbientLight(0xffffff, 0.3); g.add(this.sun, this.sun.target, this.fill)
    this.stones = YEARS.map((y, i) => this.stone(y, i)); 
    this.setRoll(0)
  }
  stone(y, i) {
    const o = new THREE.Group(), geo = new THREE.BoxGeometry(5, 13, 1.5, 10, 26, 3), p = geo.attributes.position, idx = i * 91
    for (let k = 0; k < p.count; k++) { const e = 0.05 + 0.16 * Math.abs(Math.sin(p.getY(k) * 2.1 + idx)) * (Math.abs(p.getX(k)) > 2.3 ? 1 : 0.1); p.setX(k, p.getX(k) - Math.sign(p.getX(k)) * e * rnd(Math.round(p.getY(k) * 4) + idx)) }
    geo.computeVertexNormals(); const body = new THREE.Mesh(geo, inkMaterial({ tone: 0.8, dir: [0.1, 1, 0.15] })); body.position.y = 2.5; o.add(body)
    const c = document.createElement('canvas'); c.width = 640; c.height = 1100; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.textBaseline = 'top'
    let s = 128; do { x.font = `800 ${s}px Archivo, "Helvetica Neue", Arial, sans-serif`; s -= 4 } while (x.measureText(y.name).width > 580); x.fillText(y.name, 30, 40)
    x.font = '500 52px Archivo, "Helvetica Neue", Arial, sans-serif'; y.lines.forEach((l, k) => x.fillText(l, 32, 40 + s + 50 + k * 66)); x.font = '500 40px "Martian Mono", Menlo, monospace'; x.fillText(y.when, 32, 40 + s + 90 + y.lines.length * 66)
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; const plate = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 7.56), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); plate.position.set(0, 4.7, 0.83)
    const back = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 5.6), new THREE.MeshBasicMaterial({ color: 0x050505 })); back.position.set(0, 5.75, 0.79); o.add(back, plate)
    o.userData = { x: y.x, z: -y.m * STEP - 30, m: y.m }; this.group.add(o); return o
  }
  /** 0 flat sea, 1 closed tube. */
  setRoll(k) {
    this.k = k; this.u.uK.value = k; 
  }
  /** m: months since the start. sun: direction to it. */
  update(t, dt, { m = 0, sun, day = 1, you, power = 0, far = 90, fog, open = 0 }) {
    const u = this.u; u.uT.value = t; u.uSun.value.copy(sun); u.uDay.value = day; u.uFar.value = far; u.uFog.value.setScalar(fog); if (you) u.uYou.value.copy(you); u.uYouPower.value = power
    this.sun.position.copy(sun).multiplyScalar(80); this.sun.intensity = lerp(2.7 * Math.max(0.05, day), 1.7, open); this.fill.intensity = lerp(0.12 + 0.3 * day, 0.42, open); this.skyU.uA.value = 1 - ss(0.3, 0.85, this.k); this.sky.visible = this.k < 0.85; this.stars.material.uniforms.uA.value = (1 - day) * (1 - ss(0.2, 0.6, this.k)); this.stars.visible = this.k < 0.6
    for (const s of this.stones) { const up = ss(s.userData.m - 7, s.userData.m, m + 1.5), a = bend(s.userData.x, s.userData.z, lerp(-13, 0, up), this.k, s.position); s.rotation.z = a; s.visible = up > 0 }
  }
  follow(z) { this.stars.position.z = z }
}

/** A heavy ring to fly through. radius 5 × scale. Faces +z: you enter travelling along its -z. */
export function makeGate(scale = 2) {
  const group = new THREE.Group(), m = inkMaterial({ tone: 0.92, dir: [0, 0, 1] }), dark = inkMaterial({ tone: 0.5, dir: [0.2, 1, 0.1] }), add = (g, mat, f) => { const o = new THREE.Mesh(g, mat); f?.(o); group.add(o); return o }
  add(new THREE.TorusGeometry(5.35, 0.42, 14, 72), m); add(new THREE.TorusGeometry(6.0, 0.2, 10, 72), dark, (o) => { o.position.z = -0.5 })
  const spin = new THREE.Group(); group.add(spin)
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, o = new THREE.Mesh(new THREE.BoxGeometry(i % 3 ? 0.7 : 1.3, 0.75, 1.3), i % 3 ? dark : m); o.position.set(Math.cos(a) * 5.75, Math.sin(a) * 5.75, -0.15); o.rotation.z = a + Math.PI / 2; spin.add(o) }
  const u = { tex: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uOn: { value: 0 }, uT: { value: 0 }, ...inkU }
  const pane = add(new THREE.CircleGeometry(5.0, 64), new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `${INK_GLSL} uniform sampler2D tex; uniform vec2 uRes; uniform float uOn, uT; varying vec3 vP; void main(){ float r = length(vP.xy) / 5., a = atan(vP.y, vP.x); vec3 idle = inkTone(.62 - .3 * r + .1 * sin(r * 14. - uT * 2.), vec3(vP.xy, 0.), vec3(0., 0., 1.), vec3(cos(r * 3. + uT * .1), sin(r * 3. + uT * .1), 0.), 1.);
      vec3 c = gl_FrontFacing ? mix(idle, texture2D(tex, gl_FragCoord.xy / uRes).rgb, uOn) : idle * .4; gl_FragColor = vec4(c, 1.); }` }))
  pane.position.z = -0.05; group.scale.setScalar(scale)
  return { group, pane, u, spin, scale, radius: 5 * scale }
}

/** Shows a world live through the nearest gate, from exactly where the camera is. */
export class Doors {
  constructor(renderer) { this.view = new InkView(renderer); this.out = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.cam = new THREE.PerspectiveCamera(); this.m = new THREE.Matrix4(); this.s = new THREE.Vector3() }
  setSize(w, h) { this.w = w; this.h = h; const k = Math.min(1, 1500 / w); this.view.setTexture(w * k | 0, h * k | 0); this.out.setSize(w * k | 0, h * k | 0) }
  inside(gate, camera, cam = this.cam) {
    this.m.copy(gate.group.matrixWorld).invert().multiply(camera.matrixWorld).decompose(cam.position, cam.quaternion, this.s); cam.fov = camera.fov; cam.aspect = camera.aspect; cam.near = 0.1; cam.far = 600; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); return cam
  }
  draw(gate, world, camera, on, t) {
    const c = this.inside(gate, camera); gate.u.uT.value = t
    if (on <= 0 || c.position.z < 0.02) return
    this.view.u.uLine.value = 0.9; this.view.render(world.scene, c, null, { target: this.out, raw: true }); gate.u.tex.value = this.out.texture; gate.u.uRes.value.set(this.w, this.h); gate.u.uOn.value = on
  }
}
export { clamp }
