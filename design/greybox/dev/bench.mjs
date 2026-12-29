// Times every scene: node dev/bench.mjs out.json [--page=/abs/page.html] [--only=room,city] [--size=3440x1440] [--dpr=1] [--n=90]
// flow: time per frame when frames follow each other without a pause, which is what decides whether the screen's speed is held (best of six runs of 15).
// median, p95, worst: one frame at a time: step + draw + waiting for the picture. cpu: JavaScript and driver calls only. gpu: drawing the same still frame with nothing else going on, minus cpu. kb: rubbish made per frame.
import { writeFileSync, readFileSync, existsSync } from 'node:fs'; import { join } from 'node:path'; import { open } from './scenes.mjs'
const args = process.argv.slice(2), flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('='))), out = args.find((a) => !a.startsWith('--'))
const sizes = flags.size ? [[...flags.size.split('x').map(Number), +(flags.dpr || 1)]] : [[3440, 1440, 1], [1512, 982, 2]], page = flags.page || join(import.meta.dirname, '../the-knock.html'), all = {}
for (const [w, h, dpr] of sizes) {
  const { b, p } = await open(page, { w, h, dpr }), res = all[`${w}x${h}@${dpr}`] = {}
  console.log(`\n${w}x${h}@${dpr}`, await p.evaluate(() => { const g = film.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return [g.getParameter(e.UNMASKED_RENDERER_WEBGL), 'timer queries: ' + !!g.getExtension('EXT_disjoint_timer_query_webgl2'), 'drawn at ' + g.drawingBufferWidth + 'x' + g.drawingBufferHeight].join(', ') }))
  console.log('scene'.padEnd(18), ['flow', 'median', 'p95', 'worst', 'cpu', 'step', 'gpu', 'calls', 'ktris', 'kb/f', 'first'].map((s) => s.padStart(8)).join(''))
  const names = (await p.evaluate(() => Object.keys(SC))).filter((n) => !flags.only || flags.only.split(',').some((o) => n.includes(o)))
  for (const n of names) {
    const r = await p.evaluate(async ([n, N]) => {
      const R = film.renderer, gl = R.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), rest = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0) }), now = () => performance.now(), mid = (a, q = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, a.length * q | 0)]
      SC[n](); sync(); let t = now(); film.draw(); sync(); const first = now() - t; for (let i = 0; i < 12; i++) { film.step(1 / 144); film.draw(); sync() }
      const tot = [], cpu = [], step = [], still = [], stillCpu = [], id = film.now; gc?.(); await rest(); let junk = 0, m0 = performance.memory.usedJSHeapSize, runs = 0
      const hold = film.I.hold; if (!/room|home/.test(id) && film.ch.stage !== 'let') film.I.hold = false
      for (let i = 0; i < N; i++) { await rest(); sync(); const a = now(); film.step(1 / 144); const b = now(); film.draw(); const c = now(); sync(); const d = now(); tot.push(d - a); cpu.push(c - a); step.push(b - a); const m = performance.memory.usedJSHeapSize; if (m > m0) { junk += m - m0; runs++ } m0 = m; if (film.now !== id) break }
      for (let i = 0; i < 30; i++) { await rest(); sync(); const a = now(); film.draw(); const b = now(); sync(); still.push(now() - a); stillCpu.push(b - a) }
      let flow = 1e9; for (let k = 0; k < 6; k++) { await rest(); sync(); const a = now(); for (let i = 0; i < 15; i++) { film.step(1 / 144); film.draw() } sync(); if (film.now === id) flow = Math.min(flow, (now() - a) / 15) }
      R.info.autoReset = false; R.info.reset(); film.draw(); film.draw(); const calls = R.info.render.calls / 2, tris = R.info.render.triangles / 2; R.info.autoReset = true; film.I.hold = false
      const f = (x) => +x.toFixed(2); return { flow: f(flow), median: f(mid(tot)), p95: f(mid(tot, 0.95)), worst: f(Math.max(...tot)), cpu: f(mid(cpu)), step: f(mid(step)), gpu: f(Math.max(0, mid(still) - mid(stillCpu))), calls: Math.round(calls), ktris: Math.round(tris / 1000), kb: f(junk / Math.max(1, runs) / 1024), first: f(first) }
    }, [n, +(flags.n || 90)]); res[n] = r; console.log(n.padEnd(18), Object.values(r).map((v) => String(v).padStart(8)).join(''))
  }
  await b.close()
}
if (out) writeFileSync(out, JSON.stringify(all, null, 1))
