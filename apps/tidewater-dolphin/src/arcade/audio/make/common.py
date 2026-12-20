"""Shared by every script in this folder: reading and writing sound, measuring it, and recording
what was made.

These scripts make the arcade layer's sound files. They run on the box's CPU (numpy, scipy,
ffmpeg), never while the game runs, and everything they produce is a file: the shipped .ogg under
public/audio/arcade/ and one JSON fragment per sound under manifest.d/, which manifest.py gathers
into manifest.json and CREDITS.md. Each is deterministic (fixed seeds), so a synthesised sound's
master is its script.

Format: Opus in Ogg at 48 kHz. Proven sample-exact in Safari 26.5 and Chrome 149 on 2026-12-09
(format-probe/). A loop is written with a copy of its own tail before it and its own head after
it, and the manifest gives the region between: the codec's edges never fall inside what repeats.
"""
import json
import os
import subprocess
import sys

import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 48000
PAD = 4800  # samples of wrap-around either side of a loop (0.1 s)


def out_dirs(root):
    os.makedirs(root, exist_ok=True)
    os.makedirs(os.path.join(root, 'manifest.d'), exist_ok=True)
    os.makedirs(os.path.join(root, 'masters'), exist_ok=True)
    return root


# ------------------------------------------------------------------ measuring (ITU-R BS.1770 K-weighting at 48 kHz)

_K1_B = [1.53512485958697, -2.69169618940638, 1.19839281085285]
_K1_A = [1.0, -1.69065929318241, 0.73248077421585]
_K2_B = [1.0, -2.0, 1.0]
_K2_A = [1.0, -1.99004745483398, 0.99007225036621]


def kweight(x):
    y = signal.lfilter(_K1_B, _K1_A, x, axis=0)
    return signal.lfilter(_K2_B, _K2_A, y, axis=0)


def _as2d(x):
    x = np.asarray(x, dtype=np.float64)
    return x[:, None] if x.ndim == 1 else x


def loudness(x, loop=False):
    """LUFS of a whole signal (ungated). For a loop the filter is run round it twice so its start is settled."""
    x = _as2d(x)
    if loop:
        y = kweight(np.concatenate([x, x], axis=0))[len(x):]
    else:
        y = kweight(x)
    ms = float(np.sum(np.mean(y * y, axis=0)))
    return -0.691 + 10 * np.log10(max(ms, 1e-12))


def momentary_max(x, win=0.4, hop=0.05):
    """The loudest 400 ms (LUFS): what a one-shot is measured by. A sound shorter than the window
    is measured over the window (as an ear integrates it), which is why a click reads quiet."""
    x = _as2d(x)
    n = int(win * SR)
    if len(x) < n:
        x = np.concatenate([x, np.zeros((n - len(x), x.shape[1]))], axis=0)
    y = kweight(np.concatenate([x, np.zeros((n, x.shape[1]))], axis=0))
    p = np.sum(y * y, axis=1)
    c = np.concatenate([[0.0], np.cumsum(p)])
    h = int(hop * SR)
    best = 0.0
    for i in range(0, len(p) - n + 1, h):
        best = max(best, (c[i + n] - c[i]) / n)
    return -0.691 + 10 * np.log10(max(best, 1e-12))


def true_peak_db(x):
    x = _as2d(x)
    up = signal.resample_poly(x, 4, 1, axis=0)
    return 20 * np.log10(max(float(np.max(np.abs(up))), 1e-9))


def normalise(x, target_lufs, loop=False, peak_ceiling_db=-1.0, shot=False):
    """Scale to a loudness, then down again if the true peak would pass the ceiling."""
    l = momentary_max(x) if shot else loudness(x, loop)
    y = x * 10 ** ((target_lufs - l) / 20)
    pk = true_peak_db(y)
    if pk > peak_ceiling_db:
        y = y * 10 ** ((peak_ceiling_db - pk) / 20)
    return y


# ------------------------------------------------------------------ building blocks

def rng(*key):
    """A generator seeded from words: the same sound every time the script runs."""
    h = 2166136261
    for k in key:
        for ch in str(k):
            h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return np.random.default_rng(h)


def periodic_noise(n, r, lo=None, hi=None, slope=0.0):
    """Noise that repeats exactly every n samples (made in the frequency domain), band-limited,
    with a spectral slope in dB per octave (0 white, -3 pink). Unit RMS."""
    f = np.fft.rfftfreq(n, 1 / SR)
    mag = np.ones_like(f)
    mag[0] = 0
    with np.errstate(divide='ignore'):
        if slope:
            mag[1:] *= (f[1:] / 1000.0) ** (slope / 6.0)
    if lo:
        mag *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-6)) ** 8)
    if hi:
        mag *= 1 / np.sqrt(1 + (f / hi) ** 8)
    ph = r.uniform(0, 2 * np.pi, len(f))
    x = np.fft.irfft(mag * np.exp(1j * ph), n)
    return x / max(np.sqrt(np.mean(x * x)), 1e-12)


def add_wrapped(buf, at, pulse, gain=1.0):
    """Add a pulse into a loop buffer at a fractional sample position, wrapping round the end."""
    n = len(buf)
    i = int(np.floor(at))
    frac = at - i
    m = len(pulse)
    idx = (i + np.arange(m + 1)) % n
    # linear interpolation of the fractional delay
    np.add.at(buf, idx[:-1], pulse * (gain * (1 - frac)))
    np.add.at(buf, idx[1:], pulse * (gain * frac))


def fade_edges(x, ms=4.0):
    x = np.array(x, dtype=np.float64)
    k = min(int(SR * ms / 1000), len(x) // 2)
    if k > 0:
        w = 0.5 - 0.5 * np.cos(np.pi * np.arange(k) / k)
        if x.ndim == 1:
            x[:k] *= w
            x[-k:] *= w[::-1]
        else:
            x[:k] *= w[:, None]
            x[-k:] *= w[::-1][:, None]
    return x


def lowpass(x, hz, order=2):
    sos = signal.butter(order, min(hz, SR * 0.49), 'low', fs=SR, output='sos')
    return signal.sosfilt(sos, x, axis=0)


def highpass(x, hz, order=2):
    sos = signal.butter(order, hz, 'high', fs=SR, output='sos')
    return signal.sosfilt(sos, x, axis=0)


def bandpass(x, lo, hi, order=2):
    sos = signal.butter(order, [lo, min(hi, SR * 0.49)], 'band', fs=SR, output='sos')
    return signal.sosfilt(sos, x, axis=0)


def loop_filter(x, sos):
    """Filter a loop so that it still loops: run the filter round it twice, keep the second lap."""
    y = signal.sosfilt(sos, np.concatenate([x, x], axis=0), axis=0)
    return y[len(x):]


# ------------------------------------------------------------------ writing

def _write_wav(path, x):
    x = _as2d(x)
    wavfile.write(path, SR, np.clip(x, -1, 1).astype(np.float32))


def _encode(wav, ogg, kbps):
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-nostdin', '-i', wav, '-c:a', 'libopus', '-b:a', f'{kbps}k',
                    '-vbr', 'on', '-application', 'audio', '-ar', '48000', ogg], check=True)


def _decoded(ogg):
    """What a browser will hear: the shipped file, decoded."""
    p = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-nostdin', '-i', ogg, '-f', 'f32le', '-'], capture_output=True, check=True)
    ch = int(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels', '-of', 'csv=p=0', ogg],
                            capture_output=True, text=True, check=True).stdout.strip())
    a = np.frombuffer(p.stdout, dtype=np.float32).astype(np.float64)
    return a.reshape(-1, ch)


def save(root, sid, x, entry, loop=False, kbps=None, slices=None):
    """Write one sound: the master (masters/<file>.wav), the shipped file (<file>.ogg) and its
    manifest fragment. `entry` carries the manifest fields the script knows (file, group, class,
    kind, bus, when, says, origin, made, meta …); the measured ones are filled here from the file
    as shipped. Returns the entry."""
    x = _as2d(x)
    ch = x.shape[1]
    rel = entry['file']
    ogg = os.path.join(root, rel)
    wav = os.path.join(root, 'masters', os.path.splitext(rel)[0] + '.wav')
    os.makedirs(os.path.dirname(ogg), exist_ok=True)
    os.makedirs(os.path.dirname(wav), exist_ok=True)
    if loop:
        n = len(x)
        reps = int(np.ceil(PAD / n)) + 1
        tiled = np.concatenate([x] * (reps * 2 + 1), axis=0)
        mid = reps * n
        y = tiled[mid - PAD: mid + n + PAD]
        entry['loop'] = {'start': PAD / SR, 'end': (PAD + n) / SR}
    else:
        y = x
    _write_wav(wav, y)
    _encode(wav, ogg, kbps or (96 if ch == 2 else 64))
    d = _decoded(ogg)
    if abs(len(d) - len(y)) > 1:
        raise SystemExit(f'{sid}: decoded length {len(d)} is not the master\'s {len(y)}')
    if loop:
        body = d[PAD:PAD + len(x)]
        entry['lufs'] = round(loudness(body, loop=True), 2)
        # the click a loop would make at its join: the step across it against the steps beside it
        j = np.abs(d[PAD + len(x)] - d[PAD + len(x) - 1])
        k = np.abs(np.diff(d[PAD + len(x) - 240: PAD + len(x) + 240], axis=0))
        entry.setdefault('meta', {})['joinStep'] = round(float(np.max(j) / max(np.percentile(k, 99), 1e-9)), 2)
    elif slices:
        entry['slices'] = [[round(a, 4), round(b, 4)] for a, b in slices]
        entry['lufs'] = round(max(momentary_max(d[int(a * SR): int((a + b) * SR)]) for a, b in slices), 2)
    else:
        entry['lufs'] = round(momentary_max(d), 2)
    entry['peak'] = round(true_peak_db(d), 2)
    entry['duration'] = round(len(d) / SR, 4)
    entry['bytes'] = os.path.getsize(ogg)
    with open(os.path.join(root, 'manifest.d', sid + '.json'), 'w') as f:
        json.dump({sid: entry}, f, indent=1, sort_keys=True)
    return entry


def save_inplace(root, sid, entry, x, path, loop=False, slices=None):
    """Record a file that is played from where it already is (one of Tidewater's own): nothing is
    written but the manifest fragment, with the measurements taken from the file as it is."""
    x = _as2d(x)
    if slices:
        entry['slices'] = [[round(a, 4), round(b, 4)] for a, b in slices]
        per = [momentary_max(x[int(a * SR): int((a + b) * SR)]) for a, b in slices]
        # the slices of a sprite are not equally loud: the loudness is their mean, and each one's offset from it is kept
        entry['lufs'] = round(float(np.mean(per)), 2)
        entry.setdefault('meta', {})['sliceDb'] = [round(float(p - np.mean(per)), 1) for p in per]
    elif loop:
        entry['lufs'] = round(loudness(x, loop=True), 2)
        entry.setdefault('meta', {})['wholeLoop'] = 1
    else:
        entry['lufs'] = round(momentary_max(x), 2)
    entry['peak'] = round(true_peak_db(x), 2)
    entry['duration'] = round(len(x) / SR, 4)
    entry['bytes'] = os.path.getsize(path)
    entry.setdefault('meta', {})['inPlace'] = 1
    with open(os.path.join(root, 'manifest.d', sid + '.json'), 'w') as f:
        json.dump({sid: entry}, f, indent=1, sort_keys=True)
    return entry


def say(*a):
    print(*a, file=sys.stderr, flush=True)
