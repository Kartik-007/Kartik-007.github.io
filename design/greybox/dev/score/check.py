# What can be measured without ears: python check.py PARTS_DIR MIX_DIR
import sys, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly
P, M = sys.argv[1:3]; BAR = 2.7; rd = lambda f: sf.read(f); N = 'C C# D D# E F F# G G# A A# B'.split()
OK = [{2,9,4,5}, {0,9,5,7}, {10,5,9,2}, {7,2,9,10}, {9,5,2,4}, {10,5,0,2,9}, {0,7,5,2}, {0,7,4,2}]; MEL = [set(), set(), {7}, {0}, {7}, {3} - {3}, set(), set()]
print('-- notes: share of energy (110 to 2100 Hz) outside the chord of each bar, with the loudest stranger'); 
for n in ('pianoA','pianoB','pianoC','organLow','strings','high','ost','bass'):
    x, r = rd(f'{P}/{n}.wav'); x = x.mean(1); o = []
    for i in range(8):
        s = x[int((i * BAR + .5) * r):int(((i + 1) * BAR - .1) * r)]; X = abs(np.fft.rfft(s * np.hanning(len(s)), 2 ** 18)) ** 2; F = np.fft.rfftfreq(2 ** 18, 1 / r); k = (F > (110 if n != 'bass' else 30)) & (F < 2100); m = np.round(69 + 12 * np.log2(F[k] / 440)).astype(int) % 12; c = np.bincount(m, X[k], 12); c /= c.sum(); bad = [j for j in range(12) if j not in OK[i] | MEL[i]]; w = max(bad, key=lambda j: c[j]); o.append(f'{sum(c[j] for j in bad) * 100:.0f}%{N[w]}')
    print(f'{n:10}', *o)
print('-- seams: jump from the last sample to the first, against the usual step')
for n in ('pianoB','organLow','strings','pulse'):
    x, r = rd(f'{P}/{n}.wav'); d = np.abs(np.diff(x[:, 0])); print(f'{n:10} {abs(x[0, 0] - x[-1, 0]):.5f} usual {np.percentile(d, 95):.5f}')
def att(x, r, lo=None):
    if lo: x = sosfilt(butter(2, lo, 'hp', fs=r, output='sos'), x)
    e = np.sqrt(np.convolve(x ** 2, np.ones(r // 1000) / (r // 1000), 'same')); k = int(np.argmax(e)); a = k
    while a > 0 and e[a] > e[k] * .1: a -= 1
    return (k - a) / r * 1000
x, r = rd(f'{P}/pulse.wav'); x = x.mean(1); hp = sosfilt(butter(4, 2000, 'hp', fs=r, output='sos'), x); A = [att(x[int(q * .9 * r) - r // 50:int(q * .9 * r) + r // 5], r) for q in range(1, 20)]
print(f'-- pulse: attack 10 to 100% {np.median(A):.1f} ms, energy above 2 kHz {10 * np.log10((hp ** 2).mean() / (x ** 2).mean()):.1f} dB')
def lev(x, r, w=.4):
    from pyloudnorm import Meter
    y = x; 
    for f in Meter(r)._filters.values(): y = np.column_stack([f.apply_filter(y[:, c]) for c in (0, 1)])
    k = int(w * r); return np.array([-.691 + 10 * np.log10((y[i:i + k] ** 2).mean(0).sum() + 1e-12) for i in range(0, len(y) - k, int(.1 * r))])
def tick(x, r): y = np.abs(sosfilt(butter(4, (2000, 6000), 'bp', fs=r, output='sos'), x.mean(1))); h = r // 200; return y[:len(y) // h * h].reshape(-1, h).max(1)
print('-- letting go: the clock goes straight through where the piece takes over from the flight (seconds between ticks, all 0.45)'); x, r = rd(f'{M}/3-black-hole.wav'); z = tick(x[20 * r:30 * r], r); k = [i for i in range(36, len(z) - 36) if z[i] == z[i - 35:i + 36].max()]; print(*[f'{v / 200:.2f}' for v in np.diff(k)])
print('-- knocks at the end against the music under them'); a, r = rd(f'{M}/x-ending-knocks.wav'); b, _ = rd(f'{M}/x-ending-music.wav'); la, lb = lev(a, r), lev(b, r)
for k in (9.7, 10.6, 11.5): i = int(k * 10); print(f'{k} s: knock {la[i - 1:i + 2].max():.0f}, music {lb[i - 2:i + 4].max():.0f}', end='  ')
print('\n   music every half second', *[f'{v:.0f}' for v in lb[:500:5]])
for f in ('1-room-to-space', '2-years', '3-black-hole', '3b-black-hole-waiting', '3c-black-hole-held', '3d-black-hole-early', '4-ending', 'x-ship-full'): x, r = rd(f'{M}/{f}.wav'); pk = np.abs(resample_poly(x, 4, 1, axis=0)).max(); mono = lev(np.repeat(x.mean(1, keepdims=True), 2, 1), r); st = lev(x, r); sm = sosfilt(butter(2, 180, 'hp', fs=r, output='sos'), x, axis=0); print(f'{f:22} true peak {20 * np.log10(pk):.1f} dB, samples in the soft knee {100 * (np.abs(x) > .7).mean():.3f}%, in mono {np.median(mono - st):.1f} dB, small speaker {np.median(lev(sm, r) - st):.1f} dB')
