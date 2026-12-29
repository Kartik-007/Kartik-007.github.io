# Career scenes: brief for building one

The film is Kartik Mehra's portfolio, drawn like a black and white ink comic in three.js. In "the years" an astronaut (Kartik) walks through a shallow sea while the visitor holds the mouse, and each job he had plays out beside him. University (`src/uiuc.js`) is built and is the standard to match. Read it, `src/kit.js`, `src/desk.js`, `src/slab.js`, `src/people.js`, `dev/stage.js` and `dev/BRIEF.md` first.

**Kartik has approved a still for your scene. It is in `design/concepts/years/` and the code that drew it is in `dev/slabs.js`. Look at it first. Your job is to bring THAT picture to life, not to invent another.** A first round of these scenes (kept in `design/baselines/2026-12-29-boards/src`, useful for how to pack, time and measure) was rejected: it looked generic because it used boards, charts and numbers that had to be read.

## What Kartik wants
- **A stranger who holds the button and rushes past must know in 2 to 3 seconds what he did there**, by seeing him do it. One idea per scene, one change that you see happen.
- The slab rises out of the water with the company, his role and the years cut into it (`makeSlab`, or `rough` and `words` from `src/slab.js`). It is the thing he works on. Nothing may ever cover its words.
- No other words, numbers, charts or app screens in the scene. The headline at the lower left does the telling.
- Impressive, alive, in the ink style, never stagnant. No colour: black, white and greys. The only colour in the film is the visitor's light.
- Never a face on a person. He is a figure seen from behind, at his desk.
- No real screens, logos or client names.

## Timing
- Your slot is about 4 seconds of holding (BizAnalytica: about 2.7). The story has to land within the first 2 seconds of being up (BizAnalytica: 1.5), then it stays as a finished picture that keeps living.
- `on` turns true when the scene should come up and false when it should go. Run your own clock from `dt` while `on`, never from the month. If the visitor lets go, `on` stays true and he stands there: the scene plays to its end by itself and then keeps moving gently for as long as they look (loops that never look broken or restart with a jump).
- Rise out of the sea in about 0.8 s and be gone under it within 0.7 s of `on` turning false, because the next scene rises in the same place. Turning on again later, or halfway through going down, must work, and `reset()` puts everything back under water. When fully down set `group.visible = false` and do no work.
- The visitor can also go backwards. `on` false then true is all you see of that.

## Contract
`export async function makeX({ like, rest })` returns `{ group, reset(), update(t, dt, { on, day, tall, splash }) }`. `like`: the film's figure, pass it to `makeDesk`. Await `rest()` between heavy parts so that no single stretch of building takes more than about 15 ms. `tall`: a phone held upright. `splash(x, y, z, power)` throws up a drop at a WORLD position (your group's position plus yours); a few per frame at most, only while things rise or land.

## Space
Your group's origin is on the water, y up, metres. At the best moment of the slot the camera is at about (0, 3.3, 9.6) looking very slightly up towards -z (42 degrees high, so about 13 m of height and 24 m of width at z = -9 on a 16:9 screen), and walks forward about 4 m during the slot, so check the picture at the start, middle and end. The astronaut walks towards -z along x = 2.3 (phones: 0.9), from z = 2.5 to z = -1.5: keep x 1.5 to 3.1 clear for z > -5. The sun stands at the left of the picture for Agility and at the right for Deloitte (`sunAt` in `src/ocean.js`), unless the visitor points elsewhere. The headline sits at the lower left, up to about half the width and 104 to 240 px from the bottom: nothing important behind it. Nothing may be cut off at the sides at 1280x800, 1000x760 or 3440x1440, and phones (390x844) need a layout of their own: about 3 m either side of the camera's line at the desk's distance, so stack things in depth and drop what does not fit. (BizAnalytica has its own space, see its task.)

## Rules
- You own ONLY your scene file, and the stage file for it if you must. Do not edit anything else: two others are building the other scenes in this same folder right now, and `src/*.js` is shared. Do not run `build.mjs`, do not touch `the-knock.html`, no git commands, no subagents, no packages, no downloads. If a shared file needs a change, work round it and say so in your report.
- Bring no lights. The stage lights everything from behind the camera. Things that must shine use `glow`.
- No `Math.random()` for how things look: `rnd(n)`.
- Speed is a hard rule: at least 250 frames a second at 3440x1440. The sea alone draws in about 2.9 ms (3.45 ms with the campus) and your scene must stay under 3.6 ms in total (BizAnalytica: 3.8). `dev/shot.mjs` prints `flowMs`. Others use the same graphics card, so compare with `--set=empty=1` run right before or after, and take the best of a few. Pack still shapes with `pack()` (few draw calls, each moving part its own pack), use InstancedMesh for many of the same, no per-frame allocation worth speaking of, redraw a canvas only when it changes and a few times a second at most, and never add or remove materials while running.
- Materials: `pack()`/`packed()` from kit.js, `flat()` for drawn sheets, plain MeshBasicMaterial. In InstancedMesh with ink the lines crawl if an instance moves fast; use separate meshes sharing a geometry for fast things.
- Fonts in drawings: `Archivo, "Helvetica Neue", Arial, sans-serif` and `"Martian Mono", Menlo, monospace`.
- Match the code style of the neighbours: dense, plain English comments that say why.

## See your work
`node dev/shot.mjs dev/stage-NAME.js /abs/scratch/name 0.6 1.2 1.8 2.6 3.6 4.4 --size=1400x800` from `design/greybox` writes a picture for each held second. `--set=stop=1.5` lets go at 1.5 s; then ask for times up to 12 to see how it lives on. Then LOOK at the pictures, fix what is weak, and go again, at least five rounds. Put pictures in the scratch folder given in your task. Ask yourself with the headline hidden (`--set=words=0`): would a stranger say what this person did? Check the times 0.6 to 2 most carefully, since that is all a rushing visitor sees.

## Report
Short: what happens second by second, best `flowMs` against empty, build time, what you had to work round, known weak spots, and absolute paths of your four best pictures (one at about 1.5 s, one finished, one phone, one after letting go).
