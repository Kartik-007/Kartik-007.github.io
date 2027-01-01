# Turns the rendered parts into the files the film carries: python pack.py OUT ../../data/music
# Each loop gets a third of a second of its own end in front and of its own start behind, so it has no seam however the decoder trims it, and one click that shows where that decoder put the start.
import sys, os, subprocess, tempfile, numpy as np, soundfile as sf
from scipy.signal import resample_poly
OUT, TO = sys.argv[1:3]; ONLY = sys.argv[3:]; SR = 32000; LEAD = 0.35; os.makedirs(TO, exist_ok=True); total = 0
RATE = {'pianoA': 56, 'pianoB': 64, 'pianoC': 72, 'organLow': 48, 'strings': 64, 'high': 48, 'ost': 56, 'pulse': 40, 'bass': 36, 'notes': 40, 'ending': 96, 'clock': 24, 'held': 56, 'fall': 88, 'gone': 64}; MONO = {'pulse', 'bass', 'notes', 'clock'}
for n, k in RATE.items():
    f = f'{TO}/{n}.m4a'
    if not ONLY or n in ONLY:
        x, r = sf.read(f'{OUT}/{n}.wav'); loop = n not in ('notes', 'ending', 'held', 'fall', 'gone'); p = int(r * LEAD)
        y = np.concatenate([x[-p:], x, x[:p]]) if loop else np.concatenate([np.zeros((p, 2)), x, np.zeros((r // 10, 2))])
        if n in MONO: y = y.mean(1, keepdims=True)
        y = resample_poly(y, 320, 441, axis=0); q = int(0.15 * SR); y[:q] = 0; y[q:q + 320] *= np.linspace(0, 1, 320)[:, None]; y[int(0.05 * SR)] = 0.9
        with tempfile.TemporaryDirectory() as d: w = f'{d}/a.wav'; sf.write(w, np.clip(y, -1, 1), SR, subtype='PCM_24'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-c:a', 'aac_at', '-aac_at_mode', 'cvbr', '-b:a', f'{k}k', '-movflags', '+faststart', '-map_metadata', '-1', f], check=True)
    s = os.path.getsize(f); total += s; print(f'{n:10} {s / 1e3:6.0f} kB')
print(f'all {total / 1e6:.2f} MB, {total * 4 / 3e6:.2f} MB in the page')
