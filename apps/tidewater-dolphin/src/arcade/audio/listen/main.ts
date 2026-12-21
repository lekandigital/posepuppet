// The listening page: everything the arcade layer can play, listed and playable, through the same
// driver the game uses (driver.ts), fed by scripted sequences (sequences.ts) in real time.
//
//   tools/arcade/dev-server.sh    then open  http://127.0.0.1:5206/src/arcade/audio/listen/
//
// A development page (it needs the dev server). It makes no sound until "Start sound" is pressed,
// loads only local files, and keeps the notes written on it in this browser.

import { dB } from '../acoustics';
import { kindLine, type SoundEntry, type SoundManifest } from '../manifest';
import { DEFAULT_SETTINGS, NARRATORS, type AudioSettings, type Narrator } from '../mix';
import { lineId, LINES, narratorsIn } from '../parts/voice';
import { Runner } from './runner';
import { SEQUENCES, type Sequence } from './sequences';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  return e;
};
const BASE = new URL('/audio/arcade/', location.href).href;
const CAND = new URL('./candidates/box/', location.href).href;
/** the loudness every single sound and every A/B clip is played at on this page, LUFS */
const LISTEN_LUFS = -20;

// ---- theme: the system's unless one is chosen
const theme = $<HTMLSelectElement>('theme');
theme.value = localStorage.getItem('tw06.theme') ?? 'auto';
const applyTheme = (): void => { if (theme.value === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', theme.value); localStorage.setItem('tw06.theme', theme.value); };
theme.onchange = applyTheme; applyTheme();

// ---- notes
const notes: Record<string, string> = JSON.parse(localStorage.getItem('tw06.notes') ?? '{}') as Record<string, string>;
const noteField = (key: string): HTMLInputElement => {
  const i = el('input', { type: 'text', placeholder: 'a note' });
  i.value = notes[key] ?? '';
  i.oninput = () => { if (i.value) notes[key] = i.value; else delete notes[key]; localStorage.setItem('tw06.notes', JSON.stringify(notes)); $('saved').textContent = `${Object.keys(notes).length} notes kept`; };
  return i;
};
const notesText = (): string => Object.entries(notes).map(([k, v]) => `${k}: ${v}`).join('\n');
$('copy').onclick = () => { void navigator.clipboard.writeText(notesText()); $('saved').textContent = 'copied'; };
$('save').onclick = () => { const a = el('a', { href: URL.createObjectURL(new Blob([notesText() + '\n'], { type: 'text/plain' })), download: 'tidewater-sound-notes.txt' }); a.click(); };

let manifest: SoundManifest;
let runner: Runner | null = null;
let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let settings: AudioSettings = { ...DEFAULT_SETTINGS };
let abSource: { stop(): void } | null = null;
const cand = new Map<string, AudioBuffer | null>();

async function ensure(): Promise<Runner> {
  if (runner) return runner;
  ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
  runner = new Runner(ctx, manifest, BASE, settings);
  analyser = ctx.createAnalyser(); analyser.fftSize = 2048;
  runner.audio.core.tap.connect(analyser);
  $('status').textContent = 'loading the first sounds…';
  await runner.audio.loadCore();
  if (ctx.state !== 'running') await ctx.resume();
  $<HTMLButtonElement>('stop').disabled = false;
  $('start').textContent = 'Sound is on';
  let last = performance.now(), peakHold = 0;
  const data = new Float32Array(2048);
  const loop = (now: number): void => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const r = runner!;
    const was = r.playing;
    r.frame(dt);
    if (was && !r.playing) nowPlaying(null);
    analyser!.getFloatTimeDomainData(data);
    let p = 0; for (let i = 0; i < data.length; i++) { const a = Math.abs(data[i]); if (a > p) p = a; }
    peakHold = Math.max(p, peakHold * 0.94);
    const db = 20 * Math.log10(Math.max(peakHold, 1e-5));
    const lv = $('level'); lv.style.width = `${Math.max(0, Math.min(100, (db + 50) * 2))}%`; lv.style.background = db > -1 ? 'var(--bad)' : db > -6 ? 'var(--warn)' : 'var(--ok)';
    const c = r.audio.core.census;
    $('status').textContent = `${c.sources} sources · ${c.nodes} nodes · peak ${db.toFixed(0)} dB${r.playing ? ` · ${r.time.toFixed(1)} / ${r.playing.seconds} s` : ''}`;
    if (r.playing) { $<HTMLProgressElement>('prog').value = r.time; }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  // the page hidden: no frames come, so the way to the device closes (as in the game)
  document.addEventListener('visibilitychange', () => runner?.audio.core.output(!document.hidden, 0.1));
  return runner;
}

function nowPlaying(seq: Sequence | null): void {
  const box = $('now');
  box.hidden = !seq;
  box.textContent = '';
  for (const b of document.querySelectorAll('button.on')) b.classList.remove('on');
  if (!seq) return;
  box.append(el('b', {}, seq.name), el('progress', { id: 'prog', max: String(seq.seconds), value: '0' }), el('span', { class: 'mono', id: 'heard' }, ''));
}

async function playSequence(seq: Sequence, btn: HTMLButtonElement): Promise<void> {
  const r = await ensure();
  stopAll();
  btn.disabled = true; btn.textContent = 'loading…';
  if (seq.needs) applySettings({ ...settings, ...seq.needs }, false);
  await r.loadFor(seq);
  btn.disabled = false; btn.textContent = 'Play';
  nowPlaying(seq);
  btn.classList.add('on');
  r.onEvent = (t, type, ids) => { const h = document.getElementById('heard'); if (h) h.textContent = `${t.toFixed(1)} s  ${type}${ids.length ? '  →  ' + ids.join(', ') : ''}`; };
  r.start(seq);
}

function stopAll(): void {
  runner?.stop();
  abSource?.stop(); abSource = null;
  runner?.audio.shots.stop('listen', 0.08);
  applySettings(settings, false);
  nowPlaying(null);
}
$('stop').onclick = stopAll;
$('start').onclick = () => { void ensure(); };

// ---- settings: the gear sheet's, each one working
function applySettings(s: AudioSettings, keep = true): void {
  if (keep) settings = s;
  runner?.audio.setSettings(s);
}
function buildSettings(): void {
  const box = $('controls');
  const range = (key: 'master' | 'music' | 'effects' | 'world' | 'voice', label: string, note: string): void => {
    const w = el('div', { class: 'ctl' });
    const out = el('span', { class: 'mono' }, String(settings[key]));
    const i = el('input', { type: 'range', min: '0', max: '1', step: '0.05' }); i.value = String(settings[key]);
    i.oninput = () => { out.textContent = i.value; applySettings({ ...settings, [key]: Number(i.value) }); };
    w.append(el('label', {}, label), out, i, el('small', {}, note)); box.append(w);
  };
  const sw = (key: 'quieter' | 'voiceOn' | 'pteranodonVoice', label: string, note: string): void => {
    const w = el('div', { class: 'ctl' });
    const i = el('input', { type: 'checkbox' }); i.checked = settings[key];
    i.onchange = () => applySettings({ ...settings, [key]: i.checked });
    w.append(el('label', {}, label), i, el('small', {}, note)); box.append(w);
  };
  range('master', 'Master', 'Everything, under the game\'s own volume and its mute (M).');
  range('music', 'Music', 'The bed and the layers the surge brings.');
  range('effects', 'Effects', 'Your own moves and the marks of progress.');
  range('world', 'World', 'Engines, water, wind, wings, places.');
  sw('quieter', 'Quieter', 'Engines, wind and music held down; a move\'s confirmation exactly as loud.');
  sw('voiceOn', 'Narration', 'Six short spoken lines at an outing\'s moments. Off unless you turn it on.');
  range('voice', 'Narration level', 'Only when narration is on.');
  {
    // who reads: the two values a save holds. A narrator this build has no recordings for is shown and cannot be chosen
    const w = el('div', { class: 'ctl' });
    const sel = el('select');
    const have = narratorsIn(manifest);
    for (const n of NARRATORS) { const o = el('option', { value: n }, `${NARRATOR_NAME[n]}${have.includes(n) ? '' : ' (not in this build)'}`); if (!have.includes(n)) o.disabled = true; sel.append(o); }
    sel.value = settings.narrator;
    sel.onchange = () => applySettings({ ...settings, narrator: sel.value as Narrator });
    w.append(el('label', {}, 'Narrator'), sel, el('small', {}, 'Who reads the six lines. Kept while narration is off; a line that has begun is finished by the voice that began it.')); box.append(w);
  }
  sw('pteranodonVoice', 'A voice for the Pteranodon', 'Nobody knows what one sounded like. This is a guess, labelled as one. Off unless you turn it on.');
  const m = el('div', { class: 'ctl' });
  const i = el('input', { type: 'checkbox' });
  // the page plays at the host's full volume, muted or not (it was 0.8 after the first toggle and 1 before it)
  i.onchange = () => runner?.audio.setMaster(1, i.checked);
  m.append(el('label', {}, 'Mute'), i, el('small', {}, 'What the game\'s M key and its Sound switch do.')); box.append(m);
}

const NARRATOR_NAME: Record<Narrator, string> = { george: 'Original (George)', naturalist: 'Naturalist' };

// ---- sequences
const FIRST = new Set(['breach', 'sortie-m33-cockpit', 'sortie-s6b-chase', 'pass-mc72', 'depth', 'power-ten', 'pteranodon', 'butterfly', 'outing']);
function buildSequences(): void {
  const box = $('sequences');
  const sorted = [...SEQUENCES].sort((a, b) => Number(FIRST.has(b.id)) - Number(FIRST.has(a.id)));
  for (const seq of sorted) {
    const row = el('div', { class: 'row' });
    const btn = el('button', {}, 'Play');
    btn.onclick = () => { void playSequence(seq, btn); };
    const mid = el('div');
    const title = el('b', {}, seq.name);
    mid.append(title, el('span', { class: 'tag' }, `${Math.round(seq.seconds)} s`));
    if (FIRST.has(seq.id)) mid.append(el('span', { class: 'tag first' }, 'first'));
    if (seq.needs) mid.append(el('span', { class: 'tag' }, 'switches a setting on while it plays'));
    mid.append(el('p', {}, seq.listen));
    row.append(btn, mid, noteField(`sequence ${seq.id}`));
    box.append(row);
  }
}

// ---- playing one file at the page's own level
async function playOne(id: string, slice = -1): Promise<void> {
  const r = await ensure();
  const e = manifest.sounds[id];
  await r.bank.load(e.group);
  runner?.audio.shots.stop('listen', 0.05);
  abSource?.stop(); abSource = null;
  if (e.loop || e.meta?.wholeLoop) {
    // a loop: six seconds of it, with a short fade either side
    const buf = r.bank.get(id); if (!buf || !ctx) return;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.loop = true; if (e.loop) { src.loopStart = e.loop.start; src.loopEnd = e.loop.end; }
    const t = ctx.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(r.bank.gain(id, LISTEN_LUFS), t + 0.08); g.gain.setTargetAtTime(0, t + 6, 0.08);
    src.connect(g); g.connect(r.audio.core.bus[e.bus]); src.start(t, e.loop ? e.loop.start : 0); src.stop(t + 6.6);
    abSource = { stop: () => { try { g.gain.cancelScheduledValues(ctx!.currentTime); g.gain.setTargetAtTime(0, ctx!.currentTime, 0.03); src.stop(ctx!.currentTime + 0.15); } catch { /* */ } } };
  } else r.audio.shots.play(id, { lufs: LISTEN_LUFS, cat: 'listen', dest: r.audio.core.bus[e.bus], slice: slice >= 0 ? slice : undefined });
}

async function candidate(file: string): Promise<AudioBuffer | null> {
  if (cand.has(file)) return cand.get(file)!;
  try {
    const r = await fetch(CAND + file);
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('ogg')) throw new Error('not there');
    const buf = await ctx!.decodeAudioData(await r.arrayBuffer());
    cand.set(file, buf); return buf;
  } catch { cand.set(file, null); return null; }
}

/** a runner-up (made at -23 LUFS on the box, as its report records) at the page's level: the same loudness as what it is compared with */
async function playCandidate(file: string, bus: 'world' | 'voice', loop: boolean): Promise<boolean> {
  const r = await ensure();
  const buf = await candidate(file);
  runner?.audio.shots.stop('listen', 0.05);
  abSource?.stop(); abSource = null;
  if (!buf || !ctx) return false;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = buf; src.loop = loop;
  const t = ctx.currentTime, level = dB(LISTEN_LUFS - -23);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.03);
  if (loop) { g.gain.setTargetAtTime(0, t + 6, 0.08); src.stop(t + 6.6); }
  src.connect(g); g.connect(r.audio.core.bus[bus]); src.start(t);
  abSource = { stop: () => { try { g.gain.cancelScheduledValues(ctx!.currentTime); g.gain.setTargetAtTime(0, ctx!.currentTime, 0.03); src.stop(ctx!.currentTime + 0.15); } catch { /* */ } } };
  return true;
}

// ---- the narrators: the same six lines in each voice, at the same loudness, with nothing under them
interface Audition { file: string; voice: string; take: string; cue: string; text: string; shipsAs?: string; note?: string }
function buildNarrators(): void {
  const box = $('narrators');
  const have = narratorsIn(manifest);
  const on = (): void => applySettings({ ...settings, voiceOn: true, voice: 1 }, false);
  const say = (n: Narrator, id: string): void => { on(); void playOne(lineId(n, id)); };
  const btn = (label: string, f: () => void): HTMLButtonElement => { const b = el('button', {}, label); b.onclick = f; return b; };
  const second = have.includes('naturalist');
  const first = manifest.sounds[lineId('naturalist', 'offer')];
  const p = el('p', { class: 'sub' });
  p.textContent = second
    ? `Both sets are in this build. The Naturalist's six lines are ${String(first?.source ?? '')} Each button plays one line by itself at ${LISTEN_LUFS} LUFS, the same for every voice here, with no music or water under it. Nobody has listened to any of these: the choice of this voice is provisional until you have.`
    : 'This build has only the original set: the Naturalist is not offered in the game, and its buttons here are off.';
  box.append(p);
  let into: HTMLElement = box; // where a row goes: the section, or (when its file has arrived) the audition's own block
  const row = (title: string, what: string, key: string, ...buttons: HTMLElement[]): void => {
    const r = el('div', { class: 'ab' });
    const d = el('div'); d.append(el('b', {}, title), el('p', {}, what));
    r.append(d, ...buttons, noteField(`narrator ${key}`)); into.append(r);
  };
  const nat = (id: string): HTMLButtonElement => { const b = btn('Naturalist', () => say('naturalist', id)); b.disabled = !second; return b; };
  // the two sample readings, first, and blind
  box.append(el('h3', {}, 'Two sample readings, both voices'));
  for (const id of ['offer', 'glide']) {
    const l = LINES.find((x) => x.id === id)!;
    row(`"${l.text}"`, l.when, `sample ${id}`, btn('Original', () => say('george', id)), nat(id));
    // unlabelled: which is which is decided when the page loads, and shown only when asked
    const flip = Math.random() < 0.5;
    const order: Narrator[] = flip ? ['naturalist', 'george'] : ['george', 'naturalist'];
    const reveal = el('span', { class: 'mono' });
    const b1 = btn('First', () => say(order[0], id)), b2 = btn('Second', () => say(order[1], id));
    b1.disabled = b2.disabled = !second;
    row(`The same line, unlabelled`, 'Listen before you look. Which sits better over the bay?', `blind ${id}`, b1, b2, btn('Which was which?', () => { reveal.textContent = ` first: ${NARRATOR_NAME[order[0]]}; second: ${NARRATOR_NAME[order[1]]}`; }), reveal);
  }
  box.append(el('h3', {}, 'All six lines'));
  for (const l of LINES) row(`"${l.text}"`, l.when, `line ${l.id}`, btn('Original', () => say('george', l.id)), nat(l.id));
  // what was auditioned and did not ship (made on the box at -23 LUFS, played here at the page's level): only on a
  // machine that has the audition files
  const aud = el('div'); box.append(el('h3', {}, 'The audition: every voice that was tried'), aud);
  aud.append(el('p', { class: 'sub' }, 'looking for the audition files…'));
  void fetch(CAND + 'narrator-audition.json').then((r) => { if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) throw new Error('not there'); return r.json() as Promise<{ about: string; takes: Audition[] }>; }).then((a) => {
    aud.textContent = '';
    aud.append(el('p', { class: 'sub' }, a.about));
    const byCue = new Map<string, Audition[]>();
    for (const t of a.takes) { if (!byCue.has(t.cue)) byCue.set(t.cue, []); byCue.get(t.cue)!.push(t); }
    into = aud; // the list arrives after the section's last paragraph was written: its rows stay under its own heading
    for (const [cue, takes] of byCue) {
      const buttons = takes.map((t) => btn(`${t.voice}${t.take ? ' ' + t.take : ''}${t.shipsAs ? ' (ships)' : ''}`, () => { on(); void playCandidate(t.file, 'voice', false); }));
      row(cue === 'cast' ? 'The casting paragraph (five lines together, for casting only)' : `"${takes[0].text}"`, cue === 'cast' ? takes[0].text : `Every take of this line. ${takes.filter((t) => t.note).map((t) => `${t.voice} ${t.take}: ${t.note}`).join(' ')}`, `audition ${cue}`, ...buttons);
    }
  }).catch(() => { aud.textContent = ''; aud.append(el('p', { class: 'sub' }, 'The audition files are not on this machine (they are kept beside the page in candidates/, which is not in Git).')); });
  box.append(el('p', { class: 'sub' }, 'Over water and music: the two sequences "An outing with narration, all six lines" above, one for each narrator. River, an earlier runner-up for the original voice, is still in the A/B list below.'));
}

function buildAB(): void {
  const box = $('ab');
  const pair = (name: string, what: string, a: () => void, b: () => Promise<boolean>, key: string): void => {
    const row = el('div', { class: 'ab' });
    const ba = el('button', {}, 'A: ships'), bb = el('button', {}, 'B: runner-up');
    ba.onclick = a;
    bb.onclick = () => { void b().then((ok) => { if (!ok) { bb.textContent = 'B: not on this machine'; bb.disabled = true; } }); };
    const d = el('div'); d.append(el('b', {}, name), el('p', {}, what));
    row.append(d, ba, bb, noteField(`A/B ${key}`)); box.append(row);
  };
  const voice = (b: boolean): void => { applySettings({ ...settings, voiceOn: true, voice: 1 }, false); void b; };
  for (const l of LINES) {
    pair(`Narration: "${l.text}"`, `A is the original voice (George). B is River, the runner-up when the original was cast. ${l.when}.`, () => { voice(true); void playOne(`voice.${l.id}`); }, () => { voice(true); return playCandidate(`voice_${l.id}__river.ogg`, 'voice', false); }, `voice ${l.id}`);
  }
  pair('The Pteranodon\'s wing stroke', 'A: a fishing rod swung through the air, slowed four times (a recording standing in). B: generated by ElevenLabs from a description. Both are approximations.', () => { void playOne('ptero.stroke', 0); }, () => playCandidate('ptero_stroke_gen.ogg', 'world', false), 'ptero stroke');
  pair('The membrane filling in the flare', 'A: wind in palm fronds, slowed. B: generated ("a large canvas sail filling with wind and luffing softly").', () => { void playOne('ptero.flare'); }, () => playCandidate('ptero_flare_gen.ogg', 'world', true), 'ptero flare');
  for (const [c, name] of [['m33', 'Macchi M.33 (Curtiss D-12)'], ['s6b', 'Supermarine S.6B (Rolls-Royce R)'], ['mc72', 'Macchi-Castoldi M.C.72 (Fiat AS.6)']]) {
    pair(`${name}: the engine near full power`, 'A: one of the loops that ship, synthesised from the engine\'s mechanics (in the game it is crossfaded with its neighbours, with the propeller and, where there is one, the supercharger: play the sortie for that). B: six seconds generated by ElevenLabs from a description of the engine. Both are approximations; neither is a recording of this engine.', () => { void playOne(`eng.${c}.pull.085`); }, () => playCandidate(`${c}_gen.ogg`, 'world', true), `engine ${c}`);
  }
  pair('Luma\'s whistle (HELD BACK: does not ship)', 'There is no A: the generated whistle and clicks do not measure like a bottlenose dolphin\'s (nothing above 3 kHz), so Luma is silent in the game. B plays the whistle that was held back, so you can hear why.', () => { /* nothing ships */ }, () => playCandidate('luma_whistle.ogg', 'world', false), 'luma whistle');
}

// ---- every sound
function buildSounds(): void {
  const box = $('sounds');
  const all = Object.entries(manifest.sounds);
  $('count').textContent = `${all.length} sounds, each played at ${LISTEN_LUFS} LUFS here (the game sets each one's own level)`;
  const groups = new Map<string, [string, SoundEntry][]>();
  for (const x of all) { const k = x[1].group; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(x); }
  const title: Record<string, string> = { moves: 'The verb\'s moves and their water', progress: 'Places and progress', music: 'Music', underwater: 'Under water', seaplane: 'The aircraft on the water, the wind, the airframe', rowing: 'Oars', voice: 'Narration (off unless switched on)', 'engine:m33': 'Macchi M.33: Curtiss D-12', 'engine:s6b': 'Supermarine S.6B: Rolls-Royce R', 'engine:mc72': 'Macchi-Castoldi M.C.72: Fiat AS.6', 'animal:pteranodon': 'The Pteranodon', 'animal:butterfly': 'The monarch butterfly' };
  for (const [group, list] of groups) {
    const d = el('details');
    const sum = el('summary', {}, title[group] ?? group); sum.append(el('small', {}, `  ${list.length}`));
    d.append(sum);
    const table = el('table');
    table.innerHTML = '<tr><th></th><th>Sound</th><th>Kind</th><th>What it is, and when it plays</th><th>Source</th><th>LUFS · s</th><th>Note</th></tr>';
    for (const [id, s] of list.sort((a, b) => a[0].localeCompare(b[0]))) {
      const tr = el('tr');
      const play = el('button', {}, '▶'); play.onclick = () => { void playOne(id); };
      const kind = el('td');
      if (s.kind) kind.append(el('span', { class: `kind ${s.kind}`, title: kindLine(s) }, s.kind));
      if (s.speculative) kind.append(document.createTextNode(' '), el('span', { class: 'kind speculative' }, 'speculative'));
      const what = el('td'); what.append(document.createTextNode(s.says + ' '), el('span', { class: 'mono' }, s.when));
      const src = el('td', { class: 'mono' }, s.recorded ? `really recorded: ${s.recorded}` : s.origin === 'synthesised' ? 'synthesised' : s.origin === 'generated' ? 'generated (ElevenLabs)' : s.meta?.inPlace ? 'Tidewater\'s own recording, in place' : 'Tidewater\'s own recordings (CC0), derived');
      const td0 = el('td'); td0.append(play);
      const tdn = el('td'); tdn.append(noteField(id));
      tr.append(td0, el('td', { class: 'n' }, id), kind, what, src, el('td', { class: 'n' }, `${s.lufs.toFixed(1)} · ${s.duration.toFixed(2)}`), tdn);
      table.append(tr);
    }
    d.append(table); box.append(d);
  }
  const held = Object.entries(manifest.held ?? {});
  if (held.length) { const p = el('p', { class: 'sub' }); p.textContent = `Made and held back, not in the game: ${held.map(([k, v]) => `${k} (${v})`).join(' ')}`; box.append(p); }
}

void fetch(`${BASE}manifest.json`).then((r) => r.json()).then((m: SoundManifest) => {
  manifest = m;
  buildSettings(); buildSequences(); buildNarrators(); buildAB(); buildSounds();
  $('saved').textContent = `${Object.keys(notes).length} notes kept`;
}).catch((e) => { $('status').textContent = `could not read the manifest: ${String(e)} (is the dev server running?)`; });
