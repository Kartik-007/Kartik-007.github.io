// Each file gets an address with its own fingerprint in it, so a browser can keep it for good and only fetches what has changed.
import city from '../data/city.gz?url'
import sculpt from '../data/sculpt.gz?url'
import map from '../data/map.json?url'
const music = import.meta.glob('../data/music/*.m4a', { query: '?url', import: 'default', eager: true })
window.FILES = { city, sculpt, map, ...Object.fromEntries(Object.entries(music).map(([path, url]) => ['music-' + path.match(/([^/]+)\.m4a$/)[1], url])) }
// This runs once the film's own code is here, so the line is free: the city can be on its way while the room is being built.
window.FILES_EARLY = { city: fetch(city).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null) }
