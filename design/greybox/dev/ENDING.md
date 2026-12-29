# The new story: brief for everyone building a part of it

Read `dev/BRIEF.md` first (look, speed, how to see your work). The approved concept video of the ending is `../concepts/let-go/let-go-3-holding.mp4` (32 s) and `let-go-3-left-alone.mp4` (43.5 s), drawn by `dev/letgo.js` with `dev/letgo.mjs`. Kartik approved those pictures and that timing. Match them.

## The story (confirmed by Kartik)
**Everything you'll ever find is on the other side of getting up.** Never said on screen. The film may not preach.
- The astronaut is ALWAYS Kartik. The visitor is ALWAYS the light, the only colour in the film. Never his face.
- The visitor's three knocks wake him at his desk. He gets up to look, and that leads to New York, space and a black hole.
- At the hole he can go no further. The visitor is holding on to him, and has to let go. He is thrown clear and lives; the light falls in alone.
- It comes out behind the glass of his own monitor, in the dark, with him asleep at the desk: the moment before the film began. The visitor knocks. So that is where the first knock came from.
- He wakes, looks up at us, leans in and **knocks back on the glass, three times, in their rhythm. On the last one: black.** Then "Someone's knocking." Now the visitor is the one sitting at a screen, and the knock is for them.
- Light must behave like light (glow, streams, gravity), never like an object. Kartik rejected a coil of it.

## Kartik's rules
- Holding makes things go faster, never "play a video": the visitor always feels in control. Someone who lets go still gets the whole thing, slower. Nobody may ever get stuck: any wait for the visitor continues by itself in the end.
- Tight, but every moment gets its due.
- Short plain words, and only the lines in `src/story.js` (LINES, HINTS). Don't add others without saying so in your report.
- 250 frames a second or more at 3440x1440 (under 4 ms "flow" in `dev/bench.mjs`), no slow single frames: warm shaders ahead, never add or remove lights or materials while running, no geometry made anew each frame. Upright phones (390x844) and very wide screens must be composed too. `calm` people (prefers-reduced-motion) get no shaking.

## Code
- `src/main.js` runs the film. Each scene is an object `{ enter(data), update(dt, snap), leave(), tap(e), drop() }` in `C`; `go('id', data)` switches. `film.ch` is the scene's own state, new on every `go`, with `ch.t` seconds. `I` is the visitor: `I.hold`, `I.push` (0..1, smoothed), `I.x`, `I.y`.
- `src/edge.js` has `canyon` and `fall`, `src/home.js` has `home`: old versions just moved out of main.js, to be replaced. `film` (built in main.js as FILM) hands them everything shared. `lens({ scale, circle })` shows the picture small on black, cut to a disc with a white rim. Need something else shared? Add it to FILM and to your report.
- You work in YOUR OWN COPY of `design/greybox`, given in your task. Only edit the files you own; I merge by file. In your copy you may run `node build.mjs` and any tool in `dev/`. Never touch the real repo in /Users/kartikmehra/Developer/Kartik-007.github.io, no git, no subagents, no downloads.
- Shared shape between scenes: `letgo` ends on black with one white dot, 3 px across, in the middle of the screen, then `go('home', { fell: true })`. `home` starts from that dot: it is the monitor, far away, growing. `home` may also be entered by the chapter button (`{ jumped: true }`).
- His acting (`src/figure.js`), being written by the "figure" agent: `fig.pose('stir1')` asleep, a first twitch; `fig.pose('stir2')` head half up; `fig.pose('listen')` sitting bolt upright, very still (use `fig.look(yaw, pitch)` to turn his head); `fig.pose('rap')` leaning over the desk with his right knuckles just off the monitor's glass; `fig.rap()` one knock on the glass, knuckles touching `fig.rapHit` seconds later. All with him seated as in `seat(V(-1.1, 0.62, -0.72), 0)`. When that file is ready it is at /private/tmp/claude-501/-Users-kartikmehra-Developer-Kartik-007-github-io/3b39fcbb-a24a-4330-913d-6c8bb3626c39/scratchpad/a-figure/design/greybox/src/figure.js and a file DONE lies next to it. Until then use 'sleep', 'sit', 'lean' and `fig.knock()`, and swap when it is there.
- Match the style of the code around you: dense, plain English comments that say why.

## See it
`dev/film.mjs` and `dev/scenes.mjs` drive the film by hand (`window.film`, `window.__hold`, `film.step(1/60)`, `film.draw()`), see how they do it and write your own small script in your scratch folder. LOOK at pictures of every beat, at 1600x900, 3440x1440 and 390x844, held and not held, and go again until it is as good as the concept. Ask of each beat: would a stranger know what just happened?

## Report
Short: what happens second by second held and not held, measured seconds, best flow ms, anything added to shared files, known weak spots, absolute paths of your best pictures.
