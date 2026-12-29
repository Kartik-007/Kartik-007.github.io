// The moments bench.mjs times and compare.mjs photographs. Everything is stepped by hand with fixed random numbers, so two builds draw the same frame.
import { createRequire } from 'node:module'
const { chromium } = createRequire('/Users/kartikmehra/Developer/wardex/app/node_modules/')('playwright')
/** still: stops the clocks that run by themselves (cars, the hole's disc), for pictures. */
export async function open(page, { w = 3440, h = 1440, dpr = 1, args = [], still = false } = {}) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--enable-webgl-developer-extensions', ...args] })
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })).newPage(), seen = new Set(), errors = []
  const tell = (s) => { if (!seen.has(s)) { seen.add(s); errors.push(s); console.log(s) } }; p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/ReadPixels/.test(m.text())) tell(`[${m.type()}] ${m.text().slice(0, 600)}`) }); p.on('pageerror', (e) => tell('ERROR ' + e.message + ' ' + (e.stack || '').split('\n')[1]))
  await p.addInitScript(() => { let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; window.__seed = (n) => { s = n }; window.__hold = true })
  await p.goto('file://' + page); await p.waitForFunction(() => window.film?.ready, null, { timeout: 60000 }); await p.waitForFunction(() => !window.film.warm || window.film.warm.done, null, { timeout: 60000 }); await p.waitForTimeout(2500)
  await p.evaluate(() => { film.full?.(true); Object.assign(window, { SC: SCENES() })
    function SCENES() {
      const I = film.I, run = (s, o = {}) => { Object.assign(I, { hold: false, x: 0, y: 0 }, o); for (let t = 0; t < s; t += 1 / 60) { I.x = o.x || 0; I.y = o.y || 0; if (o.until?.()) break; film.step(1 / 60) } }, go = (id, d = { jumped: true }) => { __seed(7); Object.assign(I, { x: 0, y: 0, sx: 0, sy: 0, push: 0, hold: false, wheel: 0, moved: 0, park: false }); film.go(id, d) }
      const lit = () => { go('room'); run(0.5, { x: -0.3, y: 0.1 }); for (const [x, y] of [[0.35, -0.2], [0.45, 0], [-0.45, 0.2]]) { run(0.3, { x, y }); TAP(); run(0.4, { x, y }) } run(20, { x: -0.45, y: 0.15, until: () => film.ch.stage === 'window' }); run(1, { x: -0.45, y: 0.15 }) }
      const knocked = (stage, more) => { go('room'); run(0.5, { x: -0.3, y: 0.1 }); for (const [x, y] of [[0.35, -0.2], [0.45, 0], [-0.45, 0.2]]) { run(0.3, { x, y }); TAP(); run(0.2, { x, y }) } run(20, { x: -0.45, y: 0.15, until: () => film.ch.stage === stage }); run(more, { x: -0.45, y: 0.15 }) } // the opening: 'heard' he listens, 'answer' he knocks back, 'type' he writes
      const at = (x, y, z, yaw, pitch, speed) => { film.P.set(x, y, z); Object.assign(film.ch, { yaw, pitch, speed, t: 12 }) }
      const ring = (g, d) => { const v = film.P.clone().set(0, 0, d).applyQuaternion(g.group.getWorldQuaternion(film.fig.root.quaternion.clone())); g.group.getWorldPosition(film.P).add(v); film.ch.yaw = Math.atan2(v.x, v.z); film.ch.pitch = 0; film.ch.speed = 7; film.ch.t = 12 }
      const inside = (id) => () => { go('ship'); run(0.2); const g = [...film.ship.gates, ...film.gatesA].find((g) => g.id === id); if (film.gatesA.includes(g)) { go('city'); run(0.2) } ring(g, 40); run(1); film.P.addScaledVector(g.group.getWorldPosition(film.P.clone()).sub(film.P), 0.9); film.go('inside', { gate: g, from: film.now }); run(4, { x: -0.25, y: 0.2 }) }
      const S = {
        'room dark': () => { go('room'); run(1, { x: -0.3, y: 0.1 }) }, 'room knock': () => { go('room'); run(1, { x: -0.3, y: 0.1 }); TAP(); run(0.05) }, 'room listens': () => knocked('heard', 1.6), 'room knocks back': () => knocked('answer', 0.12), 'room writes': () => knocked('type', 0.6), 'room lit': lit,
        'room walk': () => { lit(); run(20, { hold: true, x: -0.2, y: 0.1, until: () => film.ch.tau > 4 }) }, 'room window': () => { lit(); run(20, { hold: true, x: -0.2, y: 0.1, until: () => film.ch.tau > 9.8 }) }, 'room out': () => { lit(); run(20, { hold: true, x: -0.2, y: 0.1, until: () => film.ch.tau > 12 }) },
        'city start': () => { go('city'); run(0.8) }, 'city low': () => { go('city'); run(0.1); at(-120, 45, 260, 0.45, 0, 30); run(1, { hold: true }) }, 'city high': () => { go('city'); run(0.1); at(900, 300, 700, 0.9, -0.12, 60); run(1, { hold: true }) }, 'city ring': () => { go('city'); run(0.1); ring(film.gatesA[0], 60); run(0.8) },
        'climb early': () => { go('city'); run(0.1); at(900, 335, 700, 0.9, 0.2, 90); film.go('climb'); run(2.6, { hold: true }) }, 'climb mid': () => { go('city'); run(0.1); at(900, 335, 700, 0.9, 0.2, 90); film.go('climb'); run(5, { hold: true }) },
        'ship arrive': () => { go('ship'); run(0.8) }, 'ship near': () => { go('ship'); run(3, { hold: true, x: 0.05, y: -0.1 }) }, 'ship ring': () => { go('ship'); run(0.2); ring(film.ship.gates[0], 45); run(0.8) },
        'canyon': () => { go('canyon'); run(0.4, { x: 0.1 }); run(1.4, { hold: true, x: 0.2, y: 0.1 }) }, 'canyon end': () => { go('canyon'); run(20, { hold: true, until: () => film.P.z < film.hole.centre.z + 850 }) }, ...Object.fromEntries([['fall', 3], ['visor', 11], ['hand', 16], ['let', 19.9], ['open', 21], ['thrown', 23.3], ['watch', 26.5], ['gone', 31.5], ['dive', 36], ['inside', 39.3], ['closing', 41]].map(([n, c]) => ['hole ' + n, () => { go('letgo', {}); run(60, { hold: true, until: () => film.ch.c >= Math.min(c, 19.9) }); if (c > 20) { run(0.1); run(60, { hold: true, until: () => film.ch.c >= c }) } }])),
        'water': () => { go('water'); run(0.6, { x: 0.3, y: 0.4 }) },
        'water run': () => { go('water'); run(4, { hold: true, x: 0.1, y: 0.1 }) },
        ...Object.fromEntries([['studying', 2.2], ['winter', 3], ['summer job', 5.6], ['graduation', 8.6], ['walking on', 9.9], ['agility start', 11], ['agility', 13], ['handover', 14.6], ['deloitte start', 16], ['deloitte', 18], ['rising', 22]].map(([n, s]) => ['career ' + n, () => { go('water'); run(0.4); run(s, { hold: true }) }])),
        'years near': () => { go('ship'); run(0.2); const q = film.PLACES.find((p) => p.id === 'water').mesh.position; film.P.copy(film.START).lerp(q, 0.72); const v = film.P.clone().sub(q); Object.assign(film.ch, { yaw: Math.atan2(v.x, v.z), pitch: 0, speed: 0, t: 12 }); run(1) },
        'earth below': () => { go('ship'); run(0.2); Object.assign(film.ch, { pitch: -0.9, speed: 0, t: 12 }); run(0.5) },
        'home dot': () => { go('home', { fell: true }); run(2.4) }, 'home dark': () => { go('home', { fell: true }); run(9, { until: () => film.ch.stage === 'dark' }); run(0.5) }, 'home knock': () => { S['home dark'](); TAP(); run(0.4); TAP(); run(0.1) }, 'home awake': () => { S['home dark'](); for (let i = 0; i < 3; i++) { TAP(); run(0.45) } run(1.5) }, 'home answer': () => { S['home awake'](); run(9, { until: () => film.ch.stage === 'answer' }); run(0.12); film.ch.raps = []; film.ch.hits = [1e9] }, 'home black': () => { S['home awake'](); run(20, { until: () => film.ch.stage === 'black' }); run(0.5) },
      }
      for (const id of Object.keys(film.worlds)) S['in ' + id] = inside(id)
      return S
    }
  })
  if (still) await p.evaluate(() => { document.head.append(Object.assign(document.createElement('style'), { textContent: 'body > *:not(#film), body > * > *:not(#film) { opacity: 0 !important }' })); performance.now = () => 5e5 })
  return { b, p, errors }
}
