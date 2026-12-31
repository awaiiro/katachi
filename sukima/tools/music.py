# the sound of the film of the layers: a short pop tune of our own, written and synthesised here, on the film's clock. Files only, nothing goes to the speakers.
# uv run --with numpy --with scipy python tools/music.py OUT   -> OUT-light.wav (mallets, snaps), OUT-full.wav (four on the floor, pad that ducks, the hook on an electric piano)
import re, subprocess, sys, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile
out = sys.argv[1]; SR = 48000; src = open('src/film.js').read()
T = {k: float(v) for k, v in re.findall(r'\b(\w+): \[?([\d.]+)', re.search(r'const T = \{(.*?)\}', src, re.S)[1])}; END = T['end']; M = int(END * SR)
# five bars from the moment the flowers go up to the moment the iron lands: 121.8 a minute. Bars -2 .. 7; the build starts on bar 2, the dark is the last beat of bar 4, the film ends where bar 8 would start
BAR = (T['land'] - T['open']) / 5; S16 = BAR / 16; at = lambda bar, step=0: T['open'] + bar * BAR + step * S16
A = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}; N = lambda s: A[s[0]] + ('#' in s) + 12 * (int(s[-1]) + 1); hz = lambda s: 440 * 2 ** ((N(s) - 69) / 12)
rng = np.random.default_rng(7); tt = lambda d: np.arange(int(d * SR)) / SR; st = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1)); filt = lambda y, lo, hi: sosfilt(butter(2, [lo, hi] if lo and hi else (lo or hi), 'band' if lo and hi else 'high' if lo else 'low', fs=SR, output='sos'), y, axis=0)
def put(bus, t, y, g=1.0, pan=0.0):
    i = round(t * SR); y = y[:max(0, M - i)]; l, r = np.cos((pan + 1) * np.pi / 4) * 1.414, np.sin((pan + 1) * np.pi / 4) * 1.414
    if i >= 0 and len(y): bus[i:i + len(y)] += g * (np.stack([y * l, y * r], 1) if y.ndim == 1 else y * [l, r])
# the instruments
def mallet(f, d, v=1): t = tt(d + .5); return np.minimum(1, t / .002) * (np.sin(2 * np.pi * f * t) * np.exp(-t * 5.5) + .40 * v * np.sin(2 * np.pi * 3.93 * f * t) * np.exp(-t * 24) + .13 * v * np.sin(2 * np.pi * 9.1 * f * t) * np.exp(-t * 70) + .20 * np.sin(4 * np.pi * f * t) * np.exp(-t * 9))
def pluck(f, d, v=1, dec=4.5):
    t = tt(d + .3); y = np.zeros((len(t), 2))
    for c, det in ((0, 1.0025), (1, .9975)):
        for k in range(1, 15):
            if f * k < 14000: y[:, c] += np.sin(2 * np.pi * f * det * k * t + k * (.7 + c)) / k ** 1.15 * np.exp(-t * (dec + (2.6 - 1.2 * v) * k))
    return y * np.minimum(1, t / .0025)[:, None] * np.clip((d + .15 - t) / .15, 0, 1)[:, None]
def bass(f, d): t = tt(d + .06); y = np.sin(2 * np.pi * f * t) + .42 * np.sin(4 * np.pi * f * t) * np.exp(-t * 5) + .16 * np.sin(6 * np.pi * f * t) * np.exp(-t * 9); return np.tanh(1.3 * y) * np.minimum(1, t / .005) * (.72 + .28 * np.exp(-t * 8)) * np.clip((d + .05 - t) / .05, 0, 1)
def kick(p=1): t = tt(.42); return np.sin(2 * np.pi * (47 * t + 120 / 36 * (1 - np.exp(-t * 36)))) * np.exp(-t * (11 - 3.5 * p)) * np.minimum(1, t / .001) * np.clip((.42 - t) / .05, 0, 1) + .10 * filt(rng.standard_normal(len(t)), 1500, 6000) * np.exp(-t * 260)
def clap(lo=900, hi=3800, dec=20): t = tt(.30); e = sum(np.where(t >= o, np.exp(-(t - o) * 210), 0) for o in (0, .010, .021)) * .7 + np.where(t >= .030, np.exp(-(t - .030) * dec), 0); return filt(rng.standard_normal(len(t)), lo, hi) * e
def hat(dec=75, lo=7500): t = tt(min(.6, 6 / dec)); return filt(rng.standard_normal(len(t)), lo, None) * np.exp(-t * dec) * np.minimum(1, t / .0008)
def pad(names, d):
    t = tt(d + .25); y = np.zeros((len(t), 2))
    for n in names:
        for c in (0, 1):
            for det in (-.004, .0012, .0052):
                f = hz(n) * (1 + det * (1 if c else -1)); y[:, c] += sum(np.sin(2 * np.pi * f * k * t + k * k * det * 900 + c) / k ** 1.35 for k in range(1, 10) if f * k < 6000)
    return y * (np.minimum(1, t / .05) * np.clip((d + .2 - t) / .2, 0, 1))[:, None] / len(names)
# the tune: two answers of two bars, three and three and two
HOOK = {'a': [(0, 'E5', 3), (3, 'C#5', 3), (6, 'B4', 3), (10, 'A4', 2), (12, 'B4', 2), (14, 'C#5', 2)], 'b': [(0, 'B4', 3), (3, 'G#4', 3), (6, 'E4', 4), (12, 'F#4', 2), (14, 'G#4', 2)], 'c': [(0, 'E5', 3), (3, 'F#5', 3), (6, 'E5', 2), (8, 'C#5', 3), (12, 'B4', 2), (14, 'G#4', 2)]}
CH = {'D': ['D4', 'F#4', 'A4', 'C#5'], 'E': ['E4', 'G#4', 'B4'], 'C#m': ['C#4', 'E4', 'G#4', 'B4'], 'F#m': ['F#4', 'A4', 'C#5', 'E5'], 'A': ['A3', 'C#4', 'E4', 'B4', 'C#5'], 'Bm': ['B3', 'D4', 'F#4', 'A4']}; ROOT = {'D': 'D2', 'E': 'E2', 'C#m': 'C#2', 'F#m': 'F#2', 'A': 'A1', 'Bm': 'B1'}
SONG = {-2: [('D', 16)], -1: [('E', 16)], 0: [('D', 16)], 1: [('E', 16)], 2: [('C#m', 16)], 3: [('F#m', 16)], 4: [('Bm', 8), ('E', 4)], 5: [('D', 8), ('E', 8)], 6: [('F#m', 8), ('E', 8)], 7: [('A', 16)]}
WAVE = ['A3', 'C#4', 'D4', 'F#4', 'A4', 'C#5', 'E5']; PETALS = [(4, 'G#4'), (6, 'B4'), (8, 'E5'), (10, 'B4'), (11, 'C#5'), (12, 'E5'), (13, 'G#5'), (14, 'E5'), (15, 'G#5')]; HOME = [(5, 'C#5'), (6, 'B4'), (7, 'A4'), (8, 'F#4'), (9, 'E4'), (10, 'D4'), (11, 'B3')]   # up with the wave; closer and closer with the petals; down as everything flies back
def tune():   # (time, name, length, strength)
    r = [(at(-3, s), n, l * S16, .7) for s, n, l in ((12, 'B4', 2), (14, 'C#5', 2)) if at(-3, s) > 0]
    for bar, p, v in ((-2, 'a', .75), (-1, 'b', .8), (1, 'b', .9), (3, 'c', .8), (5, 'a', 1), (6, 'c', 1)): r += [(at(bar, s), n, l * S16, v * (1 if s in (0, 3, 6) else .86)) for s, n, l in HOOK[p]]
    r += [(at(0), 'E5', 3 * S16, .95)] + [(at(0, 4 + i), n, 2 * S16, .7 + .04 * i) for i, n in enumerate(WAVE)] + [(at(2, s), n, 2 * S16, .6 + .02 * s) for s, n in PETALS] + [(at(4, s), n, 1.5 * S16, .8 - .03 * (s - 5)) for s, n in HOME]
    return r + [(at(4), 'F#5', 3 * S16, .85), (at(4, 3), 'E5', 2 * S16, .8), (at(7), 'A5', 1.4, 1), (at(7), 'E5', 1.4, .7)]
def tine(m, d, v):   # an electric piano: a bar that a soft hammer sets ringing, and a pickup that growls when it is hit hard
    f = 440 * 2 ** ((m - 69) / 12); t = tt(d + .35); y = np.zeros((len(t), 2)); hi = np.clip(1.25 - f / 1100, .12, 1)
    for c, cent in ((0, -1.6), (1, 1.6)):
        g = 2 * np.pi * f * 2 ** (cent / 1200) * t; bark = (.35 + 2.1 * v ** 2.4) * hi * np.exp(-t * 3.4) + .16
        y[:, c] = np.sin(g + bark * np.sin(g)) * (.5 * np.exp(-t * 2.4) + .5 * np.exp(-t * .7)) + .34 * np.sin(g + .85 * v * hi * np.exp(-t * 17) * np.sin(14 * g)) * np.exp(-t * 2.2) + .05 * v * np.sin(7.02 * g) * np.exp(-t * 26)
    return y * (v ** 1.2) * np.minimum(1, t / .0016)[:, None] * np.where(t < d, 1, np.exp(-(t - d) * 30))[:, None]
def keys(ns):
    y = np.zeros((M, 2)); [put(y, t, tine(N(n) + o, l * 1.1, min(1, v * (1 if o == 0 else .85))), 1 if o == 0 else .8) for t, n, l, v in ns for o in (0, -12)]
    trem = .15 * np.sin(2 * np.pi * 2 / (4 * S16) * np.arange(M) / SR); return y * np.stack([1 + trem, 1 - trem], 1)   # from side to side, twice a beat
time = np.arange(M) / SR; irt = tt(1.5); ir = filt(rng.standard_normal((len(irt), 2)) * np.exp(-irt * 5.2)[:, None] * st(0, .008, irt)[:, None], 300, 6500); ir /= np.sqrt((ir ** 2).sum(0)); room = lambda y: np.stack([fftconvolve(y[:, c], ir[:, c])[:M] for c in (0, 1)], 1)
def echo(y, g=.26):   # a dotted eighth, from side to side
    k = round(3 * S16 * SR); z = np.zeros_like(y); s = y[:, ::-1]
    for i in range(1, 4): z[k * i:] += g ** i * (s if i % 2 else y)[:M - k * i]
    return z
def song(full):
    drums, low, chords, lead, air = (np.zeros((M, 2)) for _ in range(5)); kicks = []
    def K(b, s, v=1): kicks.append(at(b, s)); put(drums, at(b, s), kick(1 if full else .3), (1.0 if full else .80) * v)
    C = (lambda b, s, v=1: put(drums, at(b, s), clap(), .85 * v)) if full else (lambda b, s, v=1: put(drums, at(b, s), clap(1700, 6000, 34), .75 * v, .12)); H = lambda b, s, v=1, o=False: put(drums, at(b, s), hat(13 if o else 80), .20 * v * (.6 if o else 1), -.25 if s % 4 else .2)
    for b in (0, 1, 3, 5, 6):
        big = b >= 5
        for s in ((0, 4, 8, 12) if full else (0, 6, 10) if b != 3 else (0, 8)): K(b, s, 1 if s == 0 else .88)
        for s in (4, 12): C(b, s)
        for s in range(0, 16, 1 if big or full else 2): H(b, s, (.55, .28, .8, .32)[s % 4] * (1 if big else .8))
        if full: [H(b, s, .9, True) for s in (2, 6, 10, 14)]
    K(2, 0, .9); [H(2, s, .55 + .02 * s) for s in (4, 6, 8, 10, 11, 12, 13, 14, 15)]                     # the petals: the hats go with them
    if full: K(2, 8, .7)
    K(4, 0, .9); K(4, 4, .9); K(4, 8, .9); [C(4, s, .25 + .055 * s) for s in (0, 2, 4, 6, 8, 9, 10, 11)]    # gathering, then one beat of nothing
    C(6, 14, .6); C(6, 15, .75); K(7, 0, 1.1); C(7, 0, 1.0)
    for b, t0 in ((0, .5), (5, 1), (7, .9)): t = tt(1.9); put(drums, at(b), np.stack([filt(rng.standard_normal(len(t)), 3500, 12000) for _ in (0, 1)], 1) * (np.exp(-t * 2.8) * np.clip((1.9 - t) / .4, 0, 1))[:, None], .16 * t0)
    t = tt(.9); put(low, at(5), np.sin(2 * np.pi * (41 * t + 1.2 * (1 - np.exp(-t * 9)))) * np.exp(-t * 4.5), .55)   # the weight of the iron
    r = tt(at(4, 12) - at(3, 8)); u = r / r[-1]; n = rng.standard_normal(len(r)); put(air, at(3, 8), sum(filt(n, lo, lo * 2) * np.exp(-((u - c) / .22) ** 2) for lo, c in ((500, .15), (1000, .4), (2000, .65), (4000, .9))) * u ** 1.6, .22)
    for b, cs in SONG.items():
        s0 = 0
        for name, l in cs:
            f = hz(ROOT[name])
            if b in (0, 1, 3, 5, 6): [put(low, at(b, s0 + s), bass(f * o, d * S16 * .92), .50 * v) for s, d, o, v in (((0, 2, 1, 1), (2, 2, 1, .85), (4, 2, 1, 1), (6, 2, 2, .8)) if full else ((0, 3, 1, 1), (3, 3, 1, .9), (6, 2, 2, .75))) * (l // 8) for s in [s]] if l == 8 else [put(low, at(b, s0 + k + s), bass(f * o, d * S16 * .92), .50 * v) for k in (0, 8) for s, d, o, v in (((0, 2, 1, 1), (2, 2, 1, .85), (4, 2, 1, 1), (6, 2, 2, .8)) if full else ((0, 3, 1, 1), (3, 3, 1, .9), (6, 2, 2, .75)))]
            elif b in (2, 4): put(low, at(b, s0), bass(f, l * S16 * .95), .42)
            elif b == 7: put(low, at(b), (lambda y: y * np.exp(-np.arange(len(y)) / SR * 2.4))(bass(f, 1.9)), .60)
            hits = {-2: (0, 6), -1: (0, 6, 12), 2: (0,), 4: (0,), 7: (0,)}.get(b, (0, 3, 6)); hits = [h for k in range(0, l, 8) for h in ((k + x) for x in hits)] if b in (0, 1, 3, 5, 6) else hits
            for h in hits:
                for i, n_ in enumerate(CH[name]): put(chords, at(b, s0 + h) + .004 * i, pluck(hz(n_), 1.9 if b == 7 else 2.6 * S16 if b not in (2, 4) else 6 * S16, .55 if b < 0 else .9, .8 if b == 7 else 4.5), .17 * (1 if h % 8 == 0 else .8), (-.5, .5, -.2, .25, 0)[i])
            if full and b >= 0: put(chords, at(b, s0), pad(CH[name] + [CH[name][0][:-1] + '3'], l * S16 if b < 7 else 1.5) * (1 if b < 7 else np.exp(-tt(1.75)[:, None] * 1.4)), .30 if b != 2 else .2)
            s0 += l
    ns = tune(); [put(lead, t0, mallet(hz(n_), l + .1, v), (.28 if full else .48) * v, .05) for t0, n_, l, v in ns]
    if full: lead += .1679 * keys(ns)
    duck = np.ones(M)
    if full:
        for k in kicks: i = int(k * SR); d = tt(.40); duck[i:i + len(d)] = np.minimum(duck[i:i + len(d)], (1 - .72 * (1 - st(.03, .34, d)) * np.minimum(1, d / .004))[:M - i])
    chords *= .78 if full else 1; low *= 1 if full else .76
    music = (chords + .55 * echo(chords, .2)) * duck[:, None] + lead + .8 * echo(lead); low = low * (duck[:, None] if full else 1)
    k = st(.2, at(0) - .05, time)[:, None]; music = np.where(time[:, None] < at(0), filt(music, None, 520) * (1 - k) * 1.6 + music * k, music)                    # through a wall in the gust, opening until the flowers go up
    c = lambda v: f'{db(cut(v, at(5), at(7))):.0f}'; print('  parts under the landing, dB: drums', c(drums), 'bass', c(low), 'chords', c(chords * duck[:, None]), 'hook', c(lead))
    y = drums * (.95 if full else .85) + low + music + air; y = y + .55 * filt(y, 2600, None)   # brighter
    y = y + .16 * room(music + .35 * drums)
    y *= (1 - st(at(4, 12) - .01, at(4, 12) + .09, time) * (time < at(5) - .002))[:, None]; return y * (1 - st(END - .45, END - .01, time))[:, None]
def loud(y):
    wavfile.write(out + '-t.wav', SR, y.astype(np.float32)); s = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', out + '-t.wav', '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr.split('Summary')[-1]; return float(re.search(r'I:\s+(-?[\d.]+)', s)[1]), float(re.search(r'Peak:\s+(-?[\d.]+)', s)[1])
db = lambda v: 20 * np.log10(np.sqrt((v ** 2).mean()) + 1e-9); cut = lambda y, p, q: y[int(p * SR):int(q * SR)]
for name, full in (('light', False), ('full', True)):
    y = song(full); y = filt(y, 28, None); g = 10 ** ((-16 - loud(y)[0]) / 20); k = int(.004 * SR)
    for _ in range(5):
        z = y * g; need = np.minimum(1, 10 ** (-2.4 / 20) / np.maximum(np.abs(z).max(1), 1e-9)); m = np.minimum.reduce([np.roll(need, s) for s in range(-k, k + 1, 8)]); h = np.hanning(2 * k + 1); m = np.minimum(1, fftconvolve(np.pad(m, k, mode='edge'), h / h.sum(), 'valid')); z = z * m[:, None]; i, p = loud(z); g *= 10 ** ((-16 - i) / 20)
    wavfile.write(f'{out}-{name}.wav', SR, z.astype(np.float32)); print(f'{name}: {60 / (4 * S16):.1f} a minute, {i:.1f} LUFS, true peak {p:.1f} dB, limiter at most {20 * np.log10(m.min()):.1f} dB, below -1 dB of it {100 * (m < .89).mean():.1f} % of the time')
    print('  level by part, dB:', ', '.join(f'{n} {db(cut(z, a, b)):.0f}' for n, a, b in (('gust', 0, at(-1)), ('line', at(-1), at(0)), ('flowers up', at(0), at(2)), ('petals', at(2), at(3)), ('colour', at(3), at(4)), ('back', at(4), at(4, 12)), ('dark', at(4, 13), at(5) - .01), ('landing', at(5), at(7)), ('last hit', at(7), at(7) + .5), ('last tenth', END - .1, END))))
    c = cut(z, at(5), at(7)); print('  bands under the landing, dB:', ', '.join(f'{lo}-{hi} {db(filt(c, lo, hi)):.0f}' for lo, hi in ((30, 90), (90, 250), (250, 800), (800, 2500), (2500, 7000), (7000, 16000))), '| sides against middle', f'{db(c[:, 0] - c[:, 1]) - db(c[:, 0] + c[:, 1]):.0f}')
    e = np.sqrt(np.maximum(0, fftconvolve((z ** 2).sum(1), np.ones(96) / 96, 'same')))
    for nm, x in (('bar 0, flowers', at(0)), ('bar 2, build', at(2)), ('landing', at(5)), ('last hit', at(7))): i = int(x * SR); base = e[i - 720:i - 96].max(); top = e[i:i + 2400].max(); j = i - 96 + np.argmax(e[i - 96:i + 2400] > base + .2 * (top - base)); print(f'  {nm}: {x:.3f} s = frame {x * 60:.1f}, sounds {1000 * (j / SR - x):+.0f} ms', end=';')
    print()
