#!/usr/bin/env python3
"""A flight over water, heard: the recording of the game's ACTUAL OUTPUT against the times the water was touched.

    python3 flight-output-check.py --audio=<run>.chunks.webm --tape=<run>.tape.json --sound=<run>.sound.json
                                   [--result=<run>/result.json] --out=<new json> [--wav=<new wav>]

The recording is everything that reached the loudspeakers in the page (Tidewater's own soundscape and the arcade's),
made by the sound-on adapter's recorder. The tape is the sound's own record of what it was told and when (its own
clock). A flag, an event trace or an offline render cannot say what was audible; this lays the shipped one-shots
themselves against the recording, as output-measure.py does for a narration line, and reads the water's hiss from
the recording's own level:

  is the output live      one audio context, both soundscapes connected to it, the recording not silent
  each contact            the bright touch that begins a skim (sea.touch at the skim's rate): is it IN the recording,
                          where, how strongly (the correlation with the clip), and how its place compares with the
                          tape's time for it once the two clocks are laid together on the first contact (the game's
                          clock stands still in a long frame, so the two drift: the figure is the change between one
                          contact and the next, not an absolute lateness; the lateness of each sound against its event
                          is measured in the page by the sound's own probe and is in <run>.sound.json)
  the hiss                the recording's level from 2.5 to 9 kHz in the second before the touch, while she is in the
                          water, and after she is clear: how far it rises; how long after the end of the contact it
                          is 10 dB under its most (how fast the hiss itself goes); how long until it is back within
                          2 dB of where it was; and where it sits half a second to a second and a half after (if that
                          is over where it was, something else has changed: a damaged airframe, the view, the throttle)
  clipping                the loudest sample of the recording around each contact and in all of it, and the count of
                          samples over full scale that the page's own meter kept (it sees the signal before any coding)
  ordinary flight         the stretch before the first contact: is any touch found there (there should be none)
  after the pull-away     from the end of a contact to the beginning of the next: the same
  an ending               flight:failure and craft:mishap, when the tape has them: the crack and the mishap found in
                          the recording, the loudest sample there, and how the level falls afterwards

Whether any of it sounds right is for a person. This says what is there and when."""
import argparse
import json
import os
import subprocess
import sys

import numpy as np
from scipy import signal

SR = 48000
HERE = os.environ.get('TW_AUDIO_MAKE') or os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, '..', '..', '..', '..')
BANK = os.path.join(APP, 'public', 'audio', 'arcade')


def decode(path):
    p = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-nostdin', '-i', path, '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(p.stdout, dtype=np.float32).astype(np.float64)


def band(x, lo, hi):
    return signal.sosfilt(signal.butter(4, [lo, hi], 'band', fs=SR, output='sos'), x)


def db(v):
    return round(float(20 * np.log10(max(float(v), 1e-10))), 1)


def rms(x):
    return float(np.sqrt(np.mean(x * x))) if len(x) else 0.0


def ncc(rec, clip):
    """the correlation coefficient of the clip with every stretch of the recording of its length"""
    L = len(clip)
    if L < 200 or len(rec) <= L:
        return np.zeros(1)
    num = signal.fftconvolve(rec, clip[::-1], mode='valid')
    cs = np.concatenate([[0.0], np.cumsum(rec * rec)])
    seg = np.sqrt(np.maximum(cs[L:] - cs[:-L], 1e-12))
    return num / (seg * np.sqrt(np.sum(clip * clip)) + 1e-12)


def played(file, rate=1.0, most=None, slice_=None):
    """a shipped clip as the game plays it: a slice of it, at a playback rate, cut at `most` seconds"""
    # (a sound "played in place" is one of Tidewater's own files: ../<name> from the arcade's folder is its audio folder)
    path = os.path.join(APP, 'vendor', 'tidewater', 'public', 'audio', file[3:]) if file.startswith('../') else os.path.join(BANK, file)
    x = decode(path)
    if slice_:
        x = x[int(slice_[0] * SR):int((slice_[0] + slice_[1]) * SR)]
    if rate != 1.0:
        x = signal.resample(x, max(200, int(round(len(x) / rate))))
    if most:
        x = x[:int(most * SR)]
    return x


def locate(recb, clipb, t_from, t_to):
    """the best place for the clip between two times of the recording: (time s, coefficient, how far the peak stands over the rest of the search)"""
    a, b = max(0, int(t_from * SR)), min(len(recb), int(t_to * SR) + len(clipb))
    if b - a <= len(clipb) + 10:
        return None
    c = ncc(recb[a:b], clipb)
    i = int(np.argmax(c))
    rest = np.concatenate([c[:max(0, i - 2400)], c[i + 2400:]])
    floor = float(np.percentile(np.abs(rest), 99)) if len(rest) > 100 else 0.0
    return (a + i) / SR, float(c[i]), floor


def main():
    ap = argparse.ArgumentParser()
    for k in ('audio', 'tape', 'sound', 'out'):
        ap.add_argument('--' + k, required=True)
    ap.add_argument('--result'); ap.add_argument('--wav')
    a = ap.parse_args()
    if os.path.exists(a.out):
        sys.exit(f'REFUSED: {a.out} exists (nothing is overwritten)')
    man = json.load(open(os.path.join(BANK, 'manifest.json')))['sounds']
    rec = decode(a.audio)
    if a.wav and not os.path.exists(a.wav):
        from scipy.io import wavfile
        wavfile.write(a.wav, SR, np.clip(rec * 32767, -32768, 32767).astype(np.int16))
    tape = json.load(open(a.tape)); snd = json.load(open(a.sound)); tg = snd.get('together') or {}
    ev = tape['events']
    rep = {'audio': a.audio, 'seconds': round(len(rec) / SR, 2), 'tapeSeconds': tape.get('seconds')}
    peak = float(np.max(np.abs(rec))) if len(rec) else 0.0
    rep['output'] = {'audioContexts': tg.get('contextsMade'), 'connectedToADestination': tg.get('connectedToADestination'), 'theArcadeSoundInTidewatersContext': snd.get('own') is False,
                     'recordingPeakDbFS': db(peak), 'recordingRmsDb': db(rms(rec)), 'samplesOverFullScaleByThePagesMeter': tg.get('samplesOverFullScale'), 'pagesMeterPeakDbFS': tg.get('wholeRunPeakDbFS'),
                     'arcadeRmsDbMedian': tg.get('arcadeRmsDbMedian'), 'tidewaterRmsDbMedian': tg.get('tidewaterRmsDbMedian'), 'faults': snd['health'].get('faults'), 'pageErrors': len(snd['health'].get('pageErrors') or [])}
    rep['output']['live'] = bool(tg.get('contextsMade') == 1 and len(tg.get('connectedToADestination') or []) == 2 and rms(rec) > 1e-4)
    if a.result and os.path.exists(a.result):
        r = json.load(open(a.result)); w = r.get('water') or {}
        rep['script'] = {'ok': r.get('ok'), 'failed': r.get('failed'), 'url': r.get('url'), 'model': (r.get('model') or {}).get('asked'), 'modelOk': (r.get('model') or {}).get('ok'),
                         'asserts': [{'ok': x['ok'], 'name': x['name'][:140]} for x in w.get('asserts', [])], 'phases': [[p['name'], p['seconds'], p['contacts']] for p in w.get('phases', [])],
                         'contacts': [{k: c.get(k) for k in ('n', 'phase', 't', 'wetS', 'kmh', 'deepestCm', 'pushMostW', 'outcome')} for c in w.get('contacts', [])], 'crashes': w.get('crashes')}
    lo, hi = 500, 9000
    recb = band(rec, lo, hi)
    touch = band(played(man['sea.touch']['file'], 1.22, 0.6), lo, hi)
    skips = [band(played(man['sea.slap']['file'], 1.4, 0.2, s), lo, hi) for s in (man['sea.slap'].get('slices') or [[0, man['sea.slap']['duration']]])]
    # ---- the skims, by the tape
    skims, on = [], None
    for t, typ, d in ev:
        if typ == 'flight:skim':
            if d.get('on'): on = {'tapeOn': t, 'kmh': d.get('kmh')}
            elif on: on.update({'tapeOff': t, 'wetSecondsSaid': d.get('seconds'), 'lostKmh': d.get('lostKmh')}); skims.append(on); on = None
    if on: on.update({'tapeOff': None}); skims.append(on)
    # the two clocks laid together: the engine's catch is a one-shot at a known tape time near the start
    off = None
    for typ, state, sid in (('craft:engine', 'on', 'eng.m33.catch'), ('craft:engine', 'starting', 'eng.m33.starter')):
        t0 = next((t for t, ty, d in ev if ty == typ and d.get('state') == state), None)
        if t0 is None or sid not in man: continue
        clip = band(played(man[sid]['file']), lo, hi)
        got = locate(recb, clip, max(0, t0 - 6), t0 + 12)
        if got and got[1] > 0.3 and got[1] > 2.5 * got[2]:
            off = {'by': sid, 'tapeTime': round(t0, 2), 'foundAt': round(got[0], 3), 'coefficient': round(got[1], 3), 'recordingMinusTape': round(got[0] - t0, 3)}
            break
    rep['clocks'] = off or {'by': None, 'note': 'no engine one-shot was found near its tape time: the contacts are searched around the tape time itself'}
    shift = off['recordingMinusTape'] if off else 0.0
    hb = band(rec, 2500, 9000); F = int(0.02 * SR)
    env = np.array([rms(hb[i:i + F]) for i in range(0, len(hb) - F, F)])
    envdb = 20 * np.log10(np.maximum(env, 1e-10))
    at = lambda t: int(max(0, min(len(envdb) - 1, t / 0.02)))  # noqa: E731
    # every place the touch lies in the recording, strongest first, none nearer than a quarter of a second to a stronger one
    c_all = ncc(recb, touch)
    floor_all = float(np.percentile(np.abs(c_all), 99.5))
    thr = max(0.2, 3.0 * floor_all)
    heard, cc = [], c_all.copy()
    while True:
        k = int(np.argmax(cc))
        if cc[k] < thr: break
        heard.append((k / SR, float(cc[k])))
        cc[max(0, k - int(0.25 * SR)):k + int(0.25 * SR)] = -1
    heard.sort()
    rep['touchesInTheRecording'] = {'count': len(heard), 'threshold': round(thr, 3), 'restOfTheRecording995th': round(floor_all, 3), 'at': [[round(t, 3), round(c, 3)] for t, c in heard]}
    # paired in order: the two clocks drift (the game's clock stands still in a long frame, and a loaded machine's
    # recorder loses a little), so each contact is looked for near where the one before it was found
    def pair(first):
        out, d, used = [], heard[first][0] - (skims[0]['tapeOn'] + shift), set()
        for s_ in skims:
            want = s_['tapeOn'] + shift + d
            cand = [(abs(t - want), n) for n, (t, c) in enumerate(heard) if n not in used and abs(t - want) < 0.75]
            if cand:
                n = min(cand)[1]; used.add(n); d = heard[n][0] - (s_['tapeOn'] + shift); out.append(n)
            else: out.append(None)
        return out, used
    best, best_used = [None] * len(skims), set()
    if skims and heard:
        for first in range(len(heard)):
            if abs(heard[first][0] - (skims[0]['tapeOn'] + shift)) > 12: continue
            got, used = pair(first)
            if sum(g is not None for g in got) > sum(g is not None for g in best): best, best_used = got, used
    rep['touchesInTheRecording']['withNoContactOnTheTape'] = [[round(t, 3), round(c, 3)] for n, (t, c) in enumerate(heard) if n not in best_used]
    # the engine by the tape (the telemetry the sound was given), for telling the water from the engine after a contact
    frames = tape.get('frames') or []
    def engine(t_from, t_to):
        v = [f['craft']['t'].get('rev') for f in frames if t_from <= f.get('t', -1) <= t_to and isinstance((f.get('craft') or {}).get('t'), dict) and isinstance(f['craft']['t'].get('rev'), (int, float))]
        return round(float(np.median(v)), 2) if v else None
    rows, first_dev, last_dev = [], None, None
    for k, s in enumerate(skims):
        row = {'n': k + 1, 'tapeOn': round(s['tapeOn'], 2), 'tapeOff': None if s.get('tapeOff') is None else round(s['tapeOff'], 2), 'kmh': s.get('kmh'), 'wetSecondsSaid': s.get('wetSecondsSaid')}
        if best[k] is None:
            row['touch'] = {'found': False}; rows.append(row); continue
        t_i, c = heard[best[k]]
        dev = t_i - (s['tapeOn'] + shift)
        if first_dev is None: first_dev = dev
        row['touch'] = {'found': True, 'atRecording': round(t_i, 3), 'coefficient': round(c, 3), 'restOfTheRecording995th': round(floor_all, 3), 'recordingMinusTapeMs': round(dev * 1000),
                        'changeSinceTheContactBeforeMs': None if last_dev is None else round((dev - last_dev) * 1000), 'changeSinceTheFirstContactMs': round((dev - first_dev) * 1000)}
        last_dev = dev
        wet = (s['tapeOff'] - s['tapeOn']) if s.get('tapeOff') is not None else 0.4
        t_end = t_i + wet
        base = float(np.median(envdb[at(t_i - 1.2):at(t_i - 0.15)])) if at(t_i - 0.15) > at(t_i - 1.2) else None
        during = float(np.max(envdb[at(t_i):at(t_end) + 1]))
        mid = float(np.median(envdb[at(t_i + 0.04):at(max(t_i + 0.08, t_end)) + 1]))
        linger = None
        if base is not None:
            j0 = at(t_end)
            for j in range(j0, min(len(envdb) - 5, j0 + 150)):
                if np.all(envdb[j:j + 5] <= base + 2.0):
                    linger = round((j - j0) * 0.02, 2); break
        # how fast the hiss itself goes: from the end of the contact, how long until the band is 10 dB under its most
        # while wet (this does not depend on what else has changed since before the contact: a damaged airframe, the
        # view, the throttle), and where the band then sits from half a second to a second and a half after the end
        fall10 = None
        j0 = at(t_end)
        for j in range(j0, min(len(envdb) - 3, j0 + 150)):
            if np.all(envdb[j:j + 3] <= during - 10.0):
                fall10 = round((j - j0) * 0.02, 2); break
        later = envdb[at(t_end + 0.5):at(t_end + 1.5)]
        seg = rec[max(0, int((t_i - 0.1) * SR)):int((t_end + 0.6) * SR)]
        best_skip = max((locate(recb, sk, t_end - 0.25, t_end + 0.45) or (0, 0, 0) for sk in skips), key=lambda g: g[1])
        row['hiss'] = {'band': '2.5 to 9 kHz', 'beforeDb': None if base is None else round(base, 1), 'whileWetMiddleDb': round(mid, 1), 'whileWetMostDb': round(during, 1), 'riseDb': None if base is None else round(during - base, 1),
                       'backWithin2DbOfBeforeAfterTheEndS': linger, 'tenDbUnderItsMostAfterTheEndS': fall10,
                       'halfToOneAndAHalfSecondsAfterTheEndOverBeforeDb': None if base is None or not len(later) else round(float(np.median(later)) - base, 1)}
        row['skip'] = {'found': bool(best_skip[1] > 0.2 and best_skip[1] > 2.0 * best_skip[2]), 'atRecording': round(best_skip[0], 3), 'coefficient': round(best_skip[1], 3), 'afterTheTouchS': round(best_skip[0] - t_i, 3), 'tapeSaysS': round(wet, 3)}
        row['loudestSampleDbFS'] = db(np.max(np.abs(seg))) if len(seg) else None
        rev0, rev1 = engine(s['tapeOn'] - 1.2, s['tapeOn'] - 0.15), engine((s.get('tapeOff') or s['tapeOn'] + 0.4) + 0.5, (s.get('tapeOff') or s['tapeOn'] + 0.4) + 1.5)
        after = row['hiss'].get('halfToOneAndAHalfSecondsAfterTheEndOverBeforeDb')
        row['engineRevBeforeAndAfter'] = [rev0, rev1]
        row['whatLingers'] = ('nothing: the band is back where it was' if after is not None and after <= 2.0 else
                              'the engine: its revs rose over the contact, and the band with them' if rev0 is not None and rev1 is not None and rev1 - rev0 >= 0.1 else
                              'another contact follows inside a second and a half' if k + 1 < len(skims) and skims[k + 1]['tapeOn'] - (s.get('tapeOff') or s['tapeOn']) < 1.5 else
                              'NOT EXPLAINED by the engine or another contact: listen')
        rows.append(row)
    rep['contacts'] = rows
    # ---- where there should be no water: before the first contact, and from the end of each contact to the next
    quiet = []
    def none_found(name, t_from, t_to):
        if t_to - t_from < 1.0: return
        there = [[round(t, 3), round(c, 3)] for t, c in heard if t_from <= t <= t_to]
        e = envdb[at(t_from):at(t_to)]
        quiet.append({'stretch': name, 'fromRecording': round(t_from, 2), 'toRecording': round(t_to, 2), 'seconds': round(t_to - t_from, 1), 'touchesFoundThere': there, 'aTouchFound': len(there) > 0,
                      'hissBandMiddleDb': round(float(np.median(e)), 1) if len(e) else None, 'hissBandMostDb': round(float(np.max(e)), 1) if len(e) else None})
    found = [r for r in rows if r.get('touch', {}).get('found')]
    if found:
        t1 = found[0]['touch']['atRecording']
        none_found('ordinary flight: the 20 s before the first contact', max(0, t1 - 20.5), t1 - 0.5)
        for x, y in zip(found, found[1:]):
            end = x['touch']['atRecording'] + ((x['tapeOff'] - x['tapeOn']) if x['tapeOff'] is not None else 0.4)
            if y['touch']['atRecording'] - end > 3.0:
                none_found(f'after contact {x["n"]}, pulled away, until contact {y["n"]}', end + 0.6, y['touch']['atRecording'] - 0.3)
    rep['noWaterExpected'] = quiet
    # ---- an ending
    ends = []
    for typ, sid, rate in (('flight:failure', 'air.crack', 0.8), ('craft:mishap', 'sea.mishap', 1.0)):
        for t, ty, d in ev:
            if ty != typ or sid not in man: continue
            exp = t + shift + (last_dev or 0.0)
            clip = band(played(man[sid]['file'], rate), lo, hi)
            got = locate(recb, clip, exp - 2.5, exp + 2.5)
            seg = rec[max(0, int((exp - 0.3) * SR)):int((exp + 3.0) * SR)]
            lv = lambda t0, t1: None if t1 * SR > len(rec) else db(rms(rec[max(0, int(t0 * SR)):max(1, int(t1 * SR))]))  # noqa: E731  (None: the recording had ended)
            ends.append({'event': typ, 'tapeTime': round(t, 2), 'sound': sid, 'found': bool(got and got[1] > 0.2 and got[1] > 2.0 * got[2]), 'atRecording': None if not got else round(got[0], 3), 'coefficient': None if not got else round(got[1], 3),
                         'recordingMinusTapeMs': None if not got else round((got[0] - (t + shift)) * 1000), 'loudestSampleDbFS': db(np.max(np.abs(seg))) if len(seg) else None,
                         'levelDb': {'the2sBefore': lv(exp - 2.2, exp - 0.2), 'first1s': lv(exp, exp + 1), '2to3sAfter': lv(exp + 2, exp + 3), '5to6sAfter': lv(exp + 5, exp + 6), '9to10sAfter': lv(exp + 9, exp + 10)}})
    rep['endings'] = ends
    rep['otherEvents'] = [[round(t, 2), ty, {k: v for k, v in d.items() if k in ('state', 'cause', 'level', 'part', 'hard', 'kind')}] for t, ty, d in ev if ty.startswith('craft:') or ty in ('flight:damage', 'flight:failure')]
    with open(a.out, 'x') as f:
        json.dump(rep, f, indent=1)
    o = rep['output']
    print(f"output live: {o['live']} (contexts {o['audioContexts']}, connected {o['connectedToADestination']}); recording {rep['seconds']} s, peak {o['recordingPeakDbFS']} dBFS, over full scale by the page's meter: {o['samplesOverFullScaleByThePagesMeter']}; clocks: {rep['clocks']}")
    if 'script' in rep: print(f"script: ok {rep['script']['ok']}, model {rep['script']['model']} (as asserted: {rep['script']['modelOk']}), failed {rep['script']['failed']}")
    for r in rows:
        t, h, s = r.get('touch', {}), r.get('hiss', {}), r.get('skip', {})
        print(f"  contact {r['n']} tape {r['tapeOn']}-{r['tapeOff']} s at {r['kmh']} km/h: touch found {t.get('found')} (r {t.get('coefficient')}), clocks apart by {t.get('changeSinceTheContactBeforeMs')} ms more than at the contact before; hiss +{h.get('riseDb')} dB, 10 dB down {h.get('tenDbUnderItsMostAfterTheEndS')} s after the end, back to before in {h.get('backWithin2DbOfBeforeAfterTheEndS')} s (0.5 to 1.5 s after: {h.get('halfToOneAndAHalfSecondsAfterTheEndOverBeforeDb')} dB over before); skip found {s.get('found')} {s.get('afterTheTouchS')} s after the touch (tape {s.get('tapeSaysS')}); loudest {r.get('loudestSampleDbFS')} dBFS; engine rev {r.get('engineRevBeforeAndAfter')}; after it: {r.get('whatLingers')}")
    th = rep['touchesInTheRecording']
    print(f"  touches in the whole recording: {th['count']} (threshold {th['threshold']}, the rest of it {th['restOfTheRecording995th']}); with no contact on the tape: {th['withNoContactOnTheTape']}")
    for q in quiet: print(f"  {q['stretch']} ({q['seconds']} s): touches found there: {q['touchesFoundThere']}; hiss band middle {q['hissBandMiddleDb']} dB, most {q['hissBandMostDb']}")
    for e in ends: print(f"  {e['event']} at tape {e['tapeTime']}: {e['sound']} found {e['found']} (r {e['coefficient']}), loudest {e['loudestSampleDbFS']} dBFS, level {e['levelDb']}")


if __name__ == '__main__':
    main()
