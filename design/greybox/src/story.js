// Every word on screen, the facts, and the notes for whoever is judging this version. Draft copy.
export const LINES = {
  dark: ['Put your headphones on.', 'Then knock three times.'], heard: 'He heard you.',
  window: 'He wants to know who’s there.', city: 'He’ll follow the light. You’re the light.', cityRings: 'Fly through a ring to step inside something he built.', cityUp: 'When you’re ready, fly up. Space is right above you.',
  climb: 'The snow has stopped falling.', ship: 'This is where we started.', roam: 'Go anywhere you like.', leave: 'When you’ve seen enough, fly to the black hole.', water: 'Time runs faster here.', now: 'This is now.', curl: '',
  canyon: '', far: 'This is as far as he can go.', let: 'Let go of him.', end: 'Someone’s knocking.',
}
export const HINTS = {
  knock: 'Click or tap to knock', two: 'Two more', one: 'One more', explore: 'Look around and touch things. Hold when you’re ready to go to the window.', window: 'Hold to go to the window', lead: 'Hold to lead him to the window', out: 'Hold to go outside', fly: 'Move to steer. Hold to fly.', up: 'Point up and hold to leave, or click Up to space', hold: 'Hold', wind: 'Hold to make the years pass. Let go to look around.', ship: 'Point at a place and keep holding to go there. Or let go and click its name.', rise: 'Hold to go back up', drift: 'Hold to drift on', look: 'Keep holding', grip: 'Hold on to him', let: 'Take your finger off the button', fall: 'Hold to go faster', near: 'Hold to come closer', back: 'Move your light around',
}
// What stands at the lower left while a job's own scene is up: until month `to`.
export const JOBS = [{ who: 'University of Illinois', to: 27.5, head: 'Studied computer science' }, { slab: true, to: 38, head: 'Turned raw data into a forecast' }, { who: 'University of Illinois', to: 46.8, when: 'May 2023', head: 'Graduated with honors' }, { slab: true, to: 70, head: 'Improved a budgeting app, then prototyped AI search' }, { slab: true, to: 1e9, head: 'Built AI agents that change how teams work' }] // slab: the company and the years stand in the scene itself
// His favourite reads, on the shelf in his room: { title, author, why }. Blank until Kartik sends them.
export const READS = [{ title: 'Harry Potter and the Sorcerer’s Stone', author: 'J. K. Rowling', why: '' }]
export const MONTHS = 88 // August 2019 to December 2026
export const monthName = (m) => new Date(2019, 7 + Math.round(m), 1).toLocaleString('en-US', { month: 'short', year: 'numeric' })
export const PROJECTS = {
  'no-heat': { name: 'No Heat NYC', kind: 'Heat law checker', text: 'Type a New York address and find out in a second whether the landlord is breaking the heat law.', link: 'https://no-heat-nyc.vercel.app', go: 'Open the app' },
  'christmas-map': { name: 'Christmas in New York', kind: '3D map of Manhattan', text: 'The real Manhattan under snow, with walks through the films shot there. The city you just flew over comes from it.', note: 'Not public yet' },
  'skill-smith': { name: 'Skill Smith', kind: 'Self-improving robot', text: 'A robot arm packs snack boxes. Each failure becomes a lesson for next time, while the model underneath stays the same.', link: 'https://github.com/Kartik-007/skill-smith', go: 'See the code' },
  'small-model': { name: 'Small Model, Big Maths', kind: '4th place, Overmind hackathon', text: 'A small AI model trained on its own right and wrong answers. School maths went from 86.96% to 90.67%.', link: 'https://github.com/Kartik-007/small-model-big-maths', go: 'See the code' },
  keywatch: { name: 'keywatch', kind: 'Command-line tool', text: 'Finds the OpenAI and Anthropic keys you’ve deployed, shows what each one spends, and pings you when spend jumps.', link: 'https://github.com/Kartik-007/keywatch', go: 'See the code' },
  flowprompt: { name: 'FlowPrompt', kind: 'Mac menu bar app', text: 'Keeps your prompts in the menu bar. Press a hotkey, search, press Enter, and it’s pasted.', link: 'https://github.com/Kartik-007/flowprompt', go: 'See the code' },
  'spotify-cli': { name: 'Spotify CLI', kind: 'Command-line tool', text: 'Run your Spotify library from the terminal, or by talking to Claude.', link: 'https://github.com/Kartik-007/spotify-cli-macos', go: 'See the code' },
  'agent-evolve': { name: 'Agent Evolve', kind: 'Team project', text: 'A website chat agent that improves itself. A coach reads its conversations and proposes one change at a time.', link: 'https://github.com/Aman-Kothari7/agent-evolve', go: 'See the code' },
}
export const CHAPTERS = [
  { id: 'room', name: 'The room' }, { id: 'city', name: 'New York' }, { id: 'ship', name: 'The ship' }, { id: 'water', name: 'The years' }, { id: 'canyon', name: 'The edge' }, { id: 'home', name: 'The knock' },
]
export const NOTES = {
  room: { play: 'Knock on different things. Each material sounds different. Your rhythm becomes the melody for the rest of the film. Then look around: the books, ball, plant, lamp and screen all answer.', later: 'More of your favourite books on the shelf. The bed is still a guess.', judge: 'Do you want to touch things? Can you see that he’s curious?' },
  city: { play: 'Fly anywhere. Windows wake up as you pass. Two rings lead into projects. To move on, fly up from anywhere, or click Up to space.', later: 'The full detail of your Christmas map, redrawn in this style.', judge: 'Do you feel in control? Is it fun to just fly?' },
  climb: { play: 'The snow stops, falls upwards, and becomes the stars.', later: 'More time looking down at the city.', judge: 'Does the snow turning into stars land without being explained?' },
  water: { play: 'Hold and his career plays out beside him in under 20 seconds. Let go anywhere and he stops while that scene plays on. Circle, or use the wheel, to wind the years by hand, backwards too.', later: 'Finer drawing in each scene, once the order and pace are settled.', judge: 'Can a stranger say what he did at each place after one fast pass?' },
  ship: { play: 'Fly anywhere. Earth is below, the ship with his projects on the left, the years of his career on the right, and the black hole ahead starts the ending. Point at one and keep holding, or click its name. Arrows at the edge show what’s out of sight. Each place you visit adds a part to the music and lights up on the ship.', later: 'More rooms as you build more things.', judge: 'Do you feel free without feeling lost?' },
  inside: { play: 'Move your light around. Each world shows what the project does.', later: 'The real app running inside its world, where that’s possible.', judge: 'Do you get what the project does before reading?' },
  canyon: { play: 'Hold, and you both fall. When it asks, take your finger off: you are the one holding on to him.', later: 'Your verdict on the pace.', judge: 'Did it hurt a little to let go?' },
  home: { play: 'You are behind his screen. Knock three times.', later: 'If you like, real footage of you looking up.', judge: 'Did you see that the first knock came from here, and that the last one is for you?' },
}
