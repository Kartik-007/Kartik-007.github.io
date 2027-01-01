// The ink look, shared by everything on screen: grey fills in a few flat tones, black hatching that sticks to the surface,
// black outlines on lit things and pale scratch lines on things in the dark. Colour only ever comes from the lights.
import * as THREE from 'three'

const grain = (() => { const n = 32, d = new Uint8Array(n ** 3); let r = 9301; for (let i = 0; i < d.length; i++) { r = (r * 16807) % 2147483647; d[i] = r >> 8 } const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t })()
/** Shared by every ink material. uBoil steps 6 times a second, so lines shift like hand-drawn frames. */
export const inkU = { uBoil: { value: 0 }, uSpacing: { value: 6.5 }, uScratch: { value: 1 }, tGrain: { value: grain }, uPenPx: { value: 1 } }
/** uPix (uPenPx in inkU and in shaders): how many drawn pixels one drawing pixel covers, for dots, and for patterns that must not change when the picture's size does. uDpr: drawn pixels per page pixel. Both follow the picture's size as it changes. */
export const pixU = { uPix: inkU.uPenPx, uDpr: { value: 1 } }

// three.js works out every light's shadow for every pixel, even for lights that are off or behind the surface, where the answer is multiplied by nothing. Ask first.
// It also turns its five shadow samples round with ten sines a light; they all turn by one angle, so one sine and cosine do for all of them. Same picture, less work.
{ const C = THREE.ShaderChunk, ask = '( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 && directLight.color.r + directLight.color.g + directLight.color.b > 0.0 )'
  C.lights_fragment_begin = C.lights_fragment_begin.replaceAll('( directLight.visible && receiveShadow )', ask)
  const spots = Array.from({ length: 5 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 5), a = i * 2.399963229728653; return `turn * vec2( ${(r * Math.cos(a)).toFixed(8)}, ${(r * Math.sin(a)).toFixed(8)} )` })
  // The three outer samples nearly always agree, and then the two inner ones would as well, so those are only taken along the edge of a shadow.
  const five = `shadow = LOOK( ${spots[2]} ) + LOOK( ${spots[3]} ) + LOOK( ${spots[4]} ); if ( shadow < .001 || shadow > 2.999 ) shadow /= 3.; else shadow = ( shadow + LOOK( ${spots[0]} ) + LOOK( ${spots[1]} ) ) * .2;\n#undef LOOK`
  let s = C.shadowmap_pars_fragment.replace(/vec2 vogelDiskSample\([\s\S]*?\n\t\t\}/, 'mat2 vogelTurn( float phi ) { float c = cos( phi ), s = sin( phi ); return mat2( c, s, - s, c ); }').replaceAll('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', 'mat2 turn = vogelTurn( interleavedGradientNoise( gl_FragCoord.xy ) * PI2 );')
  s = s.replace(/shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0[\s\S]*?\) \* 0\.2;/, `\n#define LOOK( o ) texture( shadowMap, vec3( shadowCoord.xy + ( o ) * radius, shadowCoord.z ) )\n${five}`)
  s = s.replace(/shadow = 0\.0;\s*for \( int i = 0; i < 5; i \+\+ \) \{[\s\S]*?shadow \*= 0\.2;/, `\n#define LOOK( o ) cubeLook( shadowMap, bd3D + ( tangent * ( o ).x + bitangent * ( o ).y ) * texelSize, depthA, depthB )\n${five}`)
  s = s.replace('float getPointShadow( samplerCubeShadow', 'float cubeLook( samplerCubeShadow shadowMap, vec3 d, float a, float b ) { vec3 q = abs( d ); return texture( shadowMap, vec4( d, a + b / max( max( q.x, q.y ), q.z ) ) ); }\n\tfloat getPointShadow( samplerCubeShadow')
  if (/vogelDisk/.test(s)) console.warn('ink: three.js changed its shadow code'); else C.shadowmap_pars_fragment = s }

export const tickInk = (t) => { inkU.uBoil.value = Math.floor(t * 6) % 97 }

/** GLSL: float n3(vec3), vec3 inkTone(float light, vec3 p, vec3 n, vec3 dir, float tone). `p` and `n` are in the space the lines should stick to. */
export const INK_GLSL = /* glsl */ `
uniform float uBoil, uSpacing, uScratch, uPenPx; uniform highp sampler3D tGrain;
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
  float px = length(fwidth(p)) * uPenPx + 1e-6, l = L * tone + (n3(p * (.035 / px) + 5.) - .5) * .07;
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

/**
 * Renders a scene, then draws the outlines from its depth. Colours in the scene are linear and are never tone mapped. An opaque surface that writes alpha 0 gets no outlines.
 * The picture may be drawn smaller than the screen (see `scale`): then only a corner of the full-size target is used, so nothing is ever made anew, and the last pass enlarges it.
 */
export class InkView {
  constructor(renderer) {
    this.renderer = renderer; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false
    // Eight bits stored the way the screen stores them: exactly as fine as what is shown, and half the memory traffic of half floats, which was the largest single cost of a frame.
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, samples: 0, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) }); this.w = this.h = 4; this.s = 1
    this.u = { tC: { value: this.rt.texture }, tD: { value: this.rt.depthTexture }, uPx: { value: new THREE.Vector2() }, uStep: { value: new THREE.Vector2() }, uPart: { value: new THREE.Vector2(1, 1) }, uSize: { value: new THREE.Vector2(4, 4) }, uNF: { value: new THREE.Vector2() }, uAng: { value: 0.001 }, uMore: { value: 0 }, uSoft: { value: 1 }, uLine: { value: 1 }, uVeil: { value: new THREE.Color(0) }, uVeilA: { value: 0 }, uGrain: { value: 1 }, uRaw: { value: 0 }, ...inkU }
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u,
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */ `varying vec2 v; uniform sampler2D tC, tD; uniform vec2 uPx, uStep, uPart, uSize, uNF; uniform float uSoft, uAng, uMore, uLine, uVeilA, uGrain, uRaw, uBoil; uniform vec3 uVeil;
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
float inv(vec2 q){ float d = texture2D(tD, clamp(q, 0., 1.) * uPart).r; return 1. / uNF.x - d * (1. / uNF.x - 1. / uNF.y); } // 1 / distance
float edge(vec2 q, vec2 o, float c){ float e = (inv(q + o) + inv(q - o) - 2. * c) / max(c, 1e-7) / uAng; return e < 0. ? -e : (e < 9. ? e * .8 : 0.); }
vec4 at(vec2 p){ return texture2D(tC, clamp(p, vec2(.5), uSize * uPart - .5) / uSize); }
// Enlarging keeps lines crisp: a Catmull-Rom curve through the 16 nearest pixels, in five looks.
vec4 crisp(vec2 q){
  vec2 p = q * uSize * uPart, c = floor(p - .5) + .5, f = p - c, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2, m = c + w2 / w12;
  vec4 r = at(m) * (w12.x * w12.y); float s = w12.x * w12.y, k;
  k = w12.x * w0.y; r += at(vec2(m.x, c.y - 1.)) * k; s += k; k = w12.x * w3.y; r += at(vec2(m.x, c.y + 2.)) * k; s += k; k = w0.x * w12.y; r += at(vec2(c.x - 1., m.y)) * k; s += k; k = w3.x * w12.y; r += at(vec2(c.x + 2., m.y)) * k; s += k;
  return max(r / s, 0.);
}
void main(){
  vec4 src = uPart.x < .999 ? crisp(v) : texture2D(tC, v); vec3 col = src.rgb; vec2 px = uPx, o = uStep, w = (vec2(vn(v / px * .035 + uBoil * 3.1), vn(v / px * .035 + 40. + uBoil * 1.7)) - .5) * 1.3;
  vec2 q = v + w * px; float c = inv(q), e = max(max(edge(q, vec2(o.x, 0.), c), edge(q, vec2(0., o.y), c)), .8 * max(edge(q, o, c), edge(q, vec2(o.x, -o.y), c)));
  // Neighbours are always whole pixels away, or a level floor would seem to have steps. A line that should be a little thicker than one pixel gets part of a second one.
  float more = uMore > .02 ? .5 * max(edge(q, vec2(2. * o.x, 0.), c), edge(q, vec2(0., 2. * o.y), c)) : 0.;
  float noise = 6e-8 / uNF.x / max(c, 1e-7) / uAng; // depth runs out of digits far away
  float lo = 1.1 + noise * 5., hi = 2.6 + noise * 9., line = max(smoothstep(lo, hi, e), uMore * smoothstep(lo, hi, more)) * uLine * clamp(src.a, 0., 1.) * (.72 + .4 * vn(v / px * .05 + 9.));
  // Smooths the steps along the edge of a thing by letting its neighbours in, and only there: pen lines inside a thing are smooth already and stay sharp.
  if (uSoft > .5 && max(e, max(edge(v, vec2(o.x, 0.), inv(v)), edge(v, vec2(0., o.y), inv(v)))) > 1.5) { vec4 n = at((v + vec2(o.x, 0.)) * uSize * uPart), s = at((v - vec2(o.x, 0.)) * uSize * uPart), a = at((v + vec2(0., o.y)) * uSize * uPart), b = at((v - vec2(0., o.y)) * uSize * uPart); col = mix(col, (n.rgb + s.rgb + a.rgb + b.rgb) * .25, .5); }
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
  /** Makes the full-size target. `pen`: how many pixels across the drawing is thought of, which sets how thick lines and dots are on screen, whatever the target's size. */
  size(w, h, pen = w) { const t = this.rt; t.width = this.w; t.height = this.h; this.w = w; this.h = h; this.pen = pen; t.setSize(w, h); this.renderer.initRenderTarget(t); this.u.uSize.value.set(w, h); this.u.uPx.value.set(1 / pen, 1 / Math.round((pen * h) / w)); this.scale = this.s }
  /** For a view that only ever draws into textures. */
  setTexture(w, h) { this.size(w, h) }
  setSize(w, h, dpr, pen) { this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); this.page = w; this.main = true; const W = (w * dpr) | 0; this.size(W, (h * dpr) | 0, pen); this.dpr = dpr }
  /** How much of the target's width and height is drawn, 0.5 to 1. Costs nothing to change. */
  get scale() { return this.s }
  set scale(s) { // the target says it is the smaller size, so everything that asks (and the copy out of the smoothed one) keeps to the part in use
    const t = this.rt, w = Math.min(this.w, Math.round((this.w * s) / 2) * 2), h = Math.min(this.h, Math.round((this.h * s) / 2) * 2), u = this.u, full = s >= 0.999; this.s = full ? 1 : s; t.width = full ? this.w : w; t.height = full ? this.h : h; t.viewport.set(0, 0, t.width, t.height); t.scissor.set(0, 0, t.width, t.height)
    u.uPart.value.set(t.width / this.w, t.height / this.h); u.uStep.value.set(1 / t.width, 1 / t.height); u.uMore.value = Math.max(0, t.width / this.pen - 1); this.tell()
  }
  tell() { if (!this.main) return; const k = this.rt.width / this.pen; pixU.uPix.value = k; pixU.uDpr.value = this.rt.width / this.page; inkU.uSpacing.value = 5.2 * Math.max(1, this.pen / this.page) * k }
  /** `before(renderer)` (and, if it has one, `before.first(renderer)` ahead of everything, for work that needs other targets) may draw a background into the cleared target first, and `before.last(renderer)` something in front of everything. `target`: draw into a texture instead of the screen; `raw` then leaves out vignette, grain and screen encoding. */
  render(scene, camera, before, { target = null, raw = false } = {}) {
    this.u.uRaw.value = raw ? 1 : 0
    const r = this.renderer; this.u.uNF.value.set(camera.near, camera.far); this.u.uAng.value = 2 * Math.tan((camera.fov * Math.PI) / 360) * this.u.uStep.value.y / camera.zoom
    before?.first?.(r); r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.clear(); before?.(r); r.render(scene, camera); before?.last?.(r)
    r.setRenderTarget(target); r.render(this.quad, this.flat); if (target) r.setRenderTarget(null)
  }
}

/**
 * Keeps the film at the screen's own speed. Measures how often the screen refreshes, hands out an even time step, and, only when frames really are being missed because
 * the graphics card can't keep up, draws the picture a little smaller, in small steps, going back up when there is room again.
 * Use: `if (!pace.frame(now)) return; pace.begin(); ...step(pace.dt)... draw(); pace.end()`.
 */
export class Pace {
  constructor(renderer, view, { low = 0.6 } = {}) {
    this.view = view; this.low = low; this.gl = renderer.getContext(); this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.on = true
    this.T = 1 / 60; this.dt = this.T; this.last = 0; this.owed = 0; this.gpu = 0; this.query = null; this.asked = false; this.turn = 0; this.probe = 10; this.seen = new Float32Array(48); this.n = 0; this.late = 0; this.calm = 0; this.wait = 3; this.stuck = 0; this.rest = this.tries = this.leave = this.was = 0; this.from = 1; this.probed = -1e9
  }
  /** Called with the time of every animation frame. False means: draw nothing this time, the screen is being timed. */
  frame(now) {
    const raw = (now - this.last) / 1000; this.last = now; if (!(raw > 0) || raw > 0.25) { this.dt = this.T; this.n = this.late = 0; return this.probe <= 0 || raw > 0.25 }
    if (this.probe > 0) { this.seen[this.n++ % 48] = raw; if (--this.probe === 0) { this.T = Math.min(1 / 20, Math.max(1 / 480, this.mid())); this.n = this.late = 0; this.dt = this.T; this.owed = 0 } return false }
    // Frames come at whole refreshes, but the clock says 6.9, 7.1, 6.8. Count refreshes, and pay back what that leaves over little by little.
    const k = Math.max(1, Math.round(raw / this.T)), even = Math.abs(raw - k * this.T) < 0.3 * this.T ? k * this.T : raw; this.owed += raw - even; const back = Math.max(-0.04 * even, Math.min(0.04 * even, this.owed * 0.1)); this.owed -= back; this.dt = Math.min(0.05, Math.max(0.001, even + back)); if (Math.abs(this.owed) > 0.05) this.owed = 0
    this.seen[this.n++] = raw; if (raw > this.T * 1.5) this.late++
    if (this.n === 48) { this.judge(); this.n = this.late = 0 } return true
  }
  mid() { const n = Math.min(48, this.n), a = this.seen.subarray(0, n).sort(); return a[n >> 1] }
  judge() {
    const late = this.late / 48, mid = this.mid(), T = this.T, v = this.view, r = mid / T, busy = this.gpu > T * 0.62, now = this.last
    if (r < 0.85) { this.T = Math.max(1 / 480, mid); return } // a faster screen than we thought
    if (late > 0.9 && !busy && Math.abs(r - Math.round(r)) > 0.12 && this.seen[43] - this.seen[4] < 0.12 * mid) { this.T = mid; return } // moved to a slower one
    if (late > 0.9 && this.gpu && this.gpu < mid * 0.5 && now - this.probed > 30000) { this.probed = now; this.probe = 8; return } // slow, yet there's little to draw: time the screen again
    if (!this.on) return
    if (this.rest > 0) { this.rest--; return } // one window to settle after a change
    if (this.leave > 0) this.leave--
    else if (late > 0.14 && busy) {
      const floor = this.stuck > 3 ? 0.5 : this.low; this.calm = 0; if (!this.tries++) { this.was = late; this.from = v.scale }
      if (this.tries > 3 && late > this.was * 0.8) { v.scale = this.from; this.tries = 0; this.leave = 90; return } // three steps down and no better: something else is slow, so give the sharpness back and leave it for half a minute or so
      if (v.scale > floor + 0.005) { if (this.rose) { this.wait = Math.min(24, this.wait * 2); this.rose = false } v.scale = Math.max(floor, v.scale - (late > 0.5 ? 0.1 : 0.05)); this.rest = 1 } else if (late > 0.5) this.stuck++
      return
    }
    if (late < 0.03) { this.calm++; if (this.calm > 2) this.tries = 0; const up = Math.min(1, v.scale + 0.05); if (v.scale < 1 && this.calm >= this.wait && (!this.gpu || this.gpu * (up / v.scale) ** 2 < T * 0.85)) { v.scale = up; this.calm = 0; this.rest = 1; this.rose = true } else if (this.rose && this.calm > 6) this.rose = false } else this.calm = 0
  }
  begin() {
    const e = this.ext, g = this.gl; if (!e) return
    if (this.query && !this.asked) { if (g.getQueryParameter(this.query, g.QUERY_RESULT_AVAILABLE)) { const ms = g.getQueryParameter(this.query, g.QUERY_RESULT) / 1e9; if (ms > 0 && ms < 0.2) this.gpu = this.gpu ? this.gpu + (ms - this.gpu) * 0.25 : ms; g.deleteQuery(this.query); this.query = null } }
    if (!this.query && ++this.turn % 6 === 0) { this.query = g.createQuery(); g.beginQuery(e.TIME_ELAPSED_EXT, this.query); this.asked = true }
  }
  end() { if (this.asked) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.asked = false } else if (!this.ext && !this.flag && ++this.turn % 6 === 0) this.look() }
  /**
   * Safari doesn't say how long the graphics card takes, so leave a flag behind the picture and see whether the card has passed it halfway to the next one. A phone that is hot or saving its battery
   * hands out fewer frames (25 a second, even to an empty page) while the card is idle. Without this the film took that for its own slowness and drew itself blurred for nothing.
   */
  look() {
    const g = this.gl, T = this.T, f = (this.flag = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0)); if (!f) return; g.flush(); const t = performance.now()
    setTimeout(() => { const ms = g.getSyncParameter(f, g.SYNC_STATUS) === g.SIGNALED && performance.now() - t < T * 900 ? T * 0.5 : T; this.gpu = this.gpu ? this.gpu + (ms - this.gpu) * 0.25 : ms; g.deleteSync(f); this.flag = null }, T * 500)
  }
}

/**
 * Gets a scene ready ahead of time, so that the first look at it doesn't stutter: shaders are written on the graphics card's own time, then every object is drawn once into a tiny
 * picture, a few at a time, waiting for the card in between. Nothing on the stage is touched. `await warm.look(scene, camera, hidden)`: `hidden` are the parts whose lights are off then,
 * because a different set of lights means different shaders. Call it once for every set of lights a scene is seen in.
 */
export class Warmer {
  constructor(renderer) {
    this.r = renderer; this.rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, depthTexture: new THREE.DepthTexture(16, 16, THREE.FloatType) }); this.sent = new WeakSet(); this.done = false; this.longest = 0
    this.box = new THREE.Scene(); this.box.matrixWorldAutoUpdate = false; this.box.matrixAutoUpdate = false
  }
  /** A shader for drawing into a picture differs from one for drawing on the screen, so a picture has to be bound while it is asked for. */
  compile(scene, camera) { const r = this.r, old = r.getRenderTarget(); r.setRenderTarget(this.rt); const done = r.compileAsync(scene, camera); r.setRenderTarget(old); return done }
  /** Lets `f(renderer)` draw into the tiny picture. */
  async paint(f) { const r = this.r, old = r.getRenderTarget(); r.setRenderTarget(this.rt); r.clear(); f(r); r.setRenderTarget(old); await this.rest() }
  rest() { return new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r() }; requestAnimationFrame(() => c.port2.postMessage(0)); if (document.hidden) setTimeout(r, 30) }) }
  async look(scene, camera, hidden = [], extra = []) {
    const r = this.r, gl = r.getContext(), lights = [], things = [], used = new Set(), off = (o) => { for (; o; o = o.parent) if (hidden.includes(o)) return true; return false }
    for (const root of [scene, ...extra]) root.traverse((o) => { if (o.isLight) { if (!off(o)) lights.push(o) } else if ((o.isMesh || o.isPoints || o.isSprite) && !off(o) && o.material) things.push(o) })
    let batch = [], size = 0; const box = this.box, was = [], gather = (list) => { this.box.children = [...lights, ...list]; list.forEach((o, i) => { was[i] = [o.visible, o.frustumCulled, o.children, o.layers.mask, o.count]; o.visible = true; o.frustumCulled = false; o.children = []; if (!(o.layers.mask & 1)) o.layers.mask |= 1; if (o.count === 0) o.count = 1 }) }, scatter = (list) => { this.box.children = []; list.forEach((o, i) => { [o.visible, o.frustumCulled, o.children, o.layers.mask] = was[i]; if (o.isInstancedMesh) o.count = was[i][4] }) }
    const draw = async (list, shadow) => {
      const t = performance.now(), old = r.getRenderTarget(), S = r.shadowMap, auto = S.autoUpdate, need = S.needsUpdate, asked = lights.map((l) => l.shadow && [l.shadow.autoUpdate, l.shadow.needsUpdate]); S.autoUpdate = false; S.needsUpdate = !!shadow; if (shadow) { lights.forEach((l) => { if (l.shadow) l.shadow.autoUpdate = l.shadow.needsUpdate = false }); shadow.shadow.needsUpdate = true }
      gather(list); r.setRenderTarget(this.rt); r.clear(); r.render(this.box, camera); r.setRenderTarget(old); scatter(list); S.autoUpdate = auto; S.needsUpdate = need; if (shadow) lights.forEach((l, i) => { if (l.shadow) [l.shadow.autoUpdate, l.shadow.needsUpdate] = asked[i] })
      this.longest = Math.max(this.longest, performance.now() - t); const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); for (let k = 0; k < 120; k++) { await this.rest(); const s = gl.clientWaitSync(f, 0, 0); if (s === gl.ALREADY_SIGNALED || s === gl.CONDITION_SATISFIED) break } gl.deleteSync(f)
    }
    // First every shader is asked for, so that the card can work on many at once, then things are drawn.
    let t0 = performance.now(); const n = r.info.programs.length, breathe = async () => { const ms = performance.now() - t0; if (ms < 3) return; this.longest = Math.max(this.longest, ms); await this.rest(); t0 = performance.now() }
    for (const o of things) if (!used.has(o.material)) { used.add(o.material); gather([o]); this.compile(box, camera); scatter([o]); await breathe() }
    const fresh = r.info.programs.slice(n); for (let k = 0; k < 400 && fresh.some((p) => !p.isReady()); k++) await this.rest(); used.clear()
    const send = async () => { if (!batch.length) return; const list = batch; batch = []; size = 0; await draw(list) }
    for (const o of things) {
      const m = o.material, g = o.geometry, isNew = !used.has(m), heavy = !this.sent.has(g); if (!isNew && !heavy) continue; if (isNew) { used.add(m); size += fresh.length ? 3e5 : 1e5 }
      if (heavy) { this.sent.add(g); for (const k in g.attributes) size += g.attributes[k].array?.byteLength || g.attributes[k].data?.array.byteLength || 0; size += g.index?.array.byteLength || 0 }
      batch.push(o); if (size > 1.2e6) await send()
    }
    await send(); const caster = lights.find((l) => l.castShadow); if (!caster) return
    // Shadows have shaders of their own, one kind for each way of moving a shape. three.js words them differently the first time a scene is drawn, before it has counted the lights, and again whenever one kind follows another, so they are drawn together in a new scene, more than once.
    const kinds = new Map(); for (const o of things) if (o.castShadow) { const k = [o.isInstancedMesh, o.isSkinnedMesh, o.material.side, o.isSkinnedMesh && o.uuid].join(); if (!kinds.has(k)) kinds.set(k, o) }
    { const s = (this.box = new THREE.Scene()), all = [...kinds.values()]; s.matrixWorldAutoUpdate = s.matrixAutoUpdate = false; for (let i = 1; i <= all.length; i++) await draw(all.slice(0, i), caster); await draw(all, caster); await draw([...all].reverse(), caster); this.box = box }
    for (const l of lights) if (l.castShadow && !l.shadow.map) await draw([kinds.values().next().value], l)
  }
}

/** Small round points that stay a few pixels wide: stars and snow. */
export function starPoints(count, radius, size = 1.6, seed = 1) {
  const p = new Float32Array(count * 3), s = new Float32Array(count); let r = seed * 9301 + 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < count; i++) { const z = rnd() * 2 - 1, a = rnd() * 6.2832, q = Math.sqrt(1 - z * z); p.set([q * Math.cos(a) * radius, z * radius, q * Math.sin(a) * radius], i * 3); s[i] = 0.35 + rnd() ** 7 * 2.1 }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1))
  const u = { uSize: { value: size }, uA: { value: 1 }, uPix: pixU.uPix }
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: 'attribute float s; varying float vs; uniform float uSize, uPix; void main(){ vs = s; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = max(1.5, uSize * s * 2.) * uPix; }', fragmentShader: 'varying float vs; uniform float uA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(min(1., .25 + vs * .6)), smoothstep(.5, .3, d) * uA); }' }))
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
