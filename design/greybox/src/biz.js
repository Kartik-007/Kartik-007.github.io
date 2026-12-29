// The summer in the middle of college, at BizAnalytica: a blizzard of data blows in over the empty sea, is pulled into his screen, and comes out of the other side as one shape that keeps rising. The shape reaches the edge of the slab, and the line goes on: the forecast.
// He stays at the desk he already had (src/uiuc.js), so only what is on his screen is laid over here.
import * as THREE from 'three'
import { ink, mesh, foam, pack } from './kit.js'
import { rough, words } from './slab.js'
import { clamp, lerp, ss, rnd } from './util.js'

const { sin, max, min } = Math
/** The slab above the water, and how far it goes on below: on a phone it stands higher, so that all of its story is above his head. */
const W = 6.2, H = 6.9, DEEP = 4.2, FRONT = 0.45, TURN = -0.14, GONE = 0.6
/** How many flakes: in the storm, in the stream over to the slab, in the shape, in the burst when the line leaps, on his screen, the dots of the forecast, and the water the slab throws up. */
const COUNT = [3400, 520, 2300, 170, 330, 13, 420]
/** Where he sits (see update() in src/uiuc.js), where the slab stands, and the way the storm comes: from `wild`, bent towards `bend`, in a whirl `whirl` metres wide, high and deep. x and z are lerped to `slim` as the window gets squarer. */
const WIDE = { raft: [-1.15, 0.3, -3.6, 1.8], slab: [4.85, 0, -7.6, 1], slim: [4.2, 0, -8.5, 0.92], reach: [1.42, 1.27], wild: [-7.2, 6.3, -6.6], bend: [-3.9, 4.0, -5.8], whirl: [6.4, 3.6, 3.4], floor: 1.5, arc: [[1.25, 5.0, -5.6], [0.9, 1.7, -6.6]] }
const TALL = { raft: [1.05, 0.3, -4.2, 1.2], slab: [1.75, 3.1, -9.8, 0.9], reach: [1.36, 1.36], wild: [-0.6, 10.6, -13.5], bend: [-3.6, 2.7, -7.6], whirl: [5, 3.4, 2.4], floor: 1.2, arc: [[2.6, 3.5, -6], [-1.3, 2.7, -8]] }
/** Up, a little too far, and back. */
const surge = (k) => { k = clamp(k) - 1; return 1 + 2.3 * k * k * k + 1.3 * k * k }

// Everything below is worked out on the graphics card from a few numbers for each flake and a few for all of them, so nothing is sent to it while it runs.
const HEAD = /* glsl */ `uniform float uS, uLive, uPile, uTip, uReach; uniform mat4 uSlab;
float shape(float u){ return .75 + 1.75 * pow(max(u, 0.), 1.25) + .34 * sin(u * 10.5) + 1.7 * max(u - 1., 0.) + uLive * (.055 * sin(u * 8. - uS * 1.9) + .03 * sin(u * 17. - uS * 2.9)); }
float full(float u){ float k = clamp((uPile - min(u, 1.)) / .3, 0., 1.) - 1.; return .68 + .32 * (1. + 3. * k * k * k + 2. * k * k); } // each part swings up as the front goes by
vec3 on(float u, float y, float z){ return (uSlab * vec4(mix(-2.8, 2.95, u), .25 + y, ${FRONT.toFixed(2)} + z + max(0., u - 1.) * .6, 1.)).xyz; }
vec3 crest(float u){ return on(u, shape(u) * full(u), .03); }`
const FLAKE = /* glsl */ `attribute vec2 k; varying float vA, vW; uniform float uIn, uStream, uGone, uH, uFloor, uLeap; uniform vec4 uScreen; uniform vec3 uWild, uBend, uWhirl, uArc1, uArc2; ${HEAD}
float h(float n){ return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
void main(){
  vec3 p = vec3(0., -9., 0.); float r = 0., s = k.x, kind = k.y, wide = uScreen.w, spin = uS * (1. + 3. * s) + s * 40.; float wall = 0., loose = 0.; vec3 mid = uScreen.xyz;
  if (kind < .5) { // the storm: wild and far out, then round and down into the screen. Every time a flake comes back it takes another way.
    float c = position.x + uS * (.3 + .16 * s), u = fract(c), n = floor(c) * 7.3 + s * 91., a = h(n) * 6.283 + u * 9., R = mix(1., .035, pow(u, .8)) * (.55 + .75 * h(n + 3.)), e = 1. - u;
    vec3 to = mid + vec3(-.2 * wide, .08 * wide, .1); p = uWild * e * e + uBend * 2. * u * e + to * u * u + vec3(cos(a), sin(a), sin(a + .6)) * R * uWhirl;
    p.xy += vec2(sin(uS * 2.1 + p.y * 1.3 + s * 6.), cos(uS * 1.7 + p.x)) * .22 * e;
    float late = 1. - smoothstep(0., 1., (uIn - .45 * position.y) / .55); p += vec3(-13., 6., 1.) * late * (.7 + .6 * s); p.xy += vec2(sin(late * 5. + s * 6.), cos(late * 4. + s * 9.)) * late * 2.;
    p.y = uFloor + log(1. + exp((p.y - uFloor) * 3.)) / 3.; loose = 1.; wall = 1. - smoothstep(.5, .88, u);
    r = mix(.054, .022, u) * (.6 + h(n + 5.) + .9 * step(.93, h(n + 8.)) * (1. - u)) * smoothstep(0., .06, u) * smoothstep(1., .96, u);
  } else if (kind < 1.5) { // out of the screen and over to the slab
    float u = fract(position.x + uS * (.85 + .2 * s)), e = 1. - u, w = .34 * e + .1; vec3 a = mid + vec3(.53 * wide, .17 * wide, .05), b = on(0., shape(0.), .1);
    p = a * e * e * e + uArc1 * 3. * u * e * e + uArc2 * 3. * u * u * e + b * u * u * u; p += (vec3(position.yz, s) - .5) * w; p.y += .05 * sin(uS * 5. + u * 9.); loose = .6;
    r = (.021 + .022 * s) * smoothstep(0., .05, u) * smoothstep(1., .95, u) * smoothstep(uStream, uStream - .12, u);
  } else if (kind < 2.5) { // the shape: flakes join it at the top, sink through it and are gone at the bottom
    float u = fract(position.x + uS * .022 * (.5 + s)), q = fract(position.y + uS * mix(.09, .16, s)), age = clamp((uPile - u) / .2, 0., 1.), y = shape(u) * full(u) * pow(1. - q, .45);
    p = on(u, mix(shape(u) + .1 + .7 * position.z, y, age * age * (3. - 2. * age)), .04); // almost on the face, so that no outline is drawn round them
    r = (.021 + .023 * position.z) * smoothstep(0., .015, u) * smoothstep(1., .985, u) * smoothstep(0., .04, q) * smoothstep(1., .9, q) * smoothstep(0., .1, age);
  } else if (kind < 3.5) { // thrown off the edge of the slab as the line jumps
    float a = uLeap * (.8 + .5 * s); vec3 v = vec3(1. + 6.5 * position.x, 1. + 6. * position.y, 2.4 * position.z - .6); p = crest(1.) + v * a * (1. - .28 * a) + vec3(0., -5.2 * a * a, 0.);
    r = (.03 + .04 * s) * step(.001, a) * smoothstep(1.35, .7, a);
  } else if (kind < 4.5) { // on his screen: loose points on the left gather into one line on the right
    float u = fract(position.x + uS * (.32 + .1 * s)), y = .17 * u + .05 * sin(u * 11.); p = mid + vec3((-.5 + 1.03 * u) * wide * 1.02, mix((position.y - .5) * .58, y, smoothstep(0., .72, u)) * wide, .012);
    r = (.011 + .012 * s) * min(wide, 1.5) * smoothstep(0., .04, u) * smoothstep(1., .97, u) * smoothstep(0., .1, uIn - .35 - u * .4) * (1. - smoothstep(.1, .45, uGone));
  } else if (kind > 5.5) { // water thrown up along the foot of the slab as it breaks through
    float a = max(0., uS - .06 - .34 * position.y), side = position.x - .5; p = (uSlab * vec4(0., 0., 0., 1.)).xyz * vec3(1., 0., 1.) + vec3(side * 6.6, .05, .5 + .3 * s) + vec3(side * 3.4 * position.z, 2.4 + 4.6 * position.z * s, 1.6 * s) * a + vec3(0., -5. * a * a, 0.);
    r = (.02 + .045 * s * s) * step(.001, a);
  } else { // the forecast: dots that keep running up it
    float u = mix(1.02, uReach, fract(position.x + uS * .13)), near = clamp((uTip - u) / .1, 0., 1.); p = crest(u); spin = 1.57; r = .088 * smoothstep(1.015, 1.05, u) * smoothstep(uReach - .015, uReach - .05, u) * near * (1. + 1.1 * (1. - near));
  }
  float g = uGone * uGone; p.y -= g * loose * 9. * (.4 + s); p.x -= g * loose * 7. * position.z; r *= 1. - smoothstep(.75, 1., uGone);
  vec4 v = modelViewMatrix * vec4(p, 1.);
  if (wall > 0.) { // the storm keeps clear of the slab, so that its words can always be read: seen from here, it is squeezed up to the slab's left side
    vec4 q = modelViewMatrix * uSlab * vec4(${(-W / 2 - 0.12).toFixed(2)}, 3., ${FRONT.toFixed(2)}, 1.); float e = q.x / -q.z, x = v.x / -v.z, f = e - log(1. + exp((e - x) * 22.)) / 22.; v.x = mix(x, f, wall * smoothstep(-1.2, 0., v.z - q.z)) * -v.z;
  }
  gl_Position = projectionMatrix * v; float px = 2. * r * uH * projectionMatrix[1][1] / max(-v.z, .1); vA = step(max(8., uH * .016), px); vW = .72 + .28 * sin(spin); gl_PointSize = max(px, 2.4); if (px < 1.1) gl_Position = vec4(0., 0., 9., 1.);
}`
// Sharp little diamonds, one side a touch darker. The small ones have no outline of their own (alpha 0): it would be all there is of them.
const DIAMOND = 'varying float vA, vW; void main(){ vec2 q = gl_PointCoord - .5; if (abs(q.x) / vW + abs(q.y) > .5) discard; gl_FragColor = vec4(vec3(q.x + q.y * .6 > .12 ? .72 : 1.), vA); }'

export async function makeBiz({ like, rest = async () => {} }) {
  const group = new THREE.Group(), slab = new THREE.Group(), body = new THREE.Group(); group.visible = false
  body.add(mesh(rough(W, H + DEEP, FRONT * 2, 1092), ink(0.8, { dir: [0.1, 1, 0.15] }), [0, (H - DEEP) / 2, 0])); slab.add(pack(body)); await rest()
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.3, H + DEEP - 0.175), new THREE.MeshBasicMaterial({ color: 0x050505 })), name = words(W - 0.4, 2.42, { name: 'BizAnalytica', role: 'Software engineer, summer', when: '2022' }), ring = foam(W / 2 + 0.12, FRONT + 0.12, 1)
  face.position.set(0, (H - DEEP - 0.175) / 2, FRONT + 0.012); name.position.set(0, H - 0.35 - 1.21, FRONT + 0.03); slab.add(face, name); slab.matrixAutoUpdate = false; group.add(slab, ring); document.fonts?.ready.then(() => name.again()); await rest()

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.73), new THREE.MeshBasicMaterial({ color: 0x262626 })); group.add(screen)
  const u = { uS: { value: 0 }, uLive: { value: 0 }, uIn: { value: 0 }, uStream: { value: 0 }, uPile: { value: 0 }, uLeap: { value: 0 }, uTip: { value: 1 }, uReach: { value: 1.4 }, uTail: { value: 0 }, uFlare: { value: 0 }, uGone: { value: 0 }, uH: { value: 400 }, uFloor: { value: 1 }, uSlab: { value: slab.matrix }, uScreen: { value: new THREE.Vector4() }, uWild: { value: new THREE.Vector3() }, uBend: { value: new THREE.Vector3() }, uWhirl: { value: new THREE.Vector3() }, uArc1: { value: new THREE.Vector3() }, uArc2: { value: new THREE.Vector3() } }
  const total = COUNT.reduce((a, b) => a + b), seed = new Float32Array(total * 3), kind = new Float32Array(total * 2); let i = 0
  COUNT.forEach((n, k) => { for (let j = 0; j < n; j++, i++) { seed.set([k === 5 ? j / n : (j + rnd(i * 3 + 1)) / n, rnd(i * 5 + 2), rnd(i * 7 + 3)], i * 3); kind[i * 2] = rnd(i * 11 + 4); kind[i * 2 + 1] = k } })
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(seed, 3)); geo.setAttribute('k', new THREE.BufferAttribute(kind, 2))
  const flakes = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: FLAKE, fragmentShader: DIAMOND })); flakes.frustumCulled = false; group.add(flakes); await rest()

  // the bright edge of the shape with a glow under it; past the slab only the line itself, for the moment of the jump
  const N = 220, FAR = 1.45, sp = [], ix = []; for (let j = 0; j <= N; j++) for (const e of [0, 1]) sp.push((j / N) * FAR, e, 0); for (let j = 0; j < N; j++) { const a = j * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
  const strip = new THREE.BufferGeometry(); strip.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); strip.setIndex(ix)
  const edge = new THREE.Mesh(strip, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: `varying vec2 v; varying float vD; ${HEAD} void main(){ float u = position.x, s = (shape(u + .01) - shape(u - .01)) / .115; v = vec2(u, mix(-1.1, .3, position.y)); vD = 1. / sqrt(1. + s * s); gl_Position = projectionMatrix * modelViewMatrix * vec4(on(u, shape(u) * full(u) + v.y, .02), 1.); }`,
    fragmentShader: 'varying vec2 v; varying float vD; uniform float uPile, uTip, uTail, uS; void main(){ float d = v.y * vD, w = .058; bool past = v.x > 1.003; if (past ? (v.x > uTip || v.x < uTip - uTail || abs(d) > w * smoothstep(uTip - uTail, uTip, v.x)) : (v.x > uPile || v.x < .003)) discard; float g = abs(d) < w ? 1. : (1. - smoothstep(uPile - .1, uPile, v.x)) * (d > 0. ? .16 * exp(-(d - w) * 14.) : .17 * exp((d + w) * 3.) * smoothstep(-1.1, -.5, v.y) * (.85 + .15 * sin(uS * 2.3 - v.x * 9.))); if (!past && abs(d) >= w && g < .004) discard; gl_FragColor = vec4(vec3(g + .0015), 0.); }' })); edge.frustumCulled = false; group.add(edge)
  // the point that leads the forecast
  const tip = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, premultipliedAlpha: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `varying vec2 v; uniform float uGone, uFlare; ${HEAD} void main(){ v = position.xy * 1.5; vec4 p = modelViewMatrix * vec4(crest(uTip) + vec3(0., 0., .05), 1.); p.xy += v * smoothstep(1., 1.03, uTip) * (1. - smoothstep(.3, .9, uGone)); gl_Position = projectionMatrix * p; }`,
    fragmentShader: 'varying vec2 v; uniform float uS, uFlare; void main(){ float d = length(v), px = fwidth(d), b = 1. + .22 * sin(uS * 2.6) + uFlare * 2.5, core = .17 * (1. + uFlare * .9), rays = exp(-min(abs(v.x), abs(v.y)) * 26.) * max(0., 1. - d / 1.4) * uFlare; float g = smoothstep(core + px, core - px, d) + b * .48 * pow(max(0., 1. - d / 1.45), 3.) + rays; gl_FragColor = vec4(vec3(g), 0.); }' /* alpha 0: the sea has no outlines, and gets none here */ })); tip.frustumCulled = false; tip.renderOrder = 6; group.add(tip)

  // The picture's height in dots, and its proportions, are only known when it is drawn.
  let aspect = 1.7, clock = 0, gone = 1, begun = false; flakes.onBeforeRender = (r, _, camera) => { u.uH.value = (r.getRenderTarget() || r.domElement).height / 2; if (camera.aspect) aspect = camera.aspect }
  return {
    group,
    reset() { clock = 0; gone = 1; begun = false; group.visible = false },
    update(t, dt, { on, tall, splash }) {
      if (on) { if (!begun) { begun = true; clock = 0; gone = 0 } gone = max(0, gone - dt / 0.35); clock += dt } else if (begun) gone = min(1, gone + dt / GONE)
      if (gone >= 1 || !begun) { begun = false; group.visible = false; return } group.visible = true
      const L = tall ? TALL : WIDE, k = tall ? 1 : ss(1.52, 1.76, aspect), s = clock, at = (n) => (tall ? L.slab[n] : lerp(L.slim[n], L.slab[n], k)), size = at(3), [rx, ry, rz, rs] = L.raft
      const up = surge((s - 0.04) / 0.46), kick = s > 1.04 ? Math.exp(-(s - 1.04) * 7) * sin((s - 1.04) * 26) : 0 // the slab feels the jump
      slab.position.set(at(0), at(1) - (1 - up) * (H * size + at(1) + 0.8) - gone * gone * (H * size + at(1) + 1.4), at(2)); slab.rotation.set(0, TURN * (tall ? 0.4 : 1), -0.018 * kick); slab.scale.setScalar(size); slab.updateMatrix()
      ring.position.set(at(0), 0.09, at(2)); ring.rotation.y = slab.rotation.y; ring.scale.setScalar(size); ring.visible = s > 0.12 && gone < 0.75
      if (on && splash && s > 0.05 && s < 0.6) for (let i = 0; i < 3; i++) { const a = (rnd(t * 91 + i * 7) - 0.5) * W * size, side = rnd(t * 37 + i) < 0.35; splash(group.position.x + at(0) + (side ? Math.sign(a) * W * 0.52 * size : a), 0.1, group.position.z + at(2) + (side ? 0 : 0.6), 1.5 * (1 - s)) }
      screen.position.set(rx, ry + 1.34 * rs, rz - 0.893 * rs); const lit = ss(0.1, 0.25, s) * (1 - ss(0.1, 0.6, gone)); screen.visible = lit > 0.01; screen.scale.set(rs, rs * lit, rs); u.uScreen.value.set(rx, ry + 1.34 * rs, rz - 0.89 * rs, rs * 1.15)
      const broad = tall ? 0 : ss(1.8, 2.4, aspect); u.uWild.value.set(L.wild[0] - 4.5 * broad, L.wild[1], L.wild[2]); u.uBend.value.set(...L.bend); u.uWhirl.value.set(L.whirl[0] + 1.6 * broad, L.whirl[1], L.whirl[2]); u.uArc1.value.set(...L.arc[0]); u.uArc2.value.set(...L.arc[1]); u.uFloor.value = L.floor
      const reach = lerp(L.reach[1], L.reach[0], k), jump = (s - 1.04) / 0.3, live = ss(1.2, 2.4, s); u.uS.value = s; u.uLive.value = live; u.uGone.value = gone; u.uIn.value = s / 0.85; u.uStream.value = 1.15 * clamp((s - 0.36) / 0.32); u.uPile.value = 1.4 * clamp((s - 0.62) / 0.6); u.uLeap.value = max(0, s - 1.04)
      u.uReach.value = reach; u.uTip.value = 1 + (reach - 1) * surge(jump) + live * 0.008 * sin(t * 1.3); u.uTail.value = 0.45 * (1 - ss(1.3, 1.6, s)); u.uFlare.value = jump > 0 ? Math.exp(-max(0, s - 1.2) * 4) : 0; edge.visible = s > 0.6; tip.visible = jump > 0
    },
  }
}
