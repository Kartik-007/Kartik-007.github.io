// Where a frame's time goes: node dev/slow.mjs room water tube
import { createRequire } from 'node:module'; import { join } from 'node:path'
const { chromium } = createRequire('/Users/kartikmehra/Developer/wardex/app/node_modules/')('playwright'), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1400, height: 800 } })
await p.goto('file://' + join(import.meta.dirname, '../the-knock.html')); await p.waitForFunction(() => window.film?.ready); await p.waitForTimeout(4000)
for (const id of process.argv.slice(2)) { await p.evaluate((id) => { window.__hold = false; film.jump(id) }, id); await p.waitForTimeout(2200)
  console.log(id, JSON.stringify(await p.evaluate(async () => {
    window.__hold = true; const R = film.renderer, gl = R.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), time = async (f, n = 25) => { sync(); await new Promise((r) => setTimeout(r)); const t = performance.now(); for (let i = 0; i < n; i++) { f(); sync() } return +((performance.now() - t) / n).toFixed(1) }
    const out = { step: await time(() => film.step(1 / 60)), draw: await time(() => film.draw()) }; const auto = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; out.drawNoShadow = await time(() => film.draw()); R.shadowMap.autoUpdate = auto
    film.fig.root.visible = false; out.noShadowNoFig = await (async () => { R.shadowMap.autoUpdate = false; const v = await time(() => film.draw()); R.shadowMap.autoUpdate = auto; return v })(); film.fig.root.visible = true
    let root = film.fig.root; while (root.parent) root = root.parent; const vis = root.children.map((c) => c.visible); root.children.forEach((c) => { if (!c.isLight) c.visible = false }); out.emptyScene = await time(() => film.draw()); root.children.forEach((c, i) => { c.visible = vis[i] })
    const lights = []; root.traverseVisible((o) => { if (o.isLight) lights.push(o.type + (o.castShadow ? '*' : '') + ':' + o.intensity.toFixed(1)) }); R.info.autoReset = false; R.info.reset(); film.draw(); out.calls = R.info.render.calls; out.tris = R.info.render.triangles; R.info.autoReset = true; out.lights = lights.join(' '); return out }))) }
await b.close()
