// Every word on screen, the facts, and the notes for whoever is judging this version. Draft copy.
export const LINES = {
  dark: 'Put your headphones on.', heard: 'He heard you.',
  you: 'The light is you.', window: 'The knock came from out there. He wants to see.', city: 'He’s following you, to find where the knock came from.',
  climb: 'The snow has stopped falling.', ship: 'This is where we started.', leave: 'Whatever it is, it’s in there. Go when you’ve seen enough.', water: 'Time runs faster here.', now: 'This is now.', curl: '',
  canyon: '', far: 'This is as far as he can go.', let: ['You can go further.', 'Let go of him.'], end: 'Someone’s knocking.',
}
// The controls. Move steers, a click chooses, press and hold goes faster, everywhere. In the years, circling makes time pass. See coach.js.
// skill: what doing it once teaches for good. back: how often it may be up in one scene; after the first time small, and only when they are stuck. always: shown on every visit. must: the way on depends on it, so it comes back until it's done. wait: after how many seconds, when not the usual. ring: the move is also drawn large, above the words. over: doesn't wait for the story line. secs: how long it stays.
export const LESSONS = {
  knock: { skill: 'knock', always: true, must: true, over: true, secs: 1e9, icon: 'click', say: 'Click to knock', touch: { say: 'Tap to knock' } },
  look: { always: true, over: true, secs: 3.4, icon: 'move', say: 'Look around. Touch things.', touch: { icon: 'click' } },
  window: { always: true, icon: 'click', say: 'When you’re done, click the window', touch: { say: 'When you’re done, tap the window' } },
  hurry: { skill: 'hold', always: true, over: true, secs: 6.5, icon: 'hold', say: 'Press and hold to speed up', sub: 'Only if you want to. He’ll get there either way.' }, // every time he sets off for the window, known or not
  faster: { skill: 'hold', over: true, icon: 'hold', say: 'Hold to speed up, if you like' },
  circle: { skill: 'circle', always: true, must: true, over: true, wait: 0.6, secs: 1e9, ring: true, icon: 'circle', say: 'Circle your cursor<br>to make time pass', sub: 'One turn is a year. Or press and hold.', touch: { say: 'Circle your finger<br>to make time pass' } }, // the years: he stands still until they do
  steer: { skill: 'steer', always: true, over: true, secs: 7, icon: 'move', say: 'Move your mouse to steer', touch: { say: 'Drag to steer' } },
  fly: { skill: 'hold', always: true, over: true, secs: 7, icon: 'hold', say: 'Press and hold to fly' },
  up: { always: true, secs: 7, icon: 'hold', say: 'Ready for space? Point up and hold', sub: 'Or stay and look around as long as you like.' },
  space: { skill: 'glide', back: 3, icon: 'hold', say: 'Point at a place and hold to fly there', sub: 'In a hurry? Click its name and he’ll take you.', touch: { sub: 'In a hurry? Tap its name and he’ll take you.' } }, // learned by flying there, not by clicking
  tell: { skill: 'tell', secs: 7, icon: 'click', say: 'Point at an agent and click', sub: 'Then click another one.', touch: { say: 'Tap an agent', sub: 'Then tap another one.' } },
  crates: { skill: 'crates', icon: 'move', say: 'Point your light at a crate', touch: { icon: 'click', say: 'Tap a crate' } },
  light: { skill: 'light', icon: 'move', say: 'Move your light around', touch: { say: 'Drag your light around' } },
  leave: { skill: 'leave', icon: 'click', say: 'Done here? Click the exit', touch: { say: 'Done here? Tap the exit' } },
  loose: { always: true, over: true, secs: 1e9, icon: 'click', say: 'Click to let go', touch: { say: 'Tap to let go' } }, // at the black hole: for whoever isn’t holding the button. `let` is for whoever is
  let: { always: true, over: true, secs: 1e9, icon: 'letgo', say: 'Take your finger off the button', touch: { say: 'Lift your finger' } },
}
// What stands at the lower left while a job's own scene is up: until month `to`.
export const JOBS = [{ who: 'University of Illinois', to: 27.5, head: 'Studied computer science' }, { slab: true, to: 38, head: 'Turned raw data into a forecast' }, { who: 'University of Illinois', to: 42, head: 'Studied computer science' }, { who: 'University of Illinois', to: 46.8, when: 'May 2023', head: 'Graduated with honors' }, { slab: true, to: 70, head: 'Improved a budgeting app, then prototyped AI search' }, { slab: true, to: 1e9, head: 'Built AI agents that change how teams work' }] // slab: the company and the years stand in the scene itself
// His favourite reads, on the shelf in his room: { title, author, why }. Blank until Kartik sends them.
export const READS = [{ title: 'Harry Potter and the Sorcerer’s Stone', author: 'J. K. Rowling', why: '' }]
export const MONTHS = 88 // August 2019 to December 2026
export const monthName = (m) => new Date(2019, 7 + Math.round(m), 1).toLocaleString('en-US', { month: 'short', year: 'numeric' })
// Five of them have a big door on the ship. The rest (`hold`) share the sixth, one crate each. `line` is the one line beside an open door.
export const PROJECTS = {
  'no-heat': { line: 'Is your landlord breaking the heat law?', name: 'No Heat NYC', kind: 'Heat law checker', text: 'Type a New York address and find out in a second whether the landlord is breaking the heat law.', link: 'https://no-heat-nyc.vercel.app', go: 'Open the app' },
  'christmas-map': { hold: true, name: 'Christmas in New York', kind: '3D map of Manhattan', text: 'The real Manhattan under snow, with walks through the films shot there. The city you flew over comes from it.', note: 'Not public yet' },
  'skill-smith': { line: 'A robot that learns from what it drops.', name: 'Skill Smith', kind: 'Self-improving robot', text: 'A robot arm packs snack boxes. Each failure becomes a lesson for next time, while the model underneath stays the same.', link: 'https://github.com/Kartik-007/skill-smith', go: 'See the code' },
  'small-model': { line: 'A small AI that taught itself to be better at maths.', name: 'Small Model, Big Maths', kind: '4th place, Overmind hackathon', text: 'A small AI model trained on its own right and wrong answers. School maths went from 86.96% to 90.67%.', link: 'https://github.com/Kartik-007/small-model-big-maths', go: 'See the code' },
  keywatch: { line: 'Finds your AI keys and what each one spends.', name: 'keywatch', kind: 'Command-line tool', text: 'Finds the OpenAI and Anthropic keys you’ve deployed, shows what each one spends, and pings you when spend jumps.', link: 'https://github.com/Kartik-007/keywatch', go: 'See the code' },
  flowprompt: { hold: true, name: 'FlowPrompt', kind: 'Mac menu bar app', text: 'Keeps your prompts in the menu bar. Press a hotkey, search, press Enter, and it’s pasted.', link: 'https://github.com/Kartik-007/flowprompt', go: 'See the code' },
  'spotify-cli': { hold: true, name: 'Spotify CLI', kind: 'Command-line tool', text: 'Run your Spotify library from the terminal, or by talking to Claude.', link: 'https://github.com/Kartik-007/spotify-cli-macos', go: 'See the code' },
  'agent-evolve': { hold: true, name: 'Agent Evolve', kind: 'Team project', text: 'A website chat agent that improves itself. A coach reads its conversations and proposes one change at a time.', link: 'https://github.com/Aman-Kothari7/agent-evolve', go: 'See the code' },
  superintelligence: { line: 'AI agents that share what they know and give each other jobs.', name: 'Superintelligence', kind: 'One brain for every AI agent', text: 'AI agents from different companies share one brain. They know the same things, and give each other jobs.', note: 'Not public yet' },
}
export const HOLD = { name: 'The hold', kind: 'Smaller things he built', line: 'Everything smaller, one crate each.' }
export const CHAPTERS = [
  { id: 'room', name: 'The room' }, { id: 'city', name: 'New York' }, { id: 'ship', name: 'The ship' }, { id: 'water', name: 'The years' }, { id: 'canyon', name: 'The edge' }, { id: 'home', name: 'The knock' },
]
export const NOTES = {
  room: { play: 'Knock on different things. Each material sounds different. Your rhythm becomes the melody for the rest of the film. Then look around: the books, ball, plant, lamp and screen all answer. At the shelf, click anywhere off the books to come back.', later: 'More of your favourite books on the shelf. The bed is still a guess.', judge: 'Do you want to touch things? Can you see that he’s curious?' },
  city: { play: 'Fly anywhere. Windows wake up as you pass. There is nothing else to do here: this is where you learn to fly. To move on, point up and hold, from anywhere.', later: 'The full detail of your Christmas map, redrawn in this style.', judge: 'Do you feel in control? Is it fun to just fly?' },
  climb: { play: 'The snow stops, falls upwards, and becomes the stars.', later: 'More time looking down at the city.', judge: 'Does the snow turning into stars land without being explained?' },
  water: { play: 'He stands still until you make time pass. Circle your cursor and the years go by: one turn is one year, and the other way takes them back. Your light is the sun. Press and hold, and time runs by itself, his whole career in under 20 seconds. The wheel and the arrow keys work too. Stop anywhere and he stands and waits. The round door marked Exit, in the lower right, goes straight to space.', later: 'Finer drawing in each scene, once the order and pace are settled.', judge: 'Can a stranger say what he did at each place after one fast pass?' },
  ship: { play: 'Point at a place and hold, and you fly there. Earth is below, the ship with his projects on the left, the years of his career on the right, and the black hole ahead starts the ending. He slows down by himself near the ship, and the nearest door opens. Clicking a name works too, but it’s never quicker. Arrows at the edge show what’s out of sight. The map at the bottom goes anywhere: Space is this view from above Earth, and the ship, the years and the black hole branch off from it. Each place you visit adds a part to the music and lights up on the ship.', later: 'More rooms as you build more things.', judge: 'Do you feel free without feeling lost?' },
  inside: { play: 'Move your light around. Each world shows what the project does. The hold has the smaller ones: point at a crate, then press to go inside it. The round door marked Exit, in the upper left, is the way you came in, with the place behind it showing through: click it to fly back out.', later: 'The real app running inside its world, where that’s possible.', judge: 'Do you get what the project does before reading? Do you know how to get out without being told?' },
  canyon: { play: 'You both fall, faster if you hold. At the edge he can go no further and you can, so you let go of him: lift your finger if you were holding, click if you weren’t. Leave it alone and it happens by itself.', later: 'Your verdict on the pace.', judge: 'Did it hurt a little to let go?' },
  home: { play: 'You are behind his screen. Knock three times.', later: 'If you like, real footage of you looking up.', judge: 'Did you see that the first knock came from here, and that the last one is for you?' },
}
