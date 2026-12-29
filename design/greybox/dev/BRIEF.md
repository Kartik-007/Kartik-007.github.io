# The Knock: brief for everyone building a part

A playable first version of Kartik Mehra's website: a short interactive space film, in three.js, drawn like a black and white ink comic.
The visitor IS a small warm light. They knock in Kartik's dark room at night, he hears it, and he follows the light out of the window, over snowy Manhattan, up through the snow until the snow turns into stars, across an ocean where time runs fast, through a spinning station full of his projects, past a black hole, and home, where it turns out the visitor's own knock was the thing that woke him.
This version is for judging story, flow and feel, so shapes can be simple, but every frame must already look like the style.

## The look
Reference, look at it first: /Users/kartikmehra/.t3/userdata/attachments/b5ed2dbc-3255-4d80-a216-d98994251b81-80536afa-0efc-42c1-8bed-5d7c7de69c05.jpg
Black space. Flat greys in three or four tones. Confident black hatching that follows the form. Black outlines on lit things, thin pale lines on things in the dark. Lots of pure black. Everything is black, white and grey; the ONLY colour is the visitor's warm light and what it falls on.
`src/ink.js` does this for you. Read it. Use `inkMaterial()` for everything solid, and light things with ordinary three.js lights, mostly one strong white key light and a little ambient, so shapes split into light, mid and black. Outlines come from depth automatically, so modelled detail (seams, folds, straps, pipes, panel gaps, rock ledges) turns into drawn lines for free. Real geometry beats texture. Avoid jagged normals: merge vertices before computing normals.
Custom ShaderMaterials output linear colour, no tone mapping. Use INK_GLSL's inkTone() if a custom shader draws a surface. See-through or additive things need depthWrite: false.

## How to work
- You own ONE file, named in your task. Don't touch any other file, and don't edit src/ink.js. If you need a change there, work round it and say so in your report. Others are writing the neighbouring files right now in this same folder.
- Plain JavaScript modules. `import * as THREE from 'three'` and from './ink.js' and './util.js' only. No packages, no downloads, no image files. No git commands. No subagents.
- 1 unit = 1 metre, +y up, characters and gates face -z unless told otherwise. No Math.random() in things that should look the same every time; use rnd(n) from util.js.
- See your work: export a `demo({ THREE, scene, camera, view, renderer, params })` from your file and run
  `node dev/shot.mjs src/yourfile.js /absolute/scratch/name 1 2.5 [--size=1400x800] [--dpr=1] [--set=key=value] [--pointer=.3,.5]`
  from /Users/kartikmehra/Developer/Kartik-007.github.io/design/greybox. It writes name-1.png, name-2.5.png and prints console errors, frame rate and triangle count. Then READ the pictures. Compare with the reference, fix what looks weak, and go again. Expect to do this at least four or five times. `window.CITY` holds the packed city as base64 in that page.
- Speed, for every scene and animation: at least 250 frames a second (aim for 250 to 350) at Kartik's monitor size, 3440x1440, picture at full size, screen limit off, on the M3 Pro. Check with `node dev/live.mjs /abs/the-knock.html --only=<scene> --runs=2` and `node dev/bench.mjs out.json --only=<scene> --size=3440x1440` ("flow" under 4 ms), and add new moments to `dev/scenes.mjs` and `dev/live.mjs`.
- No single slow frame either: look at "worst ms". The usual causes are a light that appears or disappears with its scene (every shader is written again: keep lights always on stage and set their intensity to 0) and shaders or targets not prepared by `warm` in `main.js`. Pack still shapes into a few meshes with `pack()` from `src/kit.js`.
- The career, held all the way, takes 15 to 20 seconds (`COURSE` in `src/ocean.js`). Letting go stops him while the scene goes on.
- Keep the exports in your task exactly as named, since the main file is being written against them at the same time. Extra ones are fine.
- Finish with a short report: what you exported, anything that differs from the brief, known weak spots, and the paths of your two best pictures.
