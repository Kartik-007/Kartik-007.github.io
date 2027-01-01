# The score

`score.py` is the music, note by note. `letgo.py` is the piece at the black hole: `held` goes round for as long as he is held, `fall` lands on the next beat after he is let go, `gone` is the last chord and comes with the bar nearest to the circle closing. `Music` in `src/music.js` joins them. `sampler.py` plays it with real recorded instruments in a made-up church. `pack.py` turns it into the files in `data/music`. `src/music.js` plays those in the film and `MIX`, `PULL` (the flight to the black hole) and `ROUNDS` in `src/audio.js` decide what is heard where.

Rebuild: `NYC_MAP=... dev/score/all.sh /some/empty/folder && node build.mjs` (fetches about 1.2 GB of samples the first time).

`render.mjs` plays whole scenes through the film's own sound code into wav files. `check.py` measures them: notes, seams, the clock, the knocks, peaks. `measure.py` prints loudness over time.

## Where the sounds come from

| What | Source | Licence |
|---|---|---|
| Grand piano (Yamaha C5) | [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3), Alexander Holm | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), **needs a credit** |
| Pipe organ, small organ, drums, log drum | [VCSL](https://github.com/sgossner/VCSL), Versilian Studios; pipe organ recorded by Simon Dalzell, Ivy Audio | CC0 |
| Violins, violas, cellos, double bass, horn, trombone, tuba, timpani | [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE), Versilian Studios | CC0 |
| Clock | [Tick2.ogg](https://commons.wikimedia.org/wiki/File:Tick2.ogg), Marble Toast | CC0 |

Credit line: Piano: Salamander Grand Piano by Alexander Holm (CC BY 3.0).
