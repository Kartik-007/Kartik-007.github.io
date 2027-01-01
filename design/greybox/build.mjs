// Packs src/ into one page you can open by double-clicking: node build.mjs
// Pass a path to also write a bare copy for hosts that add their own <head>.
// Borrows three.js, the bundler and the map of Manhattan from ../../../nyc-christmas-map.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const here = import.meta.dirname, map = process.env.NYC_MAP || join(here, '../../../nyc-christmas-map')
const { rolldown } = await import(createRequire(join(map, 'package.json')).resolve('rolldown'))

// The city keeps only what grey blocks need: outlines, heights, roads, parks and water.
const packed = join(here, 'data/city.gz')
if (!existsSync(packed)) {
  const b = readFileSync(join(map, 'public/data/city.bin')), n = b.readUInt32LE(0), { sections } = JSON.parse(b.subarray(4, 4 + n))
  const keep = ['nRings', 'ringLen', 'pts', 'h', 'min', 'roofH', 'shape', 'drop', 'edge', 'gKind', 'gLen', 'gWidth', 'gPts'], out = {}, parts = []; let at = 0
  for (const k of keep) {
    const [type, off, len] = sections[k], bytes = len * (type === 'Uint8Array' ? 1 : 2), pad = (4 - (bytes % 4)) % 4
    out[k] = [type, at, len]; parts.push(b.subarray(4 + n + off, 4 + n + off + bytes), Buffer.alloc(pad)); at += bytes + pad
  }
  let head = JSON.stringify(out); while (head.length % 4) head += ' '
  const size = Buffer.alloc(4); size.writeUInt32LE(head.length)
  mkdirSync(join(here, 'data'), { recursive: true }); writeFileSync(packed, gzipSync(Buffer.concat([size, Buffer.from(head), ...parts]), { level: 9 }))
}
const gz = readFileSync(packed); gunzipSync(gz)

// STUBS=figure,room swaps those parts for the plain ones in dev/stubs, to test the story on its own.
const stubs = new Set((process.env.STUBS || '').split(',').filter(Boolean)), plugins = [{ name: 'stubs', resolveId(id, from) { const n = id.match(/^\.\/(\w+)\.js$/)?.[1]; if (n && stubs.has(n) && from?.includes('/src/')) return join(here, 'dev/stubs', n + '.js') } }]
const bundle = await rolldown({ input: join(here, 'src/main.js'), plugins, resolve: { alias: { three: join(map, 'node_modules/three/build/three.module.js') } }, logLevel: 'warn' })
const { output } = await bundle.generate({ format: 'es', minify: true, codeSplitting: false })
const js = output[0].code.replaceAll('</script', '<\\/script')
const body = readFileSync(join(here, 'src/page.html'), 'utf8')
// The music goes last, as plain text: the film is already running while it arrives, and audio.js unpacks it part by part.
const music = '<!-- Piano samples: Salamander Grand Piano by Alexander Holm, CC BY 3.0 (creativecommons.org/licenses/by/3.0), edited and mixed. Everything else you hear was recorded under CC0. -->\n' + readdirSync(join(here, 'data/music')).filter((f) => f.endsWith('.m4a')).map((f) => `<script type="text/plain" id="music-${f.slice(0, -4)}">${readFileSync(join(here, 'data/music', f)).toString('base64')}</script>\n`).join('')
const page = `${body}\n<script>window.CITY=${JSON.stringify(gz.toString('base64'))};window.SCULPT=${JSON.stringify(readFileSync(join(here, 'data/sculpt.gz')).toString('base64'))};window.MAP=${existsSync(join(here, 'data/map.json')) ? readFileSync(join(here, 'data/map.json'), 'utf8') : 'null'}</script>\n<script type="module" async>${js}</script>\n${music}`
writeFileSync(join(here, 'the-knock.html'), `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>\n${page}</body></html>\n`)
if (process.argv[2]) writeFileSync(process.argv[2], page)
console.log(`the-knock.html ${(page.length / 1e6).toFixed(2)} MB (city ${(gz.length / 1e6).toFixed(2)} MB before base64, music ${(music.length / 1e6).toFixed(2)} MB)`)
