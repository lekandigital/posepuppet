#!/usr/bin/env python3
"""Measure a render (make/render.mjs writes <name>.wav and <name>.json): the checks that stand in
for listening, since nobody here can hear.

    python3 measure.py summary <folder> [--out=summary.json]     every render: loudness, peak, how often the safety is touched
    python3 measure.py picture <folder>/<name> [--out=<png>]     spectrogram with its loudness curve and its events marked
    python3 measure.py lines <folder>/<name> --craft=m33         an engine sweep: are the firing and blade lines where the mechanics put them, and smooth?
    python3 measure.py pass <folder>/<name> --craft=m33          a pass: does the pitch shift by what the speed predicts?
    python3 measure.py unstick <folder>/<name>                   a sortie: does the water stop at craft:takeoff, and come back at the touch?
    python3 measure.py views <folder>/<a> <folder>/<b>           the same sortie from the cockpit and from outside: do the two mixes differ?
    python3 measure.py order <folder>/<name>                     are the moves' confirmations audible over what is under them?

Loudness is ITU-R BS.1770 K-weighted (common.py): momentary over 400 ms, short-term over 3 s.
What these show is level, spectrum and timing. None of them shows that anything sounds good.
"""
import argparse
import glob
import json
import os
import sys

import numpy as np
from scipy import signal
from scipy.io import wavfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import SR, kweight, true_peak_db  # noqa: E402

FULL = {'m33': (2200, 2200, 2), 's6b': (3200, 1770, 2), 'mc72': (3300, 1950, 2)}  # engine rpm, propeller rpm, blades of one propeller: prompt 04's ENGINES
# the soft safety at the end of the graph is a straight line below this level (graph/core.ts SAFETY_KNEE)
KNEE = 0.5


def load(base):
    sr, x = wavfile.read(base + '.wav')
    assert sr == SR, sr
    x = x.astype(np.float64) / 32768.0
    meta = json.load(open(base + '.json')) if os.path.exists(base + '.json') else {}
    return x, meta


def curve(x, win, hop):
    """K-weighted loudness over a sliding window, LUFS"""
    y = kweight(x)
    p = np.sum(y * y, axis=1) if y.ndim == 2 else y * y
    c = np.concatenate([[0.0], np.cumsum(p)])
    n, h = int(win * SR), int(hop * SR)
    idx = np.arange(0, max(1, len(p) - n), h)
    ms = (c[idx + n] - c[idx]) / n
    return idx / SR + win / 2, -0.691 + 10 * np.log10(np.maximum(ms, 1e-12))


def summarise(base):
    x, meta = load(base)
    t, mom = curve(x, 0.4, 0.1)
    _, short = curve(x, 3.0, 1.0)
    on = mom[mom > -60]
    integrated = -0.691 + 10 * np.log10(max(np.mean(10 ** ((on + 0.691) / 10)), 1e-12)) if len(on) else -99
    a = np.abs(x)
    return {
        'name': os.path.basename(base), 'seconds': round(len(x) / SR, 1), 'integratedLufs': round(float(integrated), 1),
        'momentaryMax': round(float(mom.max()), 1), 'shortTermMax': round(float(short.max()), 1), 'shortTerm95': round(float(np.percentile(short, 95)), 1), 'shortTermMedian': round(float(np.median(short)), 1),
        'truePeakDb': round(true_peak_db(x), 2), 'samplePeakDb': round(float(20 * np.log10(max(a.max(), 1e-9))), 2),
        'clipped': int(np.sum(a >= 0.99997)), 'aboveSafetyKneePct': round(float(100 * np.mean(a > KNEE)), 4),
        'secondsWithin1dbOfCeiling': round(float(np.sum(short > short.max() - 1.0)), 0),
        'sourcesAtEnd': (meta.get('census') or {}).get('sources'), 'started': (meta.get('census') or {}).get('started'), 'ended': (meta.get('census') or {}).get('ended'), 'unknown': meta.get('unknown'),
    }


def trace_series(meta, path):
    """a value from the trace over time: path like 'seaplane.rev' or 'seaplane.water.wash'"""
    ts, vs = [], []
    for row in meta.get('trace', []):
        v = row['state']
        for k in path.split('.'):
            v = v.get(k) if isinstance(v, dict) else None
            if v is None:
                break
        if isinstance(v, (int, float)):
            ts.append(row['t'])
            vs.append(float(v))
    return np.array(ts), np.array(vs)


def stft(x, n=16384, hop=2400):
    m = x.mean(axis=1) if x.ndim == 2 else x
    f, t, z = signal.stft(m, SR, nperseg=n, noverlap=n - hop, window='hann', boundary=None)
    return f, t, np.abs(z)


def ridge(f, mag, want, tol=0.06, stand=8.0):
    """the strongest line within tol of an expected frequency, frame by frame; only where a line
    really stands out of what is round it (by `stand` dB over the median of the band searched)"""
    out = np.full(len(want), np.nan)
    for i, w in enumerate(want):
        if not np.isfinite(w) or w < 12:
            continue
        lo, hi = np.searchsorted(f, w * (1 - tol)), np.searchsorted(f, w * (1 + tol)) + 1
        if hi - lo < 2:
            continue
        k = lo + int(np.argmax(mag[lo:hi, i]))
        if 20 * np.log10((mag[k, i] + 1e-12) / (np.median(mag[lo:hi, i]) + 1e-12)) < stand:
            continue
        if 0 < k < len(f) - 1 and mag[k, i] >= mag[k - 1, i] and mag[k, i] >= mag[k + 1, i]:  # parabolic refinement
            a, b, c = np.log(mag[k - 1, i] + 1e-12), np.log(mag[k, i] + 1e-12), np.log(mag[k + 1, i] + 1e-12)
            d = 0.5 * (a - c) / (a - 2 * b + c) if (a - 2 * b + c) != 0 else 0
            out[i] = f[k] + d * (f[1] - f[0])
        # (a strongest point that is not a peak is the skirt of a line outside the band searched: not counted)
    return out


def cmd_lines(o):
    x, meta = load(o.base)
    eng, prop, blades = FULL[o.craft]
    tt, rev = trace_series(meta, 'seaplane.rev')
    _, dop = trace_series(meta, 'seaplane.doppler')
    f, t, mag = stft(x)
    r = np.interp(t, tt, rev) * np.interp(t, tt, dop)
    res = {'name': os.path.basename(o.base), 'craft': o.craft}
    for name, hz_full in (('firing', eng / 60 * 6), ('firing x2', eng / 60 * 12), ('blade', prop / 60 * blades), ('blade x2', prop / 60 * blades * 2)):
        want = hz_full * r
        got = ridge(f, mag, want)
        # the engine under power is the up-sweep (3 to 22 s of the sweep sequence); coming back down on a closed
        # throttle the firing is weak and uneven by design, and its line is not there to be tracked
        ok = np.isfinite(got) & (want > 25) & (t > o.t0) & (t < min(o.t1, t.max() - 2))
        cents = 1200 * np.log2(got[ok] / want[ok])
        # smoothness: the line's own movement from frame to frame, less the movement the telemetry asked for
        step = np.abs(np.diff(cents))
        if ok.sum() < 20:
            res[name] = {'atFullHz': round(hz_full, 2), 'frames': int(ok.sum()), 'note': 'the line does not stand out of its surroundings often enough to be tracked'}
            continue
        res[name] = {'atFullHz': round(hz_full, 2), 'frames': int(ok.sum()), 'ofFrames': int(((want > 25) & (t > o.t0) & (t < min(o.t1, t.max() - 2))).sum()), 'medianOffCents': round(float(np.median(np.abs(cents))), 1), 'p95OffCents': round(float(np.percentile(np.abs(cents), 95)), 1),
                     'worstJumpCents': round(float(step.max()), 1) if len(step) else None, 'p95JumpCents': round(float(np.percentile(step, 95)), 1) if len(step) else None}
    print(json.dumps(res))
    return res


def cmd_pass(o):
    x, meta = load(o.base)
    eng, prop, blades = FULL[o.craft]
    tt, rev = trace_series(meta, 'seaplane.rev')
    _, dop = trace_series(meta, 'seaplane.doppler')
    _, dist = trace_series(meta, 'seaplane.distance')
    f, t, mag = stft(x, n=8192, hop=1200)
    r, d = np.interp(t, tt, rev), np.interp(t, tt, dop)
    res = {'name': os.path.basename(o.base), 'craft': o.craft, 'predictedMax': round(float(dop.max()), 4), 'predictedMin': round(float(dop.min()), 4), 'closestM': round(float(dist.min()), 0)}
    best = None
    for name, hz in (('blade x2', prop / 60 * blades * 2), ('blade x3', prop / 60 * blades * 3), ('firing', eng / 60 * 6), ('firing x2', eng / 60 * 12)):
        want = hz * r * d
        got = ridge(f, mag, want, tol=0.04)
        ok = np.isfinite(got) & (t > 1.5) & (t < t.max() - 1.5)
        if ok.sum() < 10:
            continue
        ratio = got[ok] / (hz * r[ok])
        err = 100 * (ratio / d[ok] - 1)
        row = {'line': name, 'frames': int(ok.sum()), 'heardMax': round(float(np.percentile(ratio, 99)), 4), 'heardMin': round(float(np.percentile(ratio, 1)), 4), 'medianErrPct': round(float(np.median(np.abs(err))), 2), 'p95ErrPct': round(float(np.percentile(np.abs(err), 95)), 2)}
        if best is None or row['medianErrPct'] < best['medianErrPct']:
            best = row
    res['measured'] = best
    # level and top end with distance: far out against abeam
    tm, mom = curve(x, 0.4, 0.1)
    far, near = mom[(tm > 1.2) & (tm < 2.2)].mean(), mom.max()
    res['abeamOverFarDb'] = round(float(near - far), 1)
    hi = np.sum(mag[(f > 4000), :] ** 2, axis=0) / np.maximum(np.sum(mag[(f > 100), :] ** 2, axis=0), 1e-18)
    res['shareAbove4kFar'] = round(float(np.mean(hi[(t > 1.2) & (t < 2.2)])), 4)
    res['shareAbove4kAbeam'] = round(float(hi[np.argmax(np.sum(mag ** 2, axis=0))]), 4)
    # which ear: left before she passes, right after
    if x.ndim == 2:
        k = len(x) // 2
        res['leftMinusRightDbComing'] = round(float(10 * np.log10(np.mean(x[2 * SR:k - SR, 0] ** 2) / max(np.mean(x[2 * SR:k - SR, 1] ** 2), 1e-18))), 1)
        res['leftMinusRightDbGoing'] = round(float(10 * np.log10(np.mean(x[k + SR:-3 * SR, 0] ** 2) / max(np.mean(x[k + SR:-3 * SR, 1] ** 2), 1e-18))), 1)
    print(json.dumps(res))
    return res


def event_times(meta, type_):
    return [h['t'] for h in meta.get('heard', []) if h['type'] == type_]


def cmd_unstick(o):
    x, meta = load(o.base)
    at = event_times(meta, 'craft:takeoff')
    # the scripted sorties publish fly:touch; the game, played, published craft:alight (a smooth arrival has no skip)
    touch = sorted(t for t in event_times(meta, 'fly:touch') + event_times(meta, 'craft:alight') if at and t > at[0])
    res = {'name': os.path.basename(o.base), 'takeoffAt': at[0] if at else None, 'touchAt': touch[0] if touch else None}
    if not at:
        print(json.dumps(res))
        return res
    T = at[0]
    for key in ('lap', 'wash', 'spray'):
        tt, v = trace_series(meta, f'seaplane.water.{key}')
        res[key] = {'before': round(float(v[(tt > T - 1.0) & (tt < T - 0.05)].max()), 3) if np.any((tt > T - 1) & (tt < T - 0.05)) else None, 'maxAfter': round(float(v[(tt > T + 0.11) & (tt < (touch[0] if touch else T + 30) - 0.2)].max()), 4)}
    slaps = [h['t'] for h in meta.get('heard', []) if 'sea.slap' in h.get('ids', [])]
    slap_log = [h['t'] for h in meta.get('heard', []) if h['type'] == 'frame']  # (slaps are frame-driven and not in the event list)
    res['waterEventsInTheAir'] = len([t for t in slaps if T < t < (touch[0] if touch else 1e9)]) + len(slap_log) * 0
    # in the sound itself: the band where spray and wash live (2 to 9 kHz), the second before against the second after
    m = x.mean(axis=1) if x.ndim == 2 else x
    band = signal.sosfiltfilt(signal.butter(4, [2000, 9000], 'band', fs=SR, output='sos'), m)
    def db(a, b):
        seg = band[int(a * SR):int(b * SR)]
        return 10 * np.log10(max(np.mean(seg * seg), 1e-18))
    # Three windows, named for what they are. (Until 2026-12-20 the middle one was called 'first100msAfterDb' and the
    # record quoted dropDb as the fall "within a tenth of a second": it is the fall to the second that BEGINS a fifth
    # of a second after. The fall already there in the second tenth is the smaller figure, dropByATenthDb.)
    b = {'secondBeforeDb': round(db(T - 1.0, T - 0.02), 1), 'from100To200msAfterDb': round(db(T + 0.1, T + 0.2), 1), 'secondFrom200msAfterDb': round(db(T + 0.2, T + 1.2), 1)}
    b['dropByATenthDb'] = round(b['secondBeforeDb'] - b['from100To200msAfterDb'], 1)
    b['dropDb'] = round(b['secondBeforeDb'] - b['secondFrom200msAfterDb'], 1)
    res['band2to9kHz'] = b
    if touch:
        K = touch[0]
        res['band2to9kHzAtTouch'] = {'secondBeforeDb': round(db(K - 1.0, K - 0.02), 1), 'secondAfterDb': round(db(K + 0.05, K + 1.05), 1)}
        res['band2to9kHzAtTouch']['riseDb'] = round(res['band2to9kHzAtTouch']['secondAfterDb'] - res['band2to9kHzAtTouch']['secondBeforeDb'], 1)
    print(json.dumps(res))
    return res


def cmd_views(o):
    xa, ma = load(o.base)
    xb, mb = load(o.other)
    n = min(len(xa), len(xb))
    res = {'a': os.path.basename(o.base), 'b': os.path.basename(o.other)}
    # the same ten seconds of cruise in both (the sortie's cruise is 46 to 58 s)
    a, b = xa[int(48 * SR):int(57 * SR)], xb[int(48 * SR):int(57 * SR)]
    def third(x):
        m = x.mean(axis=1)
        f, p = signal.welch(m, SR, nperseg=8192)
        bands = [(40, 160), (160, 630), (630, 2500), (2500, 10000)]
        return [round(float(10 * np.log10(max(np.sum(p[(f >= lo) & (f < hi)]), 1e-18))), 1) for lo, hi in bands]
    def width(x):
        mid, side = x.mean(axis=1), (x[:, 0] - x[:, 1]) / 2
        return round(float(10 * np.log10(max(np.mean(side ** 2), 1e-18) / max(np.mean(mid ** 2), 1e-18))), 1)
    res['bandsDb_40_160_630_2500_10k'] = {'a': third(a), 'b': third(b), 'aMinusB': [round(p - q, 1) for p, q in zip(third(a), third(b))]}
    res['sideOverMidDb'] = {'a': width(a), 'b': width(b)}
    res['levelDb'] = {'a': round(float(10 * np.log10(np.mean(a ** 2))), 1), 'b': round(float(10 * np.log10(np.mean(b ** 2))), 1)}
    _ = n
    print(json.dumps(res))
    return res


def cmd_order(o):
    """a confirmation over what is under it: the momentary loudness at each kick, tier and entry against the second before it"""
    x, meta = load(o.base)
    t, mom = curve(x, 0.15, 0.01)
    res = {'name': os.path.basename(o.base), 'events': {}}
    for type_ in ('kick', 'surge:tier', 'burst', 'entry', 'stroke', 'row:catch', 'mark:earned'):
        rises = []
        for at in event_times(meta, type_):
            before = mom[(t > at - 0.6) & (t < at - 0.08)]
            after = mom[(t > at + 0.02) & (t < at + 0.35)]
            if len(before) and len(after):
                rises.append(float(after.max() - np.median(before)))
        if rises:
            res['events'][type_] = {'n': len(rises), 'medianRiseDb': round(float(np.median(rises)), 1), 'leastRiseDb': round(float(np.min(rises)), 1)}
    print(json.dumps(res))
    return res


def cmd_phases(o):
    """a long render by its parts: --marks=name:from:to,... (seconds). Loudness, peak and the engine's own level in each."""
    x, meta = load(o.base)
    t, mom = curve(x, 0.4, 0.1)
    ts, short = curve(x, 3.0, 1.0)
    a = np.abs(x)
    rows = []
    marks = [m.split(':') for m in o.marks.split(',') if m] or [['all', '0', str(len(x) / SR)]]
    for name, a0, a1 in marks:
        a0, a1 = float(a0), float(a1)
        sel = (t >= a0) & (t < a1) & (mom > -60)
        seg = a[int(a0 * SR):int(a1 * SR)]
        integ = -0.691 + 10 * np.log10(max(np.mean(10 ** ((mom[sel] + 0.691) / 10)), 1e-12)) if sel.any() else -99
        s3 = short[(ts >= a0) & (ts < a1)]
        row = {'part': name, 'from': a0, 'to': a1, 'integratedLufs': round(float(integ), 1), 'shortTermMax': round(float(s3.max()), 1) if len(s3) else None,
               'first10sLufs': None, 'last10sLufs': None, 'samplePeakDb': round(float(20 * np.log10(max(seg.max(), 1e-9))), 2) if len(seg) else None, 'clipped': int(np.sum(seg >= 0.99997))}
        for key, b0, b1 in (('first10sLufs', a0, min(a1, a0 + 10)), ('last10sLufs', max(a0, a1 - 10), a1)):
            q = (t >= b0) & (t < b1) & (mom > -60)
            row[key] = round(float(-0.691 + 10 * np.log10(max(np.mean(10 ** ((mom[q] + 0.691) / 10)), 1e-12))), 1) if q.any() else None
        for path in ('seaplane.rev', 'seaplane.eased', 'seaplane.open'):
            tt, v = trace_series(meta, path)
            q = (tt >= a0) & (tt < a1)
            if q.any():
                row[path.split('.')[1]] = [round(float(v[q][0]), 3), round(float(v[q][-1]), 3)]
        rows.append(row)
        print(json.dumps(row))
    if o.out:
        json.dump(rows, open(o.out, 'w'), indent=1)
    return rows


def cmd_picture(o):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    x, meta = load(o.base)
    m = x.mean(axis=1) if x.ndim == 2 else x
    f, t, z = signal.stft(m, SR, nperseg=4096, noverlap=4096 - 1024, window='hann')
    db = 20 * np.log10(np.abs(z) + 1e-9)
    for dark in (False, True):
        plt.style.use('dark_background' if dark else 'default')
        fig, ax = plt.subplots(2, 1, figsize=(15, 7.5), gridspec_kw={'height_ratios': [3, 1]}, sharex=True)
        top = db.max()
        ax[0].pcolormesh(t, f, db, vmin=top - 85, vmax=top, cmap='magma', shading='auto', rasterized=True)
        ax[0].set_yscale('log')
        ax[0].set_ylim(25, 16000)
        ax[0].set_ylabel('Hz')
        ax[0].set_title(f'{os.path.basename(o.base)}: spectrogram and momentary loudness (events marked)', loc='left')
        marks = [(h['t'], h['type']) for h in meta.get('heard', []) if h['type'] not in ('kick', 'bird:beat', 'row:catch', 'row:release', 'stroke', 'frame')]
        last = -9
        for at, name in marks:
            ax[0].axvline(at, color='cyan' if dark else 'white', lw=0.6, alpha=0.7)
            if at - last > t.max() / 40:
                ax[0].text(at, 15000, name, rotation=90, va='top', ha='right', fontsize=7, color='white')
                last = at
        tm, mom = curve(x, 0.4, 0.1)
        ax[1].plot(tm, mom, lw=0.9)
        ax[1].set_ylim(-60, -5)
        ax[1].set_ylabel('LUFS (400 ms)')
        ax[1].set_xlabel('seconds')
        ax[1].grid(alpha=0.3)
        fig.tight_layout()
        out = (o.out or o.base) + ('-dark.png' if dark else '.png')
        fig.savefig(out, dpi=80)
        plt.close(fig)
    print(json.dumps({'picture': (o.out or o.base) + '.png', 'dark': (o.out or o.base) + '-dark.png'}))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd', choices=['summary', 'picture', 'lines', 'pass', 'unstick', 'views', 'order', 'phases'])
    ap.add_argument('base')
    ap.add_argument('other', nargs='?')
    ap.add_argument('--craft', default='m33')
    ap.add_argument('--out', default='')
    ap.add_argument('--from', dest='t0', type=float, default=3.0, help='lines: the window in which the engine is under power (the sweep sequence: 3 to 22 s)')
    ap.add_argument('--to', dest='t1', type=float, default=22.0)
    ap.add_argument('--marks', default='', help='phases: name:from:to,...')
    o = ap.parse_args()
    if o.cmd == 'summary':
        rows = [summarise(p[:-4]) for p in sorted(glob.glob(os.path.join(o.base, '*.wav')))]
        for r in rows:
            print(f'{r["name"]:26s} {r["seconds"]:6.1f} s  int {r["integratedLufs"]:6.1f}  mom max {r["momentaryMax"]:6.1f}  3s max {r["shortTermMax"]:6.1f} med {r["shortTermMedian"]:6.1f}  TP {r["truePeakDb"]:6.2f}  clipped {r["clipped"]:4d}  >knee {r["aboveSafetyKneePct"]:7.4f}%  src@end {r["sourcesAtEnd"]}')
        if o.out:
            json.dump(rows, open(o.out, 'w'), indent=1)
    else:
        globals()['cmd_' + o.cmd](o)


if __name__ == '__main__':
    main()
