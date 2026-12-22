#!/usr/bin/env python3
"""Prepare the six Tidewater WAV masters in a staging sound bank before running manifest.py.

    python3 voxcpm2.py --input=masters --out=stage [--verification=verified.json]

The optional verification file maps cue IDs to transcripts and SHA-256 hashes of the
decoded PCM. Refuse stale results if the master, processing or spoken words change.
The game needs only the .ogg files and the manifest. No model runs in the browser.
"""
import argparse
import hashlib
import json
from pathlib import Path

from scipy import signal

from common import SR, normalise, out_dirs, save
from elevenlabs import lines_from_voice_ts, words
from generated import decode, trim_checked


def prepare(src, dest, verification):
    # Only use the existing script parser. All generation happens separately on the user's workstation.
    lines = dict(lines_from_voice_ts())
    takes = json.loads((src / 'takes.json').read_text())
    if len(lines) != 6 or (verification is not None and verification.keys() != lines.keys()):
        raise ValueError('Expected the six cues from parts/voice.ts')
    for cue, text in lines.items():
        master = src / (cue + '.wav')
        take = takes[cue]
        if take['text'] != text or take['wav_sha256'] != hashlib.sha256(master.read_bytes()).hexdigest():
            raise ValueError(f'{cue}: the script or the master differs from the recording log')
        raw = decode(str(master))
        high = signal.sosfilt(signal.butter(2, 70, 'high', fs=SR, output='sos'), raw)
        trimmed, cuts = trim_checked(high, db=-45, head=0.05, tail=0.22)
        clip = normalise(trimmed, -23, shot=True, peak_ceiling_db=-2)
        sid = 'voice.voxcpm2.' + cue
        meta = dict(voice='Tidewater', voiceId='voxcpm2-r64-step60-ref02', text=text,
                    model='VoxCPM2', mode='ultimate', reference='ref_02', rank=64,
                    checkpoint=60, steps=60, cfg=1.5, seed=take['seed'], **cuts)
        entry = dict(file=f'voice/voxcpm2/{cue}.ogg', group='voice.voxcpm2', bus='voice',
                     origin='generated', author='Tidewater (synthetic narrator)',
                     source='VoxCPM2, locally generated with the project voice on 2026-12-22',
                     licence='Project voice. Public redistribution rights have not been verified.',
                     made='voice-mp3 studio WAV, then make/voxcpm2.py, 70 Hz high-pass, trim and level',
                     when='Default narrator when narration is enabled. See parts/voice.ts LINES.',
                     says=f'Spoken: "{text}"', meta=meta)
        entry['class'] = 'voice'
        save(str(dest), sid, clip, entry, kbps=64)
        if verification is not None:
            check = verification[cue]
            pcm = decode(str(dest / entry['file'])).astype('<f4').tobytes()
            if check['pcm_sha256'] != hashlib.sha256(pcm).hexdigest() or words(check['heard']) != words(text):
                raise ValueError(f'{cue}: recheck the encoded audio and its transcript')
            meta.update(heardAs=check['heard'], wordsMatch=1)
            (dest / 'manifest.d' / (sid + '.json')).write_text(json.dumps({sid: entry}, indent=1, sort_keys=True))
        print(cue, entry['duration'], entry['lufs'], entry['peak'], cuts)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--input', required=True, type=Path)
    p.add_argument('--out', required=True, type=Path)
    p.add_argument('--verification', type=Path)
    args = p.parse_args()
    out_dirs(str(args.out))
    prepare(args.input, args.out, json.loads(args.verification.read_text()) if args.verification else None)
