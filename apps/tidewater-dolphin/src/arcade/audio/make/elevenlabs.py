#!/usr/bin/env python3
"""ElevenLabs, from the Mac only: the narration lines, and a few generated candidates.

    python3 elevenlabs.py --env=<file with ELEVENLABS_API_KEY=...> balance
    python3 elevenlabs.py --env=... voices
    python3 elevenlabs.py --env=... tts --voice=<voice id> --out=<folder> [--model=eleven_multilingual_v2] [--only=start,peak]
                          [--direction=narrator-direction.json] [--seed=<n>]
    python3 elevenlabs.py --env=... cast --voices=<id,id,...> --out=<folder> --direction=narrator-direction.json
    python3 elevenlabs.py --env=... sfx --out=<folder> --batch=<json file> [--yes]

RULES THIS SCRIPT KEEPS (the prompt's, and the contract's rule 8):
  - The key is read from the env file and used in one header. It is never printed, never written
    to a file or a log, and this script never runs on the box.
  - Nothing is generated while the game runs: this is a development tool. Its outputs are files.
  - Before a batch it reads the balance and the cost and REFUSES if the batch would need more
    credits than the account has. It never buys anything and cannot.
  - Every generation is recorded beside its file (log.jsonl): the text or prompt, the model, the
    voice, the settings, the credits it cost, the plan the account was on, and the time. That
    record is where the manifest's provenance comes from.

The lines themselves are in ../parts/voice.ts (LINES); this script reads them from there so the
words are kept in one place.

DIRECTION IS NEVER SPOKEN. With --direction a cue's direction reaches the synthesiser as pause marks at
named beats, as the sentence imagined to follow the line (next_text, which conditions the reading and is
not in the audio) and as settings. Before anything is sent, the text to be spoken is stripped of its pause
marks and compared word for word with the line in voice.ts: if they differ, nothing is sent.

`cast` reads one casting paragraph in several voices the account may already use, one folder for each,
so that voices can be compared on the same words before any cue is recorded.

WHAT THIS IS NOT FOR: making a voice that passes for a particular real person. A voice is used under the name
the service lists it by and is never directed towards anyone's; a recording is credited as what it is, and its
record says whether the voice is one of the service's own stock voices or one shared in its library.
"""
import argparse
import datetime
import json
import os
import re
import sys
import urllib.error
import urllib.request

API = 'https://api.elevenlabs.io'


def key_from(path):
    for line in open(path, encoding='utf-8'):
        m = re.match(r'\s*ELEVENLABS_API_KEY\s*=\s*["\']?([^"\'\s]+)', line)
        if m:
            return m.group(1)
    raise SystemExit('no ELEVENLABS_API_KEY in that file')


def call(key, method, path, body=None, accept='application/json'):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'xi-api-key': key, 'accept': accept, 'content-type': 'application/json', 'user-agent': 'sound-dev-tool'})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.read(), dict(r.headers)
    except urllib.error.HTTPError as e:
        detail = e.read().decode('utf-8', 'replace')[:400]
        raise SystemExit(f'ElevenLabs answered {e.code}: {detail}')


def balance(key):
    d = json.loads(call(key, 'GET', '/v1/user/subscription')[0])
    return {'tier': d.get('tier'), 'used': d.get('character_count'), 'limit': d.get('character_limit'), 'left': (d.get('character_limit') or 0) - (d.get('character_count') or 0),
            'resets': d.get('next_character_count_reset_unix')}


def lines_from_voice_ts():
    here = os.path.dirname(os.path.abspath(__file__))
    src = open(os.path.join(here, '..', 'parts', 'voice.ts'), encoding='utf-8').read()
    return [(m.group(1), m.group(2).replace("\\'", "'")) for m in re.finditer(r"\{ id: '(\w+)', text: '((?:[^'\\]|\\.)*)'", src)]


def words(s):
    return re.findall(r"[a-z']+", s.lower())


def spoken_of(sent):
    """what would be heard of a text that is sent: its pause marks and bracketed marks are not words"""
    return re.sub(r'<break[^>]*/>|\[[^\]]*\]', ' ', sent)


def directed(text, cue, pronouns):
    """(text to send, next_text) for a line and its direction; the words to be spoken are the line's and no others"""
    sent = text
    for word, secs in (cue or {}).get('pauses', []):
        if word not in sent:
            raise SystemExit(f'direction names a beat after {word!r}, which is not in the line {text!r}')
        sent = sent.replace(word, f'{word} <break time="{secs}s" />', 1)
    if words(spoken_of(sent)) != words(text):
        raise SystemExit(f'REFUSED: what would be spoken ({spoken_of(sent)!r}) is not the line ({text!r}). Nothing was sent.')
    after = (cue or {}).get('after', '')
    for k, v in pronouns.items():
        after = after.replace('{' + k + '}', v)
    return sent, after


def voice_names(key):
    d = json.loads(call(key, 'GET', '/v1/voices')[0])
    return {v['voice_id']: {'name': v['name'], 'category': v.get('category', ''), 'labels': v.get('labels') or {}} for v in d.get('voices', [])}


def log(out, rec):
    rec['at'] = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    with open(os.path.join(out, 'log.jsonl'), 'a', encoding='utf-8') as f:
        f.write(json.dumps(rec, sort_keys=True) + '\n')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--env', required=True)
    ap.add_argument('cmd', choices=['balance', 'voices', 'tts', 'cast', 'sfx'])
    ap.add_argument('--voices', default='')
    ap.add_argument('--direction', default='')
    ap.add_argument('--seed', type=int, default=None)
    ap.add_argument('--out')
    ap.add_argument('--voice')
    ap.add_argument('--model', default='eleven_multilingual_v2')
    ap.add_argument('--only', default='')
    ap.add_argument('--batch')
    ap.add_argument('--yes', action='store_true')
    o = ap.parse_args()
    key = key_from(o.env)
    b = balance(key)
    if o.cmd == 'balance':
        print(json.dumps(b))
        return
    if o.cmd == 'voices':
        d = json.loads(call(key, 'GET', '/v1/voices')[0])
        for v in d.get('voices', []):
            lab = v.get('labels') or {}
            print(f'{v["voice_id"]}  {v["name"][:28]:28s} {v.get("category", ""):10s} {lab.get("gender", ""):7s} {lab.get("age", ""):12s} {lab.get("accent", ""):12s} {lab.get("description", "") or lab.get("descriptive", "")}  [{lab.get("use_case", "")}]')
        return
    os.makedirs(o.out, exist_ok=True)
    direction = json.load(open(o.direction, encoding='utf-8')) if o.direction else None
    names = voice_names(key) if o.cmd in ('tts', 'cast') else {}

    def who(vid):
        v = names.get(vid)
        if not v:
            raise SystemExit(f'REFUSED: {vid} is not a voice this account has. Nothing was sent.')
        if v['category'] != 'premade':
            print(f'  note: {v["name"]} is a {v["category"]} voice, not one of the service\'s stock voices')
        gender = (v['labels'].get('gender') or '').lower()
        pron = {'they': 'she', 'them': 'her'} if gender == 'female' else {'they': 'he', 'them': 'him'} if gender == 'male' else {'they': 'they', 'them': 'them'}
        return v, pron

    if o.cmd == 'cast':
        if not direction:
            raise SystemExit('cast needs --direction (the casting paragraph and the settings are in it)')
        text, vids = direction['castText'], [x for x in o.voices.split(',') if x]
        cost = len(text) * len(vids)
        print(f'{len(vids)} voices, {cost} characters (about {cost} credits on {o.model}); the account has {b["left"]} of {b["limit"]} left on the {b["tier"]} plan')
        if cost > b['left']:
            raise SystemExit('REFUSED: this would need more credits than the account has. Nothing was generated, and nothing is bought here.')
        for vid in vids:
            v, _ = who(vid)
            folder = os.path.join(o.out, re.sub(r'[^a-z0-9]+', '-', v['name'].split(' - ')[0].lower()).strip('-'))
            os.makedirs(folder, exist_ok=True)
            dest = os.path.join(folder, 'cast.mp3')
            if os.path.exists(dest):
                print(f'  {v["name"]}: already there (kept, not regenerated)')
                continue
            body = {'text': text, 'model_id': o.model, 'voice_settings': direction['settings']}
            if o.seed is not None:
                body['seed'] = o.seed
            audio, _ = call(key, 'POST', f'/v1/text-to-speech/{vid}?output_format=mp3_44100_128', body, accept='audio/mpeg')
            open(dest, 'wb').write(audio)
            log(folder, {'kind': 'cast', 'id': 'cast', 'text': text, 'sent': text, 'model': o.model, 'voice': vid, 'voice_name': v['name'], 'labels': v['labels'], 'category': v['category'], 'settings': body['voice_settings'], 'seed': o.seed,
                         'credits': len(text), 'plan': b['tier'], 'file': 'cast.mp3', 'bytes': len(audio)})
            print(f'  {v["name"]}: {len(audio)} bytes')
    if o.cmd == 'tts':
        only = [x for x in o.only.split(',') if x]
        todo = [(i, t) for i, t in lines_from_voice_ts() if not only or i in only]
        v, pron = who(o.voice)
        plan = []
        for i, t in todo:
            sent, after = directed(t, direction['cues'].get(i), pron) if direction else (t, '')
            plan.append((i, t, sent, after))
        cost = sum(len(sent) for _, _, sent, _ in plan)
        print(f'{len(todo)} lines, {cost} characters (about {cost} credits on {o.model}); the account has {b["left"]} of {b["limit"]} left on the {b["tier"]} plan')
        if cost > b['left']:
            raise SystemExit('REFUSED: this would need more credits than the account has. Nothing was generated, and nothing is bought here.')
        for i, text, sent, after in plan:
            dest = os.path.join(o.out, f'voice_{i}.mp3')
            if os.path.exists(dest):
                print(f'  {i}: already there (kept, not regenerated)')
                continue
            body = {'text': sent, 'model_id': o.model, 'voice_settings': direction['settings'] if direction else {'stability': 0.55, 'similarity_boost': 0.75, 'style': 0.15, 'use_speaker_boost': True}}
            if direction:
                # what is imagined around the line: it shapes the reading and is not in the audio
                body['previous_text'] = direction.get('before', '')
                body['next_text'] = after
            if o.seed is not None:
                body['seed'] = o.seed
            audio, _ = call(key, 'POST', f'/v1/text-to-speech/{o.voice}?output_format=mp3_44100_128', body, accept='audio/mpeg')
            open(dest, 'wb').write(audio)
            log(o.out, {'kind': 'tts', 'id': i, 'text': text, 'sent': sent, 'previous_text': body.get('previous_text'), 'next_text': body.get('next_text'), 'brief': (direction or {}).get('cues', {}).get(i, {}).get('brief'),
                        'model': o.model, 'voice': o.voice, 'voice_name': v['name'], 'labels': v['labels'], 'category': v['category'], 'settings': body['voice_settings'], 'seed': o.seed,
                        'credits': len(sent), 'plan': b['tier'], 'file': os.path.basename(dest), 'bytes': len(audio)})
            print(f'  {i}: {len(audio)} bytes  "{sent}"')
    if o.cmd == 'sfx':
        batch = json.load(open(o.batch, encoding='utf-8'))
        cost = sum(int(round(40 * x['seconds'])) if x.get('seconds') else 200 for x in batch)
        print(f'{len(batch)} sounds, about {cost} credits (40 a second with a set length); the account has {b["left"]} of {b["limit"]} left on the {b["tier"]} plan')
        if cost > b['left']:
            raise SystemExit('REFUSED: this would need more credits than the account has. Nothing was generated, and nothing is bought here.')
        if not o.yes:
            print('(dry run: add --yes to generate)')
            return
        for x in batch:
            dest = os.path.join(o.out, x['id'] + '.mp3')
            if os.path.exists(dest):
                print(f'  {x["id"]}: already there (kept, not regenerated)')
                continue
            body = {'text': x['prompt'], 'prompt_influence': x.get('influence', 0.5), 'model_id': x.get('model', 'eleven_text_to_sound_v2')}
            if x.get('seconds'):
                body['duration_seconds'] = x['seconds']
            if x.get('loop'):
                body['loop'] = True
            audio, _ = call(key, 'POST', '/v1/sound-generation?output_format=mp3_44100_128', body, accept='audio/mpeg')
            open(dest, 'wb').write(audio)
            log(o.out, {'kind': 'sfx', 'id': x['id'], 'prompt': x['prompt'], 'model': body['model_id'], 'seconds': x.get('seconds'), 'loop': bool(x.get('loop')), 'influence': body['prompt_influence'],
                        'credits': int(round(40 * x['seconds'])) if x.get('seconds') else 200, 'plan': b['tier'], 'file': os.path.basename(dest), 'bytes': len(audio)})
            print(f'  {x["id"]}: {len(audio)} bytes')
    print(json.dumps(balance(key)))


if __name__ == '__main__':
    main()
