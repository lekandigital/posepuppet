#!/usr/bin/env python3
"""A narrated outing against the same outing without narration: what each line does to the mix.

    python3 narration-measure.py --on=<render with narration> --off=<the same sequence rendered with narration off>
                                 --manifest=<manifest.json> [--out=<report.json>]

Both are renders of one scripted outing through the real driver (make/render.mjs), from the same seed, so
away from a line they are the same sound sample for sample; this checks that first. Then, for each line:

  how far it stands over what is under it   the level between 300 Hz and 4 kHz (where speech is) with the line,
                                            against the same seconds without it; and the same for its last
                                            half second, where a reading goes quiet
  how long the music takes to come back     seconds after the line's end until the two renders are within half
                                            a decibel of each other again

It measures a mix. It does not say a line is well read.
"""
import argparse
import json
import os
import sys

import numpy as np
from scipy import signal
from scipy.io import wavfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import SR, kweight  # noqa: E402


def load(base):
    sr, x = wavfile.read(base + '.wav')
    assert sr == SR
    x = x.astype(np.float64) / (32768.0 if x.dtype == np.int16 else 1.0)
    return (x.mean(axis=1) if x.ndim == 2 else x), json.load(open(base + '.json'))


def db(x):
    return float(10 * np.log10(max(np.mean(x * x), 1e-18)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--on', required=True)
    ap.add_argument('--off', required=True)
    ap.add_argument('--manifest', required=True)
    ap.add_argument('--out', default='')
    o = ap.parse_args()
    if o.out and os.path.exists(o.out):
        raise SystemExit(f'REFUSED: {o.out} exists (nothing is overwritten)')
    man = json.load(open(o.manifest))['sounds']
    on, meta = load(o.on)
    off, _ = load(o.off)
    n = min(len(on), len(off))
    on, off = on[:n], off[:n]
    lines = [(h['t'], [i for i in h['ids'] if i.startswith('voice.')][0]) for h in meta['heard'] if any(i.startswith('voice.') for i in h['ids'])]
    speech = signal.butter(4, [300, 4000], 'band', fs=SR, output='sos')
    son, soff = signal.sosfilt(speech, on), signal.sosfilt(speech, off)
    kon, koff = kweight(on), kweight(off)
    if kon.ndim == 2:
        kon, koff = kon[:, 0], koff[:, 0]
    seg = lambda x, a, b: x[int(a * SR):int(b * SR)]  # noqa: E731
    # away from every line the two renders must be one sound
    quiet = [(a, b) for a, b in [(8, 26), (110, 122)] if all(not (t - 1 < b and t + man[i]['duration'] + 6 > a) for t, i in lines)]
    same = max((db(seg(on, a, b) - seg(off, a, b)) - db(seg(off, a, b))) for a, b in quiet) if quiet else None
    rows = []
    for asked, sid in lines:
        d = man[sid]['duration']
        # when the line really begins: a cue may be asked for and begin a moment later (the line about a flat entry
        # waits for the splash). The voice is what differs between the two renders in the speech band.
        dv = seg(son, asked, asked + d + 2.5) - seg(soff, asked, asked + d + 2.5)
        env = np.sqrt(signal.fftconvolve(dv * dv, np.ones(960) / 960, mode='same'))
        t = asked + float(np.argmax(env > 0.25 * np.max(env))) / SR
        over = db(seg(son, t, t + d)) - db(seg(soff, t, t + d))
        tail = db(seg(son, t + d - 0.5, t + d)) - db(seg(soff, t + d - 0.5, t + d))
        # the music's way back: the first moment after the line from which the two stay within half a decibel
        back = None
        for k in range(0, 80):
            a = t + d + k * 0.1
            w = [db(seg(kon, a + j * 0.1, a + j * 0.1 + 0.4)) - db(seg(koff, a + j * 0.1, a + j * 0.1 + 0.4)) for j in range(6)]
            if all(abs(x) < 0.5 for x in w):
                back = round(k * 0.1, 1)
                break
        held = db(seg(kon, t + d + 0.05, t + d + 0.35)) - db(seg(koff, t + d + 0.05, t + d + 0.35))
        rows.append({'line': sid, 'askedAt': round(asked, 1), 'beginsAfterSeconds': round(t - asked, 2), 'seconds': round(d, 2), 'overWhatIsUnderItDb': round(over, 1), 'lastHalfSecondOverDb': round(tail, 1),
                     'bedJustAfterTheLineDb': round(held, 1), 'musicBackAfterSeconds': back})
        print(json.dumps(rows[-1]))
    kk = kon[np.abs(kon) > 0]
    report = {'on': os.path.basename(o.on), 'off': os.path.basename(o.off), 'sameAwayFromLinesDb': None if same is None else round(same, 1), 'lines': rows,
              'peakDb': round(float(20 * np.log10(np.max(np.abs(on)))), 2), 'clipped': int(np.sum(np.abs(on) >= 0.99997)), 'wholeLevelDb': round(db(kk) - 0.691, 1)}
    print(json.dumps({k: v for k, v in report.items() if k != 'lines'}))
    if o.out:
        json.dump(report, open(o.out, 'w'), indent=1)


if __name__ == '__main__':
    main()
