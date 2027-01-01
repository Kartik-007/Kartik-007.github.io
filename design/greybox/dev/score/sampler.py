# A small sampler: real recorded notes in, a hall around them, stereo sound out. Everything is laid on a circle, so a loop has no seam.
import json, os, sys, numpy as np, soundfile as sf
from functools import lru_cache
from scipy.ndimage import map_coordinates
from scipy.signal import butter, sosfilt, sosfiltfilt, resample_poly
SR = 44100
rng = np.random.default_rng(11)
db = lambda v: 10 ** (v / 20)
INDEX = {}
def load_index(samples):
    for x in json.load(open(os.path.join(samples, 'index.json'))): INDEX.setdefault(x['g'], []).append(x)
    for g, k in (('organL', 0), ('pedalL', 0)):  # both sound an octave under the key: 16 foot pipes (and some 32) are drawn
        for x in INDEX[g]: x['m'] = x['nom'] + k
    for g, L in INDEX.items():
        if g == 'piano': continue
        L[:] = [x for x in L if x['own'] > 0.55 and (not g.endswith('S') or abs(x['cents']) < 20)] # a few strokes are more scrape than note
        for x in L: x['rms'] = x['sus'] if x['sus'] is not None and not g.endswith('S') else x['rms']
        for v in {x['v'] for x in L}:
            M = np.median([x['rms'] for x in L if x['v'] == v])
            for x in L:
                if x['v'] == v: x['fix'] = -0.9 * (x['rms'] - M) - M - 20  # even from note to note, as a player would be

@lru_cache(4000)
def raw(f):
    x, r = sf.read(f, dtype='float32'); x = x if x.ndim > 1 else np.stack([x, x], 1)
    if r != SR: g = np.gcd(r, SR); x = resample_poly(x, SR // g, r // g, axis=0).astype('float32')
    return x, r
@lru_cache(3000)
def pitched(f, ratio, start):
    x, r = raw(f); x = x[int(start * SR / r):]
    if abs(ratio - 1) < 1e-5: return x
    n = int(len(x) / ratio) - 4; p = np.arange(n) * ratio
    return np.stack([map_coordinates(x[:, c], [p], order=3, mode='nearest') for c in (0, 1)], 1).astype('float32')
def pick(g, m, v, alt=0):
    """The nearest recorded note. alt > 0 takes the next best instead, so that a repeated note is never the same recording twice."""
    L = [x for x in INDEX[g] if x['v'] == v] or INDEX[g]; L = sorted(L, key=lambda x: (abs(x['m'] - m - 0.1), x['f'])); near = [x for x in L if abs(x['m'] - m) <= abs(L[0]['m'] - m) + 2.1] or L[:1]; return near[alt % len(near)]

class Stage:
    """A stretch of time, in seconds. loop: what runs over the end comes back in at the start."""
    def __init__(self, length, loop=True): self.n = int(round(length * SR)); self.loop = loop; self.dry = np.zeros((self.n, 2)); self.wet = np.zeros((self.n, 2))
    def put(self, y, t, dry=1.0, wet=0.3):
        i = int(round(t * SR))
        if self.loop:
            i %= self.n
            while len(y): k = min(len(y), self.n - i); self.dry[i:i + k] += y[:k] * dry; self.wet[i:i + k] += y[:k] * wet; y = y[k:]; i = 0
        else:
            if i < 0: y = y[-i:]; i = 0
            k = min(len(y), self.n - i)
            if k > 0: self.dry[i:i + k] += y[:k] * dry; self.wet[i:i + k] += y[:k] * wet
    def out(self, ir):
        n = self.n if self.loop else self.n + len(ir); H = np.zeros((n, 2))
        for a in range(0, len(ir), n): q = ir[a:a + n]; H[:len(q)] += q
        return self.dry + np.fft.irfft(np.fft.rfft(self.wet, n, axis=0) * np.fft.rfft(H, n, axis=0), n, axis=0)[:self.n]

def hall(t60=(5.2, 4.6, 3.4, 1.7, 0.9), pre=0.022, seed=3, bloom=0.05, secs=7.0):
    """A big stone room: dense noise that dies faster the higher it is, a soft swell in, and a handful of first reflections off far walls."""
    r = np.random.default_rng(seed); n = int(secs * SR); t = np.arange(n) / SR; out = np.zeros((n, 2)); edges = (250, 1000, 3000, 7000)
    for c in (0, 1):
        x = r.standard_normal(n); lo = None
        for k, T in enumerate(t60):
            band = x if k == 0 else sosfilt(butter(2, edges[k - 1], 'hp', fs=SR, output='sos'), x)
            if k < 4: band = sosfilt(butter(2, edges[k], 'lp', fs=SR, output='sos'), band)
            out[:, c] += band * 10 ** (-3 * t / T) * (1.15, 1, 0.72, 0.4, 0.2)[k]
        out[:, c] *= (1 - np.exp(-t / bloom)) ** 1.2
        for d in np.sort(r.uniform(0.018, 0.11, 14)): i = int(d * SR); out[i:i + 60, c] += r.standard_normal(60) * np.hanning(60) * 2.2 * np.exp(-d / 0.06)
    out = np.concatenate([np.zeros((int(pre * SR), 2)), out])[:n]; out *= np.minimum(1, (n - np.arange(n)) / (0.8 * SR))[:, None]
    return out / np.sqrt((out ** 2).sum(0).mean())

def shape(n, attack, hold, release):
    e = np.ones(n); a = int(attack * SR)
    if a > 1: a = min(a, n); e[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    h = int(hold * SR)
    if h < n: e[h:] *= np.exp(-np.arange(n - h) / (release * SR))
    return e[:, None]
def pan(y, p, width=1.0):
    m = y.mean(1); s = (y[:, 0] - y[:, 1]) / 2 * width; a = (p + 1) * np.pi / 4; return np.stack([m * np.cos(a) * 1.414 + s, m * np.sin(a) * 1.414 - s], 1)
def soften(y, lp, order=1): return sosfilt(butter(order, lp, 'lp', fs=SR, output='sos'), y, axis=0)

def piano(st, t, m, vel, hold, dry=0.9, wet=0.35, tone=None, rel=0.22, late=True):
    """vel 1 to 127. tone: felt between hammer and string, as a low pass in Hz."""
    vel = float(np.clip(vel, 4, 124)); v = int(np.clip(2 * round((vel / 8 - 1) / 2) + 1, 1, 15)); x = pick('piano', m, v); ratio = 2 ** ((m - x['m'] - x['cents'] / 100 * 0.6) / 12)
    y = pitched(x['f'], round(ratio, 6), max(0, x['on'] - 40)); n = min(len(y), int((hold + rel * 7) * SR)); y = y[:n] * shape(n, 0.001, hold, rel) * db((vel - v * 8) * 0.28)
    if tone: y = soften(y, tone * (0.75 + 0.5 * vel / 64), 1); y = soften(y, tone * 2.2, 1)
    y = y * np.minimum(1, (n - np.arange(n)) / 800)[:, None]; st.put(y, t + (rng.normal(0, 0.006) if late else 0), dry, wet)

def long(st, g, t, m, hold, level=0.0, v=1, attack=0.25, rel=0.3, p=0.0, width=1.0, dry=0.6, wet=0.5, alt=0, tone=None, swell=None, skip=0.0, loose=0.03, cents=0.0):
    """A held note: bowed or blown. swell: list of (share of the note, dB)."""
    x = pick(g, m, v, alt); ratio = 2 ** ((m - x['m'] - x['cents'] / 100 + cents / 100) / 12); y = pitched(x['f'], round(ratio, 6), max(0, x['on'] - 60) + int(skip * x['r'])); need = int((hold + rel * 7) * SR)
    live = int(max(1.5, x['dur'] / ratio - skip - 0.5) * SR); y = y[:live]
    while len(y) < need:  # longer than the recording: cross over into its own middle
        k = int(1.2 * SR); k = min(k, len(y) // 3); mid = pitched(x['f'], round(ratio, 6), max(0, x['on'] - 60) + int(skip * x['r']))[int(live * 0.3):live]; w = np.linspace(0, 1, k)[:, None]; y = np.concatenate([y[:-k], y[-k:] * np.cos(w * np.pi / 2) + mid[:k] * np.sin(w * np.pi / 2), mid[k:]])
    y = y[:need] * shape(need, attack, hold, rel) * db(x['fix'] + level)
    if swell: a, b = zip(*swell); y = y * db(np.interp(np.arange(need) / (hold * SR), a, b))[:, None]
    if tone: y = soften(y, tone)
    st.put(pan(y * np.minimum(1, (need - np.arange(need)) / 800)[:, None], p, width), t + rng.normal(0, loose), dry, wet)
_turn = {}
def short(st, g, t, m, level=0.0, v=1, p=0.0, dry=0.5, wet=0.4, tone=None, loose=0.007, cut=0.5):
    """A short bow stroke. It takes turns between recordings and their neighbours."""
    k = _turn[g] = _turn.get(g, int(rng.integers(9))) + 1; L = sorted([x for x in INDEX[g] if x['v'] == v] or INDEX[g], key=lambda x: (abs(x['m'] - m), x['f']))[:5]; x = L[k % len(L)]; ratio = 2 ** ((m - x['m'] - x['cents'] / 100) / 12)
    y = pitched(x['f'], round(ratio, 6), max(0, x['on'] - 200)); n = min(len(y), int(cut * SR)); y = y[:n] * db(x['fix'] + level + rng.normal(0, 0.7)) * np.minimum(1, (n - np.arange(n)) / (0.12 * SR))[:, None]
    if tone: y = soften(y, tone)
    st.put(pan(y, p, 0.8), t + rng.normal(0, loose), dry, wet)
def hit(st, f, t, level=0.0, ratio=1.0, tone=None, attack=0.0, cut=2.0, p=0.0, dry=0.6, wet=0.3, start=None):
    """A struck thing: drum, wood, clock. attack > 0 rounds the front of it off."""
    x, r = raw(f); on = int(np.argmax(np.abs(x).max(1) > np.abs(x).max() * 0.04)) if start is None else int(start * SR); y = pitched(f, round(ratio, 6), max(0, int((on - 60) * r / SR))); n = min(len(y), int(cut * SR)); y = y[:n] * np.minimum(1, (n - np.arange(n)) / (0.25 * n))[:, None]
    if attack: y = y * np.minimum(1, np.arange(n) / (attack * SR))[:, None]
    if tone: y = soften(y, tone, 2)
    st.put(pan(y / (np.abs(y).max() + 1e-9) * 0.5 * db(level), p), t, dry, wet)
