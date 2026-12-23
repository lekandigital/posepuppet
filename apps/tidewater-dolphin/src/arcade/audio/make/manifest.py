#!/usr/bin/env python3
"""Gather every sound's fragment (manifest.d/*.json, written by the other scripts here) into the
one manifest the game reads, and write the credits from the same records.

    python3 manifest.py --out=<folder> [--tidewater=<Tidewater's audio folder>] [--skip=id,id] [--skip-why="..."]

    python3 manifest.py --refresh-narration --out=public/audio/arcade

Refresh keeps all other records and requires no fragments or generation. Both modes verify and
copy the six archived narration masters, keeping their measured timing. The full build measures
the other sounds that play once (not a loop) from the files as they ship. For each it finds how long
into the file (or each of its slices) the sound really begins: `rise` is, for each slice, three times in
seconds: the end of any silence at the head, the first sample within 20 dB of the sound's own peak, and
the first within 12 dB. A sound started on time whose body arrives 240 ms into its file is 240 ms late;
the game starts a confirmation at its body from these numbers (graph/core.ts, mix.ts).

Writes <out>/manifest.json and <out>/CREDITS.md. Fails (exit 1) if a file is missing, if an
engine, propeller or animal sound has no kind, if anything generated or synthesised is called
authentic or related, or if a recording has no source, licence and address: the same rules as
test/arcade/audio/manifest.ts, checked here first so that a bad label never reaches the repository.
"""
import argparse
import array
import glob
import hashlib
from pathlib import Path
import json
import os
import subprocess
import sys

KIND_REQUIRED = ('engine', 'propeller', 'animal')
ORDER = ['move', 'water', 'music', 'progress', 'engine', 'propeller', 'wind', 'airframe', 'oars', 'animal', 'world', 'voice']


def faults(sounds, root):
    out = []
    for sid, s in sounds.items():
        if s['class'] in KIND_REQUIRED and not s.get('kind'):
            out.append(f'{sid}: an {s["class"]} sound with no kind')
        if s.get('kind') and s['kind'] not in ('authentic', 'related', 'approximation'):
            out.append(f'{sid}: kind {s["kind"]!r}')
        if s['origin'] != 'recording' and s.get('kind') in ('authentic', 'related'):
            out.append(f'{sid}: {s["origin"]} but marked {s["kind"]}')
        if s['origin'] == 'recording' and s.get('kind') == 'approximation' and not s.get('recorded'):
            out.append(f'{sid}: a recording used as an approximation must say what was really recorded')
        if s.get('kind') == 'related' and not s.get('relative'):
            out.append(f'{sid}: related, but the relative is not named')
        if s['origin'] != 'synthesised' and (not s.get('source') or not s.get('licence')):
            out.append(f'{sid}: {s["origin"]} with no source or licence')
        if s['origin'] == 'recording' and not s.get('url'):
            out.append(f'{sid}: a recording with no address')
        for k in ('when', 'says', 'made', 'lufs', 'peak', 'duration', 'bytes'):
            if s.get(k) in (None, ''):
                out.append(f'{sid}: no {k}')
        if not (s.get('meta') or {}).get('inPlace') and not os.path.exists(os.path.join(root, s['file'])):
            out.append(f'{sid}: {s["file"]} is not there')
    return out


def decode(path):
    """the file as a browser will decode it: mono, 48 kHz, floats"""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', '48000', '-'], capture_output=True, check=True).stdout
    a = array.array('f')
    a.frombytes(raw[:len(raw) // 4 * 4])
    return a


def rise_of(seg):
    """[end of the silent head, first sample within 20 dB of the peak, first within 12 dB], in seconds"""
    peak = max((abs(x) for x in seg), default=0.0)
    if peak <= 0:
        return [0.0, 0.0, 0.0]
    out = []
    for th in (peak * 10 ** (-60 / 20), peak * 10 ** (-20 / 20), peak * 10 ** (-12 / 20)):
        i = next((k for k, x in enumerate(seg) if abs(x) > th), 0)
        out.append(round(i / 48000, 4))
    return out


def measure_rise(sounds, root, tidewater):
    """`rise` for every sound that is not a loop (of a region, or of its whole file); a sound in Tidewater's own folder is read from there"""
    missing = []
    for sid, s in sounds.items():
        if s.get('loop') or (s.get('meta') or {}).get('wholeLoop'):
            continue
        path = os.path.join(root, s['file'])
        if (s.get('meta') or {}).get('inPlace'):
            path = os.path.join(tidewater, os.path.basename(s['file'])) if tidewater else ''
        if not path or not os.path.exists(path):
            missing.append(sid)
            continue
        a = decode(path)
        slices = s.get('slices') or [[0, len(a) / 48000]]
        s['rise'] = [rise_of(a[int(off * 48000):int((off + dur) * 48000)]) for off, dur in slices]
    return missing


# Restore the approved Opus files verbatim. Never run an encoder or trust a workshop
# fragment for narration. A stale staging directory must be archived before reuse.
BLOBS = {
    'start': '71a29ca88cf821651c377a8dedbadcb2f7d61d55',
    'offer': 'c95b688285e563079db3c91c89f98c8614215ba3',
    'peak': '9200eea05427bf9fd6d918eac9dcbe160786b60b',
    'swell': '239ccf59114f200a5cd2c1f72edf00050e9c1f22',
    'flat': '6ae6a57dcbbe1267fb40dbe67c71c2a4b8786b69',
    'glide': '2c96a5c307efb39621e5ba3158c244706ec7f40c',
}


def narration(sounds, root):
    archive = Path(__file__).resolve().parents[1] / 'archive/narrators'
    records = json.loads((archive / 'records.json').read_text())['sounds']
    folder = Path(root) / 'voice'
    expected = {folder / 'voxcpm2' / (cue + '.ogg') for cue in BLOBS}
    for file in folder.rglob('*'):
        if file.is_file() and file.name != '.DS_Store' and file not in expected:
            sys.exit(f'Unexpected narration file {file}. Preserve it outside the build first.')
    for sid, entry in list(sounds.items()):
        if sid.startswith('voice.') or entry['class'] == 'voice' or entry['file'].startswith('voice/'):
            del sounds[sid]
    for cue, blob in BLOBS.items():
        sid = 'voice.voxcpm2.' + cue
        entry = records[sid]
        name = 'voxcpm2/' + cue + '.ogg'
        data = (archive / name).read_bytes()
        if (entry['file'] != 'voice/' + name or entry['meta']['voiceId'] != 'voxcpm2-r64-step60-ref02'
                or hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest() != blob):
            sys.exit(f'Wrong archived recording or metadata for {sid}')
        dest = folder / name
        if dest.exists() and dest.read_bytes() != data:
            sys.exit(f'Unexpected bytes at {dest}. Archive them before rebuilding.')
        if not dest.exists():
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
        entry['meta']['voice'] = 'David'
        sounds[sid] = entry


def kind_line(s):
    spec = ' Speculative: nobody knows what this sounded like.' if s.get('speculative') else ''
    if s.get('kind') == 'authentic':
        return f'Authentic: a recording of {s.get("source", "the real thing")}.{spec}'
    if s.get('kind') == 'related':
        return f'Related: a recording of {s.get("relative", "a relative")}, not of the thing itself.{spec}'
    if s.get('kind') == 'approximation':
        if s['origin'] == 'recording':
            return f'Approximation: a recording of something else ({s.get("recorded")}), standing in.{spec}'
        return f'Approximation: {"generated" if s["origin"] == "generated" else "synthesised"} from what is known of it, not a recording.{spec}'
    return ''


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--refresh-narration', action='store_true',
                    help='reuse the shipped non-voice records and measurements, no workshop inputs needed')
    ap.add_argument('--skip', default='')
    ap.add_argument('--skip-why', default='')
    ap.add_argument('--tidewater', default='')
    o = ap.parse_args()
    skip = [x for x in o.skip.split(',') if x]
    sounds, figures, figures_from = {}, None, ''
    held = {s: o.skip_why for s in skip}
    if o.refresh_narration:
        if skip:
            ap.error('--skip requires a full build')
        previous = json.loads((Path(o.out) / 'manifest.json').read_text())
        sounds, figures, figures_from, held = (previous[k] for k in ('sounds', 'figures', 'figuresFrom', 'held'))
    fragments = [] if o.refresh_narration else sorted(glob.glob(os.path.join(o.out, 'manifest.d', '*.json')))
    if not fragments and not o.refresh_narration:
        ap.error('no fragments, use --refresh-narration with an existing production manifest')
    for f in fragments:
        d = json.load(open(f, encoding='utf-8'))
        if os.path.basename(f) == '_figures.json':
            figures, figures_from = d['figures'], d.get('figuresFrom', '')
            continue
        for sid, e in d.items():
            if sid in skip:
                continue
            sounds[sid] = e
    narration(sounds, o.out)
    bad = faults(sounds, o.out)
    if bad:
        print('\n'.join(bad), file=sys.stderr)
        sys.exit(1)
    unmeasured = [] if o.refresh_narration else measure_rise(
        {k: v for k, v in sounds.items() if v['class'] != 'voice'}, o.out, o.tidewater)
    if unmeasured:
        print('rise not measured (give --tidewater=<its audio folder> for the sounds played in place): ' + ', '.join(unmeasured), file=sys.stderr)
        sys.exit(1)
    man = {'version': 1, 'sampleRate': 48000, 'figures': figures, 'figuresFrom': figures_from, 'held': held, 'sounds': dict(sorted(sounds.items()))}
    with open(os.path.join(o.out, 'manifest.json'), 'w', encoding='utf-8') as fh:
        json.dump(man, fh, indent=1, ensure_ascii=False)
        fh.write('\n')

    # ---- the credits
    own = [s for s in sounds.values() if not (s.get('meta') or {}).get('inPlace')]
    total = sum(s['bytes'] for s in own)
    L = []
    L += ['# Arcade audio: credits, sources and what each sound is', '',
          'Written by `src/arcade/audio/make/manifest.py` from the same records the game loads (`manifest.json`). Do not edit by hand.', '',
          f'{len(sounds)} sounds; {len(own)} files of the arcade\'s own in this folder ({total / 1048576:.1f} MB, Opus in Ogg at 48 kHz); '
          f'{len(sounds) - len(own)} played in place from Tidewater\'s own audio folder.', '',
          '## What "kind" means', '',
          'Every sound of an engine, a propeller or an animal says what it is:', '',
          '- **authentic**: a recording of that engine type or that species. *There are none in this game yet.*',
          '- **related**: a recording of a named relative. *There are none yet.*',
          '- **approximation**: synthesised from what is known of the thing, generated, or a recording of something else standing in (and then the entry says what was really recorded).', '',
          'Nothing here is presented as more authentic than it is. No recording of a running Curtiss D-12 or Rolls-Royce R was found; the recordings of the Fiat AS.6 run in 2023 belong to the people who made them (see `docs/arcade/06-sound-research.md`).', '',
          '## For the game\'s credits (one line each)', '']
    groups = {}
    for sid, s in sorted(sounds.items()):
        if s['class'] in KIND_REQUIRED:
            key = (s['group'], s['class'], kind_line(s))
            groups.setdefault(key, []).append(sid)
    names = {'engine:m33': 'Macchi M.33 (Curtiss D-12)', 'engine:s6b': 'Supermarine S.6B (Rolls-Royce R)', 'engine:mc72': 'Macchi-Castoldi M.C.72 (Fiat AS.6)', 'animal:pteranodon': 'Pteranodon', 'animal:butterfly': 'Monarch butterfly', 'seaplane': 'Aircraft', 'underwater': 'Under water'}
    for (group, cls, line), ids in sorted(groups.items()):
        L.append(f'- **{names.get(group, group)}**, {cls} ({len(ids)} sound{"s" if len(ids) > 1 else ""}): {line}')
    L += ['', '- **Music**: original, composed and synthesised for this game. Not generated by a music model; quotes nothing.',
          '- **Narration** is on by default. David reads all six lines, generated locally with VoxCPM2 (Ultimate, rank 64, step 60, ref_02, CFG 1.5, 60 diffusion steps). Public redistribution rights are unverified.',
          '- **Water, wind, wood and stone**: Tidewater\'s own field recordings from Freesound, all Creative Commons 0, by the recordists named below.', '']
    held = man['held']
    if held:
        L += ['## Made and held back', ''] + [f'- `{k}`: {v}' for k, v in held.items()] + ['']
    L += ['## Every sound', '', '| Sound | File | Class | Kind | What it is, and when it plays | Source, author, licence | Made by | LUFS | s | KB |', '|---|---|---|---|---|---|---|---|---|---|']
    def key(item):
        sid, s = item
        return (ORDER.index(s['class']) if s['class'] in ORDER else 99, s['group'], sid)
    fam_done = set()
    for sid, s in sorted(sounds.items(), key=key):
        fam = (s.get('meta') or {}).get('family')
        # an engine's loops are one row for each family, not one for each speed
        if fam and fam != 'shot':
            fk = (s['group'], fam)
            if fk in fam_done:
                continue
            fam_done.add(fk)
            sibs = sorted((x for x in sounds.items() if x[1]['group'] == s['group'] and (x[1].get('meta') or {}).get('family') == fam), key=lambda x: x[1]['meta']['rev'])
            revs = ', '.join(f'{x[1]["meta"]["rev"]:g}' for x in sibs)
            kb = sum(x[1]['bytes'] for x in sibs) / 1024
            L.append(f'| `{sid.rsplit(".", 1)[0]}.*` ({len(sibs)} loops) | `{os.path.dirname(s["file"])}/{fam}_*.ogg` | {s["class"]} | **{s.get("kind", "")}** | {fam}: loops made at {revs} of full speed, crossfaded and locked to the telemetry. {s["when"]} | {s.get("source", "synthesised")} | `{s["made"]}` | {s["lufs"]:.0f} | {s["duration"]:.1f} each | {kb:.0f} |')
            continue
        src = s.get('source', 'synthesised here; no recording')
        if s.get('recorded'):
            src += f'. **Really recorded:** {s["recorded"]}'
        if s.get('author'):
            src += f'. By {s["author"]}'
        if s.get('licence'):
            src += f'. {s["licence"]}'
        if s.get('url'):
            src += ' ' + ' '.join(f'<{u}>' for u in s['url'].split())
        kind = f'**{s["kind"]}**' + (' (speculative)' if s.get('speculative') else '') if s.get('kind') else ''
        L.append(f'| `{sid}` | `{s["file"]}` | {s["class"]} | {kind} | {s["says"]} *{s["when"]}* | {src} | `{s["made"]}` | {s["lufs"]:.1f} | {s["duration"]:.2f} | {s["bytes"] / 1024:.0f} |')
    L += ['', '## The engines\' figures', '',
          f'Read from prompt 04\'s `craft/seaplane/figures.ts` ({figures_from}) when the loops were made; the sound keeps no second set.', '',
          '| Aircraft | Cylinders | Engine rpm | Propeller rpm | Blades | Propeller radius (m) |', '|---|---|---|---|---|---|']
    for k, v in (figures or {}).items():
        L.append(f'| {k} | {v["cylinders"]} | {v["engineRpm"]} | {v["propRpm"]} | {v["blades"]} | {v["propRadius"]} |')
    L.append('')
    with open(os.path.join(o.out, 'CREDITS.md'), 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(L))
    by = {}
    for s in own:
        by[s['group']] = by.get(s['group'], 0) + s['bytes']
    print(f'{len(sounds)} sounds, {len(own)} files, {total / 1048576:.2f} MB')
    for g, b in sorted(by.items()):
        print(f'  {g:20s} {b / 1024:8.0f} KB')


if __name__ == '__main__':
    main()
