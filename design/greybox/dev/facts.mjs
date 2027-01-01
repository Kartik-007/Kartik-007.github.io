// Pictures of the plain page, closed and with everything open: node dev/facts.mjs /abs/page.html /out/dir
import { createRequire } from 'node:module'
const { chromium } = createRequire('/Users/kartikmehra/Developer/wardex/app/node_modules/')('playwright'), [f, out] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] })
for (const [name, width, height] of [['wide', 1400, 900], ['phone', 390, 844]]) {
  const p = await b.newPage({ viewport: { width, height } }); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto(process.env.SITE || 'file://' + f); await p.waitForFunction(() => window.film?.ready && film.warm.done, null, { timeout: 90000 })
  await p.mouse.move(200, 300); await p.mouse.move(220, 310); await p.waitForTimeout(500); await p.click('#facts-btn'); await p.waitForTimeout(500)
  const whole = async (s) => { const tall = await p.evaluate(() => document.querySelector('#facts').scrollHeight); await p.setViewportSize({ width, height: tall }); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/facts-${name}-${s}.png` }); await p.setViewportSize({ width, height }); return tall }
  console.log(name, 'closed:', await whole('closed'), 'px tall'); await p.click('#f-work summary'); await p.click('#f-projects summary'); await p.mouse.move(5, 5); await p.waitForTimeout(500); console.log('open after a click:', await p.evaluate(() => document.querySelectorAll('#facts [open]').length)); await whole('some')
  await p.evaluate(() => document.querySelectorAll('#facts details').forEach((d) => { d.open = true })); await p.waitForTimeout(500); console.log('all open:', await whole('open'), 'px tall, too wide:', await p.evaluate(() => document.querySelector('#facts').scrollWidth > innerWidth)); await p.close()
}
await b.close()
