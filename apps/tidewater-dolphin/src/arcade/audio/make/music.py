#!/usr/bin/env python3
"""The game's music: eight bars at 130 beats a minute, in layers that are the same length to the
sample, so they can be laid over each other in any combination (parts/music.ts).

    python3 music.py --out=<folder>

ORIGINAL, and synthesised (synth.py): composed here, by Claude, for this game. It is not generated
by a music model and it quotes nothing. Said plainly in the record: whether it is good is a thing
only a person can hear.

  bed      no beat of its own: a slow D that breathes (D, A, E, F-sharp), always there
  glide    the bed's calmer sister for the way home: lower, warmer, G and B let in
  ripple   surge tier 1: a struck-bar figure in eighths, light, the beat only implied
  swell    tier 2: a soft low pulse on every beat (where the player's kick falls) and long high notes
  surge    tier 3: bells in sixteenths, a brush on the off-beats, a second pulse an octave up
  events   an event in hand: a low eighth-note pulse underneath
  peak     the day's biggest event: a bell line over two bars, a soft drum on two and four
  ending   once: the line comes down to D and the pad lets go (a one-shot, about 13 s)

The key never moves (see synth.py), so a layer can enter on any bar, and the rhythmic layers can
be started on the player's own next kick.
"""
import argparse
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import SR, loop_filter, normalise, out_dirs, rng, save, say  # noqa: E402
from scipy import signal  # noqa: E402
from synth import bar, bell, brush, drum, hz, pad, place, room_loop, with_room  # noqa: E402

BPM = 130.0
BARS = 8
BEATS = BARS * 4
N = int(round(BEATS * 60.0 / BPM * SR))  # 708,923 samples: every layer is exactly this long
BEAT = N / BEATS


def at(bar_i, beat):
    """sample position of a beat (1-based bars, 0-based beats within the bar)"""
    return ((bar_i - 1) * 4 + beat) * BEAT


def lp_loop(x, hz_, order=2):
    return loop_filter(x, signal.butter(order, hz_, 'low', fs=SR, output='sos'))


def hp_loop(x, hz_, order=2):
    return loop_filter(x, signal.butter(order, hz_, 'high', fs=SR, output='sos'))


def bed(r):
    x = pad([hz('D2'), hz('A2'), hz('D3'), hz('A3'), hz('E4'), hz('F#4')], N, r, bright=0.8, voices=5, swell=0.4)
    x = lp_loop(x, 2600)
    hi = pad([hz('A4'), hz('E5')], N, r, bright=0.5, voices=3, swell=0.8) * 0.18
    return room_loop(hp_loop(x + hi, 55), r, wet=0.35, t60=3.0)


def glide(r):
    x = pad([hz('G2'), hz('D3'), hz('G3'), hz('B3'), hz('D4'), hz('A4')], N, r, bright=0.55, voices=5, swell=0.5)
    return room_loop(hp_loop(lp_loop(x, 1900), 55), r, wet=0.4, t60=3.4)


def ripple(r):
    buf = np.zeros((N, 2))
    # a two-bar figure in eighths, played four times with small changes; accents fall on the beats
    fig = [['D4', 'A4', 'B4', 'A4', 'F#4', 'A4', 'E5', 'A4'], ['D4', 'A4', 'B4', 'D5', 'F#4', 'A4', 'B4', 'A4']]
    for b in range(1, BARS + 1):
        notes = fig[(b - 1) % 2]
        for i, name in enumerate(notes):
            if b in (4, 8) and i == 7:
                continue  # a breath at the end of each four bars
            g = (0.85 if i % 2 == 0 else 0.5) * (0.9 + 0.2 * r.random())
            place(buf, at(b, i * 0.5), bar(hz(name), 0.55, 0.8, 0.5), g, pan=0.35 * np.sin(i * 1.3 + b))
    return room_loop(buf, r, wet=0.25, t60=1.6)


def swell(r):
    buf = np.zeros((N, 2))
    for k in range(BEATS):
        # the pulse: a soft low drum on every beat. This is where the player's own kick sound falls.
        place(buf, k * BEAT, drum(73.4, 0.3, drop=1.25, body=0.16, click=0.15, r=r), 0.9 if k % 4 == 0 else 0.7)
    line = [(1, 0, 'A5', 6.0), (3, 0, 'F#5', 6.0), (5, 0, 'B5', 6.0), (7, 0, 'A5', 3.0), (7, 2, 'E5', 3.5)]
    for b, beat, name, beats in line:
        s = bell(hz(name), beats * 60 / BPM, 0.45)
        s *= np.minimum(1, np.arange(len(s)) / (0.25 * SR))  # bowed in, not struck
        place(buf, at(b, beat), s, 0.3, pan=-0.3 if b % 4 == 1 else 0.3)
    return room_loop(buf, r, wet=0.3, t60=2.2)


def surge(r):
    buf = np.zeros((N, 2))
    fig = ['D6', 'A5', 'F#5', 'A5', 'B5', 'A5', 'F#5', 'E5', 'D6', 'A5', 'F#5', 'A5', 'E6', 'B5', 'A5', 'F#5']
    for b in range(1, BARS + 1):
        for i, name in enumerate(fig):
            g = (0.6 if i % 4 == 0 else 0.34) * (0.85 + 0.3 * r.random())
            place(buf, at(b, i * 0.25), bell(hz(name), 0.5, 0.9), g, pan=0.6 * np.sin(i * 0.9 + b * 0.7))
        for k in range(4):
            place(buf, at(b, k + 0.5), brush(0.12, 4500, 11000, r, 0.03), 0.16, pan=0.2)
            place(buf, at(b, k), drum(146.8, 0.2, drop=1.2, body=0.09, click=0.3, r=r), 0.45)
    return room_loop(buf, r, wet=0.22, t60=1.4)


def events(r):
    buf = np.zeros((N, 2))
    for k in range(BEATS * 2):
        beat = k * 0.5
        name = 'D2' if (k // 8) % 2 == 0 or k % 8 < 6 else 'A2'
        s = drum(hz(name) * 2, 0.22, drop=1.08, body=0.1, click=0.1, r=r)
        place(buf, beat * BEAT, s, 0.8 if k % 2 == 0 else 0.5)
    return room_loop(lp_loop(buf, 900), r, wet=0.12, t60=1.0)


def peak(r):
    buf = np.zeros((N, 2))
    phrase = [(0, 'A5', 1.5), (1.5, 'B5', 0.5), (2, 'D6', 2.0), (4, 'B5', 1.0), (5, 'A5', 1.0), (6, 'F#5', 2.0)]
    for rep in range(4):
        for beat, name, beats in phrase:
            if rep == 3 and beat >= 6:
                name = 'D6'
            place(buf, (rep * 8 + beat) * BEAT, bell(hz(name), max(0.6, beats * 60 / BPM * 1.4), 1.0), 0.55, pan=0.15)
    for b in range(1, BARS + 1):
        for k in (1, 3):
            place(buf, at(b, k), drum(110.0, 0.3, drop=1.35, body=0.14, click=0.5, r=r), 0.6, pan=-0.2)
    return room_loop(buf, r, wet=0.28, t60=1.8)


def ending(r):
    """the calm ending: the line steps down to D, slower each time, over a pad that swells once and lets go"""
    dur = 13.0
    n = int(dur * SR)
    x = pad([hz('D2'), hz('A2'), hz('D3'), hz('F#3'), hz('A3'), hz('E4')], n, r, bright=0.6, voices=4, swell=0.2)
    x = signal.sosfilt(signal.butter(2, 2200, 'low', fs=SR, output='sos'), x, axis=0)
    t = np.arange(n) / SR
    env = np.minimum(1, t / 2.0) * np.minimum(1, (dur - t) / 6.5) ** 1.5
    x *= env[:, None]
    tt = 1.2
    for name, gap in (('A5', 1.0), ('F#5', 1.25), ('E5', 1.55), ('D5', 2.0), ('A4', 2.4), ('D4', 0)):
        s = bell(hz(name), 3.5, 0.6)
        i = int(tt * SR)
        m = min(len(s), n - i)
        x[i:i + m, 0] += 0.34 * s[:m]
        x[i:i + m, 1] += 0.34 * s[:m]
        tt += gap
    return with_room(x, r, wet=0.35, t60=3.0)[:n + SR]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    o = ap.parse_args()
    root = out_dirs(o.out)
    made = 'make/music.py'
    meta = {'bpm': BPM, 'bars': BARS, 'beats': BEATS, 'samples': N}
    stems = [
        ('bed', bed, 'always, once the game has started', 'The bed: a slow D that breathes. No beat of its own.', False),
        ('glide', glide, 'outing:glide (the way home), in place of most of the bed', 'The bed\'s calmer sister: lower and warmer.', False),
        ('ripple', ripple, 'surge tier 1 and above (rowing: run tier 1; a flying animal: steady wing beats in an event)', 'A struck-bar figure in eighths: the first layer the surge brings.', True),
        ('swell', swell, 'surge tier 2 and above', 'A soft low pulse on every beat, and long high notes.', True),
        ('surge', surge, 'surge tier 3', 'Bells in sixteenths, a brush on the off-beats: the top of the surge.', True),
        ('events', events, 'an event of the outing is in hand (event:accept to event:end)', 'A low eighth-note pulse underneath an event.', True),
        ('peak', peak, 'outing:peak (the day\'s biggest event)', 'A bell line over two bars and a soft drum on two and four.', True),
    ]
    for name, fn, when, says, rhythmic in stems:
        x = fn(rng('music', name))
        assert len(x) == N, (name, len(x), N)
        e = {'file': f'music/{name}.ogg', 'group': 'music', 'class': 'music', 'bus': 'music', 'origin': 'synthesised', 'when': when, 'says': says, 'made': made,
             'source': 'original music, composed and synthesised for this game (make/music.py); not generated by a music model',
             'meta': dict(meta, rhythmic=1 if rhythmic else 0)}
        e = save(root, f'music.{name}', normalise(x, -23, loop=True, peak_ceiling_db=-2.0), e, loop=True, kbps=112)
        say(f'  music.{name:8s} {e["lufs"]:6.1f} LUFS  peak {e["peak"]:5.1f}  {e["duration"]:.3f} s  loop {e["loop"]["end"] - e["loop"]["start"]:.5f} s  join {e["meta"]["joinStep"]}  {e["bytes"]} B')
    x = ending(rng('music', 'ending'))
    e = {'file': 'music/ending.ogg', 'group': 'music', 'class': 'music', 'bus': 'music', 'origin': 'synthesised', 'when': 'outing:end, once', 'says': 'The ending: the line comes down to D and the pad lets go.', 'made': made,
         'source': 'original music, composed and synthesised for this game (make/music.py); not generated by a music model', 'meta': {'bpm': 0}}
    e = save(root, 'music.ending', normalise(x, -23, shot=True, peak_ceiling_db=-2.0), e, kbps=112)
    say(f'  music.ending   {e["lufs"]:6.1f} LUFS  peak {e["peak"]:5.1f}  {e["duration"]:.2f} s')


if __name__ == '__main__':
    main()
