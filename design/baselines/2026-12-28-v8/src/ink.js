// The ink look, shared by everything on screen: grey fills in a few flat tones, black hatching that sticks to the surface,
// black outlines on lit things and pale scratch lines on things in the dark. Colour only ever comes from the lights.
import * as THREE from 'three'

const grain = (() => { const n = 32, d = new Uint8Array(n ** 3); let r = 9301; for (let i = 0; i < d.length; i++) { r = (r * 16807) % 2147483647; d[i] = r >> 8 } const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t })()
/** Shared by every ink material. uBoil steps 6 times a second, so lines shift like hand-drawn frames. */
export const inkU = { uBoil: { value: 0 }, uSpacing: { value: 6.5 }, uScratch: { value: 1 }, tGrain: { value: grain } }
export const tickInk = (t) => { inkU.uBoil.value = Math.floor(t * 6) % 97 }

/** GLSL: float n3(vec3), vec3 inkTone(float light, vec3 p, vec3 n, vec3 dir, float tone). `p` and `n` are in the space the lines should stick to. */
export const INK_GLSL = /* glsl */ `
uniform float uBoil, uSpacing, uScratch; uniform highp sampler3D tGrain;
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = x - i; return textureLod(tGrain, (i + f * f * (3. - 2. * f) + .5) / 32., 0.).r; } // smooth noise, looked up: far cheaper than working it out
float inkLine(float c, float w, float px){ float d = abs(fract(c - .5) - .5) * 2.; return smoothstep(w + px * 1.6, w - px * 1.6, d) * step(.001, w); }
// Lines at a steady spacing on screen whatever the distance: the finer set fades in between the coarser one.
float inkHatch(vec3 p, vec3 dir, float w, float seed){
  float s = dot(p, dir), px = max(length(vec2(dFdx(s), dFdy(s))), 1e-6), want = log2(1. / (px * uSpacing)), lo = exp2(floor(want)), k = fract(want);
  if (w < .004) return 0.; // no ink here, so skip the noise
  vec3 q = p * lo; float wob = (n3(q * .22 + seed + uBoil * .013) - .5) * 1.5 + (n3(q * .9 + seed * 3.1 + uBoil * .37) - .5) * .22;
  float press = .55 + .9 * n3(q * vec3(.33) + seed * 7.7 + 20.), c = s * lo + wob, ppx = px * lo;
  float a = inkLine(c, w * press, ppx), b = inkLine(c * 2., w * press * smoothstep(.15, 1., k), ppx * 2.);
  return max(a, b);
}
vec3 inkTone(float L, vec3 p, vec3 n, vec3 dir, float tone){
  n = normalize(n); vec3 d1 = normalize(dir), d2 = normalize(d1.yzx + vec3(.35, .12, -.2));
  if (abs(dot(n, d1)) > .82) { vec3 t = d1; d1 = d2; d2 = t; }
  float px = length(fwidth(p)) + 1e-6, l = L * tone + (n3(p * (.035 / px) + 5.) - .5) * .07;
  float fill = l > .56 ? .80 : l > .3 ? .56 : l > .13 ? .30 : .012;
  float D = 1. - clamp(l, 0., 1.), w1 = smoothstep(.34, .86, D) * .62, w2 = smoothstep(.62, .92, D) * .5; bool dark = l <= .13; if (dark) w1 = w2 = 0.;
  float inkA = inkHatch(p, d1, w1, 1.), inkB = inkHatch(p, d2, w2, 9.);
  float v = fill * (1. - .94 * max(inkA, inkB));
  float s = inkHatch(p, d1, dark ? .17 : 0., 1.); if (dark) { v = mix(.012, .05 + .9 * max(l, 0.), s * uScratch * smoothstep(-.05, .09, l + .03 * uScratch)); }
  return vec3(pow(max(v, 0.), 2.2));
}
vec3 inkTint(vec3 light){ float m = max(max(light.r, light.g), light.b); return mix(vec3(1.), light / max(m, 1e-4), .9); }
`

/**
 * A lit, shadow-receiving material that draws in ink. Works on Mesh and InstancedMesh.
 * tone: how light the thing is, 0 to 1. dir: lines run along the surface at right angles to this object-space direction, so (0,1,0) makes rings round an upright limb.
 * vertexHead / vertexBody: GLSL added before main() and after `vec3 transformed = position;` (may change `transformed` and `vInkP`). uniforms: extra ones for that code. flat: faceted shading, good for rock.
 * glow: makes it shine by itself, 0 to 1 (a screen, a lit window). fragmentBody: GLSL that may change `float inkLight` and `float inkToneV` before drawing.
 */
export function inkMaterial({ tone = 0.9, dir = [0.12, 1, 0.08], flat = false, side = THREE.FrontSide, glow = 0, glowColor = 0xffffff, vertexHead = '', vertexBody = '', fragmentHead = '', fragmentBody = '', uniforms = {}, scale = 1, ...rest } = {}) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side, flatShading: flat, ...rest })
  m.emissive.set(glowColor); m.emissiveIntensity = glow
  const own = { uTone: { value: tone }, uDir: { value: new THREE.Vector3(...dir) }, uInkScale: { value: scale }, ...uniforms }
  m.userData.u = own
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, inkU, own)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vInkP; varying vec3 vInkN; uniform float uInkScale;\n${vertexHead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vInkP = position * uInkScale; vInkN = normal;
#ifdef USE_INSTANCING
vInkP += instanceMatrix[3].xyz * .73;
#endif
${vertexBody}`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vInkP; varying vec3 vInkN; uniform float uTone; uniform vec3 uDir;\n${INK_GLSL}\n${fragmentHead}`)
      .replace('#include <opaque_fragment>', `float inkLight = dot(outgoingLight, vec3(.299, .587, .114)), inkToneV = uTone;
vec3 inkN = vInkN;
#ifdef FLAT_SHADED
inkN = cross(dFdx(vInkP), dFdy(vInkP)) + 1e-9;
#endif
${fragmentBody}
gl_FragColor = vec4(inkTone(inkLight, vInkP, inkN, uDir, inkToneV) * inkTint(outgoingLight + 1e-4), diffuseColor.a);`)
      .replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '').replace('#include <fog_fragment>', '')
  }
  m.customProgramCacheKey = () => 'ink' + vertexHead + vertexBody + fragmentHead + fragmentBody
  return m
}

/** Renders a scene, then draws the outlines from its depth. Colours in the scene are linear and are never tone mapped. An opaque surface that writes alpha 0 gets no outlines. */
export class InkView {
  constructor(renderer) {
    this.renderer = renderer; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) })
    this.u = { tC: { value: this.rt.texture }, tD: { value: this.rt.depthTexture }, uPx: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uAng: { value: 0.001 }, uLine: { value: 1 }, uVeil: { value: new THREE.Color(0) }, uVeilA: { value: 0 }, uGrain: { value: 1 }, uRaw: { value: 0 }, ...inkU }
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u,
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */ `varying vec2 v; uniform sampler2D tC, tD; uniform vec2 uPx, uNF; uniform float uAng, uLine, uVeilA, uGrain, uRaw, uBoil; uniform vec3 uVeil;
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
float inv(vec2 q){ float d = texture2D(tD, q).r; return 1. / uNF.x - d * (1. / uNF.x - 1. / uNF.y); } // 1 / distance
float edge(vec2 q, vec2 o, float c){ float e = (inv(q + o) + inv(q - o) - 2. * c) / max(c, 1e-7) / uAng; return e < 0. ? -e : (e < 9. ? e * .8 : 0.); }
void main(){
  vec4 src = texture2D(tC, v); vec3 col = src.rgb; vec2 px = uPx, w = (vec2(vn(v / px * .035 + uBoil * 3.1), vn(v / px * .035 + 40. + uBoil * 1.7)) - .5) * 1.3;
  vec2 q = v + w * px; float c = inv(q), e = max(max(edge(q, vec2(px.x, 0.), c), edge(q, vec2(0., px.y), c)), .8 * max(edge(q, px, c), edge(q, vec2(px.x, -px.y), c)));
  float noise = 6e-8 / uNF.x / max(c, 1e-7) / uAng; // depth runs out of digits far away
  float line = smoothstep(1.1 + noise * 5., 2.6 + noise * 9., e) * uLine * clamp(src.a, 0., 1.) * (.72 + .4 * vn(v / px * .05 + 9.));
  float L = dot(col, vec3(.3, .59, .11)); vec3 pale = mix(vec3(.085), col * 3., .25);
  col = mix(col, L < .02 ? pale * smoothstep(0., .004, c) : vec3(.0006), clamp(line, 0., 1.));
  if (uRaw > .5) { gl_FragColor = vec4(col, 1.); return; }
  vec2 k = v - .5; col *= 1. - .55 * smoothstep(.25, .95, dot(k, k) * 2.);
  col = mix(col, uVeil, uVeilA);
  col = mix(1.055 * pow(max(col, 0.), vec3(1. / 2.4)) - .055, col * 12.92, step(col, vec3(.0031308)));
  col += (h2(v / px + uBoil * 7.) - .5) * .035 * uGrain * (.35 + smoothstep(0., .3, col.r));
  gl_FragColor = vec4(col, 1.);
}` })); this.quad.frustumCulled = false
    this.flat = new THREE.Camera()
  }
  /** For a view that only ever draws into textures. */
  setTexture(w, h) { this.rt.setSize(w, h); this.u.uPx.value.set(1 / w, 1 / h) }
  setSize(w, h, dpr) { this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); this.rt.setSize(w * dpr | 0, h * dpr | 0); this.u.uPx.value.set(1 / (w * dpr | 0), 1 / (h * dpr | 0)); inkU.uSpacing.value = 5.2 * Math.max(1, dpr); this.dpr = dpr }
  /** `before(renderer)` may draw a background into the cleared target first. `target`: draw into a texture instead of the screen; `raw` then leaves out vignette, grain and screen encoding. */
  render(scene, camera, before, { target = null, raw = false } = {}) {
    this.u.uRaw.value = raw ? 1 : 0
    const r = this.renderer; this.u.uNF.value.set(camera.near, camera.far); this.u.uAng.value = 2 * Math.tan((camera.fov * Math.PI) / 360) * this.u.uPx.value.y / camera.zoom
    r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.clear(); before?.(r); r.render(scene, camera)
    r.setRenderTarget(target); r.render(this.quad, this.flat); if (target) r.setRenderTarget(null)
  }
}

/** Small round points that stay a few pixels wide: stars and snow. */
export function starPoints(count, radius, size = 1.6, seed = 1) {
  const p = new Float32Array(count * 3), s = new Float32Array(count); let r = seed * 9301 + 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < count; i++) { const z = rnd() * 2 - 1, a = rnd() * 6.2832, q = Math.sqrt(1 - z * z); p.set([q * Math.cos(a) * radius, z * radius, q * Math.sin(a) * radius], i * 3); s[i] = 0.35 + rnd() ** 7 * 2.1 }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1))
  const u = { uSize: { value: size }, uA: { value: 1 } }
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: 'attribute float s; varying float vs; uniform float uSize; void main(){ vs = s; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = max(1.5, uSize * s * 2.); }', fragmentShader: 'varying float vs; uniform float uA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(min(1., .25 + vs * .6)), smoothstep(.5, .3, d) * uA); }' }))
  m.frustumCulled = false; m.renderOrder = -5; m.userData.u = u; return m
}

let glowTex
/** The visitor: a warm light with a soft glow. The only colour in the film. `cast`: shadows, for small scenes only. */
export const LAMP = 0xffb066
export function visitorLight({ size = 0.5, power = 3, reach = 0, cast = false } = {}) {
  if (!glowTex) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.07, 'rgba(255,236,205,1)'); g.addColorStop(0.16, 'rgba(255,190,120,.5)'); g.addColorStop(0.35, 'rgba(255,155,75,.16)'); g.addColorStop(0.6, 'rgba(255,145,65,.045)'); g.addColorStop(0.82, 'rgba(255,135,55,.01)'); g.addColorStop(1, 'rgba(255,130,50,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); glowTex = new THREE.CanvasTexture(c) }
  const o = new THREE.Group(), l = new THREE.PointLight(LAMP, power, reach, 2), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: 0xffffff }))
  if (cast) { l.castShadow = true; l.shadow.mapSize.set(512, 512); l.shadow.camera.near = 0.05; l.shadow.camera.far = 9; l.shadow.bias = -0.0003; l.shadow.normalBias = 0.02; l.shadow.radius = 2 }
  s.scale.setScalar(size); o.add(l, s); o.light = l; o.glow = s; return o
}
