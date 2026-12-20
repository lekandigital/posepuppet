#!/usr/bin/env python3
"""The confirmations that are tones: the verb's moves and the small marks of progress.

    python3 tones.py --out=<folder>

All synthesised (synth.py) and labelled so; none is an engine, a propeller or an animal, and none
is water (the water sounds are recordings: recordings.py). They share the music's key (D, with
E F-sharp A B) so that a confirmation is never a wrong note over the bed.

One sentence each, written before it was made (the prompt's rule):
  move.kick        a soft low drum, felt more than heard, that sits on the music's pulse
  move.kick.weak   the same drum with the life taken out: a dull tick that says "counted, barely"
  move.tier.N      a rising run of N+1 small bells: more notes the higher the tier
  move.tier.down   two soft notes stepping down: the surge thinning, without reproach
  move.dive        a low press, as of water closing overhead (the world's top end closes with it)
  move.coil        a held fifth that hangs while the coil is full and asks for nothing
  move.apex        one high, far bell in the quiet at the top of a leap
  move.hop         two quick light bars: a skip
  move.run         three quick rising bells: a chain of three
  move.step        one soft wooden note: the sea trial moved on
  progress.*       each one short phrase with its own contour (see below)
"""
import argparse
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import SR, lowpass, normalise, out_dirs, rng, save, say  # noqa: E402
from synth import bar, bell, drum, hz, pad, with_room  # noqa: E402


def seq(notes, kind=bell, gap=0.09, dur=1.2, bright=1.0, gains=None):
    """notes one after another, each ringing on"""
    n = int((gap * (len(notes) - 1) + dur) * SR)
    x = np.zeros(n)
    for i, name in enumerate(notes):
        s = kind(hz(name), dur, bright)
        at = int(i * gap * SR)
        x[at:at + len(s)] += s * (gains[i] if gains else 1.0)
    return x


def chord(notes, dur, r, bright=0.7):
    n = int(dur * SR)
    x = pad([hz(m) for m in notes], n, r, bright=bright, voices=3, swell=0.15)
    t = np.arange(n) / SR
    env = np.minimum(1, t / 0.35) * np.minimum(1, (dur - t) / (dur * 0.55))
    return x * env[:, None]


def fade_out(x, s=0.25):
    k = min(int(s * SR), len(x))
    w = np.linspace(1, 0, k)
    x = np.array(x)
    if x.ndim == 1:
        x[-k:] *= w
    else:
        x[-k:] *= w[:, None]
    return x


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    o = ap.parse_args()
    root = out_dirs(o.out)
    made = 'make/tones.py'

    def put(sid, x, group, cls, when, says, target=-23, kbps=64, slices=None):
        e = {'file': f'{group}/{sid.split(".", 1)[1].replace(".", "_")}.ogg', 'group': group, 'class': cls, 'bus': 'effects', 'origin': 'synthesised',
             'when': when, 'says': says, 'made': made}
        x = fade_out(x, 0.12)
        e = save(root, sid, normalise(x, target, shot=True) if not slices else x, e, kbps=kbps, slices=slices)
        say(f'  {sid:24s} {e["lufs"]:6.1f} LUFS  peak {e["peak"]:5.1f}  {e["duration"]:.2f} s  {e["bytes"]} B')

    r = rng('tones')
    # ---- the verb
    put('move.kick', drum(146.8, 0.34, drop=1.28, body=0.17, click=0.45, r=rng('kick')), 'moves', 'move',
        'kick (quality 0.3 or better); stroke (rowing, a fourth higher)', 'A soft low drum on the music\'s pulse: every counted kick.')
    put('move.kick.weak', lowpass(drum(146.8, 0.12, drop=1.1, body=0.045, click=0.9, r=rng('weak')), 700), 'moves', 'move',
        'kick with quality under 0.3', 'A dull tick: counted, barely.')
    for tier, notes in ((1, ['A4', 'D5']), (2, ['A4', 'D5', 'F#5']), (3, ['A4', 'D5', 'F#5', 'B5'])):
        put(f'move.tier.{tier}', with_room(seq(notes, bell, gap=0.085, dur=1.1, bright=0.8 + 0.15 * tier), rng('tier', tier), wet=0.22, t60=1.3), 'moves', 'move',
            f'surge:tier up to {tier}; row:run up to {tier}', f'A rising run of {tier + 1} small bells: tier {tier} ({["", "ripple", "swell", "surge"][tier]}).', kbps=96)
    put('move.tier.down', with_room(lowpass(seq(['D5', 'A4'], bar, gap=0.14, dur=0.7, bright=0.5), 2400), rng('down'), wet=0.2, t60=1.1), 'moves', 'move',
        'surge:tier down; row:run down', 'Two soft notes stepping down: the surge thinning.', kbps=96)
    # the dive: a low press. A falling sine under a breath of low noise; nothing of it is above 400 Hz
    n = int(0.75 * SR)
    t = np.arange(n) / SR
    f = 150 * np.exp(-t / 0.5) + 62
    press = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / 0.035) * np.exp(-t / 0.26)
    press += 0.5 * lowpass(rng('dive').standard_normal(n), 300) * np.minimum(1, t / 0.03) * np.exp(-t / 0.2) * 3
    put('move.dive', press, 'moves', 'move', 'dive:start (the squat begins)', 'A low press, as of water closing overhead.')
    # the coil: a held fifth (D4, A4), slow to come and slow to go
    x = chord(['D4', 'A4', 'D5'], 3.5, rng('coil'), bright=0.55)
    put('move.coil', x, 'moves', 'move', 'coil:full, until the stand (cut after 3.2 s)', 'A held fifth that hangs while the coil is full.', target=-25, kbps=96)
    put('move.apex', with_room(bell(hz('A5'), 1.6, 0.6), rng('apex'), wet=0.45, t60=2.2), 'moves', 'move',
        'air:apex of a leap of 1.2 m or more', 'One high, far bell in the quiet at the top of a leap.', kbps=96)
    put('move.hop', seq(['D5', 'F#5'], bar, gap=0.055, dur=0.35, bright=0.9), 'moves', 'move', 'porpoise (a skip)', 'Two quick light bars: a skip.')
    put('move.run', with_room(seq(['F#5', 'A5', 'D6'], bell, gap=0.07, dur=0.9, bright=1.0), rng('run'), wet=0.25, t60=1.2), 'moves', 'move',
        'verb:run (a chain reached a multiple of three)', 'Three quick rising bells: a chain of three.', kbps=96)
    put('move.step', bar(hz('D5'), 0.3, 0.6, 0.6), 'moves', 'move', 'trial:step; body:calibrated', 'One soft wooden note: the sea trial moved on.')

    # ---- places and progress: one short phrase each, its own contour
    def room(x, name, wet=0.28, t60=1.5):
        return with_room(x, rng('room', name), wet=wet, t60=t60)

    P = 'progress'
    put('progress.place', room(lowpass(seq(['A4', 'D5'], bar, gap=0.16, dur=0.9, bright=0.5), 3000), 'place'), P, 'progress', 'place:arrive (a place already found)', 'Two soft notes: somewhere you know.', kbps=96)
    put('progress.place.first', room(seq(['D5', 'F#5', 'A5'], bell, gap=0.15, dur=1.5, bright=0.8), 'first', t60=1.9), P, 'progress', 'place:first', 'Three rising bells left to ring: a place found.', kbps=96)
    for m, notes in ((1, ['D5']), (2, ['D5', 'A5']), (3, ['D5', 'A5', 'D6'])):
        put(f'progress.mark.{m}', room(seq(notes, bell, gap=0.13, dur=1.2, bright=1.0), f'mark{m}'), P, 'progress', f'mark:earned with mark {m}', f'{m} bright bell{"s" if m > 1 else ""}: a mark earned.', kbps=96)
    put('progress.small', room(lowpass(bar(hz('D5'), 0.6, 0.5), 3200), 'small', wet=0.2), P, 'progress', 'event:end with no mark; passage:end', 'One soft note: done.', kbps=96)
    put('progress.offer', room(lowpass(seq(['E5', 'A5'], bell, gap=0.2, dur=1.4, bright=0.5), 5000), 'offer', wet=0.4, t60=2.0), P, 'progress', 'event:offer; passage:start', 'Two airy bells: something is offered.', kbps=96)
    put('progress.rival', room(seq(['B4', 'D5', 'F#5', 'A5'], bar, gap=0.075, dur=0.7, bright=1.0), 'rival'), P, 'progress', 'rival:beaten', 'A quick run up four bars: a rival passed.', kbps=96)
    tide = chord(['D4', 'A4', 'F#5'], 2.2, rng('tide'))
    put('progress.tide', room(tide, 'tide', wet=0.25, t60=1.8), P, 'progress', 'tide:kept; outing:end (lower)', 'A warm chord that swells and goes: the tide kept.', kbps=96)
    lh = chord(['D4', 'A4', 'E5'], 2.6, rng('lh'))
    hi = seq(['B5', 'D6'], bell, gap=0.5, dur=1.4, bright=0.9)
    lh[int(0.5 * SR):int(0.5 * SR) + len(hi), :] += 0.35 * hi[:, None][:len(lh) - int(0.5 * SR)]
    put('progress.lighthouse', room(lh, 'lh', wet=0.3, t60=2.2), P, 'progress', 'tide:lighthouse', 'The chord, and two high bells over it: the lighthouse lit.', kbps=96)
    ch = chord(['D3', 'A3', 'D4', 'F#4'], 3.2, rng('chapter'))
    arp = seq(['D4', 'A4', 'D5', 'F#5', 'A5'], bell, gap=0.16, dur=1.6, bright=0.9)
    ch[int(0.3 * SR):int(0.3 * SR) + len(arp), :] += 0.4 * arp[:, None][:len(ch) - int(0.3 * SR)]
    put('progress.chapter', room(ch, 'chapter', wet=0.3, t60=2.4), P, 'progress', 'chapter:open', 'A low chord and five bells climbing through it: a chapter opens.', kbps=96)
    put('progress.pylon', bar(hz('A5'), 0.25, 0.9, 0.7), P, 'progress', 'fly:pylon, rounded outside', 'A small high tick: a pylon rounded.')
    put('progress.pylon.cut', lowpass(bar(hz('D4'), 0.3, 0.3, 0.9), 900), P, 'progress', 'fly:pylon, cut inside', 'A dull low knock: a pylon cut.')
    # the power ten: ten notes climbing, the tenth a chord (a sprite; the engine picks the slice by the stroke's number)
    steps = ['D4', 'E4', 'F#4', 'A4', 'B4', 'D5', 'E5', 'F#5', 'A5']
    slot = 0.9
    ten = np.zeros((int(slot * 10 * SR) + SR, 2))
    slices = []
    for i, name in enumerate(steps):
        s = normalise(room(bar(hz(name), 0.5, 0.8, 0.6), f'ten{i}', wet=0.15, t60=0.8)[:int(0.8 * SR)], -23, shot=True)
        s = fade_out(s, 0.1)
        ten[int(i * slot * SR):int(i * slot * SR) + len(s)] += s
        slices.append((i * slot, len(s) / SR))
    last = normalise(room(seq(['D5', 'A5', 'D6'], bell, gap=0.02, dur=1.3, bright=1.0), 'ten9', wet=0.3, t60=1.5)[:int(1.7 * SR)], -21, shot=True)
    last = fade_out(last, 0.2)
    ten[int(9 * slot * SR):int(9 * slot * SR) + len(last)] += last
    slices.append((9 * slot, len(last) / SR))
    ten = ten[:int(9 * slot * SR) + len(last)]
    put('progress.ten', ten, P, 'progress', 'row:powerten, one slice for each of the ten strokes', 'Ten notes climbing, the tenth a chord: a power ten.', kbps=96, slices=slices)


if __name__ == '__main__':
    main()
