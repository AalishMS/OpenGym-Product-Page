# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy", "numba"]
# ///
"""The film's music and sound, made from nothing but arithmetic: `uv run score.py work/score.wav`.

It is written on the same beats as src/film.js: 120 to the minute, 64 in all.
What is seen landing on a beat is heard on it.
"""
import sys

import numpy as np
from numba import njit
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

SR = 48000
BEAT = 0.5
LENGTH = 64 * BEAT
N = int(LENGTH * SR)
dice = np.random.default_rng(25)

# ---------------------------------------------------------------- the parts


def t_of(seconds):
    return np.arange(int(seconds * SR)) / SR


def hz(note):
    """'A4' and so on."""
    names = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
    step = names[note[0]] + note.count('#') - note.count('b')
    return 440 * 2 ** ((step - 9) / 12 + int(note[-1]) - 4)


def noise(seconds):
    return dice.standard_normal(int(seconds * SR))


def band(x, low=None, high=None, order=2):
    if low and high:
        sos = butter(order, [low, high], 'bandpass', fs=SR, output='sos')
    elif low:
        sos = butter(order, low, 'highpass', fs=SR, output='sos')
    else:
        sos = butter(order, high, 'lowpass', fs=SR, output='sos')
    return sosfilt(sos, x, axis=0)


@njit(cache=True)
def sweep(x, cutoff, q, kind):
    """A filter whose cutoff moves with every sample. kind: 0 low, 1 band, 2 high."""
    out = np.empty_like(x)
    a = b = 0.0
    k = 1.0 / q
    for i in range(x.shape[0]):
        g = np.tan(np.pi * min(cutoff[i], 21000.0) / 48000.0)
        h = 1.0 / (1.0 + g * (g + k))
        v3 = x[i] - b
        v1 = h * a + g * h * v3
        v2 = b + g * h * a + g * g * h * v3
        a = 2 * v1 - a
        b = 2 * v2 - b
        out[i] = v2 if kind == 0 else (k * v1 if kind == 1 else x[i] - k * v1 - v2)
    return out


def saw(freq, phase=0.0):
    """A sawtooth with its corners rounded off, so nothing folds back. `freq` may move."""
    step = freq / SR
    at = (np.cumsum(np.broadcast_to(step, np.shape(freq))) + phase) % 1.0
    out = 2 * at - 1
    early = at < step
    late = at > 1 - step
    a = np.where(early, at / step, 0)
    b = np.where(late, (at - 1) / step, 0)
    return out - np.where(early, a + a - a * a - 1, 0) - np.where(late, b * b + b + b + 1, 0)


def fade(x, start=0.002, stop=0.01):
    a, b = int(start * SR), int(stop * SR)
    x = x.copy()
    if a:
        x[:a] *= np.linspace(0, 1, a) if x.ndim == 1 else np.linspace(0, 1, a)[:, None]
    if b:
        x[-b:] *= np.linspace(1, 0, b) if x.ndim == 1 else np.linspace(1, 0, b)[:, None]
    return x


def wide(x, pan=0.0):
    if x.ndim == 2:
        return x
    a = (pan + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1) * np.sqrt(2)


# ---------------------------------------------------------------- the desk

buses = {name: np.zeros((N + SR * 4, 2)) for name in ('drums', 'tops', 'bass', 'synth', 'fx', 'air')}
sends = np.zeros((N + SR * 4, 2))
kicks = []


def put(bus, beat, x, gain=1.0, pan=0.0, send=0.0, late=0.0):
    x = wide(x, pan) * gain
    at = int(round((beat * BEAT + late) * SR))
    if at < 0:
        x, at = x[-at:], 0
    end = min(at + len(x), len(sends))
    buses[bus][at:end] += x[:end - at]
    if send:
        sends[at:end] += x[:end - at] * send


# ---------------------------------------------------------------- drums


def kick(weight=1.0):
    t = t_of(0.42)
    f = 46 + 128 * np.exp(-t * 34) + 330 * np.exp(-t * 260)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * (8.5 - 2.5 * (weight - 1)))
    click = band(noise(0.42), 2200, 9000) * np.exp(-t * 520) * 0.35
    return fade(np.tanh((body * 1.5 + click) * 1.35) * 0.82, 0.0005)


def clap():
    t = t_of(0.34)
    x = np.zeros((len(t), 2))
    for at, level in ((0, 0.6), (0.0095, 0.75), (0.019, 1.0)):
        live = t >= at
        for side in (0, 1):
            x[:, side] += np.where(live, dice.standard_normal(len(t)) * np.exp(-(t - at) * (190 if at < 0.015 else 21)), 0) * level
    x = band(band(x, 750, 9500), None, 7800, 1)
    snap = np.sin(2 * np.pi * 196 * t) * np.exp(-t * 42) * 0.5
    return fade(np.tanh((x * 0.62 + snap[:, None]) * 1.3), 0.0003)


def hat(open_=False):
    t = t_of(0.26 if open_ else 0.07)
    x = np.stack([band(noise(len(t) / SR), 7600, None, 4) for _ in range(2)], 1)
    ring = sum(np.sign(np.sin(2 * np.pi * f * t)) for f in (5230, 6470, 7910, 9340)) * 0.12
    x = (x + band(ring, 7000)[:, None]) * np.exp(-t * (15 if open_ else 85))[:, None]
    return fade(x * 0.5, 0.0004)


def tick():
    t = t_of(0.03)
    return fade(np.sin(2 * np.pi * 2350 * t) * np.exp(-t * 260) + band(noise(0.03), 4000) * np.exp(-t * 700) * 0.4, 0.0002, 0.005)


# ---------------------------------------------------------------- things being hit

PLATE = [1, 1.593, 2.136, 2.653, 3.155, 3.6, 4.06, 4.83, 5.41, 6.7, 7.94, 9.6, 11.4]


def steel(base, seconds=1.6, die=3.2, bright=1.0, seed=1):
    """A disc of steel ringing: partials that belong to no scale, each dying at its own rate, slightly apart in each ear."""
    own = np.random.default_rng(seed)
    t = t_of(seconds)
    x = np.zeros((len(t), 2))
    for i, ratio in enumerate(PLATE):
        level = own.uniform(0.5, 1) * bright ** i / (1 + 0.24 * i)
        rate = die * (1 + 0.42 * i) * own.uniform(0.8, 1.25)
        for side in (0, 1):
            f = base * ratio * (1 + own.uniform(-0.0016, 0.0016))
            x[:, side] += np.sin(2 * np.pi * f * t + own.uniform(0, 6.28)) * np.exp(-t * rate) * level
    strike = band(own.standard_normal(len(t)), 1800, 12000) * np.exp(-t * 420)
    return fade(x * 0.2 + strike[:, None] * 0.35, 0.0004, 0.05)


def thud(low=46, high=150, die=7.0, seconds=0.9):
    """Weight meeting a floor."""
    t = t_of(seconds)
    f = low + (high - low) * np.exp(-t * 24)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * die)
    dirt = band(noise(seconds), 60, 900) * np.exp(-t * 32) * 0.7
    return fade(np.tanh((x * 1.7 + dirt) * 1.2) * 0.85, 0.0006, 0.05)


def tap():
    """A fingertip on glass."""
    t = t_of(0.09)
    f = 620 + 900 * np.exp(-t * 240)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 75)
    x += band(noise(0.09), 2600, 9500) * np.exp(-t * 620) * 0.55
    low = np.sin(2 * np.pi * 172 * t) * np.exp(-t * 48) * 0.55
    return fade(x + low, 0.0003)


def bell(note, seconds=1.3, die=5.0, glass=0.55):
    """The note a tap leaves: a soft mallet with a little glass in it."""
    t = t_of(seconds)
    f = hz(note)
    mod = np.sin(2 * np.pi * f * 3.997 * t) * np.exp(-t * 22) * glass
    x = np.sin(2 * np.pi * f * t + mod) * np.exp(-t * die)
    x += np.sin(2 * np.pi * f * 2.001 * t) * np.exp(-t * die * 1.7) * 0.22
    x += np.sin(2 * np.pi * f * 5.02 * t) * np.exp(-t * 26) * 0.12
    return fade(x, 0.0008, 0.05)


# ---------------------------------------------------------------- notes


def bass(note, beats, bite=1.0, slide=None):
    seconds = beats * BEAT
    t = t_of(seconds + 0.03)
    f = np.full(len(t), hz(note))
    if slide:
        f = hz(slide) + (hz(note) - hz(slide)) * np.minimum(1, t / 0.06)
    x = saw(f) * 0.6 + saw(f * 1.006, 0.4) * 0.45
    cut = 140 + 3400 * bite * np.exp(-t * 13) + 620 * bite
    x = sweep(x, cut, 1.7, 0)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR)
    hold = np.minimum(1, np.maximum(0, (seconds - t) / 0.025))
    return fade(np.tanh((x * 1.5 + sub * 0.55) * 1.25) * hold * np.exp(-t * 1.4), 0.0015, 0.008)


def voice(f, t, spread=0.011, voices=5, seed=0):
    own = np.random.default_rng(int(f * 10) + seed)
    x = np.zeros((len(t), 2))
    for i in range(voices):
        off = (i / (voices - 1) - 0.5) * 2
        s = saw(np.full(len(t), f * (1 + off * spread)), own.uniform())
        a = (off * 0.85 + 1) * np.pi / 4
        x[:, 0] += s * np.cos(a)
        x[:, 1] += s * np.sin(a)
    return x / np.sqrt(voices)


def chord(notes, beats, die=6.0, bright=5200.0, rest=500.0, close=9.0, q=0.9, attack=0.002):
    seconds = beats * BEAT
    t = t_of(seconds + 0.12)
    x = sum(voice(hz(n), t) for n in notes) / np.sqrt(len(notes))
    cut = rest + bright * np.exp(-t * close)
    x = np.stack([sweep(x[:, side].copy(), cut, q, 0) for side in (0, 1)], 1)
    hold = np.minimum(1, np.maximum(0, (seconds + 0.1 - t) / 0.1)) * np.exp(-t * die)
    return fade(x * hold[:, None] * 0.42, attack, 0.02)


def pad(notes, beats, low=300.0, high=2400.0, curve=1.0, attack=0.4, release=0.5):
    seconds = beats * BEAT
    t = t_of(seconds + release)
    x = sum(voice(hz(n), t, 0.007, 7, 3) for n in notes) / np.sqrt(len(notes))
    cut = low + (high - low) * np.minimum(1, t / seconds) ** curve
    x = np.stack([sweep(x[:, side].copy(), cut, 0.8, 0) for side in (0, 1)], 1)
    level = np.minimum(1, t / attack) * np.minimum(1, np.maximum(0, (seconds + release - t) / release))
    return x * level[:, None] * 0.3


# ---------------------------------------------------------------- air moving


def rush(beats, low=300, high=6000, curve=2.0, q=1.4, swell=2.0, drop=0.02, across=0.0):
    """Air rising towards a blow: it ends where the blow is."""
    seconds = beats * BEAT
    t = t_of(seconds)
    u = t / seconds
    cut = low * (high / low) ** (u ** curve)
    x = np.stack([sweep(noise(seconds), cut, q, 1) for _ in range(2)], 1)
    level = u ** swell * np.minimum(1, (1 - u) * seconds / drop)
    x *= level[:, None]
    if across:
        a = (across * (2 * u - 1) + 1) * np.pi / 4
        x *= np.stack([np.cos(a), np.sin(a)], 1) * 1.4
    return x


def past(seconds=0.35, low=500, high=3800, peak=0.4, across=1.0):
    """Something going by."""
    t = t_of(seconds)
    u = t / seconds
    hump = np.where(u < peak, (u / peak) ** 2, ((1 - u) / (1 - peak)) ** 2)
    x = np.stack([sweep(noise(seconds), low + (high - low) * hump, 1.1, 1) for _ in range(2)], 1)
    a = (across * (2 * u - 1) + 1) * np.pi / 4
    return x * (hump * 1.4)[:, None] * np.stack([np.cos(a), np.sin(a)], 1)


def swell_of(x, seconds):
    """A sound heard backwards, into a blow."""
    cut = x[:int(seconds * SR)][::-1].copy()
    return fade(cut, 0.05, 0.004)


# ================================================================ the score
# D minor for the work, and home in F.

CHORDS = {
    'Dm': ('D2', ['F3', 'A3', 'C4', 'E4']),
    'F': ('F2', ['F3', 'A3', 'C4', 'G4']),
    'Bb': ('Bb1', ['F3', 'A3', 'Bb3', 'D4']),
    'C': ('C2', ['E3', 'G3', 'C4', 'D4']),
    'Gm': ('G1', ['F3', 'G3', 'Bb3', 'D4']),
    'Am': ('A1', ['E3', 'G3', 'A3', 'C4']),
}


def up(notes, octaves=1):
    return [n[:-1] + str(int(n[-1]) + octaves) for n in notes]


def beat_kick(beat, gain=1.0, weight=1.0):
    put('drums', beat, kick(weight), 0.95 * gain)
    kicks.append((beat, gain))


def blow(beat, name, force=1.0, clang=None, long=1.6):
    """A cut that lands: floor, chord and sometimes steel together."""
    root, notes = CHORDS[name]
    put('drums', beat, thud(hz(root) if hz(root) > 40 else hz(root) * 2, 170, 5.5), 0.8 * force, send=0.1)
    kicks.append((beat, 1.0))
    put('synth', beat, chord(notes + up(notes[1:3]), long, die=2.6, bright=6800, rest=420, close=5), 0.62 * force, send=0.35)
    put('bass', beat, bass(root, long, 1.0), 0.6 * force)
    if clang:
        put('fx', beat, steel(clang, 1.8, 3.0, 0.95, int(clang)), 0.42 * force, send=0.3)


# ---- 0 to 4: light going along steel

t = t_of(4.1 * BEAT)
low = sum(np.sin(2 * np.pi * f * t + p) for f, p in ((hz('D1') * 2, 0), (hz('D2') * 1.5, 1), (hz('D2') * 1.003, 2))) / 3
put('synth', 0, fade(low * (t / t[-1]) ** 1.2 * 0.5, 0.2, 0.01), 0.55, send=0.15)
put('synth', 0, pad(['D3', 'A3', 'E4'], 3.7, 120, 1500, 2.2, 1.2, 0.05), 0.42, send=0.5)
for at, base, pan in ((0.55, 1420, -0.6), (1.7, 1890, 0.5), (2.75, 2310, -0.2)):
    ring = steel(base, 2.4, 1.5, 0.8, int(base))
    put('air', at, swell_of(ring, 0.5), 0.07, send=0.7)
    put('air', at + 1, ring, 0.055, pan=pan, send=0.9)
put('air', 0.4, rush(3.3, 180, 5200, 1.6, 0.9, 2.4, 0.03, 0.8), 0.2, send=0.2)
for i, at in enumerate((2, 2.5, 3, 3.25, 3.5)):
    put('tops', at, tick(), 0.05 + 0.025 * i, pan=(-1) ** i * 0.4, send=0.25)

# ---- 4 to 8: three plates, each heavier

for i, (at, base, floor) in enumerate(((4, 262, 58), (5, 226, 52), (6, 184, 44))):
    put('fx', at - 0.62, past(0.31, 300, 2600, 0.86, (-1) ** i * 0.8), 0.34)
    put('drums', at, thud(floor, 210, 5.2 - i * 0.6, 1.1), 0.88 + 0.06 * i, send=0.14)
    put('fx', at, steel(base, 1.9, 3.4, 0.98, 40 + i), 0.5 + 0.05 * i, send=0.32)
    put('fx', at, steel(base * 2.9, 1.2, 5.5, 0.9, 60 + i), 0.17, send=0.4, late=0.012)
    put('bass', at, bass(('D2', 'F2', 'G1')[i], 0.9, 0.55), 0.42)
    put('tops', at + 0.5, tick(), 0.1, pan=0.4, send=0.3)
    kicks.append((at, 1.0))
put('air', 6.4, rush(1.56, 160, 9000, 1.7, 1.2, 2.2, 0.012), 0.95, send=0.12)
put('synth', 6.5, pad(['A2', 'E3', 'A3', 'C#4'], 1.45, 200, 7000, 2.4, 0.5, 0.012), 0.72)
t = t_of(1.45 * BEAT)
f = 110 * 2 ** (2 * (t / t[-1]) ** 2)
put('synth', 6.5, fade(np.sin(2 * np.pi * np.cumsum(f) / SR) * (t / t[-1]) ** 2, 0.02, 0.01), 0.3, send=0.2)
for i in range(11):
    at = 6.5 + i / 8
    put('tops', at, clap(), 0.05 + 0.03 * i, pan=(-1) ** i * 0.15)

# ---- the groove

RIFF = [(0, 0.45, 0), (0.75, 0.22, 0), (1.5, 0.45, 12), (2.25, 0.22, 0), (2.75, 0.22, 7), (3.25, 0.22, 12), (3.5, 0.4, 10)]
SEMI = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']


def shift(note, semis):
    base = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}[note[0]] + note.count('#') - note.count('b') + 12 * int(note[-1]) + semis
    return SEMI[base % 12] + str(base // 12)


def groove(start, stop, names, level=1.0, bite=1.0, hats=1.0, claps=True, stabs=1.0, floor=True):
    """`names` gives the chord for each two beats from `start`."""
    at = start
    while at < stop - 1e-6:
        root, notes = CHORDS[names[int((at - start) // 2) % len(names)]]
        if floor:
            beat_kick(at, level)
        if claps and int(at) % 2 == 1:
            put('tops', at, clap(), 0.5 * level, send=0.12)
        for i, (off, open_, gain) in enumerate(((0.25, False, 0.13), (0.5, True, 0.2), (0.75, False, 0.17))):
            if at + off < stop:
                put('tops', at + off, hat(open_), gain * hats * dice.uniform(0.85, 1.1), pan=(-0.3, 0.2, 0.35)[i])
        at += 1
    for bar in np.arange(start - start % 4, stop, 4):
        for off, long, semis in RIFF:
            when = bar + off
            if start - 1e-6 <= when < stop - 0.1:
                root, _ = CHORDS[names[int((when - start) // 2) % len(names)]]
                put('bass', when, bass(shift(root, semis), min(long, stop - when), bite * dice.uniform(0.85, 1.1)), 0.62 * level)
        for off in (0.5, 1.25, 2.5, 3.0):
            when = bar + off
            if stabs and start - 1e-6 <= when < stop - 0.1:
                _, notes = CHORDS[names[int((when - start) // 2) % len(names)]]
                put('synth', when, chord(up(notes), 0.3, die=11, bright=4300 * bite, rest=350, close=16), 0.34 * stabs, send=0.3)


# ---- 8 to 16: the name, and the phone

blow(8, 'Dm', 1.05, long=2.2)
put('fx', 8, steel(131, 2.4, 2.0, 0.9, 8), 0.2, send=0.5)
put('air', 8.05, past(0.55, 400, 5200, 0.2, 0.9), 0.32, send=0.2)
groove(8, 15.75, ['Dm', 'Dm', 'Bb', 'Bb'], 1.0, 0.8, 0.9)
put('air', 9.0, rush(1.0, 300, 4200, 1.4, 1.2, 2.0, 0.03, -0.7), 0.3)
put('synth', 10, chord(up(CHORDS['Dm'][1]), 1.6, die=2.4, bright=6000, rest=700, close=4), 0.36, send=0.45)

# ---- taps

TAPS = {14: 'D5', 16: 'A4', 17: 'C5', 18: 'E5', 20: 'D5', 22: 'G5', 23: 'A5', 28: 'D5'}
for at, note in TAPS.items():
    put('fx', at, tap(), 0.62, pan=0.08, send=0.1)
    put('fx', at, bell(note), 0.34, pan=0.12, send=0.45)
    put('fx', at + 0.06, bell(shift(note, 12), 0.9, 8), 0.13, pan=-0.25, send=0.6)
put('air', 14.7, rush(1.0, 260, 5200, 1.6, 1.1, 2.2, 0.02), 0.42)

# ---- 16 to 20: a set to a beat, then the line

groove(16, 18.75, ['F', 'C'], 1.0, 1.0, 1.0)
for at in (15.7, 16.7, 17.7):
    put('air', at - 0.12, past(0.2, 700, 5200, 0.6, 0.9 if at == 16.7 else -0.9), 0.24)
put('air', 18.3, rush(0.68, 400, 7000, 1.4, 1.3, 2.0, 0.012), 0.36)
blow(19, 'C', 1.0, long=0.8)
put('tops', 19, clap(), 0.55, send=0.35)

# ---- 20 to 24: less, so the drop is more

for at in (20, 21, 22):
    beat_kick(at, 0.8)
for at in (20.5, 20.75, 21.25, 21.5, 21.75, 22.25, 22.5, 22.75):
    put('tops', at, hat(), 0.13, pan=0.25)
put('tops', 21, clap(), 0.32, send=0.25)
for at, note in ((20, 'G1'), (20.75, 'G1'), (21.5, 'G2'), (22, 'A1'), (22.75, 'A1')):
    put('bass', at, bass(note, 0.4, 0.45), 0.55)
put('synth', 20, pad(['G2', 'D3', 'Bb3', 'F4'], 2, 260, 1500, 1, 0.15, 0.2), 0.4, send=0.3)
put('synth', 22, pad(['A2', 'E3', 'A3', 'C#4'], 1.7, 400, 6500, 2, 0.1, 0.02), 0.52, send=0.2)
put('air', 20.35, past(0.42, 220, 1400, 0.5, 0.2), 0.3)
for i, note in enumerate(('A5', 'C#6', 'E6', 'A6')):
    put('fx', 23 + i * 0.125, bell(note, 1.2, 5.5, 0.8), 0.2, pan=-0.4 + i * 0.27, send=0.6)
put('air', 22.9, rush(0.86, 240, 8000, 1.5, 1.2, 2.2, 0.01), 0.62)

# ---- 24 to 28: the bar comes down

put('drums', 24, thud(41, 230, 3.6, 1.4), 1.12, send=0.16)
put('fx', 24, steel(158, 2.6, 2.2, 1.0, 71), 0.62, send=0.4)
put('fx', 24, steel(421, 1.8, 3.8, 0.95, 72), 0.24, send=0.4, late=0.009)
for late, level in ((0.13, 0.32), (0.262, 0.2), (0.33, 0.1)):
    put('fx', 24, steel(233 + late * 90, 0.9, 7, 0.95, int(late * 1000)), level, late=late, send=0.25)
    put('drums', 24, thud(62, 160, 14, 0.3), level * 1.1, late=late)
blow(24, 'Dm', 0.95, long=1.8)
groove(24, 27.75, ['Dm', 'F'], 1.0, 1.25, 1.1)
put('drums', 26, thud(70, 320, 12, 0.4), 0.72)
put('tops', 26, clap(), 0.4, send=0.4)
put('synth', 26, chord(up(CHORDS['F'][1]), 1.2, die=3, bright=7000, rest=600, close=5), 0.4, send=0.45)
put('air', 25.6, past(0.24, 400, 3600, 0.85, -0.4), 0.32)

# ---- 28 to 32: counted out, each heavier

groove(28, 31.75, ['Bb', 'C'], 0.9, 1.0, 0.95, stabs=0.6)
for at, force, notes in ((29, 0.6, ['D5', 'F5']), (30, 0.8, ['E5', 'G5']), (31, 1.05, ['G5', 'C6'])):
    put('drums', at, thud(58 - 6 * (at - 29), 200, 8 - (at - 29) * 1.5, 0.6), 0.6 * force, send=0.1)
    for k, note in enumerate(notes):
        put('fx', at, bell(note, 1.2, 4.5, 0.5), 0.2 * force, pan=-0.3 + 0.6 * k, send=0.5)
put('air', 31, rush(0.95, 300, 5000, 1.4, 1.1, 2.0, 0.02), 0.34)

# ---- 32 to 40: into the line, and up it

put('synth', 32, pad(['D2', 'A2', 'D3', 'F3'], 2, 180, 3800, 2.2, 0.05, 0.03), 0.75, send=0.15)
beat_kick(32, 0.9)
beat_kick(33, 0.7)
put('air', 32.2, rush(1.78, 200, 9000, 1.8, 1.3, 2.4, 0.01), 0.72)
for i, note in enumerate(('D4', 'A4', 'D5', 'E5', 'F5', 'A5', 'D6')):
    at = 34 + i / 2
    last = i == 6
    put('fx', at, bell(note, 2.4 if last else 1.1, 2.4 if last else 5, 0.7), 0.34 + 0.012 * i, pan=-0.45 + i * 0.14, send=0.5)
    put('synth', at, chord([note, shift(note, 12)], 0.4, die=8, bright=3000 + 700 * i, rest=300, close=12), 0.26, pan=0, send=0.4)
    put('fx', at, tap(), 0.2)
    put('bass', at, bass('D2' if i % 2 == 0 else 'D3', 0.32, 0.5 + 0.08 * i), 0.5)
    put('tops', at + 0.25, hat(), 0.15, pan=0.3)
for at in (34, 35, 36, 37):
    beat_kick(at, 0.9)
for at in (35, 37):
    put('tops', at, clap(), 0.4, send=0.15)
put('synth', 34, pad(['D3', 'F3', 'A3', 'E4'], 3.9, 300, 4200, 1.3, 0.4, 0.05), 0.42, send=0.3)
put('air', 36.9, rush(1.08, 260, 6500, 1.5, 1.1, 2.2, 0.012), 0.5)
blow(38, 'Bb', 0.95, long=0.5)
blow(38.5, 'C', 0.95, long=1.3)
put('tops', 38.5, clap(), 0.4, send=0.3)
for at in (39, 39.25, 39.5, 39.75):
    put('tops', at, clap(), 0.14 + (at - 39) * 0.3, pan=0.1)
put('air', 39.1, rush(0.88, 400, 8000, 1.4, 1.2, 2.0, 0.01), 0.46)

# ---- 40 to 46: said plainly

for at, name in ((40, 'Dm'), (41, 'F'), (42, 'Gm')):
    blow(at, name, 1.0, long=0.62)
    put('tops', at, clap(), 0.5, send=0.25)
    put('tops', at + 0.5, hat(True), 0.2, pan=0.3)
    put('bass', at + 0.75, bass(CHORDS[name][0], 0.2, 0.9), 0.5)
# No signal: nothing left but the line it came in on.
hiss = band(noise(0.98 * BEAT), 900, 5200) * 0.055
gate = np.ones(len(hiss))
for a, b in ((0.18, 0.26), (0.4, 0.44)):
    gate[int(a * BEAT * SR):int(b * BEAT * SR)] = 0
gate *= 0.6 + 0.4 * (dice.uniform(size=len(hiss) // 240 + 1) > 0.35).repeat(240)[:len(hiss)]
put('air', 42.98, fade(hiss * gate, 0.004, 0.006), 0.9)
t = t_of(0.4)
put('air', 43, fade(np.sin(2 * np.pi * 1180 * t) * np.exp(-t * 9), 0.002, 0.02), 0.05)
for at in (43.18, 43.26, 43.4, 43.44):
    put('air', at, tick(), 0.16, pan=dice.uniform(-0.5, 0.5))
blow(44, 'Bb', 1.15, 147, long=2.0)
put('tops', 44, clap(), 0.6, send=0.5)
put('drums', 44, thud(40, 220, 3.4, 1.4), 0.6)
groove(44, 46, ['Bb'], 0.95, 1.2, 1.0, stabs=0)

# ---- 46 to 52: eight colours, then all of them

STEPS = [('Dm', 'D5'), ('F', 'F5'), ('Gm', 'G5'), ('Am', 'A5'), ('Bb', 'Bb5'), ('C', 'C6'), ('Dm', 'D6'), ('C', 'E6')]
for i, (name, note) in enumerate(STEPS):
    at = 46 + i / 2
    root, notes = CHORDS[name]
    put('synth', at, chord(up(notes), 0.36, die=7, bright=4200 + 500 * i, rest=420, close=10), 0.46, send=0.25)
    put('fx', at, bell(note, 0.9, 6, 0.8), 0.24, pan=(-1) ** i * 0.35, send=0.5)
    put('fx', at, tap(), 0.26)
    put('bass', at, bass(root, 0.42, 1.1), 0.6)
    put('air', at - 0.1, past(0.17, 900, 5600, 0.55, (-1) ** i), 0.16)
    put('tops', at + 0.25, hat(), 0.16, pan=0.3)
for at in (46, 47, 48, 49):
    beat_kick(at, 1.0)
for at in (47, 49):
    put('tops', at, clap(), 0.5, send=0.12)
for i in range(6):
    put('tops', 49.25 + i / 8, clap(), 0.12 + 0.05 * i, pan=(-1) ** i * 0.2)
put('air', 48.6, rush(1.38, 260, 9000, 1.6, 1.2, 2.2, 0.01), 0.55)
blow(50, 'F', 1.1, long=2.0)
put('tops', 50, clap(), 0.5, send=0.45)
put('air', 50.02, past(0.6, 500, 5400, 0.15, 0.9), 0.3, send=0.3)
groove(50, 51.75, ['F'], 0.9, 1.0, 0.9, stabs=0.7)

# ---- 52 to 57: the lift

strain = t_of(1.0 * BEAT)
u = strain / strain[-1]
bend = sum(sweep(saw(hz(n) * (1 + 0.03 * u ** 2)), 120 + 900 * u ** 2, 3.0, 0) for n in ('A1', 'E2', 'A2')) / 3
put('synth', 52, fade(bend * u ** 1.3, 0.01, 0.006), 0.9, send=0.2)
creak = steel(612, 1.2, 2, 0.85, 91)
put('air', 52.1, swell_of(creak, 0.44), 0.12, send=0.5)
for i, at in enumerate((52, 52.25, 52.5, 52.625, 52.75, 52.875)):
    put('drums', at, thud(56, 110, 16, 0.25), 0.2 + 0.08 * i)
put('drums', 53, thud(44, 190, 5, 1.0), 0.95, send=0.2)
put('fx', 53, steel(206, 1.6, 3.4, 0.92, 93), 0.34, send=0.4)
kicks.append((53, 1.0))
put('air', 53, rush(1.0, 200, 8200, 1.3, 1.1, 1.6, 0.01), 0.7)
put('synth', 53, pad(['A2', 'E3', 'A3', 'D4'], 1.0, 300, 7000, 1.6, 0.03, 0.01), 0.7)
blow(54, 'Bb', 1.1, 174, long=0.5)
blow(54.5, 'C', 1.05, long=2.2)
put('tops', 54.5, clap(), 0.45, send=0.5)
put('fx', 54, steel(174 * 2.4, 2.4, 2.4, 0.9, 95), 0.2, send=0.5)
for at, note in ((55.5, 'C2'), (56.25, 'C2'), (56.5, 'G2')):
    put('bass', at, bass(note, 0.2, 0.6), 0.42)
for at in (55, 56):
    beat_kick(at, 0.75)
    put('tops', at + 0.5, hat(True), 0.15, pan=0.3)
put('air', 56, rush(0.98, 300, 7000, 1.6, 1.1, 2.2, 0.01), 0.45)

# ---- 57 to 64: the name again, and quiet

put('drums', 57, thud(43.65, 170, 3.2, 1.8), 0.95, send=0.2)
kicks.append((57, 1.0))
put('synth', 57, chord(['F3', 'A3', 'C4', 'G4', 'C5', 'E5'], 6.5, die=0.95, bright=5200, rest=380, close=1.5), 0.6, send=0.6)
put('bass', 57, bass('F1', 3.2, 0.35), 0.5)
put('fx', 57, bell('F4', 3, 1.6, 0.5), 0.3, send=0.6)
put('air', 57.45, past(0.5, 500, 5200, 0.4, 0.9), 0.24, send=0.3)
for i, note in enumerate(('C5', 'F5', 'G5', 'A5', 'C6', 'E6', 'G6')):
    put('fx', 57.75 + i * 0.125, bell(note, 2.0, 2.6, 0.6), 0.15, pan=-0.6 + i * 0.2, send=0.8)
put('fx', 59, tap(), 0.22, send=0.2)
put('fx', 59, bell('C6', 2.4, 2.0, 0.5), 0.17, pan=0.2, send=0.8)
put('fx', 59, bell('F5', 2.4, 1.8, 0.4), 0.17, pan=-0.2, send=0.8)

# ================================================================ the mix


def hall(seconds=1.9, dark=5200):
    t = t_of(seconds)
    x = np.stack([noise(seconds), noise(seconds)], 1) * np.exp(-t * 3.6)[:, None]
    late = band(x, 220, dark)
    early = np.zeros_like(x)
    for at, level, side in ((0.011, 0.6, 0), (0.017, 0.55, 1), (0.029, 0.4, 0), (0.037, 0.38, 1), (0.053, 0.25, 0)):
        early[int(at * SR), side] = level * 9
    out = late * np.minimum(1, t / 0.02)[:, None] + early
    return out / np.sqrt((out ** 2).sum(0)).max()


space = hall()
wet = np.stack([fftconvolve(sends[:, s], space[:, s])[:len(sends)] for s in (0, 1)], 1)
wet = band(wet, 160)

# Everything that holds a note steps back for the kick.
duck = np.ones(len(sends))
for beat, force in kicks:
    at = int(beat * BEAT * SR)
    t = t_of(0.3)
    dip = 1 - 0.62 * force * np.exp(-((t - 0.012) / 0.085).clip(0) ** 1.4) * np.minimum(1, t / 0.004)
    end = min(at + len(dip), len(duck))
    duck[at:end] = np.minimum(duck[at:end], dip[:end - at])
soft = 0.45 + 0.55 * duck

# How loud each part stands, set against the balance of finished records.
LEVELS = {'drums': 0.62, 'tops': 1.2, 'bass': 0.62, 'synth': 1.9, 'fx': 1.3, 'air': 1.4, 'wet': 1.5}
mixed = (buses['drums'] * LEVELS['drums'] + band(buses['tops'], 180) * LEVELS['tops'] + band(buses['bass'], 34) * duck[:, None] * LEVELS['bass']
         + band(buses['synth'], 120) * duck[:, None] * LEVELS['synth'] + band(buses['fx'], 90) * LEVELS['fx']
         + band(buses['air'], 160) * soft[:, None] * LEVELS['air'] + band(wet, 200) * soft[:, None] * LEVELS['wet'])[:N]
# A little more light on top.
mixed = mixed + band(mixed, 5200, None, 1) * 0.15
# Below 110 Hz both ears hear the same.
side = band((mixed[:, 0] - mixed[:, 1]) / 2, 110)
mid = mixed.mean(1)
mixed = np.stack([mid + side, mid - side], 1)


@njit(cache=True)
def glue(x, threshold, ratio, attack, release):
    out = np.empty_like(x)
    level = 0.0
    for i in range(x.shape[0]):
        peak = max(abs(x[i, 0]), abs(x[i, 1]))
        level += (peak - level) * (attack if peak > level else release)
        gain = 1.0 if level <= threshold else (threshold + (level - threshold) / ratio) / level
        out[i, 0] = x[i, 0] * gain
        out[i, 1] = x[i, 1] * gain
    return out


@njit(cache=True)
def ceiling(x, top, ahead, release):
    """Turns down before a peak arrives, so nothing is cut off."""
    n = x.shape[0]
    want = np.ones(n)
    for i in range(n):
        peak = max(abs(x[i, 0]), abs(x[i, 1]))
        if peak > top:
            want[i] = top / peak
    low = np.ones(n)
    for i in range(n):
        m = 1.0
        for k in range(i, min(n, i + ahead), 4):
            if want[k] < m:
                m = want[k]
        low[i] = m
    gain = 1.0
    out = np.empty_like(x)
    for i in range(n):
        gain = min(gain + (low[i] - gain) * 0.02, 1.0) if low[i] < gain else gain + (low[i] - gain) * release
        out[i, 0] = x[i, 0] * gain
        out[i, 1] = x[i, 1] * gain
    return out


drive = float(sys.argv[2]) if len(sys.argv) > 2 else 0.56
mixed = glue(mixed * drive, 0.5, 2.2, 0.002, 0.00012)
mixed = np.tanh(mixed * 0.95) / 0.95
mixed = ceiling(mixed, 0.84, 240, 0.0004)
top = np.abs(resample_poly(mixed, 4, 1, axis=0)).max()
mixed *= min(1, 0.87 / top)
out = fade(mixed, 0.004, 1.2 * BEAT)
wavfile.write(sys.argv[1] if len(sys.argv) > 1 else 'work/score.wav', SR, (out * 32767 + dice.uniform(-0.5, 0.5, out.shape)).astype(np.int16))
print(f'{len(out) / SR:.2f} s, peak {20 * np.log10(np.abs(out).max()):.1f} dB')
