# Letting go at the black hole: one piece, held together by a clock. python letgo.py SAMPLES OUT writes the four parts music.js joins.
#   clock  8 bars of it alone, for the flight there
#   held   six bars while he is held, then four that go round for as long as he is. A piano over the clock, a soft organ beating with it, strings
#   fall   one beat of gathering, then six bars. The piano strikes a new, higher note, the clock and the running notes go twice as fast, and organ, low strings and horns join. Its last two bars can go round
#   gone   the last chord, and the long way down to nothing
import sys, os, glob, numpy as np, soundfile as sf
from scipy.signal import resample_poly
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from sampler import *
SAMPLES, OUT = sys.argv[1:3]; load_index(SAMPLES); B = 0.9; BAR = 3 * B; E8 = B / 2; E16 = B / 4; CHURCH = hall(); Z = 6 * BAR; LEN = 62.0
V = f'{SAMPLES}/vcsl/'; g1 = lambda p: sorted(glob.glob(V + p)); BIG = g1('*bassdrum_hit_f.wav') + g1('*bassdrum_hit_ff.wav'); ROLL = g1('*bassdrum_roll_mf.wav') + g1('*bassdrum_roll_ff.wav'); TIMP = sorted(glob.glob(f'{SAMPLES}/vsco/*Timpani*_Roll_v*'))
def deeper(c, k): return [(a, v * k if v < 0 else v) for a, v in c]
def section(st, g, t, m, d, l, p, loud, soft=1, n=3, a=0.05, rel=0.16, c=((0, 0), (1, 0)), wet=0.7, dry=0.42, skip=0.0):
    """Several players on one note: other recordings, a little apart in time, pitch and place. The harder they blow or bow, the brighter it is, so the loud recordings come and go more than the soft ones."""
    for k in range(n):
        q = p + (k - (n - 1) / 2) * 0.16; cents = (0, 5, -6, 9)[k]; late = 0.012 * k
        long(st, g, t + late, m, d, l - 4 - k * 0.7, soft, a + 0.02 * k, rel, q, 1, dry, wet, alt=k, swell=deeper(c, 0.7), loose=0.012, cents=cents, skip=skip)
        long(st, g, t + late, m, d, l - k * 0.7, loud, a + 0.02 * k, rel, q, 1, dry, wet, alt=k, swell=deeper(c, 1.9), loose=0.012, cents=-cents, skip=skip)
def gather(st, t, d, g0, g1_, tone=1500):
    for f, k in ((ROLL[0], 0), (TIMP[-1], -3)):
        q = Stage(d + 0.5, False); hit(q, f, 0, 0, 0.95, tone, 0.1, d + 0.4, 0, 1, 0); y = q.dry[:int(d * SR)]; y = y * np.minimum(1, (len(y) - np.arange(len(y))) / (0.04 * SR))[:, None]; st.put(y * db(np.linspace(g0, g1_, len(y)) + k)[:, None], t, 0.6, 0.5)
rng.bit_generator.state = np.random.default_rng(77).bit_generator.state; rv = lambda k: float(rng.normal(0, k))
TICKS = [0.74 + k for k in range(4)] + [5.75, 6.75, 7.75, 8.75, 9.75]; CL = f'{SAMPLES}/clock/tick2.ogg'
PARTS = ('clock', 'piano', 'beat', 'strings', 'bows', 'organ', 'low', 'horns', 'line', 'swell'); new = lambda: {n: Stage(LEN, False) for n in PARTS}; held, fall = new(), new(); P = held
def tick(t, l, k=0, hi=False): hit(P['clock'], CL, t, l + rv(0.5), 0.86 if hi else 0.74, 3600 if hi else 2800, 0.002, 0.3, 0.12 if hi else -0.12, 0.75, 0.35, start=TICKS[k % 9] - 0.006)
# ---- held: six bars. The harmony hardly moves, over A, so that any beat can be the last one
HELD = [(38, [50, 57, 62, 64]), (34, [46, 53, 62, 65]), (43, [43, 55, 58, 62]), (45, [45, 57, 62, 64]), (45, [45, 57, 62, 65]), (45, [45, 57, 62, 64])]
def bar(i, b, ch, top, t):
    k = min(1, i / 5); v = 40 + 20 * k
    for q in range(3):
        tick(t + q * B, -3 + 2 * k, i * 3 + q); tick(t + (q + 0.5) * B, -10 + 3 * k, i + q + 4, True)
        piano(P['piano'], t + q * B, top, v + 8 - 2 * q + rv(1.5), B * 1.3, 0.8, 0.5, 2800 + 900 * k, 0.4)  # the three knocks
        if i >= 2: piano(P['piano'], t + q * B + 0.004, top + 12, v - 8 + rv(1.5), B, 0.5, 0.6, 3000, 0.4)
    fig = [ch[0], ch[1], ch[2], ch[3], ch[2], ch[1]]
    for j, m in enumerate(fig): piano(P['piano'], t + j * E8, m, v - 6 + (4 if j == 0 else 0) + rv(2), E8 * 2.6, 0.75, 0.42, 2300 + 800 * k, 0.3)
    piano(P['piano'], t, b - 12 if b > 36 else b, v - 4, BAR, 0.75, 0.4, 1600, 0.5)
    for j in range(6):  # the organ beats with the clock
        for a, m in enumerate(ch[1:]): long(P['beat'], 'organQ', t + j * E8, m, E8 * 0.62, -5 + 5 * k - (2.5 if j % 2 else 0), 1, 0.035, 0.07, -0.3 + 0.3 * a, 1, 0.4, 0.6, loose=0.003, skip=0.25)
    c = [(0, -1), (0.5, 0), (1, 1)]; g = -17 + 11 * k
    section(P['strings'], 'viola', t, ch[2], BAR + 0.25, g, 0.25, 2, 1, 2, 0.5, 0.5, c); section(P['strings'], 'cello', t, ch[1], BAR + 0.25, g, 0.35, 3, 1, 2, 0.5, 0.5, c)
    if i >= 1: section(P['strings'], 'violin', t, ch[3] + (12 if i >= 4 else 0), BAR + 0.25, g - 1, -0.35, 2, 1, 3, 0.6, 0.5, c, skip=0.6)
    long(P['low'], 'pedalQ', t, b if b >= 36 else b + 12, BAR + 0.1, -8 + 5 * k, 1, 0.4, 0.4, 0, 0.5, 0.5, 0.5)
    if i >= 2:
        for j in range(12): short(P['bows'], 'violaS', t + j * E16, [ch[2], ch[1], ch[3], ch[1]][j % 4], -13 + 9 * (i - 2) / 3 + (2 if j % 4 == 0 else 0), 1, -0.15, tone=2600)
for i, (b, ch) in enumerate(HELD): bar(i, b, ch, 69, i * BAR)
P = fall  # the wait between the hand opening and the beat: everything leans in
for g, m, p in (('violaT', 69, 0.3), ('violinT', 76, -0.4), ('violinT', 81, -0.2)): long(P['swell'], g, Z - 2 * B, m, 2 * B - 0.02, -1, 2, 0.5, 0.06, p, 1, 0.35, 0.8, swell=[(0, -18), (0.6, -7), (1, 3)])
for m in (57, 62, 64): section(P['swell'], 'horn', Z - 1.5 * B, m, 1.5 * B - 0.02, -3, -0.3, 2, 1, 2, 0.4, 0.06, [(0, -16), (0.6, -6), (1, 3)])
gather(P['swell'], Z - B, B, -26, -6, 1100)
# ---- let go: the film's own eight chords, one broad line over them
#        bass  chord             running four, twice as fast   line: (beat, note, beats)
FALL = [(38, [50, 57, 62, 65], [62, 69, 74, 77], [(0, 77, 3)]), (36, [48, 57, 60, 65], [60, 65, 72, 77], [(0, 81, 2), (2, 79, 1)]), (34, [46, 53, 62, 65], [62, 65, 69, 74], [(0, 77, 2), (2, 81, 1)]), (43, [43, 55, 58, 62], [62, 67, 70, 74], [(0, 82, 2), (2, 81, 1)]),
        (45, [45, 57, 62, 65], [62, 69, 74, 77], [(0, 81, 2), (2, 84, 1)]), (46, [46, 58, 62, 65], [65, 70, 74, 77], [(0, 86, 2), (2, 84, 1)]), (48, [48, 55, 60, 65], [60, 67, 72, 77], [(0, 89, 3)])]
for i, (b, ch, run, line) in enumerate(FALL):
    t = Z + i * BAR; k = i / 6; last = i == 6; g = -2 + 3.5 * k; d = BAR - 0.04; lo = b - 12 if b > 41 else b
    for j in range(12):
        f = -5 * max(0, j - 2) / 4 if last else 0
        tick(t + j * E16, (-1 if j % 4 == 0 else -4 if j % 2 == 0 else -9) + f, i * 5 + j, j % 4 != 0)
        m = run[[0, 1, 2, 3, 2, 1, 2, 3, 1, 2, 3, 2][j]]; vv = 66 + 8 * k + (7 if j % 4 == 0 else 0) + rv(2.5) + 3 * f; piano(P['piano'], t + j * E16, m, vv, E16 * 2.5, 0.75, 0.38, 4200, 0.2)
        short(P['bows'], 'violaS', t + j * E16, m - 12 if m - 12 >= 48 else m, -2 + 2 * k + (2 if j % 4 == 0 else 0) + f * 2, 2, -0.2, tone=3600); j % 2 == 0 and short(P['bows'], 'celloS', t + j * E16, ch[1] if j % 4 else ch[0], -1 + 2 * k + f * 2, 1, 0.35, tone=2600)
    for q, m, n in line:  # the new note on the piano, in octaves, loud, and the line it begins
        first = i == 0
        for o, dv in ((0, 0), (-12, -4), (12 if m < 84 else -24, -14)): piano(P['line'], t + q * B + 0.003 * (o != 0), m + o, (112 if first else 98 + 8 * k) + dv, n * B * 1.05, 0.95, 0.55, 7000, 0.5)
        h = n * B + (3.5 if last else -0.03); lw = [(0, -1), (0.15, 0), (0.5, -6), (1, -16)] if last else [(0, -2), (0.3, 0), (1, 0)]; section(P['line'], 'violin', t + q * B, m, h, g + 1 - 3 * first, -0.4, 2, 1, 4, 0.1, 1.6 if last else 0.2, lw, 0.75, skip=0.8); section(P['line'], 'violin', t + q * B, m - 12, h, g - 3 * first, -0.15, 2, 1, 3, 0.1, 1.6 if last else 0.2, lw, 0.75, skip=0.8)
        if i >= 3: section(P['horns'], 'horn', t + q * B, m - 12 if m - 12 <= 77 else m - 24, h, g + 2, -0.3, 2, 1, 3, 0.08, 0.3, lw)
    for m in (lo, lo + 12): piano(P['line'], t, m, (106 if i == 0 else 92 + 6 * k), BAR, 0.9, 0.4, 3600, 0.4)
    w = [(0, 0), (0.2, 0), (0.6, -7), (1, -17)] if last else [(0, 0), (0.25, 0), (0.7, -3), (1, 0.5)]; dd = d + (4.5 if last else 0); re = 1.8 if last else 0.18
    for a, m in enumerate(ch): long(P['organ'], 'organL', t, m, dd, g, 1, 0.03, re, [-0.5, 0.35, -0.2, 0.5][a], 1, 0.28, 0.85, loose=0.003, swell=w, tone=3000); long(P['organ'], 'organQ', t, m + 12, dd, g + 2, 1, 0.05, re, [0.5, -0.4, 0.2, -0.5][a], 1, 0.3, 0.85, swell=w)
    long(P['low'], 'pedalL', t, lo - 12 if lo - 12 >= 24 else lo, dd, g + 5, 1, 0.03, re, 0, 0.3, 0.8, 0.35, loose=0.003, swell=w, tone=600); section(P['low'], 'bass', t, lo, dd, g + 2, 0.1, 3, 1, 3, 0.05, re, w, 0.4, 0.5); section(P['low'], 'cello', t, lo + 12 if lo < 36 else lo, dd, g + 2, 0.35, 3, 1, 3, 0.05, re, w, 0.55); section(P['low'], 'tuba', t, lo, dd, g - 1, 0.1, 2, 1, 1, 0.06, re, w, 0.5)
    for a, m in enumerate(ch[1:]): section(P['strings'], 'viola' if m >= 55 else 'cello', t, m, dd + 0.05, g + 1, 0.3 - 0.2 * a, 2 if m >= 55 else 3, 1, 3, 0.06, re + 0.05, w); section(P['horns'], 'horn', t, m, dd, g - (1.5 if i else 2.5), -0.35 + 0.12 * a, 3 if i > 3 else 2, 1, 2, 0.06, re, w)
    hit(P['low'], BIG[0], t, (4 if i in (0, 5) else 0), 0.75, 380, 0.006, 2.8, 0, 0.7, 0.45)  # felt more than heard, under the chord
# ---- afterwards: what joined leaves first; clock and piano are left, slower, as at the start, then only the room
A = Z + 7 * BAR
for m, l, g in ((48, -5, 'organQ'), (55, -6, 'organQ'), (65, -8, 'organQ')): long(P['organ'], g, A - 0.8, m, 10, l + 2, 1, 1.0, 2.2, 0, 1, 0.35, 0.85, swell=[(0, 0), (1, -16)])
section(P['strings'], 'viola', A - 0.5, 60, 9, -7, 0.2, 1, 1, 2, 0.9, 1.5, [(0, 0), (1, -10)]); section(P['strings'], 'violin', A - 0.5, 77, 8, -8, -0.3, 1, 1, 2, 0.9, 1.5, [(0, 0), (1, -10)], skip=0.6)
for q in range(9): tick(A + q * B, -6 - 2.6 * q, q)
for q, m in enumerate((72, 72, 72)): piano(P['piano'], A + q * B, m, 44 - 5 * q, B * 2, 0.7, 0.7, 2600, 0.6)
for j, m in enumerate((48, 55, 60, 65, 60, 55)): piano(P['piano'], A + j * E8, m, 36 - 2 * j, 1.5, 0.6, 0.6, 2200, 0.5)
piano(P['piano'], A + 4 * B, 67, 27, 4, 0.6, 0.8, 2200, 0.9)
# the bars that go round while he waits, still over A: four, so that it is not the same one again
P = held
for i, (b, ch) in enumerate([(45, [45, 57, 62, 65]), (45, [45, 57, 62, 64]), (45, [45, 58, 62, 65]), (45, [45, 57, 62, 64])]): bar(6 + i, b, ch, 69, Z + i * BAR)
ticking = {n: Stage(8 * BAR, n == 'clock') for n in PARTS}; P = ticking
for q in range(24): tick(q * B, -3, q); tick((q + 0.5) * B, -10, q + 4, True)
MIX = {'clock': 3.4, 'piano': 2.0, 'beat': 1.3, 'strings': 0.62, 'bows': 3.0, 'organ': 0.62, 'low': 1.35, 'horns': 0.75, 'line': 0.75, 'swell': 0.55}
HP = {'clock': 180, 'piano': 40, 'beat': 120, 'strings': 110, 'bows': 110, 'organ': 90, 'low': 24, 'horns': 110, 'line': 40, 'swell': 60}
GAIN = db(-13.92); flt = lambda o, f, k, x: sosfilt(butter(o, f, k, fs=SR, output='sos'), x, axis=0)
def together(P, loop=False):
    """All the parts of a stretch in one, with weight in the middle and air at the sides."""
    x = sum(flt(2, HP[n], 'hp', np.tile(y := st.out(CHURCH), (2, 1)) if loop else st.out(CHURCH)) * MIX[n] for n, st in P.items() if st.wet.any()); mid, side = x.mean(1), (x[:, 0] - x[:, 1]) / 2
    side = flt(1, 140, 'hp', side) * 0.62; mid = mid + 0.5 * flt(1, 150, 'lp', mid) - 0.25 * flt(1, (450, 1000), 'bp', mid); x = np.stack([mid + side, mid - side], 1) * GAIN; return x[len(x) // 2:] if loop else x
def limit(y, ceil=-1.5):
    up = np.abs(resample_poly(y, 4, 1, axis=0)).max(1)[:4 * len(y)].reshape(-1, 4).max(1); g = np.minimum(1, db(ceil) / np.maximum(up, 1e-9)); w = int(0.006 * SR); g = 1 - maximum_filter1d(1 - g, 2 * w + 1); g2 = g.copy(); r = np.exp(-1 / (0.15 * SR)); v = 1.0
    for i in range(len(g)): v = min(g[i], v + (1 - v) * (1 - r)); g2[i] = v
    return y * np.minimum(gaussian_filter1d(g2, w / 3), 1)[:, None]
at = lambda s: int(round(s * SR))
def round_(y, a, z, over=0.06):
    """Makes the stretch from a to z go round: its last moment crosses over into what led up to a."""
    k = at(over); w = np.linspace(0, np.pi / 2, k)[:, None]; y = y[:at(z)].copy(); y[-k:] = y[-k:] * np.cos(w) + y[at(a) - k:at(a)] * np.sin(w); return y
if __name__ == '__main__':
    h, f = limit(together(held)), limit(together(fall)); g = f[at(Z + 6 * BAR):at(Z + 6 * BAR + 17)]; t = np.arange(len(g)) / SR; g = g * db(-60 * np.clip((t - 3.9) / 12, 0, 1) ** 1.6)[:, None] * np.clip((17 - t) / 1.5, 0, 1)[:, None]
    files = {'clock': together(ticking, True), 'held': round_(h, Z, Z + 4 * BAR), 'fall': round_(f[at(Z - B):], B + 4 * BAR, B + 6 * BAR), 'gone': g}
    for n, y in files.items(): pk = np.abs(y).max(); print(n, f'{len(y) / SR:.2f}s peak {20 * np.log10(pk):.1f} dB'); sf.write(f'{OUT}/{n}.wav', y / pk * 0.84, SR, subtype='FLOAT')
