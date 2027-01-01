// Every word on screen, the facts, and the notes for whoever is judging this version. Draft copy.
// He tells it himself, looking back, to the light. "You" is always the visitor. The question asked at the window is answered at the very end. The whole script, with how to read it: ../script-narration.md
export const LINES = {
  dark: 'Put your headphones on.', heard: 'I was asleep when you knocked.',
  you: 'You were just a small light.', window: ['I only had one question.', 'Where did you come from?'], city: 'So I got up, and I followed you.',
  climb: 'I had never gone this far for an answer.', ship: ['Everything I knew was down there.', 'It looked so small.'], built: ['I built these.', 'Every one of them started with a question, too.'], leave: 'There was one place left to look.', water: 'And this is where the time went.', now: 'All of it led to the night you knocked.', curl: '',
  canyon: '', far: 'This is as far as I can go.', let: ['But you can go further.', 'Let go of me.'], asleep: ['That’s me.', 'I haven’t gone anywhere yet.'], wake: 'Wake me up.',
  end: ['I only went because you knocked.', 'You only knocked because I went.', 'That one was for you.', 'Go and see what’s out there.'],
}
// The controls. Move steers, a click chooses, press and hold goes faster, everywhere. In the years, circling makes time pass. See coach.js.
// skill: what doing it once teaches for good. back: how often it may be up in one scene; after the first time small, and only when they are stuck. always: shown on every visit. must: the way on depends on it, so it comes back until it's done. wait: after how many seconds, when not the usual. ring: the move is also drawn large, above the words. secs: how long it stays.
export const LESSONS = {
  knock: { skill: 'knock', always: true, must: true, secs: 1e9, icon: 'click', say: 'Click to knock', touch: { say: 'Tap to knock' } },
  look: { always: true, secs: 3.4, icon: 'move', say: 'Look around. Touch things.', touch: { icon: 'click' } },
  window: { always: true, icon: 'click', say: 'When you’re done, click the window', touch: { say: 'When you’re done, tap the window' } },
  hurry: { skill: 'hold', always: true, secs: 6.5, icon: 'hold', say: 'Press and hold to speed up', sub: 'Only if you want to. I’ll get there either way.' }, // every time he sets off for the window, known or not
  faster: { skill: 'hold', icon: 'hold', say: 'Hold to speed up, if you like' },
  circle: { skill: 'circle', always: true, must: true, wait: 0.6, secs: 1e9, ring: true, icon: 'circle', say: 'Circle your cursor<br>to make time pass', sub: 'One turn is a year. Or press and hold.', touch: { say: 'Circle your finger<br>to make time pass' } }, // the years: he stands still until they do
  steer: { skill: 'steer', always: true, secs: 7, icon: 'move', say: 'Move your mouse to steer', touch: { say: 'Drag to steer' } },
  fly: { skill: 'hold', always: true, secs: 7, icon: 'hold', say: 'Press and hold to fly' },
  up: { always: true, secs: 7, icon: 'hold', say: 'Ready for space? Point up and hold', sub: 'Or stay and look around as long as you like.' },
  space: { skill: 'glide', back: 3, icon: 'hold', say: 'Point at a place and hold to fly there', sub: 'In a hurry? Click its name and I’ll take you.', touch: { sub: 'In a hurry? Tap its name and I’ll take you.' } }, // learned by flying there, not by clicking
  tell: { skill: 'tell', secs: 7, icon: 'click', say: 'Point at an agent and click', sub: 'Then click another one.', touch: { say: 'Tap an agent', sub: 'Then tap another one.' } },
  crates: { skill: 'crates', icon: 'move', say: 'Point your light at a crate', touch: { icon: 'click', say: 'Tap a crate' } },
  light: { skill: 'light', icon: 'move', say: 'Move your light around', touch: { say: 'Drag your light around' } },
  leave: { skill: 'leave', icon: 'click', say: 'Done here? Click the exit', touch: { say: 'Done here? Tap the exit' } },
  loose: { always: true, secs: 1e9, icon: 'click', say: 'Click to let go', touch: { say: 'Tap to let go' } }, // at the black hole: for whoever isn’t holding the button. `let` is for whoever is
  let: { always: true, secs: 1e9, icon: 'letgo', say: 'Take your finger off the button', touch: { say: 'Lift your finger' } },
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
export const HOLD = { name: 'The hold', kind: 'Smaller things I built', line: 'Everything smaller, one crate each.' }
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
// The plain page behind "Skip the film", top to bottom. line: always there, one sentence. more: opens on a click. links: [words, address].
export const PAGE = {
  intro: ['I’m an AI engineer in New York, building agents at Deloitte.', 'On my own, I start with problems I run into myself. If something gets in my way, it’s probably in other people’s way too, so I build the fix for all of us.'],
  links: [['Email', 'mailto:kartik.mehra919@gmail.com'], ['LinkedIn', 'https://www.linkedin.com/in/kartik-mehra-464108224/'], ['GitHub', 'https://github.com/Kartik-007'], ['X', 'https://x.com/kartmehra'], ['Instagram', 'https://www.instagram.com/itskartik.mp4/'], ['Resume', 'Kartik-Mehra-Resume.pdf']], // the resume lies next to the page, without the phone number
  work: [
    { when: '2025 to now', name: 'Deloitte', role: 'AI engineer', line: 'AI agents that show engineering teams where to improve.', more: ['I built a system of 9 agents with 45 tools. It reads a team’s tickets, code and security scans and scores how the team works, on a platform with more than 400 teams. It replaces much of a review people did by hand in spreadsheets.', 'If a manager disagrees with a score, they can question it in a chat I built. The chat explains the evidence, but it can’t change the score itself.'] },
    { when: '2023 to 2025', name: 'Agility Technologies', role: 'Salesforce developer', line: 'New features for the app the US Department of Agriculture budgets with.', more: ['I worked directly with the people using it and built what they asked for: new budget lines, fewer errors, better reports.', 'I also prototyped an AI chat that answers questions from the app’s documents and links to its sources.'] },
    { when: 'Summer 2022', name: 'BizAnalytica', role: 'Software development engineer', line: 'A website that shows how a company uses its database.', more: ['It took the usage data out of Snowflake, put it on one site, and forecast what would come next.'] },
    { when: '2019 to 2023', name: 'University of Illinois Urbana-Champaign', line: 'Computer science with honors, business minor.' },
  ],
  projects: [
    { when: '1st place, New York', name: 'No Heat NYC', line: 'Is your landlord breaking the heat law?', more: ['Type your address. It checks the law and six city housing datasets, then drafts the complaint for you.', 'Won the Claude Community x Tavily Build Day in New York.'], links: [['Open the app', 'https://no-heat-nyc.vercel.app'], ['Code', 'https://github.com/Kartik-007/no-heat-nyc']] },
    { when: 'Top 6 of 92, MongoDB hackathon', name: 'Skill Smith', line: 'A robot arm that learns from what it drops.', more: ['It gets better at packing snacks without changing the AI model inside. It rewrites its own rules and keeps a change only if a test shows it helped.', 'On orders it had never seen, undamaged items went from 27 to 32 out of 36. It all happens in simulation.'], links: [['Code', 'https://github.com/Kartik-007/skill-smith']] },
    { when: '4th place, Overmind hackathon', name: 'Small Model, Big Maths', line: 'A small AI, trained on its own right and wrong answers.', more: ['Its score on a school maths test of 1,319 questions went from 86.96% to 90.67%.'], links: [['Code', 'https://github.com/Kartik-007/small-model-big-maths']] },
    { when: 'Document sharing, 2025', name: 'Hostit', line: 'Share a document and see who reads it.', more: ['I moved a real team over from Google Docs and built the features they asked for. They logged 375 views in one month.'] },
    { when: 'Command-line tool', name: 'keywatch', line: 'Finds your AI keys and what each one spends.', more: ['It looks for the OpenAI and Anthropic keys you’ve deployed and tells you when the spending on one jumps. Free and open source.'], links: [['Code', 'https://github.com/Kartik-007/keywatch']] },
    { when: '3D map of Manhattan', name: 'Snow Globe NYC', line: 'Pick a movie and fly to where it was filmed.', more: ['It plans your Christmas day in New York: the real places in 3D, when to go, and where to stand for the same shot.'], links: [['Shake it', 'https://snowglobenyc.vercel.app']] },
    { when: 'Not public yet', name: 'Superintelligence', line: 'One memory for all your AI agents.', more: ['Agents from different companies share what they know. Tell one of them something and the others know it. They can give each other jobs, too.'] },
    { when: 'Mac menu bar app', name: 'FlowPrompt', line: 'Your prompts in the menu bar, one hotkey away.', more: ['Press the hotkey, search, press Enter, and it’s pasted.'], links: [['Code', 'https://github.com/Kartik-007/flowprompt']] },
    { when: 'Command-line tool', name: 'Spotify CLI', line: 'Run Spotify from the terminal, or by talking to Claude.', links: [['Code', 'https://github.com/Kartik-007/spotify-cli-macos']] },
    { when: 'Team project', name: 'Agent Evolve', line: 'A chat agent with a coach.', more: ['The coach reads its conversations and proposes one change at a time.'], links: [['Code', 'https://github.com/Aman-Kothari7/agent-evolve']] },
  ],
}
