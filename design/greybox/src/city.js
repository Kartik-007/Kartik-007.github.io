// Manhattan at night under snow, drawn in ink from the real map (Kartik's nyc-christmas-map), and the snow that turns into stars.
// Everything the map gives is kept in 0.1 m whole numbers, in tiles of 600 m, and all drawing happens in two small shaders: one for buildings, one for the ground.
import * as THREE from 'three'
import { file } from './files.js'
import { INK_GLSL, inkU, pixU, inkMaterial, visitorLight } from './ink.js'
import { rnd, clamp, ss, TAU } from './util.js'

const ANGLE = (29 * Math.PI) / 180, GC = Math.cos(ANGLE), GS = Math.sin(ANGLE) // the avenues lean 29 degrees
const toXZ = (lat, lon) => [(lon + 73.977) * 84441, -(lat - 40.763) * 111049]
const TILE = 600, HALF = 2800, CELL = 8, GRID = (HALF * 2) / CELL, EDGE = 2700
const START = { x: 1745, y: 60, z: 690 }, KEY = new THREE.Vector3(0.62, 0.62, 0.48).normalize() // moonlight from the south-east, so what you see flying west has a light and a dark side
// What a wall is made of. NONE has no windows, FLOOD is lit from below.
const STONE = 0, BANDS = 1, PIERS = 2, GLASS = 3, SQUARES = 4, NONE = 5, SMALL = 6, FLOOD = 7
const macrotask = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r() }; c.port2.postMessage(0) })

let noiseTex
const smooth = () => { if (noiseTex) return noiseTex; const n = 256, d = new Uint8Array(n * n); let r = 7193; for (let i = 0; i < d.length; i++) { r = (r * 16807) % 2147483647; d[i] = r >> 8 } noiseTex = new THREE.DataTexture(d, n, n, THREE.RedFormat); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = noiseTex.minFilter = THREE.LinearFilter; noiseTex.unpackAlignment = 1; noiseTex.needsUpdate = true; return noiseTex }

// ---------------------------------------------------------------- shaders

const COMMON = /* glsl */ `
uniform vec3 uYou, uCam, uKey; uniform float uPower, uFade, uLights, uReach, uWarmR, uGain, uLines, uCoin, uTime; uniform vec4 uTrail[8];
const vec3 LAMP = vec3(1., .434, .133);
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
uniform sampler2D tNoise;
float n2(vec2 x){ vec2 i = floor(x), f = x - i; return textureLod(tNoise, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r; } // smooth noise, looked up instead of worked out: it was half the cost of a wall
float box2(vec2 q, vec2 h, vec2 px){ vec2 a = clamp((h - abs(q)) / px + .5, 0., 1.); return a.x * a.y; }
// The same pen as inkTone, for flat things only: about a fifth of the work, and lines ruled nearly straight, as on a drawing of a building.
// st: across the lines, along the lines. px: size of a pixel across them.
float rule(vec2 st, float px, float w, float seed){
  float want = log2(1. / (px * uSpacing)), lo = exp2(floor(want)), k = want - floor(want); vec2 q = st * lo;
  float c = q.x + (n2(vec2(q.y * .05 + seed, q.x * .23 + uBoil * .37)) - .5) * .5, press = .42 + 1.15 * n2(vec2(q.y * .13 + seed * 3., floor(c + .5) * 3.7));
  return max(inkLine(c, w * press, px * lo), inkLine(c * 2., w * press * smoothstep(.15, 1., k), px * lo * 2.));
}
// l: light. a, b: two sets of lines (see rule). calm: 0 for things too small to hatch, which get a plain tone instead.
float pen(float l, vec2 a, float pa, vec2 b, float pb, float calm, float seed){
  l = clamp(l, 0., 1.); float plain = max(.012, l * .82 - .03);
  if (calm < .02) return pow(plain, 2.2);
  if (l <= .13) { float s = rule(a, pa, .17 * calm, seed); return pow(mix(plain * .5, .05 + .9 * l, s * uScratch * smoothstep(-.05, .09, l + .03 * uScratch)), 2.2); }
  float fill = l > .56 ? .80 : l > .3 ? .56 : .30, D = 1. - l, w1 = smoothstep(.34, .86, D) * .62 * calm, w2 = smoothstep(.62, .92, D) * .5 * calm, s = w1 > .01 ? rule(a, pa, w1, seed) : 0.;
  if (w2 > .01) s = max(s, rule(b, pb, w2, seed + 9.));
  return pow(mix(plain, fill, calm) * (1. - .94 * s), 2.2);
}
/** The visitor's glow on a point: strong close by, gone at uWarmR. */
float warmth(vec3 p, vec3 n){ vec3 d = uYou - p; float l = length(d), a = max(0., 1. - l / uWarmR); return uPower * a * a * (.25 + .75 * max(dot(n, d) / max(l, .01), 0.)); }
/** Cold and warm light together, never so much that the ink burns away. */
float both(float cold, float warm){ return 1. - (1. - min(cold, 1.)) * (1. - .62 * min(warm, 1.)); }
vec3 lampTint(float cold, float warm){ vec3 c = vec3(cold) + LAMP * warm * 3.6 + 1e-4; return mix(vec3(1.), c / max(c.r, max(c.g, c.b)), .92); }
/** Things go black with distance, and the map fades out before it ends. */
float haze(float dist){ return exp(-pow(dist / uReach, 1.7)); }
float coin(vec2 p){ return 1. - uCoin * smoothstep(1900., 2690., length(p) + (n2(p / 90.) - .5) * 160.); }
`

const WALL_VERTEX = /* glsl */ `
uniform vec2 uChunk; uniform vec3 uYou; uniform float uPower, uWarmR; uniform vec4 uTrail[8], uWake;
varying vec3 vP; varying vec2 vW; flat varying vec3 vN; flat varying vec4 vI; flat varying float vKind, vWake, vSeed;
#ifdef WALLS
attribute vec4 aA, aB; // [ax, az, bx, bz], [bottom, top, style * 1000 + seed, -]
#else
attribute vec4 aP, aN, aW; // [x, y, z, style * 1000 + seed], [normal, kind], [along, length, top, bottom]
#endif
invariant gl_Position;
void main(){
#ifdef WALLS
  vec2 a = aA.xy * .1, b = aA.zw * .1, d = b - a; float L = length(d), code = aB.z;
  vec3 p = vec3(a.x + d.x * position.x, mix(aB.x, aB.y, position.y) * .1, a.y + d.y * position.x);
  vN = vec3(d.y, 0., -d.x) / L; vW = vec2(position.x * L, p.y); vI = vec4(L, aB.y * .1, 0., aB.x * .1); vKind = 1.;
  vec3 mid = vec3((a.x + b.x) * .5 + uChunk.x, clamp(uWake.y, aB.x * .1, aB.y * .1), (a.y + b.y) * .5 + uChunk.y); float wide = L * .5;
#else
  vec3 p = aP.xyz * .1, mid = p + vec3(uChunk.x, 0., uChunk.y); float code = aP.w, wide = 60.;
  vN = normalize(aN.xyz); vW = vec2(aW.x * .1, p.y); vI = vec4(aW.y * .1, aW.z * .1, 0., aW.w * .1); vKind = floor(aN.w + .5);
#endif
  float style = floor(code / 1000.); vI.z = style; vSeed = fract(code / 1000.); vP = p + vec3(uChunk.x, 0., uChunk.y);
  // Only walls the visitor has just passed look for windows to wake.
  vWake = 0.;
#ifndef DEPTH_ONLY
  vWake = step(distance(mid, uWake.xyz), uWake.w + wide);
  if (vWake > .5) { vWake = 0.; for (int i = 0; i < 7; i++) { vec3 e = uTrail[i + 1].xyz - uTrail[i].xyz, q = mid - uTrail[i].xyz; float t = clamp(dot(q, e) / max(dot(e, e), .001), 0., 1.); if (length(q - e * t) < uWarmR * 1.05 + wide) vWake = 1.; } }
#endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`

const WALL_FRAGMENT = /* glsl */ `
varying vec3 vP; varying vec2 vW; flat varying vec3 vN; flat varying vec4 vI; flat varying float vKind, vWake, vSeed;
${INK_GLSL}
${COMMON}
/** One window for a patch of n by n windows. Going further away only ever switches windows off, so nothing jumps about. Gives [lit, woken, pane, how bright]. */
vec4 windowAt(vec2 w, float k, vec2 cell, vec2 size, vec2 px, float share, vec3 along){
  vec2 id = floor(w / (cell * exp2(k)));
  for (float j = k; j > .5; j -= 1.) { float h = h21(id + vec2(j * 17.3, vSeed * 311.)); id = id * 2. + vec2(step(.5, h), step(.5, fract(h * 7.31))); }
  vec2 mid = (id + .5) * cell, q = w - mid, half_ = max(size, px * .62);
  if (mid.x > vI.x || mid.y + size.y > vI.y - .5 || mid.y - size.y < vI.w + (vI.w < 1. ? 4.5 : .3)) return vec4(0.);
  float c = box2(q, half_, px); if (c <= 0.) return vec4(0.);
  float r = h21(id + vec2(vSeed * 137., vSeed * 911. + vN.x * 7.)), storey = h21(vec2(id.y, vSeed * 571.));
  float lit = step(r, share * (storey < .22 ? 2.8 : .62)), wake = 0.;
  if (vWake > .5 && fract(r * 31.7) <= .56) { vec3 p = vP + along * (mid.x - w.x) + vec3(0., mid.y - w.y, 0.); float near = .42 + .58 * fract(r * 7.7), best = 0.;
    for (int i = 0; i < 7; i++) { vec3 e = uTrail[i + 1].xyz - uTrail[i].xyz, d = p - uTrail[i].xyz; float t = clamp(dot(d, e) / max(dot(e, e), .001), 0., 1.); best = max(best, mix(uTrail[i].w, uTrail[i + 1].w, t) * near - length(d - e * t) / uWarmR); }
    wake = smoothstep(0., .05, best); }
  return vec4(lit * c, wake * c, c, fract(r * 91.3));
}
void main(){
  vec3 N = normalize(vN); float dist = distance(uCam, vP), far = haze(dist), edge_ = coin(vP.xz), key = max(dot(N, uKey), 0.), warm = warmth(vP, N), style = vI.z, keep = (1. - .94 * uFade) * far * edge_;
  vec2 dx = dFdx(vW), dy = dFdy(vW), px = max(abs(dx) + abs(dy), vec2(1e-4)); vec2 g = vec2(vP.x * ${GC.toFixed(5)} + vP.z * ${GS.toFixed(5)}, -vP.x * ${GS.toFixed(5)} + vP.z * ${GC.toFixed(5)}), gx = dFdx(g), gy = dFdy(g);
  if (vKind > 1.5) { gl_FragColor = vec4(mix(vec3(.72), LAMP * 1.3, clamp(warm * 3., 0., 1.)) * mix(.2, 1., uLights) * haze(dist * .6) * edge_, 0.); return; } // a lamp: the crown of the Chrysler Building, the lights on the tree
  if (vKind < -.5) { // branches: dark, with snow caught on the ends
    float tip = smoothstep(.55, .95, vW.x) * smoothstep(.3, .6, n2(vec2(atan(N.z, N.x) * 9., vP.y * 3.))), l = both(mix(.12 + .16 * key, .62, tip), warm); gl_FragColor = vec4(pen(l, vec2(vP.y * 1.6, atan(N.z, N.x) * 4.), length(vec2(dFdx(vP.y), dFdy(vP.y))) * 1.6 + 1e-4, vW, 1., 1., 3.) * lampTint(l, warm) * keep, .35); return;
  }
  if (vKind < .5) { // roofs under snow, or bare steel and stone where it is steep
    float metre = length(vec2(length(gx), length(gy))), snow = smoothstep(.3, .5, N.y), calm = 1. - smoothstep(.35, 1.1, metre), l = mix(.15 + .42 * key, (.43 + .30 * fract(vSeed * 91.7)) * (.45 + .72 * key), snow) * uGain, all = both(l, warm);
    float v = pen(all, snow > .5 ? g.yx : vec2(vP.y, g.x), snow > .5 ? length(vec2(gx.y, gy.y)) : length(vec2(dFdx(vP.y), dFdy(vP.y))) + 1e-4, g, length(vec2(gx.x, gy.x)), calm, vSeed * 7.);
    gl_FragColor = vec4(v * lampTint(l, warm) * keep, uLines * mix(.35, 1., calm)); return;
  }
  vec3 along = vec3(-N.z, 0., N.x), lampy = lampTint(.35, warm);
  vec2 cell = style < .5 ? vec2(3.3, 3.5) : style < 1.5 ? vec2(3.2, 3.9) : style < 2.5 ? vec2(2.6, 3.8) : style < 3.5 ? vec2(2.2, 4.2) : style < 4.5 ? vec2(4.75, 4.72) : style < 5.5 ? vec2(1e4) : style < 6.5 ? vec2(2.6, 3.) : vec2(2.6, 3.8);
  vec2 size = style < .5 ? vec2(.24, .29) : style < 1.5 ? vec2(.47, .24) : style < 2.5 ? vec2(.25, .40) : style < 3.5 ? vec2(.43, .39) : style < 4.5 ? vec2(.33, .33) : style < 6.5 ? vec2(.23, .30) : vec2(.25, .40);
  cell.x = vI.x / max(1., floor(vI.x / cell.x + .3)); size *= cell; if (style > 4.5 && style < 5.5) size = vec2(0.);
  float flood = style > 6.5 ? (.30 + .62 * exp(-(vW.y - vI.w) / 22.)) * uLights : 0., foot = vI.w < 1. ? exp(-max(vW.y, 0.) / 9.) * .11 * uLights : 0.;
  float cold = ((.055 + .50 * key * (.8 + .4 * fract(vSeed * 13.7))) * (style > 2.5 && style < 3.5 ? .66 : 1.) + foot) * uGain + flood, l = both(cold, warm), fine = max(px.x / cell.x, px.y / cell.y), calm = 1. - smoothstep(.7, 2.6, max(px.x, px.y));
  // lit walls are ruled downwards, dark ones on a slant
  vec2 d1 = key > .3 || flood > 0. ? vec2(1., 0.) : vec2(.80, .60), d2 = vec2(.94, -.34);
  vec3 col = vec3(pen(l, vec2(dot(vW, d1), dot(vW, vec2(-d1.y, d1.x))), length(vec2(dot(dx, d1), dot(dy, d1))) + 1e-5, vec2(dot(vW, d2), dot(vW, vec2(-d2.y, d2.x))), length(vec2(dot(dx, d2), dot(dy, d2))) + 1e-5, calm, vSeed * 23.)) * lampTint(cold, warm);
  float shade = step(l, .16), k = max(0., log2(fine * 4.6)), k0 = floor(k), fr = smoothstep(.25, .95, k - k0), share = (style < .5 || style > 5.5 ? .13 : .17) * (.4 + 1.2 * fract(vSeed * 47.1)) * uLights; vec4 a = vec4(0.);
  if (size.x > 0.) {
    if (fr < 1.) a = windowAt(vW, k0, cell, size, px, share, along); if (fr > 0.) a = mix(a, windowAt(vW, k0 + 1., cell, size, px, share, along), fr);
    // close to, every window is there: a black pane with a bar across it and snow on its sill
    float near = 1. - smoothstep(-1., -.1, log2(fine * 5.5));
    if (near > 0.) {
      vec2 f = mod(vW, cell) - cell * .5; float up = step(vW.y, vI.y - 1.) * step(5., vW.y);
      if (style < .5) { vec2 b = vec2(vW.x / .78 + floor(vW.y / .24) * .5, vW.y / .24), id = floor(b), q = abs(fract(b) - .5); col *= 1. - .75 * step(h21(id + vSeed * 91.), .085) * smoothstep(.09, .04, px.y) * step(q.x, .42) * smoothstep(.2, .3, q.y) ; } // a few bricks
      col = mix(col, vec3(.0035), a.z * near * mix(.95, .7, shade));
      if (style < .5 || style > 3.5) col = mix(col, vec3(.40) * lampy, box2(f + vec2(0., size.y + .20), vec2(size.x + .12, .14), px) * up * near * .85);
      float bar = style < .5 || style > 5.5 ? box2(f - vec2(0., .1), vec2(size.x, .055), px) : style > 2.5 && style < 3.5 ? 0. : box2(f, vec2(.05, size.y), px); a.xy *= 1. - .85 * bar * near;
      a.w *= mix(1., .55 + .45 * smoothstep(-size.y, size.y, f.y), near); // the light hangs from the ceiling
    }
  }
  // the drawn line: corners, and snow along the top of the wall
  float corner = min(vW.x, vI.x - vW.x), top = vI.y - vW.y, w = max(.14, px.x * .6), solid = smoothstep(4., 14., vI.x / px.x);
  col = mix(col, shade > .5 ? (.075 + .5 * warm) * lampy : vec3(.002), clamp((w - corner) / px.x + .5, 0., 1.) * solid * .85);
  col = mix(col, vec3(.002), clamp((max(.85, px.y * 1.4) - top) / px.y + .5, 0., 1.) * (1. - shade) * .8 * smoothstep(1.5, .5, px.y));
  col = mix(col, (.13 + .42 * key + .3 * warm) * lampy, clamp((max(.5, px.y * .5) - top) / px.y + .5, 0., 1.) * clamp(.75 / px.y, .5, 1.));
  col *= keep; float shine = haze(dist * .72) * edge_; col += flood * flood * .42 * (1. - .6 * a.z) * max(shine - keep, 0.);
  col = mix(col, vec3(.22 + .62 * a.w) * shine, clamp(a.x - a.y, 0., 1.));
  col = mix(col, vec3(1.10, .47, .155) * (.45 + .75 * a.w) * edge_, a.y);
  gl_FragColor = vec4(col, uLines * mix(.45, 1., calm));
}`

const FLAT_VERTEX = /* glsl */ `
attribute vec4 aG, aK; // [x, z, along, across], [kind + 16 * heading, half width * 4, lamps, which road]
varying vec3 vP; varying vec2 vS; flat varying vec3 vK; flat varying vec2 vR;
void main(){ vP = vec3(aG.x * .1, 0., aG.y * .1); vS = aG.zw * .1; vR = vec2(floor(aK.x / 16.), aK.w); vK = vec3(mod(aK.x, 16.), aK.y * .25, aK.z * .01); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.); }`

const FLAT_FRAGMENT = /* glsl */ `
varying vec3 vP; varying vec2 vS; flat varying vec3 vK; flat varying vec2 vR;
${INK_GLSL}
${COMMON}
void main(){
  if (uCoin < .5 && length(vP.xz) > 2785.) discard;
  vec3 toCam = uCam - vP; float dist = length(toCam), far = haze(dist), edge_ = coin(vP.xz), kind = floor(vK.x + .5), warm = warmth(vP, vec3(0., 1., 0.)), keep = 1. - .95 * uFade, l, lamp = 0., car = 0., beam = 0.;
  vec2 g = vec2(vP.x * ${GC.toFixed(5)} + vP.z * ${GS.toFixed(5)}, -vP.x * ${GS.toFixed(5)} + vP.z * ${GC.toFixed(5)}), gx = dFdx(g), gy = dFdy(g); float px = max(length(gx) + length(gy), 1e-3) * .6;
  if (kind > 3.5 && kind < 4.5) { // the river: black, with a few pale strokes and the lights of the shore drawn out towards you
    vec3 v = toCam / dist; float pen_ = px * uPenPx, grow = clamp(pen_ * 5., 1.2, 60.), row = n2(vec2(g.x / (grow * 17.), g.y / (grow * 1.7) + uBoil * .4)), low = smoothstep(.35, .02, v.y), close = 1. - smoothstep(1.2, 4., px), streak = 0.;
    if (low > 0. && uLights > 0.) { float az = atan(toCam.z, toCam.x) * 90.; streak = smoothstep(.55, .95, n2(vec2(az, 3.)) * .7 + .3 * n2(vec2(az * 3.1, 8.))) * smoothstep(.42, .62, n2(vec2(az * .4, dist / max(pen_ * 9., .5) * .5 + uBoil * .3))) * low * .30 * uLights * smoothstep(60., 260., dist); }
    float ripple = smoothstep(.66, .84, row) * close; if (ripple > .01) ripple = rule(vec2(g.y + .6 * n2(g * .06) * 9., g.x), length(vec2(gx.y, gy.y)) + 1e-5, .62 * ripple, 5.);
    gl_FragColor = vec4((vec3(ripple * .11 + streak + .0025) * keep + LAMP * warm * (.10 + 2.2 * smoothstep(.55, .75, row)) * close) * far * edge_, uLines); return;
  }
  float metre = length(vec2(length(gx), length(gy))), calm = 1. - smoothstep(.35, 1.1, metre);
  if (kind < .5) l = .30 + .10 * n2(g * .05);                                    // yards and pavements
  else if (kind < 2.5) {                                                         // parks: snow with trees, seen as dark dots
    l = kind < 1.5 ? .46 : .60; if (kind < 1.5) { float t = 0.; for (int i = 0; i < 2; i++) { vec2 q = g / (i == 0 ? 9. : 13.) + float(i) * 7.7, c = floor(q), f = fract(q) - .5 - (vec2(h21(c), h21(c + 9.)) - .5) * .5; float r = .20 + .26 * h21(c + 4.); t = max(t, smoothstep(r, r - .1 - px * .1, length(f)) * step(.38, h21(c + 2.) * .6 + n2(g * .012) * .6)); } l -= .32 * t; } }
  else if (kind < 3.5) l = .34;
  else if (kind < 5.5) l = .05;                                                  // the kerb
  else if (kind < 6.5) {                                                         // a ploughed street: wheel tracks, and a pool of light under every lamp
    float x = abs(vS.y); l = .46; if (px < 1.2) { float lanes = max(1., floor(vK.y / 3.2)), t = abs(fract(vS.y / vK.y * lanes * .5 + (n2(vec2(vS.x * .05, vS.y * .1)) - .5) * .12) - .5); l -= .22 * smoothstep(.10, .04, abs(t - .25)) * smoothstep(1.2, .3, px); }
    vec2 q = vec2(mod(vS.x, 30.) - 15., x - vK.y * .8); lamp = mix(exp(-dot(q, q) / 60.), .30, smoothstep(3., 9., px)) * vK.z * uLights; l += .5 * lamp;
    if (vR.x > .5 && uLights > 0. && px < 14.) { // cars: a dark back, two headlamps and what they light, keeping to the right
      float way = vS.y * (vR.x > 2.5 ? -1. : 1.), side = sign(way), s = ((vR.x == 1. || vR.x == 3.) ? g.y : g.x) * -side, at = s - uTime * (8. + 3. * fract(vR.y * .37)), id = floor(at / 23.), h = h21(vec2(id, vR.y * 3.1 + side * 7.));
      if (h < .30 * vK.z + .04) { vec2 c = vec2(at - (id + .35 + .3 * fract(h * 71.)) * 23., abs(way) - vK.y * (vK.y > 4.5 && fract(h * 37.) < .5 ? .62 : .28)), d = vec2(c.x - 2.1, abs(c.y) - .62); float R = max(.26, px * .55);
        car = box2(c, vec2(2.2, .92), vec2(px)) * (1. - smoothstep(1., 2.5, px)); beam = smoothstep(R + px, R * .5, length(d)) * 1.1 + step(0., d.x) * exp(-d.x * .22 - c.y * c.y * .35 / (1. + d.x * .2)) * .22; } } }
  else l = .60 + .1 * uLights;                                                   // paths in the park
  float cold = l * (.55 + .6 * uKey.y) * uGain;
  vec3 col = pen(both(cold, warm), g.yx, length(vec2(gx.y, gy.y)) + 1e-5, g, length(vec2(gx.x, gy.x)) + 1e-5, calm, 1.) * lampTint(cold, warm) * keep + vec3(.80) * lamp * lamp * mix(.35, 1.5, uFade) + vec3(.95) * lamp * smoothstep(2.5, 9., px) * mix(.35, 1., uFade);
  col = mix(col, vec3(.004), car) + vec3(beam) * uLights;
  gl_FragColor = vec4(col * far * edge_, uLines * mix(.3, 1., calm));
}`

const TANK_VERTEX = /* glsl */ `
attribute vec4 aT; attribute vec2 aUse; varying vec3 vP; varying vec2 vW; flat varying vec3 vN; flat varying vec4 vI; flat varying float vKind, vWake, vSeed; uniform vec3 uCam;
void main(){ vec3 at = aT.xyz; vSeed = fract(aT.w * 7.7); float s = .8 + .5 * vSeed; vP = position * s + at; vN = normal; vW = aUse; vI = vec4(1e3, 1e4, 5., 1e3); vKind = normal.y > .3 ? 0. : 1.; vWake = 0.;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(distance(uCam, at) > 1300. ? at : vP, 1.); }`

// ---------------------------------------------------------------- landmarks the map file leaves out, in metres along the grid (x east, z downtown) round `at`

const rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
const ngon = (n, r, x = 0, z = 0) => Array.from({ length: n }, (_, i) => [x + r * Math.cos((i / n) * TAU), z + r * Math.sin((i / n) * TAU)])
const flip = (r) => r.map(([a, b]) => [a, -b])
const LANDMARKS = [
  [[-731.2, 1616.7], (k) => { // Empire State Building
    k.prism(rect(-64.8, 64.8, -29.8, 29.8), 0, 24, STONE)
    for (const [x, zn, zs, y0, y1] of [[47, -18.2, 23.1, 24, 79], [35.5, -22.6, 27.9, 24, 94], [34, -11.9, 16.5, 94, 113], [27.9, -18.2, 23.2, 94, 268], [25.9, -16.1, 21.2, 268, 302], [22.5, -11.8, 17, 302, 314], [20.8, -10.8, 15.8, 314, 320], [18, -7.5, 12.6, 320, 327]]) k.prism(rect(-x, x, zn, zs), y0, y1, y0 > 260 ? FLOOD : PIERS, 0.21)
    k.prism(rect(-9, 9, -5, 10), 327, 334, FLOOD); k.loft(ngon(8, 7.2, 0.4, 2.5), 334, ngon(8, 5.6, 0.4, 2.5), 362, FLOOD); k.loft(ngon(8, 5.6, 0.4, 2.5), 362, ngon(8, 1.8, 0.4, 2.5), 384, FLOOD); k.loft(ngon(5, 1.8, 0.4, 2.5), 384, ngon(5, 0.7, 0.4, 2.5), 443, FLOOD)
  }],
  [[138.4, 1263.9], (k) => { // Chrysler Building
    const b = (x0, x1, v0, v1) => rect(x0, x1, -v1, -v0)
    k.prism([[-29.1, 32.6], [-29.1, -30.1], [34.8, -30.2], [34.7, -21.5], [26.6, 7.1], [22.7, 32.8]], 0, 15, STONE)
    for (const [r, y0, y1] of [[b(-29.1, 23.4, -32.6, -14), 15, 52], [b(-29.1, 34.5, 11.6, 30.1), 15, 52], [b(-23.4, 24, -26.4, -14), 52, 70], [b(-23.4, 28.8, 11.6, 24.2), 52, 70], [b(-20.6, 25, -23.8, 21.6), 70, 92], [b(-11.3, 17.4, -18.1, 16.9), 15, 185]]) k.prism(r, y0, y1, PIERS, 0.4)
    k.prism(b(-8.5, 14.6, -15, 14), 185, 203, FLOOD, 0.4); k.shift(3.05, 0.6)
    // seven arches on each side, one behind the other, with lit triangles in them
    const T = [[14.4, 17.2, 11.9, 200, 219.5], [12.9, 14.8, 11.1, 205, 229], [11.3, 12.5, 9.9, 211.5, 238], [9.6, 10.3, 8.5, 219, 246.5], [7.9, 8.2, 7, 227.5, 254.5], [6.2, 6.4, 5.5, 236.5, 262], [4.6, 4.6, 4, 246, 269]]
    const curve = (t, a, f = 1) => [t[2] * f * Math.cos(a), t[3] + (t[4] - t[3]) * f * Math.max(0, Math.sin(a)) ** 1.22]
    T.forEach((t, i) => { for (let s = 0; s < 4; s++) { const D = (s % 2 ? t[0] : t[1]) * 0.86, arc = []; for (let j = 0; j <= 10; j++) arc.push(curve(t, (j / 10) * Math.PI))
      const put = (x, y, d) => (s === 0 ? [x, y, d] : s === 1 ? [d, y, -x] : s === 2 ? [-x, y, -d] : [-d, y, x]), foot = i ? T[i - 1][3] - 2 : 199
      k.face([[t[2], foot], ...arc, [-t[2], foot]].map(([x, y]) => put(x, y, D)), 0)
      for (let j = 0; j < 10; j++) k.quad(put(...arc[j], D), put(...arc[j], -1), put(...arc[j + 1], -1), put(...arc[j + 1], D), 0)
      const n = [7, 7, 7, 5, 5, 5, 3][i]; for (let j = 0; j < n; j++) { const a = Math.PI * (0.14 + (0.72 * (j + 0.5)) / n), p = curve(t, a, 0.97), q0 = curve(t, a - 0.12, i ? 0.8 : 0.72), q1 = curve(t, a + 0.12, i ? 0.8 : 0.72); k.face([put(...p, D + 0.12), put(...q1, D + 0.12), put(...q0, D + 0.12)], 2) } } })
    k.loft(ngon(6, 3.4), 262, ngon(6, 1.9), 279, FLOOD); k.loft(ngon(5, 1.9), 279, ngon(5, 0.45), 319, FLOOD)
  }],
  [[-130.2, 1113.4], (k) => { // One Vanderbilt
    k.prism(rect(-32.5, 29.1, -30, 30.5), 0, 40, GLASS)
    const L = (a, y0, t, y1, style = GLASS) => k.loft(rect(...a), y0, rect(...t), y1, style, 0.6)
    L([-30, 29.1, -20, 30.6], 40, [-17.6, 12.6, -15.6, 18], [306, 318, 324, 314]); L([0.9, 32.7, -24.8, 21], 40, [2, 22.4, -17.5, 15.2], [326, 332, 342, 336]); L([-18.5, 23.3, -27.3, 10], 40, [-12, 6.6, -21, 8.1], [344, 352, 362, 356]); L([-4.2, 14.2, -14.2, 4.4], 320, [-2.2, 12.4, -12.7, 2], [386, 392, 401, 396], FLOOD)
    k.loft(ngon(5, 1.5, 7.5, -8.5), 388, ngon(5, 0.5, 7.5, -8.5), 427, FLOOD)
  }],
  [[434.8, 144.8], (k) => { k.prism(rect(-19, 19, -21.7, 21.7), 0, 30, STONE); k.prism(rect(-9.6, 19, -6.6, 21.6), 30, 414, SQUARES, 0.52); k.prism(rect(-9.6, 19, -6.6, 21.6), 414, 425.5, FLOOD, 0.52) }], // 432 Park Avenue
  [[-338.1, -379.6], (k) => { // Central Park Tower
    const P = (x0, x1, v0, v1, y0, y1, style = GLASS) => k.prism(rect(x0, x1, -v1, -v0), y0, y1, style, 0.33)
    P(-31.2, 28.4, -31.8, 24.2, 0, 44); P(-13.1, 6, 9.3, 21.3, 44, 163); P(6, 28.4, -16.7, 21.4, 44, 440); P(6, 28.4, -3.3, 16.7, 440, 455); P(28.4, 37, -7.4, 18.8, 89, 433); P(8, 27, -5, 14.5, 455, 466, FLOOD); P(15.8, 22.2, -0.7, 10.5, 466, 472, FLOOD)
  }],
  [[-44.9, -205.9], (k) => { k.prism(rect(-9.9, 8.4, -20.1, 22.6), 0, 30, STONE); const V = [-4.9, -3.1, -1.4, 0.3, 2, 3.7, 5.4, 7.1, 8.8, 10.6, 12.3, 14, 15.7, 20.1]; [200, 248, 283, 308, 328, 343, 358, 373, 383, 393, 405, 417, 435].forEach((h, i) => k.prism(rect(-9.8, 8.35, -V[i + 1], -V[i]), 0, h, PIERS, 0.7)) }], // Steinway Tower
  [[-1992, 1005.4], (k) => { // 30 Hudson Yards
    k.prism(rect(-55, 55, -28, 28.5), 0, 130, GLASS); k.loft(flip([[-56.7, -15], [10.6, -15.1], [10.6, 27.2], [-55.5, 27.6]]), 130, flip([[-56.7, -13.4], [-19, -13.6], [-17.3, 27.3], [-55.5, 27.6]]), [395, 370, 366, 391], GLASS, 0.2); k.loft(flip([[-50, -29.2], [17.4, -28.9], [17.7, 20], [-50, 20.2]]), 130, flip([[-50, -29.2], [-0.4, -29], [-0.4, 20.1], [-50, 20.2]]), [310, 296, 300, 310], GLASS, 0.2)
    k.prism(flip([[-46.7, -19.5], [10.1, -19.4], [-7.2, 9.9], [-10.9, 16.1]]), 335, 339, NONE)
  }],
  [[29.3, 1053.5], (k) => { const S = [[-45.5, 26.4], [-45.4, -1.4], [-18.8, -9], [23.1, -9], [45.5, -2.2], [45.5, 27.1], [21.6, 33.2], [-19, 33.3]]; k.prism(rect(-45, 45, -55, 57), 0, 38, BANDS); for (const [a, b] of [[38, 98], [105, 190], [197, 246]]) k.prism(S, a, b, PIERS, 0.62); k.prism(S.map(([x, z]) => [x * 0.96, 12 + (z - 12) * 0.92]), 98, 105, NONE); k.prism(S.map(([x, z]) => [x * 0.96, 12 + (z - 12) * 0.92]), 190, 197, NONE) }], // MetLife
  [[596.5, 517.4], (k) => { // Citigroup Center, on its four legs
    k.prism(rect(-2, 58, -30, 0), 0, 26, BANDS); k.prism(rect(-2, 29.8, 0, 32), 0, 26, BANDS); for (const r of [rect(-30.3, -21.9, -18, -9.2), rect(-30.3, -21.9, 22.9, 31.6), rect(-50.6, -42.4, 2, 10.6), rect(-9.7, -1.6, 2.4, 11.2)]) k.prism(r, 0, 35, NONE)
    k.prism(rect(-50.7, -1.5, -18.2, 31.6), 35, 237, BANDS, 0.45); k.loft(rect(-50.7, -1.5, -18.2, 31.6), 237, rect(-50.7, -1.5, -18.2, 31.6), [279, 279, 237.2, 237.2], BANDS, 0.45)
  }],
  [[-559.3, -395.8], (k) => { k.prism(rect(-29.4, 30, -30, 30.5), 0, 28, STONE); k.prism(rect(-27.6, 23.7, -19.9, 19.7), 28, 182, GLASS, 0.8) }], // Hearst Tower
  [[-651.6, 826.5], (k) => { // Bank of America Tower
    k.prism(rect(-65.3, 65.4, -30.6, 30.6), 0, 28, GLASS); k.loft(flip([[-11.6, -24.1], [58.4, -24.3], [58.6, 2.8], [-11.4, 3.4]]), 28, flip([[1.1, -12.5], [44.7, -24.1], [58.3, 1.8], [2.7, 2.8]]), [258, 264, 285, 272], GLASS, 0.9); k.loft(flip([[-7.4, 3], [63.5, 2.2], [64, 27.2], [-6.9, 28.2]]), 28, flip([[-7.2, 3.6], [54.4, 2.9], [51.6, 17.3], [4.8, 26.3]]), [256, 246, 239, 250], GLASS, 0.9)
    k.loft(ngon(5, 2.4, 27.1, 6), 240, ngon(5, 0.6, 27.1, 6), 366, FLOOD)
  }],
  [[-136.8, 475.3], (k) => { // Rockefeller Center: 30 Rock's steps, the two garden buildings, Radio City, and the tree
    k.prism(rect(-181.3, -118, -24.8, 23.2), 0, 70, PIERS, 0.3); k.prism(rect(-118, -20, -24.8, 23.4), 0, 40, PIERS, 0.3)
    for (const [x0, x1, z, y0, y1] of [[-118.8, -18.5, 9.6, 0, 125], [-101.3, -27.8, 15.6, 0, 125], [-118.8, -21, 9.6, 125, 190], [-101.3, -33.6, 15.6, 125, 175], [-101.3, -40.6, 15.6, 175, 220], [-118.8, -23.2, 9.6, 190, 235], [-101.3, -48.8, 15.6, 220, 245], [-98.3, -27.8, 9.4, 235, 260]]) k.prism(rect(x0, x1, -z, z), y0, y1, PIERS, 0.3)
    k.prism(rect(-159, -88, -146, -83), 0, 33, STONE); k.prism(rect(38, 97, -31, -9), 0, 35, STONE, 0.5, true); k.prism(rect(38, 97, 9, 31), 0, 35, STONE, 0.5, true); k.stamp(rect(42, 93, -29, -17), 35); k.stamp(rect(42, 93, 17, 29), 35)
    k.tree(-2, -0.5, 22)
  }],
  [[80, 503], (k) => { // St Patrick's Cathedral
    k.prism(rect(-49, 36, -12, 12), 0, 24, SMALL); k.prism(rect(2, 18, -24, 24), 0, 24, SMALL); k.gable(-49, 36, -12, 12, 24, 36); for (const z of [-15, 15]) { k.prism(rect(-57, -49, z - 4.4, z + 4.4), 0, 46, SMALL); k.loft(ngon(8, 4.6, -53, z), 46, ngon(8, 0.2, -53, z), 100.5, NONE) }
  }],
]
// The rest as plain outlines: height, then x, z corners in world metres.
const BLOCKS = [
  [55, -9.9, 513, -37.1, 562.9, -36.3, 566.3, 16.1, 594.9, 46.4, 541.1, -6.5, 512], // Saks
  [85, 246.9, -134.4, 237, -116.3, 212.9, -126.8, 163.2, -156.2, 190, -200, 212, -190, 250, -170], // the Plaza
  [42, 238.1, -80.1, 243.7, -90.1, 279.8, -69.9, 274.2, -59.9], [48, 250.1, -16.8, 216.6, -35.6, 238.1, -80.1, 274.2, -59.9],
  [55, -210.9, -237.2, -240.5, -184.1, -281, -205.9, -251, -259.6], // Carnegie Hall
  [51, -930.1, 1367.9, -951, 1426.7, -1129.3, 1327.1, -1104.6, 1279.6, -1089.4, 1288.6, -1085.9, 1282.6], // Macy's
  [28, -380.7, 1056, -435.5, 1155, -505.2, 1116.3, -450.2, 1017.6], // the library
  [40, -99.7, 1160.9, -49.6, 1075.5, 53.9, 1133.1, 3.9, 1223.6], // Grand Central
  [86, -1086.3, 2453.4, -1056.1, 2411.7, -1063.8, 2469.8], [61, -731.6, 1919.3, -693.1, 1872.7, -746.9, 1843.1, -776.2, 1896.4], [68, -183, -1009, -209.6, -1026.5, -194, -1059.9, -164, -1042.9],
]
// Broadway cuts across the grid. South of the park the map calls it all sorts of small street, so it gets its avenue lamps by hand.
const BROADWAY = [[-438, -1076], [-427, -628], [-402, -478], [-421, -310], [-455, -158], [-514, -5], [-582, 137], [-644, 272], [-694, 429], [-736, 606], [-781, 741], [-826, 928], [-860, 1078], [-887, 1186], [-930, 1552], [-968, 1800], [-1008, 2082], [-1023, 2267], [-1056, 2536]]
const BRIDGE = { at: [1508, 457], ux: 0.86875, uz: 0.49524, towers: [1.5, 362, 553, 854] } // Queensboro Bridge

// ---------------------------------------------------------------- building it

/** Whole numbers that keep coming, without a new array each time. */
class Pile { constructor(T, n) { this.a = new T(n); this.n = 0 } room(k) { if (this.n + k > this.a.length) { const b = new this.a.constructor(Math.max(this.a.length * 2, this.n + k)); b.set(this.a.subarray(0, this.n)); this.a = b } } get done() { return this.a.slice(0, this.n) } }

class Tile {
  constructor(x, z) { this.x = x; this.z = z; this.wall = new Pile(Int16Array, 8192); this.p = new Pile(Int16Array, 4096); this.n = new Pile(Int8Array, 4096); this.w = new Pile(Int16Array, 4096); this.i = new Pile(Uint32Array, 4096); this.top = 0 }
  addWall(ax, az, bx, bz, y0, y1, code) {
    const q = this.wall; q.room(8); const a = q.a; let n = q.n
    a[n++] = Math.round((ax - this.x) * 10); a[n++] = Math.round((az - this.z) * 10); a[n++] = Math.round((bx - this.x) * 10); a[n++] = Math.round((bz - this.z) * 10); a[n++] = Math.round(y0 * 10); a[n++] = Math.round(y1 * 10); a[n++] = code; a[n++] = 0
    q.n = n; if (y1 > this.top) this.top = y1
  }
  vert(x, y, z, nx, ny, nz, code, kind, u = 0, L = 0, top = 0, bottom = 0) {
    const { p, n, w } = this; p.room(4); n.room(4); w.room(4); const i = p.n
    p.a[i] = Math.round((x - this.x) * 10); p.a[i + 1] = Math.round(y * 10); p.a[i + 2] = Math.round((z - this.z) * 10); p.a[i + 3] = code
    n.a[i] = nx * 127; n.a[i + 1] = ny * 127; n.a[i + 2] = nz * 127; n.a[i + 3] = kind; w.a[i] = Math.round(u * 10); w.a[i + 1] = Math.round(L * 10); w.a[i + 2] = Math.round(top * 10); w.a[i + 3] = Math.round(bottom * 10)
    p.n = n.n = w.n = i + 4; if (y > this.top) this.top = y; return i / 4
  }
  tri(a, b, c) { const q = this.i; q.room(3); q.a[q.n++] = a; q.a[q.n++] = b; q.a[q.n++] = c }
}

/** Unpacks the city. Works in small bites; `pause` is called between them. */
async function unpack(pause) {
  const own = await file('city'), text = own ? '' : window.CITY, part = 1 << 16, bytes = own ? new Uint8Array(own) : new Uint8Array(Math.floor((text.length * 3) / 4)); let at = own ? bytes.length : 0
  for (let i = 0; i < text.length; i += part) { const s = atob(text.slice(i, i + part)); for (let k = 0; k < s.length; k++) bytes[at++] = s.charCodeAt(k); await pause() }
  const buf = await new Response(new Blob([bytes.subarray(0, at)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), T = { Uint8Array, Uint16Array, Int16Array }
  return Object.fromEntries(Object.entries(head).map(([k, [t, off, len]]) => [k, new T[t](buf, 4 + n + off, len)]))
}

/**
 * The real Manhattan, about 22nd to 87th St. `slice`: how many milliseconds to work before letting the page breathe (default 8), or a function to wait for instead.
 * Resolves to { group, heightAt(x, z), set({ you, power, fade, lights, dt }), globe(), places, warm(renderer, camera) }.
 */
export async function makeCity({ slice = 8 } = {}) {
  let t0 = performance.now(); const budget = typeof slice === 'number' ? Math.max(1, slice * 0.6) : 5, rest = typeof slice === 'function' ? slice : macrotask
  const began = t0, spent = { longest: 0, busy: 0 }
  const pause = async (force) => { const used = performance.now() - t0; if (!force && used < budget) return; spent.longest = Math.max(spent.longest, used); spent.busy += used; await rest(); t0 = performance.now() }
  const d = await unpack(pause); t0 = performance.now() // unzipping happens on another thread, so that wait is nobody's work

  const heights = new Uint16Array(GRID * GRID), tiles = new Map()
  const tileAt = (x, z) => { const i = Math.floor(x / TILE), j = Math.floor(z / TILE), k = i * 1000 + j; let t = tiles.get(k); if (!t) tiles.set(k, (t = new Tile((i + 0.5) * TILE, (j + 0.5) * TILE))); return t }
  const stamp = (r, h) => { // r: flat [x, z, x, z ...]
    let lo = Infinity, hi = -Infinity; const v = Math.round(h * 10), n = r.length; for (let i = 1; i < n; i += 2) { if (r[i] < lo) lo = r[i]; if (r[i] > hi) hi = r[i] }
    for (let j = Math.max(0, Math.floor((lo + HALF) / CELL)); j <= Math.min(GRID - 1, Math.floor((hi + HALF) / CELL)); j++) {
      const z = Math.min(hi - 0.01, Math.max(lo + 0.01, (j + 0.5) * CELL - HALF)), xs = []
      for (let i = 0, k = n - 2; i < n; k = i, i += 2) if (r[i + 1] > z !== r[k + 1] > z) xs.push(((r[k] - r[i]) * (z - r[i + 1])) / (r[k + 1] - r[i + 1]) + r[i])
      xs.sort((a, b) => a - b)
      for (let s = 0; s + 1 < xs.length; s += 2) for (let i = Math.max(0, Math.floor((xs[s] + HALF) / CELL)); i <= Math.min(GRID - 1, Math.floor((xs[s + 1] + HALF) / CELL)); i++) { const c = j * GRID + i; if (heights[c] < v) heights[c] = v }
    }
  }
  const heightAt = (x, z) => { const i = Math.floor((x + HALF) / CELL), j = Math.floor((z + HALF) / CELL); return i < 0 || j < 0 || i >= GRID || j >= GRID ? 0 : heights[j * GRID + i] / 10 }

  // ---- the buildings on the map
  const V2 = Array.from({ length: 600 }, () => new THREE.Vector2()), tanks = [], onBridge = (x, z) => { const s = (x - BRIDGE.at[0]) * BRIDGE.ux + (z - BRIDGE.at[1]) * BRIDGE.uz, t = -(x - BRIDGE.at[0]) * BRIDGE.uz + (z - BRIDGE.at[1]) * BRIDGE.ux; return [s, t] }
  const roof = (T, rings, y, code) => { // rings: flat arrays, the first round the outside
    const r = rings[0], first = T.p.n / 4; for (const q of rings) for (let i = 0; i < q.length; i += 2) T.vert(q[i], y, q[i + 1], 0, 1, 0, code, 0)
    if (rings.length === 1 && r.length === 6) return T.tri(first, first + 2, first + 1)
    if (rings.length === 1 && r.length === 8) { // most roofs: four corners, cut across so that neither half turns over
      const turn = (a, b, c) => (r[b] - r[a]) * (r[c + 1] - r[a + 1]) - (r[b + 1] - r[a + 1]) * (r[c] - r[a])
      if (turn(0, 2, 4) > 0 && turn(0, 4, 6) > 0) { T.tri(first, first + 2, first + 1); T.tri(first, first + 3, first + 2); return }
      if (turn(2, 4, 6) > 0 && turn(2, 6, 0) > 0) { T.tri(first + 1, first + 3, first + 2); T.tri(first + 1, first, first + 3); return }
    }
    let at = 0; const take = (q) => { const o = []; for (let i = 0; i < q.length; i += 2) o.push(V2[at++].set(q[i], q[i + 1])); return o }, all = rings.flat(), n = all.length / 2; while (V2.length < n) V2.push(new THREE.Vector2())
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(take(r), rings.slice(1).map(take))) (all[b * 2] - all[a * 2]) * (all[c * 2 + 1] - all[a * 2 + 1]) - (all[b * 2 + 1] - all[a * 2 + 1]) * (all[c * 2] - all[a * 2]) > 0 ? T.tri(first + a, first + c, first + b) : T.tri(first + a, first + b, first + c)
  }
  for (let b = 0, r = 0, p = 0, e = 0; b < d.h.length; b++) {
    if (!(b & 15)) await pause()
    const rings = [], e0 = e; let cx = 0, cz = 0, near = Infinity
    for (let k = 0; k < d.nRings[b]; k++) { const len = d.ringLen[r++], q = new Array(len * 2); let x = 0, z = 0; for (let i = 0; i < len; i++, p++) { x = ((x + d.pts[p * 2] + 32768) & 65535) - 32768; z = ((z + d.pts[p * 2 + 1] + 32768) & 65535) - 32768; q[i * 2] = x / 10; q[i * 2 + 1] = z / 10; if (!k) { cx += x / 10 / len; cz += z / 10 / len; near = Math.min(near, Math.hypot(x / 10 - START.x, z / 10 - START.z)) } } rings.push(q); e += len }
    let top = d.h[b] / 10, rh = d.roofH[b] / 10, shape = d.shape[b]; const min = d.min[b] / 10, outer = rings[0]
    // Nothing right outside the window, and nothing tall between it and the skyline.
    if (near < 45) continue
    if (cx < START.x && near < 760) { const west = START.x - cx, side = Math.abs(cz - START.z); if (side < west * 0.8 + 30) { const most = START.y + near * 0.034 - (near < 200 ? 25 : 0); if (min > most - 8) continue; if (top > most) { top = most; rh = 0; shape = 0 } } }
    if (top === 110) { const [s, t] = onBridge(cx, cz); if (Math.abs(t) < 5 && s > -20 && s < 900) continue }
    const T = tileAt(cx, cz), rand = rnd(b + 1), code = Math.floor(rand * 999), pick = rnd(b + 0.5)
    const style = top > 85 ? (pick < 0.36 ? BANDS : pick < 0.7 ? PIERS : GLASS) : top > 34 ? (pick < 0.62 ? STONE : pick < 0.8 ? BANDS : PIERS) : pick < 0.5 ? STONE : SMALL, mark = style * 1000 + code
    if (shape === 3) { shape = 0; rh = 0 }
    const wallTop = top - rh; stamp(outer, top); let k = e0
    for (const q of rings) for (let i = 0, n = q.length; i < n; i += 2, k++) { if (d.edge[k] === 1) continue; const j = (i + 2) % n, dx = q[j] - q[i], dz = q[j + 1] - q[i + 1]; const l = Math.hypot(dx, dz); if (l < 0.2) continue
      const back = d.edge[k] > 1 ? (0.2 + 0.5 * rand) / l : 0, bx = dz * back, bz = -dx * back; T.addWall(q[i] - bx, q[i + 1] - bz, q[j] - bx, q[j + 1] - bz, min, wallTop, mark) } // partly inside a neighbour: a hand's breadth back, so two walls never fight over one place
    if (d.drop[b] === 255) continue
    if (shape === 1 || (shape === 4 && outer.length !== 8)) for (let i = 0, n = outer.length; i < n; i += 2) {
      const j = (i + 2) % n, ax = outer[i], az = outer[i + 1], bx = outer[j], bz = outer[j + 1]; let nx = (bz - az) * rh, ny = -((bx - ax) * (cz - az) - (bz - az) * (cx - ax)), nz = -(bx - ax) * rh; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz } const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l
      T.tri(T.vert(ax, wallTop, az, nx, ny, nz, mark, 0), T.vert(cx, top, cz, nx, ny, nz, mark, 0), T.vert(bx, wallTop, bz, nx, ny, nz, mark, 0))
    } else if (shape === 4) { // a ridge along the longer way
      const long = Math.hypot(outer[2] - outer[0], outer[3] - outer[1]) > Math.hypot(outer[4] - outer[2], outer[5] - outer[3]) ? 0 : 2, P = (i) => { const o = (i * 2 + long) % 8; return [outer[o], outer[o + 1]] }, [A, B, C, D] = [P(0), P(1), P(2), P(3)], M = [(D[0] + A[0]) / 2, (D[1] + A[1]) / 2], N = [(B[0] + C[0]) / 2, (B[1] + C[1]) / 2]
      const slope = (a, b, r1, r0) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, wide = Math.hypot(r1[0] - b[0], r1[1] - b[1]) || 1, s = Math.hypot(wide, rh), nx = (((b[1] - a[1]) / l) * rh) / s, nz = ((-(b[0] - a[0]) / l) * rh) / s, ny = wide / s, v = [[...a, wallTop], [...b, wallTop], [...r1, top], [...r0, top]].map(([x, z, y]) => T.vert(x, y, z, nx, ny, nz, mark, 0)); T.tri(v[0], v[2], v[1]); T.tri(v[0], v[3], v[2]) }
      const end = (a, b, m) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; T.tri(T.vert(a[0], wallTop, a[1], nx, 0, nz, mark, 0), T.vert(m[0], top, m[1], nx, 0, nz, mark, 0), T.vert(b[0], wallTop, b[1], nx, 0, nz, mark, 0)) }
      slope(A, B, N, M); slope(C, D, M, N); end(B, C, N); end(D, A, M)
    } else if (shape === 2) {
      let last; for (let s = 0; s <= 4; s++) { const a = (s / 4) * Math.PI * 0.5, c = Math.cos(a), y = Math.sin(a), row = []; for (let i = 0; i < outer.length; i += 2) { const x = outer[i] - cx, z = outer[i + 1] - cz, l = Math.hypot(x, z) || 1; row.push(T.vert(cx + x * c, wallTop + rh * y, cz + z * c, (x / l) * c, y, (z / l) * c, mark, 0)) } if (last) row.forEach((v, i) => { const j = (i + 1) % row.length; T.tri(last[i], v, last[j]); T.tri(last[j], v, row[j]) }); last = row }
    } else {
      roof(T, rings, wallTop - d.drop[b] / 10, mark)
      // What stands on New York's roofs: stair heads, and wooden water tanks on legs.
      let area = 0; for (let i = 0, j = outer.length - 2; i < outer.length; j = i, i += 2) area += (outer[j] * outer[i + 1] - outer[i] * outer[j + 1]) / 2
      if (area > 110 && top > 13 && top < 150 && min < 1) { let l = 0, ux = 1, uz = 0; for (let i = 0; i < outer.length; i += 2) { const j = (i + 2) % outer.length, x = outer[j] - outer[i], z = outer[j + 1] - outer[i + 1], q = Math.hypot(x, z); if (q > l) { l = q; ux = x / q; uz = z / q } }
        const s = Math.min(9, Math.sqrt(area) * 0.24), at = (a, c) => [cx + ux * a - uz * c, cz + uz * a + ux * c], w = s * (0.45 + 0.3 * pick), box = [at(-s / 2, -w / 2), at(s / 2, -w / 2), at(s / 2, w / 2), at(-s / 2, w / 2)], y = wallTop - 0.4, h = 2.8 + 2.2 * rand
        for (let i = 0; i < 4; i++) T.addWall(...box[i], ...box[(i + 1) % 4], y, y + h, NONE * 1000 + code); roof(T, [box.flat()], y + h, mark)
        if (rand < 0.42 && top > 20 && area > 170) tanks.push(...at(s * 0.5 + 4, (pick - 0.5) * 4), wallTop, b) }
    }
  }

  // ---- the towers the map file leaves out
  const mark = (style, seed) => style * 1000 + Math.floor(seed * 999), ccw = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a > 0 ? r : [...r].reverse() }
  const kit = (T, at) => { let ox = 0, oz = 0; const W = ([x, z]) => [at[0] + (x + ox) * GC - (z + oz) * GS, at[1] + (x + ox) * GS + (z + oz) * GC], W3 = ([x, y, z]) => { const q = W([x, z]); return [q[0], y, q[1]] }
    const k = {
      shift(x, z) { ox = x; oz = z },
      stamp(r, h) { stamp(r.map(W).flat(), h) },
      prism(r, y0, y1, style, seed = 0.5, free = false) { const q = ccw(r).map(W); q.forEach((a, i) => T.addWall(...a, ...q[(i + 1) % q.length], y0, y1, mark(style, seed))); roof(T, [q.flat()], y1 - 0.5, mark(style, seed)); if (!free) stamp(q.flat(), y1) },
      /** Walls that lean: from ring a at y0 to ring b at y1 (one height, or one for each corner). */
      loft(a, y0, b, y1, style, seed = 0.5) {
        const n = a.length, hy = Array.isArray(y1) ? y1 : a.map(() => y1), turned = ccw(a) !== a, A = (turned ? [...a].reverse() : a).map(W), B = (turned ? [...b].reverse() : b).map(W), H = turned ? [...hy].reverse() : hy, c = mark(style, seed)
        for (let i = 0; i < n; i++) { const j = (i + 1) % n, L = Math.hypot(A[j][0] - A[i][0], A[j][1] - A[i][1]), nx = (A[j][1] - A[i][1]) / (L || 1), nz = -(A[j][0] - A[i][0]) / (L || 1), top = Math.max(H[i], H[j]), v = [[A[i], y0, 0], [A[j], y0, L], [B[j], H[j], L], [B[i], H[i], 0]].map(([q, y, u]) => T.vert(q[0], y, q[1], nx, 0, nz, c, 1, u, L, top + 6, y0)); T.tri(v[0], v[2], v[1]); T.tri(v[0], v[3], v[2]) }
        k.face(B.map((q, i) => [q[0], H[i], q[1]]), 0, true); stamp(B.flat(), Math.max(...H)); stamp(A.flat(), (y0 + Math.max(...H)) / 2)
      },
      /** A flat polygon in space. */
      face(pts, kind, world = false, seed = 0.5) { const q = world ? pts : pts.map(W3), a = new THREE.Vector3(...q[0]), n = new THREE.Vector3(); for (let i = 1; i + 1 < q.length; i++) n.add(new THREE.Vector3(...q[i]).sub(a).cross(new THREE.Vector3(...q[i + 1]).sub(a))); n.normalize(); if (world && n.y < 0) { n.negate(); q.reverse() } const v = q.map((o) => T.vert(...o, n.x, n.y, n.z, mark(NONE, seed), kind)); for (let i = 1; i + 1 < v.length; i++) T.tri(v[0], v[i], v[i + 1]) },
      quad(a, b, c, e, kind) { k.face([a, b, c, e], kind) },
      gable(x0, x1, z0, z1, y0, y1) { const m = (z0 + z1) / 2; k.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, m], [x0, y1, m]], 0); k.face([[x1, y0, z0], [x0, y0, z0], [x0, y1, m], [x1, y1, m]], 0); k.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, m]], 0); k.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, m]], 0) },
      /** The Christmas tree: skirts of snow-covered branches with lights on them, and a star. */
      tree(x, z, h) { for (let i = 0; i < 7; i++) { const y = 2 + (i / 7) * (h - 4), r = 7.6 * (1 - i / 7.6); k.cone(x, z, y, r, y + (h - 2) / 4.6, r * 0.12, 14, i * 0.4) } const lamp = (a, r, y, s) => { const c = [x + Math.cos(a) * r, y, z + Math.sin(a) * r], t = [-Math.sin(a) * s, 0, Math.cos(a) * s]; k.face([[c[0] - t[0], y, c[2] - t[2]], [c[0], y + s, c[2]], [c[0] + t[0], y, c[2] + t[2]], [c[0], y - s, c[2]]], 2) }; for (let i = 0; i < 190; i++) { const f = (i + 0.5) / 190, step = Math.floor(f * 7), y = 2.4 + f * (h - 4.6); lamp(i * 2.4, 7.9 * (1 - f * 0.93) * (0.72 + 0.28 * (1 - (f * 7 - step))) + 0.3, y, 0.36) } for (let i = 0; i < 4; i++) lamp((i * TAU) / 4, 0.4, h + 0.6, 1.5) },
      cone(x, z, y0, r0, y1, r1, n, turn) { const from = T.p.n / 4; for (let i = 0; i < n; i++) { const a = turn + (i / n) * TAU, b = turn + ((i + 1) / n) * TAU, w = i % 2 ? 1 : 0.86, v = i % 2 ? 0.86 : 1; k.face([[x + Math.cos(b) * r0 * v, y0, z + Math.sin(b) * r0 * v], [x + Math.cos(a) * r0 * w, y0, z + Math.sin(a) * r0 * w], [x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1], [x + Math.cos(b) * r1, y1, z + Math.sin(b) * r1]], -1) } for (let i = from; i < T.p.n / 4; i++) T.w.a[i * 4] = T.p.a[i * 4 + 1] < y0 * 10 + 1 ? 10 : 0 },
    }; return k }
  for (const [at, build] of LANDMARKS) { build(kit(tileAt(...at), at)); await pause() }
  for (const [h, ...r] of BLOCKS) { const pts = []; for (let i = 0; i < r.length; i += 2) pts.push([r[i], r[i + 1]]); const q = ccw(pts), T = tileAt(...q[0]); q.forEach((a, i) => T.addWall(...a, ...q[(i + 1) % q.length], 0, h, mark(STONE, 0.4))); roof(T, [q.flat()], h - 0.6, mark(STONE, 0.4)); stamp(q.flat(), h) }

  // ---- Queensboro Bridge: four steel towers and the trusses between them
  { const { at, ux, uz, towers } = BRIDGE, P = (s, y, t) => [at[0] + ux * s - uz * t, y, at[1] + uz * s + ux * t]
    const beam = (a, b, w, h) => { const T = tileAt(a[0], a[2]), dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1, D = new THREE.Vector3(dx / l, dy / l, dz / l), side = Math.abs(D.y) > 0.95 ? new THREE.Vector3(ux, 0, uz) : new THREE.Vector3(-D.z, 0, D.x).normalize(), up = new THREE.Vector3().crossVectors(side, D).normalize(); if (up.y < 0) up.negate()
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]], C = c.map(([i, j]) => [side.x * w * i + up.x * h * j, side.y * w * i + up.y * h * j, side.z * w * i + up.z * h * j])
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, n = new THREE.Vector3(C[i][0] + C[j][0], C[i][1] + C[j][1], C[i][2] + C[j][2]).normalize(), v = [[a, C[i]], [a, C[j]], [b, C[j]], [b, C[i]]].map(([q, o]) => T.vert(q[0] + o[0], q[1] + o[1], q[2] + o[2], n.x, n.y, n.z, 5300, 0)), e1 = new THREE.Vector3(C[j][0] - C[i][0], C[j][1] - C[i][1], C[j][2] - C[i][2]), out = e1.cross(D).dot(n) > 0; out ? (T.tri(v[0], v[1], v[2]), T.tri(v[0], v[2], v[3])) : (T.tri(v[0], v[2], v[1]), T.tri(v[0], v[3], v[2])) } }
    const deck = (s) => 42 * ss(-420, -60, s) * (1 - ss(930, 1250, s)) + 1, chord = (s) => { let h = 14; for (const t of towers) h = Math.max(h, 52 * Math.exp(-Math.abs(s - t) / 78)); return deck(s) + 6 + h }
    for (let s = -400; s < 1240; s += 40) { beam(P(s, deck(s), 0), P(s + 40, deck(s + 40), 0), 14, 1.6); stamp([...[-14, 14].flatMap((t) => { const q = P(s, 0, t); return [q[0], q[2]] }), ...[14, -14].flatMap((t) => { const q = P(s + 40, 0, t); return [q[0], q[2]] })], deck(s) + 12) }
    for (const t of [-15, 15]) { for (let s = -140; s < 990; s += 18) { const e = s + 18; beam(P(s, chord(s), t), P(e, chord(e), t), 0.8, 0.8); beam(P(s, deck(s) + 7, t), P(e, deck(e) + 7, t), 0.5, 0.6); beam(P(s, deck(s), t), P(s, chord(s), t), 0.45, 0.45); (s + 140) % 36 ? beam(P(s, deck(s), t), P(e, chord(e), t), 0.4, 0.4) : beam(P(s, chord(s), t), P(e, deck(e), t), 0.4, 0.4) } await pause()
      for (const s of towers) { for (const o of [-6, 6]) beam(P(s + o, 0, t), P(s + o * 0.6, 100, t), 1.5, 1.5); beam(P(s, 98, t), P(s, 113, t), 1.4, 1.4); beam(P(s - 8, 1, t), P(s + 8, 1, t), 5, 24) } }
    for (const s of towers) for (const y of [60, 80, 97]) beam(P(s, y, -15), P(s, y, 15), 1.2, 1.6)
  }

  // ---- the ground: flat shapes painted one over another, streets as real strips so they stay sharp however close you are
  const G = new Pile(Int16Array, 700000), K = new Pile(Uint8Array, 700000), layers = Array.from({ length: 12 }, () => new Pile(Uint32Array, 8192))
  const dot = (x, z, u, v, kind, half, lamps, road = 0) => { G.room(4); K.room(4); const i = G.n; G.a[i] = Math.round(x * 10); G.a[i + 1] = Math.round(z * 10); G.a[i + 2] = Math.round(u * 10); G.a[i + 3] = Math.round(v * 10); K.a[i] = kind; K.a[i + 1] = Math.round(half * 4); K.a[i + 2] = lamps; K.a[i + 3] = road; G.n = K.n = i + 4; return i / 4 }
  const tri = (layer, a, b, c) => { const q = layers[layer]; q.room(3); q.a[q.n++] = a; q.a[q.n++] = b; q.a[q.n++] = c }
  { const c = dot(0, 0, 0, 0, 0, 0, 0); let last = 0; for (let i = 0; i <= 96; i++) { const a = (i / 96) * TAU, v = dot(Math.cos(a) * 2790, Math.sin(a) * 2790, 0, 0, 0, 0, 0); if (i) tri(0, c, v, last); last = v } }
  const strip = (r, half, kind, layer, lamps) => { // one road: a mitred ribbon
    const n = r.length / 2, ex = r[n * 2 - 2] - r[0], ez = r[n * 2 - 1] - r[1], el = Math.hypot(ex, ez) || 1, up = (-ex * GS + ez * GC) / el, over = (ex * GC + ez * GS) / el; let u = 0, pa = -1, pb = -1
    // Which way it runs along the grid (1 downtown, 3 uptown, 2 east, 4 west; 0 across it), so cars can cross from one piece of road to the next without a jump.
    const head = lamps < 40 || kind !== 6 ? 0 : up > 0.985 ? 1 : up < -0.985 ? 3 : over > 0.985 ? 2 : over < -0.985 ? 4 : 0, road = Math.round((head % 2 ? r[0] * GC + r[1] * GS : -r[0] * GS + r[1] * GC) / 40) & 255; kind += head * 16
    for (let i = 0; i < n; i++) {
      let x = r[i * 2], z = r[i * 2 + 1]; const ix = i ? x - r[i * 2 - 2] : 0, iz = i ? z - r[i * 2 - 1] : 0, ox = i < n - 1 ? r[i * 2 + 2] - x : 0, oz = i < n - 1 ? r[i * 2 + 3] - z : 0, il = Math.hypot(ix, iz), ol = Math.hypot(ox, oz)
      let tx = (il ? ix / il : 0) + (ol ? ox / ol : 0), tz = (il ? iz / il : 0) + (ol ? oz / ol : 0); const tl = Math.hypot(tx, tz); if (tl < 0.01) { tx = ix / (il || 1); tz = iz / (il || 1) } else { tx /= tl; tz /= tl }
      const cos = il ? (tx * ix + tz * iz) / il : 1, m = half / Math.max(0.6, cos); u += il; if (u > 3000) u -= 3000
      if (!i) { x -= tx * half * 0.4; z -= tz * half * 0.4 } else if (i === n - 1) { x += tx * half * 0.4; z += tz * half * 0.4 }
      const a = dot(x + tz * m, z - tx * m, u, half, kind, half, lamps, road), b = dot(x - tz * m, z + tx * m, u, -half, kind, half, lamps, road); if (i) { tri(layer, pa, pb, a); tri(layer, pb, b, a) } pa = a; pb = b
    }
  }
  const area = (rings, kind, layer) => { const at = [], put = (q) => { const o = []; for (let i = 0; i < q.length; i += 2) { o.push(new THREE.Vector2(q[i], q[i + 1])); at.push(dot(q[i], q[i + 1], 0, 0, kind, 0, 0)) } return o }, o = put(rings[0]), h = rings.slice(1).map(put); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(o, h)) { const A = at[a] * 4, B = at[b] * 4, C = at[c] * 4, g = G.a; (g[B] - g[A]) * (g[C + 1] - g[A + 1]) - (g[B + 1] - g[A + 1]) * (g[C] - g[A]) > 0 ? tri(layer, at[a], at[c], at[b]) : tri(layer, at[a], at[b], at[c]) } }
  const LAMPS = { 10: 60, 11: 100, 12: 100, 13: 62, 14: 42, 15: 40, 16: 8 }
  for (let i = 0, at = 0, held = null; i <= d.gKind.length; i++) {
    if (!(i & 31)) await pause()
    const kind = d.gKind[i], len = d.gLen[i] || 0, r = new Array(len * 2); let x = 0, z = 0
    for (let k = 0; k < len; k++, at++) { x = ((x + d.gPts[at * 2] + 32768) & 65535) - 32768; z = ((z + d.gPts[at * 2 + 1] + 32768) & 65535) - 32768; r[k * 2] = x / 10; r[k * 2 + 1] = z / 10 }
    if (held && !(kind >= 100)) { area(held.rings, held.kind, held.kind === 1 ? 1 : held.kind === 2 ? 2 : held.kind === 4 ? 3 : 4); held = null; await pause() }
    if (i === d.gKind.length) break
    if (kind >= 100) held?.rings.push(r); else if (kind < 10) held = { kind: kind === 0 ? 4 : kind, rings: [r] }
    else if (kind >= 20) strip(r, kind === 20 ? 1.7 : 4.5, 7, 7, 30)
    else { let on = 0; for (let k = 0; k < r.length; k += 2) { const [s, t] = onBridge(r[k], r[k + 1]); if (Math.abs(t) < 18 && s > -300 && s < 1010) on++ } if (on * 2 > len || on * 2 === r.length) continue // up on the bridge
      const half = d.gWidth[i] / 8; if (kind < 16) strip(r, half + 0.9, 5, 5, 0); strip(r, half, 6, kind === 16 ? 6 : kind < 13 ? 9 : 8, LAMPS[kind]) }
  }
  strip(BROADWAY.flat(), 6.4, 5, 10, 0); strip(BROADWAY.flat(), 5.6, 6, 11, 118)
  await pause(true)

  // ---- meshes
  const uniforms = () => ({ ...inkU, tNoise: { value: smooth() }, uYou: { value: new THREE.Vector3(0, 1e5, 0) }, uCam: { value: new THREE.Vector3() }, uKey: { value: KEY }, uPower: { value: 0 }, uFade: { value: 0 }, uLights: { value: 1 }, uReach: { value: 2600 }, uWarmR: { value: 85 }, uGain: { value: 1 }, uLines: { value: 1 }, uCoin: { value: 1 }, uTime: { value: 0 }, uWake: { value: new THREE.Vector4(0, 1e5, 0, 0) }, uTrail: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 1e5, 0, 0)) }, uChunk: { value: new THREE.Vector2() } })
  /** The shaders share one set of uniforms; `space` is the group whose metres they count in. */
  const materials = (space, u, climb) => {
    const eye = new THREE.Vector3(), inv = new THREE.Matrix4(), make = (v, f, o = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: v, fragmentShader: f, ...o })
    const before = (tile) => (_r, _s, camera, _g, m) => { eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv.copy(space.matrixWorld).invert()); u.uCam.value.copy(eye); u.uReach.value = climb ? 2500 + 3.4 * Math.max(0, eye.y - 120) : 1e6; if (tile) u.uChunk.value.set(tile.x, tile.z); m.uniformsNeedUpdate = true }
    const nothing = 'void main(){ gl_FragColor = vec4(0.); }'
    return { before, wall: make(WALL_VERTEX, WALL_FRAGMENT, { defines: { WALLS: 1 } }), solid: make(WALL_VERTEX, WALL_FRAGMENT), wallDepth: make(WALL_VERTEX, nothing, { defines: { WALLS: 1, DEPTH_ONLY: 1 }, colorWrite: false }), solidDepth: make(WALL_VERTEX, nothing, { defines: { DEPTH_ONLY: 1 }, colorWrite: false }), tank: make(TANK_VERTEX, WALL_FRAGMENT, { side: THREE.DoubleSide }), ground: make(FLAT_VERTEX, FLAT_FRAGMENT, { depthWrite: false }), floor: new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }) }
  }
  const quad = new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), geo = []
  for (const T of tiles.values()) {
    const tall = (T.top + 10) / 2, ball = new THREE.Sphere(new THREE.Vector3(0, tall, 0), Math.hypot(TILE * 0.5 + 60, TILE * 0.5 + 60, tall))
    if (T.wall.n) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(quad, 3)); g.setIndex([0, 2, 1, 0, 3, 2]); const b = new THREE.InstancedInterleavedBuffer(T.wall.done, 8); g.setAttribute('aA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('aB', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = T.wall.n / 8; g.boundingSphere = ball; geo.push([g, 'wall', T]) }
    if (T.i.n) { const g = new THREE.BufferGeometry(); g.setAttribute('aP', new THREE.BufferAttribute(T.p.done, 4)); g.setAttribute('position', g.attributes.aP); g.setAttribute('aN', new THREE.BufferAttribute(T.n.done, 4)); g.setAttribute('aW', new THREE.BufferAttribute(T.w.done, 4)); g.setIndex(new THREE.BufferAttribute(T.i.done, 1)); g.boundingSphere = ball; geo.push([g, 'solid', T]) }
    await pause()
  }
  const everywhere = new THREE.Sphere(new THREE.Vector3(), 3300)
  { const g = new THREE.BufferGeometry(); let n = 0, o = 0; for (const q of layers) n += q.n; const idx = new Uint32Array(n); for (const q of layers) { idx.set(q.a.subarray(0, q.n), o); o += q.n } g.setAttribute('aG', new THREE.BufferAttribute(G.done, 4)); g.setAttribute('position', g.attributes.aG); g.setAttribute('aK', new THREE.BufferAttribute(K.done, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = everywhere; geo.push([g, 'ground', null]) }
  await pause()
  { const p = [], n = [], u = [], N = 9, quad4 = (a, b, c, e, m, w0, w1) => { [a, b, c, a, c, e].forEach((q, i) => { p.push(...q); n.push(...m); u.push(i < 2 || i === 3 ? w0 : w1, q[1]) }) }
    for (let i = 0; i < N; i++) { const a = (i / N) * TAU, b = ((i + 1) / N) * TAU, m = (a + b) / 2, A = [Math.cos(a) * 2, Math.sin(a) * 2], B = [Math.cos(b) * 2, Math.sin(b) * 2], M = [Math.cos(m), 0, Math.sin(m)]; quad4([A[0], 3.4, A[1]], [A[0], 7.4, A[1]], [B[0], 7.4, B[1]], [B[0], 3.4, B[1]], M, 50 + a * 2, 50 + b * 2); p.push(A[0] * 1.12, 7.3, A[1] * 1.12, 0, 9.1, 0, B[0] * 1.12, 7.3, B[1] * 1.12); for (let k = 0; k < 3; k++) { n.push(M[0] * 0.6, 0.8, M[2] * 0.6); u.push(50, 8) } }
    for (const [x, z] of [[1.4, 1.4], [-1.4, 1.4], [1.4, -1.4], [-1.4, -1.4]]) for (const [dx, dz] of [[0.16, 0], [0, 0.16]]) quad4([x - dx, 0, z - dz], [x - dx, 3.4, z - dz], [x + dx, 3.4, z + dz], [x + dx, 0, z + dz], [dz * 6, 0, dx * 6], 50, 50.3)
    const g = new THREE.InstancedBufferGeometry(), t = new Float32Array(tanks.length); for (let i = 0; i < tanks.length; i += 4) { t[i] = tanks[i]; t[i + 1] = tanks[i + 2]; t[i + 2] = tanks[i + 1]; t[i + 3] = rnd(tanks[i + 3] + 7) } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aUse', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aT', new THREE.InstancedBufferAttribute(t, 4)); g.instanceCount = t.length / 4; g.boundingSphere = everywhere; geo.push([g, 'tank', null]) }
  const disc = new THREE.CircleGeometry(2790, 96).rotateX(-Math.PI / 2)

  const first = []
  const assemble = (space, u, climb) => {
    const M = materials(space, u, climb)
    for (const [g, what, T] of geo) { if (!climb && what === 'tank') continue; const m = new THREE.Mesh(g, M[what]); if (T) m.position.set(T.x, 0, T.z); m.updateMatrix(); m.matrixAutoUpdate = false; m.onBeforeRender = M.before(T); if (what === 'ground') m.renderOrder = 1; space.add(m)
      // Buildings hide each other a lot. Their depth goes in first, so that every pixel is inked only once.
      if (climb && T) { const o = new THREE.Mesh(g, M[what + 'Depth']); o.position.copy(m.position); o.matrix.copy(m.matrix); o.matrixAutoUpdate = false; o.onBeforeRender = m.onBeforeRender; o.renderOrder = -1; space.add(o); first.push(o) } }
    const floor = new THREE.Mesh(disc, M.floor); floor.renderOrder = 2; space.add(floor); return M
  }
  const group = new THREE.Group(), u = uniforms(); group.name = 'city'; assemble(group, u, true)

  // A faint light in the sky just over the roofs. It is added on top of whatever is behind it.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, uniforms: { ...inkU, uA: { value: 1 } }, vertexShader: 'varying vec3 v; void main(){ v = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }', fragmentShader: /* glsl */ `varying vec3 v; uniform float uA; ${INK_GLSL}
void main(){ vec3 d = normalize(v); float a = atan(d.z, d.x), w = (n3(vec3(cos(a) * 5., d.y * 26., sin(a) * 5.)) - .5) * .035, y = max(d.y + w, 0.), g = exp(-y / .055) * smoothstep(-.16, .02, d.y);
  float px = fwidth(d.y) * 140., s = inkLine(d.y * 140. + w * 90., .55 * g, px); gl_FragColor = vec4(vec3(.024 * g + .007 * s * g) * uA, 1.); }` })); sky.renderOrder = -10; sky.frustumCulled = false; sky.onBeforeRender = (_r, _s, camera) => { sky.material.uniforms.uA.value = (1 - 0.95 * u.uFade.value) * (1 - ss(250, 2200, camera.matrixWorld.elements[13])); sky.material.uniformsNeedUpdate = true }
  group.add(sky)

  // ---- the visitor
  const trail = u.uTrail.value; let clock = 0, fresh = true
  /** `dt` is only for how long woken windows stay awake; without it the real time since the last call is used. */
  const set = ({ you, power, fade, lights, dt } = {}) => {
    const now = performance.now(), step = dt ?? Math.min(0.1, (now - clock) / 1000); clock = now; u.uTime.value = (u.uTime.value + step) % 7200
    if (power !== undefined) u.uPower.value = power; if (fade !== undefined) u.uFade.value = fade; if (lights !== undefined) u.uLights.value = lights
    if (you) { u.uYou.value.copy(you); const low = you.y < 2600; if (first.length && first[0].visible !== low) for (const o of first) o.visible = low // from high up little is hidden
      const w = clamp(u.uPower.value), jump = Math.hypot(trail[0].x - you.x, trail[0].y - you.y, trail[0].z - you.z)
      if (fresh || jump > 400) { for (const q of trail) q.set(you.x, you.y, you.z, w); fresh = false }
      else { const fall = Math.exp(-step / 2.2); for (let i = 1; i < 8; i++) trail[i].w *= fall; if (Math.hypot(trail[1].x - you.x, trail[1].y - you.y, trail[1].z - you.z) > 34) { trail.unshift(trail.pop()); trail[0].copy(trail[1]) } trail[0].set(you.x, you.y, you.z, w) }
      const q = u.uWake.value; q.set(0, 0, 0, 0); let n = 0; for (const p of trail) if (p.w > 0.05) { q.x += p.x; q.y += p.y; q.z += p.z; n++ } if (n) { q.x /= n; q.y /= n; q.z /= n; let far = 0; for (const p of trail) if (p.w > 0.05) far = Math.max(far, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)); q.w = far + u.uWarmR.value } else q.y = 1e6 }
  }

  // ---- the same city in a snow globe
  const globe = () => {
    const G2 = new THREE.Group(), small = new THREE.Group(), v = uniforms(), s = 2.6 / EDGE; small.scale.set(s, s * 1.35, s); small.position.y = 0; G2.name = 'globe'; assemble(small, v, false); v.uWarmR.value = 900; v.uGain.value = 1.8; v.uLights.value = 1.5; v.uLines.value = 0.5; v.uCoin.value = 0
    const R = 3.02, sink = 1.42, wood = inkMaterial({ tone: 0.55, dir: [0, 1, 0] }), pale = inkMaterial({ tone: 0.95, dir: [0, 1, 0] })
    const lathe = (pts, m) => { const o = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 160), m); G2.add(o); return o }
    lathe([[2.62, -0.012], [2.74, -0.05], [2.78, -0.14], [2.86, -0.2]], pale); lathe([[0, -1.28], [3.25, -1.28], [3.3, -1.18], [3.24, -1.08], [3.08, -1.02], [3.0, -0.86], [2.92, -0.5], [2.96, -0.36], [3.06, -0.3], [3.06, -0.2], [2.94, -0.14], [2.8, -0.14]], wood)
    const glass = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64, 0, TAU, 0, Math.acos(-sink / R)), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: inkU, vertexShader: 'varying vec3 vO, vN, vV; void main(){ vO = position; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: /* glsl */ `varying vec3 vO, vN, vV; ${INK_GLSL}
void main(){ vec3 n = normalize(vN); float f = 1. - abs(dot(n, normalize(vV))), rim = smoothstep(.82, .97, f), r = length(n.xy), t = atan(n.y, n.x), arc = 0.; if (n.z > 0.) { float e = .012; arc = smoothstep(.80 - e, .80, r) * smoothstep(.865 + e, .865, r) * smoothstep(2.05, 2.09, t) * smoothstep(2.78, 2.74, t) + smoothstep(.80 - e, .80, r) * smoothstep(.865 + e, .865, r) * smoothstep(2.90, 2.93, t) * smoothstep(3.05, 3.02, t) + smoothstep(.86 - e, .86, r) * smoothstep(.885 + e, .885, r) * smoothstep(-.85, -.81, t) * smoothstep(-.35, -.39, t); }
  float hatch = inkHatch(vO, vec3(.3, 1., .2), .26 * smoothstep(.55, .95, f), 3.); gl_FragColor = vec4(vec3(.70), max(max(rim * .5, arc * .8), hatch * .14)); }` }))
    glass.position.y = sink; glass.renderOrder = 4; G2.add(small, glass)
    const at = new THREE.Vector3()
    /** you: world position of the visitor, so the little city warms under their light too. */
    G2.userData.set = ({ you, power = 0, lights, fade }) => { if (lights !== undefined) v.uLights.value = lights; if (fade !== undefined) v.uFade.value = fade; v.uPower.value = power; if (you) { small.updateWorldMatrix(true, false); at.copy(you); small.worldToLocal(at); v.uYou.value.copy(at); for (const o of v.uTrail.value) o.set(at.x, at.y, at.z, power) } }
    G2.userData.uniforms = v; return G2
  }

  // From inside his room only what shows through the window is drawn. `corners`: the window's four corners in world space, in turn, or null when nothing is in the way.
  const planes = Array.from({ length: 4 }, () => new THREE.Vector3()), eye4 = new THREE.Vector3(), a4 = new THREE.Vector3(), b4 = new THREE.Vector3(), tiles_ = group.children.filter((m) => m.geometry.boundingSphere && m.position.lengthSq() > 0); let cut = false
  const through = (camera, corners) => {
    if (!corners) { if (cut) for (const m of tiles_) m.layers.mask = 1; cut = false; return } cut = true; eye4.setFromMatrixPosition(camera.matrixWorld)
    for (let i = 0; i < 4; i++) { a4.subVectors(corners[i], eye4); b4.subVectors(corners[(i + 1) % 4], eye4); planes[i].crossVectors(a4, b4).normalize() } a4.subVectors(corners[2], eye4).add(b4.subVectors(corners[0], eye4)); const s = planes[0].dot(a4) > 0 ? 1 : -1
    for (const m of tiles_) { const c = m.geometry.boundingSphere; a4.copy(m.position).add(c.center).sub(eye4); let on = 1; for (let i = 0; i < 4 && on; i++) if (planes[i].dot(a4) * s < -c.radius) on = 0; m.layers.mask = on }
  }

  const at = (lat, lon, y = 0) => { const [x, z] = toXZ(lat, lon); return new THREE.Vector3(x, y, z) }
  // In the open air over the river's edge at 51st St, 30 m in front of a 55 m block of flats whose 27 m wide front looks this way. `normal` points out of that front, `wall` is its middle.
  const normal = new THREE.Vector3(0.87, 0, 0.49).normalize(), wall = new THREE.Vector3(1162, 38, 994), noHeat = wall.clone().addScaledVector(normal, 30); Object.assign(noHeat, { normal, wall, width: 27, top: 55 })
  const places = { rockefeller: at(40.758733, -73.978637), noHeat, start: new THREE.Vector3(START.x, START.y, START.z) }
  await pause(true)
  /** Sends everything to the graphics card ahead of time, a tile at a time, so the first look out of the window doesn't stutter. */
  const warm = async (renderer, camera) => {
    await renderer.compileAsync(group, camera); const rt = new THREE.WebGLRenderTarget(8, 8), one = new THREE.Scene()
    for (const m of group.children) { const stand = new THREE.Mesh(m.geometry, m.material), old = renderer.getRenderTarget(); stand.frustumCulled = false; stand.onBeforeRender = m.onBeforeRender; one.add(stand); renderer.setRenderTarget(rt); renderer.render(one, camera); renderer.setRenderTarget(old); one.remove(stand); await rest() }
    rt.dispose()
  }
  spent.total = performance.now() - began
  return { group, through, heightAt, set, globe, places, warm, spent, uniforms: u }
}

// ---------------------------------------------------------------- snow

/**
 * Snow all round the camera that can hang still, fall upwards, and spread out until it is the stars.
 * fall: metres a second, negative is down. box: edge of the volume of flakes in metres. hide: a THREE.Box3 with no snow in it.
 * Extra: you (THREE.Vector3) and power, so flakes near the visitor catch their light.
 */
export function makeSnow({ count = 26000 } = {}) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = count
  const a = new Float32Array(count * 3), b = new Float32Array(count * 4); let r = 48271; const next = () => (r = (r * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < count; i++) { a[i * 3] = next(); a[i * 3 + 1] = next(); a[i * 3 + 2] = next(); b[i * 4] = 0.35 + next() ** 7 * 2.1; b[i * 4 + 1] = 0.7 + 0.6 * next(); b[i * 4 + 2] = next() * TAU; b[i * 4 + 3] = next() }
  g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 3)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(b, 4))
  const u = { uMoved: { value: new THREE.Vector3() }, uFallen: { value: new THREE.Vector3() }, uBox: { value: 80 }, uSway: { value: 0 }, uEye: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uFall: { value: new THREE.Vector3() }, uLo: { value: new THREE.Vector3(1, 1, 1) }, uHi: { value: new THREE.Vector3() }, uView: { value: new THREE.Vector2(1400, 800) }, uDpr: { value: 1 }, uYou: { value: new THREE.Vector3(0, 1e6, 0) }, uPower: { value: 0 }, uA: { value: 1 } }
  // Alpha in the picture says how strongly outlines are drawn there: a flake wipes them out.
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, vertexShader: /* glsl */ `
attribute vec3 aR; attribute vec4 aS; uniform vec3 uMoved, uFallen, uEye, uVel, uFall, uLo, uHi, uYou; uniform float uBox, uSway, uDpr, uPower; uniform vec2 uView;
varying vec2 vQ; flat varying vec3 vSeg; flat varying vec4 vC;
void main(){
  gl_Position = vec4(2., 2., 2., 1.); vec3 f = fract(aR + uMoved + uFallen * aS.y) - .5, off = f * uBox; float r = length(f) * 2.; if (r > 1.) return;
  off += vec3(sin(uSway + aS.z), .3 * sin(uSway * .7 + aS.z * 3.), cos(uSway * .83 + aS.z * 2.)) * .55; vec3 p = uEye + off;
  if (all(greaterThan(p, uLo)) && all(lessThan(p, uHi))) return;
  float stars = smoothstep(500., 5000., uBox); float stay = 1. - smoothstep(0., .08, aS.w - mix(1., .42, stars)); if (stay <= 0.) return;
  vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * off, 1.); if (c.w < .25) return;
  // where it was a sixtieth of a second ago, as the camera saw it
  vec3 q = off + (uVel - uFall * aS.y) * .0165; vec4 e = projectionMatrix * vec4(mat3(viewMatrix) * q, 1.); e = e.w < .25 ? c : e;
  vec2 A = c.xy / c.w * uView * .5, B = e.xy / e.w * uView * .5, d = B - A; float l = length(d), most = 46. * uDpr; if (l > most) { d *= most / l; l = most; }
  float d3 = length(off), size = max(1.5 * uDpr, 1.6 * aS.x * uDpr * 2.), near = projectionMatrix[1][1] * uView.y * .5 * (.028 + .030 * aS.w) / max(c.w, .6); float R = .5 * min(max(size, near), 15. * uDpr);
  vec2 dir = l > .01 ? d / l : vec2(1., 0.), side = vec2(-dir.y, dir.x); float pad = R + 1.;
  vec2 at = position.x < 0. ? A - dir * pad : A + d + dir * pad; at += side * position.y * pad;
  vQ = vec2(position.x < 0. ? -pad : l + pad, position.y * pad); vSeg = vec3(l, R, 0.);
  float bright = min(1., .25 + aS.x * .6), w = uPower * pow(max(0., 1. - distance(p, uYou) / 26.), 2.); vec3 pale = vec3(bright); bright = mix(max(bright, .55), bright, stars);
  vC = vec4(mix(vec3(bright), vec3(1.2, .62, .27), clamp(w * 1.6, 0., 1.)), stay * (1. - smoothstep(.72, 1., r)) * mix(1., .62, clamp(l / most, 0., 1.)) * smoothstep(.3, 1.2, c.w) * mix(min(1., 2.2 * R / (R + l * .25 + .001)), 1., stars));
  gl_Position = vec4(at / (uView * .5), clamp(c.z / c.w, -1., 1.), 1.);
}`, fragmentShader: `varying vec2 vQ; flat varying vec3 vSeg; flat varying vec4 vC; uniform float uA; void main(){ float d = length(vec2(vQ.x - clamp(vQ.x, 0., vSeg.x), vQ.y)); float a = smoothstep(vSeg.y + .35, vSeg.y * .6 - .2, d); if (a < .01) discard; gl_FragColor = vec4(vC.rgb, vC.a * a * uA); }` })
  const points = new THREE.Mesh(g, m); points.frustumCulled = false; points.renderOrder = 6; points.name = 'snow'
  const last = new THREE.Vector3(), eye = new THREE.Vector3(), wind = new THREE.Vector3(0.35, 1, 0.22), v = new THREE.Vector2(), move = new THREE.Vector3(); let started = false
  points.onBeforeRender = (r) => { const rt = r.getRenderTarget(); rt ? v.set(rt.width, rt.height) : r.getDrawingBufferSize(v); u.uView.value.copy(v); u.uDpr.value = pixU.uDpr.value; m.uniformsNeedUpdate = true }
  const snow = {
    points, fall: -1.4, box: 80, hide: null, you: null, power: 0, alpha: 1,
    update(dt, camera) {
      camera.updateWorldMatrix(true, false); eye.setFromMatrixPosition(camera.matrixWorld); if (!started) { last.copy(eye); started = true }
      move.subVectors(eye, last); last.copy(eye); if (move.length() > 60 + 900 * dt && snow.box < 200) move.set(0, 0, 0) // a cut to another place is not a flight
      const box = Math.max(1, snow.box), most = (260 / (1 + (box / 1200) ** 2)) * dt, gone = move.length(); if (gone > most) move.multiplyScalar(most / gone) // faster than this and the snow comes along, so a climb into space ends among still stars
      const speed = Math.abs(snow.fall) / 1.4, M = u.uMoved.value; M.addScaledVector(move, -1 / box); M.x -= Math.floor(M.x); M.y -= Math.floor(M.y); M.z -= Math.floor(M.z)
      u.uFall.value.set(Math.min(1, speed) * wind.x, snow.fall, Math.min(1, speed) * wind.z); u.uFallen.value.addScaledVector(u.uFall.value, dt / box); u.uSway.value += dt * Math.min(1.5, speed)
      if (dt > 0) u.uVel.value.lerp(move.divideScalar(dt), 1 - Math.exp(-dt * 14))
      u.uBox.value = box; u.uEye.value.copy(eye); u.uA.value = snow.alpha; u.uPower.value = snow.you ? snow.power : 0; if (snow.you) u.uYou.value.copy(snow.you)
      if (snow.hide) { u.uLo.value.copy(snow.hide.min); u.uHi.value.copy(snow.hide.max) } else { u.uLo.value.set(1, 1, 1); u.uHi.value.set(0, 0, 0) }
    },
  }
  return snow
}

// ---------------------------------------------------------------- trying it out

export async function demo({ THREE, scene, camera, view, renderer, params }) {
  let kind = params.view || 'skyline'; const dt0 = performance.now(), city = await makeCity(params.slice ? { slice: +params.slice } : {}), snow = makeSnow(), num = (k, v) => (params[k] === undefined ? v : +params[k])
  console.info(`city built in ${(performance.now() - dt0).toFixed(0)} ms, ${city.spent.busy.toFixed(0)} ms of work, longest slice ${city.spent.longest.toFixed(1)} ms`)
  camera.near = num('near', 0.5); camera.far = 14000; camera.fov = num('fov', 42); camera.updateProjectionMatrix()
  const you = new THREE.Vector3(), sprite = visitorLight({ size: 14, power: 0 }); let power = num('power', 1), fade = num('fade', 0), lights = num('lights', 1)
  scene.add(city.group, sprite); if (params.snow !== '0') scene.add(snow.points); snow.box = num('snow', 80); snow.fall = num('fall', -1.4)
  const { start, rockefeller, noHeat } = city.places
  if (params.warm) { const a = performance.now(); await city.warm(renderer, camera); console.info('warmed up in', (performance.now() - a).toFixed(0), 'ms') }
  if (kind === 'globe') { scene.clear(); const g = city.globe(); scene.add(g); const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-3, 5, 4); scene.add(key, new THREE.AmbientLight(0xffffff, 0.25)); camera.position.set(0, 3.4, 11); camera.lookAt(0, 0.9, 0); return (t) => { g.rotation.y = t * 0.1 } }
  const right = new THREE.Vector3(), up = new THREE.Vector3(), front = new THREE.Vector3(), speed = num('speed', kind === 'street' ? 60 : 0)
  return (t, dt, p) => {
    kind = params.view || kind; if (kind !== 'above' && kind !== 'coin') camera.up.set(0, 1, 0)
    if (kind === 'skyline') { camera.position.set(num('x', start.x), num('y', start.y), num('z', start.z)); camera.lookAt(camera.position.x - 1000, camera.position.y + num('tilt', 70), camera.position.z) }
    else if (kind === 'street') { const s = num('at', 900) - t * speed, ox = num('ox', 78), oz = num('oz', -43); camera.position.set(ox - GS * s * -1 * -1, num('y', 60), oz + GC * s); camera.lookAt(camera.position.x + GS * 500, camera.position.y - 25, camera.position.z - GC * 500) }
    else if (kind === 'free') { const yaw = (num('yaw', 270) * Math.PI) / 180, tilt = (num('pitch', -5) * Math.PI) / 180; camera.position.set(num('x', 0) + Math.sin(yaw) * t * speed, num('y', 200), num('z', 0) - Math.cos(yaw) * t * speed); camera.lookAt(camera.position.x + Math.sin(yaw) * Math.cos(tilt), camera.position.y + Math.sin(tilt), camera.position.z - Math.cos(yaw) * Math.cos(tilt)) }
    else if (kind === 'above') { camera.position.set(num('x', -330), num('y', 1500), num('z', -180)); camera.up.set(0, 0, -1); camera.lookAt(camera.position.x, 0, camera.position.z) }
    else if (kind === 'coin') { camera.position.set(0, num('y', 6000), 0); camera.up.set(0, 0, -1); camera.lookAt(0, 0, 0) }
    else if (kind === 'rock') { const far = num('d', 95); camera.position.set(rockefeller.x + GC * far - GS * num('side', 0), num('y', 46), rockefeller.z + GS * far + GC * num('side', 0)); camera.lookAt(rockefeller.x, 36, rockefeller.z) }
    else if (kind === 'heat') { const n = noHeat.normal; camera.position.copy(noHeat).addScaledVector(n, num('d', 45)); camera.position.y += 8; camera.lookAt(noHeat.wall) }
    camera.updateMatrixWorld(); camera.matrixWorld.extractBasis(right, up, front)
    const d = num('ahead', 55), h = Math.tan((camera.fov * Math.PI) / 360) * d; you.copy(camera.position).addScaledVector(front, -d).addScaledVector(right, p.x * h * camera.aspect * 0.9).addScaledVector(up, p.y * h * 0.9)
    sprite.position.copy(you); sprite.visible = power > 0 && kind !== 'above' && kind !== 'coin'; city.set({ you, power: sprite.visible ? power : 0, fade, lights, dt }); if (kind === 'heat' && t < .05) console.info('heights at the two places', city.heightAt(noHeat.x, noHeat.z), city.heightAt(rockefeller.x, rockefeller.z), 'channel', [20, 40, 60, 80].map((q) => city.heightAt(rockefeller.x + GC * q, rockefeller.z + GS * q)).join(' ')); snow.you = you; snow.power = power; snow.update(dt, camera)
  }
}
