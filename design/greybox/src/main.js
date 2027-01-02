// The film. One continuous shot in six scenes, moved along only by what the visitor does.
import * as THREE from 'three'
import { InkView, Pace, Warmer, tickInk, inkU, visitorLight } from './ink.js'
import { Score } from './audio.js'
import { Ocean, Doors, R0, STEP, DEPTH, Z_END, walkTo, rate, fastest, sunAt } from './ocean.js'
import { makeCampus, CAMPUS, snowAt } from './uiuc.js'
import { makeFigure, readyFigure, strideLength } from './figure.js'
import { roomParts } from './room.js'
import { makeCity, makeSnow } from './city.js'
import { makeHole, canyonParts } from './space.js'
import { makeEarth, makeYears } from './planets.js'
import { sculptures } from './sculpt.js'
import { shipParts } from './ship.js'
import { file } from './files.js'
import { makeEdge } from './edge.js'
import { makeHome } from './home.js'
import { makeCursor } from './cursor.js'
import { makeSigns, makeCard } from './guide.js'
import { chart, paper, phones } from './brush.js'
import { clamp, lerp, ss, damp, TAU, slice, breathe } from './util.js'
import { perform, rootAt, feetAt, chairAt, cameraAt, cameraUp, cameraDown, cameraFollow, RESTS, LANDINGS, RISE, GLASS, OPEN, LIFT, SUIT, FLY, END } from './walk.js'
import { makeCoach } from './coach.js'
import { makeTeller } from './teller.js'
import { makeDoorway } from './doorway.js'
import { READS, JOBS, LINES, LESSONS, MONTHS, monthName, PROJECTS, HOLD, PAGE } from './story.js'

const $ = (id) => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), sleep = (ms = 0) => new Promise((r) => setTimeout(r, ms))
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

// ---------------------------------------------------------------- stage
const renderer = new THREE.WebGLRenderer({ canvas: $('film'), antialias: false, depth: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true
const view = new InkView(renderer), doors = new Doors(renderer), camera = new THREE.PerspectiveCamera(42, 1, 0.1, 9000), score = new Score()
const A = new THREE.Scene(), B = new THREE.Scene(); let scene = A, before = null; const pace = new Pace(renderer, view); doors.main = view
// Built a few milliseconds at a time, so the page answers from the start. Nothing here waits for the network.
score.ready(); await readyFigure(); const fig = makeFigure(); await breathe(); const room = await slice(roomParts({ reads: READS })); await breathe(); const snow = makeSnow(), ocean = new Ocean(); await breathe()
const hole = makeHole(renderer), canyon = { group: new THREE.Group(), lights: new THREE.Group() }, ship = { group: new THREE.Group(), gates: [] } // only their places for now: nobody sees them before space, so they are built once the room is on screen
const rocks = canyonParts({ length: 900, radius: 34, seed: 1 }, canyon); rocks.next() // its lights, which the last scene asks about, and where everything stands. The rocks themselves come later
const yearsWorld = makeYears(), earth = makeEarth(); await breathe()
let city = null, worlds = null, campus = null, jobs = [], sculpt = null, sculpting = null; const plainVisor = fig.visor.material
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
  document.documentElement.style.setProperty('--u', clamp(Math.min(w / 1720, h / 720), 0.72, 2.2).toFixed(3) + 'px');
  view.setSize(w, h, own, w * pen | 0); doors.setSize(w * pen | 0, h * pen | 0); hole.setSize(w, h, own); camera.aspect = w / h; camera.updateProjectionMatrix()
}
addEventListener('resize', fit); fit()
/**
 * Where the ship and the years stand. On a wide screen: left and right of the black hole. A phone held upright would cut both off, so there they stand in the empty sky above it, still far apart in depth,
 * the years twice as far off as the ship. Worked out from the picture on arrival: [across, up, how far], where -1 to 1 is the whole picture. The narrower the screen, the further off.
 */
let openFar = 900 // how far from the middle of open space he may stray
function arrange() {
  const a = camera.aspect, tall = a < 0.8, put = ([x, y, far], to) => { const d = (far * 0.55) / a, h = 0.658 * d; return to.set(x * h * a, 48 + y * h - 0.055 * d, 327 - d - 0.055 * y * h).add(HUB) }
  if (tall) { put([-0.38, 0.64, 760], SHIP); put([0.46, 0.67, 1480], yearsWorld.mesh.position) } else { SHIP.set(-196, 6, -70).add(HUB); yearsWorld.mesh.position.set(620, 40, -700).add(HUB) }
  openFar = tall ? Math.max(900, yearsWorld.mesh.position.distanceTo(OPEN_SPACE) + 300) : 900; ship.group.position.copy(SHIP); ship.group.updateMatrixWorld(true); yearsWorld.mesh.updateMatrixWorld(true); yearsWorld.face(START.clone().sub(yearsWorld.mesh.position))
}

// ---------------------------------------------------------------- what the visitor does
const I = { x: 0, y: 0, hold: false, push: 0, back: 0, wheel: 0, moved: 0, keys: {}, sx: 0, sy: 0, park: false, held: 0, touch: matchMedia('(pointer: coarse)').matches }
/** A finger covers what it points at, so once it slides the light rises to just above it. A tap stays exactly where it lands. */
const LIFT_UP = 58, finger = { x: 0, y: 0, far: 0 }
/**
 * Flying with a thumb. Wherever it lands is the middle of the stick, and a slide of STICK pixels from there is as far as it goes, in any direction, so nobody has to reach across the screen.
 * Every bit of a slide counts from where the thumb is now: turning back works at once. A thumb that lands on a place points at it, and may follow it across the picture; once it leaves it, it steers.
 * Earth fills the lower part of the view, where a thumb likes to rest, so resting there doesn't count as pointing. A tap on it, or its name, does.
 */
const STICK = 78, SLIP = 16, flies = () => now === 'city' || now === 'climb' || now === 'ship' || now === 'canyon'
/** Where a place or a door is on the screen, in pixels, or null. */
const whereIs = (w) => { if (!w) return null; const q = tmp.copy(w.group ? w.at || w.group.position : w.mesh ? w.mesh.position : w.id === 'ship' ? SHIP : hole.centre).project(camera); return q.z > 1 ? null : [((q.x + 1) / 2) * innerWidth, ((1 - q.y) / 2) * innerHeight] }
const aimed = () => { const w = pointed(); return w?.id === 'city' ? null : w }
const thumb = (e) => {
  const at = [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2]; I.moved = 0.25; I.byKey = false
  if (e.type === 'pointerdown') { [I.x, I.y] = finger.tap = at; finger.place = now === 'ship' ? aimed() : null; finger.on = now === 'ship' && (!!finger.place || !!e.target.closest?.('#labels')); if (!finger.on) I.x = I.y = 0; Object.assign(finger, { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, far: 0, away: 0, stick: true }); return }
  if (!finger.stick) { Object.assign(finger, { lx: e.clientX, ly: e.clientY, far: 99, on: false, stick: true }); I.x = I.y = 0; return } // it was already down when the flying began
  finger.far = Math.max(finger.far, Math.hypot(e.clientX - finger.x, e.clientY - finger.y)); if (finger.on) { [I.x, I.y] = at; const w = now === 'ship' ? aimed() : null; const mx = e.clientX - finger.lx, my = e.clientY - finger.ly; finger.lx = e.clientX; finger.ly = e.clientY
    if (w && (w === finger.place || w.group)) { finger.place = w; finger.away = 0 } /* still on it, or on a door, now that the ship is near */ else { const q = whereIs(finger.place), dx = q ? q[0] - e.clientX : 0, dy = q ? q[1] - e.clientY : 0; finger.away += Math.hypot(mx, my) - Math.max(0, (mx * dx + my * dy) / (Math.hypot(dx, dy) || 1)) } /* it has moved on and the thumb comes after it: only going elsewhere counts */
    if (finger.away > SLIP * 2.5) finger.on = false; if (finger.on) return; I.x = I.y = 0; finger.lx = e.clientX; finger.ly = e.clientY; return }
  I.x = clamp(I.x + (e.clientX - finger.lx) / STICK, -1, 1); I.y = clamp(I.y - (e.clientY - finger.ly) / STICK, -1, 1); finger.lx = e.clientX; finger.ly = e.clientY
}
const aim = (e) => {
  if (e.pointerType === 'touch' && flies()) return thumb(e); finger.stick = false
  let y = e.clientY; if (e.pointerType === 'touch') { if (e.type === 'pointerdown') Object.assign(finger, { x: e.clientX, y, far: 0 }); finger.far = Math.max(finger.far, Math.hypot(e.clientX - finger.x, y - finger.y)); y = Math.max(Math.min(y, 14), y - LIFT_UP * ss(8, 70, finger.far)) }
  I.x = (e.clientX / innerWidth) * 2 - 1; I.y = 1 - (y / innerHeight) * 2; I.moved = 0.25; I.byKey = false
}
$('labels').addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) return; score.start(); I.touch = e.pointerType === 'touch'; if (now === 'ship') { aim(e); I.named = true } else I.x = I.y = I.sx = I.sy = 0; I.hold = true }, true) // pressing a place's name, or a door's card, is holding too, until the finger lifts anywhere
const film = $('film')
let stirred = performance.now(); for (const n of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(n, () => { stirred = performance.now() }, { passive: true, capture: true }) // the bars leave the picture when nobody has moved for a while
// One rule: hold and you're the light, let go and you can choose. While you hold, the buttons fade and can't be hit.
// When you let go and move onto the controls, the light parks, he steadies, and you get an ordinary arrow.
const mapBtn = $('map-btn'); let mapTimer = 0, mapHeld = false; const inPicture = (e) => e === film || !!e?.closest?.('#map-btn')
const cursor = $('cursor'), spark = makeCursor($('spark')), body = document.body
addEventListener('pointermove', (e) => {
  const onFilm = inPicture(e.target) || !!(I.named && I.hold); if (onFilm) aim(e); I.park = !onFilm; I.touch = e.pointerType === 'touch'; cursor.hidden = I.touch; spark.move(e.clientX, e.clientY, e.timeStamp); body.classList.toggle('choosing', !onFilm)
  if (onFilm && I.touch) C[now].drag?.(e)
})
document.documentElement.addEventListener('pointerleave', () => { I.park = true; cursor.hidden = true })
addEventListener('click', (e) => { if (e.target.closest?.('button') && !inPicture(e.target)) { I.x = I.y = I.sx = I.sy = 0 } })
film.addEventListener('pointerdown', (e) => { aim(e); I.hold = true; I.touch = e.pointerType === 'touch'; spark.knock(); score.start(); film.setPointerCapture?.(e.pointerId); if (C[now].tap?.(e) === true) I.hold = false })
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { I.hold = I.named = false; const stick = finger.stick && flies(); if (stick && finger.far < SLIP) [I.x, I.y] = finger.tap; C[now].drop?.(); if (stick) { I.x = I.y = 0; finger.stick = false } /* let go: straight on and level */ const over = document.elementFromPoint(e.clientX, e.clientY); I.park = !!over && !inPicture(over); body.classList.toggle('choosing', I.park) }); addEventListener('blur', () => { I.hold = false; C[now].drop?.(); I.keys = {} }); addEventListener('contextmenu', (e) => (e.target === film || (I.touch && !e.target.closest?.('#facts, #mail, a'))) && e.preventDefault()); addEventListener('selectstart', (e) => { const t = e.target.nodeType === 1 ? e.target : e.target.parentElement; if (!t?.closest('#facts, #mail')) e.preventDefault() })
addEventListener('wheel', (e) => { if (e.target === film) I.wheel = clamp(I.wheel + clamp(e.deltaY, -120, 120) / 260, -1.4, 1.4) }, { passive: true })
addEventListener('keydown', (e) => { // the map has the keyboard while it is open
  const plain = !e.metaKey && !e.ctrlKey && !e.altKey; if (map?.isOpen) { if (e.key === 'Escape' || (plain && !e.repeat && e.key.toLowerCase() === 'm')) { e.preventDefault(); e.stopImmediatePropagation(); closeMap() } } else if (plain && !e.repeat && e.key.toLowerCase() === 'm' && !$('map-btn').hidden && $('facts').hidden && $('end').hidden) openMap()
}, { capture: true })
addEventListener('keydown', (e) => {
  if (map?.isOpen) return; if (!$('facts').hidden || !$('end').hidden || e.metaKey || e.ctrlKey || e.altKey) return
  const onButton = document.activeElement?.matches?.('button, a'); if (onButton && (e.key === ' ' || e.key === 'Enter')) return
  if (e.key === 'Escape') { if (now === 'inside' || now === 'water') doorway.go(); else if (now === 'room') C.room.closeShelf() }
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
/** A new place starts level, wherever the hand still points from the last one: steering counts once it has moved. press: a new press counts too. */
const handOn = (s, press) => { s.hand ??= { x: I.x, y: I.y, up: !I.hold }; if (!I.hold) s.hand.up = true; if (!s.on && (Math.hypot(I.x - s.hand.x, I.y - s.hand.y) > 0.16 || (press && s.hand.up && I.held > 0.25))) s.on = true; return s.on ? 1 : 0 }
const steer = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.07) ** 1.5

// ---------------------------------------------------------------- words on screen
const teller = makeTeller($('line'), LINES.dark), say = (text, cut) => teller.say(text, cut) // one line of the story, in its turn
const coach = makeCoach({ root: $('coach'), lessons: LESSONS, I, line: teller })
const doorway = makeDoorway({ renderer, root: $('labels'), bar: document.querySelector('.top'), I, camera, fig, coach, score, calm }) // the way back out of a room, and out of the years
const early = () => now === 'room' && !['window', 'shelf', 'exit'].includes(ch.stage) // the dark opening: no map yet
const about = (id) => (id === 'hold' ? HOLD : PROJECTS[id]) // the words for a door, a crate or a room
const card = makeCard($('labels'), (id, down) => named(ship.gates.find((g) => g.id === id), down))
const signs = makeSigns($('labels'), (id, down) => (id === 'window' ? now === 'room' && (ch.going = true) : named(PLACES.find((p) => p.id === id), down)))
const hideLabels = () => { signs.hide(); card.hide() }
const CLICK = () => (I.touch ? 'Tap' : 'Click') // what to do with a sign; guide.js draws the mouse or the finger beside it
const PLACES = [{ id: 'ship', name: 'The ship', kind: 'What I built' }, { id: 'canyon', name: 'The black hole', kind: 'You’ve seen this before' }, { id: 'water', name: 'The years', kind: 'My career', mesh: yearsWorld.mesh }, { id: 'city', name: 'Earth', kind: 'Back to New York', mesh: earth.mesh }]
/** A name or a card in space was pressed. Held, it is like pointing at the place itself: the visitor flies there. Let go quickly, it was a click, and he takes them. */
const named = (w, down) => { if (now !== 'ship' || ch.trip) return; if (!down) { if (!(T - ch.namedAt < 0.6)) pick(w); return } Object.assign(ch, { named: w, namedAt: T, to: null, lock: w, grip: 0, slow: false, free: true, hx: I.x, hy: I.y }) }
const pick = (g) => { if (now === 'ship' && !ch.trip && ch.to !== g) { ch.to = g; ch.in = false; ch.lock = null; coach.again('faster'); score.whoosh(0.2) } } // clicked: he goes there by himself, right through a door
const atShip = () => P.distanceTo(SHIP) < 165 // near enough for its doors to come first
const PART = { climb: 'city', letgo: 'canyon', inside: 'ship' } // which place on the map a scene without one of its own belongs to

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
function go(id, data = {}) { seen.add(id); C[now].leave?.(id); now = document.body.dataset.at = id; document.body.classList.remove('cruise', 'docked'); ch = { t: 0 }; fig.visor.material = ['canyon', 'letgo'].includes(id) ? hole.visorMaterial : plainVisor; hideLabels(); coach.clear(); doorway.hide(); fig.root.visible = true; C[id].enter(data) }
let jumping = false, paused = false
async function jump(id, data = { jumped: true }) {
  if (jumping) return; jumping = true; closeSheets(); veilTo(1, 9); await sleep(420); while (!ready || (data.id && !worldOf(data.id))) await sleep(60); if (data.id) await worldOf(data.id).ready // a room may still be building
  $('project').hidden = $('date').hidden = true; lens(); score.reset(); say('', true); go(id, data); veilTo(0, 1.6, null); jumping = false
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
const PACE = 5.5 // months a second while they hold, where nothing slows it (see rate in ocean.js)
const seat = (p, yaw) => { fig.root.position.copy(W(p.x, p.y, p.z)); fig.root.quaternion.copy(WQ).multiply(Q.setFromEuler(E.set(0, yaw, 0))); fig.root.scale.setScalar(1) }
const rooms = new Set(), SKY = 470; let backTo = null // SKY: how high over New York the city ends and the climb begins
const HAND = fig.skeleton.bones.findIndex((b) => b.name === 'handR'), SHOULDER = -1.15, tmpM = new THREE.Matrix4() // SHOULDER: which way, and how far, he looks round behind him
const CHAIR_Z = room.chair.position.z, ITEMS = { ball: 'Ball', books: 'Books', lamp: 'Lamp', screen: 'Screen', plant: 'Plant' }, LAMP_SPOT = V(-1.93, 0.87, -1.36), floorAt = new THREE.Plane(UP.clone(), -(HOME.y + 0.24))
/** Which thing in the room is being pointed at, if it is one that answers. */
function itemOf(hit) { const n = hit?.object.userData.name; if (!n) return null; if (n === 'case' || n === 'book') return 'books'; if (n === 'laptop') return 'screen'; if (n === 'desk' && spot.distanceTo(LAMP_SPOT) < 0.3 && room.group.worldToLocal(tmp.copy(hit.point)).distanceTo(LAMP_SPOT) < 0.16) return 'lamp'; return ITEMS[n] ? n : null }
/** Whether they point at the window, or through it. */
function atWindow(hit) { ray.setFromCamera(tmp2.set(I.x, I.y, 0), camera); const o = room.group.worldToLocal(tmp.copy(ray.ray.origin)), p = room.group.worldToLocal(tmp2.copy(ray.ray.origin).add(ray.ray.direction)).sub(o), k = (-2.02 - o.z) / p.z, x = o.x + p.x * k, y = o.y + p.y * k; return k > 0 && x > 0.1 && x < 2.2 && y > 0.9 && y < 2.45 && (!hit || hit.distance > k - 0.12) }
function pointAt(name) { if (pointAt.now === name) return; pointAt.now = name; cursor.classList.toggle('on', !!name); $('c-name').textContent = name && name !== 'The window' ? name : ''; $('c-name').className = name === 'The room' ? 'place' : '' }
function showBook(i) { const b = READS[i]; $('b-title').textContent = b ? b.title || `Favourite ${i + 1}` : 'My favourite reads'; $('b-by').textContent = b ? b.author || 'Waiting for Kartik’s pick' : I.touch ? 'Pick one, or tap off the books to go back.' : 'Pick one off the shelf.'; $('b-why').textContent = b?.why || '' }
const EXPLORE = 4.2 // seconds the room has to itself before something outside pulls at it
const C = {
  room: {
    enter({ jumped }) {
      put(A); before = null; depth(0.08, 7000); outdoors(false); renderer.shadowMap.autoUpdate = true; room.hideWall(0); room.setWindow(0); room.lamp.set(0); room.screen.set(0); room.screen.calm(); room.screen.write(undefined, {}); snow.points.visible = true; snow.fall = -1.4; snow.box = 80; snow.hide = new THREE.Box3().setFromPoints([W(-2.5, 0, -2.1), W(2.7, 2.8, 3.5)]); youA.visible = false; youRoom.visible = true; if (city) city.group.visible = true;
      fig.suit = 0; fig.pose('sleep'); fig.look(0, 0); Object.assign(ch, { stage: 'dark', knocks: 0, flash: 0, base: 0, q: 0, last: 0, open: true, shot: 1, close: 0, out: 0, jx: 0, jy: 0, vx: 0, vy: 0 }); rec = { path: [], knocks: [] }; fresh = false; cam.up.copy(UP); this.frame(I.sx, I.sy); shoot(0, Infinity); score.mix('dark'); score.energy = 0; score.clock = true
      Object.assign(ch, { tau: 0, rate: 0, lookX: 0, lookY: 0, turnX: 0, turnY: 0, shelf: 0, book: -1, over: -1, lampOn: 1, lampK: 1, asks: 0 }); room.chair.position.z = CHAIR_Z; room.chair.rotation.y = 0; room.calmDown(); this.behind(1); youRoom.position.copy(spot); youRoom.glow.visible = false
      inkU.uScratch.value = 0; if (jumped) say(LINES.dark)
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
      const q = s.peek || 0; if (q > 0.001) { const G = room.screen.at; cam.p.lerp(W(G.x + (slim() ? 0.24 : 0.34) + x * 0.02, G.y + 0.09 + y * 0.02, G.z + 0.66), q); cam.l.lerp(W(G.x + (slim() ? 0.25 : 0.15), G.y, G.z), q) } // close on the screen as the light comes out of the black hole on it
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
        room.screen.ripple(spot.x, spot.y, 0.35 + 0.75 * loud, true); s.flash = Math.max(s.flash, 0.3 + 0.7 * loud); if (!rec_) return; s.last = s.t; if (!s.knocks) { s.t0 = s.t; score.mix('dark') } s.knocks++; coach.count(Math.min(3, s.knocks)); rec.knocks.push({ t: s.t - s.t0, kind: 'glass', p: spot.toArray() }); this.stirs(); return
      }
      const hit = touchRoom(true), item = itemOf(hit)
      if (s.stage === 'shelf') { const b = hit?.object.userData.book; if (b !== undefined && b !== s.book) { s.book = b; score.knock('paper', 0.8); showBook(b) } else { if (s.book >= 0) score.knock('paper', 0.4); if (b !== undefined) { s.book = -1; showBook(-1) } else this.closeShelf() } return true } // the open book goes back on the shelf; anywhere off the books is back to the room
      if (s.stage === 'window' && item) {
        if (item !== 'ball') { s.press = { item, at: s.t }; if (e) { s.downX = s.lastX = e.clientX; s.slid = false } return } // a click touches it; a hold still leads him to the window
        s.touched = true; { s.grab = s.t; s.gx = I.x; s.gy = I.y; room.ball.held = room.ball.p.clone(); score.knock('soft', 0.35) }
        return true
      }
      if (s.stage === 'window' && atWindow(hit)) s.way = s.t; if (!e && s.stage === 'window' && !item) s.way = s.t // a click on the window sends him; so does the space bar
      if (s.stage === 'window') { score.knock(hit?.object.userData.kind || 'wood', 0.9); s.flash = 1; if (item === 'ball') room.ball.v.set(0.5, 1.6, 0.9); if (item === 'plant') room.shake(0.8) }
      if (e) { s.downX = s.lastX = e.clientX; s.slid = false }
    },
    /** What the knocks so far have done to him. */
    stirs() {
      const s = ch; if (s.knocks === 1) { say('', true); fig.pose('stir1') } else if (s.knocks === 2) fig.pose('stir2')
      else if (s.stage === 'dark') { coach.count(3); coach.learn('knock'); s.stage = 'heard'; s.q = 0; fig.pose('listen'); fig.look(0, 0); score.mix('silence', 0.12) }
    },
    /** From his waking to the visitor's light coming out into the room. s.q: seconds of it, which run up to 1.6 times faster while they hold; only the knocks themselves keep the visitor's own time. */
    wake(dt) {
      const s = ch, G = room.screen.at, f = dt * (1 + 0.6 * I.push), q0 = s.q, at = (t) => q0 < t && s.q >= t
      if (s.open && s.knocks && (s.t - s.last > 1.1 || s.t - s.t3 > 2.6 || (s.knocks < 3 && s.t - s.last > 9))) {
        if (s.knocks < 3 && s.t - s.last <= 9) return
        while (rec.knocks.length < 3) rec.knocks.push({ ...rec.knocks.at(-1), t: rec.knocks.at(-1).t + 0.55 }); s.open = false; let end = 0; const all = rec.knocks.slice(0, 6).map((k, i, a) => (end += i ? Math.max(0.2, k.t - a[i - 1].t) : 0)), k = Math.min(1, 2.4 / end); score.rhythm = all.map((t) => t * k); /* no two closer than his hand can knock */ if (s.knocks < 3) { s.knocks = 3; this.stirs() }
      }
      if (s.stage === 'dark') { if (s.t > 0.8) { if (!s.knocks || s.t - s.last > 3) coach.ask('knock'); if (s.knocks || !teller.busy) coach.count(s.knocks) } return } s.t3 ??= s.t; s.q += f // the words go with the first knock, the three rings say the rest; stop halfway and the words come back
      if (s.stage === 'heard') { // bolt upright, a look behind him, then the screen
        const t = s.q; if (at(1)) score.click(); s.lampOnAt = ss(1, 1.25, t); fig.look(SHOULDER * (ss(0.7, 1.05, t) - ss(2, 2.9, t)), 0.02 - 0.06 * ss(2, 2.9, t)); if (at(3)) { fig.pose('rap') } s.close = ss(1.9, 3.8, t)
        if (t > 3.85 && !s.open) { s.stage = 'answer'; s.at2 = s.t; s.raps = [...score.rhythm]; s.hits = score.rhythm.map((r) => r + fig.rapHit) }
      } else if (s.stage === 'answer') {
        const t = s.t - s.at2; while (s.raps.length && t >= s.raps[0]) { s.raps.shift(); fig.rap() } while (s.hits.length && t >= s.hits[0]) { this.rapped(s.hits.length === 1 ? 1 : 0); s.hits.shift(); if (!s.hits.length) s.lastHit = s.t }
        if (!s.hits.length && !s.told && s.t - s.lastHit > 0.3) { s.told = true; say(LINES.heard) } if (!s.hits.length && s.t - s.lastHit > 1.05) { s.stage = 'type'; s.q = 0; fig.pose('lean'); fig.look(0, -0.12); score.mix('room', 2) }
      } else { // who's there? and out comes the light
        const t = s.q, n = t < 1.35 ? room.screen.type(ASKS[0], clamp((t - 0.3) / 0.65)) : 0; if (n > (s.typed || 0)) { s.typed = n; score.key() } if (at(1.2)) fig.pose('sit'); if (at(1.35)) { room.screen.write(undefined, {}) } s.peek = ss(0.95, 1.85, t) * (1 - ss(2.35, 3.7, t)); s.core = ss(1.1, 1.8, t); if (at(2)) say(LINES.you)
        if (at(1.95)) { score.whoosh(0.22); room.screen.ripple(youRoom.position.x, youRoom.position.y, 0.8, true); s.gate = youRoom.position.clone(); youRoom.position.z = G.z + 0.03; s.flash = 0.7 } s.out = ss(1.95, 2.5, t); const back = ss(1.7, 3.3, t); s.close = 1 - back; s.shot = 1 - back
        if (t > 3.7) { s.stage = 'window'; s.peek = 0; s.free = s.t; s.asks = 1; s.shot = s.close = 0; s.out = 1; score.step = 0 }
      }
    },
    drag(e) { // a finger that slides looks around; a finger that stays put sends him to the window
      const s = ch; if (s.stage !== 'window' || s.grab || s.downX === undefined) return; if (!s.slid && Math.abs(e.clientX - s.downX) > 14) { s.slid = true; I.hold = false } if (s.slid) s.turnX = clamp(s.turnX + ((e.clientX - s.lastX) / innerWidth) * 1.9, -0.6, 0.95); s.lastX = e.clientX
    },
    drop() { // let go of the ball: a quick click is a kick, anything longer is a throw
      const s = ch, b = room.ball, q = s.press; s.press = null; if (s.way !== undefined) { if (!s.slid && s.t - s.way < 0.5 && s.stage === 'window') s.going = true; s.way = undefined }
      if (q && s.stage === 'window' && !s.slid && s.tau === 0 && s.t - q.at < 0.8) {
        s.touched = true
        if (q.item === 'books') { s.stage = 'shelf'; s.book = -1; showBook(-1); $('book').hidden = false; score.knock('wood', 0.4); say('') }
        else if (q.item === 'lamp') { s.lampOn = s.lampOn ? 0 : 1; score.click() }
        else if (q.item === 'plant') { room.shake(1); score.rustle(0.8) }
        else { room.screen.write([ASKS[s.asks++ % ASKS.length]], { size: 92, align: 'center' }); s.asked = s.t; for (let i = 0; i < 4; i++) setTimeout(() => score.key(), i * 90) }
      }
      if (!b.held) return; b.held = null; if (s.t - s.grab < 0.25 && Math.hypot(I.x - s.gx, I.y - s.gy) < 0.08) { const d = camera.getWorldDirection(tmp).applyQuaternion(WQ.clone().invert()).setY(0).normalize(); b.v.set(d.x * 2.6 + (Math.random() - 0.5) * 1.6, 2.7, d.z * 2.6); score.knock('soft', 0.9) } s.grab = 0
    },
    closeShelf() { if (ch.stage !== 'shelf') return; ch.stage = 'window'; ch.book = ch.over = -1; $('book').hidden = true },
    update(dt) {
      const s = ch, early = !['window', 'shelf', 'exit'].includes(s.stage), hit = early ? null : touchRoom(); if (early) this.wake(dt); const item = s.tau === 0 && ['window', 'shelf'].includes(s.stage) && !I.park ? itemOf(hit) : null; pointAt(s.stage === 'shelf' ? (s.shelf > 0.6 && !I.park && !I.touch && hit?.object.userData.book === undefined ? 'The room' : null) : s.grab ? 'Let go to throw' : item ? ITEMS[item] : (s.atWin = s.tau === 0 && s.stage === 'window' && !I.park && atWindow(hit)) && 'The window'); if (s.stage === 'shelf' && hit?.object.userData.book !== undefined) cursor.classList.add('on'); else if (!pointAt.now) cursor.classList.remove('on')
      if (s.stage === 'shelf' && s.book >= 0) spot.set(-1.95, 1.72, 0.05) // out of the way of the book in front of you
      s.over = s.stage === 'shelf' ? hit?.object.userData.book ?? -1 : -1; s.flash *= Math.exp(-dt * (early ? 3.2 : 1.5)); const lit = clamp(s.knocks / 3), inside = early && !s.gate
      if (inside) { // the light in the glass, knocked about by his knuckles
        this.behind(1 - Math.exp(-dt * 11)); if (s.core) { const G = room.screen.at; spot.x = lerp(spot.x, G.x + 0.263, s.core); spot.y = lerp(spot.y, G.y - 0.008, s.core) } // into the black hole on his screen, which is what it comes out of
        if (s.stage === 'answer') { const G = room.screen.at; s.near = damp(s.near || 0, 1, 2.5, dt); spot.x = lerp(spot.x, G.x - 0.14 + spot.x * 0.25 - G.x * 0.25, s.near * 0.14); spot.y = lerp(spot.y, G.y, s.near * 0.14) } s.vx += (-s.jx * 260 - s.vx * 11) * dt; s.vy += (-s.jy * 260 - s.vy * 11) * dt; s.jx += s.vx * dt; s.jy += s.vy * dt; s.felt = (s.felt || 0) * Math.exp(-dt * 5); youRoom.position.set(spot.x + s.jx, spot.y + s.jy, spot.z)
      } else { if (early) { const G = room.screen.at, k = ss(2.7, 3.3, s.q); spot.set(lerp(G.x + 0.2, -0.44, k), lerp(G.y + 0.07, 1.44, k) + 0.02 * Math.sin(T * 1.7) * k, lerp(G.z + 0.16, -1.08, k)) } /* it hangs in front of the black hole for a moment, then comes away */ youRoom.position.lerp(s.pull > 0 && !s.tau ? tmp.copy(spot).add(tmp2.set(0.3, 0.06, -0.05).multiplyScalar(s.pull)) : spot, 1 - Math.exp(-dt * (s.tau > 0 ? 3.5 : early ? 2 : lerp(2, 11, ss(0, 1.2, s.t - s.free))))) }
      room.screen.glow((s.gate || youRoom.position).x, (s.gate || youRoom.position).y, (0.62 + 0.07 * Math.sin(T * 2.1) + s.flash * 0.8 + (s.felt || 0) * 1.1) * (1 - s.out) * (early ? 1 : 0)); youRoom.glow.visible = !inside; youRoom.glow.scale.setScalar(0.42 * (early ? lerp(0.5, 1, s.out) + s.flash * 0.6 : 1))
      if (room.ball.held) { ray.setFromCamera(tmp2.set(I.x, I.y, 0), camera); if (ray.ray.intersectPlane(floorAt, tmp)) { room.group.worldToLocal(tmp); room.ball.held.set(clamp(tmp.x, -2.2, 2.4), 0.24, clamp(tmp.z, -1.85, 1.2)) } }
      if (s.knocks && rec.path.length < 900 && s.stage !== 'exit' && (s.sample = (s.sample || 0) + dt) > 0.05) { s.sample = 0; rec.path.push([s.t - s.t0, ...youRoom.position.toArray()]) }
      s.base = damp(s.base, lit, 1.2, dt); youRoom.light.intensity = inside ? 0.12 + s.flash * 8 + (s.felt || 0) * 0.5 : 0.05 + s.base * 0.75 + s.flash * 1.3 + s.shelf * 1.1; inkU.uScratch.value = clamp(0.22 + s.base * 1.1 + s.flash * 0.8); room.flash(early ? 0 : s.flash ** 1.6 * 0.9)
      s.lampK = damp(s.lampK, s.lampOn, 14, dt); room.lamp.set((early ? s.lampOnAt || 0 : 1) * s.lampK); room.screen.set(early ? lerp(0.34, 0.8, Math.max(s.lampOnAt || 0, s.flash * 0.8)) : 0.8)
      if (s.asked && s.t - s.asked > 4) { s.asked = 0; room.screen.write(undefined, {}) }
      // He is a person, not a puppet. The visitor sends him by clicking the window; from there he goes all the way out by himself, and holding makes him hurry, at any moment. Holding never starts anything.
      if (s.stage === 'window' || s.stage === 'exit') {
        snow.fall = damp(snow.fall, 5 * (s.tau ? 0 : s.pull || 0), s.pull ? 3 : 1.1, dt); /* the snow outside lifts for a moment, as it will on the way to space */ const last = city && ready ? END : RESTS.at(-1), holding = (I.hold && I.held > 0.25) || I.wheel > 0.35, t0 = s.tau; if (!t0 && I.held > 0.25 && s.atWin && s.way !== undefined) s.going = true
        if (s.going) {
          s.rate = damp(s.rate, holding ? 1.15 : s.tau > LIFT ? 0.9 : 0.6, 3.5, dt); s.tau = Math.min(last, s.tau + s.rate * dt); s.stage = 'exit'
          if (holding) s.fast = (s.fast || 0) + dt; if (s.fast > 0.9 && s.tau > 0.9 && !s.hurried) { s.hurried = true; coach.learn('hold') } if (!s.hurried && s.tau < OPEN[0]) coach.ask('hurry')
        } else if (!s.tau) { // look around first; then the knock is heard again, from outside, and he turns to the window
          const f = s.free0 = (s.free0 || 0) + (s.free0 || !teller.busy ? dt : 0), /* the room is theirs once the line has been read */ b = f - EXPLORE; if (f < EXPLORE) coach.ask('look'); else if (b > 4.4) coach.ask('window')
          // Something out there draws the whole room to the window for two seconds: the ball rolls, the leaves lean, the light drifts, the snow outside lifts. What it is stays unseen until space. He looks at the hole on his screen, then at the sky.
          s.pull = b > 0 ? ss(0, 0.5, b) * (1 - ss(2, 2.8, b)) : 0; if (b > 0 && !s.pulled) { s.pulled = true; score.whoosh(0.28); s.lookIn = s.t + 0.9; s.lookOut = s.t + 3.4; if (slim()) s.turnX = -0.4 /* on a phone the window is out of view, so the view turns with him */ } if (b > 1.1 && !s.asked2) { s.asked2 = true; say(LINES.window) }
        }
        for (const l of LANDINGS) if (t0 < l && s.tau >= l) score.knock('soft', l < 2 ? 0.12 : 0.26); if (t0 < RISE && s.tau >= RISE) score.whoosh(0.1); if (t0 < OPEN[0] && s.tau >= OPEN[0]) score.whoosh(0.35); if (t0 < GLASS && s.tau >= GLASS) score.knock('glass', 0.25)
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
      // The way on is always marked, on the window itself or by an arrow when it's out of sight. It comes after the pull, and steps back while they explore.
      s.rest = I.moved ? 0 : (s.rest || 0) + dt; const here = s.stage === 'window' && !t; if (coach.showing('window') > 1) s.signed ??= s.free0; /* the words come first, the arrow a second after them */ signs.begin(); signs.put('window', 'The window', CLICK(), W(1.2, 1.62, -2.02), camera, { on: here && s.signed !== undefined }); document.body.classList.toggle('cruise', here && s.free0 > s.signed + 6 && s.rest < 1.5 && !s.atWin)
      // him
      if (!t) { seat(tmp.set(-1.1, 0.62, -0.72), 0); if (!early) fig.pose('sit') }
      else if (t < FLY) { const r = rootAt(t); seat(tmp.set(r.x, r.y, r.z), r.yaw); fig.root.rotateX(-1.35 * r.lie); fig.act((P, clock) => perform(P, ch.tau, clock, ss(...OPEN, ch.tau))) }
      else { const r = rootAt(t); fig.ease = 0.8; seat(tmp.set(r.x, r.y, r.z), r.yaw); fig.pose('fly'); fig.root.rotateX(-1.35 * r.lie) }
      if (!early || s.out > 0) { if (out) fig.look(0, 0); else { const r = t ? rootAt(t) : { x: -1.1, y: 0.62, z: -0.75, yaw: 0 }, l = (s.lookIn > s.t && !t ? tmp.set(-0.8, 1.2, -1.7) : s.lookOut > s.t && !t ? tmp.set(1.6, 1.9, -2.2) : tmp.copy(youRoom.position)).sub(tmp2.set(r.x, r.y + 0.66, r.z)), yaw = ((Math.atan2(-l.x, -l.z) - r.yaw + Math.PI * 3) % TAU) - Math.PI; fig.look(clamp(yaw, -1.2, 1.2), clamp(Math.atan2(l.y, Math.hypot(l.x, l.z)), -0.5, 0.6)) } }
      if (t) { const c = chairAt(t); room.chair.position.z = CHAIR_Z + c.back; room.chair.rotation.y = c.turn }
      fig.suit = ss(...SUIT, t); room.setWindow(ss(...OPEN, t)); keyA.intensity = 1.9 * leaving; fillA.intensity = 0.22 * leaving; score.energy = k * 0.3
      if (t) spot.set(lerp(1.16 + I.sx * 0.35, 1.15, leaving), lerp(1.62 + I.sy * 0.22, 1.7, leaving), lerp(-1.92, -23, ss(LIFT - 0.2, END, t)))
      if (t >= END) go('city', { carry: true })
    },
    /** The ball, the plant and the books. Also runs in the last scene. */
    live(dt) {
      const s = ch; let feet = []; if (now === 'room' && s.tau > 0 && s.tau < LIFT) { feet = feetAt(s.tau); feet.forEach((f, i) => { const o = s.feet?.[i]; if (o) { f.vx = clamp((f.x - o.x) / dt, -3, 3); f.vz = clamp((f.z - o.z) / dt, -3, 3) } }); s.feet = feet }
      const right = tmp.setFromMatrixColumn(camera.matrixWorld, 0), eyeP = camera.getWorldPosition(V()).addScaledVector(camera.getWorldDirection(tmp2), slim() ? 0.62 : 0.46).addScaledVector(right, slim() ? 0 : 0.09); if (slim()) eyeP.y += 0.06; room.group.worldToLocal(eyeP)
      const n = room.life(dt, T, youRoom.position, { feet, pull: now === 'room' && !s.tau ? s.pull : 0, book: s.over ?? -1, open: s.stage === 'shelf' ? s.book : -1, eye: { p: eyeP, q: WQ.clone().invert().multiply(camera.quaternion) } })
      if (n.rustle) score.rustle(0.35 * n.rustle); if (n.bump > 0.06) score.knock('soft', 0.7 * n.bump)
    },
    leave() { inkU.uScratch.value = 1; room.flash(0); fig.ease = 0.8; room.ball.held = null; $('book').hidden = true; pointAt(null); room.chair.position.z = CHAIR_Z; room.chair.rotation.y = 0; if (ch.asked || ch.typed) room.screen.write(undefined, {}); room.screen.calm(); youRoom.glow.visible = true; youRoom.glow.scale.setScalar(0.42) },
  },

  city: {
    enter({ carry, back }) {
      put(A); before = null; depth(0.5, 9000); outdoors(true); room.setWindow(1); room.lamp.set(1); youRoom.visible = false; youA.visible = true; city.group.visible = true; snow.points.visible = true; snow.fall = 0; snow.box = 90; fig.suit = 1; fig.pose('fly'); fig.look(0, 0); renderer.shadowMap.autoUpdate = false; score.parts.city = true; score.mix('city'); score.clock = true; inkU.uScratch.value = 1
      Object.assign(ch, { yaw: Math.PI / 2, pitch: 0.02, speed: 16, bank: 0, lift: false }); if (carry) P.copy(fig.root.position); else if (back) { P.copy(back.p); ch.yaw = back.yaw; ch.t = 12; ch.speed = 40; ch.been = true } else P.copy(W(1.15, 4, -30))
      if (!back) say(LINES.city); if (!carry) this.update(1e-4, true)
    },
    update(dt, snap) {
      const s = ch, on = handOn(s); if (s.lift && I.y < -0.3 && !I.park) s.lift = false // steer down to change your mind
      s.yaw -= on * steer(I.x) * 1.25 * dt; s.pitch = damp(s.pitch, s.lift ? 1.05 : on * steer(I.y) * lerp(1.05, 1.5, ss(0.4, 0.75, I.y)), 2.6, dt); s.speed = damp(s.speed, s.lift ? lerp(120, 240, I.push) : lerp(lerp(11, 95, ss(0.15, 0.5, s.pitch)), 170, I.push), I.push > 0.2 || s.lift ? 0.8 : 1.5, dt);
      s.bank = damp(s.bank, -on * steer(I.x) * 0.9, 3, dt)
      const out = Math.hypot(P.x, P.z); if (out > 2350) { const want = Math.atan2(P.x, P.z), d = ((want - s.yaw + Math.PI * 3) % TAU) - Math.PI; s.yaw += clamp(d, -1, 1) * dt * ss(2350, 2650, out) * 2 }
      fwd.set(-Math.sin(s.yaw) * Math.cos(s.pitch), Math.sin(s.pitch), -Math.cos(s.yaw) * Math.cos(s.pitch)); P.addScaledVector(fwd, s.speed * dt)
      const floor = Math.max(city.heightAt(P.x, P.z), city.heightAt(P.x + fwd.x * s.speed * 0.35, P.z + fwd.z * s.speed * 0.35), 0) + 7
      if (P.y < floor) { P.y = damp(P.y, floor, 5, dt); s.pitch = Math.max(s.pitch, 0) } if (P.y > 520) P.y = damp(P.y, 520, 2, dt)
      fig.root.position.copy(P); fig.root.quaternion.setFromEuler(E.set(s.pitch, s.yaw, s.bank, 'YXZ')); E.order = 'XYZ'; fig.root.rotateX(-1.32); fig.root.scale.setScalar(1)
      const right = tmp.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)); youA.position.copy(P).addScaledVector(fwd, 7).addScaledVector(right, I.sx * 4.5); youA.position.y += 0.8 + I.sy * 2.6; youA.light.intensity = 26; youA.glow.scale.setScalar(2.4)
      cam.p.copy(P).addScaledVector(fwd, -(6.2 + s.speed * 0.016)); cam.p.y += 1.9; cam.l.copy(P).addScaledVector(fwd, 16); cam.l.y += 1.2; cam.up.copy(UP).addScaledVector(right, -Math.sin(s.bank * 0.22)).normalize(); cam.fov = Math.min(lerp(44, 62, clamp(s.speed / 170)), wideMost() * 1.18); shoot(dt, snap ? Infinity : 7)
      city.set({ you: youA.position, power: 1, fade: 0, lights: 1 }); snow.you = youA.position; snow.power = 1; score.energy = clamp(s.speed / 170)
      // The way on is up, from anywhere: a sign that is always straight ahead and overhead, and snow that starts to rise as he does.
      const rising = s.pitch > 0.2 && P.y > 110; snow.fall = damp(snow.fall, 3 * ss(130, SKY, P.y), 1.5, dt); tmp.set(P.x - Math.sin(s.yaw) * 300, P.y + 700, P.z - Math.cos(s.yaw) * 300)
      signs.begin(); signs.put('up', 'Space', s.lift || rising ? 'Going up' : I.touch ? 'Slide up' : 'Point up and hold', tmp, camera, { on: s.been ? s.t > 1 : s.signed || rising || s.lift, k: rising || s.lift ? clamp((P.y - 60) / (SKY - 60)) : 0 }); document.body.classList.toggle('cruise', I.push > 0.6 && !rising && !s.lift)
      // Two controls, taught one after the other each time he first comes out here: steer, then fly. Only what they do while a lesson is up counts, so nobody misses one. Then the city is theirs, and after a while the way up is pointed out, once.
      if (!s.been && s.t > 1.8) {
        if (!coach.over('steer')) { coach.ask('steer'); if (coach.showing('steer') > 0.8 && I.moved && Math.hypot(I.x, I.y) > 0.12 && (s.steered = (s.steered || 0) + dt) > 0.9) coach.learn('steer') }
        else if (!coach.over('fly')) { coach.ask('fly'); if (coach.showing('fly') > 0.8 && I.push > 0.4 && (s.flown = (s.flown || 0) + dt) > 0.9) coach.learn('hold') }
      }
      s.calm = s.been || coach.over('fly') ? (s.calm || 0) + dt : 0; if (s.calm > 10 && !s.lift && !rising) coach.ask('up'); if (coach.showing('up') > 1) s.signed = true; /* the words come first, the Space sign a second after them */ if (s.lift) coach.ask('faster', { soon: true })
      if (rising && s.pitch > 0.35 && P.y > 370) s.lift = true // above the roofs he carries on by himself, held or not
      if (P.y > SKY && (s.lift || rising)) go('climb', { v0: Math.max(60, fwd.y * s.speed) })
    },
  },

  climb: { // he goes on by himself all the way; holding only makes it quicker
    enter({ v0 = 90 } = {}) { Object.assign(ch, { c: 0, q: 0, y0: P.y, v0, az: Math.atan2(camera.position.x - P.x, camera.position.z - P.z) }); score.mix('climb'); say(LINES.climb); ch.fall = snow.fall },
    update(dt) {
      const s = ch; s.c = clamp(s.c + (0.075 + I.push * 0.06 - I.back * 0.12) * dt); if (s.c >= 1) s.q = clamp(s.q + (0.17 + I.push * 0.08) * dt)
      const c = s.c, y = s.y0 + s.v0 * 3.5 * (1 - Math.exp(-s.t / 3.5)) + 26000 * c ** 3.1 + 38000 * s.q + 60000 * s.q ** 2; /* the second half takes over at the speed the first ends with */ P.y = y; P.x += steer(I.x) * 8 * dt; depth(lerp(0.5, 2, ss(0.2, 0.5, c)), 200000); if (I.held > 1) coach.learn('hold'); if (c < 0.9) coach.ask('faster', { soon: true })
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

  water: { // he stands still until the visitor makes time pass
    enter({ jumped }) {
      stageB('sea'); depth(0.25, 3000); score.parts.water = true; Object.assign(ch, { m: 0, v: 0, owed: 0, rise: 0, auto: 0, pulse: 0, node: null, head: null, pend: 0, winding: false, rest: 0, spin: 0, quiet: 9, steady: 0, did: 0, ran: 0, still: 0, race: 0, orbit: 0, clock: 0, up: !I.hold && !I.push }); fig.suit = 1; fig.look(0, 0.1); fig.walkPhase = 0; ocean.reset(); campus?.reset(); for (const j of jobs) j.scene.reset(); score.mix('water'); score.energy = 0; score.clock = false; $('date').hidden = true; $('date').classList.add('off'); say(LINES.water); if (!jumped) { veil.a = 1; veilTo(0, 0.7, 0.42) }
      doorway.enter({ to: 'space', leave: leaveYears, passing: true, low: true }); before = doorway.before; $('y-back').hidden = false
      this.update(1e-4, true)
    },
    tap() { if (doorway.press()) return true; ch.pulse = 1; ch.node = ch.head = null }, // a finger landing somewhere new isn't a turn
    /** How far the hand has turned since the last frame, in radians, clockwise positive. It is read from the way the hand is heading, so a circle of any size counts, anywhere on the screen, and a full one is always one turn. */
    turned(dt) {
      const s = ch, x = I.x * camera.aspect, y = I.y; let a = 0; s.quiet += dt; if (I.byKey) { s.node = null; return 0 } s.node ??= [x, y]
      const dx = x - s.node[0], dy = y - s.node[1]; if (Math.hypot(dx, dy) > 0.04) { const h = Math.atan2(dy, dx); if (s.head !== null) { a = -around(h - s.head); if (Math.abs(a) > (s.winding ? 2.6 : 1.2)) a = 0 } /* straight back the way it came, or a corner on the way to where the circle starts */ s.head = h; s.node = [x, y]; s.quiet = 0 }
      if (s.quiet > 0.5) { s.head = null; s.pend = 0; s.winding = false } // resting: what follows is a new move
      if (s.winding || !a) return a; s.pend += a; if (Math.abs(s.pend) < 0.7) return 0; s.winding = true; return s.pend // a slight curve is only moving about
    },
    update(dt, snap) {
      const s = ch, walking = s.stage !== 'now', key = (n) => (I.keys['arrow' + n] ? 1 : 0), keys = clamp(key('right') + key('up') - key('left') - key('down'), -1, 1); if (!I.hold && I.push < 0.05) s.up = true /* the press that flew him here doesn't count */
      // Circling winds the years: twelve months a turn, owed to him and walked off as fast as he can go. Holding, or the keys, lets time run by itself while the hand rests; a finger that goes round is only going round.
      const a = walking ? this.turned(dt) : 0; s.spin = damp(s.spin, 0, 3, dt) + (Math.abs(a) / TAU) * 3; s.owed = clamp(s.owed + (a / TAU) * 12, -Math.min(24, s.m), Math.min(24, MONTHS - s.m + 1))
      const round = ss(0.08, 0.25, s.spin), idle = (I.push > 0.1 && round < 0.5 && !(I.moved && !I.hold)) || keys || !handOn(s) || s.rest > 4; /* the sun stands by itself until the hand moves, and again once it rests, so that he is never left in the dark */ s.rest = I.moved ? 0 : s.rest + dt; s.auto = damp(s.auto, idle ? 1 : 0, idle ? 2 : 5, dt); s.steady = damp(s.steady, calm ? round : ss(1.1, 1.8, s.spin), 4, dt); if (s.auto < 0.02) s.orbit = 0
      const m0 = s.m, top = fastest(s.m), held = clamp((s.up || s.t > 1.8 || I.wheel ? I.push : 0) - I.back + keys, -1, 1) * PACE * rate(s.m) * (1 - round), pull = s.owed * 2.5; s.v = clamp(damp(s.v, walking ? held + clamp(pull, -top, top) : 0, 10, dt), Math.max(-top, -0.4 - s.m * 2.4), Math.min(top, 1.6 + (MONTHS - s.m) * 4)); if (walking) s.m = clamp(s.m + s.v * ss(0.2, 1, s.t) * dt, 0, MONTHS)
      const went = s.m - m0; if (went * s.owed > 0) s.owed -= Math.sign(went) * Math.min(Math.abs(s.owed), (Math.abs(went) * Math.abs(pull)) / (Math.abs(pull) + Math.abs(held))); const fast = snap ? 0 : Math.abs(went) / dt; s.race = damp(s.race, ss(1.2, 7, fast), 3, dt)
      if (Math.floor(s.m) !== Math.floor(m0)) { if (T - (s.note || 0) > 0.15) { score.play(Math.floor(s.m), 0.13); s.note = T } if (Math.floor(s.m) % 12 === 5) score.knock('metal', 0.18) } this.tell(s, dt, fast, a, held)
      if (s.m >= MONTHS && walking) { s.stage = 'now'; s.v = 0; say(LINES.now); s.nowAt = s.t }
      if (s.stage === 'now') { s.rise = clamp(s.rise + (I.push * 0.2 + (s.t - s.nowAt > 4 ? 0.06 : 0) - I.back * 0.2) * dt); if (s.t - s.nowAt > 4 && s.rise < 0.4) coach.ask('faster', { soon: true }); if (s.rise > 0.02) { score.mix('climb'); $('date').hidden = true } if (s.rise > 0.5) { view.u.uVeil.value.setScalar(0.42 * (1 - ss(0.8, 1, s.rise))); veil.a = veil.to = ss(0.5, 0.8, s.rise) } }
      const z = -walkTo(s.m), up = s.rise ** 2 * 60, pace = snap ? 0 : (walkTo(s.m) - walkTo(m0)) / dt, speed = Math.abs(pace); P.set(0, up - DEPTH + fig.heights.walk, z); fig.root.position.copy(P); fig.root.scale.setScalar(1); fig.root.quaternion.identity()
      fig.walkSpeed = speed; fig.walkPhase += ((pace * dt) / strideLength(speed)) * TAU; fig.pose(s.rise > 0.03 ? 'float' : speed > 0.2 ? 'walk' : 'stand')
      const jb = ss(46.2, 47.4, s.m), cx = lerp(slim() ? -1.75 : CAMPUS.x, slim() ? -0.9 : -2.3, jb); cam.p.set(cx - I.sx * (slim() ? 0.12 : 0.3), lerp(2.7, 3.3, jb) + up * 0.8, z + 10.8); cam.l.set(cx, lerp(1.86, 3.7, jb) + up * lerp(0.2, 1.15, ss(0.55, 0.85, s.rise)), z - 16); // he walks on the right, and the camera stands back to take each scene in. Going up it looks down over the teams first, then ahead
       cam.up.copy(UP); cam.fov = 42; if (!snap) { const dz = z - s.pz; eye.p.z += dz; eye.l.z += dz } s.pz = z; shoot(dt, snap ? Infinity : 4)
      // The visitor's light is the sun. Point below the horizon and it comes down to the water as a lamp, and it's night.
      // Held, it goes round by itself, a turn a year, and dips to dusk: less where time slows for a scene, so that everything he passes can be read. Circled faster than about once a second it settles too, and the paths of the days carry on: the picture never flashes.
      s.orbit += (fast / 12) * TAU * dt; const own = sunAt(s.m), alone = Math.max(s.auto, s.steady), sway = calm ? 0 : s.race * (1 - s.steady) * ss(3, 8, fast), sx = lerp(I.sx, own[0] + sway * 0.3 * Math.sin(s.orbit), alone), sy = lerp(I.sy, own[1] - 0.12 * snowAt(s.m) - sway * 0.13 * (1 - Math.cos(s.orbit)) + 1.1 * ss(0, 0.45, s.rise), alone),
         sun = tmp.set(sx, sy, 0.5).unproject(camera).sub(camera.position).normalize(), day = s.day = snap ? ss(-0.05, 0.17, sun.y) : damp(s.day, ss(-0.05, 0.17, sun.y), 7, dt), low = sun.y < -0.004 ? (camera.position.y / -sun.y) : 1e9, away = lerp(Math.min(420, low * 0.95), 420, ss(0, 0.2, alone)), lamp = ss(0.0, -0.09, sun.y) * (1 - ss(0.1, 0.4, s.rise)) * (1 - alone)
      youB.position.copy(camera.position).addScaledVector(sun, away); youB.glow.scale.setScalar(150 * away / 420); youB.light.intensity = 16 * lamp
      // Clicking or holding starts ripples under it: where it touches the sea, or where the sea mirrors it.
      s.pulse = Math.max(s.pulse, I.hold && !s.rise ? 0.4 : 0); if (s.pulse && T > (s.nextRing || 0)) { const far = Math.min(low < 1e9 ? low : camera.position.y / Math.max(sun.y, 0.01), 17); ocean.touch(camera.position.x + sun.x * far, camera.position.z + sun.z * far, 1 + s.pulse * 3.5, far); s.nextRing = T + 0.42; s.pulse = 0 }
      ocean.update(T, dt, { sun, day, you: youB.position, power: lamp * 0.8, far: lerp(70, 115, day), fog: lerp(0.004, 0.36, day), eye: camera.position, race: s.race, year: ((s.m - 4.7) / 12) * TAU })
      if (campus?.update(T, dt, { m: s.m, day, early: s.t < 0.3 || s.rise > 0, tall: slim(), renderer, splash: spray }) === 'caps') { score.whoosh(0.3); for (let i = 0; i < 4; i++) setTimeout(() => now === 'water' && score.play(i * 2 + 4, 0.16), 90 * i) }
      for (const j of jobs) j.scene.update(T, dt, { on: s.t > 0.3 && s.m >= j.from && s.m < j.to, day, tall: slim(), splash: spray })
      score.energy = 0.5 * s.rise
      doorway.update(dt); doorway.carry(); cursor.classList.toggle('on', doorway.over); if (s.rise > 0.02 && !doorway.going) doorway.hide()
      if (s.rise >= 1) go('ship', { from: 'water' })
    },
    /** The words: the lesson, the month running in the sky while time passes, and the job whose scene is up. */
    tell(s, dt, fast, a, held) {
      // Taught when he arrives, and again whenever nothing has happened for a while: nothing here moves without them.
      s.still = fast > 0.3 || a || I.push > 0.1 ? 0 : s.still + dt; s.did = coach.showing('circle') ? s.did + Math.abs(a) : 0; s.ran = coach.showing('circle') && held && fast > 0.3 ? s.ran + dt : 0; if (I.held > 1) coach.learn('hold')
      if (s.did > TAU / 3 || s.ran > 1) { coach.learn('circle'); s.taught = true } if (s.stage !== 'now' && s.t > 1.2 && (coach.showing('circle') || !s.taught || s.still > 5)) coach.ask('circle')
      const d = $('date'), n = s.stage === 'now' ? 'Now' : Math.round(s.m); if (s.said !== n) { s.said = n; d.textContent = n === 'Now' ? n : monthName(n) } s.clock = fast > 0.3 ? 1.6 : s.clock - dt; d.classList.toggle('off', !(s.clock > 0) || s.stage === 'now'); if (s.rise <= 0.02) d.hidden = false
      const j = s.t > 2.4 && s.stage !== 'now' && (s.job || !teller.busy) ? JOBS.find((j) => s.m < j.to) : null, box = $('job'); box.classList.toggle('off', !j); if (!j || s.job === j) return
      s.job = j; box.firstElementChild.hidden = !!j.slab; $('j-who').textContent = j.who || ''; $('j-when').textContent = j.when || ''; $('j-head').textContent = j.head
    },
    drop() { doorway.drop() },
    leave() { $('y-back').hidden = true; cursor.classList.remove('on'); $('date').hidden = true; $('job').classList.add('off'); score.clock = true },
  },

  ship: { // open space: the visitor flies, to anything, in any order
    enter({ arrive, back, from, near }) { // back: out of that door. near: straight to the ship, from the map. Otherwise the grand view, with everything there is in it
      arrange(); stageB('space'); depth(0.4, 9000); fig.suit = 1; fig.pose('fly'); fig.look(0, 0); score.clock = true; score.mix('ship', 1.6)
      Object.assign(ch, { yaw: 0, pitch: -0.05, turn: 0, speed: 26, bank: 0, to: null, in: false, trip: null, lock: null, was: null, rest: 0, best: null, slow: false, free: !I.hold }); P.copy(START); const first = !near && !seen.has('grand') // nobody misses the grand view: whoever hasn't had it yet comes out of a door into that
      if (near) { P.copy(ship.group.localToWorld(tmp.set(0, 1, slim() ? 158 : 145))); ch.yaw = ship.group.rotation.y; ch.pitch = ch.speed = 0 } // facing it, just far enough back to see all of it
      else if (back && first) { const k = slim() ? 0 : clamp((2 - camera.aspect) / 1.54); P.z += 1150 * k; ch.yaw = -0.076 * k } // the narrower the screen, the further back it takes to get it all in
      else if (back) { const d = back.group.position; P.copy(ship.group.localToWorld(tmp.set(d.x * 0.92, d.y * 0.3, d.z + (slim() ? 100 : 86)))); ch.yaw = ship.group.rotation.y; ch.pitch = 0; ch.speed = 0; ch.best = back } // out in front of that door, far enough back to see the next one
      else if (from === 'water') { const m = yearsWorld.mesh, d = V(); P.lerp(m.position, 0.12); d.copy(hole.centre).sub(P); ch.yaw = Math.atan2(-d.x, -d.z) } // well clear of the planet, on Earth's side of it: Earth below, the years on the right, the hole ahead
      if (!seen.has('shipSeen')) { seen.add('shipSeen'); ch.first = true } if (first) { seen.add('grand'); say(LINES.ship) } else if (rooms.size > 2 && !seen.has('told')) { seen.add('told'); say(LINES.leave) }
      if (arrive || from) { view.u.uVeil.value.setScalar(0); veil.a = 1; veilTo(0, 1.1, null) } this.update(1e-4, true)
    },
    tap() { ch.down = T },
    /** A quick click on a place itself, not only on its name, goes there too. */
    drop() { const s = ch, quick = T - s.down < 0.3, n = s.named; s.down = undefined; if (n) { const held = T - s.namedAt; s.named = null; s.namedAt = T; /* the browser's own click follows, and has been dealt with */ if (held < 0.3) pick(n); return } if (!quick || s.trip) return; const w = pointed(true); if (w) pick(w) },
    update(dt, snap) {
      const s = ch, turnTo = (dir, k) => { const y = Math.atan2(-dir.x, -dir.z), p = Math.asin(clamp(dir.y / dir.length(), -1, 1)), f = 1 - Math.exp(-dt * k), d = around(y - s.yaw) * f; s.yaw += d; if (dt) s.turn = damp(s.turn, d / dt, 5, dt); s.pitch = damp(s.pitch, p, k, dt) }
      const top = topSpeed(), nearShip = atShip(); seen.add(nearShip ? 'near' : 'space'); if (I.moved) s.stirred = T
      if (s.trip) { // the last stretch to another world. Flown there: he goes in at the speed he came with. Clicked: all the way from here.
        const q = s.trip, m = q.place.mesh, toSea = q.place.id === 'water'; q.t += dt; q.v = damp(q.v, q.flown ? lerp(170, TOP, I.push) : lerp(...CLICKED, I.push) * TOP, 1.6, dt); s.speed = q.v
        const L = tmp.copy(m.position).sub(P).length(), left = L - m.scale.x * 1.02, secs = left / Math.max(q.v, 1); tmp2.copy(past(tmp2.copy(m.position))).sub(P).normalize(); if (q.flown) tmp2.lerp(fwd, 1 - ss(0, 0.6, q.t)).normalize(); P.addScaledVector(tmp2, Math.min(Math.max(left, 0), q.v * dt)); turnTo(q.flown ? tmp.copy(m.position).sub(P) : tmp2, 2.6)
        if (toSea) yearsWorld.u.uMist.value = ss(2.2, 0.35, secs); view.u.uVeil.value.setScalar(toSea ? 0.42 : 0); veil.a = veil.to = ss(0.75, 0.06, secs)
        if (left < 1 + q.v * 0.04) { yearsWorld.u.uMist.value = 0; if (toSea) go('water'); else { go('city', { back: { p: V(300, 330, 500), yaw: Math.PI / 2 - 0.5 } }); veilTo(0, 1.4, null) } return }
      } else if (s.to) { // clicked: he goes there by himself, a little slower than they could fly it
        const g = s.to; let goal, face = null, last = 6
        if (g.mesh) return this.leaveFor(g)
        if (g.id === 'canyon') goal = past(V(0, R0, GATE - 30))
        else if (g.id === 'ship') { goal = ship.group.localToWorld(V(0, 4, slim() ? 125 : 100)); face = V(0, 0, -1).transformDirection(ship.group.matrixWorld) }
        else { // round to the front if he is behind it, then onto its middle line, then through
          const l = g.group.worldToLocal(tmp.copy(P)).multiplyScalar(g.scale), lat = Math.hypot(l.x, l.y); if (l.z > 8 && lat < l.z * 0.4) s.in = true; if (l.z < 0 || lat > Math.max(8, l.z)) s.in = false
          if (l.z < 6 && !s.in) goal = ship.group.localToWorld(V(ship.group.worldToLocal(tmp2.copy(P)).x < 0 ? -120 : 120, 0, 55)); else { goal = g.group.localToWorld(V(0, 0, (s.in ? -10 : 42) / g.scale)); if (!s.in) face = V(0, 0, -1).transformDirection(g.group.matrixWorld) } last = 0
        }
        tmp.copy(goal).sub(P); const d = tmp.length(); s.speed = damp(s.speed, Math.min(Math.max(top, 30) * lerp(...CLICKED, I.push), s.in ? 24 + d * 0.8 : d * 1.2 + 9), s.speed > top ? 4 : 2.2, dt)
        if (d < last) { s.to = s.hand = null; s.on = false; s.speed = 6 } else { turnTo(d > 60 || !face ? tmp : face, 3); P.copy(tmp.copy(goal).sub(P).multiplyScalar(Math.min(1, (s.speed * dt) / d)).add(P)) }
        if (!I.hold || I.held < 0.1) { s.ox = I.x; s.oy = I.y } else if (s.t > 1 && Math.hypot(I.x - s.ox, I.y - s.oy) > 0.45) s.to = null // holding hurries him; hold and steer away to take over again
      } else {
        // Point at a place and hold: he turns until it is straight ahead and flies at it. That lasts while they keep pointing at it or keep their hand still; steer away and he follows the hand again at once.
        const w = s.free && (I.hold || s.on) ? pointed() : null; s.rest = w && w === s.was ? s.rest + dt : 0; s.was = w
        if (!I.hold || !s.free) { if (s.lock) { s.on = false; s.hand = null } s.lock = null; s.slow = false } /* let go: he looks where he was heading, until the hand moves again */ else {
          const moved = s.lock ? Math.hypot(I.x - s.hx, I.y - s.hy) : 1
          if (w && s.rest > 0.15 && (w === s.lock ? !s.slow : moved > 0.04 || (s.lock.id === 'ship' && w.group && !s.named))) { if (w !== s.lock) s.grip = 0; s.lock = w; s.hx = I.x; s.hy = I.y; s.slow = false } else if (moved > 0.12) { s.lock = null; s.slow = false }
        }
        if (w?.group && s.rest > 0.15 && !I.park) { s.pin = w; (s.pinAt ||= V()).copy(P) } else if (s.pin && s.pinAt.distanceTo(P) > 30) s.pin = null // pointing at a door is enough to open it
        const on = handOn(s, true), k = s.lock; let want = -on * steer(I.x) * 1.2, up = on ? steer(I.y) * 1.15 : 0, q = 2.4, ease = 1
        if (k) {
          s.grip = Math.min(1, (s.grip || 0) + dt * 2); if (k.group) { const l = k.group.worldToLocal(tmp.copy(P)), lat = Math.hypot(l.x, l.y); k.group.localToWorld(tmp.set(0, 0, lat > l.z * 0.9 && lat > 5 ? lat * 0.7 : l.z < 5 ? -6 : l.z * 0.45)) } /* onto its middle line first, so that he comes at it from the front */ else if (k.id === 'ship') ship.group.localToWorld(tmp.set(0, 0, 60)); else past(tmp.copy(k.mesh ? k.mesh.position : hole.centre))
          tmp.sub(P); const d = tmp.length(); if (k.id === 'ship' && d < 45 && s.best) { s.lock = s.best; s.slow = true } // in front of the ship and still holding: gently on to the open door
          want = clamp(around(Math.atan2(-tmp.x, -tmp.z) - s.yaw) * 2.6, -1.1, 1.1) * s.grip; up = Math.asin(clamp(tmp.y / d, -1, 1)); q = 2.4 * s.grip; if (k.group) ease = lerp(0.12, 1, ss(0.55, 0.93, tmp.dot(fwd) / d)) // he turns before he goes, so the door he is in front of doesn't take him in instead
        }
        s.turn = damp(s.turn, want, 9, dt); s.yaw += s.turn * dt; s.pitch = damp(s.pitch, up, q, dt)
        const l = nearShip && !I.hold ? ship.group.worldToLocal(tmp.copy(P)) : null, close = l && l.z > 0 && l.z < 74 && Math.abs(l.x) < 90 && fwd.dot(tmp2.copy(SHIP).sub(P)) > 0
        const drift = !I.hold && w && T - (s.stirred ?? -9) < 6 ? (nearShip ? 4 : 45) : close ? -9 * ss(74, 60, l.z) : nearShip ? 0 : 7, full = (s.slow ? 11 : top) * (k ? ease : 1 - 0.65 * ss(0.4, 0.85, Math.abs(I.x))), to = lerp(drift, full, k ? I.push : on * I.push) * (1 - Math.min(1, I.back * 1.6)) // without holding he drifts, faster towards something they point at; close to the ship he floats back a little, until the doors can be seen again
        s.speed = damp(s.speed, to, s.speed > to ? (I.hold ? 4 : nearShip ? 3.2 : 1.5) : 1.3, dt)
        const off = tmp.copy(OPEN_SPACE).sub(P), far = off.length(); if (far > openFar) turnTo(off, 0.9 * ss(openFar, openFar + 300, far))
      }
      s.bank = damp(s.bank, clamp(s.turn * 0.8, -0.8, 0.8), 3, dt); fwd.set(-Math.sin(s.yaw) * Math.cos(s.pitch), Math.sin(s.pitch), -Math.cos(s.yaw) * Math.cos(s.pitch)); if (!s.trip) { if (!s.to) P.addScaledVector(fwd, s.speed * dt); hold(P, ship.gates, dt); if (!threading(ship.gates)) { ship.group.worldToLocal(P); ship.push(P, 2.2); ship.group.localToWorld(P) } }
      fig.root.position.copy(P); fig.root.quaternion.setFromEuler(E.set(s.pitch, s.yaw, s.bank, 'YXZ')); E.order = 'XYZ'; fig.root.rotateX(-1.32); fig.root.scale.setScalar(1)
      const right = tmp.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)); youB.position.copy(P).addScaledVector(fwd, 7).addScaledVector(right, I.sx * 4.5); youB.position.y += 0.8 + I.sy * 2.6; youB.glow.scale.setScalar(2.4); youB.light.intensity = 26
      cam.p.copy(P).addScaledVector(fwd, -(7 + s.speed * 0.012)); cam.p.y += 2; cam.l.copy(P).addScaledVector(fwd, 18); cam.l.y += 1.2; cam.up.copy(UP).addScaledVector(right, -Math.sin(s.bank * 0.2)).normalize(); cam.fov = Math.min(lerp(46, 60, clamp(s.speed / 260)), wideMost()); if (!snap && s.prev) { tmp2.copy(P).sub(s.prev); eye.p.add(tmp2); eye.l.add(tmp2) } s.prev = P.clone(); shoot(dt, snap ? Infinity : 6)
      ship.update(T, dt, ship.group.worldToLocal(shipYou.copy(youB.position)), rooms); dust.you = youB.position; dust.power = 1; dust.update(dt, camera); canyon.update(T, dt, tmp.copy(youB.position).sub(canyon.group.position)); yearsWorld.update(T); earth.update(T); sizeHole(); score.energy = 0.12 + 0.6 * clamp(s.speed / 150); s.best = doorsAlong(ship.gates, dt, 230, s.best, s.to?.group ? s.to : s.lock?.group ? s.lock : s.pin); if (now !== 'ship') return
      if (!I.hold) s.free = true // a button still held from the last place doesn't count as choosing the next one
      this.sign(s, nearShip); if (!s.trip) for (const w of PLACES) if (w.mesh) { // flying into a world is how you visit it; brush past and it only nudges you aside
        const r = w.mesh.scale.x, L = tmp.copy(w.mesh.position).sub(P).length(), gap = L - r, into = tmp.dot(fwd) / L > Math.cos(Math.asin(Math.min(1, r / L)) * 0.92); if (into && !s.to && s.speed > 6 && (s.lock === w || s.on) && gap < Math.max(24, s.speed * 1.15)) return this.leaveFor(w, true)
        if (gap < r * 0.06) P.copy(w.mesh.position).addScaledVector(tmp, (-r * 1.06) / L)
      }
      // The lesson is learned by flying, not by clicking. It stands back while they fly, and comes back small if they get stuck.
      if (I.hold && s.free && !s.to && !s.trip && (s.lock || s.on) && (s.flown = (s.flown || 0) + dt) > 1.1) coach.learn('glide'); if (s.to || (s.trip && !s.trip.flown)) coach.ask('faster', { soon: true }); else if (!s.trip && !(I.hold && I.held > 1.8) && !(slim() && card.id)) coach.ask('space'); document.body.classList.toggle('cruise', !!s.to || (I.push > 0.6 && s.t > 4))
      if (atShip() && !seen.has('built') && !teller.busy) { seen.add('built'); say(LINES.built) }
      if (s.first && s.t > 45 && !coach.busy && !s.said2) { s.said2 = true; say(LINES.leave) }
      if (P.z < GATE - 6 && !s.trip && (Math.hypot(P.x, P.y - R0) < 170 || tmp.copy(hole.centre).sub(P).normalize().dot(fwd) > 0.9)) go('canyon', { carry: s.speed }) // from any side, as long as he is heading for it
    },
    /** The names over the places, and the card beside the open door. */
    sign(s, nearShip) {
      if (s.trip) return hideLabels(); const g = s.best, d = g ? g.at.distanceTo(P) : 1e9
      const facing = nearShip && tmp.copy(SHIP).sub(P).normalize().dot(fwd) > 0.4, rings = nearShip ? ship.gates.map(seenAt) : []; document.body.classList.toggle('docked', facing) // in front of the ship its doors come first: other places only at the edge, and quieter
      const c = g && d < 170 && d > 17 && g.local.z > 2 && !(s.to === g && d < 45) && (rings.length ? rings[ship.gates.indexOf(g)] : seenAt(g)); if (c && c[0] > 0 && c[0] < innerWidth && c[1] > 0 && c[1] < innerHeight) card.put((g.words ??= { id: g.id, ...about(g.id) }), ...c, g.group.position.x > 20 ? 1 : -1, rings.filter((o) => o && o !== c)); else card.hide()
      signs.begin(card.box); for (const w of PLACES) { const c = w.mesh ? w.mesh.position : w.id === 'ship' ? SHIP : hole.centre, top = tmp2.copy(c); top.y += w.mesh ? w.mesh.scale.x * (w.id === 'city' ? 0.93 : 1.2) : w.id === 'ship' ? 92 : 420; if (w.id === 'city') top.z += 60; if (slim() && (w.id === 'ship' || w.id === 'water')) top.y = c.y - (w.id === 'ship' ? 84 : w.mesh.scale.x * 1.62); /* on a phone these two stand high up, so their names go under them */ signs.put(w.id, w.name, w.kind, top, camera, { on: w.id !== 'ship' || !nearShip, middle: !facing, clear: facing ? rings.filter(Boolean) : null, sure: s.to === w || s.lock === w }) }
    },
    leaveFor(place, flown = false) { ch.trip = { place, flown, v: ch.speed, t: 0 }; ch.to = ch.lock = null; say(''); if (!flown) coach.again('faster'); score.whoosh(0.5) },
  },

  inside: { // a project's own little world. In the hold, each crate leads to one more
    /** straight: not through the door but at once, from the map or from the hold. */
    enter({ gate, id = gate.id, from = 'ship', straight }) {
      const w = worldOf(id); backTo = { gate, id, from }; rooms.add(id); if (from === 'hold') rooms.add('hold'); score.parts.rooms = Math.min(8, rooms.size); Object.assign(ch, { w, k: 1 / gate.scale, you: V(0, 1, w.centre.z + 4), shown: undefined, taps: 0 }); this.frame(w)
      if (straight) { P.set(slim() ? 1.6 : 2.5, 1.5, -9); if (w.you) P.copy(w.you(T).p); ch.k = 1; fig.root.scale.setScalar(1); fig.root.quaternion.setFromEuler(E.set(-0.25, 0.45, 0)) }
      else { const c = doors.inside(gate, camera), inv = tmp.copy(P).applyMatrix4(gate.group.matrixWorld.clone().invert()); P.copy(inv); Q.setFromRotationMatrix(gate.group.matrixWorld).invert(); fig.root.quaternion.premultiply(Q); cam.p.copy(c.position); cam.l.copy(c.position).add(V(0, 0, -20).applyQuaternion(c.quaternion)); cam.up.copy(UP).applyQuaternion(c.quaternion); eye.fov = cam.fov = camera.fov / (slim() ? 1.42 : 1) }
      shoot(0, Infinity); put(w.scene); before = null; depth(0.1, 600); score.whoosh(0.4); score.mix('inside'); say(''); document.body.classList.toggle('day', !w.dark); document.body.dataset.room = id; this.panel(id === 'hold' ? null : id); $('p-back').textContent = from === 'hold' ? 'Back to the hold' : 'Back to the ship'; if (w.port) w.port.visible = false
      doorway.enter({ to: from, leave: leaveWorld }); before = doorway.before
    },
    /** What the panel says: this project, or in the hold the crate their light is on, or the hold itself. */
    panel(id) {
      if (ch.shown === id) return; ch.shown = id; const p = id ? PROJECTS[id] : HOLD, crate = backTo.id === 'hold'; $('p-name').textContent = p.name; $('p-kind').textContent = p.kind; $('p-text').textContent = p.text || p.line; $('p-link').hidden = crate || !p.link; if (p.link) { $('p-link').href = p.link; $('p-link').textContent = p.go } $('p-in').hidden = !crate || !id; $('p-live').textContent = p.note || ''
    },
    /** The way out is pointed out once this room's own lesson has been and gone and they have had a good look round; never in the middle of a story the room is telling. */
    wayOut(s, w, dt, lesson) {
      const own = LESSONS[lesson]; s.free = (s.did || coach.over(lesson) || (coach.knows(own.skill) && !coach.showing(lesson))) && !doorway.over ? (s.free || 0) + dt : s.free || 0; s.still = w.busy ? 0 : (s.still || 0) + dt
      s.ripe = !doorway.going && s.free > (lesson === 'tell' ? 26 : 9) && (s.still > 1 || !!coach.showing('leave')) && !coach.over('leave'); if (s.ripe) coach.ask('leave')
    },
    frame(w) {
      cam.up.copy(UP); if (w.view) { const v = w.view({ x: I.sx, y: I.sy, slim: slim() }); cam.p.copy(v.p); cam.l.copy(v.l); cam.fov = v.fov || 46; return }
      cam.p.set(I.sx * 2.6, 1.5 + I.sy * 1.1, -4.6); cam.l.copy(w.centre); if (camera.aspect > 1.2) cam.l.x -= 2.8; cam.fov = 46
    },
    tap() { if (doorway.press()) return true; Object.assign(ch, { down: T, dx: I.x, dy: I.y }) },
    drop() { doorway.drop(); const s = ch; if (T - s.down < 0.5 && Math.hypot(I.x - s.dx, I.y - s.dy) < 0.09) s.press = T + (I.touch ? 0.22 : 0); s.down = undefined }, // a finger lands somewhere new, so the light gets a moment to arrive first
    update(dt) {
      const s = ch, w = s.w, lesson = w.lesson || 'light', on = (!doorway.over && !doorway.going && w.picked?.()) || null; if (s.t > 0.9) $('project').hidden = false; if (I.moved) s.lit = (s.lit || 0) + dt
      if (backTo.id === 'hold' && on && PROJECTS[on] && s.lit) this.panel(on); cursor.classList.toggle('on', doorway.over || (!!(w.over ?? on) && !!s.lit)); const did = lesson === 'light' ? s.lit > 1.5 : lesson === 'crates' ? on && s.lit > 0.5 : s.taps > 1; if (did) { s.did = true; coach.learn(LESSONS[lesson].skill) }
      this.wayOut(s, w, dt, lesson); if (!s.did && !s.ripe) coach.ask(lesson)
      if (s.press && T >= s.press) { s.press = 0; s.taps++; ray.setFromCamera(tmp2.set(I.x, I.y, 0), camera); const hit = w.tap?.(camera.position, ray.ray.direction), id = PROJECTS[hit] ? hit : PROJECTS[on] ? on : null; if (backTo.id === 'hold' && id) { this.panel(id); s.open = id; s.openAt = T + 0.35 } } // a pressed crate jumps first, then lets them in
      if (s.open && T > s.openAt) { change({ gate: backTo.gate, id: s.open, from: 'hold', straight: true }); s.open = null }
      const him = w.you?.(T); P.lerp(him ? him.p : tmp.set(slim() ? 1.6 : 2.5, 1.9 + Math.sin(T * 0.7) * 0.2, -11), 1 - Math.exp(-dt * 1.5)); fig.root.position.copy(P); fig.root.scale.setScalar(damp(fig.root.scale.x === 1 && s.t < 0.05 ? s.k : fig.root.scale.x, 1, 1, dt)); fig.root.quaternion.slerp(Q.setFromEuler(him?.turn?.isEuler ? him.turn : E.set(-0.25, him?.turn ?? 0.45, 0.12 * Math.sin(T * 0.5))), 1 - Math.exp(-dt * 2)); fig.pose('float'); fig.look(0.2, 0.1)
      this.frame(w); shoot(dt, 2.2)
      ray.setFromCamera(tmp2.set(I.x, I.y, 0), camera); const d = ray.ray.direction, o = ray.ray.origin, z = w.centre.z + 4, k = (z - o.z) / (d.z || -1e-3); if (k > 0) s.you.lerp(tmp.copy(o).addScaledVector(d, k), 1 - Math.exp(-dt * (I.touch ? 24 : 10))); w.update(T, dt, s.you, camera.position); if (!PROJECTS[s.shown || backTo.id]?.note) $('p-live').textContent = w.readout?.() || ''; score.energy = 0.2; doorway.update(dt); doorway.carry()
    },
    leave() { if (ch.w.port) ch.w.port.visible = true; cursor.classList.remove('on'); $('project').hidden = true; document.body.classList.remove('day'); fig.root.scale.setScalar(1) },
  },

}
/** The picture as something small on black: `scale` 0 to 1, `circle` (pixels) cuts it to a disc with a white rim. lens() puts it back. */
function lens({ scale = 1, circle = 0 } = {}) {
  if (lens.s === scale && lens.c === circle) return; lens.s = scale; lens.c = circle; const f = $('film'), r = $('rim'); document.body.style.background = scale === 1 && !circle ? '' : '#000'; f.style.transform = scale === 1 ? '' : `scale(${scale})`; f.style.clipPath = circle ? `circle(${circle / scale}px)` : ''; r.hidden = !circle; if (circle) r.style.width = r.style.height = circle * 2 + 'px'
}
const FILM = { THREE, A, B, fig, room, hole, canyon, ship, yearsWorld, earth, ocean, snow, dust, score, view, renderer, camera, cam, eye, I, P, V, W, WQ, UP, E, Q, tmp, tmp2, youRoom, youA, youB, rooms, GATE, R0, TAU, PATHS, CHAIR_Z, SAMPLE, LINES, PAGE, teller, coach, $, go, say, shoot, depth, put, seat, stageB, outdoors, veilTo, veil, steer, sizeHole, shipYou, slim, lens, inkU, clamp, lerp, ss, damp, get ch() { return ch }, get T() { return T }, get now() { return now }, get scene() { return scene }, get city() { return city }, get rec() { return rec }, set rec(v) { rec = v } }
Object.assign(C, makeEdge(FILM), makeHome(FILM))
const drawHole = (r) => hole.draw(r, camera); drawHole.first = (r) => { sizeHole(); hole.prepare(r, camera) }

/** True while going through a ring, with room for one fast frame past it, so nothing solid shoves us aside first. */
const threading = (gates) => gates.some((g) => { const l = g.group.worldToLocal(tmp.copy(P)); return l.z > -6 && l.z < 40 && Math.hypot(l.x, l.y) < 7 })
/** Eases the flight onto the middle of a ring when it's nearly there. */
function hold(p, gates, dt) { for (const g of gates) { tmp.copy(p); g.group.worldToLocal(tmp); const r = Math.hypot(tmp.x, tmp.y); if (tmp.z > 0 && tmp.z < 16 && r < 9) { const f = 1 - Math.exp(-dt * 1.8); tmp.x *= 1 - f; tmp.y *= 1 - f; p.copy(g.group.localToWorld(tmp)) } } }
const around = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI // an angle, the short way round
// How fast he can fly here, flat out. Coming up to the ship he slows by himself, so the doors are easy to line up with; turned away from it he picks up speed again. A click is never quicker: CLICKED is the part of this it gets, without and with holding.
const TOP = 250, CLICKED = [0.62, 0.74]
function topSpeed() {
  const l = ship.group.worldToLocal(tmp.copy(P)), d = Math.hypot(Math.max(Math.abs(l.x) - 75, 0), Math.max(Math.abs(l.y) - 36, 0), Math.max(l.z - 12, -l.z - 30, 0)), away = Math.min(TOP, 70 + d * 1.6), to = tmp.copy(SHIP).sub(P).normalize().dot(fwd)
  return lerp(away, Math.min(TOP, 24 + d * 0.8), Math.max(ss(0.5, 0.85, to), ss(90, 40, d) * ss(-0.6, -0.1, to)))
}
/** The place under the visitor's light, if any: a door of the ship once he is near enough to tell them apart, then whatever is in front. exact: for a click. */
function pointed(exact) {
  ray.setFromCamera(tmp2.set(I.x, I.y, 0), camera); const o = ray.ray.origin, dir = ray.ray.direction, far = P.distanceTo(SHIP); let best = null, close = 1; const try_ = (w, at, r, slack) => { const d = tmp.copy(at).sub(o).length(), q = tmp.angleTo(dir) / (Math.asin(Math.min(1, r / d)) + slack); if (q < close) { close = q; best = w } }
  if (far < 340) for (const g of ship.gates) if (g.local?.z > 1) try_(g, g.at, 13, exact ? 0.004 : 0.012); if (best) return best
  for (const w of PLACES) if (w.id !== 'ship') try_(w, w.mesh ? w.mesh.position : hole.centre, w.mesh ? w.mesh.scale.x * (w.id === 'water' ? 1.3 : 1) : 260, 0.012); if (far > 165) { close = 1; const was = best; best = null; try_(PLACES[0], SHIP, 85, 0.012); best ||= was } return best
}
/** The way to `goal`, written into it: straight there, or first round the ship when that is in between. */
const BOX = [[-96, 96], [-66, 68], [-36, 14]], wa = V(), wb = V()
function past(goal) {
  if (P.distanceTo(SHIP) > 260) return goal; ship.group.worldToLocal(wa.copy(P)); ship.group.worldToLocal(wb.copy(goal)); let t0 = 0, t1 = 1
  for (const [k, [lo, hi]] of BOX.entries()) { const o = wa.getComponent(k), d = wb.getComponent(k) - o || 1e-6, a = (lo - o) / d, b = (hi - o) / d; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)) } if (t0 >= t1) return goal
  let best = null, least = 1e9; const z = wa.z > 0 ? 38 : -60; for (const [x, y] of [[-128, wa.y], [128, wa.y], [wa.x, 96], [wa.x, -92]]) { const l = Math.hypot(x - wa.x, y - wa.y, z - wa.z) + Math.hypot(x - wb.x, y - wb.y, z - wb.z); if (l < least) { least = l; best = [x, y, z] } } return ship.group.localToWorld(goal.set(...best))
}
/** A room by the id of its door or crate, or null while the sculptures it needs are still on their way. */
const worldOf = (id) => (worlds && (id !== 'superintelligence' || sculpt) ? worlds[id] : null)
/** Where a ring is on the screen: its middle and its radius, in pixels, or null when it is behind us. */
const seenAt = (g) => { const q = tmp.copy(g.at).project(camera); return q.z > 1 ? null : [((q.x + 1) / 2) * innerWidth, ((1 - q.y) / 2) * innerHeight, ((6.5 * g.scale) / tmp2.copy(g.at).sub(camera.position).length()) * (innerHeight / 2) / Math.tan((camera.fov * Math.PI) / 360)] }
/** Only the part of the room that the door lets us see is drawn. */
function doorFrame(c) {
  for (const t of [doors.view.rt, doors.out]) { t.scissorTest = !!c; if (!c) continue; const k = t.width / innerWidth, r = c[2] * 1.25 + 8, x0 = clamp((c[0] - r) * k, 0, t.width), x1 = clamp((c[0] + r) * k, 0, t.width), y0 = clamp(t.height - (c[1] + r) * k, 0, t.height), y1 = clamp(t.height - (c[1] - r) * k, 0, t.height); t.scissor.set(Math.floor(x0), Math.floor(y0), Math.ceil(x1 - x0), Math.ceil(y1 - y0)) }
}
/** Turns the rings, opens the nearest door, which stays `was` until another is clearly nearer, or the one they chose, `pin`, and notices when he flies through one. */
function doorsAlong(gates, dt, reach, was, pin) {
  let best = null, bd = 1e9; for (const g of gates) { g.group.getWorldPosition(g.at ||= V()); g.spin.rotation.z += dt * 0.12; g.u.uT.value = T; g.local = g.group.worldToLocal(tmp.copy(P)).clone(); const d = g.at.distanceTo(P), d2 = d - (g === was ? 7 : 0) - (g === pin ? 400 : 0) + 160 * Math.max(0, Math.abs(tmp.copy(g.at).project(camera).x) - 0.7); /* one at the very edge of the picture can wait */ if (g.local.z > -1 && d < reach && d2 < bd) { bd = d2; best = g } }
  for (const g of gates) if (g !== best) g.u.uOn.value = damp(g.u.uOn.value, 0, 4, dt)
  const w = best && worldOf(best.id); if (w) { const near = best.at.distanceTo(P), c = near > 40 ? seenAt(best) : [0, 0, 1e5]; if (c && c[0] > -c[2] && c[0] < innerWidth + c[2] && c[1] > -c[2] && c[1] < innerHeight + c[2]) { w.update(T, dt); doorFrame(c); doors.draw(best, w, camera, ss(reach, reach * 0.62, near), T); doorFrame(null) } }
  for (const g of gates) { if (g.was > 0 && g.local.z <= 0 && Math.hypot(g.local.x, g.local.y) < 5) { if (!worldOf(g.id) || (ch.lock?.group && ch.lock !== g)) { P.copy(g.group.localToWorld(tmp.set(g.local.x, g.local.y, 0.5))); continue } g.was = 0; go('inside', { gate: g }); return null } g.was = g.local.z }
  return best
}
/** From one room into another, or back out to the ship, behind a short veil. */
async function change(to) {
  if (jumping || now !== 'inside') return; jumping = true; const { gate, from } = backTo; veilTo(1, 9, 0); score.whoosh(0.35); await sleep(380); for (const g of ship.gates) g.was = 0
  if (to) go('inside', to); else if (from === 'hold') go('inside', { gate, straight: true }); else go('ship', { back: gate })
  veilTo(0, 3, null); jumping = false
}
const leaveWorld = () => change(null)
/** Out of the years before they are over: to the same place in space as at their end. */
async function leaveYears() { if (jumping || now !== 'water') return; jumping = true; veilTo(1, 9, 0); await sleep(380); if (now === 'water') go('ship', { from: 'water' }); jumping = false }

// ---------------------------------------------------------------- the map
// Made once the film is ready, so that it holds nothing up. The film stands still behind it; the music plays on.
let map = null, mapped = false
$('map-btn').innerHTML = `${chart()}<b>Map</b>`
// It lies in the picture, not among the controls: the light passes over it without stopping, and only a click on it opens it. Held, it is the same as holding anywhere else.
mapBtn.addEventListener('pointerdown', (e) => { aim(e); I.touch = e.pointerType === 'touch'; mapHeld = false; clearTimeout(mapTimer); mapTimer = setTimeout(() => { mapHeld = I.hold = true }, 280) })
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => clearTimeout(mapTimer), true)
function openMap() {
  if (!map || map.isOpen || jumping) return; score.start(); I.hold = false; I.keys = {}; hideLabels(); paused = mapped = true; $('map-btn').setAttribute('aria-expanded', true); 
  const been = new Set(seen); if (!seen.has('near') && !rooms.size) been.delete('ship') // the scene is called 'ship' for all of space, so what counts is having been close
  map.open({ at: now === 'ship' && !atShip() ? 'space' : PART[now] || now, room: now === 'inside' ? backTo.id : null, seen: been, rooms })
}
function closeMap() { if (map.isOpen) map.close(); mapClosed() }
function mapClosed() { if (!mapped) return; paused = mapped = false; $('map-btn').setAttribute('aria-expanded', false); $('map-btn').blur() }
/** A scene starts from its beginning; Space is the grand view above Earth, the ship is right in front of it; a project is entered at once, whichever door or crate it is behind. */
function visit(id) { closeMap(); if (id === 'space' || id === 'ship') return jump('ship', { jumped: true, near: id === 'ship' }); if (id !== 'hold' && !PROJECTS[id]) return jump(id); const from = PROJECTS[id]?.hold ? 'hold' : 'ship'; jump('inside', { gate: ship.gates.find((g) => g.id === (from === 'hold' ? 'hold' : id)), id, from, straight: true }) }
$('map-btn').onclick = (e) => { if (e.detail && mapHeld) return; if (map?.isOpen) closeMap(); else openMap() }

// ---------------------------------------------------------------- buttons and pages
for (const id of ['p-back', 'y-back']) { const b = $(id); b.onclick = () => doorway.go(); b.onfocus = () => doorway.focus(b.matches(':focus-visible')); b.onblur = () => doorway.focus(false) } $('p-in').onclick = () => { if (ch.shown && backTo.id === 'hold') change({ gate: backTo.gate, id: ch.shown, from: 'hold', straight: true }) }; $('b-back').onclick = () => C.room.closeShelf()
$('sound').prepend(document.createRange().createContextualFragment(phones())); $('facts-btn').prepend(document.createRange().createContextualFragment(paper()))
$('sound').onclick = () => { if (score.muted) { score.start(); score.mute(false) } else score.mute(true); $('sound').blur() } // before the first knock it says what the knock will bring
addEventListener('pointerup', (e) => { if (e.target === film) score.start() }) // on a touch screen, sound is only allowed once the finger lifts
document.addEventListener('visibilitychange', () => { if (!document.hidden && score.ctx) score.start() })
const soundWord = $('sound').querySelector('span'), wave = new Float32Array(256); let loud = 0, heard = 1
function showSound() { // the label says what is true now, and the cups swell with the real output
  const word = score.muted ? 'Sound off' : 'Sound on'; if (soundWord.textContent !== word || !$('sound').ariaLabel) { $('sound').ariaLabel = $('sound').title = word; soundWord.textContent = word; $('sound').classList.toggle('silent', score.muted) }
  let top = 0; if (score.on) { score.meter.getFloatTimeDomainData(wave); for (const v of wave) top = Math.max(top, Math.abs(v)) } loud = Math.max(top, loud * 0.93); const k = Math.round((1 + 0.45 * clamp(Math.sqrt(loud))) * 40) / 40; if (k !== heard) { heard = k; $('sound').style.setProperty('--loud', k) }
}
/** His name on the wall until the first knock. Then it goes up into the corner, where it stays. */
const title = { e: $('title').firstElementChild, small: document.querySelector('.top b'), x: 0, y: 0, k: '', met: false, show() {
  const met = now !== 'room' || ch.stage !== 'dark' || ch.knocks > 0
  if (met !== this.met) {
    this.met = met; this.run?.cancel(); body.classList.remove('meeting'); const a = this.e.getBoundingClientRect(), css = getComputedStyle(this.e), pad = [parseFloat(css.paddingLeft), parseFloat(css.paddingTop)]; body.classList.toggle('met', met); $('title').style.opacity = ''
    if (met && now === 'room' && !calm) { const b = this.small.getBoundingClientRect(), k = parseFloat(getComputedStyle(this.small).fontSize) / parseFloat(css.fontSize), mid = (b.height - parseFloat(css.fontSize) * k) / 2; body.classList.add('meeting'); const run = this.run = this.e.animate([{ transform: 'none' }, { transform: `translate(${b.x - a.x - pad[0] * k}px, ${b.y - a.y - pad[1] * k + mid}px) scale(${k})` }], { duration: 1100, delay: 120, easing: 'cubic-bezier(.6, 0, .2, 1)', fill: 'both' }); run.onfinish = () => { body.classList.remove('meeting'); run.cancel() } }
  }
  if (met) return; this.x += (I.x - this.x) * 0.14; this.y += (I.y - this.y) * 0.14; if (!this.box || this.w !== innerWidth + innerHeight) { this.w = innerWidth + innerHeight; this.box = this.e.getBoundingClientRect() }
  const k = `${Math.round((this.x + 1) * innerWidth / 2 - this.box.x)}px ${Math.round((1 - this.y) * innerHeight / 2 - this.box.y)}px`; if (k !== this.k) { this.k = k; const [x, y] = k.split(' '); this.e.style.setProperty('--lx', x); this.e.style.setProperty('--ly', y) }
} }
document.fonts?.ready.then(() => { title.box = null })
function closeSheets() { $('facts').hidden = $('end').hidden = true; paused = false; score.mute(score.muted) }
const openFacts = () => { $('facts').hidden = false; paused = true; if (score.ctx) score.master.gain.setTargetAtTime(0, score.ctx.currentTime, 0.2); $('f-close').focus() }
$('facts-btn').onclick = $('e-facts').onclick = openFacts; $('f-close').onclick = () => { $('facts').hidden = true; paused = false; score.mute(score.muted) }
$('again').onclick = () => { rooms.clear(); seen.clear(); coach.clear(); score.parts = { city: false, water: false, rooms: 0 }; jump('room') }
{ // the plain page: all its words are ours, from PAGE in story.js
  const link = ([words, to]) => `<a href="${to}"${to.startsWith('mailto') ? '' : ' target="_blank" rel="noopener"'}>${words}</a>`, text = (t) => `<p>${t}</p>`, plus = '<i class="open" aria-hidden="true"></i>'
  const row = ({ when, name, role, line, more = [], links = [] }) => { // one line, and the rest behind it if there is any
    const top = (b) => `<span class="top-line">${b}${role ? ', ' + role : ''}</span><p>${line}</p>`, rest = more.map(text).join('') + (links.length ? `<p class="go">${links.map(link).join('')}</p>` : '')
    return `<li><small>${when}</small><div>${rest ? `<details><summary>${top(`<b>${name}</b>`)}</summary><div class="more">${rest}</div></details>` : top(`<b>${name}</b>`)}</div></li>`
  }
  $('f-intro').innerHTML = PAGE.intro.map(text).join(''); for (const e of document.querySelectorAll('#facts .links')) e.innerHTML = PAGE.links.map(link).join('')
  $('f-work').innerHTML = PAGE.work.map(row).join(''); $('f-projects').innerHTML = PAGE.projects.map(row).join('')
}

// ---------------------------------------------------------------- run
let ready = false; const warm = new Warmer(renderer); let lit = false // false until the room's shaders are there: the first picture waits for them instead of holding up the page
const wet = [true, true] // which feet were in the water a moment ago
function step(dt) {
  T += dt; ch.t += dt; tickInk(T); readInput(dt); C[now].update(dt); if (now === 'room' || now === 'home') C.room.live(dt); room.clock(T); teller.update(dt, coach.big); coach.update(dt); fig.update(T, dt); if (scene === A && snow.points.visible) snow.update(dt, camera); score.update(dt)
  if (now === 'water') { ocean.wade(renderer, dt, fig); fig.feet().forEach((f, i) => { if (f.down && wet[i] === false && ch.rise < 0.02) score.splash(clamp(0.18 + fig.walkSpeed * 0.05, 0, 0.45)); wet[i] = f.down }) }
  veil.a = damp(veil.a, veil.to, veil.k, dt); view.u.uVeilA.value = veil.a > 0.995 ? 1 : veil.a < 0.004 ? 0 : veil.a
}
const shade = room.shades(renderer, fig, [youRoom.light, room.lamp.light, room.moon, room.flashLight]) // the first one moves; the others stay where they are
const draw = () => { shade();; if (scene === A && city) city.through(camera, room.opening(camera)); view.render(scene, camera, before) }
function loop(t) {
  requestAnimationFrame(loop); body.classList.toggle('quiet', performance.now() - stirred > 3000 && !paused && !body.classList.contains('choosing')); spark.update(t / 1000, { hold: I.hold, over: cursor.classList.contains('on') || (!I.hold && mapBtn.matches(':hover')) }); if (!pace.frame(t)) return; showSound(); title.show(); { const off = early() || now === 'letgo' || now === 'home'; /* and none in the ending, which plays through */ if ($('map-btn').hidden !== off) $('map-btn').hidden = off } if (paused || window.__hold) return; pace.begin(); step(pace.dt); if (lit) draw(); pace.end()
}
fig.setShadow?.(true); fig.hands?.set?.(0.1, 0.022, -0.1); go('room', {}); warm.compile(A, camera).finally(() => { lit = true }); requestAnimationFrame(loop)
;(async () => {
  await sleep(60); const globe = earth.ready(); city = await makeCity({ slice: 7 }); A.add(city.group); city.set({ you: V(0, -999, 0), power: 0, fade: 0, lights: 1 })
  // Everything is drawn once before it is needed, in small bites, while you are still in the dark room. A different set of lights needs its own shaders, so each set is one look.
  await warm.look(A, camera, [youA]); await warm.look(A, camera, [youRoom]); await warm.look(A, camera, [youRoom, room.group])
  await slice(rocks); await breathe(); await slice(shipParts(ship)); await breathe()
  const [{ makeBiz }, { makeAgility }, { makeDeloitte }, { makeWorlds }, { makeMap }] = await Promise.all([import('./biz.js'), import('./agility.js'), import('./deloitte.js'), import('./worlds.js'), import('./map.js')]) // on the site these come as separate files
  campus = await makeCampus({ like: fig, rest: () => warm.rest() }); ocean.group.add(campus.group)
  for (const [make, x, z, from, to] of [[makeBiz, CAMPUS.x, CAMPUS.z, 27.5, 37.2], [makeAgility, -2.3, -12.9, 46.5, 69.4], [makeDeloitte, -2.3, -19.9, 69.8, 1e9]]) { const scene = await make({ like: fig, rest: () => warm.rest() }); scene.group.position.set(x, 0, z); ocean.group.add(scene.group); jobs.push({ scene, from, to }); await warm.rest() } // up from month `from` to month `to`
  worlds = makeWorlds({ levels: (i, k) => score.level(i, k), globe: () => city.globe(), get sculpt() { return sculpt } }); await globe; ready = true; await warm.rest()
  const drawn = await file('map').catch(() => null); if (drawn) window.MAP = JSON.parse(new TextDecoder().decode(drawn))
  map = makeMap({ root: body, touch: I.touch, onPick: visit, onClose: mapClosed }); sculpting = sculptures().then((s) => { sculpt = s; ship.dress?.(s) }).catch((e) => console.error('sculptures', e))
  await doorway.ready(warm, doors.view); await hole.warm(warm); drawHole.first(renderer); await warm.paint(drawHole); await warm.compile(doors.view.quad, doors.view.flat); await warm.paint((r) => r.render(doors.view.quad, doors.view.flat)); { const old = renderer.getRenderTarget(); renderer.setRenderTarget(ocean.pool.a); const water = [ocean.pool.sim, ocean.pool.der].map((m) => renderer.compileAsync(m, ocean.pool.eye)); renderer.setRenderTarget(old); await Promise.all(water); await warm.rest(); ocean.pool.run(renderer, 1 / 60, 0, 0); ocean.pool.fresh = true; await warm.rest() } // the ripples: two small pictures worked out before each frame
  await warm.look(B, camera, [ocean.group], [fig.root, new THREE.Mesh(fig.visor.geometry, hole.visorMaterial)])
  await sculpting; await warm.look(B, camera, [ship.group, canyon.group, canyon.lights], [fig.root])
  const ahead = new THREE.PerspectiveCamera(50, 2.4, 0.1, 600); ahead.position.set(0, 1.5, 12)
  for (const id of Object.keys(worlds)) { await warm.rest(); await worlds.ahead(id, () => warm.rest()); const w = worlds[id]; await w.ready; await warm.rest(); await warm.look(worlds[id].scene, camera, [], [fig.root]); for (let i = 0; i < 3; i++) { worlds[id].update(0, 0.016); doors.view.render(worlds[id].scene, ahead, null, { target: doors.out, raw: true }); await warm.rest() } if (id === 'hold') await doorway.ready(warm, doors.view, w) } // built ahead, one at a time, and seen once through a ring
  warm.done = true; lighten(); resume()
})()
/** Once the graphics card has a shape, the page's own copy of it is only weight, about 100 MB in all. What something still reads, or writes, is left alone. */
function lighten() {
  const roots = [A, B, ...Object.values(worlds).map((w) => w.scene)], seen = new Set([fig.visor.geometry]), slim = (a) => { if (!a?.array || a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.usage !== THREE.StaticDrawUsage || a.array.length < 3000) return; a.array = new a.array.constructor(0) }
  for (const root of roots) root.traverse((o) => { const g = o.geometry; if (!g || !warm.sent.has(g)) return; if (o.frustumCulled) { if (!g.boundingSphere) g.computeBoundingSphere(); if (o.boundingSphere === null) o.computeBoundingSphere() } })
  for (const root of roots) root.traverse((o) => { const g = o.geometry; if (!g || seen.has(g) || !warm.sent.has(g)) return; seen.add(g); for (const k in g.attributes) slim(g.attributes[k]); slim(g.index) })
}
/** A phone may take the graphics card away from a page it has put to sleep. Everything is made afresh then, and the visitor is back where they were. */
const place = 'the-knock-at'; renderer.domElement.addEventListener('webglcontextrestored', () => { try { sessionStorage.setItem(place, now === 'inside' ? backTo.id : ['city', 'water', 'ship', 'canyon'].includes(now) ? now : '') } catch {} location.reload() })
function resume() { let at = ''; try { at = sessionStorage.getItem(place) || ''; sessionStorage.removeItem(place) } catch {} if (at && early()) visit(at) }
Object.assign(window, { TAP: () => C[now].tap?.(), film: { C, get now() { return now }, get T() { return T }, get ch() { return ch }, get ready() { return ready }, I, P, go, jump, pick, visit, step, draw, score, fig, room, ocean, ship, HUB, PLACES, hole, about, rooms, get map() { return map }, get sculpt() { return sculpt }, camera, eye, renderer, SHIP, START, signs, coach, doorway, view, doors, pace, ray, warm, full(on = true) { pace.on = !on; view.scale = 1 }, get city() { return city }, get campus() { return campus }, jobs, get worlds() { return worlds }, get rec() { return rec } } })
