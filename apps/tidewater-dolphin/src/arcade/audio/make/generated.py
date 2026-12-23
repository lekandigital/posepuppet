#!/usr/bin/env python3
"""Historical processing notes. Narrator generation and writing into an existing bank
are disabled. Use manifest.py --refresh-narration to restore David from the verified archive.

What ElevenLabs generated (on the Mac, by elevenlabs.py), made ready on the box: trimmed,
levelled, checked, and either shipped or kept as a runner-up for the listening page.

    python3 generated.py --out=<folder> --in=<folder holding voice-*/ and sfx/ with their log.jsonl> [--no-asr]
    python3 generated.py --out=<folder> --in=<folder of voice-<name>-take<n>/> --narrator=naturalist
                         --pick=start:voice-lily-take1,offer:voice-lily-take2,... [--cast=<folder of casting paragraphs>]
                         [--audition=<voice-audition.py report>] [--no-asr]

THE NARRATOR (--narrator=david --sole, from 2026-12-22: Lekan's decision that one voice reads everything). The six
lines are shipped as voice.<narrator>.<id> in the core `voice` group from the takes named by --pick, ALL OF ONE
VOICE (refused otherwise). The record of each clip says which voice read it, by the name the service lists it
under, whether it is one of the service's own stock voices or one shared in its library, and with what settings.
No candidates are written and no other set is read, made again or touched.

A SECOND NARRATOR (--narrator=naturalist; how the set archived on 2026-12-22 was made). The six lines are shipped as voice.naturalist.<id> from the takes
named by --pick, one take for each cue, ALL OF ONE VOICE (refused otherwise). The original set (voice.<id>)
is not read, made again or touched. Every other take, and each casting paragraph, goes to <out>/candidates/
at the loudness of what ships, with narrator-audition.json listing them for the listening page. The record
of each clip says which stock voice read it, by that voice's own name, with what settings, and that a
selection nobody has listened to is provisional. No record likens a voice to a person.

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
from pathlib import Path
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
CUES = ['start', 'offer', 'peak', 'swell', 'flat', 'glide']


def short_name(rec):
    """a stock voice's own name: "Lily - Velvety Actress" is Lily"""
    return (rec.get('voice_name') or VOICES.get(rec['voice'], rec['voice'])).split(' - ')[0].strip()


def trim_checked(x, db=-38, head=0.03, tail=0.18, least=0.04):
    """trim() with a note of how loud the loudest thing cut away was (against the clip's peak): a first consonant
    or a soft ending that was cut would show here. The clip runs from the first to the last stretch of at least
    `least` seconds that stays within `db` of its loudest 10 ms, with `head` before and `tail` after.

    Why a stretch and not a sample: every take from the service ends in a blip a few milliseconds long, about 25 dB
    down, up to half a second after the last word. A trim that took the last loud sample for the end of the speech
    cut nothing (two passes, r23 and r24/r25, each kept that half second: the music stayed down after the words
    were over, and in the mix the line's last half second measured UNDER the bed)."""
    e = np.sqrt(signal.fftconvolve(x * x, np.ones(480) / 480, mode='same'))
    peak = float(np.max(e)) + 1e-12
    above = e > peak * 10 ** (db / 20)
    # the stretches that stay above the floor, and of them the ones long enough to be speech
    edges = np.flatnonzero(np.diff(np.concatenate(([0], above.astype(np.int8), [0]))))
    runs = [(int(edges[i]), int(edges[i + 1])) for i in range(0, len(edges), 2) if edges[i + 1] - edges[i] >= int(least * SR)]
    if not runs:
        return x, {'headCutDb': None, 'tailCutDb': None}
    a, b = max(0, runs[0][0] - int(head * SR)), min(len(x), runs[-1][1] + int(tail * SR))
    cut = lambda seg: round(float(20 * np.log10(np.max(seg) / peak + 1e-12)), 1) if len(seg) else None  # noqa: E731
    y = np.array(x[a:b])
    k = int(0.01 * SR)
    y[:k] *= np.linspace(0, 1, k)
    kk = int(0.06 * SR)
    y[-kk:] *= np.linspace(1, 0, kk)
    return y, {'headCutDb': cut(e[:a]), 'tailCutDb': cut(e[b:]), 'secondsCutAtTheTail': round((len(x) - b) / SR, 2)}


def transcribe(asr, x, tag):
    tmp = f'/dev/shm/_generated_{os.getpid()}_{tag}.wav'
    from scipy.io import wavfile
    wavfile.write(tmp, 16000, signal.resample_poly(x, 1, 3).astype(np.float32))
    segs, _ = asr.transcribe(tmp, language='en', beam_size=5)
    return ' '.join(s.text.strip() for s in segs).strip()


def narrator_set(o, root, asr):
    """the second narrator's six lines from picked takes, and every other take as a candidate"""
    sid_of = lambda cue: f'voice.{o.narrator}.{cue}'  # noqa: E731
    pick = dict(p.split(':', 1) for p in o.pick.split(',') if p)
    if sorted(pick) != sorted(CUES):
        raise SystemExit(f'--pick must name a take for each of {CUES}; it names {sorted(pick)}')
    audition = json.load(open(o.audition, encoding='utf-8')) if o.audition else {}
    aud = lambda folder, cue: next((v for k, v in audition.items() if k.endswith(f'{folder}/{cue}')), {})  # noqa: E731
    recs = {cue: logs(os.path.join(o.src, folder))[cue] for cue, folder in pick.items()}
    ids = {r['voice'] for r in recs.values()}
    if len(ids) != 1:
        raise SystemExit(f'REFUSED: the picked takes are of {len(ids)} voices ({sorted(ids)}). A narrator is one speaker.')
    takes, report = [], {}
    # high-passed FIRST, then trimmed: the takes' tails carry rumble under 70 Hz that is louder than the breath after
    # the words, and a trim that looked at the unfiltered take found no end to cut (the second pass, r24)
    hp = lambda x: signal.sosfilt(signal.butter(2, 70, 'high', fs=SR, output='sos'), x)  # noqa: E731
    process = lambda path: normalise(trim_checked(hp(decode(path)))[0], -23, shot=True, peak_ceiling_db=-2)  # noqa: E731
    # ---- what ships
    for cue in CUES:
        rec, folder = recs[cue], pick[cue]
        raw = decode(os.path.join(o.src, folder, rec['file']))
        y, cut = trim_checked(hp(raw))
        x = normalise(y, -23, shot=True, peak_ceiling_db=-2)
        heard = transcribe(asr, x, cue) if asr is not None else None
        same = (words(heard) == words(rec['text'])) if heard is not None else None
        name, take = short_name(rec), folder.rsplit('-', 1)[-1]
        full, library = rec.get('voice_name') or name, rec.get('voice_kind') == 'library'
        if o.sole:
            e = {'file': f'voice/{o.narrator}/{cue}.ogg', 'group': 'voice', 'class': 'voice', 'bus': 'voice', 'origin': 'generated',
                 'when': 'narration, which is off unless the player turns it on: see parts/voice.ts LINES', 'says': f'Spoken: "{rec["text"]}"',
                 'made': f'ElevenLabs text to speech ({rec["at"]}) with the cue\'s direction (pause marks, and the sentences imagined before and after the line, which are never spoken; the settings are in this record), then make/generated.py --narrator --sole: high-passed at 70 Hz, trimmed, levelled',
                 'source': f'ElevenLabs text to speech, model {rec["model"]}, voice "{full}" ({rec["voice"]})' + (': a voice shared in the service\'s Voice Library by one of its users, not one of the service\'s own stock voices' if library else ', one of the service\'s own stock voices') + f'. Generated {rec["at"][:10]}. The account\'s plan: {rec["plan"]}.',
                 'licence': 'ElevenLabs output under the account\'s terms; the voice was chosen by Lekan (2026-12-22). The Free plan asks for attribution: elevenlabs.io. Whether the account\'s plan covers a public release is to be settled with the service\'s terms before one.',
                 'url': 'https://elevenlabs.io', 'author': f'ElevenLabs (synthetic voice "{full}")',
                 'meta': {'text': rec['text'], 'heardAs': heard or '', 'wordsMatch': 1 if same else 0 if same is not None else -1, 'voice': name, 'voiceName': full, 'voiceId': rec['voice'], 'voiceKind': 'library' if library else 'stock', 'take': take, 'model': rec['model'],
                          'settings': rec['settings'], 'seed': rec.get('seed'), 'sent': rec.get('sent', rec['text']), 'imaginedBefore': rec.get('previous_text') or '', 'imaginedAfter': rec.get('next_text') or '', 'takeSha256': rec.get('sha256') or '', **{k: v for k, v in cut.items() if v is not None}}}
        else:
            e = {'file': f'voice/{o.narrator}/{cue}.ogg', 'group': f'voice.{o.narrator}', 'class': 'voice', 'bus': 'voice', 'origin': 'generated',
                 'when': f'narration read by the second narrator ("{o.narrator}"), which is off unless the player turns narration on and chooses it: see parts/voice.ts LINES', 'says': f'Spoken: "{rec["text"]}"',
                 'made': f'make/elevenlabs.py tts ({rec["at"]}) with the cue\'s direction (make/narrator-direction*.json: pause marks and the sentence imagined after the line, never spoken), then make/generated.py --narrator: high-passed at 70 Hz, trimmed, levelled',
                 'source': f'ElevenLabs text to speech, model {rec["model"]}, the service\'s stock voice "{name}" ({rec["voice"]}), generated {rec["at"][:10]} on the account\'s {rec["plan"]} plan.',
                 'licence': 'ElevenLabs output under the account\'s terms, in one of the service\'s own stock voices (Lekan, 2026-12-20: a voice authorized for this project). The Free plan asks for attribution: elevenlabs.io',
                 'url': 'https://elevenlabs.io', 'author': f'ElevenLabs (synthetic voice "{name}")',
                 'meta': {'text': rec['text'], 'heardAs': heard or '', 'wordsMatch': 1 if same else 0 if same is not None else -1, 'voice': name, 'voiceId': rec['voice'], 'take': take, 'model': rec['model'],
                          'settings': rec['settings'], 'seed': rec.get('seed'), 'sent': rec.get('sent', rec['text']), 'imaginedAfter': rec.get('next_text') or '', 'provisional': 1, **{k: v for k, v in cut.items() if v is not None}}}
        e = save(root, sid_of(cue), x, e, kbps=64)
        report[cue] = {'ships': folder, 'voice': name, 'seconds': e['duration'], 'lufs': e['lufs'], 'peak': e['peak'], 'heardAs': heard, 'wordsMatch': same, **cut}
        say(f'  {sid_of(cue):24s} {name} {take}  {e["lufs"]:6.1f} LUFS  {e["duration"]:.2f} s  cut at the head {cut["headCutDb"]} dB, at the tail {cut["tailCutDb"]} dB  heard as: {heard!r}  {"MATCH" if same else "DIFFERS" if same is not None else "not checked"}')
    if o.sole:
        os.makedirs(os.path.join(root, 'candidates'), exist_ok=True)
        with open(os.path.join(root, 'candidates', f'narrator-{o.narrator}-report.json'), 'w', encoding='utf-8') as fh:
            json.dump(report, fh, indent=1)
        return
    # ---- every take, as a candidate at the same loudness (those that ship too, so that all of them are in one list)
    note_for = {'offer': lambda c: f'"light" {c.get("turn", {}).get("liftSemitones")} st against the words before it, held {c.get("turn", {}).get("heldAgainstTheAverageWord")} times the average word; "ahead" falls {c.get("aheadFallSemitones")} st.' if c.get('turn') else '',
                'glide': lambda c: f'"Home" to "way" {c.get("homeToWaySemitones")} st; a beat of {c.get("beatSeconds")} s; "you" {c.get("youLevelDb")} dB against the phrase.' if c else ''}
    for folder in sorted(f for f in os.listdir(o.src) if f.startswith('voice-') and os.path.isdir(os.path.join(o.src, f))):
        for cue, rec in logs(os.path.join(o.src, folder)).items():
            name, take = short_name(rec), folder.rsplit('-', 1)[-1]
            fname = f'voice_{cue}__{name.lower()}-{take}'
            wav_candidate(root, fname, process(os.path.join(o.src, folder, rec['file'])))
            a = aud(folder, cue)
            takes.append({'file': fname + '.ogg', 'voice': name, 'take': take, 'cue': cue, 'text': rec['text'], **({'shipsAs': sid_of(cue)} if pick.get(cue) == folder else {}),
                          'note': (note_for.get(cue, lambda c: '')(a.get('cue') or {}) + ('' if a.get('wordsMatch', True) else ' THE WORDS DIFFER.')).strip()})
    if o.cast and os.path.isdir(o.cast):
        for name in sorted(os.listdir(o.cast)):
            lg = logs(os.path.join(o.cast, name))
            if 'cast' not in lg:
                continue
            rec = lg['cast']
            fname = f'cast__{short_name(rec).lower()}'
            wav_candidate(root, fname, process(os.path.join(o.cast, name, rec['file'])))
            a = next((v for k, v in audition.items() if k.endswith(f'{name}/cast')), {})
            vm = a.get('voiceMeasures') or {}
            takes.append({'file': fname + '.ogg', 'voice': short_name(rec), 'take': '', 'cue': 'cast', 'text': rec['text'],
                          'note': f'{a.get("wordsASecond")} words a second; middle pitch {vm.get("f0MedianHz")} Hz; {round(100 * (vm.get("shareUnder150Hz") or 0))} % of its energy under 150 Hz.' if a else ''})
    order = {c: i for i, c in enumerate(['cast'] + ['offer', 'glide', 'start', 'peak', 'swell', 'flat'])}
    takes.sort(key=lambda t: (order.get(t['cue'], 99), t['voice'], t['take']))
    os.makedirs(os.path.join(root, 'candidates'), exist_ok=True)
    with open(os.path.join(root, 'candidates', 'narrator-audition.json'), 'w', encoding='utf-8') as fh:
        json.dump({'about': 'Every take that was recorded for the second narrator, each in one of the service\'s own stock voices under that voice\'s own name, all at the same loudness. The notes are measurements of the reading against its direction (make/voice-audition.py); nobody has listened to any of them, and none is compared with any person\'s voice.',
                   'ships': {cue: pick[cue] for cue in CUES}, 'takes': takes}, fh, indent=1)
    with open(os.path.join(root, 'candidates', f'narrator-{o.narrator}-report.json'), 'w', encoding='utf-8') as fh:
        json.dump(report, fh, indent=1)
    say(f'  {len(takes)} takes listed for the listening page')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--in', dest='src', required=True)
    ap.add_argument('--ship', default='', help='historical option, no longer accepted')
    ap.add_argument('--no-asr', action='store_true')
    ap.add_argument('--narrator', default='', help="ship the picked takes as voice.<narrator>.<id>; no other set is touched")
    ap.add_argument('--sole', action='store_true', help='the one narrator of the build: its clips go in the core voice group')
    ap.add_argument('--pick', default='')
    ap.add_argument('--cast', default='')
    ap.add_argument('--audition', default='')
    o = ap.parse_args()
    if o.sole or o.narrator or o.ship or (Path(o.out) / 'manifest.json').exists():
        ap.error('Historical workshop only. Restore David with manifest.py --refresh-narration instead.')
    root = out_dirs(o.out)
    report = {'voice': {}, 'sfx': {}}

    asr = None
    if not o.no_asr:
        try:
            from faster_whisper import WhisperModel
            asr = WhisperModel('large-v3', device='cpu', compute_type='int8', cpu_threads=4)
        except Exception as e:  # noqa: BLE001
            say('no speech recogniser here:', e)

    if o.narrator:
        narrator_set(o, root, asr)
        return

    # Archived takes can only be candidates. No folder is eligible to ship.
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
