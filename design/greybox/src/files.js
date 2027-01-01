// Where the big files come from. The single page (build.mjs) carries them inside itself, as text. On the site (site/) they are files of their own, and window.FILES says where each one is.
const again = (ms) => new Promise((r) => setTimeout(r, ms))
/** Fetches a file, and tries again when the connection drops. Null when the page carries its own. */
export async function file(name) {
  const at = window.FILES?.[name]; if (!at) return null
  const early = window.FILES_EARLY?.[name]; if (early) { delete window.FILES_EARLY[name]; const b = await early; if (b) return b }
  for (let n = 0; ; n++) try { const r = await fetch(at); if (!r.ok) throw new Error(name + ' ' + r.status); return await r.arrayBuffer() } catch (e) { if (n === 4) throw e; await again(600 * 2 ** n) }
}
