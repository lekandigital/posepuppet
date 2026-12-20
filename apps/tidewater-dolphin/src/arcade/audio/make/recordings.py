#!/usr/bin/env python3
"""The sounds that are recordings: water, oars, wind, the airframe, the places, and the stand-ins
for the two flying animals' movement.

    python3 recordings.py --out=<folder> --tidewater=<vendor/tidewater/public/audio> --bank=<vendor/tidewater/src/audio/soundBank.js>

EVERY SOURCE here is one of Tidewater's own field recordings (vendor/tidewater/public/audio: all
Creative Commons 0 from Freesound, credited in its CREDITS.md, which this script reads so that
each derived file carries its source's title, author, licence and address). Nothing is
synthesised except where a line says so. Two ways of using them:

  IN PLACE   the file is played from where it already is ('../boat_lap.ogg'): no copy, no second
             encoding. The arcade's craft feed Tidewater's own soundscape nothing, so these are
             heard only for the arcade's craft and nothing is played twice.
  DERIVED    cut, slowed or sped, filtered and layered here into a new file. What was done is in
             each entry's `made`, and what was actually recorded is in `recorded`.

HONESTY (the contract, 12.4). A recording of water is water. But a fishing rod swung through the
air is not a pteranodon's wing, and a tape measure's lock is not an engine cooling: where a
recording stands in for an engine or an animal it is an APPROXIMATION, its entry says so, and
`recorded` names the thing that was really recorded. Nothing here is "authentic" or "related".
"""
import argparse
import os
import re
import subprocess
import sys

import numpy as np
from scipy import signal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import SR, loudness, momentary_max, normalise, out_dirs, rng, save, save_inplace, say  # noqa: E402

TW = {}
BANK = {}
CRED = {}


def decode(path, mono=True):
    p = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-nostdin', '-i', path, '-ar', str(SR)] + (['-ac', '1'] if mono else []) + ['-f', 'f32le', '-'], capture_output=True, check=True)
    a = np.frombuffer(p.stdout, dtype=np.float32).astype(np.float64)
    if mono:
        return a
    ch = int(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels', '-of', 'csv=p=0', path], capture_output=True, text=True, check=True).stdout.strip())
    return a.reshape(-1, ch)


def src(name):
    if name not in TW:
        TW[name] = decode(os.path.join(ARGS.tidewater, name + '.ogg'))
    return TW[name]


def sl(name, i):
    a, d = BANK[name]['slices'][i]
    return np.array(src(name)[int(a * SR):int((a + d) * SR)])


def read_bank(path):
    s = open(path, encoding='utf-8').read()
    for m in re.finditer(r"^\t(\w+): \{ file: '([^']+)'(.*)\},?$", s, re.M):
        name, f, rest = m.group(1), m.group(2), m.group(3)
        e = {'file': f, 'loop': 'loop: true' in rest}
        sm = re.search(r'slices: \[(.*?)\], lufs', rest)
        if sm:
            e['slices'] = [(float(a), float(b)) for a, b in re.findall(r'\[ ([0-9.]+), ([0-9.]+) \]', sm.group(1))]
        BANK[name] = e


def read_credits(path):
    for line in open(path, encoding='utf-8'):
        m = re.match(r'\| `(\w+)\.ogg` \| (.*?) \| (.*?) \| (.*?) \| (.*?) \|\s*$', line)
        if not m:
            continue
        links = re.findall(r'\[([^\]]+)\]\((https?://[^)]+)\)', m.group(3))
        CRED[m.group(1)] = {'use': m.group(2), 'titles': [t for t, _ in links], 'urls': [u for _, u in links], 'authors': m.group(4), 'licence': m.group(5)}


def prov(*names):
    """source, author, licence and address for an entry made from these Tidewater files"""
    titles, urls, authors = [], [], []
    for n in names:
        c = CRED[n]
        titles += [f'"{t}"' for t in c['titles']]
        urls += c['urls']
        for a in [x.strip() for x in c['authors'].split(',')]:
            if a not in authors:
                authors.append(a)
    return {'source': 'Tidewater\'s own recordings (' + ', '.join(f'{n}.ogg' for n in names) + '), from Freesound: ' + '; '.join(dict.fromkeys(titles)),
            'author': ', '.join(authors), 'licence': 'CC0 1.0', 'url': ' '.join(dict.fromkeys(urls))}


# ------------------------------------------------------------------ tools

def pitch(x, ratio):
    """Play faster (ratio above 1: higher and shorter) or slower."""
    n = max(8, int(round(len(x) / ratio)))
    return signal.resample(x, n)


def lp(x, hz, order=2):
    return signal.sosfiltfilt(signal.butter(order, min(hz, SR * 0.49), 'low', fs=SR, output='sos'), x, axis=0)


def hp(x, hz, order=2):
    return signal.sosfiltfilt(signal.butter(order, hz, 'high', fs=SR, output='sos'), x, axis=0)


def bp(x, lo, hi, order=2):
    return signal.sosfiltfilt(signal.butter(order, [lo, min(hi, SR * 0.49)], 'band', fs=SR, output='sos'), x, axis=0)


def env(x, a=0.004, r=0.05):
    """fade in over a seconds and out over r"""
    y = np.array(x, dtype=np.float64)
    ka, kr = min(int(a * SR), len(y) // 2), min(int(r * SR), len(y) // 2)
    if ka > 0:
        y[:ka] *= np.linspace(0, 1, ka)
    if kr > 0:
        y[-kr:] *= np.linspace(1, 0, kr) ** 2
    return y


def mix(*parts):
    """(signal, delay seconds, gain) ... laid over each other"""
    n = max(int(d * SR) + len(x) for x, d, g in parts)
    y = np.zeros(n)
    for x, d, g in parts:
        i = int(d * SR)
        y[i:i + len(x)] += g * x
    return y


def unit(x):
    return x / max(np.sqrt(np.mean(x * x)), 1e-12)


def make_loop(x, seconds, xf=0.6, start=0.0):
    """A loop cut out of a longer recording: its tail is crossfaded into its head (equal power)."""
    n, k, a = int(seconds * SR), int(xf * SR), int(start * SR)
    seg = np.array(x[a:a + n + k])
    if len(seg) < n + k:
        reps = int(np.ceil((n + k) / max(len(x) - a, 1))) + 1
        seg = np.tile(x[a:], reps)[:n + k]
    t = np.linspace(0, np.pi / 2, k)
    out = seg[:n].copy()
    out[:k] = seg[:k] * np.sin(t) + seg[n:n + k] * np.cos(t)
    return out


def level(x, win=0.35, floor=0.25):
    """Take the gusts out of a recording: divide by its own slow envelope (kept above a floor),
    so that what is left is steady and the game supplies the rise and fall."""
    k = int(win * SR)
    e = np.sqrt(signal.fftconvolve(x * x, np.ones(k) / k, mode='same'))
    e = np.maximum(e, floor * np.median(e))
    return x / e


def sprite(parts, gap=0.12, target=-23):
    """Several one-shots in one file, each brought to the same loudness: returns (signal, slices)."""
    out, slices, t = [], [], 0.04
    buf = [np.zeros(int(0.04 * SR))]
    for p in parts:
        p = normalise(env(p, 0.003, 0.04), target, shot=True)
        slices.append((t, len(p) / SR))
        buf.append(p)
        buf.append(np.zeros(int(gap * SR)))
        t += len(p) / SR + gap
    return np.concatenate(buf), slices


def main():
    global ARGS
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--tidewater', required=True)
    ap.add_argument('--bank', required=True)
    ARGS = ap.parse_args()
    root = out_dirs(ARGS.out)
    read_bank(ARGS.bank)
    read_credits(os.path.join(ARGS.tidewater, 'CREDITS.md'))
    made = 'make/recordings.py'

    def put(sid, x, group, cls, bus, when, says, names, how, loop=False, slices=None, target=-23, kbps=64, kind=None, recorded=None, speculative=False, origin='recording', extra_source=None):
        if ONLY and sid not in ONLY:
            return
        e = {'file': f'{group.split(":")[-1]}/{sid.replace(".", "_")}.ogg', 'group': group, 'class': cls, 'bus': bus, 'origin': origin, 'when': when, 'says': says,
             'made': f'{made}: {how}'}
        e.update(prov(*names))
        if extra_source:
            e['source'] += '; ' + extra_source
        if kind:
            e['kind'] = kind
        if recorded:
            e['recorded'] = recorded
        if speculative:
            e['speculative'] = True
        if slices is None:
            x = normalise(x, target, loop=loop, shot=not loop)
        e = save(root, sid, x, e, loop=loop, kbps=kbps, slices=slices)
        say(f'  {sid:20s} {e["lufs"]:6.1f} LUFS  peak {e["peak"]:5.1f}  {e["duration"]:.2f} s  {e["bytes"]:6d} B' + (f'  join {e["meta"]["joinStep"]}' if loop else '') + (f'  [{kind}]' if kind else ''))

    def inplace(sid, name, group, cls, bus, when, says):
        if ONLY and sid not in ONLY:
            return
        b = BANK[name]
        e = {'file': f'../{b["file"]}', 'group': group, 'class': cls, 'bus': bus, 'origin': 'recording', 'when': when, 'says': says,
             'made': 'played in place from Tidewater\'s own audio folder (no copy, no second encoding)'}
        e.update(prov(name))
        x = decode(os.path.join(ARGS.tidewater, b['file']), mono=False)
        e = save_inplace(root, sid, e, x, os.path.join(ARGS.tidewater, b['file']), loop=b['loop'], slices=b.get('slices'))
        say(f'  {sid:20s} {e["lufs"]:6.1f} LUFS  in place: {b["file"]}')

    # RECORDINGS_ONLY=id,id makes just those (a sound added later, without writing the others again)
    ONLY = [x for x in os.environ.get('RECORDINGS_ONLY', '').split(',') if x]
    r = rng('recordings')
    W = 'world'

    # ================================================================ the dolphin's water (group moves: loaded from the start)
    # Tidewater's own soundscape already plays a splash at the breach and at the re-entry. These are what it does not
    # have: the character of the entry (a neat stitch, or a slap), the sheet of water falling back, the rush of the burst.
    put('water.tear', mix((env(sl('emerge', 0), 0.01, 0.25), 0.0, 1.0), (env(hp(sl('fish_splash', 4), 1500), 0.005, 0.4), 0.05, 0.6)), 'moves', 'water', 'effects',
        'air:start of a leap (not a skip)', 'The sheet of water tearing and falling back as drops, over Tidewater\'s own splash.', ['emerge', 'fish_splash'],
        'emerge.ogg (water settling and dripping) with fish_splash.ogg slice 5 high-passed at 1.5 kHz laid 50 ms after it')
    put('water.entry.clean', mix((env(pitch(sl('plop', 0), 0.72), 0.002, 0.2), 0.0, 1.0), (env(lp(sl('submerge', 0), 2200), 0.03, 0.3), 0.04, 0.55)), 'moves', 'water', 'effects',
        'entry, clean', 'A neat stitch of water: one tight plunge and the rush closing behind it.', ['plop', 'submerge'],
        'plop.ogg slice 1 (a sinker landing) slowed to 0.72, with submerge.ogg slice 1 (a hydrophone\'s water rush) low-passed at 2.2 kHz behind it')
    put('water.entry.flat', mix((env(pitch(sl('hull_slap', 4), 0.8), 0.001, 0.12), 0.0, 1.0), (env(pitch(sl('hull_slap', 1), 0.62), 0.001, 0.2), 0.012, 0.7), (env(hp(sl('big_splash', 1), 420), 0.01, 0.6), 0.03, 0.75)), 'moves', 'water', 'effects',
        'entry, flat', 'A slap: flat water struck hard, and a wall of spray after it. Meant to be funny.', ['hull_slap', 'big_splash'],
        'two water knocks on a hull (hull_slap.ogg slices 5 and 2, slowed to 0.8 and 0.62) as the slap, big_splash.ogg slice 2 high-passed at 420 Hz as the spray')
    put('water.hop', env(pitch(sl('swim', 2), 1.15), 0.004, 0.2), 'moves', 'water', 'effects', 'porpoise, 0.72 s after it (the skip lands); the pteranodon\'s dip and its landing on water',
        'A small quick splash: a skip landing.', ['swim'], 'swim.ogg slice 3 (a surface swimming stroke) sped to 1.15')
    # the burst: a rush that rises. Water past a hull, opened from dark to bright and swelled over half a second,
    # with a faint rising tone under it (the one synthesised element: a sine from D4 to D5 at -14 dB)
    seg = unit(src('boat_rush')[SR * 3:int(SR * 3.75)])
    n = len(seg)
    t = np.arange(n) / SR
    rush = np.zeros(n)
    for k, (lo, hi_) in enumerate(((180, 500), (500, 1200), (1200, 2800), (2800, 7000))):
        w = np.clip((t - 0.09 * k) / 0.16, 0, 1)
        rush += unit(bp(seg, lo, hi_)) * w * (0.9 ** k)
    rush *= np.minimum(1, (t / 0.42) ** 1.6) * np.where(t > 0.5, np.exp(-(t - 0.5) / 0.07), 1.0)
    f = 293.66 * 2 ** np.clip(t / 0.5, 0, 1)
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / 0.3) * np.where(t > 0.5, np.exp(-(t - 0.5) / 0.06), 1.0)
    put('move.burst', rush + 0.2 * tone * np.sqrt(np.mean(rush ** 2)) / max(np.sqrt(np.mean(tone ** 2)), 1e-9), 'moves', 'move', 'effects',
        'burst (the fast stand); louder, higher and faster with its power', 'A rush that rises: the water let go.', ['boat_rush'],
        '0.75 s of boat_rush.ogg (water past a hull) opened band by band from 180 Hz to 7 kHz under a rising swell; a faint synthesised sine rising an octave from D4 is under it')
    put('world.board', mix((env(pitch(sl('step_wood', 1), 0.8), 0.002, 0.15), 0.0, 1.0), (env(pitch(sl('step_wood', 3), 0.7), 0.002, 0.15), 0.16, 0.6)), 'progress', 'world', 'world',
        'craft:board; craft:leave (lower)', 'Two steps on hollow wood: aboard.', ['step_wood'], 'step_wood.ogg slices 2 and 4 (steps on hollow wood), slowed to 0.8 and 0.7')

    # ================================================================ under water (group underwater)
    put('under.bubbles', mix((env(sl('uw_swim', 3), 0.01, 0.35), 0.0, 1.0), (env(pitch(sl('submerge', 1), 1.2), 0.01, 0.3), 0.12, 0.5)), 'underwater', 'water', 'world',
        'entry (heard only below the surface)', 'A trail of bubbles going down with the dolphin.', ['uw_swim', 'submerge'],
        'uw_swim.ogg slice 4 (a hydrophone: movement, bubbles and drops) with submerge.ogg slice 2 sped to 1.2 behind it')
    reef = src('under_reef')
    put('under.deep', unit(make_loop(lp(reef, 150, 4), 14.0, 1.5, start=6.0)), 'underwater', 'water', 'world',
        'the listener\'s depth: in below about three metres, full at fourteen', 'The weight of water: the low rumble a hydrophone hears, with nothing above 150 Hz.', ['under_reef'],
        '14 s of under_reef.ogg (a hydrophone in a cove) low-passed at 150 Hz (the shrimp crackle, which Tidewater plays itself, is removed), looped', loop=True, kbps=48)
    # the temple: the same hydrophone, heard through a stone room: five resonances that are not a chord
    body = bp(reef[SR * 30:SR * 30 + int(15.5 * SR)], 80, 1200)
    room = np.zeros_like(body)
    for f0, q in ((97.0, 28), (141.0, 32), (188.0, 30), (263.0, 26), (337.0, 24)):
        b, a = signal.iirpeak(f0, q, fs=SR)
        room += unit(signal.lfilter(b, a, body))
    put('under.temple', unit(make_loop(room, 14.0, 1.5)), 'underwater', 'world', 'world',
        'under water within about forty metres of the drowned temple (place `temple`)', 'The temple\'s own stillness: water heard inside stone.', ['under_reef'],
        '14 s of under_reef.ogg (80 Hz to 1.2 kHz) through five narrow resonances at 97, 141, 188, 263 and 337 Hz (a stone room; deliberately not a chord), looped', loop=True, kbps=48)

    # the dolphin's body meeting stone at the ruins (prompt 19's deep:touch): a step on stone, slowed and heard through water
    put('under.stone', env(lp(pitch(sl('step_rock', 1), 0.5), 700, 4), 0.002, 0.35), 'underwater', 'world', 'world',
        'deep:touch (prompt 19: the dolphin\'s body has just met stone, under water), louder with the speed of the meeting, lower for the flukes than the nose',
        'A body meeting stone under water: one soft dull knock.', ['step_rock'], 'step_rock.ogg slice 2 (a step on stone) slowed to half speed and low-passed at 700 Hz, as heard through water',
        recorded='a footstep on stone, slowed', kbps=48)

    # ================================================================ the seaplanes on the water (group seaplane)
    S = 'seaplane'
    inplace('sea.lap', 'boat_lap', S, 'water', W, 'telemetry: craft.mode water, nearly at rest', 'Water lapping the floats at the mooring.')
    inplace('sea.wash', 'boat_rush', S, 'water', W, 'telemetry: craft.mode water, with speed; lighter on the step (craft.planing)', 'The wash along the hull and floats.')
    inplace('sea.slap', 'hull_slap', S, 'water', W, 'telemetry: on the water above 2 m/s, quickening with speed, lighter and faster as craft.planing rises', 'The floats slapping the chop.')
    rushes = src('boat_rush')
    spray = hp(rushes, 1700, 4)
    spray = spray + 0.6 * hp(spray, 5000)
    put('sea.spray', unit(make_loop(spray, 9.0, 1.0, start=2.0)), S, 'water', W, 'telemetry: craft.spray (the number the drawn spray uses)', 'Spray: the top of the wash, thrown.', ['boat_rush'],
        '9 s of boat_rush.ogg high-passed at 1.7 kHz with its top lifted, looped', loop=True)
    put('sea.touch', mix((env(pitch(sl('hull_slap', 1), 0.7), 0.001, 0.2), 0.0, 0.8), (env(pitch(sl('splash', 2), 0.86), 0.004, 0.7), 0.01, 1.0)), S, 'water', W,
        'fly:touch; craft:alight (lower and heavier when hard; a second, lighter one 0.55 s later after a hard arrival: the skip)', 'The floats meeting the water.', ['hull_slap', 'splash'],
        'splash.ogg slice 3 (a body into water) slowed to 0.86 under a hull knock (hull_slap.ogg slice 2 slowed to 0.7)')
    put('sea.mishap', mix((env(pitch(sl('hull_slap', 3), 0.5), 0.001, 0.3), 0.0, 1.0), (env(pitch(sl('big_splash', 0), 0.76), 0.004, 1.0), 0.02, 1.0), (env(pitch(sl('hull_slap', 0), 0.45), 0.001, 0.3), 0.35, 0.5)), S, 'water', W,
        'craft:mishap', 'One heavy fall of water and a hull\'s knock. A mishap, not a horror.', ['hull_slap', 'big_splash'],
        'big_splash.ogg slice 1 slowed to 0.76 with two hull knocks (hull_slap.ogg slices 4 and 1 slowed to 0.5 and 0.45)', kbps=80)

    # ---- wind: Tidewater's coastal wind, with its gusts taken out (the game supplies the rise and fall from airspeed)
    wind = src('wind')
    steady = level(wind)
    cockpit = bp(steady, 110, 3200)
    tt = np.arange(len(cockpit)) / SR
    cockpit = cockpit * (1 + 0.12 * np.sin(2 * np.pi * 11.3 * tt) * np.sin(2 * np.pi * 0.7 * tt))  # the buffet of a head in an open cockpit
    put('wind.cockpit', unit(make_loop(cockpit, 11.0, 1.2, start=3.0)), S, 'wind', W, 'telemetry: craft.air.kmh, in the cockpit view (dynamic pressure: about the square of speed)',
        'The air over an open cockpit.', ['wind'], '11 s of wind.ogg (a coastal wind) with its gusts levelled, 110 Hz to 3.2 kHz, a slight 11 Hz buffet, looped', loop=True)
    put('wind.outside', unit(make_loop(hp(steady, 380), 11.0, 1.2, start=9.0)), S, 'wind', W, 'telemetry: craft.air.kmh, in the outside views', 'The air past an aircraft seen from outside.', ['wind'],
        '11 s of wind.ogg with its gusts levelled, high-passed at 380 Hz, looped', loop=True)

    # ---- the airframe (18-flight's strain and flutter)
    put('air.creak', unit(make_loop(pitch(src('line_strain'), 0.5), 8.0, 0.8)), S, 'airframe', W, 'flight:strain (and, half as loud, with the flight block\'s buffet)',
        'Wood and wire taking more load than they were given for.', ['line_strain'], 'line_strain.ogg (a nylon line creaking under strain) slowed to half speed, looped', loop=True,
        recorded='a nylon line creaking under strain')
    fl = bp(steady, 300, 3200)[:int(4.0 * SR) + SR]
    tf = np.arange(len(fl)) / SR
    fl = fl * (0.5 + 0.5 * signal.square(2 * np.pi * 19.0 * tf, duty=0.35))
    put('air.flutter', unit(make_loop(lp(fl, 3500), 4.0, 0.4)), S, 'airframe', W, 'flight:flutter', 'A surface fluttering past her speed limit: fast, loose, urgent.', ['wind'],
        '4 s of wind.ogg levelled, 300 Hz to 3.2 kHz, chopped at 19 times a second, looped', loop=True, recorded='coastal wind, chopped at 19 Hz')
    put('air.crack', mix((env(pitch(sl('line_snap', 0), 0.6), 0.001, 0.25), 0.0, 1.0), (env(pitch(sl('step_wood', 2), 0.55), 0.001, 0.2), 0.008, 0.8)), S, 'airframe', W,
        'flight:damage (higher, quieter); flight:failure (lower, full)', 'Something of her structure letting go.', ['line_snap', 'step_wood'],
        'line_snap.ogg slice 1 (a string parting under tension) slowed to 0.6 with a knock of hollow wood (step_wood.ogg slice 3 slowed to 0.55)', recorded='a string parting under tension, and a knock on hollow wood')
    # the quiet after: hot metal ticking as it cools. Real small metal clicks, thinning out over sixteen seconds.
    n = int(16 * SR)
    tick = np.zeros(n)
    rt = rng('tick')
    t_at = 0.4
    while t_at < 15.2:
        c = pitch(sl('bail_click', int(rt.integers(0, 4))), float(rt.uniform(1.25, 1.9)))
        i = int(t_at * SR)
        m = min(len(c), n - i)
        tick[i:i + m] += c[:m] * float(rt.uniform(0.35, 1.0)) * (1 - 0.5 * t_at / 16)
        t_at += float(rt.exponential(0.35 + 0.16 * t_at))
    put('eng.tick', env(hp(tick, 900), 0.01, 2.0), S, 'engine', W, 'once, a second after the engine has stopped turning (if it ran)', 'The quiet after: hot metal ticking as it cools.', ['bail_click'],
        'bail_click.ogg (four small sprung-metal clicks) sped to between 1.25 and 1.9, scattered thinning over 16 s', kind='approximation', recorded='a tape measure\'s sprung-metal lock clicking',
        target=-30, kbps=48)

    # ================================================================ oars (group rowing)
    O = 'rowing'
    x, slices = sprite([mix((pitch(sl('plop', 1), 0.85), 0.0, 1.0), (lp(sl('swim', 1), 2500)[:int(0.3 * SR)], 0.02, 0.5)), mix((pitch(sl('plop', 0), 1.05)[:int(0.4 * SR)], 0.0, 1.0), (lp(sl('swim', 3), 2500)[:int(0.3 * SR)], 0.02, 0.5)),
                        mix((pitch(sl('plop', 1), 0.7), 0.0, 1.0), (lp(sl('swim', 0), 2200)[:int(0.3 * SR)], 0.03, 0.45))])
    put('oar.catch', x, O, 'oars', W, 'row:catch', 'The blades taking the water: a firm small plunge, never a splash.', ['plop', 'swim'],
        'three takes: plop.ogg slices (a sinker landing) at 0.85, 1.05 and 0.7 of speed, each over the first 0.3 s of a swimming stroke (swim.ogg) low-passed at 2.5 kHz', slices=slices)
    x, slices = sprite([env(sl('emerge', 0)[:int(0.55 * SR)], 0.003, 0.3), env(pitch(sl('emerge', 0), 1.18)[:int(0.5 * SR)], 0.003, 0.3), env(hp(sl('fish_splash', 1), 700), 0.003, 0.2)], target=-24)
    put('oar.release', x, O, 'oars', W, 'row:release', 'The blades leaving: water running off them.', ['emerge', 'fish_splash'],
        'three takes: emerge.ogg (water settling and dripping) at its own speed and at 1.18, and fish_splash.ogg slice 2 high-passed at 700 Hz', slices=slices)
    put('oar.puddle', env(lp(sl('uw_swim', 1), 1300), 0.03, 0.4), O, 'oars', W, 'row:release, a moment later, left and right (the puddles sliding astern)', 'A puddle: the swirl a blade leaves, going by.', ['uw_swim'],
        'uw_swim.ogg slice 2 (a hydrophone: water moved by a hand) low-passed at 1.3 kHz')
    put('oar.swirl', unit(make_loop(lp(pitch(rushes, 0.7), 950, 4), 7.0, 0.8, start=1.0)), O, 'oars', W, 'telemetry: craft.wet (a working blade is in the water): the drive', 'Water working round a loaded blade.', ['boat_rush'],
        '7 s of boat_rush.ogg slowed to 0.7 and low-passed at 950 Hz, looped', loop=True, kbps=48)
    put('oar.hull', unit(make_loop(hp(pitch(rushes, 1.3), 900, 4), 8.0, 0.8, start=1.5)), O, 'oars', W, 'telemetry: craft.u (the hull\'s speed along her keel)', 'The run of a narrow hull: a thin hiss that carries between strokes.', ['boat_rush'],
        '8 s of boat_rush.ogg sped to 1.3 and high-passed at 900 Hz, looped', loop=True)

    # ================================================================ the pteranodon (group animal:pteranodon). Movement only: stand-ins, said so.
    A = 'animal:pteranodon'
    # one stroke of a very large membrane wing: slow, heavy, soft-edged. A rod swung through the air, slowed four times,
    # is a broad whoosh of the right length (about 0.5 s for a 2 Hz stroke's downbeat) with nothing sharp in it.
    strokes = []
    for i, k in ((4, 0.26), (0, 0.24), (3, 0.28)):
        w = lp(pitch(sl('rod_swish', i), k), 1400, 4)
        strokes.append(env(w[:int(0.95 * SR)], 0.06, 0.35))
    x, slices = sprite(strokes, gap=0.15)
    put('ptero.stroke', x, A, 'animal', W, 'bird:beat (each of the player\'s wing strokes), louder and a little quicker with its strength', 'One stroke of a wing several metres long: slow, heavy, soft at the edges.', ['rod_swish'],
        'three takes: rod_swish.ogg slices (a fishing rod swung through the air) slowed to about a quarter of speed and low-passed at 1.4 kHz', slices=slices, kind='approximation',
        recorded='a fishing rod swung through the air, slowed about four times', kbps=48)
    put('ptero.air', unit(make_loop(lp(steady, 1100, 4), 12.0, 1.5, start=14.0)), A, 'animal', W, 'bird state: airspeed (about its square), while in the air', 'The air over a span of several metres: broad and soft.', ['wind'],
        '12 s of wind.ogg with its gusts levelled, low-passed at 1.1 kHz, looped', loop=True, kind='approximation', recorded='a coastal wind, levelled and low-passed', kbps=48)
    # the flare: the membrane cambered and filling. Palm fronds in wind are large flexible surfaces filling and spilling; slowed, they are heavier.
    palms = src('palms')
    fl2 = lp(pitch(level(palms), 0.6), 2400, 4)
    tf2 = np.arange(len(fl2)) / SR
    fl2 = fl2 * (0.65 + 0.35 * np.sin(2 * np.pi * 3.1 * tf2) * np.sin(2 * np.pi * 0.37 * tf2 + 1))
    put('ptero.flare', unit(make_loop(fl2, 8.0, 1.0, start=2.0)), A, 'animal', W, 'bird state: low, slowing and pitched up or cambered (the landing flare)', 'The membrane filling like a sail as it sheds its speed.', ['palms'],
        '8 s of palms.ogg (wind in palm fronds) levelled, slowed to 0.6, low-passed at 2.4 kHz, with a slow uneven swell, looped', loop=True, kind='approximation',
        recorded='wind in palm fronds, slowed', kbps=48)
    lf = lp(pitch(level(palms)[SR * 5:SR * 5 + int(0.75 * SR)], 0.7), 2600)
    lf = lf * (0.5 + 0.5 * np.sin(2 * np.pi * 8.0 * np.arange(len(lf)) / SR))
    put('ptero.luff', env(lf, 0.02, 0.35), A, 'animal', W,
        'bird:stall (it stalled); bird:gust (lower)', 'The membrane loose for a moment: a soft, quick spill of air.', ['palms'],
        '0.75 s of palms.ogg levelled, slowed to 0.7, low-passed at 2.6 kHz, shaken 8 times a second', kind='approximation', recorded='wind in palm fronds, slowed and shaken', kbps=48)
    put('ptero.vault', mix((env(pitch(sl('step_rock', 3), 0.7), 0.002, 0.2), 0.0, 0.9), (env(pitch(sl('step_rock', 1), 0.6), 0.002, 0.2), 0.07, 0.8), (env(lp(pitch(sl('rod_swish', 2), 0.22), 1200, 4)[:int(0.9 * SR)], 0.05, 0.4), 0.1, 1.0)), A, 'animal', W,
        'bird:vault (the push that launches it from all fours)', 'The vault: weight thrown off rock, and the wings taking the air.', ['step_rock', 'rod_swish'],
        'two steps on stone (step_rock.ogg slices 4 and 2, slowed to 0.7 and 0.6) and a rod swish slowed to 0.22 and low-passed at 1.2 kHz', kind='approximation',
        recorded='footsteps on stone, and a fishing rod swung through the air, slowed', kbps=48)
    put('ptero.feet', mix((env(pitch(sl('step_rock', 0), 0.75), 0.002, 0.2), 0.0, 1.0), (env(pitch(sl('step_rock', 2), 0.7), 0.002, 0.2), 0.19, 0.85), (env(pitch(sl('step_rock', 4), 0.82), 0.002, 0.2), 0.45, 0.6)), A, 'animal', W,
        'bird:land on ground (louder when not clean)', 'Feet and the folded wings\' knuckles coming down on rock.', ['step_rock'], 'three steps on stone (step_rock.ogg slices 1, 3 and 5, slowed to between 0.7 and 0.82)',
        kind='approximation', recorded='a person\'s footsteps on stone, slowed', kbps=48)
    fold = lp(pitch(level(palms)[SR * 11:SR * 11 + int(0.5 * SR)], 0.85), 3000)
    put('ptero.fold', env(fold, 0.05, 0.3), A, 'animal', W, 'bird:land on ground, half a second after the feet', 'The wings folding: a short dry rustle.', ['palms'],
        '0.5 s of palms.ogg levelled, slowed to 0.85, low-passed at 3 kHz', kind='approximation', recorded='wind in palm fronds', kbps=48)
    # THE VOICE IS UNKNOWN. This is the game's guess, off unless the player turns it on: no call at all, only what a
    # living archosaur does without a songbird's voice box: a slow hiss of breath and a few dry knocks of a long bill.
    hiss = env(bp(rng('ptvoice').standard_normal(int(1.3 * SR)), 900, 5200), 0.35, 0.6)
    clat = []
    for j, (gap, sp) in enumerate(((0.0, 1.5), (0.17, 1.62), (0.31, 1.55), (0.43, 1.7), (0.53, 1.6))):
        clat.append((env(pitch(sl('step_wood', j % 5), sp)[:int(0.09 * SR)], 0.001, 0.05), 1.45 + gap, 0.9 - 0.08 * j))
    put('ptero.voice', mix((unit(hiss) * 0.05, 0.0, 1.0), *[(unit(c) * 0.12, d, g) for c, d, g in clat]), A, 'animal', W,
        'SPECULATIVE, and off unless the player turns it on: at rest only, after 12 s of rest, at most once in 55 s, and then only half the time', 'A guess at a voice nobody has heard: a slow hiss of breath and five dry knocks of a long bill. No call.',
        ['step_wood'], 'a synthesised hiss (filtered noise, 0.9 to 5.2 kHz, 1.3 s) followed by five knocks of hollow wood (step_wood.ogg, sped to about 1.6)', kind='approximation',
        recorded='knocks on hollow wood (the bill); the hiss is synthesised', speculative=True, target=-28, kbps=48)

    # ================================================================ the butterfly (group animal:butterfly): the place, from ten centimetres up
    B = 'animal:butterfly'
    grass = hp(pitch(level(palms, 0.5, 0.4), 1.45), 420)
    put('meadow.grass', unit(make_loop(grass, 14.0, 1.5, start=1.0)), B, 'world', W, 'bird state (the butterfly): loudest low in the grass, fading as it climbs out of it',
        'The place from ten centimetres up: leaves moving, and the day\'s insects.', ['palms'], '14 s of palms.ogg (wind in fronds, with the day\'s insects in it) levelled, sped to 1.45 (smaller leaves), high-passed at 420 Hz, looped', loop=True)
    put('meadow.breeze', unit(make_loop(bp(steady, 140, 1300), 10.0, 1.2, start=20.0)), B, 'wind', W, 'bird state: wind and gust, less in the lee of plants (shelter)', 'A breeze, which to a butterfly is large.', ['wind'],
        '10 s of wind.ogg levelled, 140 Hz to 1.3 kHz, looped', loop=True, kbps=48)
    g0 = int(np.argmax(signal.fftconvolve(wind * wind, np.ones(SR) / SR, mode='same')))
    g0 = max(int(1.3 * SR), min(g0, len(wind) - int(1.5 * SR)))
    gust = lp(pitch(wind[g0 - int(1.3 * SR):g0 + int(1.4 * SR)], 0.82), 1600)
    put('meadow.gust', env(gust, 0.9, 1.4), B, 'wind', W, 'bird:gust (the butterfly)', 'A gust: the one loud thing in a butterfly\'s world.', ['wind'],
        'the strongest 2.7 s of wind.ogg, slowed to 0.82, low-passed at 1.6 kHz, faded in and out', kbps=48)
    put('meadow.land', env(hp(sl('step_grass', 3), 1200)[:int(0.14 * SR)], 0.004, 0.1), B, 'world', W, 'bird:land (the butterfly): almost nothing', 'A stem taking half a gram.', ['step_grass'],
        'the first 0.14 s of step_grass.ogg slice 4 (a step in grass), high-passed at 1.2 kHz; played about 23 dB under the grass', target=-30, kbps=48)
    # the wings: a monarch beats about ten times a second and is silent to a person. Five soft puffs at 9.8 a second,
    # heard only with the listener within about half a metre and always well under the grass (a tested rule).
    puff = lp(hp(level(palms)[SR * 8:SR * 8 + int(0.6 * SR)], 900), 4200)
    tp = np.arange(len(puff)) / SR
    puff = puff * np.maximum(0, np.sin(2 * np.pi * 9.8 * tp)) ** 3
    put('meadow.flutter', env(puff[:int(0.51 * SR)], 0.02, 0.1), B, 'animal', W, 'bird state (the butterfly): beating, with the listener within 0.6 m; always at least 8 dB under the grass',
        'Five soft puffs of air: wings a hand\'s width from the ear. Inaudible from where a camera normally is.', ['palms'],
        '0.5 s of palms.ogg levelled, 900 Hz to 4.2 kHz, gated into five puffs at 9.8 a second (the monarch\'s wingbeat rate in prompt 05\'s record)', kind='approximation',
        recorded='wind in palm fronds, gated at the wingbeat rate', target=-30, kbps=48)


if __name__ == '__main__':
    main()
