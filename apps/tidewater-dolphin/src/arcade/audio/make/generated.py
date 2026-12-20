#!/usr/bin/env python3
"""What ElevenLabs generated (on the Mac, by elevenlabs.py), made ready on the box: trimmed,
levelled, checked, and either shipped or kept as a runner-up for the listening page.

    python3 generated.py --out=<folder> --in=<folder holding voice-*/ and sfx/ with their log.jsonl> [--no-asr]

SHIPPED from here:
  voice.<id>      the six narration lines in the first voice folder given by --ship (class voice)
  under.whistle   a bottlenose dolphin's whistle  ┐ only if the file measures like what was asked for
  under.clicks    a train of its clicks           ┘ (a whistle is tonal and high; clicks are impulsive)
Everything else goes to <out>/candidates/ at the same loudness as the shipped sound it would
replace, so the two can be compared on the listening page at matched level.

LABELS. Generated sound is an APPROXIMATION and is marked so; an animal's generated voice is never
"authentic". Each entry's source is the service, the model, the voice or the prompt, the date and
the plan the account was on, taken from the generation log.

INTELLIGIBILITY. Nobody here can listen, so each spoken line is transcribed by a speech recogniser
on the box's CPU (faster-whisper) and the transcript is compared with the script, word for word.
That shows the words are there and in order. It does not show the line is well spoken.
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
from common import SR, loudness, momentary_max, normalise, out_dirs, save, say, true_peak_db  # noqa: E402


def decode(path):
    p = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-nostdin', '-i', path, '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(p.stdout, dtype=np.float32).astype(np.float64)


def trim(x, db=-42, head=0.03, tail=0.14):
    """cut the silence off both ends, leaving a breath"""
    e = np.sqrt(signal.fftconvolve(x * x, np.ones(480) / 480, mode='same'))
    thr = np.max(e) * 10 ** (db / 20)
    idx = np.where(e > thr)[0]
    if not len(idx):
        return x
    a, b = max(0, idx[0] - int(head * SR)), min(len(x), idx[-1] + int(tail * SR))
    y = np.array(x[a:b])
    k = int(0.01 * SR)
    y[:k] *= np.linspace(0, 1, k)
    kk = int(0.06 * SR)
    y[-kk:] *= np.linspace(1, 0, kk)
    return y


def logs(folder):
    out = {}
    p = os.path.join(folder, 'log.jsonl')
    if os.path.exists(p):
        for line in open(p, encoding='utf-8'):
            if line.strip():
                r = json.loads(line)
                out[r['id']] = r
    return out


def words(s):
    return re.findall(r"[a-z']+", s.lower())


def wav_candidate(root, name, x):
    d = os.path.join(root, 'candidates')
    os.makedirs(d, exist_ok=True)
    tmp = os.path.join(d, name + '.wav')
    from scipy.io import wavfile
    wavfile.write(tmp, SR, np.clip(x, -1, 1).astype(np.float32))
    ogg = os.path.join(d, name + '.ogg')
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-nostdin', '-i', tmp, '-c:a', 'libopus', '-b:a', '96k', ogg], check=True)
    return ogg


VOICES = {'JBFqnCBsd6RMkjVDRZzb': 'George', 'SAz9YHcvj6GT2YYXdXww': 'River'}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--in', dest='src', required=True)
    ap.add_argument('--ship', default='voice-george')
    ap.add_argument('--no-asr', action='store_true')
    o = ap.parse_args()
    root = out_dirs(o.out)
    report = {'voice': {}, 'sfx': {}}

    asr = None
    if not o.no_asr:
        try:
            from faster_whisper import WhisperModel
            asr = WhisperModel('large-v3', device='cpu', compute_type='int8', cpu_threads=4)
        except Exception as e:  # noqa: BLE001
            say('no speech recogniser here:', e)

    # ---- the narration
    for folder in sorted(f for f in os.listdir(o.src) if f.startswith('voice-')):
        lg = logs(os.path.join(o.src, folder))
        for i, rec in lg.items():
            x = trim(decode(os.path.join(o.src, folder, rec['file'])))
            x = signal.sosfilt(signal.butter(2, 70, 'high', fs=SR, output='sos'), x)
            x = normalise(x, -23, shot=True, peak_ceiling_db=-2)
            heard, same = None, None
            if asr is not None:
                tmp = os.path.join(root, 'masters', f'_asr_{folder}_{i}.wav')
                os.makedirs(os.path.dirname(tmp), exist_ok=True)
                from scipy.io import wavfile
                wavfile.write(tmp, 16000, signal.resample_poly(x, 1, 3).astype(np.float32))
                segs, _ = asr.transcribe(tmp, language='en', beam_size=5)
                heard = ' '.join(s.text.strip() for s in segs).strip()
                same = words(heard) == words(rec['text'])
            vname = VOICES.get(rec['voice'], rec['voice'])
            info = {'voice': vname, 'seconds': round(len(x) / SR, 2), 'text': rec['text'], 'heardAs': heard, 'wordsMatch': same}
            report['voice'][f'{folder}/{i}'] = info
            if folder == o.ship:
                e = {'file': f'voice/{i}.ogg', 'group': 'voice', 'class': 'voice', 'bus': 'voice', 'origin': 'generated',
                     'when': 'narration, which is off unless the player turns it on: see parts/voice.ts LINES', 'says': f'Spoken: "{rec["text"]}"',
                     'made': f'make/elevenlabs.py tts ({rec["at"]}), then make/generated.py: trimmed, high-passed at 70 Hz, levelled',
                     'source': f'ElevenLabs text to speech, model {rec["model"]}, voice "{vname}" ({rec["voice"]}), generated {rec["at"][:10]} on the account\'s {rec["plan"]} plan',
                     'licence': 'ElevenLabs output under the account\'s terms; use approved by Lekan (2026-12-20). The Free plan asks for attribution: elevenlabs.io',
                     'url': 'https://elevenlabs.io', 'author': 'ElevenLabs (synthetic voice)',
                     'meta': {'text': rec['text'], 'heardAs': heard or '', 'wordsMatch': 1 if same else 0 if same is not None else -1}}
                e = save(root, f'voice.{i}', x, e, kbps=64)
                say(f'  voice.{i:6s} {e["lufs"]:6.1f} LUFS  {e["duration"]:.2f} s  heard as: {heard!r}  {"MATCH" if same else "DIFFERS" if same is not None else "not checked"}')
            else:
                wav_candidate(root, f'voice_{i}__{vname.lower()}', x)
                say(f'  (runner-up) {folder}/{i}  {len(x) / SR:.2f} s  heard as: {heard!r}  {"MATCH" if same else "DIFFERS" if same is not None else "not checked"}')

    # ---- generated effects
    sfx = os.path.join(o.src, 'sfx')
    lg = logs(sfx) if os.path.isdir(sfx) else {}
    for i, rec in lg.items():
        raw = decode(os.path.join(sfx, rec['file']))
        x = raw if rec.get('loop') else trim(raw, db=-38, head=0.02, tail=0.1)
        # what it measures like
        f, pxx = signal.welch(x, SR, nperseg=4096)
        tot = np.sum(pxx)
        cent = float(np.sum(f * pxx) / tot)
        hi = float(np.sum(pxx[f > 3000]) / tot)
        crest = float(np.max(np.abs(x)) / max(np.sqrt(np.mean(x * x)), 1e-9))
        peak_bin = float(f[np.argmax(pxx)])
        info = {'seconds': round(len(x) / SR, 2), 'centroidHz': round(cent), 'shareAbove3k': round(hi, 2), 'crest': round(crest, 1), 'strongestHz': round(peak_bin), 'prompt': rec['prompt']}
        ship = None
        if i == 'luma_whistle' and hi > 0.5 and peak_bin > 2500:
            ship = ('under.whistle', 'Luma\'s whistle: a bottlenose dolphin\'s clear rising and falling whistle.', 'Luma is near and both are under water (at most once in 14 s)')
        if i == 'luma_clicks' and crest > 6:
            ship = ('under.clicks', 'A short train of a dolphin\'s clicks.', 'Luma is near and both are under water (at most once in 14 s)')
        info['shipped'] = ship[0] if ship else None
        report['sfx'][i] = info
        src_line = f'ElevenLabs sound effects, model {rec["model"]}, generated {rec["at"][:10]} on the account\'s {rec["plan"]} plan; prompt: "{rec["prompt"]}"'
        if ship:
            e = {'file': f'underwater/{ship[0].replace(".", "_")}.ogg', 'group': 'underwater', 'class': 'animal', 'kind': 'approximation', 'bus': 'world', 'origin': 'generated',
                 'when': ship[2], 'says': ship[1], 'made': f'make/elevenlabs.py sfx ({rec["at"]}), then make/generated.py: trimmed, levelled',
                 'source': src_line, 'licence': 'ElevenLabs output under the account\'s terms; use approved by Lekan (2026-12-20). The Free plan asks for attribution: elevenlabs.io',
                 'url': 'https://elevenlabs.io', 'author': 'ElevenLabs (generated)', 'meta': {k: v for k, v in info.items() if k not in ('prompt', 'shipped')}}
            e = save(root, ship[0], normalise(x, -23, shot=True), e, kbps=80)
            say(f'  {ship[0]:14s} SHIPPED  {e["lufs"]:6.1f} LUFS  {e["duration"]:.2f} s  centroid {cent:.0f} Hz  above 3 kHz {hi:.2f}  crest {crest:.1f}  strongest {peak_bin:.0f} Hz')
        else:
            y = normalise(x, -23, loop=bool(rec.get('loop')), shot=not rec.get('loop'))
            wav_candidate(root, i, y)
            say(f'  (runner-up) {i:18s} {len(x) / SR:.2f} s  centroid {cent:.0f} Hz  above 3 kHz {hi:.2f}  crest {crest:.1f}  strongest {peak_bin:.0f} Hz')
        os.makedirs(os.path.join(root, 'candidates'), exist_ok=True)
        with open(os.path.join(root, 'candidates', f'{i}.json'), 'w') as fh:
            fh.write(json.dumps({'id': i, 'source': src_line, **info}, indent=1))
    os.makedirs(os.path.join(root, 'candidates'), exist_ok=True)
    with open(os.path.join(root, 'candidates', 'generated-report.json'), 'w') as fh:
        json.dump(report, fh, indent=1)


if __name__ == '__main__':
    main()
