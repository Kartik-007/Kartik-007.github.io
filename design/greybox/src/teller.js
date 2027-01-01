// The story, one line at a time. There is no voice, so the words must be read, and for that they need the visitor to themselves.
// One place for all words, in the middle of the picture: the story and the lessons (coach.js) take turns there and never share it. A line comes first and stays as long as it takes to read; only then may a lesson ask for something. While a line is up, everything else on the page steps back (body.reading).
// Lines are never lost: one that comes too early waits its turn.
const GAP = 0.75, NEXT = 1.05 // seconds: between one thing leaving and the next coming; before the second sentence of a line follows the first

/** How long a line stays: time to notice it, then an easy reading pace. */
export const reading = (text) => { const l = [text].flat(); return Math.max(2.9, 1.5 + 0.36 * l.join(' ').split(' ').length + (l.length - 1) * NEXT) }

/** el: where the line stands. first: the line already on the page when it opens. */
export function makeTeller(el, first) {
  let now = first ? { text: first, age: 0, need: reading(first) } : null, next = [], gap = 0; const mark = () => document.body.classList.toggle('reading', !!now)
  const end = () => { now = null; gap = GAP; el.classList.add('off'); mark() }
  mark()
  return {
    /** Says a line after those before it. Nothing: whatever is up may finish. cut: everything stops, at once; for when the visitor has just done the thing. */
    say(text, cut = false) { if (cut) { next = []; if (now) end() } if (text && text.length && now?.text !== text && !next.includes(text)) next.push(text) },
    /** A line is up, waiting, or still fading. */
    get busy() { return !!now || next.length > 0 || gap > 0 },
    /** How long this line has been up, in seconds. 0: it isn't. */
    up: (text) => (now?.text === text ? now.age : 0),
    get waiting() { return !now && next.length > 0 },
    /** taken: a lesson is in the middle of the picture. */
    update(dt, taken) {
      if (now) { now.age += dt; if (now.age > now.need) end(); return } gap -= dt; if (gap > 0 || taken || !next.length) return
      now = { text: next.shift(), age: 0 }; now.need = reading(now.text); el.textContent = ''; [now.text].flat().forEach((s, i) => { const e = document.createElement('span'); e.textContent = s; e.style.setProperty('--wait', i * NEXT + 's'); el.append(e) }); void el.offsetWidth; el.classList.remove('off'); mark()
    },
  }
}
