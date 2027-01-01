// The website: npm run build writes site/dist, ready for Cloudflare. The page itself is src/page.html, shared with the single file that build.mjs makes.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from 'vite'
const here = import.meta.dirname, film = join(here, '..')
const page = {
  name: 'page',
  transformIndexHtml: { order: 'pre', handler(html) {
    const own = readFileSync(join(film, 'src/page.html'), 'utf8').replace(/<link[^>]*googleapis[^>]*>\n?/g, ''), cut = own.indexOf('</style>') + 8
    return html.replace('<!-- head of src/page.html -->', () => '<link rel="stylesheet" href="./fonts.css">\n' + own.slice(0, cut)).replace('<!-- body of src/page.html -->', () => own.slice(cut))
  } },
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'Kartik-Mehra-Resume.pdf', source: readFileSync(join(film, 'Kartik-Mehra-Resume.pdf')) }) },
}
/** The letters are on the page from the start, so their file is asked for with the page. */
const early = { name: 'early', transformIndexHtml: { order: 'post', handler(html, { bundle }) { const f = bundle && Object.keys(bundle).find((n) => /archivo.*woff2$/.test(n)); return f ? [{ tag: 'link', attrs: { rel: 'preload', href: '/' + f, as: 'font', type: 'font/woff2', crossorigin: '' }, injectTo: 'head-prepend' }] : [] } } }
export default defineConfig({
  root: here, plugins: [page, early], server: { fs: { allow: [film] } },
  build: {
    assetsInlineLimit: 0, chunkSizeWarningLimit: 900,
    rolldownOptions: { output: {
      // .gz would make some servers announce an unpacked file. These are unpacked by the film.
      assetFileNames: (a) => (a.names?.[0]?.endsWith('.gz') ? 'assets/[name]-[hash].bin' : 'assets/[name]-[hash][extname]'),
      codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }] },
    } },
  },
})
