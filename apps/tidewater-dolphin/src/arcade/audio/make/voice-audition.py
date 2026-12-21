#!/usr/bin/env python3
"""Narration takes, measured: the words, and how each cue was read against its direction.

    python3 voice-audition.py --in=<folder of voice-*/ and cast folders, each with log.jsonl> --out=<report.json> [--no-asr]

Nobody here can listen. This measures what can be measured of a reading, so that takes can be compared on
the direction they were given and so that a person's ears start from somewhere:

  the words     a speech recogniser's transcript against the line, word for word (faster-whisper, CPU), with
                each word's start and end
  the voice     median pitch and its range; how much of the speech is voiced and how periodic it is (a clear
                speaking tone against a whisper); the share of energy under 150 Hz (weight in the bass) and
                over 4 kHz; the pace
  the cue       for each line, the things its direction names: where the pitch goes on the word it turns on,
                how long that word is held, how the last word falls and how loud it still is, the length of
                a beat that was asked for

IT DOES NOT MEASURE whether a reading is good, or moving, or whether one voice is like another. It compares
no voice with any person's. A selection made from these numbers is provisional until someone has listened.
"""
import argparse
import json
import os
import re
import subprocess
import sys

import numpy as np
from scipy import signal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import SR, loudness  # noqa: E402


def decode(path):
    p = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-nostdin', '-i', path, '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(p.stdout, dtype=np.float32).astype(np.float64)


def words(s):
    return re.findall(r"[a-z']+", s.lower())


def pitch_track(x, hop=0.01, win=0.04, lo=60.0, hi=420.0):
    """per frame: time, f0 (0 where unvoiced), periodicity (0..1), level dB. Autocorrelation; enough for
    the movement of a voice's pitch across a word, not for its exact value."""
    n, h = int(win * SR), int(hop * SR)
    lag_lo, lag_hi = int(SR / hi), int(SR / lo)
    x = signal.sosfilt(signal.butter(2, [50, 1500], 'band', fs=SR, output='sos'), x)
    w = np.hanning(n)
    out = []
    peak_all = np.sqrt(np.mean(x * x)) + 1e-12
    for a in range(0, len(x) - n, h):
        seg = x[a:a + n] * w
        e = float(np.sqrt(np.mean(seg * seg)))
        lev = 20 * np.log10(e / peak_all + 1e-12)
        if lev < -30:
            out.append((a / SR + win / 2, 0.0, 0.0, lev))
            continue
        ac = signal.fftconvolve(seg, seg[::-1], mode='full')[n - 1:]
        ac = ac / (ac[0] + 1e-18)
        k = lag_lo + int(np.argmax(ac[lag_lo:lag_hi]))
        per = float(ac[k])
        out.append((a / SR + win / 2, SR / k if per > 0.42 else 0.0, per, lev))
    return np.array(out)


def st(f, ref):
    return 12 * np.log2(f / ref) if f > 0 and ref > 0 else None


def span(track, t0, t1):
    m = (track[:, 0] >= t0) & (track[:, 0] < t1)
    f = track[m, 1]
    v = f[f > 0]
    # the level of what is spoken in the span: the frames that are speech (a pause inside a phrase is not a quiet word),
    # averaged as power
    lev = track[m, 3]
    lev = lev[lev > -30]
    level = float(10 * np.log10(np.mean(10 ** (lev / 10)))) if len(lev) else -99.0
    return {'f0': float(np.median(v)) if len(v) else 0.0, 'f0First': float(np.median(v[:max(1, len(v) // 3)])) if len(v) else 0.0, 'f0Last': float(np.median(v[-max(1, len(v) // 3):])) if len(v) else 0.0,
            'f0Max': float(np.percentile(v, 90)) if len(v) else 0.0, 'levelDb': level, 'seconds': float(t1 - t0), 'voiced': float(len(v) / max(1, len(f)))}


def voice_measures(x, track):
    sp = track[track[:, 3] > -30]
    v = sp[sp[:, 1] > 0]
    f, pxx = signal.welch(x, SR, nperseg=4096)
    tot = float(np.sum(pxx)) + 1e-18
    med = float(np.median(v[:, 1])) if len(v) else 0.0
    p10, p90 = (np.percentile(v[:, 1], [10, 90]) if len(v) else (0.0, 0.0))
    return {'f0MedianHz': round(med, 1), 'f0RangeSemitones': round(float(12 * np.log2(p90 / p10)), 1) if p10 > 0 else None,
            'voicedShareOfSpeech': round(float(len(v) / max(1, len(sp))), 2), 'periodicity': round(float(np.mean(v[:, 2])), 2) if len(v) else None,
            'shareUnder150Hz': round(float(np.sum(pxx[f < 150]) / tot), 3), 'shareOver4kHz': round(float(np.sum(pxx[f > 4000]) / tot), 3),
            'centroidHz': round(float(np.sum(f * pxx) / tot))}


def find(ws, word, nth=0):
    hits = [w for w in ws if re.sub(r"[^a-z']", '', w['word'].lower()) == word]
    return hits[nth] if len(hits) > nth else None


def cue_measures(cue, ws, track, med):
    """the things each cue's direction names, as numbers. None where the recogniser did not place the word."""
    if not ws:
        return {}
    r1 = lambda v: None if v is None else round(v, 1)  # noqa: E731
    w = lambda name, nth=0: find(ws, name, nth)  # noqa: E731
    sp = lambda a: span(track, a['start'], a['end']) if a else None  # noqa: E731
    phrase = span(track, ws[0]['start'], ws[-1]['end'])
    mean_word = float(np.mean([x['end'] - x['start'] for x in ws]))
    last = sp(ws[-1])
    out = {'lastWordLevelDb': r1(last['levelDb'] - phrase['levelDb']), 'lastWordFallSemitones': r1(st(last['f0Last'], last['f0First'])), 'lastWordVoiced': round(last['voiced'], 2)}

    def turn(name, before_names):
        a = sp(w(name))
        bs = [sp(w(b)) for b in before_names]
        bs = [b for b in bs if b and b['f0'] > 0]
        if not a or a['f0'] <= 0 or not bs:
            return None
        ref = float(np.median([b['f0'] for b in bs]))
        # the lift is the word's own middle pitch against the words before it; its top (the 90th centile) is given
        # beside it, and is the less trustworthy of the two (a tracker can jump an octave on a creak)
        return {'word': name, 'liftSemitones': r1(st(a['f0'], ref)), 'topSemitones': r1(st(a['f0Max'], ref)), 'heldAgainstTheAverageWord': round(a['seconds'] / mean_word, 2), 'levelDb': r1(a['levelDb'] - phrase['levelDb'])}

    def gap(name):
        a = w(name)
        if not a:
            return None
        i = ws.index(a)
        return round(ws[i + 1]['start'] - a['end'], 2) if i + 1 < len(ws) else None

    if cue == 'start':
        out['turn'] = turn('current', ['the'])
        a = sp(w('waiting'))
        out['waitingAgainstMedianSemitones'] = r1(st(a['f0Last'], med)) if a else None
    if cue == 'offer':
        out['turn'] = turn('light', ['there', 'is', 'a', 'line', 'of'])
        run = [w(n) for n in ['there', 'is', 'a', 'line', 'of']]
        out['runUpSeconds'] = round(run[-1]['end'] - run[0]['start'], 2) if all(run) else None
        a = sp(w('ahead'))
        out['aheadFallSemitones'] = r1(st(a['f0Last'], a['f0First'])) if a else None
    if cue == 'peak':
        out['turn'] = turn('with', ['the', 'water', 'is'])
        out['beatSeconds'] = gap('you')
        a, b = sp(w('take')), span(track, ws[0]['start'], (w('you') or ws[-1])['end'])
        out['takeItLevelDb'] = r1(a['levelDb'] - b['levelDb']) if a else None
    if cue == 'swell':
        out['turn'] = turn('still', ['the', 'swell', 'is'])
        tail = [w(n) for n in ['if', 'you', 'want', 'it']]
        if all(tail):
            t = span(track, tail[0]['start'], tail[-1]['end'])
            h = span(track, ws[0]['start'], (w('there') or ws[3])['end'])
            out['tailSeconds'] = round(t['seconds'], 2)
            out['tailLevelDb'] = r1(t['levelDb'] - h['levelDb'])
    if cue == 'flat':
        out['beatSeconds'] = gap('laughed')
        a = sp(w('laughed'))
        out['laughedFallSemitones'] = r1(st(a['f0Last'], a['f0First'])) if a else None
    if cue == 'glide':
        a, b = sp(w('home')), sp(w('way'))
        out['homeToWaySemitones'] = r1(st(b['f0Last'], a['f0First'])) if a and b else None
        out['beatSeconds'] = gap('way')
        out['turn'] = turn('bay', ['let', 'the'])
        y = sp(w('you'))
        out['youLevelDb'] = r1(y['levelDb'] - phrase['levelDb']) if y else None
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--in', dest='src', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--no-asr', action='store_true')
    o = ap.parse_args()
    if os.path.exists(o.out):
        raise SystemExit(f'REFUSED: {o.out} exists (nothing is overwritten)')
    asr = None
    if not o.no_asr:
        from faster_whisper import WhisperModel
        asr = WhisperModel('large-v3', device='cpu', compute_type='int8', cpu_threads=4)
    report = {}
    for root, _dirs, files in sorted(os.walk(o.src)):
        if 'log.jsonl' not in files:
            continue
        for line in open(os.path.join(root, 'log.jsonl'), encoding='utf-8'):
            if not line.strip():
                continue
            rec = json.loads(line)
            x = decode(os.path.join(root, rec['file']))
            track = pitch_track(x)
            ws, heard = [], None
            if asr is not None:
                tmp = f'/dev/shm/_audition_{os.getpid()}.wav'
                from scipy.io import wavfile
                wavfile.write(tmp, 16000, signal.resample_poly(x, 1, 3).astype(np.float32))
                segs, _ = asr.transcribe(tmp, language='en', beam_size=5, word_timestamps=True)
                segs = list(segs)
                heard = ' '.join(s.text.strip() for s in segs).strip()
                ws = [{'word': w.word.strip(), 'start': float(w.start), 'end': float(w.end)} for s in segs for w in (s.words or [])]
            vm = voice_measures(x, track)
            sp = track[track[:, 3] > -30]
            speech_s = float(sp[-1, 0] - sp[0, 0]) if len(sp) else 0.0
            key = f'{os.path.relpath(root, o.src)}/{rec["id"]}'
            gaps = [round(ws[i + 1]['start'] - ws[i]['end'], 2) for i in range(len(ws) - 1) if re.search(r'[.!?]$', ws[i]['word'])]
            report[key] = {
                'voice': rec.get('voice_name') or rec['voice'], 'voiceId': rec['voice'], 'model': rec['model'], 'settings': rec['settings'], 'seed': rec.get('seed'), 'sent': rec.get('sent', rec['text']), 'nextText': rec.get('next_text'),
                'text': rec['text'], 'heardAs': heard, 'wordsMatch': (words(heard) == words(rec['text'])) if heard is not None else None,
                'seconds': round(len(x) / SR, 2), 'speechSeconds': round(speech_s, 2), 'wordsASecond': round(len(words(rec['text'])) / max(speech_s, 1e-6), 2), 'lufs': round(float(loudness(x)), 1),
                'voiceMeasures': vm, 'sentenceGapsSeconds': gaps, 'cue': cue_measures(rec['id'], ws, track, vm['f0MedianHz']) if rec['id'] != 'cast' else {},
                'words': [[w['word'], round(w['start'], 2), round(w['end'], 2)] for w in ws],
            }
            r = report[key]
            print(f'{key:44s} {r["seconds"]:5.2f} s  {"WORDS OK" if r["wordsMatch"] else "WORDS DIFFER" if r["wordsMatch"] is not None else "not checked":12s} f0 {vm["f0MedianHz"]:6.1f} Hz range {vm["f0RangeSemitones"]} st  voiced {vm["voicedShareOfSpeech"]}  <150Hz {vm["shareUnder150Hz"]}  {r["wordsASecond"]} w/s  {json.dumps(r["cue"])[:260]}')
    json.dump(report, open(o.out, 'w'), indent=1)


if __name__ == '__main__':
    main()
