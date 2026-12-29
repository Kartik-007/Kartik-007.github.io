// The film. One continuous shot in six scenes, moved along only by what the visitor does.
import * as THREE from 'three'
import { InkView, Pace, Warmer, tickInk, inkU, visitorLight } from './ink.js'
import { Score } from './audio.js'
import { Ocean, Doors, makeGate, R0, STEP, DEPTH, Z_END, walkTo, rate, sunAt } from './ocean.js'
import { makeCampus, CAMPUS, snowAt } from './uiuc.js'
import { makeBiz } from './biz.js'
import { makeAgility } from './agility.js'
import { makeDeloitte } from './deloitte.js'
import { makeFigure, strideLength } from './figure.js'
import { makeRoom } from './room.js'
import { makeCity, makeSnow } from './city.js'
import { makeHole, makeCanyon } from './space.js'
import { makeEarth, makeYears } from './planets.js'
import { makeWorlds } from './worlds.js'
import { makeShip } from './ship.js'
import { makeEdge } from './edge.js'
import { makeHome } from './home.js'
import { makeCursor } from './cursor.js'
import { makeSigns } from './guide.js'
import { clamp, lerp, ss, damp, TAU } from './util.js'
import { perform, rootAt, feetAt, chairAt, cameraAt, cameraUp, cameraDown, cameraFollow, RESTS, LANDINGS, RISE, GLASS, OPEN, LIFT, SUIT, FLY, END } from './walk.js'
import { READS, JOBS, LINES, HINTS, MONTHS, monthName, PROJECTS, CHAPTERS, NOTES } from './story.js'

const $ = (id) => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), sleep = (ms = 0) => new Promise((r) => setTimeout(r, ms))
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

// ---------------------------------------------------------------- stage
const renderer = new THREE.WebGLRenderer({ canvas: $('film'), antialias: false, depth: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true
const view = new InkView(renderer), doors = new Doors(renderer), camera = new THREE.PerspectiveCamera(42, 1, 0.1, 9000), score = new Score()
const A = new THREE.Scene(), B = new THREE.Scene(); let scene = A, before = null; const pace = new Pace(renderer, view); doors.main = view
const fig = makeFigure(), room = makeRoom({ reads: READS }), snow = makeSnow(), ocean = new Ocean(), hole = makeHole(renderer), canyon = makeCanyon({ length: 900, radius: 34, seed: 1 }), ship = makeShip(), yearsWorld = makeYears(), earth = makeEarth()
let city = null, worlds = null, campus = null, jobs = []; const plainVisor = fig.visor.material
const HOME = V(1745, 60, 690); room.group.position.copy(HOME); room.group.rotation.y = Math.PI / 2; room.group.updateMatrixWorld(true)
const W = (x, y, z) => room.group.localToWorld(V(x, y, z)), WQ = room.group.quaternion.clone()
const youRoom = visitorLight({ size: 0.42, power: 1, cast: true }), youA = visitorLight({ size: 2.4, power: 30 }), youB = visitorLight({ size: 2.4, power: 30 })
room.group.add(youRoom); const keyA = new THREE.DirectionalLight(0xffffff, 0), fillA = new THREE.AmbientLight(0xffffff, 0); keyA.position.set(-0.5, 0.9, 0.7)
A.add(room.group, snow.points, youA, keyA, fillA)
const GATE = Z_END - 600 // where the last flight, to the black hole, begins: well past everything else there is to visit
canyon.group.position.set(0, R0, GATE - 12); canyon.group.visible = false; hole.centre.set(0, R0, GATE - 1560); // Space, as you see it coming up from Earth: Earth under you, the ship on the left, the years on the right, and the black hole straight ahead with nothing in the way.
const HUB = V(0, R0, Z_END + 260), START = V(0, 46, 330).add(HUB), SHIP = V(-196, 6, -70).add(HUB), OPEN_SPACE = V(130, 0, -300).add(HUB); ship.group.position.copy(SHIP); ship.group.rotation.y = 0.2; ship.group.updateMatrixWorld(true)
const dust = makeSnow({ count: 2600 }); dust.fall = 0; dust.box = 170; dust.alpha = 0.75
yearsWorld.mesh.position.copy(HUB).add(V(620, 40, -700)); yearsWorld.mesh.scale.setScalar(140); earth.mesh.position.copy(HUB).add(V(0, -560, -450)); earth.mesh.scale.setScalar(420); yearsWorld.u.uSun.value.set(0.55, 0.5, 0.8).normalize(); earth.u.uSun.value.set(-0.75, 0.75, 0.3).normalize(); yearsWorld.face(START.clone().sub(yearsWorld.mesh.position)); earth.horizon(V(0, 0, -1), -0.12) // New York is just under him
// The hole is drawn a little larger from far off, so it fills the view from Earth, and is its true size by the time the last flight begins.
const sizeHole = () => { hole.scale = 60 * lerp(1, 1.28, clamp((camera.position.distanceTo(hole.centre) - 1560) / 1190)) }; hole.scale = 60
B.add(dust.points, ship.group, yearsWorld.mesh, earth.mesh, ocean.group, youB, canyon.group, canyon.lights)

function fit() { // drawn at the screen's own sharpness; line and dot sizes follow the 3.6 million pixels the film was drawn for
  const w = innerWidth, h = innerHeight, own = clamp(Math.min(devicePixelRatio, Math.sqrt(6.4e6 / (w * h))), 0.5, 2), pen = clamp(Math.min(devicePixelRatio, Math.sqrt(3.6e6 / (w * h))), 0.5, 2)
  view.setSize(w, h, own, w * pen | 0); doors.setSize(w * pen | 0, h * pen | 0); hole.setSize(w, h, own); camera.aspect = w / h; camera.updateProjectionMatrix()
}
addEventListener('resize', fit); fit()

// ---------------------------------------------------------------- what the visitor does
const I = { x: 0, y: 0, hold: false, push: 0, back: 0, wheel: 0, moved: 0, keys: {}, sx: 0, sy: 0, park: false, held: 0, touch: false }
const aim = (e) => { I.x = (e.clientX / innerWidth) * 2 - 1; I.y = 1 - (e.clientY / innerHeight) * 2; I.moved = 0.25 }
const film = $('film')
// One rule: hold and you're the light, let go and you can choose. While you hold, the buttons fade and can't be hit.
// When you let go and move onto the controls, the light parks, he steadies, and you get an ordinary arrow.
const cursor = $('cursor'), spark = makeCursor($('spark')), body = document.body
addEventListener('pointermove', (e) => {
  const onFilm = e.target === film; if (onFilm) aim(e); I.park = !onFilm; I.touch = e.pointerType === 'touch'; cursor.hidden = I.touch; spark.move(e.clientX, e.clientY, e.timeStamp); body.classList.toggle('choosing', !onFilm)
  if (onFilm && I.touch) C[now].drag?.(e)
})
document.documentElement.addEventListener('pointerleave', () => { I.park = true; cursor.hidden = true })
addEventListener('click', (e) => { if (e.target.closest?.('button')) { I.x = I.y = I.sx = I.sy = 0 } })
film.addEventListener('pointerdown', (e) => { aim(e); I.hold = true; I.touch = e.pointerType === 'touch'; spark.knock(); score.start(); film.setPointerCapture?.(e.pointerId); if (C[now].tap?.(e) === true) I.hold = false })
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { I.hold = false; C[now].drop?.(); const over = document.elementFromPoint(e.clientX, e.clientY); I.park = !!over && over !== film; body.classList.toggle('choosing', I.park) }); addEventListener('blur', () => { I.hold = false; C[now].drop?.(); I.keys = {} }); addEventListener('contextmenu', (e) => e.target === film && e.preventDefault())
addEventListener('wheel', (e) => { if (e.target === film) I.wheel = clamp(I.wheel + clamp(e.deltaY, -120, 120) / 260, -1.4, 1.4) }, { passive: true })
addEventListener('keydown', (e) => {
  if (!$('facts').hidden || !$('end').hidden || e.metaKey || e.ctrlKey || e.altKey) return
  const onButton = document.activeElement?.matches?.('button, a'); if (onButton && (e.key === ' ' || e.key === 'Enter')) return
  if (e.key === 'Escape') { if (now === 'inside') leaveWorld(); else if (now === 'room') C.room.closeShelf() }
  if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault(); if (e.repeat) return
  I.keys[e.key.toLowerCase()] = true; if (e.key === ' ' || e.key === 'Enter') { score.start(); I.hold = true; if (C[now].tap?.() === true) I.hold = false }
})
addEventListener('keyup', (e) => { I.keys[e.key.toLowerCase()] = false; if (e.key === ' ' || e.key === 'Enter') { I.hold = false; C[now].drop?.() } })
function readInput(dt) {
  const k = I.keys, kx = (k.arrowright || k.d ? 1 : 0) - (k.arrowleft || k.a ? 1 : 0), ky = (k.arrowup || k.w ? 1 : 0) - (k.arrowdown || k.s ? 1 : 0)
  if (kx || ky) { I.x = clamp(I.x + kx * dt * 1.6, -0.9, 0.9); I.y = clamp(I.y + ky * dt * 1.6, -0.9, 0.9); I.moved = 0.25; I.byKey = true } else if (I.byKey) { I.x = damp(I.x, 0, 2.5, dt); I.y = damp(I.y, 0, 2.5, dt); if (I.moved > 0.2) I.byKey = Math.abs(I.x) + Math.abs(I.y) > 0.02 }
  if (I.park && !I.hold && !kx && !ky && (now === 'city' || now === 'ship')) { I.x = damp(I.x, 0, 4, dt); I.y = damp(I.y, 0, 4, dt) } // choosing: fly straight and level
  I.held = I.hold ? I.held + dt : 0; body.classList.toggle('flying', I.held > 0.18)
  I.moved = Math.max(0, I.moved - dt); I.wheel = damp(I.wheel, 0, 3, dt); I.sx = damp(I.sx, I.x, 9, dt); I.sy = damp(I.sy, I.y, 9, dt)
  I.push = damp(I.push, Math.max(I.hold ? 1 : 0, clamp(I.wheel * 1.6)), I.hold ? 3.2 : 4.5, dt); if (I.push < 0.004) I.push = 0; I.back = clamp(-I.wheel * 1.6)
}
const spray = (x, y, z, power) => { const r = Math.random; ocean.drops.add(x, y, z, (r() - 0.5) * 1.6, 1.4 + r() * 3 * power, (r() - 0.5) * 1.6, 0.02 + r() * 0.035) }
const steer = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.07) ** 1.5

// ---------------------------------------------------------------- words on screen
let lineTimer, hintNow = null
function say(text, secs = 7) { clearTimeout(lineTimer); const l = $('line'); l.classList.add('off'); if (!text) return; lineTimer = setTimeout(() => { l.textContent = ''; for (const s of [text].flat()) { const e = document.createElement('span'); e.textContent = s; l.append(e) } l.classList.remove('off'); if (secs) lineTimer = setTimeout(() => l.classList.add('off'), secs * 1000) }, l.textContent ? 420 : 0) }
function hint(text) { if (text === hintNow) return; hintNow = text; const h = $('hint'); h.classList.toggle('off', !text); if (text) h.textContent = text }
const labels = new Map()
function label(id, pos, on) {
  let e = labels.get(id); if (!e) { const p = PROJECTS[id], g = ship.gates.find((g) => g.id === id); e = document.createElement(g ? 'button' : 'div'); e.className = 'label'; if (g) { e.type = 'button'; e.tabIndex = -1; e.onclick = () => pick(g) } e.innerHTML = `${p.name}<small>${p.kind}</small>`; $('labels').append(e); labels.set(id, e) }
  const q = pos.clone().project(camera); if (q.y > 0.78 && q.y < 1.25) q.y = 0.78 // keep clear of the top bar
  const show = on && q.z < 1 && Math.abs(q.x) < 0.95 && Math.abs(q.y) < 0.9; e.style.opacity = show ? 1 : 0; e.style.pointerEvents = show && e.onclick ? 'auto' : 'none'; if (show) e.style.transform = `translate(${((q.x + 1) / 2) * innerWidth}px, ${((1 - q.y) / 2) * innerHeight}px) translate(-50%, -120%)`
}
const signs = makeSigns($('labels'), (id) => (id === 'up' ? goUp() : pick(PLACES.find((p) => p.id === id))))
const hideLabels = () => { signs.hide(); for (const e of labels.values()) { e.style.opacity = 0; e.style.pointerEvents = 'none' } }
for (const c of CHAPTERS) { const b = document.createElement('button'); b.type = 'button'; b.textContent = c.name; b.dataset.id = c.id; b.setAttribute('aria-label', c.name); b.onclick = () => { b.blur(); score.start(); jump(c.id) }; $('chapters').append(b) }
const PLACES = [{ id: 'ship', name: 'The ship', kind: 'What he built' }, { id: 'canyon', name: 'The black hole', kind: 'The way home' }, { id: 'water', name: 'The years', kind: 'His career', mesh: yearsWorld.mesh }, { id: 'city', name: 'Earth', kind: 'Back to New York', mesh: earth.mesh }]
for (const g of [...ship.gates, ...PLACES]) { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = g.id; b.textContent = PROJECTS[g.id]?.name || g.name; b.classList.toggle('place', !g.group); b.onclick = () => { b.blur(); pick(g) }; $('dock').append(b) }
const pick = (g) => { if (now === 'ship' && !ch.trip) ch.to = g }
const PART = { room: 'room', city: 'city', climb: 'city', water: 'water', ship: 'ship', canyon: 'canyon', home: 'home', letgo: 'canyon' }
function mark(id) {
  const part = PART[id]; if (part) for (const b of $('chapters').children) { b.setAttribute('aria-current', b.dataset.id === part); b.classList.toggle('seen', seen.has(b.dataset.id)) }
  const n = NOTES[id]; if (n) { $('n-title').textContent = { climb: 'Leaving Earth', inside: 'Inside a project' }[id] || CHAPTERS.find((c) => c.id === id).name; $('n-play').textContent = n.play; $('n-later').textContent = n.later; $('n-judge').textContent = n.judge }
}

// ---------------------------------------------------------------- camera
const cam = { p: V(), l: V(), up: V(0, 1, 0), fov: 42 }, eye = { p: V(), l: V(), up: V(0, 1, 0), fov: 42 }
function shoot(dt, k = 5) { // k = Infinity: go there at once
  const f = k === Infinity ? 1 : 1 - Math.exp(-k * dt); eye.p.lerp(cam.p, f); eye.l.lerp(cam.l, f); eye.up.lerp(cam.up, f).normalize(); eye.fov = lerp(eye.fov, cam.fov, f)
  camera.position.copy(eye.p); camera.up.copy(eye.up); camera.lookAt(eye.l); const tall = camera.aspect < 0.8 ? 1.42 : 1, fov = Math.min(100, eye.fov * tall); if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() } camera.updateMatrixWorld()
}
const depth = (near, far) => { if (camera.near !== near || camera.far !== far) { camera.near = near; camera.far = far; camera.updateProjectionMatrix() } }
const veil = { a: 0, to: 0, k: 2 }, veilTo = (a, k = 2, shade = 0) => { veil.to = a; veil.k = k; if (shade !== null) view.u.uVeil.value.setScalar(shade) }
const P = V(), fwd = V(), tmp = V(), tmp2 = V(), Q = new THREE.Quaternion(), E = new THREE.Euler()
let T = 0, clockT = 0, now = 'room', ch = {}
const seen = new Set()
/** Which parts of the second scene are on stage: 'sea' or 'space'. */
function stageB(which) { const sp = which === 'space'; put(B); ocean.group.visible = !sp; dust.points.visible = ship.group.visible = yearsWorld.mesh.visible = earth.mesh.visible = canyon.group.visible = canyon.lights.visible = sp; before = sp ? drawHole : null; renderer.shadowMap.autoUpdate = false }
function go(id, data = {}) { seen.add(id); C[now].leave?.(id); now = id; ch = { t: 0 }; fig.visor.material = ['canyon', 'letgo'].includes(id) ? hole.visorMaterial : plainVisor; mark(id); hideLabels(); C[id].enter(data) }
let jumping = false
async function jump(id) {
  if (jumping) return; jumping = true; closeSheets(); veilTo(1, 9); await sleep(420); while (!ready) await sleep(60)
  $('project').hidden = $('date').hidden = true; lens(); score.reset(); say(''); hint(''); go(id, { jumped: true }); veilTo(0, 1.6, null); jumping = false
}
const put = (s) => { scene = s; if (s === A) before = null; if (fig.root.parent !== s) s.add(fig.root) }
function outdoors(on) { room.group.visible = true; room.shell.visible = on; keyA.intensity = on ? 1.9 : 0; fillA.intensity = on ? 0.22 : 0 }

// What the visitor did in the first scene. Played back in the last one.
const ASKS = ["who's there?", 'hello?', 'knock again']
const SAMPLE = { path: [[0, 0.6, 1.3, 0.4], [1, -0.9, 1.4, -1.2], [2, -0.4, 1.0, -1.3], [3.2, 0.9, 1.5, -1.6], [4.6, 1.3, 1.2, -1.8], [6, -0.2, 1.7, -0.9]], knocks: [{ t: 1, kind: 'wood', p: [-0.9, 1.4, -1.2] }, { t: 1.5, kind: 'wood', p: [-0.7, 1.2, -1.25] }, { t: 2.0, kind: 'wood', p: [-0.4, 1.0, -1.3] }, { t: 4.6, kind: 'glass', p: [1.3, 1.2, -1.8] }] }
let rec = structuredClone(SAMPLE), fresh = true
const ray = new THREE.Raycaster(), spot = V(0, 1.3, 0)
function touchRoom(now_) { // where in the room the visitor is pointing
  if (!now_ && touchRoom.at !== undefined && T - touchRoom.at < 0.045) return touchRoom.hit; touchRoom.at = T // 20 times a second is plenty
  ray.setFromCamera(tmp2.set(I.x, I.y, 0), camera); const hit = touchRoom.hit = ray.intersectObjects(room.knockables, false).find((h) => h.object.visible); if (!hit) return null
  spot.copy(hit.point); const n = hit.face ? tmp.copy(hit.face.normal).transformDirection(hit.object.matrixWorld) : tmp.set(0, 1, 0); if (n.dot(ray.ray.direction) > 0) n.negate(); spot.addScaledVector(n, 0.16); room.group.worldToLocal(spot); return hit
}

// ---------------------------------------------------------------- the scenes
const PATHS = (() => {
  const c = (pts) => new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'centripetal')
  return { cam: c([[0.15, 1.42, 1.75], [0.5, 1.5, 1.2], [1, 1.55, 0.1], [1.15, 1.6, -1.6], [1.15, 2.2, -5], [1.15, 3.2, -11]]), look: c([[-0.35, 1.08, -1.7], [0.1, 1.1, -1.8], [1, 1.3, -3], [1.15, 1.4, -8], [1.15, 1.5, -20], [1.15, 2, -40]]),
    in: c([[0.15, 1.42, 1.75], [-0.55, 1.62, 0.5], [-0.72, 1.48, -0.5], [-1.02, 1.2, -1.35], [-1.1, 1.17, -1.8], [-1.1, 1.17, -2.6]]) }
})()
const wideMost = () => (Math.atan(Math.tan(0.7) / camera.aspect) * 360) / Math.PI // on a very wide screen round things near the edge would stretch, so the view narrows
const shipYou = V(), slim = () => camera.aspect < 0.8 // a phone held upright
const PACE = 5.5, FASTEST = 7.5 // months a second: holding, and the most his legs can do
const seat = (p, yaw) => { fig.root.position.copy(W(p.x, p.y, p.z)); fig.root.quaternion.copy(WQ).multiply(Q.setFromEuler(E.set(0, yaw, 0))); fig.root.scale.setScalar(1) }
const gatesA = [], rooms = new Set(), SKY = 470; let backTo = null // SKY: how high over New York the city ends and the climb begins
const goUp = () => { if (now === 'city') ch.lift = true }
const HAND = fig.skeleton.bones.findIndex((b) => b.name === 'handR'), SHOULDER = -1.15, tmpM = new THREE.Matrix4() // SHOULDER: which way, and how far, he looks round behind him
const CHAIR_Z = room.chair.position.z, ITEMS = { ball: 'Ball', books: 'Books', lamp: 'Lamp', screen: 'Screen', plant: 'Plant' }, LAMP_SPOT = V(-1.93, 0.87, -1.36), floorAt = new THREE.Plane(UP.clone(), -(HOME.y + 0.24))
/** Which thing in the room is being pointed at, if it is one that answers. */
function itemOf(hit) { const n = hit?.object.userData.name; if (!n) return null; if (n === 'case' || n === 'book') return 'books'; if (n === 'laptop') return 'screen'; if (n === 'desk' && spot.distanceTo(LAMP_SPOT) < 0.3 && room.group.worldToLocal(tmp.copy(hit.point)).distanceTo(LAMP_SPOT) < 0.16) return 'lamp'; return ITEMS[n] ? n : null }
function pointAt(name) { if (pointAt.now === name) return; pointAt.now = name; cursor.classList.toggle('on', !!name); $('c-name').textContent = name || '' }
function showBook(i) { const b = READS[i]; $('b-title').textContent = b ? b.title || `Favourite ${i + 1}` : 'His favourite reads'; $('b-by').textContent = b ? b.author || 'Waiting for Kartik’s pick' : 'Pick one off the shelf.'; $('b-why').textContent = b?.why || '' }
const C = {
  room: {
    enter({ jumped }) {
      put(A); before = null; depth(0.08, 7000); outdoors(false); renderer.shadowMap.autoUpdate = true; room.hideWall(0); room.setWindow(0); room.lamp.set(0); room.screen.set(0); room.screen.calm(); room.screen.write(undefined, {}); snow.points.visible = true; snow.fall = -1.4; snow.box = 80; snow.hide = new THREE.Box3().setFromPoints([W(-2.5, 0, -2.1), W(2.7, 2.8, 3.5)]); youA.visible = false; youRoom.visible = true; if (city) city.group.visible = true; for (const g of gatesA) g.group.visible = false
      fig.suit = 0; fig.pose('sleep'); fig.look(0, 0); Object.assign(ch, { stage: 'dark', knocks: 0, flash: 0, base: 0, q: 0, last: 0, open: true, shot: 1, close: 0, out: 0, jx: 0, jy: 0, vx: 0, vy: 0 }); rec = { path: [], knocks: [] }; fresh = false; cam.up.copy(UP); this.frame(I.sx, I.sy); shoot(0, Infinity); score.mix('dark'); score.energy = 0; score.clock = true
      Object.assign(ch, { tau: 0, rate: 0, lookX: 0, lookY: 0, turnX: 0, turnY: 0, shelf: 0, book: -1, over: -1, lampOn: 1, lampK: 1, asks: 0 }); room.chair.position.z = CHAIR_Z; room.chair.rotation.y = 0; room.calmDown(); this.behind(1); youRoom.position.copy(spot); youRoom.glow.visible = false
      inkU.uScratch.value = 0; if (jumped) say(LINES.dark, 0); hint(HINTS.knock)
    },
    /** Until he answers, the visitor is behind the glass of his screen: wherever they point, the light goes to that side of it. f: 1 at once. */
    behind(f) {
      const G = room.screen.at; camera.updateMatrixWorld(); ray.setFromCamera(tmp2.set(I.x, I.y, 0), camera); const o = room.group.worldToLocal(tmp.copy(ray.ray.origin)), d = tmp2.copy(ray.ray.direction).transformDirection(tmpM.copy(room.group.matrixWorld).invert()), k = d.z < -0.01 ? (G.z - o.z) / d.z : 9
      const soft = (v, half) => { const a = v / half; return (half * 0.84 * a) / Math.cbrt(1 + Math.abs(a) ** 3) }; tmp.addScaledVector(tmp2, k); spot.x = lerp(spot.x, G.x + soft(tmp.x - G.x, G.w / 2), f); spot.y = lerp(spot.y, G.y + soft(tmp.y - G.y, G.h / 2), f); spot.z = G.z + 0.07
    },
    /** The two shots of the opening: `shot` sits near behind him, `close` beside him, where his hand, the glass and his outline read. */
    frame(x, y) {
      cam.p.copy(W(0.15 + x * 0.1, 1.42 + y * 0.05, 1.75)); cam.l.copy(W(-0.35 + x * 0.22, 1.08 + y * 0.12, -1.7)); cam.fov = 42; this.opening(x, y)
    },
    opening(x, y) {
      const s = ch, a = s.shot, c = s.close; if (a > 0.001) { cam.p.lerp(slim() ? W(-0.35 + x * 0.06, 1.62 + y * 0.04, 1.35) : W(0.12 + x * 0.08, 1.62 + y * 0.04, 0.8), a); cam.l.lerp(slim() ? W(-1.06 + x * 0.05, 0.98, -1.5) : W(-0.96 + x * 0.1, 0.96 + y * 0.05, -1.55), a) }
      if (c > 0.001) { cam.p.lerp(slim() ? W(0.36 + x * 0.03, 1.46 + y * 0.03, -0.3) : W(-0.12 + x * 0.04, 1.32 + y * 0.03, -0.72), c); if (slim()) cam.p.add(tmp.set(0, 0, 0.32 * Math.sin(Math.PI * c)).applyQuaternion(WQ)); cam.l.lerp(slim() ? W(-1.07, 1.03, -1.36) : W(-1.05 + x * 0.03, 1.13 + y * 0.02, -1.45), c) }
    },
    /** The visitor's knock: glass, ringing, with the body of the monitor under it. */
    tapped(k) {
      score.knock('glass', 0.8 * k); score.knock('glass', 0.35 * k, 0, true); if (!score.ctx) return
      const t = score.ctx.currentTime; for (const [f, a, len] of [[2093, 0.2, 0.5], [3322, 0.1, 0.32], [5010, 0.05, 0.16]]) { const v = score.env(score.dry, t, a * k, 0.001, len); v.connect(score.send); score.tone('sine', f, v, t, len + 0.05) }
    },
    /** His knuckles on the glass: near, low and dry, where the visitor's knock is high and comes from behind it. */
    rapped(k) {
      const s = ch, G = room.screen.at, h = room.group.worldToLocal(fig.skeleton.bones[HAND].getWorldPosition(tmp)), x = clamp(h.x, G.x - 0.34, G.x + 0.34), y = clamp(h.y, G.y - 0.17, G.y + 0.17); room.screen.ripple(x, y, 1.15 + 0.25 * k); s.felt = 1
      const dx = spot.x - x, dy = spot.y - y, l = Math.hypot(dx, dy) || 1; s.vx += (dx / l) * 2.1; s.vy += (dy / l) * 2.1; if (!calm) s.shake = 1
      if (score.ctx) { const t = score.ctx.currentTime, d = score.dry, hit = (f, a, len, to) => score.tone('sine', f, score.env(d, t, a, 0.002, len), t, len + 0.05, to); hit(118, 1.15, 0.2, 66); hit(236, 0.5, 0.09, 150); hit(740, 0.12, 0.13, 700); score.hiss('bandpass', 420, 0.9, score.env(d, t, 1.1, 0.001, 0.05), t, 0.09) }
    },
    tap(e) {
      const s = ch
      if (s.stage !== 'window' && s.stage !== 'shelf' && s.stage !== 'exit') { // behind the glass
        const rec_ = s.open && (s.stage === 'dark' || s.stage === 'heard') && rec.knocks.length < 8, loud = rec_ ? 1 : s.stage === 'answer' ? 0 : 0.4; this.behind(1); if (loud) this.tapped(loud)
        room.screen.ripple(spot.x, spot.y, 0.35 + 0.75 * loud, true); s.flash = Math.max(s.flash, 0.3 + 0.7 * loud); if (!rec_) return; s.last = s.t; if (!s.knocks) { s.t0 = s.t; score.mix('dark') } s.knocks++; rec.knocks.push({ t: s.t - s.t0, kind: 'glass', p: spot.toArray() }); this.stirs(); return
      }
      const hit = touchRoom(true), item = itemOf(hit)
      if (s.stage === 'shelf') { const b = hit?.object.userData.book; if (b !== undefined && b !== s.book) { s.book = b; score.knock('paper', 0.8); showBook(b) } else if (s.book >= 0) { s.book = -1; score.knock('paper', 0.4); showBook(-1) } else if (item !== 'books') this.closeShelf(); return true }
      if (s.stage === 'window' && item) {
        if (item !== 'ball') { s.press = { item, at: s.t }; if (e) { s.downX = s.lastX = e.clientX; s.slid = false } return } // a click touches it; a hold still leads him to the window
        s.touched = true; { s.grab = s.t; s.gx = I.x; s.gy = I.y; room.ball.held = room.ball.p.clone(); score.knock('soft', 0.35) }
        return true
      }
      if (s.stage === 'window') { score.knock(hit?.object.userData.kind || 'wood', 0.9); s.flash = 1; if (item === 'ball') room.ball.v.set(0.5, 1.6, 0.9); if (item === 'plant') room.shake(0.8) }
      if (e) { s.downX = s.lastX = e.clientX; s.slid = false }
    },
    /** What the knocks so far have done to him. */
    stirs() {
      const s = ch; if (s.knocks === 1) { say('', 0); hint(HINTS.two); fig.pose('stir1') } else if (s.knocks === 2) { hint(HINTS.one); fig.pose('stir2') }
      else if (s.stage === 'dark') { hint(''); s.stage = 'heard'; s.q = 0; fig.pose('listen'); fig.look(0, 0); score.mix('silence', 0.12) }
    },
    /** From his waking to the visitor's light coming out into the room. s.q: seconds of it, which run up to 1.6 times faster while they hold; only the knocks themselves keep the visitor's own time. */
    wake(dt) {
      const s = ch, G = room.screen.at, f = dt * (1 + 0.6 * I.push), q0 = s.q, at = (t) => q0 < t && s.q >= t
      if (s.open && s.knocks && (s.t - s.last > 1.1 || s.t - s.t3 > 2.6 || (s.knocks < 3 && s.t - s.last > 9))) {
        if (s.knocks < 3 && s.t - s.last <= 9) return
        while (rec.knocks.length < 3) rec.knocks.push({ ...rec.knocks.at(-1), t: rec.knocks.at(-1).t + 0.55 }); s.open = false; let end = 0; const all = rec.knocks.slice(0, 6).map((k, i, a) => (end += i ? Math.max(0.2, k.t - a[i - 1].t) : 0)), k = Math.min(1, 2.4 / end); score.rhythm = all.map((t) => t * k); /* no two closer than his hand can knock */ if (s.knocks < 3) { s.knocks = 3; this.stirs() }
      }
      if (s.stage === 'dark') return; s.t3 ??= s.t; s.q += f
      if (s.stage === 'heard') { // bolt upright, a look behind him, then the screen
        const t = s.q; if (at(1)) score.click(); s.lampOnAt = ss(1, 1.25, t); fig.look(SHOULDER * (ss(0.7, 1.05, t) - ss(2, 2.9, t)), 0.02 - 0.06 * ss(2, 2.9, t)); if (at(3)) { fig.pose('rap') } s.close = ss(1.9, 3.8, t)
        if (t > 3.85 && !s.open) { s.stage = 'answer'; s.at2 = s.t; s.raps = [...score.rhythm]; s.hits = score.rhythm.map((r) => r + fig.rapHit) }
      } else if (s.stage === 'answer') {
        const t = s.t - s.at2; while (s.raps.length && t >= s.raps[0]) { s.raps.shift(); fig.rap() } while (s.hits.length && t >= s.hits[0]) { this.rapped(s.hits.length === 1 ? 1 : 0); s.hits.shift(); if (!s.hits.length) s.lastHit = s.t }
        if (!s.hits.length && !s.told && s.t - s.lastHit > 0.3) { s.told = true; say(LINES.heard, 5) } if (!s.hits.length && s.t - s.lastHit > 1.05) { s.stage = 'type'; s.q = 0; fig.pose('lean'); fig.look(0, -0.12); score.mix('room', 2) }
      } else { // who's there? and out comes the light
        const t = s.q, n = room.screen.type(ASKS[0], clamp((t - 0.45) / 0.85)); if (n > (s.typed || 0)) { s.typed = n; score.key() } if (at(1.3)) say(LINES.window, 6)
        if (at(1.7)) { score.whoosh(0.22); room.screen.ripple(youRoom.position.x, youRoom.position.y, 0.8, true); s.gate = youRoom.position.clone(); youRoom.position.z = G.z + 0.03; s.flash = 0.7 } if (at(2.1)) { fig.pose('sit') } s.out = ss(1.7, 2.3, t); const back = ss(2, 3.6, t); s.close = 1 - back; s.shot = 1 - back
        if (t > 3.5) { s.stage = 'window'; s.asked = s.free = s.t; s.asks = 1; s.shot = s.close = 0; s.out = 1; score.step = 0 }
      }
    },
    drag(e) { // a finger that slides looks around; a finger that stays put sends him to the window
      const s = ch; if (s.stage !== 'window' || s.grab || s.downX === undefined) return; if (!s.slid && Math.abs(e.clientX - s.downX) > 14) { s.slid = true; I.hold = false } if (s.slid) s.turnX = clamp(s.turnX + ((e.clientX - s.lastX) / innerWidth) * 1.9, -0.6, 0.95); s.lastX = e.clientX
    },
    drop() { // let go of the ball: a quick click is a kick, anything longer is a throw
      const s = ch, b = room.ball, q = s.press; s.press = null
      if (q && s.stage === 'window' && !s.slid && s.tau === 0 && s.t - q.at < 0.35) {
        s.touched = true
        if (q.item === 'books') { s.stage = 'shelf'; s.book = -1; showBook(-1); $('book').hidden = false; score.knock('wood', 0.4); hint(''); say('') }
        else if (q.item === 'lamp') { s.lampOn = s.lampOn ? 0 : 1; score.click() }
        else if (q.item === 'plant') { room.shake(1); score.rustle(0.8) }
        else { room.screen.write([ASKS[s.asks++ % ASKS.length]], { size: 92, align: 'center' }); s.asked = s.t; for (let i = 0; i < 4; i++) setTimeout(() => score.key(), i * 90) }
      }
      if (!b.held) return; b.held = null; if (s.t - s.grab < 0.25 && Math.hypot(I.x - s.gx, I.y - s.gy) < 0.08) { const d = camera.getWorldDirection(tmp).applyQuaternion(WQ.clone().invert()).setY(0).normalize(); b.v.set(d.x * 2.6 + (Math.random() - 0.5) * 1.6, 2.7, d.z * 2.6); score.knock('soft', 0.9) } s.grab = 0
    },
    closeShelf() { if (ch.stage !== 'shelf') return; ch.stage = 'window'; ch.book = ch.over = -1; $('book').hidden = true },
    update(dt) {
      const s = ch, early = !['window', 'shelf', 'exit'].includes(s.stage), hit = early ? null : touchRoom(); if (early) this.wake(dt); const item = s.tau === 0 && ['window', 'shelf'].includes(s.stage) && !I.park ? itemOf(hit) : null; pointAt(s.stage === 'shelf' ? null : s.grab ? 'Let go to throw' : item && ITEMS[item]); if (s.stage === 'shelf' && hit?.object.userData.book !== undefined) cursor.classList.add('on'); else if (!pointAt.now) cursor.classList.remove('on')
      if (s.stage === 'shelf' && s.book >= 0) spot.set(-1.95, 1.72, 0.05) // out of the way of the book in front of you
      s.over = s.stage === 'shelf' ? hit?.object.userData.book ?? -1 : -1; s.flash *= Math.exp(-dt * (early ? 3.2 : 1.5)); const lit = clamp(s.knocks / 3), inside = early && !s.gate
      if (inside) { // the light in the glass, knocked about by his knuckles
        this.behind(1 - Math.exp(-dt * 11)); if (s.stage === 'answer') { const G = room.screen.at; s.near = damp(s.near || 0, 1, 2.5, dt); spot.x = lerp(spot.x, G.x - 0.14 + spot.x * 0.25 - G.x * 0.25, s.near * 0.14); spot.y = lerp(spot.y, G.y, s.near * 0.14) } s.vx += (-s.jx * 260 - s.vx * 11) * dt; s.vy += (-s.jy * 260 - s.vy * 11) * dt; s.jx += s.vx * dt; s.jy += s.vy * dt; s.felt = (s.felt || 0) * Math.exp(-dt * 5); youRoom.position.set(spot.x + s.jx, spot.y + s.jy, spot.z)
      } else { if (early) spot.set(-0.44, 1.44 + 0.02 * Math.sin(T * 1.7), -1.08); youRoom.position.lerp(spot, 1 - Math.exp(-dt * (s.tau > 0 ? 3.5 : early ? 2 : lerp(2, 11, ss(0, 1.2, s.t - s.free))))) }
      room.screen.glow((s.gate || youRoom.position).x, (s.gate || youRoom.position).y, (0.62 + 0.07 * Math.sin(T * 2.1) + s.flash * 0.8 + (s.felt || 0) * 1.1) * (1 - s.out) * (early ? 1 : 0)); youRoom.glow.visible = !inside; youRoom.glow.scale.setScalar(0.42 * (early ? lerp(0.5, 1, s.out) + s.flash * 0.6 : 1))
      if (room.ball.held) { ray.setFromCamera(tmp2.set(I.x, I.y, 0), camera); if (ray.ray.intersectPlane(floorAt, tmp)) { room.group.worldToLocal(tmp); room.ball.held.set(clamp(tmp.x, -2.2, 2.4), 0.24, clamp(tmp.z, -1.85, 1.2)) } }
      if (s.knocks && rec.path.length < 900 && s.stage !== 'exit' && (s.sample = (s.sample || 0) + dt) > 0.05) { s.sample = 0; rec.path.push([s.t - s.t0, ...youRoom.position.toArray()]) }
      s.base = damp(s.base, lit, 1.2, dt); youRoom.light.intensity = inside ? 0.12 + s.flash * 8 + (s.felt || 0) * 0.5 : 0.05 + s.base * 0.75 + s.flash * 1.3 + s.shelf * 1.1; inkU.uScratch.value = clamp(0.22 + s.base * 1.1 + s.flash * 0.8); room.flash(early ? 0 : s.flash ** 1.6 * 0.9)
      s.lampK = damp(s.lampK, s.lampOn, 14, dt); room.lamp.set((early ? s.lampOnAt || 0 : 1) * s.lampK); room.screen.set(early ? lerp(0.34, 0.8, Math.max(s.lampOnAt || 0, s.flash * 0.8)) : 0.8)
      if (s.asked && s.t - s.asked > 4) { s.asked = 0; room.screen.write(undefined, {}) }
      // He is a person, not a puppet: hold and he goes on, let go and he finishes what he is doing, then waits, still looking.
      if (s.stage === 'window' || s.stage === 'exit') {
        snow.fall = damp(snow.fall, 0, 1.1, dt)
        const go_ = I.push > (s.tau > 0 ? 0.25 : 0.55), last = city && ready ? END : RESTS.at(-1), rest = Math.min(last, RESTS.find((r) => r > s.tau + 1e-3) ?? END), wait = RESTS.includes(s.tau); s.rate = damp(s.rate, go_ ? 1 : wait ? 0 : 0.9, 6, dt); const t0 = s.tau
        if (go_ || !wait) s.tau = go_ ? Math.min(last, s.tau + s.rate * dt) : Math.min(rest, s.tau + Math.max(0.25, Math.min(s.rate, 0.25 + (rest - s.tau) * 4)) * dt); if (s.tau > 0) s.stage = 'exit'
        for (const l of LANDINGS) if (t0 < l && s.tau >= l) score.knock('soft', l < 2 ? 0.12 : 0.26); if (t0 < RISE && s.tau >= RISE) score.whoosh(0.1); if (t0 < OPEN[0] && s.tau >= OPEN[0]) score.whoosh(0.35); if (t0 < GLASS && s.tau >= GLASS) score.knock('glass', 0.25)
        const stuck = RESTS.includes(s.tau) && !go_; hint(!stuck ? '' : s.tau === 0 ? (s.touched ? HINTS.window : HINTS.explore) : s.tau < GLASS ? HINTS.lead : HINTS.out)
      }
      const t = s.tau, k = clamp(t / END), u = cameraAt(t), leaving = ss(LIFT + 0.2, END - 0.4, t), out = t >= LIFT
      // camera: its own path, plus looking around from the chair, plus the trip to the shelf
      PATHS.cam.getPoint(u, tmp); if (slim()) { const q = 1 - ss(0.05, 0.4, u); tmp.x -= 0.5 * q; tmp.z += 0.75 * q } cam.p.copy(W(tmp.x + I.sx * 0.1 * (1 - k), tmp.y + cameraUp(t) + I.sy * 0.05 * (1 - k), tmp.z)); PATHS.look.getPoint(u, tmp); if (slim()) tmp.x += cameraFollow(t) - 0.42 * (1 - ss(0.05, 0.4, u)); cam.l.copy(W(tmp.x + I.sx * 0.22, tmp.y - cameraDown(t) + I.sy * 0.12, tmp.z)); cam.fov = lerp(42, 50, u)
      // At the very edge of the screen the view turns, and stays turned, so nothing slides away while you reach for it.
      const free = s.stage === 'window' && t === 0; if (free && !I.touch && !I.park && !item && !s.grab) { const q = Math.sign(I.x) * ss(0.8, 0.97, Math.abs(I.x)); s.turnX = clamp(s.turnX - q * dt * 1.1, -0.45, 0.86); s.turnY = clamp(s.turnY + (ss(0.5, 0.85, I.y) - ss(0.5, 0.85, -I.y)) * dt * 0.5, -0.26, 0) } if (t > 0) s.turnX = s.turnY = 0
      s.lookX = damp(s.lookX, s.turnX, t > 0 ? 1.6 : 6, dt); s.lookY = damp(s.lookY, s.turnY, t > 0 ? 1.6 : 6, dt)
      if (Math.abs(s.lookX) + Math.abs(s.lookY) > 1e-3) { tmp.copy(cam.l).sub(cam.p).applyAxisAngle(UP, s.lookX); tmp.y += tmp.length() * s.lookY; cam.l.copy(cam.p).add(tmp) }
      s.shelf = damp(s.shelf, s.stage === 'shelf' ? 1 : 0, 2.8, dt); if (s.shelf > 0.002) { const q = s.shelf, far = slim() ? -0.25 : -1.2; cam.p.lerp(W(far + I.sx * 0.02, 1.42 + I.sy * 0.02, -0.37 - I.sx * 0.05), q); cam.l.lerp(W(-2.25, slim() ? 1.28 : 1.35, -0.37 - I.sx * 0.08), q) }
      this.opening(I.sx, I.sy); if (s.shake) { s.shake = s.shake < 0.02 ? 0 : s.shake * Math.exp(-dt * 11); cam.p.y += 0.006 * s.shake * Math.sin(s.t * 70) }
      shoot(dt, 6)
      // him
      if (!t) { seat(tmp.set(-1.1, 0.62, -0.72), 0); if (!early) fig.pose('sit') }
      else if (t < FLY) { const r = rootAt(t); seat(tmp.set(r.x, r.y, r.z), r.yaw); fig.root.rotateX(-1.35 * r.lie); fig.act((P, clock) => perform(P, ch.tau, clock, ss(...OPEN, ch.tau))) }
      else { const r = rootAt(t); fig.ease = 0.8; seat(tmp.set(r.x, r.y, r.z), r.yaw); fig.pose('fly'); fig.root.rotateX(-1.35 * r.lie) }
      if (!early || s.out > 0) { if (out) fig.look(0, 0); else { const r = t ? rootAt(t) : { x: -1.1, y: 0.62, z: -0.75, yaw: 0 }, l = tmp.copy(youRoom.position).sub(tmp2.set(r.x, r.y + 0.66, r.z)), yaw = ((Math.atan2(-l.x, -l.z) - r.yaw + Math.PI * 3) % TAU) - Math.PI; fig.look(clamp(yaw, -1.2, 1.2), clamp(Math.atan2(l.y, Math.hypot(l.x, l.z)), -0.5, 0.6)) } }
      if (t) { const c = chairAt(t); room.chair.position.z = CHAIR_Z + c.back; room.chair.rotation.y = c.turn }
      fig.suit = ss(...SUIT, t); room.setWindow(ss(...OPEN, t)); keyA.intensity = 1.9 * leaving; fillA.intensity = 0.22 * leaving; score.energy = k * 0.3
      if (t) spot.set(lerp(1.16 + I.sx * 0.35, 1.15, leaving), lerp(1.62 + I.sy * 0.22, 1.7, leaving), lerp(-1.92, -23, ss(LIFT - 0.2, END, t)))
      if (t >= END) go('city', { carry: true })
    },
    /** The ball, the plant and the books. Also runs in the last scene. */
    live(dt) {
      const s = ch; let feet = []; if (now === 'room' && s.tau > 0 && s.tau < LIFT) { feet = feetAt(s.tau); feet.forEach((f, i) => { const o = s.feet?.[i]; if (o) { f.vx = clamp((f.x - o.x) / dt, -3, 3); f.vz = clamp((f.z - o.z) / dt, -3, 3) } }); s.feet = feet }
      const right = tmp.setFromMatrixColumn(camera.matrixWorld, 0), eyeP = camera.getWorldPosition(V()).addScaledVector(camera.getWorldDirection(tmp2), slim() ? 0.62 : 0.46).addScaledVector(right, slim() ? 0 : 0.09); if (slim()) eyeP.y += 0.06; room.group.worldToLocal(eyeP)
      const n = room.life(dt, T, youRoom.position, { feet, book: s.over ?? -1, open: s.stage === 'shelf' ? s.book : -1, eye: { p: eyeP, q: WQ.clone().invert().multiply(camera.quaternion) } })
      if (n.rustle) score.rustle(0.35 * n.rustle); if (n.bump > 0.06) score.knock('soft', 0.7 * n.bump)
    },
    leave() { inkU.uScratch.value = 1; room.flash(0); fig.ease = 0.8; room.ball.held = null; $('book').hidden = true; pointAt(null); room.chair.position.z = CHAIR_Z; room.chair.rotation.y = 0; if (ch.asked || ch.typed) room.screen.write(undefined, {}); room.screen.calm(); youRoom.glow.visible = true; youRoom.glow.scale.setScalar(0.42) },
  },

  city: {
    enter({ carry, back }) {
      put(A); before = null; depth(0.5, 9000); outdoors(true); room.setWindow(1); room.lamp.set(1); youRoom.visible = false; youA.visible = true; city.group.visible = true; snow.points.visible = true; snow.fall = 0; snow.box = 90; for (const g of gatesA) g.group.visible = true; fig.suit = 1; fig.pose('fly'); fig.look(0, 0); renderer.shadowMap.autoUpdate = false; score.parts.city = true; score.mix('city'); score.clock = true; inkU.uScratch.value = 1
      Object.assign(ch, { yaw: Math.PI / 2, pitch: 0.02, speed: 16, bank: 0, lift: false }); if (carry) P.copy(fig.root.position); else if (back) { P.copy(back.p); ch.yaw = back.yaw; ch.t = 12; ch.speed = 40; ch.been = true } else P.copy(W(1.15, 4, -30))
      if (!back) { say(LINES.city, 7); hint(HINTS.fly) } if (!carry) this.update(1e-4, true)
    },
    update(dt, snap) {
      const s = ch; if (s.lift && I.hold && s.t > 1 && I.y < -0.3) s.lift = false // steer down to change your mind
      s.yaw -= steer(I.x) * 1.25 * dt; s.pitch = damp(s.pitch, s.lift ? 1.05 : steer(I.y) * 1.05, 2.6, dt); s.speed = damp(s.speed, s.lift ? 170 : lerp(11, 170, I.push), I.push > 0.2 || s.lift ? 0.8 : 1.5, dt);
      s.bank = damp(s.bank, -steer(I.x) * 0.9, 3, dt)
      const out = Math.hypot(P.x, P.z); if (out > 2350) { const want = Math.atan2(P.x, P.z), d = ((want - s.yaw + Math.PI * 3) % TAU) - Math.PI; s.yaw += clamp(d, -1, 1) * dt * ss(2350, 2650, out) * 2 }
      fwd.set(-Math.sin(s.yaw) * Math.cos(s.pitch), Math.sin(s.pitch), -Math.cos(s.yaw) * Math.cos(s.pitch)); P.addScaledVector(fwd, s.speed * dt)
      const floor = Math.max(city.heightAt(P.x, P.z), city.heightAt(P.x + fwd.x * s.speed * 0.35, P.z + fwd.z * s.speed * 0.35), 0) + 7, lined = threading(gatesA) // heading into a ring: don't climb over what's behind it
      if (P.y < floor && !lined) { P.y = damp(P.y, floor, 5, dt); s.pitch = Math.max(s.pitch, 0) } if (P.y > 520) P.y = damp(P.y, 520, 2, dt)
      hold(P, gatesA, dt); fig.root.position.copy(P); fig.root.quaternion.setFromEuler(E.set(s.pitch, s.yaw, s.bank, 'YXZ')); E.order = 'XYZ'; fig.root.rotateX(-1.32); fig.root.scale.setScalar(1)
      const right = tmp.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)); youA.position.copy(P).addScaledVector(fwd, 7).addScaledVector(right, I.sx * 4.5); youA.position.y += 0.8 + I.sy * 2.6; youA.light.intensity = 26; youA.glow.scale.setScalar(2.4)
      cam.p.copy(P).addScaledVector(fwd, -(6.2 + s.speed * 0.016)); cam.p.y += 1.9; cam.l.copy(P).addScaledVector(fwd, 16); cam.l.y += 1.2; cam.up.copy(UP).addScaledVector(right, -Math.sin(s.bank * 0.22)).normalize(); cam.fov = Math.min(lerp(44, 62, clamp(s.speed / 170)), wideMost() * 1.18); shoot(dt, snap ? Infinity : 7)
      city.set({ you: youA.position, power: 1, fade: 0, lights: 1 }); snow.you = youA.position; snow.power = 1; score.energy = clamp(s.speed / 170); doorsAlong(gatesA, dt, 420); if (now !== 'city') return
      // The way on is up, from anywhere: a sign that is always straight ahead and overhead, and snow that starts to rise as he does.
      const rising = s.pitch > 0.2 && I.push > 0.3; snow.fall = damp(snow.fall, 3 * ss(130, SKY, P.y), 1.5, dt); tmp.set(P.x - Math.sin(s.yaw) * 300, P.y + 700, P.z - Math.cos(s.yaw) * 300)
      signs.begin(); signs.put('up', 'Up to space', s.lift ? 'Going up' : rising ? 'Keep going' : 'Fly up when you’re ready', tmp, camera, { on: s.t > (s.been ? 1 : 7), k: clamp((P.y - 60) / (SKY - 60)) })
      if (!s.said1 && s.t > 9 && !s.been) { s.said1 = true; say(LINES.cityRings, 7) } if (!s.said2 && s.t > (s.been ? 15 : 24)) { s.said2 = true; say(LINES.cityUp, 7); hint(HINTS.up) } if (!s.said2 && s.t > 9 && hintNow === HINTS.fly && s.speed > 60) hint('')
      if (P.y > SKY && (s.lift || rising)) go('climb')
    },
  },

  climb: {
    enter() { Object.assign(ch, { c: 0, q: 0, y0: P.y, az: Math.atan2(camera.position.x - P.x, camera.position.z - P.z) }); score.mix('climb'); say(LINES.climb, 6); hint(HINTS.hold); ch.fall = snow.fall; for (const g of gatesA) g.group.visible = false },
    update(dt) {
      const s = ch; s.c = clamp(s.c + (0.022 + I.push * 0.105 - I.back * 0.1) * dt); if (s.c >= 1) s.q = clamp(s.q + (0.03 + I.push * 0.17) * dt)
      const c = s.c, y = s.y0 + 26000 * c ** 3.1 + 90000 * s.q ** 2; P.y = y; P.x += steer(I.x) * 8 * dt; depth(lerp(0.5, 2, ss(0.2, 0.5, c)), 200000); if (s.c > 0.12 && I.push > 0.4) hint('')
      snow.fall = lerp(s.fall, 26, ss(0, 0.4, c)); snow.box = 90 * Math.pow(100, ss(0.22, 0.92, c)); renderer.shadowMap.autoUpdate = false
      const el = lerp(lerp(0.25, 1.32, ss(0, 0.2, c)), -0.92, ss(0.5, 0.88, c)), az = s.az + I.sx * 0.35 + c * 0.7, r = lerp(8, 10, c), far = s.q * s.q * 26
      fig.root.position.copy(P); fig.root.position.y += far; fig.root.quaternion.setFromEuler(E.set(-1.32 * (1 - ss(0, 0.18, c)), ch.az + Math.PI + c * 0.5, Math.sin(T * 0.4) * 0.12)); fig.pose(c > 0.6 ? 'float' : 'fly'); fig.look(0, 0.3)
      cam.l.copy(P); cam.l.y += lerp(0.3, 3.2 + far * 0.6, ss(0.5, 0.88, c)); cam.p.set(P.x + Math.sin(az) * Math.cos(el) * r, P.y + Math.sin(el + I.sy * 0.12) * r, P.z + Math.cos(az) * Math.cos(el) * r); cam.up.copy(UP); cam.fov = lerp(50, 42, c)
      eye.p.y += P.y - (s.py ?? P.y); eye.l.y += P.y - (s.py ?? P.y); s.py = P.y; shoot(dt, lerp(3, 9, ss(0, 0.2, c)))
      youA.position.copy(P).add(tmp.set(Math.sin(az + 1.2) * 2.4 + I.sx * 1.4, 1.6 + I.sy, Math.cos(az + 1.2) * 2.4)); youA.light.intensity = 9; youA.glow.scale.setScalar(1.1); keyA.position.set(-0.5, 0.9, 0.7).lerp(tmp2.copy(camera.position).sub(P).normalize().add(tmp.set(Math.cos(az) * 0.9, 0.25, -Math.sin(az) * 0.9)), ss(0.4, 0.8, c)); keyA.intensity = lerp(1.9, 2.4, c); fillA.intensity = 0.25
      city.set({ you: youA.position, power: 1 - ss(0, 0.1, c), fade: ss(0.12, 0.7, c), lights: 1 }); city.group.visible = room.group.visible = P.y < 120000; if (c > 0.1) room.group.visible = false; score.energy = 0.35 + 0.4 * I.push
      if (c >= 1) { view.u.uVeil.value.setScalar(0); veil.a = veil.to = ss(0.12, 0.42, s.q); if (s.q > 0.45) go('ship', { arrive: true }) }
    },
    leave() { city.group.visible = true; keyA.position.set(-0.5, 0.9, 0.7); const g = snow.points.geometry; if (ch.flakes) { if (g.isInstancedBufferGeometry) g.instanceCount = ch.flakes; else g.setDrawRange(0, Infinity) } },
  },

  water: {
    enter({ jumped }) {
      stageB('sea'); depth(0.25, 3000); score.parts.water = true; Object.assign(ch, { m: 0, v: 0, owed: 0, rise: 0, auto: 0, ang: null, pulse: 0 }); fig.suit = 1; fig.look(0, 0.1); fig.walkPhase = 0; ocean.reset(); campus?.reset(); for (const j of jobs) j.scene.reset(); score.mix('water'); score.energy = 0; score.clock = false; $('date').hidden = true; say(LINES.water, 1.5); hint(HINTS.wind); if (!jumped) { veil.a = 1; veilTo(0, 0.7, 0.42) }
      this.update(1e-4, true)
    },
    tap() { ch.pulse = 1; ch.ang = null }, // a finger landing somewhere new isn't a turn
    update(dt, snap) {
      const s = ch, wide = Math.min(camera.aspect, 1.8), ang = Math.atan2(I.y, I.x * wide), rad = Math.hypot(I.x * wide, I.y), walking = s.stage !== 'now'
      // Circling winds the years: twelve months a turn, owed to him and walked off as fast as his legs can go.
      if (s.ang !== null && I.moved && rad > 0.14 && walking) s.owed = clamp(s.owed - ((((ang - s.ang + Math.PI * 3) % TAU) - Math.PI) / TAU) * 12, -9, 9); s.ang = ang
      const idle = I.push > 0.1 && !I.moved; s.auto = damp(s.auto, idle ? 1 : 0, idle ? 2 : 5, dt)
      const m0 = s.m, held = (I.push - I.back) * PACE, want = clamp(held + s.owed * 3, -FASTEST, FASTEST); s.owed -= (want - held) * dt; s.v = clamp(damp(s.v, walking ? want : 0, 4, dt), -0.4 - s.m * 2.4, 1.6 + (MONTHS - s.m) * 4); if (walking) s.m = clamp(s.m + s.v * rate(s.m) * ss(0.2, 1, s.t) * dt, 0, MONTHS)
      if (Math.floor(s.m) !== Math.floor(m0)) { if (T - (s.note || 0) > 0.15) { score.play(Math.floor(s.m), 0.13); s.note = T } if (Math.floor(s.m) % 12 === 5) score.knock('metal', 0.18) } $('date').textContent = s.m >= MONTHS ? 'Now' : monthName(s.m); if (s.m > 24 && hintNow === HINTS.wind) hint('')
      this.job(s)
      if (s.m >= MONTHS && walking) { s.stage = 'now'; s.v = 0; say(LINES.now, 6); hint(HINTS.rise) }
      if (s.stage === 'now') { s.rise = clamp(s.rise + (I.push * 0.24 - I.back * 0.15) * dt); if (s.rise > 0.02) { score.mix('climb'); hint(''); $('date').hidden = true } if (s.rise > 0.5) { view.u.uVeil.value.setScalar(0.42 * (1 - ss(0.8, 1, s.rise))); veil.a = veil.to = ss(0.5, 0.8, s.rise) } }
      const z = -walkTo(s.m), up = s.rise ** 2 * 60, pace = snap ? 0 : (walkTo(s.m) - walkTo(m0)) / dt, speed = Math.abs(pace); P.set(0, up - DEPTH + fig.heights.walk, z); fig.root.position.copy(P); fig.root.scale.setScalar(1); fig.root.quaternion.identity()
      fig.walkSpeed = speed; fig.walkPhase += ((pace * dt) / strideLength(speed)) * TAU; fig.pose(s.rise > 0.03 ? 'float' : speed > 0.2 ? 'walk' : 'stand')
      const jb = ss(46.2, 47.4, s.m), cx = lerp(slim() ? -1.75 : CAMPUS.x, slim() ? -0.9 : -2.3, jb); cam.p.set(cx - I.sx * (slim() ? 0.12 : 0.3), lerp(2.7, 3.3, jb) + up * 0.8, z + 10.8); cam.l.set(cx, lerp(1.86, 3.7, jb) + up * lerp(0.2, 1.15, ss(0.55, 0.85, s.rise)), z - 16); // he walks on the right, and the camera stands back to take each scene in. Going up it looks down over the teams first, then ahead
       cam.up.copy(UP); cam.fov = 42; if (!snap) { const dz = z - s.pz; eye.p.z += dz; eye.l.z += dz } s.pz = z; shoot(dt, snap ? Infinity : 4)
      // The visitor's light is the sun. Point below the horizon and it comes down to the water as a lamp, and it's night.
      const own = sunAt(s.m), sx = lerp(I.sx, own[0], s.auto), sy = lerp(I.sy, own[1] - 0.12 * snowAt(s.m) + 1.1 * ss(0, 0.45, s.rise), s.auto), // by itself it stays up, so that everything he passes can be read, lower in winter
         sun = tmp.set(sx, sy, 0.5).unproject(camera).sub(camera.position).normalize(), day = ss(-0.05, 0.17, sun.y), low = sun.y < -0.004 ? (camera.position.y / -sun.y) : 1e9, away = lerp(Math.min(420, low * 0.95), 420, ss(0, 0.2, s.auto)), lamp = ss(0.0, -0.09, sun.y) * (1 - ss(0.1, 0.4, s.rise)) * (1 - s.auto)
      youB.position.copy(camera.position).addScaledVector(sun, away); youB.glow.scale.setScalar(150 * away / 420); youB.light.intensity = 16 * lamp
      // Clicking or holding starts ripples under it: where it touches the sea, or where the sea mirrors it.
      s.pulse = Math.max(s.pulse, I.hold && !s.rise ? 0.4 : 0); if (s.pulse && T > (s.nextRing || 0)) { const far = Math.min(low < 1e9 ? low : camera.position.y / Math.max(sun.y, 0.01), 17); ocean.touch(camera.position.x + sun.x * far, camera.position.z + sun.z * far, 1 + s.pulse * 3.5, far); s.nextRing = T + 0.42; s.pulse = 0 }
      ocean.update(T, dt, { sun, day, you: youB.position, power: lamp * 0.8, far: lerp(70, 115, day), fog: lerp(0.004, 0.36, day), eye: camera.position })
      if (campus?.update(T, dt, { m: s.m, day, early: s.t < 0.3 || s.rise > 0, tall: slim(), renderer, splash: spray }) === 'caps') { score.whoosh(0.3); for (let i = 0; i < 4; i++) setTimeout(() => now === 'water' && score.play(i * 2 + 4, 0.16), 90 * i) }
      for (const j of jobs) j.scene.update(T, dt, { on: s.t > 0.3 && s.m >= j.from && s.m < j.to, day, tall: slim(), splash: spray })
      score.energy = 0.5 * s.rise; score.riseRate = 0.1
      if (s.rise >= 1) go('ship', { from: 'water' })
    },
    /** The words for the job whose scene is up, with the month running beside them. Between jobs the month stands in the middle. */
    job(s) {
      const j = s.t > 2.4 && s.stage !== 'now' ? JOBS.find((j) => s.m < j.to) : null, box = $('job'); box.classList.toggle('off', !j); if (s.rise <= 0.02) $('date').hidden = !!j || s.m < JOBS.at(-1).to
      if (j) { box.firstElementChild.hidden = !!j.slab; $('j-who').textContent = j.who || ''; $('j-when').textContent = j.slab ? '' : j.when || monthName(s.m); $('j-head').textContent = j.head }
    },
    leave() { $('date').hidden = true; $('job').classList.add('off'); score.clock = true },
  },

  ship: { // open space: go anywhere, in any order
    enter({ arrive, back, from }) {
      stageB('space'); depth(0.4, 9000); fig.suit = 1; fig.pose('fly'); fig.look(0, 0); score.clock = true; score.mix('ship', 1.6); $('dock').hidden = false
      Object.assign(ch, { yaw: 0, pitch: -0.05, speed: 26, bank: 0, to: null, trip: null, aim: null, aimed: 0, free: !I.hold }); P.copy(START)
      if (back) { P.copy(back.group.localToWorld(tmp.set(0, 4, 62 / back.scale))); ch.yaw = ship.group.rotation.y; ch.speed = 0 } else if (from === 'water') { const m = yearsWorld.mesh, d = V(); P.lerp(m.position, 0.12); d.copy(hole.centre).sub(P); ch.yaw = Math.atan2(-d.x, -d.z) } // well clear of the planet, on Earth's side of it: Earth below, the years on the right, the hole ahead
      if (!seen.has('shipSeen')) { seen.add('shipSeen'); say(from || back ? LINES.roam : LINES.ship, 7); hint(HINTS.ship); ch.first = true } else if (score.parts.rooms > 2 && !seen.has('told')) { seen.add('told'); say(LINES.leave, 7) }
      if (arrive || from) { view.u.uVeil.value.setScalar(0); veil.a = 1; veilTo(0, 1.1, null) } this.update(1e-4, true)
    },
    leave() { $('dock').hidden = true },
    update(dt, snap) {
      const s = ch, turnTo = (dir, k) => { const y = Math.atan2(-dir.x, -dir.z), p = Math.asin(clamp(dir.y / dir.length(), -1, 1)); s.yaw += ((((y - s.yaw + Math.PI * 3) % TAU) + TAU) % TAU - Math.PI) * (1 - Math.exp(-dt * k)); s.pitch = damp(s.pitch, p, k, dt) }
      if (s.trip) { // on the way to another world
        s.trip.k = clamp(s.trip.k + dt * (0.13 + I.push * 0.12)); const m = s.trip.place.mesh, e = s.trip.k ** 2.2, r = m.scale.x; tmp.copy(m.position).sub(s.trip.from); const L = tmp.length(); P.copy(s.trip.from).addScaledVector(tmp, (e * (L - r * 1.02)) / L); turnTo(tmp.copy(m.position).sub(P), 2.5); s.speed = 60 + 300 * s.trip.k; I.x *= 1 - dt * 2
        const toSea = s.trip.place.id === 'water'; if (toSea) yearsWorld.u.uMist.value = ss(0.6, 0.95, s.trip.k); view.u.uVeil.value.setScalar(toSea ? 0.42 : 0); veil.a = veil.to = ss(0.86, 1, s.trip.k)
        if (s.trip.k >= 1) { yearsWorld.u.uMist.value = 0; if (toSea) go('water'); else { go('city', { back: { p: V(300, 330, 500), yaw: Math.PI / 2 - 0.5 } }); veilTo(0, 1.4, null) } return }
      } else if (s.to) { // picked by name: fly there for them
        const g = s.to; let goal = null, face = null
        if (g.group) { goal = g.group.localToWorld(V(0, 0, 58 / g.scale)); face = tmp2.set(0, 0, -1).transformDirection(g.group.matrixWorld).clone() } else if (g.id === 'ship') { goal = ship.group.localToWorld(V(0, 14, 210)); face = V(0, 0, -1).transformDirection(ship.group.matrixWorld) } else if (g.id === 'canyon') goal = V(0, R0, GATE - 30)
        if (g.mesh) this.leaveFor(g)
        else if (goal) { tmp.copy(goal).sub(P); const d = tmp.length(); s.go = damp(s.go || 0, Math.min(330, d * 1.7 + 6), 2.2, dt); s.speed = 0; if (d < 6) { s.to = null; s.speed = 10; s.go = 0 } else { P.addScaledVector(tmp, Math.min(1, (s.go * dt) / d)); turnTo(d > 80 || !face ? tmp : face, 3) } }
        if (I.hold && s.t > 1 && Math.hypot(I.x, I.y) > 0.45) { s.to = null; s.go = 0 } // steer away to take over again
      } else {
        const open = ss(170, 420, P.distanceTo(SHIP)) // out in the open there is far to go, so he goes faster
        s.yaw -= steer(I.x) * 1.2 * dt; s.pitch = damp(s.pitch, steer(I.y) * 1.15, 2.4, dt); s.speed = damp(s.speed, lerp(7, lerp(105, 210, open), I.push) * (1 - Math.min(1, I.back * 1.6)), I.push > 0.2 ? 0.9 : 1.4, dt)
        const off = tmp.copy(OPEN_SPACE).sub(P), far = off.length(); if (far > 900) turnTo(off, 0.9 * ss(900, 1200, far))
      }
      s.bank = damp(s.bank, s.trip ? 0 : -steer(I.x) * 0.9, 3, dt); fwd.set(-Math.sin(s.yaw) * Math.cos(s.pitch), Math.sin(s.pitch), -Math.cos(s.yaw) * Math.cos(s.pitch)); if (!s.trip) { P.addScaledVector(fwd, s.speed * dt); hold(P, ship.gates, dt); if (!threading(ship.gates)) { ship.group.worldToLocal(P); ship.push(P, 2.2); ship.group.localToWorld(P) } }
      fig.root.position.copy(P); fig.root.quaternion.setFromEuler(E.set(s.pitch, s.yaw, s.bank, 'YXZ')); E.order = 'XYZ'; fig.root.rotateX(-1.32); fig.root.scale.setScalar(1)
      const right = tmp.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)); youB.position.copy(P).addScaledVector(fwd, 7).addScaledVector(right, I.sx * 4.5); youB.position.y += 0.8 + I.sy * 2.6; youB.glow.scale.setScalar(2.4); youB.light.intensity = 26
      cam.p.copy(P).addScaledVector(fwd, -(7 + s.speed * 0.012)); cam.p.y += 2; cam.l.copy(P).addScaledVector(fwd, 18); cam.l.y += 1.2; cam.up.copy(UP).addScaledVector(right, -Math.sin(s.bank * 0.2)).normalize(); cam.fov = Math.min(lerp(46, 58, clamp(s.speed / 160)), wideMost()); if (!snap && s.prev) { tmp2.copy(P).sub(s.prev); eye.p.add(tmp2); eye.l.add(tmp2) } s.prev = P.clone(); shoot(dt, snap ? Infinity : 6)
      ship.update(T, dt, ship.group.worldToLocal(shipYou.copy(youB.position)), rooms); dust.you = youB.position; dust.power = 1; dust.update(dt, camera); canyon.update(T, dt, tmp.copy(youB.position).sub(canyon.group.position)); yearsWorld.update(T); earth.update(T); sizeHole(); score.energy = 0.12 + 0.6 * clamp(s.speed / 105); doorsAlong(ship.gates, dt, 230); if (now !== 'ship') return
      if (!I.hold) s.free = true // a button still held from the last place doesn't count as choosing the next one
      if (!s.trip) {
        for (const m of [yearsWorld.mesh, earth.mesh]) { const r = m.scale.x * 1.06, d = tmp.copy(P).sub(m.position).length(); if (d < r) P.copy(m.position).addScaledVector(tmp, r / d) }
        // Point at a place and keep holding: the line under its name fills, and then he goes there by himself.
        let aim = null; if (!s.to && s.free && I.hold && I.push > 0.5) for (const w of PLACES) if (w.id !== 'ship' && tmp.copy(w.mesh ? w.mesh.position : hole.centre).sub(P).normalize().dot(fwd) > (w.mesh ? 0.965 : 0.985)) aim = w
        if (aim !== s.aim) { s.aim = aim; s.aimed = 0 } else if (aim) s.aimed += dt; if (aim && s.aimed > 1.9) { s.aimed = 0; if (aim.mesh) this.leaveFor(aim); else { s.to = aim; score.whoosh(0.3) } }
        signs.begin(); const nearShip = P.distanceTo(SHIP) < 165; for (const w of PLACES) { const c = w.mesh ? w.mesh.position : w.id === 'ship' ? SHIP : hole.centre, top = tmp2.copy(c); top.y += w.mesh ? w.mesh.scale.x * (w.id === 'city' ? 0.93 : 1.2) : w.id === 'ship' ? 92 : 420; if (w.id === 'city') top.z += 60; signs.put(w.id, w.name, w.kind, top, camera, { on: w.id !== 'ship' || !nearShip, k: s.to === w ? 1 : aim === w ? clamp((s.aimed - 0.25) / 1.65) : 0 }) }
      } else hideLabels()
      if (s.first && s.t > 9 && !s.said) { s.said = true; say(LINES.roam, 6) } if (s.t > 16) hint(''); if (s.first && s.t > 45 && !s.said2) { s.said2 = true; say(LINES.leave, 7) }
      if (P.z < GATE - 6 && !s.trip && (Math.hypot(P.x, P.y - R0) < 170 || tmp.copy(hole.centre).sub(P).normalize().dot(fwd) > 0.9)) go('canyon', { carry: Math.max(s.speed, s.go || 0) }) // from any side, as long as he is heading for it
    },
    leaveFor(place) { ch.trip = { place, from: P.clone(), k: 0 }; ch.to = null; say(''); hint(''); score.whoosh(0.5) },
  },

  inside: { // a project's own little world
    enter({ gate, from }) {
      backTo = { gate, from }; rooms.add(gate.id); score.parts.rooms = rooms.size; document.querySelector(`#dock [data-id="${gate.id}"]`)?.classList.add('been'); const w = worlds[gate.id], c = doors.inside(gate, camera); ch.w = w; ch.k = 1 / gate.scale; const inv = tmp.copy(P).applyMatrix4(gate.group.matrixWorld.clone().invert()); P.copy(inv); Q.setFromRotationMatrix(gate.group.matrixWorld).invert(); fig.root.quaternion.premultiply(Q)
      cam.p.copy(c.position); cam.l.copy(c.position).add(V(0, 0, -20).applyQuaternion(c.quaternion)); cam.up.copy(UP).applyQuaternion(c.quaternion); eye.fov = camera.fov / (camera.aspect < 0.8 ? 1.42 : 1); shoot(0, Infinity); put(w.scene); before = null; depth(0.1, 600); ch.you = V(0, 1, w.centre.z + 4); score.whoosh(0.4); score.mix('inside'); say(''); document.body.classList.toggle('day', gate.id !== 'no-heat'); hint(HINTS.back)
      const p = PROJECTS[gate.id]; $('p-name').textContent = p.name; $('p-kind').textContent = p.kind; $('p-text').textContent = p.text; $('p-link').hidden = !p.link; if (p.link) { $('p-link').href = p.link; $('p-link').textContent = p.go } $('p-live').textContent = p.note || ''; $('p-back').textContent = from === 'ship' ? 'Back to the ship' : 'Back to New York'
    },
    update(dt) {
      const s = ch, w = s.w; if (s.t > 0.9) $('project').hidden = false; if (s.t > 7) hint('')
      P.lerp(tmp.set(camera.aspect < 0.8 ? 1.6 : 2.5, 1.9 + Math.sin(T * 0.7) * 0.2, -11), 1 - Math.exp(-dt * 1.5)); fig.root.position.copy(P); fig.root.scale.setScalar(damp(fig.root.scale.x === 1 && s.t < 0.05 ? s.k : fig.root.scale.x, 1, 1, dt)); fig.root.quaternion.slerp(Q.setFromEuler(E.set(-0.25, 0.45, 0.12 * Math.sin(T * 0.5))), 1 - Math.exp(-dt * 2)); fig.pose('float'); fig.look(0.2, 0.1)
      cam.p.set(I.sx * 2.6, 1.5 + I.sy * 1.1, -4.6); cam.l.copy(w.centre); if (camera.aspect > 1.2) cam.l.x -= 2.8; cam.up.copy(UP); cam.fov = 46; shoot(dt, 2.2)
      ray.setFromCamera(tmp2.set(I.x, I.y, 0), camera); const d = ray.ray.direction, o = ray.ray.origin, z = w.centre.z + 4, k = (z - o.z) / (d.z || -1e-3); if (k > 0) s.you.lerp(tmp.copy(o).addScaledVector(d, k), 1 - Math.exp(-dt * 10)); w.update(T, dt, s.you, camera.position); if (!PROJECTS[backTo.gate.id].note) $('p-live').textContent = w.readout?.() || ''; score.energy = 0.2
    },
    leave() { $('project').hidden = true; document.body.classList.remove('day'); fig.root.scale.setScalar(1) },
  },

}
/** The picture as something small on black: `scale` 0 to 1, `circle` (pixels) cuts it to a disc with a white rim. lens() puts it back. */
function lens({ scale = 1, circle = 0 } = {}) {
  if (lens.s === scale && lens.c === circle) return; lens.s = scale; lens.c = circle; const f = $('film'), r = $('rim'); document.body.style.background = scale === 1 && !circle ? '' : '#000'; f.style.transform = scale === 1 ? '' : `scale(${scale})`; f.style.clipPath = circle ? `circle(${circle / scale}px)` : ''; r.hidden = !circle; if (circle) r.style.width = r.style.height = circle * 2 + 'px'
}
const FILM = { THREE, A, B, fig, room, hole, canyon, ship, yearsWorld, earth, ocean, snow, dust, score, view, renderer, camera, cam, eye, I, P, V, W, WQ, UP, E, Q, tmp, tmp2, youRoom, youA, youB, gatesA, rooms, GATE, R0, TAU, PATHS, CHAIR_Z, SAMPLE, LINES, HINTS, $, go, say, hint, shoot, depth, put, seat, stageB, outdoors, veilTo, veil, steer, sizeHole, shipYou, slim, lens, inkU, clamp, lerp, ss, damp, get ch() { return ch }, get T() { return T }, get now() { return now }, get scene() { return scene }, get city() { return city }, get rec() { return rec }, set rec(v) { rec = v } }
Object.assign(C, makeEdge(FILM), makeHome(FILM))
const drawHole = (r) => hole.draw(r, camera); drawHole.first = (r) => { sizeHole(); hole.prepare(r, camera) }

/** True while going through a ring, with room for one fast frame past it, so nothing solid shoves us aside first. */
const threading = (gates) => gates.some((g) => { const l = g.group.worldToLocal(tmp.copy(P)); return l.z > -6 && l.z < 40 && Math.hypot(l.x, l.y) < 7 })
/** Eases the flight onto the middle of a ring when it's nearly there. */
function hold(p, gates, dt) { for (const g of gates) { tmp.copy(p); g.group.worldToLocal(tmp); const r = Math.hypot(tmp.x, tmp.y); if (tmp.z > 0 && tmp.z < 16 && r < 9) { const f = 1 - Math.exp(-dt * 1.8); tmp.x *= 1 - f; tmp.y *= 1 - f; p.copy(g.group.localToWorld(tmp)) } } }
/** Draws the world behind the nearest ring, names the rings, and notices when we pass through one. */
function doorsAlong(gates, dt, reach) {
  for (const g of gates) g.group.getWorldPosition(g.at ||= V())
  const ahead = gates.filter((g) => g.at.distanceTo(P) > 14 && g.group.worldToLocal(tmp.copy(P)).z > 0.5).sort((a, b) => a.at.distanceTo(P) - b.at.distanceTo(P)).slice(0, now === 'ship' ? 1 : 2)
  let best = null, bd = reach; for (const g of gates) { g.spin.rotation.z += dt * 0.12; g.u.uT.value = T; g.local = g.group.worldToLocal(tmp.copy(P)).clone(); const d = g.at.distanceTo(P); label(g.id, tmp2.set(0, 6.6, 0).applyMatrix4(g.group.matrixWorld), ahead.includes(g) && d < (now === 'ship' ? 190 : reach * 1.6)); if (g.local.z > -1 && d < bd) { bd = d; best = g } }
  for (const g of gates) if (g !== best) g.u.uOn.value = damp(g.u.uOn.value, 0, 4, dt)
  if (best && worlds) { const w = worlds[best.id]; w.update(T, dt); doors.draw(best, w, camera, ss(reach, reach * 0.62, bd), T) }
  for (const g of gates) { if (g.was > 0 && g.local.z <= 0 && Math.hypot(g.local.x, g.local.y) < 5) { g.was = 0; const from = now; go('inside', { gate: g, from }); return } g.was = g.local.z }
}
async function leaveWorld() {
  if (jumping || now !== 'inside') return; jumping = true; const { gate, from } = backTo; veilTo(1, 9, 0); score.whoosh(0.35); await sleep(380); for (const g of [...gatesA, ...ship.gates]) g.was = 0
  if (from === 'ship') go('ship', { back: gate }); else { const d = V(0, 0, -1).transformDirection(gate.group.matrixWorld); go('city', { back: { p: gate.group.position.clone().addScaledVector(d, 30).add(V(0, 14, 0)), yaw: Math.atan2(-d.x, -d.z) } }) }
  veilTo(0, 3, null); jumping = false
}

// ---------------------------------------------------------------- buttons and pages
$('p-back').onclick = leaveWorld; $('b-back').onclick = () => C.room.closeShelf()
$('sound').onclick = () => { score.toggle(); $('sound').blur() }
addEventListener('pointerup', (e) => { if (e.target === film) score.start() }) // on a touch screen, sound is only allowed once the finger lifts
document.addEventListener('visibilitychange', () => { if (!document.hidden && score.ctx) score.start() })
const bars = [...$('sound').querySelectorAll('i')], soundWord = $('sound').querySelector('span')
const wave = new Float32Array(256), heights = [0, 0, 0, 0]
function showSound() { // the label says what is true now, and the bars move with the real output
  const on = score.on, word = on ? 'Sound is on' : score.muted ? 'Sound is off' : 'Turn sound on'; if (soundWord.textContent !== word) { soundWord.textContent = word; $('sound').classList.toggle('silent', !on) }
  if (on) score.meter.getFloatTimeDomainData(wave)
  bars.forEach((b, i) => { let top = 0; if (on) for (let k = i * 64; k < i * 64 + 64; k++) top = Math.max(top, Math.abs(wave[k])); heights[i] = Math.max(top, heights[i] * 0.93); b.style.transform = `scaleY(${clamp(0.15 + 1.6 * Math.sqrt(heights[i]), 0.15, 1).toFixed(2)})` })
}
$('notes-btn').onclick = () => { const n = $('notes'); n.hidden = !n.hidden; $('notes-btn').setAttribute('aria-pressed', !n.hidden); $('notes-btn').blur() }
let paused = false
function closeSheets() { $('facts').hidden = $('end').hidden = true; paused = false; score.mute(score.muted) }
const openFacts = () => { $('facts').hidden = false; paused = true; if (score.ctx) score.master.gain.setTargetAtTime(0, score.ctx.currentTime, 0.2); $('f-close').focus() }
$('facts-btn').onclick = $('e-facts').onclick = openFacts; $('f-close').onclick = () => { $('facts').hidden = true; paused = false; score.mute(score.muted) }
$('again').onclick = () => { rooms.clear(); seen.clear(); score.parts = { city: false, water: false, rooms: 0 }; for (const b of $('dock').children) b.classList.remove('been'); jump('room') }
$('pass').onclick = async () => { const b = $('pass'); try { await navigator.clipboard.writeText(location.href); b.textContent = 'Copied' } catch { b.textContent = location.href } }
for (const [, p] of Object.entries(PROJECTS)) { const li = document.createElement('li'), s = document.createElement('small'), d = document.createElement('div'), n = document.createElement(p.link ? 'a' : 'b'); s.textContent = p.kind; n.textContent = p.name; if (p.link) { n.href = p.link; n.target = '_blank'; n.rel = 'noopener' } const b = document.createElement('b'); b.append(n); d.append(b, `. ${p.text}`); li.append(s, d); $('f-projects').append(li) }

// ---------------------------------------------------------------- run
let ready = false; const warm = new Warmer(renderer); let lit = false // false until the room's shaders are there: the first picture waits for them instead of holding up the page
const wet = [true, true] // which feet were in the water a moment ago
function step(dt) {
  T += dt; ch.t += dt; tickInk(T); readInput(dt); C[now].update(dt); if (now === 'room' || now === 'home') C.room.live(dt); room.clock(T); fig.update(T, dt); if (scene === A && snow.points.visible) snow.update(dt, camera); score.update(dt)
  if (now === 'water') { ocean.wade(renderer, dt, fig); fig.feet().forEach((f, i) => { if (f.down && wet[i] === false && ch.rise < 0.02) score.splash(clamp(0.18 + fig.walkSpeed * 0.05, 0, 0.45)); wet[i] = f.down }) }
  veil.a = damp(veil.a, veil.to, veil.k, dt); view.u.uVeilA.value = veil.a > 0.995 ? 1 : veil.a < 0.004 ? 0 : veil.a
}
const shade = room.shades(renderer, fig, [youRoom.light, room.lamp.light, room.moon, room.flashLight]) // the first one moves; the others stay where they are
const draw = () => { shade(); if (scene === A && city) city.through(camera, room.opening(camera)); view.render(scene, camera, before) }
function loop(t) {
  requestAnimationFrame(loop); spark.update(t / 1000, { hold: I.hold, over: cursor.classList.contains('on') }); if (!pace.frame(t)) return; showSound(); if (paused || window.__hold) return; pace.begin(); step(pace.dt); if (lit) draw(); pace.end()
}
fig.setShadow?.(true); fig.hands?.set?.(0.1, 0.022, -0.1); go('room', {}); warm.compile(A, camera).finally(() => { lit = true }); requestAnimationFrame(loop)
;(async () => {
  await sleep(60); city = await makeCity({ slice: 7 }); A.add(city.group); city.set({ you: V(0, -999, 0), power: 0, fade: 0, lights: 1 })
  const ring = (id, at, from) => { const g = makeGate(2.4); g.id = id; g.group.position.copy(at); g.group.rotation.y = Math.atan2(from.x - at.x, from.z - at.z); g.group.updateMatrixWorld(true); A.add(g.group); gatesA.push(g) }
  const n = city.places.noHeat.clone(), r = city.places.rockefeller.clone(); n.y = Math.max(n.y, 34); r.y = Math.max(r.y, 30); ring('no-heat', n, HOME); ring('christmas-map', r, n); for (const g of gatesA) g.group.visible = false
  // Everything is drawn once before it is needed, in small bites, while you are still in the dark room. A different set of lights needs its own shaders, so each set is one look.
  await warm.look(A, camera, [youA]); await warm.look(A, camera, [youRoom]); await warm.look(A, camera, [youRoom, room.group])
  campus = await makeCampus({ like: fig, rest: () => warm.rest() }); ocean.group.add(campus.group)
  for (const [make, x, z, from, to] of [[makeBiz, CAMPUS.x, CAMPUS.z, 27.5, 37.2], [makeAgility, -2.3, -12.9, 46.5, 69.4], [makeDeloitte, -2.3, -19.9, 69.8, 1e9]]) { const scene = await make({ like: fig, rest: () => warm.rest() }); scene.group.position.set(x, 0, z); ocean.group.add(scene.group); jobs.push({ scene, from, to }); await warm.rest() } // up from month `from` to month `to`
  worlds = makeWorlds({ levels: (i, k) => score.level(i, k), globe: () => city.globe() }); ready = true
  await hole.warm(warm); drawHole.first(renderer); await warm.paint(drawHole); await warm.compile(doors.view.quad, doors.view.flat); await warm.paint((r) => r.render(doors.view.quad, doors.view.flat)); { const old = renderer.getRenderTarget(); renderer.setRenderTarget(ocean.pool.a); const water = [ocean.pool.sim, ocean.pool.der].map((m) => renderer.compileAsync(m, ocean.pool.eye)); renderer.setRenderTarget(old); await Promise.all(water); await warm.rest(); ocean.pool.run(renderer, 1 / 60, 0, 0); ocean.pool.fresh = true; await warm.rest() } // the ripples: two small pictures worked out before each frame
  await warm.look(B, camera, [ocean.group], [fig.root, new THREE.Mesh(fig.visor.geometry, hole.visorMaterial)])
  await warm.look(B, camera, [ship.group, canyon.group, canyon.lights], [fig.root])
  const doorway = new THREE.PerspectiveCamera(50, 2.4, 0.1, 600); doorway.position.set(0, 1.5, 12)
  for (const id of Object.keys(PROJECTS)) { await warm.rest(); void worlds[id]; await warm.rest(); await warm.look(worlds[id].scene, camera, [], [fig.root]); for (let i = 0; i < 3; i++) { worlds[id].update(0, 0.016); doors.view.render(worlds[id].scene, doorway, null, { target: doors.out, raw: true }); await warm.rest() } } // built ahead, one at a time, and seen once through a ring
  warm.done = true
})()
Object.assign(window, { TAP: () => C[now].tap?.(), film: { get now() { return now }, get ch() { return ch }, get ready() { return ready }, I, P, go, jump, step, draw, score, fig, room, ocean, ship, HUB, PLACES, gatesA, hole, camera, eye, renderer, SHIP, START, signs, view, doors, pace, ray, warm, full(on = true) { pace.on = !on; view.scale = 1 }, get city() { return city }, get campus() { return campus }, jobs, get worlds() { return worlds }, get rec() { return rec } } })
