"""Small instruments for the game's own music and its confirmations (tones.py, music.py).

Everything here is synthesis and is labelled so: struck bars and bells (partials that decay at
their own rates), a soft pad (detuned partials under slow swells), a low soft drum, a brush of
noise, and a reverberation made of decaying noise. Nothing imitates a recording of an instrument.

The key is D: D E F-sharp A B (a major pentatonic), over a D that never moves. With no chord
changes, any layer can come in at any bar and the rhythmic layers can be re-seated on the player's
own beat without ever landing on a wrong chord.
"""
import numpy as np
from scipy import signal

from common import SR

A4 = 440.0
NOTE = {'C': -9, 'C#': -8, 'D': -7, 'D#': -6, 'E': -5, 'F': -4, 'F#': -3, 'G': -2, 'G#': -1, 'A': 0, 'A#': 1, 'B': 2}


def hz(name):
    """'D4' -> 293.66"""
    n, o = name[:-1], int(name[-1])
    return A4 * 2 ** ((NOTE[n] + 12 * (o - 4)) / 12)


def bar(f, dur, bright=1.0, hard=0.5):
    """A struck wooden or metal bar (marimba to vibraphone): partials near 1 : 3.9 : 9.2, each
    decaying at its own rate, with a soft mallet's short thud at the start."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for ratio, amp, tau in ((1.0, 1.0, 0.55), (3.93, 0.28 * bright, 0.16), (9.2, 0.10 * bright * hard, 0.06), (2.0, 0.12, 0.35)):
        if f * ratio < 16000:
            x += amp * np.sin(2 * np.pi * f * ratio * t) * np.exp(-t / (tau * (300 / max(f, 80)) ** 0.35))
    thud = np.exp(-t / 0.004) * np.sin(2 * np.pi * min(f * 0.5, 400) * t)
    x += 0.25 * hard * thud
    a = int(0.002 * SR)
    x[:a] *= np.linspace(0, 1, a)
    return x


def bell(f, dur, bright=1.0):
    """A small soft bell: a few inharmonic partials, long tails."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for ratio, amp, tau in ((1.0, 1.0, 0.9), (2.76, 0.42 * bright, 0.5), (5.4, 0.2 * bright, 0.28), (8.93, 0.08 * bright, 0.14), (0.5, 0.15, 0.6)):
        if f * ratio < 16000:
            x += amp * np.sin(2 * np.pi * f * ratio * t + ratio) * np.exp(-t / tau)
    a = int(0.003 * SR)
    x[:a] *= np.linspace(0, 1, a)
    return x


def drum(f=146.8, dur=0.32, drop=1.3, body=0.2, click=0.5, r=None):
    """A soft low drum that still speaks on small loudspeakers: the note starts a little high and
    settles, with its octave below under it and a felt beater's short tick."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    fi = f * (1 + (drop - 1) * np.exp(-t / 0.022))
    ph = 2 * np.pi * np.cumsum(fi) / SR
    x = np.sin(ph) * np.exp(-t / body) + 0.55 * np.sin(ph / 2) * np.exp(-t / (body * 0.8)) + 0.18 * np.sin(2 * ph) * np.exp(-t / (body * 0.35))
    if click > 0:
        r = r or np.random.default_rng(1)
        k = int(0.008 * SR)
        tick = r.standard_normal(k) * np.exp(-np.arange(k) / (SR * 0.0025))
        tick = signal.sosfilt(signal.butter(2, 1800, 'low', fs=SR, output='sos'), tick)
        x[:k] += click * tick / max(np.max(np.abs(tick)), 1e-9)
    a = int(0.0015 * SR)
    x[:a] *= np.linspace(0, 1, a)
    x[-int(0.02 * SR):] *= np.linspace(1, 0, int(0.02 * SR))
    return x


def brush(dur, lo, hi, r, tau=None):
    """A brush of noise (a shaker, a soft cymbal)."""
    n = int(dur * SR)
    x = r.standard_normal(n)
    x = signal.sosfilt(signal.butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
    t = np.arange(n) / SR
    x *= np.exp(-t / (tau or dur / 4)) * np.minimum(1, t / 0.002)
    return x / max(np.max(np.abs(x)), 1e-9)


def reverb_ir(seconds, r, t60=1.6, lo=180, hi=7000, pre=0.012):
    """A room made of decaying noise (stereo, the two sides unlike each other)."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    for c in (0, 1):
        x = r.standard_normal(n) * np.exp(-6.91 * t / t60)
        x[:int(pre * SR)] = 0
        x = signal.sosfilt(signal.butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
        out[:, c] = x / np.sqrt(np.sum(x * x))
    return out


def with_room(x, r, wet=0.3, t60=1.6, tail=None):
    """A dry sound (mono or stereo) in the room: stereo out, with the tail left on."""
    x = x[:, None].repeat(2, axis=1) if x.ndim == 1 else x
    ir = reverb_ir(tail or t60 * 1.1, r, t60)
    out = np.zeros((len(x) + len(ir) - 1, 2))
    for c in (0, 1):
        out[:, c] = signal.fftconvolve(x[:, c], ir[:, c])
    out *= wet * 3.0
    out[:len(x)] += x
    return out


def room_loop(x, r, wet=0.3, t60=2.0):
    """The same room for a loop: the tail wraps round, so the loop still repeats exactly."""
    n = len(x)
    ir = reverb_ir(min(t60 * 1.2, n / SR * 0.9), r, t60)
    out = np.array(x, dtype=np.float64)
    for c in (0, 1):
        h = np.zeros(n)
        h[:len(ir)] = ir[:, c]
        out[:, c] += wet * 3.0 * np.fft.irfft(np.fft.rfft(x[:, c]) * np.fft.rfft(h), n)
    return out


def place(buf, at, x, gain=1.0, pan=0.0):
    """Add a sound into a stereo loop buffer at a sample position, wrapping round the end."""
    n = len(buf)
    i = int(round(at)) % n
    idx = (i + np.arange(len(x))) % n
    l, rr = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    np.add.at(buf[:, 0], idx, x * gain * l * 1.414)
    np.add.at(buf[:, 1], idx, x * gain * rr * 1.414)


def pad(freqs, n, r, bright=1.0, voices=5, swell=0.35):
    """A slow soft pad that loops exactly: every partial fits the loop a whole number of times;
    each voice breathes on its own slow swell."""
    t = np.arange(n) / SR
    T = n / SR
    out = np.zeros((n, 2))
    for f in freqs:
        for v in range(voices):
            cents = r.uniform(-9, 9)
            fv = round(f * 2 ** (cents / 1200) * T) / T
            pan = r.uniform(-0.8, 0.8)
            lfo = 1 - swell + swell * np.sin(2 * np.pi * r.integers(1, 5) * t / T + r.uniform(0, 6.28))
            x = np.zeros(n)
            for k in range(1, 9):
                if fv * k > 9000:
                    break
                x += (k ** -(2.1 - 0.5 * bright)) * np.sin(2 * np.pi * fv * k * t + r.uniform(0, 6.28))
            x *= lfo / voices
            out[:, 0] += x * np.cos((pan + 1) * np.pi / 4)
            out[:, 1] += x * np.sin((pan + 1) * np.pi / 4)
    return out
