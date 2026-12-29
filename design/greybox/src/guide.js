// Things that tell you where you are and where you could go: the snow that rises over New York, and signs at the edge of the screen in space.
import * as THREE from 'three'
import { clamp, rnd, TAU } from './util.js'

/** A tall, slowly turning column of snow that falls upwards. `group.position` is its foot. u.uA: how clearly it shows. */
export function makeUpdraft({ height = 1100, radius = 28, count = 1900 } = {}) {
  const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(count * 4); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = count
  for (let i = 0; i < count; i++) a.set([rnd(i * 3.1), rnd(i * 7.7 + 2), rnd(i * 1.3 + 9), rnd(i * 5.9 + 4)], i * 4); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4))
  const u = { uT: { value: 0 }, uA: { value: 0 }, uYou: { value: new THREE.Vector3(0, -1e5, 0) } }
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, // a flake also wipes out the outlines behind it, like the snow does
    vertexShader: /* glsl */ `attribute vec4 aR; uniform float uT, uA; uniform vec3 uYou; varying vec2 vQ; varying vec4 vC;
void main(){ float speed = mix(.05, .11, aR.w), y = fract(aR.y + uT * speed), ring = aR.x < .7 ? 1. : sqrt(aR.z), a = aR.z * ${TAU.toFixed(5)} + y * 11. + uT * .35 * (.6 + aR.w), R = ${radius.toFixed(1)} * ring * mix(.75, 1.9, y * y);
  vec3 foot = vec3(cos(a) * R, y * ${height.toFixed(1)}, sin(a) * R), up = normalize(vec3(-sin(a) * .16 * ring, 1., cos(a) * .16 * ring));
  vec4 p = modelMatrix * vec4(foot, 1.); vec3 look = p.xyz - cameraPosition; float d = length(look); vec3 side = normalize(cross(up, look)); float w = max((.13 + .16 * aR.w) * clamp(d / 60., .2, 1.), d * .0011), l = mix(5., 17., aR.w) * (.6 + .6 * y) * clamp(d / 90., .12, 1.);
  p.xyz += side * position.x * w + up * position.y * l; vQ = position.xy; float near = clamp(1. - distance(p.xyz, uYou) / 60., 0., 1.); vC = vec4(mix(vec3(.82), vec3(1.2, .66, .3), near * near), uA * smoothstep(0., .03, y) * smoothstep(1., .55, y) * smoothstep(4., 30., d)); gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying vec2 vQ; varying vec4 vC; void main(){ float taper = sin(vQ.y * 3.14159); if (abs(vQ.x) > taper) discard; gl_FragColor = vC; }` }))
  m.frustumCulled = false; m.renderOrder = 7; m.name = 'updraft'; const group = new THREE.Group(); group.add(m); group.userData = { radius, height }
  return { group, u, radius, inside: (p) => Math.hypot(p.x - group.position.x, p.z - group.position.z) < radius * 1.5 }
}

const v = new THREE.Vector3()
/**
 * One sign for each place. On screen it sits over the place; off screen it waits at the nearest edge with an arrow. Always clickable.
 * put({ pos, on, k }): k from 0 to 1 fills the line under the name while you head there.
 */
export function makeSigns(root, onPick) {
  const all = new Map(), taken = []
  const make = (id, name, kind) => { const e = document.createElement('button'); e.type = 'button'; e.tabIndex = -1; e.className = 'sign'; const arrow = document.createElement('i'), b = document.createElement('b'), small = document.createElement('small'), bar = document.createElement('u'); arrow.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M3.5 12.6C8 11.7 13 12.2 19 11.8M13.2 5.6c1.8 2.6 3.9 4.6 6.6 6.2-2.7 1.5-4.8 3.500-6.200 6.700"/></svg>'; b.textContent = name; small.textContent = kind; b.append(small, bar); e.append(arrow, b); e.onclick = () => onPick(id); root.append(e); const s = { e, arrow, bar, w: 0, h: 0 }; all.set(id, s); return s }
  return {
    begin() { taken.length = 0 },
    put(id, name, kind, pos, camera, { on = true, k = 0, edge = true } = {}) {
      const s = all.get(id) || make(id, name, kind); if (!s.w && on) { s.w = s.e.offsetWidth; s.h = s.e.offsetHeight }
      v.copy(pos).applyMatrix4(camera.matrixWorldInverse); const behind = v.z > -0.1; let x = v.x * camera.projectionMatrix.elements[0], y = v.y * camera.projectionMatrix.elements[5]; const w = Math.max(0.1, Math.abs(v.z)); x /= w; y /= w
      const W = innerWidth, H = innerHeight, mx = 1 - (s.w / 2 + 26) / (W / 2), top = 1 - 168 / H, low = 1 - (W < 720 ? 460 : 330) / H, out = behind || Math.abs(x) > mx || y > top || y < -low
      if (behind) { const l = Math.hypot(x, y) || 1; x = (x / l) * 9; y = (y / l) * 9 }
      const show = on && (!out || edge); if (s.shown !== show) { s.shown = show; s.e.classList.toggle('show', show) } if (!show) return
      let turn = 0; if (out) { const q = Math.max(Math.abs(x) / mx, y > 0 ? y / top : -y / low, 1e-3); turn = Math.atan2(-y * H, x * W); x /= q; y /= q; if (W > 720 && y < -low + 0.02 && Math.abs(x) < 0.45) x = x < -0.05 ? -0.45 : 0.45 }
      let X = ((x + 1) / 2) * W, Y = ((1 - y) / 2) * H; for (const [a, b, c] of taken) if (Math.abs(X - a) < (s.w + c) / 2 + 8 && Math.abs(Y - b) < s.h + 4) Y = b + (Y >= b ? 1 : -1) * (s.h + 6); taken.push([X, Y, s.w])
      if (s.out !== out) { s.out = out; s.e.classList.toggle('edge', out) } s.e.style.transform = `translate(${X.toFixed(1)}px, ${Y.toFixed(1)}px) translate(-50%, -50%)`; if (out) s.arrow.style.rotate = `${turn.toFixed(2)}rad`; if (s.k !== k) { s.k = k; s.bar.style.scale = `${clamp(k).toFixed(3)} 1` }
    },
    hide() { for (const s of all.values()) if (s.shown) { s.shown = false; s.e.classList.remove('show') } },
  }
}
