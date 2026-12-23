#!/usr/bin/env python3
"""A recording of the game's ACTUAL output (make/harness/tidewater-sound.mjs with SOUND_RECORD_TO: everything that
reached the loudspeakers in a play of the real game: Tidewater's own soundscape and the arcade's sound together),
measured, and its speech read back by a recogniser.

    python3 output-measure.py --audio=<run>.webm --out=<new report.json> [--wav=<new file: the decoded recording>]
                              [--threads=8] [--no-asr]

What it says, and what it cannot:
  - the whole recording: length, peak, samples at full scale, loudness (whole, and the loudest and quietest 30 s);
  - WHERE each narration line is in it, to the millisecond, found by laying the shipped clip itself against the
    recording (a correlation in the band speech lives in, 300 Hz to 4 kHz). The clips looked for are the build's
    one narrator's (`voice/voxcpm2/<cue>.ogg`; TW_VOICE_SETS=name:folder,... looks for others, for an older recording);
  - for each line found, WHILE WORDS ARE BEING SAID (windows of a fifth of a second in which the clip itself is
    sounding): the middle and the lowest quarter of how far it stands over the rest, and the share of that time
    in which it is under 3 dB over (this is the figure to compare two readers by: the next one marks a reader down
    for every pause);
  - for each line found: how far it stands over everything else sounding in that band AT THAT MOMENT (from the
    correlation itself: the share of the recording's energy there that is the clip, against the share that is
    not; a clip alone through the same resampling and Opus coding reads 35 dB, so that is the most this can say), the same for its
    last half second, and its level against the two seconds before and after it;
  - what a speech recogniser heard in the whole recording. A line is HEARD when every word of the script's line is
    in the transcript in order. A recogniser making out a line through the water and the music is a measure of the
    mix; it is NOT a person finding it clear, and a recogniser failing is not proof that a person would. (Its word
    times are not used for anything: before a line that follows a splash they were 0.9 s early.)
  - for the line after a second flat entry: the splash before it (its loudest 50 ms in the 1.2 s before the first
    word, how long before, how it stands to the line's own loudest 50 ms, and what the first word begins over).
Nothing is written over: --out and --wav are refused if they exist.
"""
import argparse
import json
import os
import re
import subprocess
import sys

import numpy as np
from scipy import signal

# (TW_AUDIO_MAKE: this folder, when the script itself is run from somewhere else, as on the box beside a served checkout)
HERE = os.environ.get('TW_AUDIO_MAKE') or os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import loudness, true_peak_db  # noqa: E402

SR = 48000


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype='<f4').reshape(-1, 2).astype(np.float64)


def db(x):
    return round(20 * np.log10(max(float(x), 1e-10)), 1)


def rms(x):
    return float(np.sqrt(np.mean(np.square(x)))) if len(x) else 0.0


def words_of(text):
    return re.findall(r"[a-z']+", text.lower().replace('’', "'"))


def script_lines():
    src = open(os.path.join(HERE, '..', 'parts', 'voice.ts')).read()
    block = src[src.index('export const LINES'):]
    block = block[:block.index('];')]
    return [(m.group(1), m.group(2).replace("\\'", "'")) for m in re.finditer(r"\{ id: '([a-z]+)', text: '((?:[^'\\]|\\.)*)'", block)]


BANK = os.path.join(HERE, '..', '..', '..', '..', 'public', 'audio', 'arcade')
SETS = dict(p.split(':', 1) for p in os.environ['TW_VOICE_SETS'].split(',')) if os.environ.get('TW_VOICE_SETS') else {'voxcpm2': os.path.join('voice', 'voxcpm2')}
DS = 4  # the correlation is made at 12 kHz


def find_clip(band_ds, clip_ds, least=0.3):
    """every place the clip lies in the recording: [(start s, correlation coefficient)]"""
    L = len(clip_ds)
    if L < 100 or len(band_ds) <= L:
        return []
    num = signal.fftconvolve(band_ds, clip_ds[::-1], mode='valid')
    cs = np.concatenate([[0.0], np.cumsum(band_ds * band_ds)])
    seg = np.sqrt(np.maximum(cs[L:] - cs[:-L], 1e-12))
    c = num / (seg * np.sqrt(np.sum(clip_ds * clip_ds)) + 1e-12)
    out = []
    c2 = c.copy()
    while True:
        i = int(np.argmax(c2))
        if c2[i] < least:
            break
        out.append((i * DS / SR, float(c2[i])))
        c2[max(0, i - L):i + L] = -1
    return sorted(out)


def coefficient(band, clip, t0, a, b):
    """the correlation of the recording with the clip over the clip's stretch a..b seconds (the recording from t0)"""
    i0 = int(round(t0 * SR)); x = band[i0 + int(a * SR):i0 + int(b * SR)]; y = clip[int(a * SR):int(b * SR)]
    n = min(len(x), len(y))
    if n < 480:
        return 0.0
    x, y = x[:n], y[:n]
    # (the coarse search is good to a quarter of a millisecond; here the last few samples are found)
    best = 0.0
    for sh in range(-6, 7):
        xs = band[i0 + int(a * SR) + sh:i0 + int(a * SR) + sh + n]
        if len(xs) < n:
            continue
        v = float(np.dot(xs, y) / (np.linalg.norm(xs) * np.linalg.norm(y) + 1e-12))
        best = max(best, v)
    return best


def speech_end(clip):
    """where the clip's last word ends, seconds (the clips keep a little room after it): the last 20 ms that is
    within 30 dB of the clip's loudest 20 ms"""
    w = int(0.02 * SR)
    e = np.array([rms(clip[i:i + w]) for i in range(0, len(clip) - w, w)])
    if not len(e) or e.max() <= 0:
        return len(clip) / SR
    live = np.nonzero(e > e.max() * 10 ** (-30 / 20))[0]
    return float((live[-1] + 1) * w / SR)


def while_speaking(band, clip, t0, win=0.2, within_db=12):
    """How far the line stands over everything else WHILE WORDS ARE BEING SAID: the clip's stretch in windows of
    `win` seconds, keeping those where the clip itself is within `within_db` of its own loudest window (a reader who
    pauses between sentences is not marked down for the pause, as the whole-clip figure marks them down), and for
    each the same measure as for the whole. Returns the middle window, the lowest quarter, and the share of the
    speaking time in which the line is less than 3 dB over the rest."""
    w = int(win * SR)
    own = [rms(clip[i:i + w]) for i in range(0, len(clip) - w + 1, w)]
    if not own or max(own) <= 0:
        return None
    floor = max(own) * 10 ** (-within_db / 20)
    over = [over_db(coefficient(band, clip, t0, k * win, (k + 1) * win)) for k, v in enumerate(own) if v >= floor]
    if not over:
        return None
    over.sort()
    return {'windows': len(over), 'secondsSpeaking': round(len(over) * win, 2), 'middleDb': round(float(np.median(over)), 1), 'lowestQuarterDb': round(float(np.percentile(over, 25)), 1), 'lowestDb': over[0],
            'shareUnder3Db': round(sum(1 for o in over if o < 3) / len(over), 2)}


def over_db(c):
    c = min(max(c, 1e-6), 0.99999)
    return round(10 * np.log10(c * c / (1 - c * c)), 1)


def short_rms(x, at, win=0.05):
    a = max(0, int(at * SR)); b = min(len(x), a + int(win * SR))
    return rms(x[a:b])


def loudest(x, t0, t1, win=0.05, hop=0.01):
    best, when = 0.0, t0
    t = max(0.0, t0)
    while t + win <= min(t1, len(x) / SR):
        v = short_rms(x, t, win)
        if v > best:
            best, when = v, t
        t += hop
    return best, when


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--audio', required=True)
    p.add_argument('--out', required=True)
    p.add_argument('--wav')
    p.add_argument('--threads', type=int, default=8)
    p.add_argument('--no-asr', action='store_true')
    a = p.parse_args()
    for f in (a.out, a.wav):
        if f and os.path.exists(f):
            sys.exit(f'REFUSED: {f} exists (nothing is overwritten)')
    x = decode(a.audio)
    mono = x.mean(axis=1)
    n = len(mono)
    rep = {'audio': os.path.abspath(a.audio), 'seconds': round(n / SR, 2), 'what': 'the game\'s actual output in the browser (everything connected to the audio destination), recorded as Opus at 256 kbit/s; not a render'}
    full = int(np.sum(np.abs(x) >= 0.999))
    rep['whole'] = {'peakDbFS': db(np.max(np.abs(x))), 'truePeakDb': round(float(true_peak_db(x)), 1), 'samplesAtFullScale': full, 'lufs': round(float(loudness(x)), 1)}
    per = []
    for i in range(0, n - 30 * SR + 1, 30 * SR):
        seg = x[i:i + 30 * SR]
        if rms(seg.mean(axis=1)) > 1e-6:
            per.append((round(i / SR), round(float(loudness(seg)), 1)))
    if per:
        rep['whole']['every30s'] = per
        rep['whole']['loudest30sLufs'] = max(v for _, v in per); rep['whole']['quietest30sLufs'] = min(v for _, v in per)
    if a.wav:
        from scipy.io import wavfile
        wavfile.write(a.wav, SR, (np.clip(x, -1, 1) * 32767).astype('<i2'))
        rep['wav'] = os.path.abspath(a.wav)
    sos = signal.butter(4, [300, 4000], 'bandpass', fs=SR, output='sos')
    band = signal.sosfilt(sos, mono)
    heard = []
    if not a.no_asr:
        from faster_whisper import WhisperModel
        asr = WhisperModel('large-v3', device='cpu', compute_type='int8', cpu_threads=a.threads)
        mono16 = signal.resample_poly(mono, 1, 3).astype(np.float32)
        segs, _ = asr.transcribe(mono16, language='en', word_timestamps=True, vad_filter=False, condition_on_previous_text=False, beam_size=5)
        for s in segs:
            for w in (s.words or []):
                for tok in words_of(w.word):
                    heard.append({'w': tok, 'a': round(float(w.start), 2), 'b': round(float(w.end), 2), 'p': round(float(w.probability), 2)})
        rep['heardWords'] = len(heard)
        rep['transcript'] = ' '.join(h['w'] for h in heard)
    said = ' '.join(h['w'] for h in heard)
    band_ds = signal.resample_poly(band, 1, DS)
    lines = []
    for narrator, folder in SETS.items():
        for lid, text in script_lines():
            path = os.path.join(BANK, folder, lid + '.ogg')
            if not os.path.exists(path):
                continue
            clip = signal.sosfilt(sos, decode(path).mean(axis=1))
            for (t0, c) in find_clip(band_ds, signal.resample_poly(clip, 1, DS)):
                dur = len(clip) / SR
                t1 = t0 + dur
                c_all = coefficient(band, clip, t0, 0, dur)
                said_to = speech_end(clip)
                c_tail = coefficient(band, clip, t0, max(0, said_to - 0.5), said_to)
                in_line = rms(band[int(t0 * SR):int(t1 * SR)])
                before = rms(band[int(max(0, t0 - 2.5) * SR):int(max(0, t0 - 0.5) * SR)])
                after = rms(band[int(min(n, (t1 + 0.5) * SR)):int(min(n, (t1 + 2.5) * SR))])
                row = {'narrator': narrator, 'line': lid, 'text': text, 'from': round(t0, 3), 'to': round(t1, 3), 'lastWordEnds': round(t0 + said_to, 3), 'correlation': round(c_all, 3),
                       'overWhatIsUnderItDb': over_db(c_all), 'lastHalfSecondOfSpeechOverWhatIsUnderItDb': over_db(c_tail),
                       'speechBandDb': db(in_line), 'overTheTwoSecondsBeforeDb': round(db(in_line) - db(before), 1), 'overTheTwoSecondsAfterDb': round(db(in_line) - db(after), 1)}
                row['whileSpeaking'] = while_speaking(band, clip, t0)
                if not a.no_asr:
                    row['heardByTheRecogniser'] = ' '.join(words_of(text)) in said
                if lid == 'flat':
                    sp, when = loudest(mono, t0 - 1.2, t0)
                    ln, _ = loudest(mono, t0, t1)
                    floor, _ = loudest(mono, t0 - 0.15, t0, win=0.05)
                    row['splash'] = {'loudest50msDb': db(sp), 'secondsBeforeTheFirstWord': round(t0 - when, 2), 'theLinesOwnLoudest50msDb': db(ln), 'splashOverTheLineDb': round(db(sp) - db(ln), 1), 'whatTheFirstWordBeginsOverDb': db(floor), 'theFirstWordsOwn150msDb': db(rms(mono[int(t0 * SR):int((t0 + 0.15) * SR)]))}
                lines.append(row)
    lines.sort(key=lambda r: r['from'])
    rep['linesFound'] = lines
    rep['linesFoundIds'] = [f"{r['narrator']}.{r['line']}" for r in lines]
    with open(a.out, 'x') as f:
        json.dump(rep, f, indent=1)
    print(json.dumps({k: rep[k] for k in ('seconds', 'whole', 'linesFoundIds') if k in rep}))
    for r in lines:
        print(' ', f"{r['narrator']}.{r['line']}", f"{r['from']:.2f}-{r['to']:.2f} s", f"r {r['correlation']}: over what is under it {r['overWhatIsUnderItDb']} dB (its last half second of speech {r['lastHalfSecondOfSpeechOverWhatIsUnderItDb']}); over the 2 s before {r['overTheTwoSecondsBeforeDb']}, after {r['overTheTwoSecondsAfterDb']}", 'heard' if r.get('heardByTheRecogniser') else ('NOT heard by the recogniser' if 'heardByTheRecogniser' in r else ''), r.get('splash', ''))
        ws = r.get('whileSpeaking')
        if ws:
            print('     while words are being said:', f"middle {ws['middleDb']} dB, lowest quarter {ws['lowestQuarterDb']}, lowest {ws['lowestDb']}; under 3 dB for {round(100 * ws['shareUnder3Db'])} % of {ws['secondsSpeaking']} s")
    if not a.no_asr:
        print('  heard:', rep['transcript'][:400])


if __name__ == '__main__':
    main()
