# The score of The Knock: every note, and how it is played. The letting go at the black hole is in letgo.py. python score.py SAMPLES OUT [name ...] writes one wav for each part.
# One beat is 0.9 s, the gap between two knocks. A bar is three beats: one set of three knocks. The piano runs in threes inside each beat.
# The theme is the three knocks themselves, three even notes on A, with the harmony moving underneath. The chord it leans towards, F with F in the bass, is never played until "Go and see what's out there".
import sys, os, glob, numpy as np, soundfile as sf
from sampler import *
SAMPLES, OUT = sys.argv[1:3]; ONLY = sys.argv[3:]; load_index(SAMPLES)
B = 0.9; BAR = 3 * B; LOOP = 8 * BAR; TR = B / 3
#        bass  the running five                 held chord, low to high     high line   theme: (beat, note)
BARS = [(38, [50, 57, 62, 64, 65], [50, 57, 62, 65], 74, [(0, 69), (1, 69), (2, 69)]),                 # D minor, with its 9th
        (36, [48, 57, 60, 65, 67], [48, 57, 60, 65], 77, [(0, 72), (2, 69)]),                          # F, but standing on C: home seen from a distance
        (34, [46, 53, 57, 62, 65], [46, 53, 62, 65], 77, [(0, 69), (1, 69), (2, 69)]),                 # B flat major 7
        (43, [43, 50, 57, 58, 62], [43, 55, 58, 62], 79, [(0, 70), (2, 69)]),                          # G minor 9
        (45, [45, 53, 57, 62, 64], [45, 57, 62, 65], 81, [(0, 69), (1, 69), (2, 69)]),                 # D minor over A
        (46, [46, 53, 60, 62, 65], [46, 58, 62, 65], 82, [(0, 74), (2, 72)]),                          # B flat, 9th added
        (48, [48, 55, 60, 65, 67], [48, 55, 60, 65], 79, [(0, 72), (1, 72), (2, 72)]),                 # C with the 4th held over
        (48, [48, 55, 62, 64, 67], [48, 55, 60, 64], 79, [(0, 67)])]                                    # and let down. It wants F, and gets D minor again
WAVE = [0, 1, 2, 3, 4, 3, 2, 3, 1]; WAVE2 = [0, 1, 2, 4, 3, 2, 3, 2, 1]; WAVE3 = [0, 2, 1, 3, 4, 3, 4, 2, 3]
ACC = [7, 0, 1, 4, 2, -1, 4, 0, -2]
CHURCH = hall(); ROOM = hall((2.6, 2.3, 1.8, 1.1, 0.6), 0.012, 5, 0.02, 4.0); rv = lambda k: float(rng.normal(0, k))
def air(st, level):  # the wind of the organ itself: taken from the very start of its softest pipes, slowly rising and falling
    n = st.n; x = rng.standard_normal((n, 2)); X = np.fft.rfft(x, axis=0); F = np.fft.rfftfreq(n, 1 / SR)[:, None]; x = np.fft.irfft(X * np.exp(-(np.log2(np.maximum(F, 1) / 420) ** 2) / 1.6), n, axis=0); x /= np.sqrt((x ** 2).mean()); t = np.arange(n) / SR
    st.dry += x * db(level) * (0.55 + 0.45 * np.sin(2 * np.pi * (t / (2 * BAR) - 0.2)))[:, None]

def pianoA():  # the knock, alone: felt, close, a lot of room round each note
    st = Stage(LOOP)
    for i, (b, run, ch, hi, th) in enumerate(BARS):
        t = i * BAR
        for k, (q, m) in enumerate(th): piano(st, t + q * B + 0.012 * (q > 0), m, 33 + 5 * (q == 0) - 3 * (q == 1) + rv(2) - 4 * (i == 7), BAR * (0.9 if len(th) < 3 else 0.5), 0.8, 0.42, 2100, 0.5)
        if i % 2 == 0: piano(st, t - 0.02, run[0], 26 + rv(2), BAR * 1.9, 0.8, 0.4, 1500, 0.6); piano(st, t + 2.5 * B, run[2] if i != 2 else 62, 20 + rv(2), BAR, 0.7, 0.5, 1600, 0.5)
        else: piano(st, t + 1.5 * B, run[3], 21 + rv(2), BAR * 0.7, 0.7, 0.5, 1700, 0.5)
        if i == 7: piano(st, t + 1 * B, 62, 22, BAR, 0.7, 0.5, 1600, 0.5); piano(st, t + 2 * B, 64, 24, B * 1.1, 0.7, 0.5, 1600, 0.5)
    return st.out(CHURCH)
def pianoB():  # the same harmony set running
    st = Stage(LOOP)
    for i, (b, run, ch, hi, th) in enumerate(BARS):
        t = i * BAR; w = [WAVE, WAVE, WAVE2, WAVE, WAVE, WAVE3, WAVE2, WAVE][i]; rise = [0, 2, 1, 3, 4, 6, 5, 1][i]
        for k, j in enumerate(w): piano(st, t + k * TR + 0.008 * np.sin(k * 0.7), run[j], 35 + rise + ACC[k] + rv(2.2), BAR - k * TR + 0.05, 0.85, 0.3, 2600, 0.24)
        piano(st, t - 0.012, b, 34 + rise + rv(2), BAR + 0.05, 0.8, 0.3, 1800, 0.3)
    return st.out(CHURCH)
def pianoC():  # both hands, whole keyboard
    st = Stage(LOOP)
    for i, (b, run, ch, hi, th) in enumerate(BARS):
        t = i * BAR; w = [WAVE, WAVE3, WAVE2, WAVE, WAVE3, WAVE2, WAVE, WAVE3][i]; rise = i * 1.5
        for k, j in enumerate(w):
            v = 74 + rise + ACC[k] * 1.5 + rv(3); piano(st, t + k * TR, run[j] + 12, v, TR * 2.6, 0.8, 0.3, 5200, 0.16)
            if k % 3 == 0: piano(st, t + k * TR, run[j] + 24, v - 8, TR * 3, 0.7, 0.35, 5200, 0.16)
            elif k % 3 == 2: piano(st, t + k * TR, run[max(0, j - 2)] + 12, v - 16, TR * 2, 0.7, 0.3, 4600, 0.16)
        for q in range(3):
            v = 88 + rise - 9 * (q > 0) + rv(3); piano(st, t + q * B, b - 12 if b > 36 else b, v, B * 1.02, 0.85, 0.22, 3600, 0.15); piano(st, t + q * B + 0.004, b if b > 36 else b + 12, v - 4, B * 1.02, 0.85, 0.22, 3600, 0.15)
            if q: piano(st, t + (q - 0.5) * B, (b if b > 40 else b + 12) + 7 * (b not in (45,)) + 0, v - 16, B * 0.5, 0.8, 0.22, 3200, 0.15)
        for q, m in th: piano(st, t + q * B, m + 12, 96 + rise + rv(2), B * (1.1 if len(th) == 3 else 1.8), 0.8, 0.4, 6000, 0.25); piano(st, t + q * B + 0.005, m + 24, 84 + rise + rv(2), B, 0.6, 0.45, 6000, 0.25)
    return st.out(CHURCH)
def organLow():  # soft flutes, breathing in twos
    st = Stage(LOOP)
    for i, (b, run, ch, hi, th) in enumerate(BARS):
        t = i * BAR; sw = [(0, -5), (0.55, 0), (1, -2)] if i % 2 == 0 else [(0, -1), (0.4, 0), (1, -6)]
        for k, m in enumerate(ch[1:] + [ch[3] + (7 if i in (0, 4) else 12 if i in (3, 7) else 4 if i in (1, 6) else 4)]): long(st, 'organQ', t + 0.03 * k, m, BAR + 0.12, -3.5 * (k == 3) - 1 * (k == 0), 1, 0.35, 0.28, [-0.35, 0.3, -0.1, 0.45][k], 1, 0.35, 0.75, swell=sw)
        long(st, 'flute8', t, ch[2], BAR + 0.1, -9, 1, 0.3, 0.3, 0.1, 1, 0.3, 0.8, swell=sw)
        long(st, 'pedalQ', t, b if b >= 36 else b + 12, BAR + 0.15, -3, 1, 0.5, 0.35, 0, 0.6, 0.5, 0.5, swell=sw)
    y = st.out(CHURCH); z = Stage(LOOP); air(z, -58); return y + z.dry * np.sqrt((y ** 2).mean()) * 180
def strings():  # cellos, violas, violins: one chord leaning into the next, always one note late to arrive
    st = Stage(LOOP)
    for i, (b, run, ch, hi, th) in enumerate(BARS):
        t = i * BAR; up = [(0, -7), (0.6, 0), (1, -1.5)] if i % 2 == 0 else [(0, -2.5), (0.3, 0), (1, -6)]
        lo = ch[0] if ch[0] >= 45 else ch[0]; long(st, 'cello', t, lo, BAR + 0.15, 0, 1, 0.35, 0.4, 0.35, 1, 0.5, 0.6, swell=up); long(st, 'cello', t + 0.05, ch[1], BAR + 0.15, -2, 1, 0.4, 0.4, 0.45, 1, 0.5, 0.6, alt=1, swell=up)
        long(st, 'viola', t + 0.03, ch[2], BAR + 0.2, -1, 1, 0.45, 0.4, 0.1, 1, 0.45, 0.65, swell=up); long(st, 'viola', t + 0.09, ch[2], BAR + 0.2, -4, 2, 0.5, 0.4, 0.2, 1, 0.3, 0.7, alt=1, swell=up, tone=2600, cents=4)
        late = {0: (67, 65), 2: (67, 65), 4: (67, 65), 6: (65, 65), 1: (65, 65), 3: (60, 62), 5: (65, 65), 7: (65, 64)}[i]  # the suspension and where it goes
        if late[0] == late[1]: long(st, 'violin', t, late[0], BAR + 0.2, -1, 1, 0.4, 0.4, -0.35, 1, 0.45, 0.65, skip=0.6, swell=up)
        else: long(st, 'violin', t, late[0], B + 0.12, -1, 1, 0.35, 0.3, -0.35, 1, 0.45, 0.65, skip=0.6); long(st, 'violin', t + B, late[1], 2 * B + 0.2, 0, 1, 0.3, 0.4, -0.35, 1, 0.45, 0.65, skip=0.6, swell=[(0, 0), (1, -5)])
        for q, m in (th if len(th) < 3 else [(0, th[0][1])]): d = (2 if q == 0 and len(th) == 2 else 1 if q else 3) * B; long(st, 'violin', t + q * B, m, d + 0.25, 0.5, 2, 0.4, 0.4, -0.5, 1, 0.4, 0.7, skip=0.5, alt=1, tone=3800, swell=[(0, -5), (0.5, 0), (1, -2)])
    return st.out(CHURCH)
def high():  # one slow line climbing above everything, a step to a bar
    st = Stage(LOOP)
    for i, (b, run, ch, hi, th) in enumerate(BARS):
        t = i * BAR; sw = [(0, -9), (0.6, 0), (1, -3)]
        long(st, 'violin', t, hi, BAR + 0.5, 0, 1, 0.8, 0.7, -0.4, 1, 0.3, 0.9, skip=0.3, swell=sw); long(st, 'violinT', t + 0.1, hi, BAR + 0.3, -7, 1, 0.9, 0.7, 0.4, 1, 0.2, 0.9, swell=sw, tone=4200)
        long(st, 'violin', t + 0.06, (69, 72, 74, 74, 77, 77, 72, 76)[i], BAR + 0.5, -4, 1, 0.9, 0.7, 0.5, 1, 0.25, 0.9, skip=0.5, alt=1, swell=sw)
        long(st, 'flute8', t, min(88, hi), BAR + 0.3, -9, 1, 0.9, 0.6, 0.1, 1, 0.2, 1, swell=sw)
    return st.out(CHURCH)
def ost():  # short bows, twice as fast as the piano: time actually passing
    st = Stage(LOOP); S16 = B / 6
    for i, (b, run, ch, hi, th) in enumerate(BARS):
        t = i * BAR; top = run[2] if run[2] >= 55 else run[2] + 12; mid = run[1] if run[1] >= 48 else run[1] + 12; third = run[3] if run[3] >= 55 else run[3] + 12
        for k in range(18):
            a = 0 if k % 6 == 0 else -7 if k % 2 else -4; l = a + 1.5 * np.sin(k / 18 * np.pi) + (1.5 if k == 0 else 0); m = [top, mid, third, mid, top, mid][k % 6]
            short(st, 'violaS', t + k * S16, m, l, 1, -0.15, tone=3400)
            if k % 2 == 0: short(st, 'celloS', t + k * S16, mid - 12 if mid - 12 >= 36 else mid, l - 1, 1, 0.35, tone=2400)
            if k % 3 == 0: short(st, 'violinS', t + k * S16, top + 12 if k % 6 else third + 12 if third < 74 else third, l - 4, 1, -0.45, tone=3800)
            if k % 6 == 0: short(st, 'bassS', t + k * S16, b if b < 45 else b - 12, l + 1, 1, 0.1, tone=1500, cut=0.8)
    return st.out(ROOM)
V = f'{SAMPLES}/vcsl/'; g1 = lambda p: sorted(glob.glob(V + p))
def pulse():  # time. Mostly a soft push in the chest: a muffled drum and the lowest piano strings, a real clock far behind them, and wood in between
    st = Stage(LOOP); soft = g1('*bdrum_muted_ppp*') + g1('*bdrum_muted_pp_*'); wood = g1('*Slit*Lo*v1*') + g1('*Slit*Lo*v2*'); hand = g1('*HDrumL_HitMuted_v2*') + g1('*HDrumL_Hand*'); ticks = [0.72, 1.73, 2.73, 3.73, 4.74, 5.74, 6.74, 7.75, 8.75, 9.76, 10.75, 11.75]
    for q in range(24):
        t = q * B; i = q // 3; b = BARS[i][0]; a = (0, -4.5, -3)[q % 3] + rv(0.5)
        hit(st, soft[q % len(soft)], t, a + 1, 0.94 + 0.02 * (q % 3), 420, 0.006, 1.2, 0, 0.9, 0.16); piano(st, t, 26 if b in (38, 45, 34) else 24 if b in (36, 48) else 31, 40 + a * 1.5, B * 0.55, 1.0, 0.14, 330, 0.12)
        for h, l in ((0, -13), (0.5, -15.5)): hit(st, f'{SAMPLES}/clock/tick2.ogg', t + h * B, l + rv(0.8), 0.52 if h == 0 else 0.46, 1100, 0.004, 0.28, -0.3 if h else 0.3, 0.55, 0.5, start=ticks[(q * 2 + int(h * 2)) % 12] - 0.004)
        for h in (1, 2):
            if (q * 2 + h) % 5 != 3: hit(st, hand[(q + h) % len(hand)], t + h * TR, -12 + (h == 2) * 2 + rv(1.2), 0.8 + 0.03 * ((q + h) % 3), 600, 0.005, 0.5, 0.2 - 0.4 * (h == 1), 0.6, 0.35)
        if q % 3 == 2: hit(st, wood[q % len(wood)], t + 2 * TR, -13 + rv(1), 0.75, 700, 0.005, 0.6, -0.2, 0.5, 0.5)
    return st.out(ROOM)
def bass():
    st = Stage(LOOP)
    for i, (b, run, ch, hi, th) in enumerate(BARS):
        t = i * BAR; lo = b - 12 if b > 41 else b; long(st, 'bass', t, lo, BAR + 0.1, 0, 1, 0.3, 0.35, 0, 0.5, 0.8, 0.25, swell=[(0, -2), (0.4, 0), (1, -3)]); long(st, 'bass', t + 0.05, lo, BAR + 0.1, -4, 3, 0.4, 0.35, 0, 0.5, 0.6, 0.3, tone=900, alt=1); long(st, 'pedalQ', t, lo if lo >= 36 else lo + 12, BAR + 0.12, 0, 1, 0.3, 0.3, 0, 0.5, 0.7, 0.3); long(st, 'pedalL', t, lo - 12 if lo >= 36 else lo, BAR, -9, 1, 0.4, 0.3, 0, 0.5, 0.6, 0.3, tone=300)
    return st.out(ROOM)
def notes():  # single felt notes for the visitor to play, a second and a half each
    ms = (50, 53, 57, 60, 62, 65, 69, 72, 76, 81); st = Stage(len(ms) * 1.8, False)
    for k, m in enumerate(ms): piano(st, k * 1.8 + 0.01, m, 44 - (m > 70) * 3, 0.9, 0.9, 0.0, 2600, 0.16, False)
    return st.dry

# The ending. Time 0 is the frame the screen goes black. Beats count from 0.7 s. The circle closes two beats sooner than it was first written, so everything from there on (SOON) plays two beats before its number:
# the three knocks are written on beats 10, 11 and 12 and fall at 7.9, 8.8 and 9.7 s.
T0 = 0.7; SOON = [0]; at = lambda q: T0 + (q - SOON[0]) * B
def ending():
    SOON[0] = 0; st = Stage(50.2, False); P = lambda q, m, v, h, **k: piano(st, at(q), m, v + rv(1.5), h * B, k.get('dry', 1.5), k.get('wet', 0.6), k.get('tone', 2500), k.get('rel', 0.3))
    O = lambda q, m, h, l, p=0, a=0.5, sw=None: long(st, 'organQ', at(q), m, h * B, l, 1, a, 0.4, p, 1, 0.35, 0.8, swell=sw)
    S = lambda g, q, m, h, l, p=0, v=1, a=0.5, sw=None, **k: long(st, g, at(q), m, h * B, l, v, a, k.get('rel', 0.45), p, 1, 0.42, 0.7, swell=sw, skip=k.get('skip', 0.5 if g == 'violin' else 0), alt=k.get('alt', 0), tone=k.get('tone'))
    def run(q, five, w, v, shape=lambda k: 0, n=9, slow=0, octave=0, tone=2500):
        for k, j in enumerate(w[:n]): P(q + k / 3 + slow * k * k, five[j] + octave, v + ACC[k] * 0.8 + shape(k), 3 - k / 3 + 0.1, tone=tone)
    # under "I only went because you knocked"
    O(-0.75, 50, 3.8, -11, 0, 0.9); O(-0.6, 57, 3.7, -12, 0.3, 1.1); long(st, 'pedalQ', 0.0, 38, 3.2, -12, 1, 0.9, 0.5, 0, 0.6, 0.5, 0.5)
    run(0, BARS[0][1], WAVE, 32); P(0, 38, 30, 3.1)
    # the light comes to the other side: "You only knocked because I went"
    O(3, 46, 3.1, -11, -0.2); O(3, 53, 3.1, -11, 0.3); O(3, 62, 3.1, -12, 0); long(st, 'pedalQ', at(3), 46, 3 * B, -13, 1, 0.5, 0.4, 0, 0.6, 0.5, 0.5); run(3, BARS[2][1], WAVE2, 35); P(3, 34, 31, 3.1); P(4.0, 69, 36, 2); P(5.0, 69, 33, 1.6)
    # the circle closes: the run slows and thins
    O(6, 43, 1.5, -14, -0.2); O(6, 58, 1.6, -14, 0.2); long(st, 'pedalQ', at(6), 43, 1.5 * B, -14, 1, 0.5, 0.5, 0, 0.6, 0.5, 0.5); P(6, 43, 29, 2)
    for k, (q, m, v) in enumerate([(6.34, 50, 27), (6.68, 58, 28), (7.04, 62, 27), (7.45, 69, 25)]): P(q, m, v, 8 - q, rel=0.7)
    SOON[0] = 2
    # the knocks: only the breath of the organ on an open fifth, waiting
    O(8.9, 48, 4.9, -13, -0.2, 1.2, [(0, 0), (0.3, -3), (1, 2)]); O(9.0, 55, 4.9, -13, 0.25, 1.3, [(0, 0), (0.3, -3), (1, 2)])
    # it gathers out of the last of them
    for m, l, p in ((48, -14, 0.4), (55, -14, 0.3)): S('cello', 12.6, m, 3.3, l + 6, p, 1, 1.0, [(0, -12), (0.5, -4), (1, 4)])
    S('viola', 12.9, 60, 3.0, -8, 0.1, 1, 0.9, [(0, -12), (0.5, -4), (1, 4)]); P(13, 55, 22, 2, rel=0.5); P(13.34, 60, 24, 2, rel=0.5); P(13.67, 62, 27, 1.5, rel=0.4)
    # "That one was for you": C with the 4th held, leaning
    for m, p in ((48, -0.3), (60, 0.2), (65, -0.1)): O(13.9, m, 2.15, -7, p, 0.5, [(0, -7), (1, 1)])
    long(st, 'pedalQ', at(14), 36, 2.0 * B, -5, 1, 0.5, 0.25, 0, 0.6, 0.6, 0.4, swell=[(0, -5), (1, 0)]); S('violin', 14, 65, 1.1, -4, -0.4, 1, 0.5, [(0, -6), (1, 0)]); S('violin', 15, 64, 1.15, -2, -0.4, 1, 0.3); S('violin', 14, 67, 2.1, -6, -0.2, 2, 0.7, [(0, -8), (1, 2)], alt=1)
    for k, m in enumerate([48, 55, 60, 65, 67, 72]): P(14 + k / 3, m, 36 + 3.5 * k, 2.1 - k / 3, tone=3000)
    P(14, 36, 40, 2); P(14, 72, 40, 1); P(15, 72, 47, 1)
    # "Go and see what's out there": home at last, F with F under it
    FORM = [(29, [53, 60, 65, 67, 69], [53, 60, 65, 69], 81, [(0, 69), (1, 69), (2, 69)]),
            (28, [52, 60, 64, 67, 72], [52, 60, 64, 67], 79, [(0, 72), (2, 69)]),
            (26, [50, 57, 62, 65, 69], [50, 57, 62, 65], 81, [(0, 69), (1, 69), (2, 69)]),
            (34, [46, 58, 62, 65, 69], [46, 58, 62, 65], 86, [(0, 74), (2, 77)]),
            (33, [45, 60, 65, 67, 69], [45, 60, 65, 69], 84, [(0, 69), (1, 69), (2, 69)]),
            (34, [46, 58, 62, 67, 70], [46, 55, 58, 62], 79, [(0, 70), (2, 72)]),
            (36, [48, 55, 60, 65, 67], [48, 55, 60, 65], 77, [(0, 72), (2, 67)])]
    L = [-5.5, -2.5, 0.5, 2.5, 0, -3.5, -7]  # how full each bar is
    for i, (b, five, ch, hi, th) in enumerate(FORM):
        q = 16 + 3 * i; g = L[i]; sw = [(0, -2), (0.5, 0.5), (1, 0)]; v = 50 + g * 3.2
        run(q, five, [WAVE, WAVE3, WAVE2, WAVE3, WAVE, WAVE2, WAVE][i], v, tone=3600); P(q, b if b > 28 else b + 12, v + 4, 3, tone=2600); P(q, b + 12, v, 3, tone=2800)
        for a, m in th: P(q + a, m, v + 10, 1.3 if len(th) == 3 else 2, tone=4200); i in (1, 2, 3, 4) and P(q + a + 0.005, m + 12, v + 3, 1.3, tone=4600, wet=0.75)
        for k, m in enumerate(ch): O(q, m, 3.1, g - 1.5, [-0.4, 0.3, -0.15, 0.4][k], 0.3, sw)
        if i < 6: O(q, ch[3] + 12 if ch[3] + 12 < 84 else ch[3], 3.1, g - 6, 0.1, 0.5, sw)
        long(st, 'pedalQ', at(q), max(36, b + 12 if b < 36 else b), 3.05 * B, g, 1, 0.25, 0.35, 0, 0.6, 0.7, 0.35); long(st, 'pedalL', at(q), max(24, b), 3.0 * B, g - 9, 1, 0.5, 0.4, 0, 0.6, 0.6, 0.35, tone=500)
        if 0 < i < 5:  # the big stops, from behind, for four bars only
            for k, m in enumerate(ch): long(st, 'organL', at(q), m, 2.98 * B, g - 7.5 - (i == 1) * 3 - (i == 4) * 3, 1, 0.5 if i == 1 else 0.12, 0.3 if i == 4 else 0.14, [-0.4, 0.4, -0.2, 0.3][k], 1, 0.3, 0.8, swell=[(0, -8), (1, 0)] if i == 1 else [(0, 0), (1, -12)] if i == 4 else None)
        S('cello', q, ch[0] if ch[0] >= 48 or i > 3 else ch[0], 3.15, g + 1, 0.4, 1, 0.3, sw); S('cello', q + 0.05, ch[1], 3.15, g - 1, 0.35, 1, 0.35, sw, alt=1); S('viola', q + 0.03, ch[2], 3.2, g, 0.1, 1, 0.35, sw); S('violin', q + 0.03, ch[3], 3.2, g, -0.35, 1, 0.35, sw); S('bass', q, b if b >= 30 else b + 12, 3.1, g, 0.2, 1, 0.3, sw)
        for a, m in (th if len(th) == 2 else [(0, th[0][1])]): d = 3 if len(th) == 3 else 2 if a == 0 else 1; S('violin', q + a, m, d + 0.2, g + 1, -0.5, 2, 0.3, [(0, -3), (0.5, 0.5), (1, -1)], alt=1, tone=5000)
        if i in (1, 2, 3, 4): S('violin', q, hi, 3.2, g - 1, -0.45, 1, 0.5, [(0, -5), (0.6, 0), (1, -2)])
        if i in (2, 3):
            for k, m in enumerate(ch[1:]): long(st, 'horn', at(q), m, 3 * B, g - 7, 2, 0.35, 0.3, -0.3 + 0.1 * k, 1, 0.3, 0.9, swell=sw)
    # the last of it: the three knocks once more on the piano, slower each time, and home
    q = 37; d = [0, 1.12, 2.34, 3.95]
    O(q, 53, 9.6, -9, -0.2, 0.5, [(0, 0), (0.5, -2), (1, -12)]); O(q, 60, 9.6, -10, 0.3, 0.6, [(0, 0), (0.5, -2), (1, -12)]); S('cello', q, 53, 5.5, -7, 0.35, 1, 0.5, [(0, 0), (1, -14)]); S('viola', q, 60, 5.5, -8, 0.1, 1, 0.5, [(0, 0), (1, -14)]); S('violin', q, 65, 4.6, -8, -0.3, 1, 0.5, [(0, 0), (1, -14)]); long(st, 'pedalQ', at(q), 41, 8.5 * B, -7, 1, 0.3, 0.9, 0, 0.6, 0.7, 0.4, swell=[(0, 0), (1, -10)])
    P(q, 41, 38, 3.9, rel=0.8); P(q + 0.36, 48, 28, 3.6, rel=0.8); P(q + 0.72, 53, 29, 3.3, rel=0.8)
    for k in range(3): P(q + d[k], 69, 37 - 3 * k, 1.4 if k < 2 else 1.7, rel=0.5)
    e = q + d[3]; P(e, 29, 23, 9, rel=1.2, dry=0.6, wet=0.3); P(e + 0.02, 41, 24, 9, rel=1.2, dry=0.6, wet=0.3); P(e + 0.05, 48, 20, 9, rel=1.2, dry=0.6, wet=0.3); P(e + 0.08, 57, 20, 9, rel=1.2, dry=0.6, wet=0.3); P(e + 0.11, 65, 29, 9, rel=1.2, dry=0.9, wet=0.4)
    y = st.out(CHURCH); n = int(3.5 * SR); y[-n:] *= (np.cos(np.linspace(0, np.pi, n)) * 0.5 + 0.5)[:, None]; return y

EQ = {'pianoA': (45, None), 'pianoB': (40, None), 'pianoC': (35, None), 'organLow': (38, 7000), 'strings': (60, 9000), 'high': (220, 9000), 'ost': (45, 7000), 'pulse': (28, 2600), 'bass': (26, 2500), 'notes': (60, None), 'ending': (25, None)}
SEED = dict(pianoA=100, pianoB=101, pianoC=102, organLow=103, strings=105, high=106, ost=107, pulse=108, bass=109, notes=111, ending=112)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name in ONLY or EQ:
        rng.bit_generator.state = np.random.default_rng(SEED[name]).bit_generator.state; y = globals()[name](); hp, lp = EQ[name]; n = len(y); k = int(0.5 * SR) if name not in ('notes', 'ending') else 0
        z = np.concatenate([y[-n:], y, y]) if k else y; z = sosfilt(butter(2, hp, 'hp', fs=SR, output='sos'), z, axis=0); z = sosfilt(butter(1, lp, 'lp', fs=SR, output='sos'), z, axis=0) if lp else z; y = z[n:2 * n] if k else z
        pk = np.abs(y).max(); print(name, f'{n / SR:.2f}s peak {20 * np.log10(pk):.1f} dB'); sf.write(f'{OUT}/{name}.wav', y / pk * 0.84, SR, subtype='FLOAT')
