// Teaches the controls the way a game does: in the middle of the picture, one at a time, at the moment they are of use, and gone again by themselves.
// Three controls, the same everywhere: move to steer, click to choose, press and hold to go faster. Holding is never needed to get on: the film moves by itself, only slower. Two places wait for the visitor. In the years he stands still until they make time pass, by circling, or by holding. And at the black hole he waits to be let go of.
// Each frame a scene may ask(id) for a lesson from story.js; when it stops asking, the lesson leaves. learn(skill) is called when the visitor does the thing.
import { icon, tick, mark, ring } from './brush.js'

const STAY = 5, STUCK = 9, SOON = 1.2, KEEP = 'the-knock:knows' // seconds: a lesson stays; without getting anywhere counts as stuck; when he sets off by himself, before those who know it are reminded
/** lessons: from story.js. I: what the visitor is doing. line: the story (teller.js), which always goes first. */
export function makeCoach({ root, lessons, I, line }) {
  let knows = new Set(); try { knows = new Set(JSON.parse(localStorage.getItem(KEEP)) || []) } catch {} const keep = () => { try { localStorage.setItem(KEEP, JSON.stringify([...knows])) } catch {} }
  root.innerHTML = `<div class="tell" role="status"></div><div class="marks">${[2, 3, 4].map(mark).join('')}</div>`
  const [tell, marks] = root.children, shown = new Map(), told = new Set() // how often each lesson has been up in this scene; what has been taught big once, which is enough
  let want = null, up = null, small = false, upFor = 0, leaving = 0, still = 0, since = 0, count = null, countOut = 0, busy = false
  const words = (l) => (I.touch && l.touch ? { ...l, ...l.touch } : l)
  function open(id, little) {
    const l = words(lessons[id]); up = id; small = little; leaving = upFor = 0; shown.set(id, (shown.get(id) || 0) + 1); tell.className = little ? 'tell small' : 'tell'; tell.innerHTML = `${l.ring ? ring() : ''}${icon(l.icon, I.touch)}<p>${l.say}${l.sub && !little ? `<small>${l.sub}</small>` : ''}</p>${tick()}`
    void tell.offsetWidth; tell.classList.add('show'); document.body.classList.toggle('teaching', !little)
  }
  const close = () => { up = null; since = still = 0; tell.classList.remove('show'); document.body.classList.remove('teaching') }
  const api = {
    /** quiet: only if they seem stuck. soon: he sets off by himself, so even those who know it are reminded once, small, unless they already do it. */
    ask(id, { quiet = false, soon = false } = {}) { want = { id, quiet, soon } },
    /** How long this lesson has been up, in seconds. */
    showing: (id) => (up === id ? upFor : 0),
    /** It has been up in this scene and has gone again. */
    over: (id) => shown.has(id) && up !== id,
    /** A new trip: this one may be shown again. */
    again(id) { shown.delete(id) },
    knows: (skill) => knows.has(skill),
    learn(skill) { if (!knows.has(skill)) { knows.add(skill); keep() } if (up && lessons[up].skill === skill && !leaving) { leaving = 0.6; tell.classList.add('done') } },
    /** How many of the three knocks have landed. null: none of that now. */
    count(n) { if (n === count) return; count = n; countOut = n >= 3 ? 0.9 : 0; if (n !== null) [...marks.children].forEach((m, i) => m.classList.toggle('on', i < n)) },
    /** A new lesson is up or on its way, so the story waits. */
    get busy() { return busy },
    /** The middle of the picture is taken by a lesson. */
    get big() { return !!up && !small },
    clear() { want = up = count = null; leaving = since = still = 0; tell.className = 'tell'; document.body.classList.remove('teaching'); marks.classList.remove('show'); shown.clear() },
    forget() { knows.clear(); told.clear(); keep(); api.clear() },
    update(dt) {
      const l = want && lessons[want.id], n = l ? shown.get(want.id) || 0 : 0, fresh = l && !n && !want.quiet && (l.always || !(knows.has(l.skill) || told.has(l.skill)))
      since += dt; still = I.hold || I.moved > 0 ? 0 : still + dt; busy = !!fresh || (!!up && !small)
      if (up && small && line.waiting) close() // a reminder makes room for the story
      if (up) {
        upFor += dt; if (leaving) { leaving -= dt; if (leaving <= 0) close() } else if (!l || want.id !== up || upFor > (l.secs || STAY)) close()
      } else if (l && !line.busy && since > 0.5) {
        if (fresh) { told.add(l.skill); open(want.id, false) }
        else if (n < (l.always ? (l.must ? 1e9 : 9) : l.back || 1) && (l.must ? since : still) > (l.wait ?? STUCK)) open(want.id, !l.must)
        else if (!n && want.soon && !I.hold && since > SOON) open(want.id, true)
      }
      if (countOut > 0 && (countOut -= dt) <= 0) count = null; marks.classList.toggle('show', count !== null); marks.classList.toggle('alone', !up)
      want = null
    },
  }
  return api
}
