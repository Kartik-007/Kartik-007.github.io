export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const lerp = (a, b, t) => a + (b - a) * t
export const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt))
export const rnd = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v) }
export const TAU = Math.PI * 2
/** Long jobs are written as function*, with a yield wherever they may pause. finish() does one in a single go; slice() lets the page breathe every few milliseconds. What they make is the same. */
export const finish = (job) => { let r = job.next(); while (!r.done) r = job.next(); return r.value }
export const breathe = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r() }; c.port2.postMessage(0) })
export async function slice(job, ms = 6) { let t = performance.now(); for (;;) { const r = job.next(); if (r.done) return r.value; if (performance.now() - t > ms) { await breathe(); t = performance.now() } } }
