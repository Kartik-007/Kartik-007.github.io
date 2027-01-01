// The brains and the agents of Superintelligence, sculpted by dev/sculpt.mjs and packed into the page as window.SCULPT.
import { file } from './files.js'
let done
/** Unpacks them once. Gives { id: { p, n, t, i } }: points, normals, how light each point is, and the triangles. Agents also have `bones` [name, parent, where it turns] and `b`, three numbers a point: the bone that carries it, a second one, and how much of it (of 255) goes with the second. */
export function sculptures() {
  return (done ??= (async () => {
    const own = await file('sculpt'), zip = own ? new Blob([own]) : await (await fetch('data:application/octet-stream;base64,' + window.SCULPT).catch(() => null))?.blob() || new Blob([Uint8Array.from(atob(window.SCULPT), (c) => c.charCodeAt(0))]); window.SCULPT = null
    const buf = await new Response(zip.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), size = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))), at = 4 + size, out = {}
    const spread = (from, by) => { const to = new Float32Array(from.length), k = 1 / by; for (let i = 0; i < to.length; i++) to[i] = from[i] * k; return to }
    for (const [id, h] of Object.entries(head)) { out[id] = { p: spread(new Int16Array(buf, at + h.p, h.v * 3), 8000), n: spread(new Int8Array(buf, at + h.n, h.v * 3), 127), t: spread(new Uint8Array(buf, at + h.t, h.v), 64), i: new Uint16Array(buf, at + h.x, h.i), bones: h.bones, b: h.bones && new Uint8Array(buf, at + h.b, h.v * 3) }; await new Promise((r) => setTimeout(r)) } // one at a time, so the page never stops for it
    return out
  })())
}
