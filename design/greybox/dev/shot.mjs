// Photographs one module on its own: node dev/shot.mjs src/figure.js /path/out [seconds ...] [--size=1400x800] [--set=key=value]
// The module must export demo({ THREE, scene, camera, view, renderer, params }) and may return update(t, dt, pointer).
// Writes out-<seconds>.png for each time asked, and prints console errors, frames per second and triangles.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
const root = join(import.meta.dirname, '..'), map = join(root, '../../../nyc-christmas-map')
const { rolldown } = await import(createRequire(join(map, 'package.json')).resolve('rolldown'))
const { chromium } = createRequire('/Users/kartikmehra/Developer/wardex/app/node_modules/')('playwright')
const args = process.argv.slice(2), flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=')] })), [mod, out, ...times] = args.filter((a) => !a.startsWith('--'))
const [w, h] = (flags.size || '1400x800').split('x').map(Number), params = Object.fromEntries((flags.set || '').split(',').filter(Boolean).map((p) => p.split('=')))
const dir = mkdtempSync(join(tmpdir(), 'ink-')), entry = join(dir, 'entry.js')
writeFileSync(entry, `import * as THREE from 'three'; import { InkView, tickInk } from ${JSON.stringify(join(root, 'src/ink.js'))}; import { demo } from ${JSON.stringify(resolve(mod))};
const renderer = new THREE.WebGLRenderer({ antialias: false }); document.body.append(renderer.domElement); renderer.shadowMap.enabled = true; const view = new InkView(renderer), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, .1, 6000); view.setSize(innerWidth, innerHeight, devicePixelRatio)
renderer.domElement.style.cssText = 'width:100vw;height:100vh;display:block'; const p = { x: 0, y: 0, hold: false }; addEventListener('pointermove', (e) => { p.x = e.clientX / innerWidth * 2 - 1; p.y = 1 - e.clientY / innerHeight * 2 }); addEventListener('pointerdown', () => { p.hold = true }); addEventListener('pointerup', () => { p.hold = false })
const params = ${JSON.stringify(params)}; const d = await demo({ THREE, scene, camera, view, renderer, params }); const update = typeof d === 'function' ? d : d?.update, render = d?.render || (() => view.render(scene, camera))
window.frame = (t, dt = 1 / 60) => { tickInk(t); update?.(t, dt, p); render() }; window.stats = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }); renderer.info.autoReset = false
window.fps = () => new Promise((r) => { let n = 0; const t0 = performance.now(), gl = renderer.getContext(), px = new Uint8Array(4); const f = () => { frame(performance.now() / 1000); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); n++; performance.now() - t0 > 1200 ? r(+(n / (performance.now() - t0) * 1000).toFixed(1)) : setTimeout(f, 0) }; f() }); window.flow = async () => { let best = 1e9; const gl = renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let k = 0; k < 8; k++) { await new Promise((r) => setTimeout(r, 5)); sync(); const a = performance.now(); for (let i = 0; i < 15; i++) frame(${JSON.stringify(+times.at(-1) || 1)} + k + i / 144, 1 / 144); sync(); best = Math.min(best, (performance.now() - a) / 15) } renderer.info.reset(); frame(9); return { flowMs: +best.toFixed(2), flowFps: Math.round(1000 / best), callsPerFrame: renderer.info.render.calls, ktrisPerFrame: Math.round(renderer.info.render.triangles / 1000) } }; window.ready = true`)
const b = await rolldown({ input: entry, resolve: { alias: { three: join(map, 'node_modules/three/build/three.module.js') } }, logLevel: 'warn' }), { output } = await b.generate({ format: 'esm' })
const city = (() => { try { return readFileSync(join(root, 'data/city.gz')).toString('base64') } catch { return '' } })()
writeFileSync(join(dir, 'index.html'), `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#000}</style><body><script>window.CITY=${JSON.stringify(city)}</script><script type=module>${output[0].code.replaceAll('</script', '<\\/script')}</script>`)
const br = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await (await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: +(flags.dpr || 1) })).newPage()
page.on('console', (m) => { if (m.type() !== 'log' || flags.log !== undefined) console.log(`[${m.type()}]`, m.text().slice(0, 1500)) }); page.on('pageerror', (e) => console.log('ERROR', e.message))
await page.goto('file://' + join(dir, 'index.html')); await page.waitForFunction(() => window.ready, null, { timeout: 60000 })
if (flags.pointer) { const [x, y] = flags.pointer.split(',').map(Number); await page.mouse.move(x * w, y * h) }
let last = 0; for (const t of (times.length ? times : ['1']).map(Number)) { await page.evaluate(([a, b]) => { for (let s = a; s < b; s += 1 / 30) frame(s, 1 / 30); frame(b) }, [last, t]); last = t; await page.evaluate(() => new Promise((r) => requestAnimationFrame(r))); await page.evaluate((t) => frame(t), t); await page.screenshot({ path: `${out}-${t}.png` }) }
console.log(await page.evaluate(async () => { frame(1); const s = stats(); return flow ? { ...s, fpsWithoutVsync: await fps(), ...await flow() } : 0 })); await br.close()
