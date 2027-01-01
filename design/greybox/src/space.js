// Deep space: the black hole and its reflection in his visor, and the asteroid canyon in front of it.
import * as THREE from 'three'
import { inkMaterial, inkU, INK_GLSL, LAMP, visitorLight } from './ink.js'
import { clamp, lerp, rnd, ss, TAU, finish } from './util.js'

// ───────────────────────────── The black hole ─────────────────────────────

// Lengths are in rs, the radius of the shadow's horizon. The pull on light, a = -1.5 h² p / r⁵, keeps every ray in one flat plane through
// the hole. Inside that plane it is u'' = 1.5 u² - u, with u = 1 / r and ' the turn round the hole, so each pixel walks its ray by angle.
// That lands exactly on the disc each time the ray passes through its plane, far rays need no early exit, and nothing leaves a seam.
const WALK_GLSL = /* glsl */ `
#define PI 3.14159265
vec2 bend(vec2 s){ return vec2(s.y, (1.5 * s.x - 1.) * s.x); }
vec2 walk(vec2 s, float h){ vec2 a = bend(s), b = bend(s + .5 * h * a), c = bend(s + .5 * h * b), d = bend(s + h * c); return s + h / 6. * (a + 2. * (b + c) + d); }
`
const HOLE_GLSL = /* glsl */ `${WALK_GLSL}
uniform mat3 uDisc; uniform vec3 uCentre; uniform float uScale, uTime, uStars, uGlow, uWarm;
// Every ray that leaves one place bends the same way whichever side it goes past, so the walks are made once for that place, for 1024 angles away from the hole, and kept in a small
// table (see makeWalks). A pixel looks its ray up between four rows and two columns. Only rays that almost circle the hole, a ring a few dozen pixels wide, are still walked one by one.
uniform highp sampler2D tWalk; uniform float uWalk; // how far from the middle the table was made for, or 0 for none
vec4 rows(float t){ return vec4(t * (-.5 + t * (1. - .5 * t)), 1. + t * t * (-2.5 + 1.5 * t), t * (.5 + t * (2. - 1.5 * t)), t * t * (-.5 + .5 * t)); }
vec2 walked(int j, vec4 w, float ph){
  float x = ph * ${(126 / (3 * Math.PI)).toFixed(8)}, i = min(floor(x), 125.), f = x - i, f2 = f * f, f3 = f2 * f; const float h = ${((3 * Math.PI) / 126).toFixed(8)}; vec4 k = vec4(1. - 3. * f2 + 2. * f3, (f - 2. * f2 + f3) * h, 3. * f2 - 2. * f3, (f3 - f2) * h); int c = int(i); vec2 r = vec2(0.);
  for (int n = 0; n < 4; n++) { vec2 a = texelFetch(tWalk, ivec2(c, j + n - 1), 0).xy, b = texelFetch(tWalk, ivec2(c + 1, j + n - 1), 0).xy; r += w[n] * vec2(dot(k, vec4(a, b)), mix(a.y, b.y, f)); }
  return r;
}
float h1(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
float n1(float x){ float i = floor(x), f = x - i; return mix(h1(i), h1(i + 1.), f * f * (3. - 2. * f)); }
float h2(vec2 p){ p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float n2(vec2 x){ vec2 i = floor(x), f = x - i; f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }

// Stars live in square cells on the six sides of a box round the sky. at / ar: size along and across the pull, in sky angle. mt / mr: how far the hole squeezes each way.
float starCell(vec3 q, vec3 along, vec3 across, float N, float keep, float mt, float mr, float px, float size, float seed){
  vec3 a = abs(q); vec2 uv; float side, m;
  if (a.x > a.y && a.x > a.z) { m = q.x; uv = q.yz; side = 0.; } else if (a.y > a.z) { m = q.y; uv = q.zx; side = 1.; } else { m = q.z; uv = q.xy; side = 2.; }
  vec2 c = uv / abs(m) * N, id = floor(c); vec3 k = vec3(id, side * 7. + sign(m) * 3. + seed);
  float r1 = h3(k + .37), r2 = h3(k + 11.7), r3 = h3(k + 23.1), r4 = h3(k * 1.31 + 41.9), some = keep * min(1., 1. / (N * N * px * px * max(mt * mr, .3) * 310. * size * size)); if (r1 > some) return 0.; // never more than a sprinkle, however hard the sky is squeezed
  float big = .5 + pow(r4, 9.) * 1.5, R = size * big, lt = min(R / max(mt, .02), R * 16.), lr = R * clamp(1. / max(mr, 1e-3), .62, 1.6), soft = .75 / min(lt, lr); // lt, lr: drawn size in pixels, both ways
  vec2 p = (id + .22 + .56 * vec2(r2, r3)) / N, gone = uv / abs(m) - p; if (length(gone) > 3.2 * (1. + soft) * px * (lt * max(mt, .02) + lr * max(mr, 1e-3))) return 0.; // nowhere near the star of this cell
  vec3 s = side < .5 ? vec3(1., p) : side < 1.5 ? vec3(p.y, 1., p.x) : vec3(p, 1.);
  s = normalize(side < .5 ? vec3(sign(m), s.yz) : side < 1.5 ? vec3(s.x, sign(m), s.z) : vec3(s.xy, sign(m)));
  vec3 d = s - q;
  float x = dot(d, along) / max(mt, .02) / px / lt, y = dot(d, across) / max(mr, 1e-3) / px / lr, e = length(vec2(x, y));
  float room = smoothstep(.24, .1, lr * px * mr * N);                                               // a dot too big for its cell fades instead of being cut
  return smoothstep(1. + soft, 1. - soft, e) * (.32 + .68 * smoothstep(.45, 1., r4)) * room * smoothstep(some, some * .8, r1);
}

// One pass through the disc. Every ring of the engraving turns at its own speed and keeps its own pressure, so nothing winds up over time.
float pen(float r, vec2 a, float f, float seed){ float w = uTime * .85 * pow(r, -1.5) + h1(floor(r * 512. + .5) + seed) * 6.2832, c = cos(w), s = sin(w); vec2 q = vec2(c * a.x + s * a.y, c * a.y - s * a.x); return n2(q * f + 9. + 40. * h1(r * 3.7 + seed)); }
vec4 ring(float r, float step_, vec2 a, float beam){
  float px = max(step_, 1e-5); if (r > 9.7 + px * 1.5 || r < 2.62 - px * 1.2) return vec4(0.);
  float gap = px * uSpacing * 1.12, want = log2(1. / gap), lo = exp2(floor(want)), k = smoothstep(.1, 1., fract(want));
  float c = (r + gap * ((n3(vec3(a * 3.1, r * 1.7 + uBoil * .011)) - .5) * .9 + (n3(vec3(a * 15., r * 5. + uBoil * .37)) - .5) * .16)) * lo;
  float r0 = (floor(c) + .5) / lo, r1 = (floor(c * 2.) + .5) / lo * .5, t0 = pen(r0, a, 1.5, 1.), t1 = pen(r1, a, 1.5, 1.), slow = mix(t0, t1, k), end = mix(7.1, 9.7, min(1., slow * slow * slow * 1.5)); if (r - end >= px * 1.5) return vec4(0.); // past the ragged end of the disc
  float press = mix(pen(r0, a, 4.6, 5.), pen(r1, a, 4.6, 5.), k);
  // Light falls off outwards, with two dark gaps and slow brighter and darker stretches.
  float groove = exp(-pow((r - 4.2) / .1, 2.)) * .6 + exp(-pow((r - 5.85) / .2, 2.)) * .5 + .3 * smoothstep(.45, .85, n1(r * 2.6 + 4.));
  float drift = n3(vec3(mat2(cos(uTime * .06), -sin(uTime * .06), sin(uTime * .06), cos(uTime * .06)) * a * 1.4, r * .7));
  float L = (mix(1.04, .5, smoothstep(2.7, 8.8, r)) - groove) * beam + (slow - .5) * .55 + (drift - .5) * .4 + (mix(h1(r0 * 7.1), h1(r1 * 7.1), k) - .5) * .14;
  float fill = mix(.09, .34, smoothstep(.13, .16, L)); fill = mix(fill, .62, smoothstep(.40, .43, L)); fill = mix(fill, .97, smoothstep(.70, .73, L));
  float w = mix(mix(.84, .15, smoothstep(.0, 1.05, L)) * (.5 + press), 1., .9 * smoothstep(.55, .0, end - r)), ppx = px * lo, ink = max(inkLine(c, w * (1. - .5 * k), ppx), inkLine(c * 2., w * k, ppx * 2.)), v = fill * (1. - .97 * ink);
  float out_ = smoothstep(px * 1.5, -px * 1.5, r - end), in_ = smoothstep(-px * 1.2, px * 1.2, r - 2.62 - .12 * press);
  return vec4(vec3(pow(v, 2.2)) * mix(vec3(1.), vec3(1., .86, .69), uWarm * smoothstep(3.3, 2.6, r)), in_ * out_);
}

// Everything seen from eye (in rs from the middle) looking along dir. keep: share of the stars to draw, size: their size in pixels.
vec3 holeSky(vec3 eye, vec3 dir, float keep, float size){
  float r0 = length(eye); vec3 e1 = eye / r0; float ca = -dot(dir, e1); vec3 side = dir + ca * e1; float sa = max(length(side), 2e-5); vec3 e2 = side / sa, axis = uDisc[1];
  float alpha = atan(sa, ca), A = dot(e1, axis), B = dot(e2, axis); A = abs(A) < 1e-5 ? 1e-5 : A;
  float first = atan(-A, B); first += first < 0. ? PI : 0.;
  vec2 s = vec2(1. / r0, ca / (sa * r0)); float ph = 0., out_ = -1.; vec4 U = vec4(2.), V = vec4(0.); bool done = false;
  // The photon ring sits where rays can only just get away: sin²α = 1 / (4 r² / 27 + 1 / r).
  float lim = asin(min(1., inversesqrt(4. * r0 * r0 / 27. + 1. / r0))); lim = r0 < 1.5 ? PI - lim : lim;
  float away = alpha - lim;
  if (uWalk > 0. && abs(away) > .012 && alpha > .06) {
    bool free = away > 0.; float t = sqrt(abs(away) / (free ? PI - lim : lim)) * 511., row = free ? 512. + t : 511. - t, j = clamp(floor(row), free ? 513. : 1., free ? 1021. : 509.); int J = int(j); vec4 w = rows(row - j);
    if (free) { out_ = 0.; for (int n = 0; n < 4; n++) out_ += w[n] * texelFetch(tWalk, ivec2(127, J + n - 1), 0).x; U = vec4(0.); }
    if (!free || sa * r0 < 14.) for (int k = 0; k < 3; k++) { float p = first + float(k) * PI; if (free && p >= out_) break; vec2 a = walked(J, w, p); U[k] = min(a.x, 2.); V[k] = a.y; if (a.x > 1.) break; } // further out than 14 it never gets near the disc
  } else
  for (int k = 0; k < 4; k++) {
    float seg = k == 0 ? first : PI, n = ceil(seg / .21), h = seg / n;
    for (int i = 0; i < 15; i++) {
      if (done || float(i) >= n) break;
      vec2 a = walk(s, h);
      if (a.x <= 0.) { float d = min(atan(s.x, -s.y), h); vec2 b = walk(s, d); out_ = ph + d + atan(b.x, -b.y); done = true; for (int j = k; j < 4; j++) U[j] = 0.; }
      else if (a.x >= 1.) done = true;
      s = a; ph += h;
    }
    if (done) break;
    U[k] = s.x; V[k] = s.y;
  }
  // How fast things change from pixel to pixel, for clean edges and even line spacing.
  vec4 dU = sqrt(dFdx(U) * dFdx(U) + dFdy(U) * dFdy(U)); float da = max(length(vec2(dFdx(alpha), dFdy(alpha))), 1e-6), dp = length(vec2(dFdx(out_), dFdy(out_)));
  float cover = 1.; vec3 col = vec3(0.);
  for (int k = 0; k < 3; k++) {
    float u = U[k];
    if (u > .08 && u < .42 && cover > .01) {
      float p = first + float(k) * PI, cp = cos(p), sp = sin(p), r = 1. / u; vec3 at = cp * e1 + sp * e2; vec2 a = vec2(dot(at, uDisc[0]), dot(at, uDisc[2]));
      vec3 way = normalize(-V[k] / u * at + (cp * e2 - sp * e1)), go = cross(axis, at); float v = sqrt(.5 / (r - 1.)), g = sqrt(1. - 1.5 / r) / (1. + v * dot(go, way));
      float st = dU[k] / (u * u); vec4 d = ring(r, st, a, clamp(g * g * 1.42, .44, 1.6)); if (k > 0) d.a *= smoothstep(1.7, .6, st); col += cover * d.a * d.rgb; cover *= 1. - d.a;
    }
    if (k == 0) { float w = clamp((.004 + .009 * n3(e2 * 1.7 + 3.)) * lim, 1.15 * da * uSpacing / 5.2, 6. * da * uSpacing / 5.2), x = alpha - lim - w * .5, l = smoothstep(w * .5 + da * .7, w * .5 - da * .7, abs(x)) * cover; col += l * vec3(1., .985, .96); cover *= 1. - l; }
  }
  if (out_ >= 0. && cover > .01) {
    vec3 q = cos(out_) * e1 + sin(out_) * e2, across = cos(out_) * e2 - sin(out_) * e1, along = cross(e1, e2); float mt = abs(sin(out_)) / sa, mr = clamp(dp / da, .05, 60.);
    if (sa < da * 3.) { mt = 1.; mr = 1.; }
    float st = starCell(q, along, across, 26., .5 * keep, mt, mr, da, size, 0.) + starCell(q, along, across, 13., .34 * keep, mt, mr, da, size * 1.45, 50.) + .7 * starCell(q, along, across, 47., .42 * keep, mt, mr, da, size * .8, 90.);
    col += cover * min(st, 1.) * uStars * step(lim, alpha);
  }
  return col * uGlow;
}
`

/** The table of bent rays for one distance from the hole. Columns: how far round, 0 to three half turns, and last where the ray gets away. Rows: angles from the hole, closest together near the ones that circle it. */
function makeWalks() {
  const rt = new THREE.WebGLRenderTarget(128, 1024, { type: THREE.FloatType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }), at = { value: 0 }, flat = new THREE.Camera()
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uR: at }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: /* glsl */ `uniform float uR; ${WALK_GLSL}
void main(){
  vec2 q = floor(gl_FragCoord.xy); float lim = asin(min(1., inversesqrt(4. * uR * uR / 27. + 1. / uR))); lim = uR < 1.5 ? PI - lim : lim;
  float t = (q.y > 511.5 ? q.y - 512. : 511. - q.y) / 511., alpha = q.y > 511.5 ? lim + (PI - lim) * t * t : lim * (1. - t * t); vec2 s = vec2(1. / uR, cos(alpha) / (max(sin(alpha), 1e-5) * uR));
  if (q.x > 126.5) { float ph = 0.; const float h = .15; for (int i = 0; i < 90; i++) { vec2 a = walk(s, h); if (a.x <= 0.) { float d = min(atan(s.x, -s.y), h); vec2 b = walk(s, d); gl_FragColor = vec4(ph + d + atan(b.x, -b.y), 0., 0., 1.); return; } if (a.x > 4.) break; s = a; ph += h; } gl_FragColor = vec4(-1., 0., 0., 1.); return; }
  float end = q.x * ${((3 * Math.PI) / 126).toFixed(8)}, n = ceil(end / .15), h = end / max(n, 1.); for (int i = 0; i < 64; i++) { if (float(i) >= n) break; s = walk(s, h); if (s.x > 4.) { s = vec2(4., 0.); break; } }
  gl_FragColor = vec4(s, 0., 1.);
}` })); quad.frustumCulled = false
  return { quad, u: { tWalk: { value: rt.texture }, uWalk: { value: 0 } }, make(renderer, r) { r = Math.max(r, 1.02); if (Math.abs(r - this.u.uWalk.value) < 1e-6 * r) return; at.value = this.u.uWalk.value = r; const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(quad, flat); renderer.setRenderTarget(old) } }
}

/**
 * draw(renderer, camera): paints the hole and the stars over whatever is bound, without touching depth.
 * u.uRotate: tilt of the disc in radians, x towards the camera and y sideways. u.uTime: seconds; it runs by itself until someone sets it.
 */
export function makeHole() {
  const centre = new THREE.Vector3(0, 0, 0)
  const u = {
    uCentre: { value: centre }, uScale: { value: 60 }, uRotate: { value: new THREE.Vector2(0.15, -0.16) }, uDisc: { value: new THREE.Matrix3() }, uTime: { value: 0 },
    uStars: { value: 1 }, uGlow: { value: 1 }, uWarm: { value: 1 }, uDot: { value: 1.25 }, uYou: { value: new THREE.Vector3(0, 0, 1e5) }, uYouA: { value: 1 }, ...inkU,
  }
  const m4 = new THREE.Matrix4(), eu = new THREE.Euler(); let clock = 0
  const sync = () => {
    if (u.uTime.value === clock) clock = u.uTime.value = performance.now() / 1000
    m4.makeRotationFromEuler(eu.set(u.uRotate.value.x, 0, u.uRotate.value.y, 'ZXY')); u.uDisc.value.setFromMatrix4(m4)
  }

  const walks = makeWalks(), mirrored = makeWalks(), glass = new THREE.Vector3(); let worn = 0
  const eye = { ...walks.u, uEye: { value: new THREE.Vector3() }, uUnproject: { value: new THREE.Matrix4() }, uTurn: { value: new THREE.Matrix3() } }
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { ...u, ...eye },
    vertexShader: 'varying vec3 vRay; uniform mat4 uUnproject; uniform mat3 uTurn; void main(){ vec4 p = uUnproject * vec4(position.xy, .5, 1.); vRay = uTurn * (p.xyz / p.w / abs(p.z / p.w)); gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec3 vRay; uniform vec3 uEye; uniform float uDot;\n${INK_GLSL}\n${HOLE_GLSL}\nvoid main(){ gl_FragColor = vec4(holeSky(uEye, normalize(vRay), 1., uDot * max(1., uSpacing / 5.2)), 1.); }`,
  }))
  quad.frustumCulled = false; const flat = new THREE.Camera()

  const visorMaterial = new THREE.ShaderMaterial({
    uniforms: { ...u, ...mirrored.u, uRim: { value: new THREE.Vector2(0.9, 0.9) }, uFrame: { value: new THREE.Matrix3() }, uLamp: { value: new THREE.Color(LAMP) }, uShine: { value: 0.92 }, uKeep: { value: 0.32 } },
    vertexShader: 'varying vec3 vW, vN; void main(){ vec4 p = modelMatrix * vec4(position, 1.); vW = p.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* glsl */ `varying vec3 vW, vN; uniform vec3 uYou, uLamp; uniform mat3 uFrame; uniform vec2 uRim; uniform float uYouA, uShine, uKeep;
${INK_GLSL}
${HOLE_GLSL}
// A pen stroke along the rim: a from a0 to a1 round the edge, thick in the middle, thin at the ends.
float stroke(float a, float rho, float a0, float a1, float at, float w, float px){ float t = (a - a0) / (a1 - a0), body = sqrt(max(0., 4. * t * (1. - t))) * (.75 + .5 * n3(vec3(t * 9., at * 50., uBoil * .4))); at += (n3(vec3(t * 4., at * 31., 3. + uBoil * .13)) - .5) * .012; return step(0., t) * step(t, 1.) * smoothstep(w * body + px, w * body - px, abs(rho - at)); }
void main(){
  vec3 V = normalize(vW - cameraPosition), N = normalize(vN); if (dot(N, V) > 0.) N = -N; vec3 R = reflect(V, N);
  float size = max(1., uSpacing / 5.2); vec3 col = holeSky((vW - uCentre) / uScale, R, uKeep, .85 * size) * uShine;
  // Drawn highlights, fixed to the glass.
  vec3 n = transpose(uFrame) * N; vec2 q = n.xy / uRim; float rho = length(q), a = atan(q.y, q.x), px = length(vec2(dFdx(rho), dFdy(rho))) + 1e-5; // q.x > 0 is his left
  float s = max(max(stroke(a, rho, .55, 1.75, .885, .017, px), stroke(a, rho, .78, 1.42, .835, .009, px)), max(stroke(a, rho, 1.86, 2.02, .885, .012, px), stroke(a, rho, -2.55, -1.95, .91, .008, px)));
  col = max(col, vec3(.86, .87, .9) * s); col = mix(col, vec3(.0), smoothstep(.955 - px, .955 + px, rho) * .0);
  // The visitor, mirrored: a small warm star.
  vec3 to = uYou - vW; float near = length(to); to /= near; float ang = acos(clamp(dot(R, to), -1., 1.)), pa = length(vec2(dFdx(ang), dFdy(ang))) + 1e-6; vec3 off = to - R; vec2 g = vec2(dot(dFdx(R), off), dot(dFdy(R), off)) / max(vec2(dot(dFdx(R), dFdx(R)), dot(dFdy(R), dFdy(R))), 1e-12);
  float d = length(g) / size, core = smoothstep(4.6, 3., d), halo = exp(-d * .2) * .4 + exp(-d * .08) * .1, ray = max(smoothstep(1.3, .2, abs(g.x) / size) * smoothstep(20., 3., abs(g.y) / size), smoothstep(1.3, .2, abs(g.y) / size) * smoothstep(13., 3., abs(g.x) / size));
  if (ang < 1.4) col = mix(col, vec3(1., .93, .8), max(core, ray * .9) * uYouA) + uLamp * halo * uYouA;
  gl_FragColor = vec4(col, 1.);
}`,
  })
  // Finds the front and the rim of whatever visor it is put on, so the highlights sit near its edge.
  const rims = new WeakMap(), v = new THREE.Vector3(), nm = new THREE.Matrix3(), one = new THREE.Matrix4()
  visorMaterial.onBeforeRender = (r, s, c, geometry, object) => {
    sync(); worn = 2; glass.setFromMatrixPosition(object.matrixWorld)
    if (!rims.has(geometry)) {
      nm.getNormalMatrix(object.matrix); const n = geometry.attributes.normal; let x = 0.05, y = 0.05
      for (let i = 0; i < n.count; i++) { v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); x = Math.max(x, Math.abs(v.x)); y = Math.max(y, Math.abs(v.y)) }
      rims.set(geometry, [x, y])
    }
    visorMaterial.uniforms.uRim.value.set(...rims.get(geometry)); visorMaterial.uniforms.uFrame.value.setFromMatrix4(one.extractRotation((object.parent || object).matrixWorld)); visorMaterial.uniformsNeedUpdate = true
  }

  /** Works out the bent rays for where the camera is, and for the visor where it was last drawn. Has to happen before the picture is begun. */
  const prepare = (renderer, camera) => { camera.updateWorldMatrix(true, false); const at = v.setFromMatrixPosition(camera.matrixWorld).sub(centre).length() / u.uScale.value, auto = renderer.autoClear; renderer.autoClear = false; walks.make(renderer, at); if (worn > 0) { worn--; mirrored.make(renderer, v.copy(glass).sub(centre).length() / u.uScale.value) } renderer.autoClear = auto }
  return {
    u, centre, visorMaterial, prepare,
    /** Has the shaders written ahead of time. */
    warm: (warmer) => Promise.all([quad, walks.quad].map((q) => warmer.compile(q, flat))),
    get scale() { return u.uScale.value }, set scale(x) { u.uScale.value = x },
    draw(renderer, camera) {
      sync(); camera.updateWorldMatrix(true, false)
      eye.uEye.value.setFromMatrixPosition(camera.matrixWorld).sub(centre).divideScalar(u.uScale.value); eye.uUnproject.value.copy(camera.projectionMatrixInverse); eye.uTurn.value.setFromMatrix4(camera.matrixWorld)
      const auto = renderer.autoClear; renderer.autoClear = false; renderer.render(quad, flat); renderer.autoClear = auto
    },
    /** Kept for the shared interface: the hole is sharp at any size, because its lines are measured in screen pixels. */
    setSize() {},
  }
}

// ───────────────────────────── The asteroid canyon ─────────────────────────────

/** A ball of triangles with shared corners, and for each corner the faces that meet there. */
const balls = {}
function ball(detail) {
  if (balls[detail]) return balls[detail]
  const p = new THREE.IcosahedronGeometry(1, detail).attributes.position, seen = new Map(), dirs = [], faces = new Uint32Array(p.count)
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = `${Math.round(x * 2e4)},${Math.round(y * 2e4)},${Math.round(z * 2e4)}`; let at = seen.get(k); if (at === undefined) { at = dirs.length / 3; seen.set(k, at); dirs.push(x, y, z) } faces[i] = at }
  const n = dirs.length / 3, start = new Uint32Array(n + 1), list = new Uint32Array(faces.length), fill = new Uint32Array(n)
  for (const v of faces) start[v + 1]++
  for (let i = 0; i < n; i++) start[i + 1] += start[i]
  for (let i = 0; i < faces.length; i++) { const v = faces[i]; list[start[v] + fill[v]++] = (i / 3) | 0 }
  return (balls[detail] = { dirs, faces, n, start, list, step: Math.sqrt((4 * Math.PI) / (faces.length / 3) * 1.15) })
}

const LAY = new THREE.Vector3(0.16, 1, 0.1).normalize() // rock layers lie across this, and so do the pen lines
const noise = (x, y, z, s) => { // soft value noise, -1 to 1
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h)
  const c = (a, b, d) => { let t = Math.imul(i + a + s * 57, 374761393) ^ Math.imul(j + b, 668265263) ^ Math.imul(k + d, 1274126177); t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 2147483648 - 1 }
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v), lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w)
}

/**
 * One rock about 1 across from the middle: a chopped lump, split into tilted blocks, split again into chips, with ledges where its layers show.
 * Corners near a split are moved right up to it, each on its own side, so every crack and ledge is one clean edge at any level of detail.
 */
function rockShape(seed, { flat = 0.75 } = {}) {
  const R = (i) => rnd(seed * 71.7 + i * 1.37), dir = (i) => { const z = R(i) * 2 - 1, a = R(i + 0.5) * TAU, q = Math.sqrt(1 - z * z); return [q * Math.cos(a), z, q * Math.sin(a)] }
  const planes = Array.from({ length: 13 }, (_, i) => [...dir(i + 10), 0.68 + 0.36 * R(i + 40)])
  const base = (x, y, z) => { let r = 1.12; for (const [a, b, c, d] of planes) { const t = x * a + y * b + z * c; if (t > 0.05) { const q = d / t, k = 0.07, h = Math.max(k - Math.abs(r - q), 0) / k; r = Math.min(r, q) - h * h * k * 0.25 } } return r }
  const sites = (count, from, high, tilt) => Array.from({ length: count }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996 + seed, q = Math.sqrt(1 - y * y), j = 1.1 / Math.sqrt(count); let x = [q * Math.cos(a) + (R(from + i) - 0.5) * 2 * j, y + (R(from + i + 0.3) - 0.5) * 2 * j, q * Math.sin(a) + (R(from + i + 0.6) - 0.5) * 2 * j]; const l = Math.hypot(...x); x = x.map((v) => v / l); const r = base(...x) * (0.92 + 0.1 * R(from + i + 0.8)); return { p: x.map((v) => v * r), h: (R(from + i + 0.1) - 0.5) * 2 * high, g: dir(from + i + 0.2).map((v) => v * tilt * (0.4 + R(from + i + 0.4))) } })
  const blocks = sites(19, 100, 0.1, 0.42), chips = sites(74, 300, 0.024, 0.22), layers = Array.from({ length: 13 }, (_, i) => [-1.2 + (i + R(700 + i) * 0.75) * 0.19, (R(740 + i) - 0.5) * 0.1])
  const squash = 1.7, k = squash * squash - 1, two = [0, 0]
  const nearest = (list, x, y, z) => { let a = 1e9, b = 1e9, ia = 0, ib = 0; for (let i = 0; i < list.length; i++) { const p = list[i].p, dx = x - p[0], dy = y - p[1], dz = z - p[2], l = dx * LAY.x + dy * LAY.y + dz * LAY.z, d = dx * dx + dy * dy + dz * dz + k * l * l; if (d < a) { b = a; ib = ia; a = d; ia = i } else if (d < b) { b = d; ib = i } } two[0] = ia; two[1] = ib; return b - a }
  // Moves q up to the split between its two nearest sites if that is within reach, and returns 0. Otherwise returns how far off it is.
  const snap = (list, q, reach) => {
    nearest(list, q[0], q[1], q[2]); const A = list[two[0]].p, B = list[two[1]].p, dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], l = dx * LAY.x + dy * LAY.y + dz * LAY.z, nx = dx + k * l * LAY.x, ny = dy + k * l * LAY.y, nz = dz + k * l * LAY.z, nn = Math.hypot(nx, ny, nz)
    const mx = q[0] - (A[0] + B[0]) / 2, my = q[1] - (A[1] + B[1]) / 2, mz = q[2] - (A[2] + B[2]) / 2, t = (mx * nx + my * ny + mz * nz) / nn
    if (-t < reach) { const w = (t + reach * 0.055) / nn; q[0] -= w * nx; q[1] -= w * ny; q[2] -= w * nz; return 0 } return -t
  }
  const push = (list, i, q) => { const s = list[i]; return s.h + (q[0] - s.p[0]) * s.g[0] + (q[1] - s.p[1]) * s.g[1] + (q[2] - s.p[2]) * s.g[2] }
  return (detail) => {
    const B = ball(detail), n = B.n, P = new Float32Array(n * 3), dark = new Float32Array(n), reach = B.step * 1.42, q = [0, 0, 0]
    for (let i = 0; i < n; i++) {
      const x = B.dirs[i * 3], y = B.dirs[i * 3 + 1], z = B.dirs[i * 3 + 2], r = base(x, y, z); q[0] = x * r; q[1] = y * r; q[2] = z * r
      const w = 0.09 * noise(x * 2.3, y * 2.3, z * 2.3, seed); q[0] += w * y; q[1] += w * z; q[2] += w * x // bends the splits a little
      let up, d = 0; const far = snap(blocks, q, reach), ia = two[0], ib = two[1]
      up = push(blocks, ia, q)
      if (far === 0) { if (up < push(blocks, ib, q)) { up -= 0.035; d = 1 } else { up -= 0.012; d = 0.01 } } // dark at the foot of the step, clean at its lip
      const show = clamp(noise(q[0] * 1.6 + 9, q[1] * 1.6, q[2] * 1.6, seed + 3) * 2 + 0.55)
      if (show > 0.05) {
        const h = q[0] * LAY.x + q[1] * LAY.y + q[2] * LAY.z + 0.07 * noise(q[0] * 1.9, q[1] * 1.9, q[2] * 1.9, seed + 5); let j = 0; while (j < layers.length - 1 && layers[j + 1][0] < h) j++
        const a = h - layers[j][0], b = j < layers.length - 1 ? layers[j + 1][0] - h : 1, lift = (i) => layers[clamp(i, 0, layers.length - 1)][1]
        up += lift(j) * show
        if (d === 0 && Math.min(a, b) < reach) { const m = a < b ? reach * 0.055 - a : b - reach * 0.055; q[0] += m * LAY.x; q[1] += m * LAY.y; q[2] += m * LAY.z; d = lift(j) < lift(a < b ? j - 1 : j + 1) ? 0.8 * show : 0.01 }
      }
      if (detail > 14) { const free = d === 0 && snap(chips, q, reach) === 0; if (!free) nearest(chips, q[0], q[1], q[2]); const own = push(chips, two[0], q); up += own; if (free) { if (own < push(chips, two[1], q)) { up -= 0.01; d = 0.5 + 0.4 * R(900 + two[0]) } } }
      up += 0.007 * noise(q[0] * 11, q[1] * 11, q[2] * 11, seed + 7); const l = Math.hypot(q[0], q[1], q[2]), m = (l + up) / l
      P[i * 3] = q[0] * m; P[i * 3 + 1] = q[1] * m * flat; P[i * 3 + 2] = q[2] * m; dark[i] = d
    }
    // Smooth normals, except across edges sharper than about 34 degrees.
    const F = B.faces, nf = F.length / 3, fn = new Float32Array(nf * 3), fu = new Float32Array(nf * 3), pos = new Float32Array(nf * 9), nor = new Float32Array(nf * 9), crack = new Float32Array(nf * 3)
    for (let f = 0; f < nf; f++) { const a = F[f * 3] * 3, b = F[f * 3 + 1] * 3, c = F[f * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; fn.set([x, y, z], f * 3); fu.set([x / l, y / l, z / l], f * 3) }
    for (let c = 0; c < F.length; c++) {
      const v = F[c], f = ((c / 3) | 0) * 3; let x = 0, y = 0, z = 0
      for (let e = B.start[v]; e < B.start[v + 1]; e++) { const g = B.list[e] * 3; if (fu[f] * fu[g] + fu[f + 1] * fu[g + 1] + fu[f + 2] * fu[g + 2] > 0.83) { x += fn[g]; y += fn[g + 1]; z += fn[g + 2] } }
      const l = Math.hypot(x, y, z) || 1; nor[c * 3] = x / l; nor[c * 3 + 1] = y / l; nor[c * 3 + 2] = z / l; pos[c * 3] = P[v * 3]; pos[c * 3 + 1] = P[v * 3 + 1]; pos[c * 3 + 2] = P[v * 3 + 2]; crack[c] = dark[v]
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aCrack', new THREE.BufferAttribute(crack, 1)); return g
  }
}

/** Ink for rock: black in the cracks, a few wandering pen lines on the open faces, and fading to black far away. */
const rockInk = (o = {}) => inkMaterial({
  tone: 0.67, dir: LAY.toArray(), uniforms: { uFade: { value: new THREE.Vector2(60, 300) } },
  vertexHead: 'attribute float aCrack, aSeed; varying float vCrack, vSeed;', vertexBody: 'vCrack = aCrack; vSeed = aSeed; vInkP = position * 3. + aSeed * 17.;', // not tied to where the rock is, so lines ride along as it drifts
  fragmentHead: 'varying float vCrack, vSeed; uniform vec2 uFade;',
  fragmentBody: `float grit = n3(vInkP * 3.6), away = length(vViewPosition); inkLight *= 1. - .92 * smoothstep(.62, .84, vCrack + grit * .3 - .15);
float s1 = n3(vInkP * vec3(.9, 4.2, .9)) - .5, g1 = length(vec2(dFdx(s1), dFdy(s1))) + 1e-6, on = smoothstep(.55, .65, grit) * smoothstep(.06, .02, g1); inkToneV *= 1. - .8 * on * smoothstep(1.2, .5, abs(s1) / g1);
inkToneV *= mix(.84, 1.08, fract(vSeed * 7.31)); inkLight *= mix(1., .16, smoothstep(uFade.x, uFade.y, away));`, ...o })

/**
 * A passage between two walls of asteroids along -z, starting at the group's origin. The masses stand in clusters, so there is always
 * open sky between the near ones and the next. update(t, dt, you): `you` is the visitor's light in the group's own space.
 */
export const makeCanyon = (o) => finish(canyonParts(o))
/** `canyon` may be handed in with its `group` and `lights`, so that the film can place it before it is built. */
export function* canyonParts({ length = 900, radius = 34, seed = 1 } = {}, canyon = { group: new THREE.Group(), lights: new THREE.Group() }) {
  const { group, lights } = canyon, R = (i) => rnd(seed * 13.7 + i * 1.91), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), m = new THREE.Matrix4(), inv = new THREE.Matrix4()
  const sun = (power, ...at) => { const l = new THREE.DirectionalLight(0xffffff, power); l.position.set(...at); lights.add(l, l.target) }
  sun(3.1, -0.22, 1, 0.55); sun(1.15, 0.12, 0.1, 1); sun(0.8, 0.1, 0.3, -1); lights.add(new THREE.AmbientLight(0xffffff, 0.12)) // from above, from behind the viewer, from the hole
  const SHAPES = 7, shapes = Array.from({ length: SHAPES }, (_, i) => rockShape(seed * 10 + i, { flat: [0.8, 0.62, 0.95, 0.7, 0.85, 0.55, 0.9][i] })), mat = rockInk()

  // Where the big ones stand: frames of rock round the passage, open in the middle, wider and thinner towards the end.
  const big = [], S = radius / 34, put = (x, y, z, r, i) => big.push({ x, y, z, r, shape: (big.length * 3 + Math.floor(R(i) * 3)) % SHAPES, q: new THREE.Quaternion().setFromEuler(e.set((R(i + 0.1) - 0.5) * 1.1 + (y > 8 * S ? Math.PI : 0), R(i + 0.2) * TAU, (R(i + 0.3) - 0.5) * 1.1)), s: [r * (0.85 + 0.35 * R(i + 0.4)), r * (0.8 + 0.3 * R(i + 0.5)), r * (0.9 + 0.4 * R(i + 0.6))], seed: R(i + 0.7) })
  // Each frame: how far along, how wide open, then rocks as [x, y, size, how far behind], mirrored by hand so no two sides match.
  const gates = [
    [0.047, 1, [[-31, -15, 15, 0], [-34, 12, 13, 6], [-19, -25, 9, -9], [-52, -1, 21, 22], [-39, 34, 17, 10], [32, 17, 15, 4], [33, -14, 14, -2], [47, 1, 17, 16], [22, -29, 10, 5], [44, 39, 18, 20], [6, -47, 15, 26], [-14, 45, 12, 30]]],
    [0.225, 1.15, [[-31, 16, 14, 0], [-35, -9, 15, 9], [-28, -31, 10, 3], [-58, 7, 20, 20], [31, -20, 15, 3], [37, 7, 14, 12], [30, 33, 11, -4], [59, -12, 19, 26]]],
    [0.375, 1.4, [[-32, -14, 15, 0], [-36, 15, 13, 16], [33, 13, 15, 6], [34, -17, 12, -6], [57, 24, 19, 24], [8, -42, 10, 8]]],
    [0.52, 1.9, [[-31, 10, 15, 0], [-37, -20, 16, 14], [34, -11, 16, 8], [38, 24, 13, -8]]],
    [0.655, 2.8, [[-34, -16, 12, 0], [36, 9, 14, 10], [-30, 26, 9, 30]]],
  ]
  gates.forEach(([f, open, rocks], g) => rocks.forEach(([x, y, r, back], i) => { const n = g * 40 + i, grow = 1 + (open - 1) * 0.35; put(x * S * open + (R(n + 0.15) - 0.5) * 3, y * S * open + (R(n + 0.25) - 0.5) * 3, -f * length - back * S * open, r * S * grow, 1000 + n) }))

  // Loose ones: position, size, spin, and how far the light has pushed them.
  const loose = [], spread = (n, from, size, inner, outer) => { for (let i = 0; i < n; i++) { const k = from + i, f = R(k + 0.1) ** 1.25, a = R(k + 0.2) * TAU, d = lerp(inner, outer, Math.sqrt(R(k + 0.3))) * S * (1 + 0.8 * f); loose.push({ p: [Math.cos(a) * d * 1.25, Math.sin(a) * d * 0.85, -f * length + 10], r: size(R(k + 0.4)), axis: new THREE.Vector3(R(k + 0.5) - 0.5, R(k + 0.6) - 0.5, R(k + 0.7) - 0.5).normalize(), spin: (0.03 + 0.12 * R(k + 0.8)) * (R(k + 0.85) < 0.5 ? -1 : 1), turn: R(k + 0.9) * TAU, o: [0, 0, 0], v: [0, 0, 0], shape: Math.floor(R(k) * SHAPES), seed: R(k + 0.95), ph: R(k + 0.15) * TAU }) } }
  spread(64, 3000, (x) => 1.1 + 2.3 * x * x, 14, 30); spread(300, 5000, (x) => 0.14 + 0.8 * x ** 3, 8.5, 28)

  const bare = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
  const batch = (geo, n) => { const g = geo.clone(), im = new THREE.InstancedMesh(g, mat, n); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage)); im.frustumCulled = false; im.count = 0; group.add(im)
    im.first = new THREE.InstancedMesh(g, bare, 1); im.first.instanceMatrix = im.instanceMatrix; im.first.frustumCulled = false; im.first.renderOrder = -2; group.add(im.first); return im } // depth first, so hidden rock is never inked

  const LEVELS = [26, 12, 7, 3], sets = []
  for (let i = 0; i < shapes.length; i++) { const make = shapes[i], nb = big.filter((b) => b.shape === i).length, nl = loose.filter((b) => b.shape === i).length, set = []; for (const [k, n] of [Math.max(1, nb), nb + nl + 1, Math.max(1, nl), Math.max(1, nl)].entries()) { yield; set.push(batch(make(LEVELS[k]), n)) } sets.push(set) }
  let camera = null; for (const s of sets) for (const im of s) im.onBeforeRender = (r, sce, cam) => { camera = cam }
  const add = (im, mm, sd) => { im.setMatrixAt(im.count, mm); im.geometry.attributes.aSeed.array[im.count++] = sd }

  // Rocks far ahead stand a little further out and slide in as you come, so the walls pass close by and the middle still stays open.
  const wide = (z) => 1 + 0.0036 * clamp(eye.z - z - 60, 0, 340)
  const long = (x, y, z) => Math.sqrt(x * x + y * y + z * z) // Math.hypot makes rubbish, and this runs hundreds of times a picture
  const eye = new THREE.Vector3(0, 0, 0), update = (t = 0, dt = 0, you) => {
    if (camera) { group.updateWorldMatrix(true, false); eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv.copy(group.matrixWorld).invert()) }
    const h = Math.min(dt, 0.05); for (const s of sets) for (const im of s) im.count = 0
    for (const b of big) { const f = wide(b.z), x = b.x * f, y = b.y * f; add(sets[b.shape][long(x - eye.x, y - eye.y, b.z - eye.z) < b.r * 1.3 + 32 * S ? 0 : 1], m.compose(v.set(x, y, b.z), b.q, sc.set(b.s[0], b.s[1], b.s[2])), b.seed) }
    for (const b of loose) {
      const p = b.p, o = b.o, w = b.v, f = wide(p[2]), x = p[0] * f + Math.sin(t * 0.05 + b.ph) * 1.4, y = p[1] * f + Math.sin(t * 0.043 + b.ph * 1.7) * 1.1, z = p[2] + Math.sin(t * 0.037 + b.ph * 2.3) * 1.2
      if (you) { const dx = x + o[0] - you.x, dy = y + o[1] - you.y, dz = z + o[2] - you.z, d = long(dx, dy, dz) || 1, far = 6 + b.r * 2; if (d < far) { const f = ((1 - d / far) ** 2 * 5 * h) / (0.5 + b.r) / d; w[0] += dx * f; w[1] += dy * f; w[2] += dz * f; b.turn += (1 - d / far) * h * 0.9 } }
      const drag = Math.exp(-0.55 * h); for (let i = 0; i < 3; i++) { w[i] = (w[i] - o[i] * 0.07 * h) * drag; o[i] += w[i] * h }
      const near = long(x - eye.x, y - eye.y, z - eye.z), size = b.r * ss(1, 0.8, near / (50 + b.r * 95)); if (size <= 0) continue // specks far off would only clutter the middle
      m.compose(v.set(x + o[0], y + o[1], z + o[2]), q.setFromAxisAngle(b.axis, b.turn + t * b.spin), sc.setScalar(size)); add(sets[b.shape][near < b.r * 9 ? 1 : near < b.r * 30 ? 2 : 3], m, b.seed)
    }
    for (const s of sets) for (const im of s) { im.instanceMatrix.needsUpdate = true; im.geometry.attributes.aSeed.needsUpdate = true; im.first.count = im.count; im.visible = im.first.visible = im.count > 0 }
  }
  update(0, 0)
  return Object.assign(canyon, { update, material: mat, big, loose })
}

// ───────────────────────────── Demo ─────────────────────────────

export function demo({ scene, camera, view, renderer, params }) {
  const which = params.view || 'near', hole = makeHole(renderer), S = hole.scale, look = new THREE.Vector3(); let tick = () => {}
  const num = (k, d) => (params[k] === undefined ? d : +params[k])
  if (params.pitch) hole.u.uRotate.value.x = +params.pitch
  if (params.roll) hole.u.uRotate.value.y = +params.roll
  const at = { far: 25, near: 10, close: 3, away: 10 }[which]
  if (at) { const r = num('r', at); camera.position.set(0, 0, r * S); if (which === 'away') look.set(0, 0, r * S * 2); if (which === 'close') look.set(r * S * num('lx', 0.8), r * S * num('ly', 0.34), r * S * num('lz', 0)); camera.lookAt(look) }
  if (which === 'visor') {
    const head = new THREE.Group(); scene.add(head); const g = new THREE.SphereGeometry(0.2, 64, 48, 0, TAU, 0, 1.05); g.rotateX(-Math.PI / 2)
    const m = new THREE.Mesh(g, hole.visorMaterial); head.add(m); m.scale.set(1, 0.92, 1); head.rotation.set(num('hx', 0.04), num('hy', 0.12), 0)
    hole.centre.set(0, 0, -11 * S); const d = num('d', 0.55)
    tick = (t) => { const a = Math.sin(t * 0.4) * 0.2; camera.position.set(Math.sin(a) * d, 0.02, -Math.cos(a) * d); camera.lookAt(0, 0, -0.1); hole.u.uYou.value.set(-0.5 + Math.sin(t) * 0.1, 0.32, -1.1) }
  }
  if (which === 'canyon') {
    const t0 = performance.now(), canyon = makeCanyon({ seed: num('seed', 1) }); console.info('canyon built in', Math.round(performance.now() - t0), 'ms'); scene.add(canyon.group, canyon.lights); hole.centre.set(0, num('hy', 0), -num('hr', 36) * S)
    const man = new THREE.Group(), suit = inkMaterial({ tone: 0.95 }), limb = (r, l, x, y, z, rx, rz) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 8, 24), suit); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); man.add(o) }
    limb(0.26, 0.45, 0, 0, 0, 0, 0); limb(0.11, 0.6, -0.5, 0.16, 0, 0, -1.1); limb(0.11, 0.6, 0.45, -0.1, 0.1, 0.3, 0.7); limb(0.13, 0.8, -0.2, -0.95, 0, 0.2, -0.12); limb(0.13, 0.8, 0.26, -0.9, 0.1, 0.5, 0.25)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 32, 24), suit), glass = new THREE.Mesh(new THREE.SphereGeometry(0.2, 48, 32, 0, TAU, 0, 0.95).rotateX(-Math.PI / 2), hole.visorMaterial); head.position.set(0, 0.62, 0); glass.position.set(0, 0.62, -0.03); man.add(head, glass)
    const z = num('z', -120), you = visitorLight({ size: 0.7, power: 30 }); scene.add(man, you); man.position.set(num('mx', -1.5), num('my', 0.9), z - num('md', 8.5)); man.rotation.set(0.3, 2.5, 0.75); camera.position.set(0, num('cy', 0), z); camera.lookAt(0, num('cy', 0), z - 100)
    tick = (t, dt) => { man.rotation.z = 0.75 + t * 0.03; you.position.set(2.2 + Math.sin(t) * 0.4, 1.1, z - 9); hole.u.uYou.value.copy(you.position); canyon.update(t, dt, you.position) }
  }
  return { update(t, dt) { renderer.info.reset(); hole.u.uTime.value = t; tick(t, dt) }, render: () => view.render(scene, camera, (r) => hole.draw(r, camera)) }
}
