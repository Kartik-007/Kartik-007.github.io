// The end: behind the glass of his own monitor, where the first knock came from. The visitor knocks, he wakes, and he knocks back.
const NEARBY = 0.94, WAIT = 6, LONGEST = 1.6, CLOSEST = 0.24 // how much of the approach a knock can already land in; seconds until the knocks come by themselves; the most his answer may take, and the least between two of his knocks
// After the third knock he does what he did in the opening, on the same clock (`wake` in main.js): bolt upright at once, over his shoulder, back to the glass. Here he looks for longer before he leans in. In seconds.
const ROUND = [0.7, 1.05], BACK = [2, 2.9], LEAN = 4.4, SHOULDER = -1.15
// After the black: the words, the knocks once more, and then the card, this long after the last of them.
const WORDS_AT = 1.2, AGAIN = 4.7, CARD = 0.9
const CODE = ["const night = open('window')", '', 'for await (const sound of night) {', "  if (sound === 'knock') {", '    listen(sound)', '  }', '}'] // what stands on his screen (WORDS in room.js), seen from its back

/** The glass between the visitor and him, drawn over the whole picture: the monitor's inner edge, black outside it, his code from behind, a faint shine, and rings where it is knocked on. All sizes in page pixels. Far away it is only a white dot. */
function makeGlass(THREE) {
  const W = 1024, H = 384, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.setTransform(-1, 0, 0, 1, W, 0); x.font = '500 40px ui-monospace, Menlo, Consolas, monospace'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; CODE.forEach((l, i) => x.fillText(l, 30, 36 + i * 52))
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.NoColorSpace
  const u = { tCode: { value: map }, uView: { value: new THREE.Vector2(1, 1) }, uHalf: { value: new THREE.Vector2(1, 1) }, uR: { value: 1 }, uLip: { value: 1 }, uFill: { value: 0 }, uFlare: { value: 0 }, uYou: { value: new THREE.Vector2() }, uGhost: { value: 0 }, uCode: { value: new THREE.Vector4() }, uCursor: { value: 0 }, uShine: { value: 0 }, uDim: { value: 0 }, uAa: { value: 1 }, uLod: { value: 0 }, uRings: { value: false }, uRing: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 9, 0)) } }; let n = 0
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false,
    // Light adds and black covers. Where it covers, alpha goes to 0 so that no outlines of the room are drawn there.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 v; void main(){ v = uv - .5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */ `varying vec2 v; uniform sampler2D tCode; uniform vec2 uView, uHalf, uYou; uniform float uR, uLip, uFill, uFlare, uGhost, uCursor, uShine, uDim, uAa, uLod; uniform vec4 uCode, uRing[4]; uniform bool uRings;
void main(){ // it lies over every pixel, so each part is only worked out where it shows
  vec2 p = v * uView, q = abs(p) - uHalf + uR; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uR, h = 1. / uView.y; vec3 warm = vec3(1., .43, .13), add = vec3(uFill);
  if (d > uLip + uAa) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
  // his code, back to front, with the cursor waiting after it
  vec2 k = (p - uCode.xy) * uCode.zw; if (abs(k.x) < .5 && abs(k.y) < .5) add += uGhost * (textureLod(tCode, k + .5, uLod).r + uCursor * step(abs(k.x - .435), .009) * step(abs(k.y + .383), .048));
  // two pale streaks across the glass, and the visitor's own light in it
  float s = (p.x * .86 + p.y * .5) * h; if (s < -.36) add += uShine * (.0045 + .02 * uFlare) * smoothstep(-.62, .5, p.y * h) * (smoothstep(-.64, -.62, s) * smoothstep(-.45, -.49, s) + .7 * smoothstep(-.42, -.41, s) * smoothstep(-.36, -.38, s));
  vec2 y = (p - uYou) * h; float r2 = dot(y, y), b = max(0., 1. - r2 * mix(22., 6., uFlare)); add += uShine * warm * (.005 + .13 * uFlare) * b * b * b;
  // Knocks: the rings of the opening, seen from right behind the glass, so finer and wider. The visitor's are warm, his are white.
  if (uRings) for (int i = 0; i < 4; i++) { vec4 g = uRing[i]; if (g.z > 1.2) continue; vec2 e = (p - g.xy) * h; float l = length(e), power = abs(g.w), far = (.66 + .2 * power) * (1. - exp(-g.z * 3.4)); if (l > far + .08) continue;
    float an = atan(e.y, e.x), wob = 1.3 * sin(an * 2.), c = .8 * exp(-l * l * 900. - g.z * 9.);
    for (int j = 0; j < 3; j++) { float f = float(j), R = .02 + far * (1. - f * .2) - f * .012, w = (.0034 - .0008 * f + .003 * g.z) * (.5 + power), o = abs(l - R);
      if (R > .02 && o < .06) c += (smoothstep(w, w * .35, o) * smoothstep(.02, .4, .5 + .5 * sin(an * (3. + f) + fract(g.x * .37 + f * .61) * 6.28 + wob)) + .22 * exp(-o * 70.)) * (1. - .28 * f); }
    add += (g.w > 0. ? vec3(1.5, .7, .24) : vec3(.95)) * power * exp(-g.z * 3.6) * c; }
  float dim = uDim > .01 ? uDim * smoothstep(-.12, -.42, p.y * h) * smoothstep(.75, .1, abs(p.x) * h) : 0.; add *= 1. - dim; // so that the hint can be read over his lit sleeves
  if (d < -uAa) { gl_FragColor = vec4(add, dim); return; }
  // the inside of the frame: a dark lip that catches the light, most at the bottom, then nothing at all
  float open = smoothstep(uAa * .5, -uAa * .5, d), lip = smoothstep(uLip + uAa, uLip - uAa, d), side = .5 - .5 * clamp(p.y / uHalf.y, -1., 1.), line = smoothstep(uAa * 1.6, 0., abs(d - uAa)) + .5 * smoothstep(uAa * 1.3, 0., abs(d - uLip * .55));
  vec3 rim = uShine * lip * ((.004 + .012 * side) * mix(vec3(1.), warm, .5) + line * (.03 + .05 * side) + warm * uFlare * (.05 + .1 * side) * (.4 + line) * exp(-sqrt(r2) * 1.6));
  gl_FragColor = vec4(mix(rim, add, open), 1. - open * (1. - dim));
}` }))
  mesh.frustumCulled = false; mesh.renderOrder = 50; mesh.raycast = () => {}; mesh.name = 'glass'; mesh.visible = false; // Everything the frame covers is shut off before the room is drawn, so that a small picture is also a quick one: four flat pieces round the opening, right in front of the lens.
  const uHole = { value: new THREE.Vector2(1, 1) }, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1], 3)); g.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7])
  const mask = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uHole }, colorWrite: false, side: THREE.DoubleSide, vertexShader: 'uniform vec2 uHole; void main(){ gl_Position = vec4(position.xy * mix(uHole, vec2(1.), position.z), -.999, 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(0.); }' })); mask.frustumCulled = false; mask.renderOrder = -9; mask.raycast = () => {}; mask.name = 'glass mask'; mesh.add(mask)
  return { uHole, mesh, u, /** x, y in page pixels from the middle. power below 0: his, white. */ ring(x, y, power) { u.uRing.value[n++ % 4].set(x, y, 0, power) }, tick(dt) { u.uRings.value = false; for (const r of u.uRing.value) if ((r.z += dt) < 1.2) u.uRings.value = true }, still() { for (const r of u.uRing.value) r.z = 9 } }
}

/** film: everything the scenes share, handed over by main.js. Things that change identity are read through it every time: film.ch (this scene's own state, new on every go()), film.T, film.city, film.rec. */
export function makeHome(film) {
  const { THREE, A, fig, room, ocean, snow, score, view, renderer, camera, cam, I, V, W, UP, tmp, youRoom, youA, SAMPLE, LINES, coach, $, say, shoot, depth, put, seat, outdoors, veil, slim, lens, inkU, clamp, lerp, ss, damp } = film
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, glass = makeGlass(THREE), u = glass.u, seen = V(), surround = room.group.getObjectByName('surround'); A.add(glass.mesh) // `warm` in main.js prepares it with everything else in the room
  /** Three knocks as seconds from the first, no closer together and no longer than he can knock. */
  const rhythm = (times) => { let t = times.slice(0, 3).map((v) => v - times[0]); while (t.length < 3) t.push((t.at(-1) || 0) + 0.5); const k = Math.min(1, LONGEST / t[2]); t = t.map((v) => v * k); const a = clamp(t[1], CLOSEST, LONGEST - CLOSEST); return [0, a, clamp(t[2], a + CLOSEST, LONGEST)] }
  /** The visitor's very first knocks, as he heard them. */
  const remembered = () => rhythm((film.rec.knocks.length >= 3 ? film.rec : SAMPLE).knocks.map((k) => k.t))
  /** He fills half the picture here, so he is drawn before the room and nothing behind him has to be. */
  const first = (on) => { for (const m of fig.skins) m.renderOrder = on ? -4 : 0 }
  const end = $('end'), word = $('word'), card = end.querySelector('.last')
  $('knock-back').addEventListener('pointerdown', () => score.knock('glass', 0.5))
  return {
  home: {
    enter({ jumped } = {}) {
      // The moon stands behind the monitor. With the wall gone it falls through the glass on him, which the walls' shadows (layer 3) would stop.
      put(A); depth(0.05, 900); outdoors(false); lens(); room.group.visible = true; room.hideWall(1); surround.visible = false; room.setWindow(0); room.lamp.set(0); room.flash(0); room.screen.ghost(0); snow.points.visible = false; if (film.city) film.city.group.visible = false; ocean.group.visible = true
      youA.visible = false; youRoom.visible = true; youRoom.glow.visible = false; renderer.shadowMap.autoUpdate = true; inkU.uScratch.value = 0.5; glass.mesh.visible = true; glass.still()
      fig.suit = 0; first(true); fig.ease = 0.8; fig.look(0, 0); seat(V(-1.1, 0.62, -0.72), 0); fig.pose('sleep'); if (!jumped) { veil.a = veil.to = 0; view.u.uVeil.value.setScalar(0) }
      Object.assign(film.ch, { stage: 'dot', q: 0, times: [], auto: null, flare: 0, jolt: 0, side: 1, near: 0, wake: 0, last: 0, moon: room.moon.intensity }); room.moon.intensity *= 0.35; room.moon.shadow.camera.layers.disable(3); I.wheel = 0
      end.hidden = card.hidden = true; word.textContent = ''; word.className = 'off'; score.mix('silence', 0.3); score.energy = 0; score.clock = false; say(''); this.update(1e-4)
    },
    /** One knock on our side of the glass. Never more than three. */
    knock(x, y, own = true) {
      const s = film.ch, n = s.times.push(s.t); s.last = s.t; s.flare = 1; if (!calm) s.jolt = 0.35; score.knock('glass', 0.95); score.knock('glass', 0.9, 0, true); this.ripple(x, y, 0.8)
      fig.ease = [0.22, 0.4, 0.3][n - 1]; fig.pose(['stir1', 'stir2', 'listen'][n - 1]); if (own) coach.count(n); if (n === 3) { coach.learn('knock'); s.stage = 'awake'; s.at = s.t; s.beat = rhythm(s.times); score.rhythm = s.beat }
    },
    /** Rings on the glass at a place on the screen, x and y from -1 to 1. power below 0: his. */
    ripple(x, y, power) { glass.ring((x * innerWidth) / 2, (y * innerHeight) / 2, power) },
    /** His knuckles, right in front of us: the low dry knock of the opening, heavier, with the pane ringing under it. */
    thud() {
      score.knock('glass', 0.6); if (!score.ctx) return
      const t = score.ctx.currentTime, d = score.dry, hit = (f, a, len, to) => score.tone('sine', f, score.env(d, t, a, 0.002, len), t, len + 0.05, to); hit(88, 0.95, 0.26, 48); hit(118, 0.7, 0.2, 66); hit(236, 0.4, 0.09, 150); hit(740, 0.12, 0.13, 700); score.hiss('bandpass', 420, 0.9, score.env(d, t, 1, 0.001, 0.055), t, 0.1)
    },
    tap() { const s = film.ch; if (s.stage === 'dark' || (s.stage === 'dot' && s.q > NEARBY)) { if (s.stage === 'dot') s.stage = 'dark'; s.auto = null; if (!s.times.length || s.t - s.last > 0.09) this.knock(I.x, I.y) } },
    update(dt) {
      const s = film.ch, tall = slim(), w = innerWidth, h = innerHeight
      // The approach: held it is quicker, left alone it still comes.
      if (s.stage === 'dot') { s.q = Math.min(1, s.q + dt / lerp(3.4, 2.05, I.push)); if (s.q >= 1) s.stage = 'dark' } else s.q = Math.min(1, s.q + dt / 2)
      if (s.stage === 'dark') {
        if (!s.here) { s.here = s.t; s.last = Math.max(s.last, s.t); score.mix('dark', 2.5) }
        if (!s.auto && s.t - s.last > WAIT) { s.auto = remembered().slice(s.times.length); const t0 = s.auto[0]; s.auto = s.auto.map((v) => s.t + v - t0); coach.count(null) } // nobody there: the first knocks come back by themselves
        if (!s.auto) { coach.count(s.times.length); if (!s.times.length || s.t - s.last > 3) coach.ask('knock') } // the same words and rings as at the very start
        if (s.auto && s.t >= s.auto[0]) { s.auto.shift(); this.knock(0.12, 0.1, false) }
      }
      if (s.stage === 'awake') {
        const t = s.t - s.at, back = ss(...BACK, t); fig.look(SHOULDER * (ss(...ROUND, t) - back), 0.02 + 0.03 * back * (1 - ss(LEAN, LEAN + 0.5, t))); if (t > LEAN && !s.leans) { s.leans = true; fig.ease = 0.85; fig.pose('rap') }
        if (t > LEAN + 1.3) { s.stage = 'answer'; s.at = s.t; s.raps = [...s.beat]; s.hits = s.beat.map((v) => v + (fig.rapHit || 0)); if (calm) s.jolt = 0 }
      }
      if (s.stage === 'answer') {
        const t = s.t - s.at; while (s.raps.length && t >= s.raps[0] - 1e-6) { s.raps.shift(); fig.rap() }
        if (t >= s.hits[0] - 1e-6) { // his knuckles are on our screen
          s.hits.shift(); this.thud(); fig.rapPoint(seen).project(camera); this.ripple(seen.x, seen.y, -1); s.side = -s.side; if (!calm) s.jolt = 1; s.pulse = 1
          if (!s.hits.length) this.cut()
        }
      }
      if (s.stage === 'black' || s.stage === 'end') this.after()
      this.look(dt, tall, w, h)
    },
    /** Black, on the very frame of his last knock. The page in front goes black with it, so nothing at all is left. */
    cut() { const s = film.ch; s.stage = 'black'; s.at = s.t; veil.a = veil.to = 1; view.u.uVeil.value.setScalar(0); word.textContent = ''; word.className = 'off'; card.hidden = true; end.hidden = false; score.mix('off', 0.03); depth(0.05, 0.06) }, // with nothing in reach of the camera, black costs nothing
    after() {
      const s = film.ch, t = s.t - s.at, last = AGAIN + s.beat[2]
      if (t > WORDS_AT && !s.said) { s.said = true; word.textContent = LINES.end; word.className = ''; score.resolve(); this.hush() }
      if (t > AGAIN - 0.7 && !s.fades) { s.fades = true; score.quiet(0.9) } // the last knocks stand alone
      if (t > AGAIN && !s.again) { s.again = true; s.beat.forEach((v) => score.knock('glass', 0.5, v, true)) }
      if (t > last + CARD - 0.5) word.className = 'off'
      if (t > last + CARD && s.stage !== 'end') { s.stage = 'end'; card.hidden = false; card.classList.remove('rise'); void card.offsetWidth; card.classList.add('rise'); $('knock-back').focus({ preventScroll: true }) }
    },
    /** The film's last chord, held far back: resolve() is written to fill the room, and here it only has to be there. */
    hush() { if (!score.ctx) return; const t = score.ctx.currentTime; for (const [l, v] of [['organ', 0.12], ['pad', 0.14], ['bass', 0.16], ['lead', 0.22]]) { const g = score.bus[l].gain; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, l === 'lead' ? 0.02 : 0.9) } },
    /** The camera, the light and the glass. */
    look(dt, tall, w, h) {
      const s = film.ch, on = s.stage === 'awake' || s.stage === 'answer', close = s.stage === 'answer' || (s.stage === 'awake' && s.t - s.at > LEAN + 0.1); s.near = damp(s.near, close ? 1 : 0, 3.2, dt); s.wake = damp(s.wake, on ? 1 : 0, 2.2, dt); s.flare *= Math.exp(-dt * 3.2); s.jolt *= Math.exp(-dt * 11); s.pulse = (s.pulse || 0) * Math.exp(-dt * 9)
      // Everything small on black: the lens itself, not the page, makes it small, so the pen lines stay as fine as ever.
      const small = 1.5 / (h / 2), g = ss(0.05, 1, s.q) ** 2.3, k = s.q >= 1 ? 1 : lerp(small, 1, g); if (camera.zoom !== k) { camera.zoom = k; camera.updateProjectionMatrix() }
      const n = s.near, j = s.jolt, fast = film.T
      cam.p.copy(W(-1.1 + (tall ? 0.045 - 0.055 * n : 0) - I.sx * 0.028 + j * s.side * 0.006 + Math.sin(fast * 70) * 0.0025 * j, 1.2 + I.sy * 0.018 + Math.cos(fast * 63) * 0.0035 * j - 0.03 * n, (tall ? -2.05 - 0.2 * n : -1.98) - 0.022 * j))
      cam.l.copy(W(-1.1 + (tall ? 0.03 - 0.05 * n : 0) + I.sx * 0.02, 1.08 + 0.11 * n + I.sy * 0.03, 0)); cam.up.copy(UP); cam.fov = tall ? 44 : 46; shoot(dt, Infinity)
      // The visitor's light, close behind the glass. It keeps out of his face when he leans in, which stays a shadow.
      const f = s.flare; youRoom.position.set(-1.1 - I.sx * 0.22 + 0.1 * n, 1.3 + I.sy * 0.1 + 0.22 * n, lerp(-1.5, -1.6, n)); youRoom.light.intensity = 0.07 + 0.05 * s.times.length * (1 - s.wake) + f * 0.7 + s.wake * 0.16 + s.pulse * 0.12
      room.moon.intensity = s.moon * (0.35 + 0.4 * f); // the room's own flash would come from behind him: here all light comes through the glass
      room.screen.set(Math.min(0.47, 0.1 + 0.07 * s.times.length + 0.16 * s.wake))
      // The glass. Small, it has the shape of a monitor; by the time it is the whole view it has the shape of the visitor's own screen.
      const m = 0.02 * Math.min(w, h), hw = Math.min(w / 2, (h / 2) * 1.777), own = ss(0.2, 0.95, k), X = (lerp(hw, w / 2, own) - m) * k, Y = (lerp(hw / 1.777, h / 2, own) - m) * k; u.uView.value.set(w, h); u.uHalf.value.set(Math.max(1.5, X * ss(0, 0.004, g) + 1.5 * (1 - ss(0, 0.004, g))), Math.max(1.5, Y)); u.uR.value = Math.min(u.uHalf.value.x, u.uHalf.value.y, Math.max(1.5, m * 1.3 * k)); u.uLip.value = Math.max(0.01, m * 0.75 * k); glass.uHole.value.set(Math.min(1, ((u.uHalf.value.x + u.uLip.value + 2) * 2) / w), Math.min(1, ((u.uHalf.value.y + u.uLip.value + 2) * 2) / h))
      u.uFill.value = (1 - ss(1.5, 34, u.uHalf.value.y)) ** 2; u.uFlare.value = f; u.uYou.value.set((I.sx * w) / 2, (I.sy * h) / 2); u.uShine.value = ss(0.05, 0.6, k); u.uGhost.value = 0.05 * ss(0.3, 1, k) * (1 - 0.45 * n) * (1 + f); u.uCursor.value = film.T % 1.06 < 0.53 ? 1 : 0
      const cw = (tall ? w * 0.8 : Math.min(w * 0.36, h * 0.62)) * k; u.uCode.value.set(tall ? w * 0.03 * k : -(Math.min(w, h * 2.1) * 0.27) * k, h * 0.24 * k, 1 / cw, 1 / (cw * 0.375)); u.uAa.value = h / view.rt.height; u.uLod.value = Math.max(0, Math.log2((1024 * u.uAa.value) / cw)); glass.tick(dt); u.uDim.value = damp(u.uDim.value, s.stage === 'dark' && s.t - s.last < 30 && s.times.length < 3 ? 0.72 : 0, 4, dt)
    },
    leave() {
      const s = film.ch; lens(); camera.zoom = 1; camera.updateProjectionMatrix(); glass.mesh.visible = false; room.hideWall(0); room.flash(0); glass.still(); room.moon.intensity = s.moon; room.moon.shadow.camera.layers.enable(3); youRoom.glow.visible = true; snow.points.visible = true; inkU.uScratch.value = 1; fig.look(0, 0); fig.ease = 0.8; first(false); veil.to = 0; end.hidden = card.hidden = true; word.textContent = ''; score.clock = true
    },
  },
  }
}
