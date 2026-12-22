// Narration and who reads it: off by default; Tidewater unless a saved choice overrides it; the
// choice kept through a save, with narration off, and across a change in mid-line; the second set fetched only
// when it is wanted; the original reading any cue the chosen narrator cannot.
//
// Where the build's own manifest has no second set, these run on LABELLED FIXTURES (entries added to the test's
// own copy of the manifest, marked `fixture`): they prove the wiring, and say nothing of any recording.
import { ok, done } from '../_t';
import { busLevels, DEFAULT_SETTINGS, narratorOf, NARRATORS, readSettings, type Narrator } from '../../../src/arcade/audio/mix';
import type { SoundManifest } from '../../../src/arcade/audio/manifest';
import { FLAT_LINE_AFTER_S, LINE_DUCK_S, LINE_GAP_S, lineId, LINES, NARRATOR_SETS, narrationFor, narratorsIn } from '../../../src/arcade/audio/parts/voice';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { liveSection } from '../../../src/arcade/audio/adapter';
import { Progress } from '../../../src/arcade/core/Progress';
import { APP, readManifest } from './_fakeaudio';
import { makeRig, type Rig } from './_rig';

const SRC_ARCADE = join(APP, 'src', 'arcade');
const real = readManifest();
const shipped = narratorsIn(real);

// ---- what a settings sheet is given to build the choice from (the state block's `narration`, in either phase)
{
  const offer = narrationFor(real, { voiceOn: true, narrator: 'naturalist' });
  ok('a sheet is told, from the manifest alone: the ids of the whole sets in this build, a name to show for each, which one the next cue will be read by, and whether narration is on', JSON.stringify(offer.narrators) === JSON.stringify(shipped) && shipped.every((n) => typeof offer.names[n] === 'string' && offer.names[n]!.length > 0) && Object.keys(offer.names).length === shipped.length && (!shipped.includes('naturalist') || offer.chosen === 'naturalist') && offer.on === true, offer);
  ok('the original is named "Original (George)" and the second narrator "Naturalist"', offer.names.george === 'Original (George)' && (!shipped.includes('naturalist') || offer.names.naturalist === 'Naturalist'), offer.names);
  const onlyGeorge = { sounds: Object.fromEntries(Object.entries(real.sounds).filter(([id]) => !id.startsWith('voice.') || id.split('.').length === 2)) };
  const fall = narrationFor(onlyGeorge, { voiceOn: true, narrator: 'naturalist' });
  ok('a save that asks for a narrator the build has not got: the sheet is told who will really read (the original), and what was saved is still said', fall.narrators.join() === 'george' && fall.chosen === 'george' && fall.saved === 'naturalist', fall);
  const none = narrationFor(null, { voiceOn: false, narrator: 'george' });
  ok('before the manifest has been read there is nothing to offer, and nothing is offered', none.narrators.length === 0 && none.chosen === null && Object.keys(none.names).length === 0, none);
  ok('with narration off the choice is still told (it is kept while narration is off)', narrationFor(real, { voiceOn: false, narrator: 'george' }).chosen === 'george' && narrationFor(real, { voiceOn: false, narrator: 'george' }).on === false);
}
const hasSecond = shipped.includes('naturalist');

/** the second set as fixtures, for a manifest that has none: copies of the original's records under the second's ids */
const withFixtures = (m: SoundManifest): void => {
  for (const l of LINES) {
    const id = lineId('naturalist', l.id);
    if (m.sounds[id]) continue;
    const g = m.sounds[lineId('george', l.id)];
    m.sounds[id] = { ...g, file: `voice/naturalist/${l.id}.ogg`, group: NARRATOR_SETS.naturalist.group, source: 'TEST FIXTURE: not a recording', says: `TEST FIXTURE for "${l.text}"`, meta: { ...(g.meta ?? {}), fixture: 1 } };
  }
};
const without = (m: SoundManifest): void => { for (const l of LINES) delete m.sounds[lineId('naturalist', l.id)]; };
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const voiceState = (r: Rig): Record<string, unknown> => r.audio.parts.voice.state();
const spoken = (ids: string[]): string[] => ids.filter((id) => id.startsWith('voice.'));

/** every cue of the script, each by its own path through the game's events, a full gap apart; returns what was read */
function allSixCues(r: Rig): string[] {
  const read: string[] = [];
  const next = (ids: string[]): void => { read.push(...spoken(ids)); r.step(LINE_GAP_S + 1); };
  next(r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' }));                       // start
  next(r.emit('event:offer', { event: 'narrows' }));                                                      // offer
  next(r.emit('outing:peak', {}));                                                                        // peak
  r.emit('event:accept', { event: 'narrows' });
  next(r.emit('surge:tier', { tier: 1, direction: 'down' }));                                             // swell
  r.emit('entry', { kind: 'flat' });
  next(r.emit('entry', { kind: 'flat' }));                                                                // flat
  next(r.emit('outing:glide', {}));                                                                       // glide
  return read;
}

// ---- the setting: stable values, and what an old save hears
ok('Tidewater leads the three stable save IDs', NARRATORS.join() === 'voxcpm2,george,naturalist' && DEFAULT_SETTINGS.narrator === 'voxcpm2');
ok('unset and unknown IDs use Tidewater', readSettings({ master: 1 }).narrator === 'voxcpm2' && readSettings(null).narrator === 'voxcpm2' &&
  [undefined, null, '', 'Naturalist', 'river', 7, true, {}].every((v) => narratorOf(v) === 'voxcpm2'));
ok('every explicit choice survives a save, including George', NARRATORS.every((narrator) =>
  readSettings(JSON.parse(JSON.stringify({ narrator, voiceOn: true }))).narrator === narrator));
const saved = JSON.parse(JSON.stringify({ master: 0.9, music: 0.5, effects: 1, quieter: false, voiceOn: false, voice: 0.6, narrator: 'naturalist', pteranodonVoice: true }));
const back = readSettings(saved);
ok('the choice is kept through a save and a reload while narration is off, and leaves the switch, the level and the Pteranodon\'s setting as they were', back.narrator === 'naturalist' && back.voiceOn === false && back.voice === 0.6 && back.pteranodonVoice === true && back.music === 0.5);
ok('who reads changes no level: the buses are the same for either narrator, and silent for both while narration is off', JSON.stringify(busLevels({ ...back, voiceOn: true })) === JSON.stringify(busLevels({ ...back, voiceOn: true, narrator: 'george' })) && busLevels(back).voice === 0);

// ---- through the game's own progress document (core/Progress.ts), as it is written to the browser's storage and read back
{
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
  const SHEET = { master: 1, music: 0.8, effects: 1, quieter: false, pteranodonVoice: false }; // the keys 07's sheet makes the section with
  const p1 = new Progress(store, () => new Date(2026, 11, 21, 9));
  const s1 = p1.section<Record<string, unknown>>('sound', { ...SHEET });
  const fresh = readSettings(s1.data).narrator;
  s1.data.narrator = 'naturalist'; s1.save();                 // one key written in place, as a control of the sheet writes
  s1.data.voiceOn = false; s1.data.quieter = true; s1.save();   // and the sheet's other controls after it
  const p2 = new Progress(store, () => new Date(2026, 11, 22, 9)); // the page loaded again: a new document read from storage
  const again = readSettings(p2.section<Record<string, unknown>>('sound', { ...SHEET }).data);
  ok('a new save selects Tidewater; the choice written into the game\'s progress document is there when the page is loaded again, with narration off and after other settings were changed', fresh === 'voxcpm2' && again.narrator === 'naturalist' && again.voiceOn === false && again.quieter === true, { fresh, again: again.narrator });
  const s3 = new Progress(store, () => new Date(2026, 11, 23, 9)).section<Record<string, unknown>>('sound', { ...SHEET });
  s3.data.narrator = 'someone else'; s3.save();
  ok('an unknown saved value selects Tidewater', readSettings(new Progress(store, () => new Date(2026, 11, 24, 9)).section<Record<string, unknown>>('sound', { ...SHEET }).data).narrator === 'voxcpm2');
}

// ---- the settings are read from the document as it is now, not from an object kept since the game loaded
{
  const mem = new Map<string, string>();
  const p = new Progress({ getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } }, () => new Date(2026, 11, 21, 9));
  const kept = p.section<Record<string, unknown>>('sound', { master: 1, music: 0.8, effects: 1, quieter: false, pteranodonVoice: false }); // what the sound was given as the game loaded
  const later = p.section<Record<string, unknown>>('sound', {}); // anyone asking for the section again: the store puts a NEW object in the document
  later.data.voiceOn = true; later.data.narrator = 'naturalist'; later.save();
  const stale = readSettings(kept.data), live = readSettings(liveSection(p, 'sound', kept.data));
  ok('a narrator chosen through progress.section() after the game has loaded is heard without a reload (the store hands out a new object each time: the one kept from the first call never sees it)', stale.narrator === 'voxcpm2' && stale.voiceOn === false && live.narrator === 'naturalist' && live.voiceOn === true, { keptSince: stale.narrator, fromTheDocument: live.narrator });
  ok('with no section in the document at all, what the sound was given is used', liveSection({ data: {} }, 'sound', kept.data) === kept.data && liveSection({ data: null }, 'sound', kept.data) === kept.data);
}

// ---- with prompt 07's sheet, in a tree that has it (a merge of game/07-glass: this branch does not)
{
  const gearPath = join(SRC_ARCADE, 'ui', 'logic', 'gear.ts'), fixPath = join(SRC_ARCADE, 'ui', 'gallery', 'fixtures.ts');
  if (existsSync(gearPath) && existsSync(fixPath)) {
    type Ctl = { kind: string; id: string; options?: { value: string; label: string }[]; get(): unknown; set(v: unknown): void };
    const gear = (await import(gearPath)) as { gearSections(s: unknown): { id: string; controls: Ctl[] }[]; SOUND_DEFAULTS: Record<string, unknown> };
    const fix = (await import(fixPath)) as { gearFixture(a: () => void, b: () => string, c: () => void, d: () => boolean): { sectionOrMake(n: string, d: Record<string, unknown>): Record<string, unknown> } };
    const host = fix.gearFixture(() => {}, () => 'plain', () => {}, () => true);
    const snd = host.sectionOrMake('sound', { ...gear.SOUND_DEFAULTS });
    const sound = (): Ctl[] => gear.gearSections(host).find((x) => x.id === 'sound')!.controls;
    const ctl = (id: string): Ctl | undefined => sound().find((c) => c.id === id);
    snd.narrator = 'naturalist';
    ctl('voiceOn')!.set(true); ctl('voice')?.set(0.6); ctl('quieter')!.set(true); ctl('pteranodonVoice')!.set(true); ctl('voiceOn')!.set(false);
    const after = readSettings(snd);
    ok('07\'s sheet: its own controls (narration on and off, its level, Quieter, the Pteranodon\'s voice) write beside the narrator and leave it as it was; the sound reads the same section', after.narrator === 'naturalist' && after.voiceOn === false && after.voice === 0.6 && after.quieter === true && after.pteranodonVoice === true && !('narrator' in gear.SOUND_DEFAULTS), after);
    ctl('voiceOn')!.set(true);
    const n = ctl('narrator');
    if (n) {
      const ids = sound().map((c) => c.id);
      ok('07\'s Narrator choice: between Narration and its level, all available narrator IDs, and it writes the key the sound reads', n.kind === 'choice' && (n.options ?? []).map((o) => o.value).join() === shipped.join() && ids.indexOf('narrator') === ids.indexOf('voiceOn') + 1 && ids.indexOf('voice') === ids.indexOf('narrator') + 1 && shipped.every((id) => { n.set(id); return snd.narrator === id && readSettings(snd).narrator === id; }), { ids, options: n.options });
    } else ok('07\'s sheet has no Narrator control yet (the handoff is in COORDINATION/REQUESTS.md, 2026-12-21): the choice is made by the flag and on the listening page until it has', true);
  } else ok('prompt 07\'s sheet is not in this tree (this branch is cut from the Keel tag): the check with its own controls runs in a merge with game/07-glass', true);
}

// ---- what a build can offer
ok(`this build's manifest speaks with: ${shipped.join(' and ')} (a narrator is offered only when all six of its lines are there)`, shipped[0] === 'voxcpm2' && shipped.includes('george') && LINES.every((l) => !!real.sounds[lineId('george', l.id)]));
const five = readManifest(); withFixtures(five); delete five.sounds[lineId('naturalist', 'glide')];
const none = readManifest(); without(none);
ok('five lines of six is not a narrator: with one missing the second is not offered; with none it is not; with all six it is', narratorsIn(five).join() === 'voxcpm2,george' && narratorsIn(none).join() === 'voxcpm2,george' && (() => { const m = readManifest(); withFixtures(m); return narratorsIn(m).join() === NARRATORS.join(); })());
const partial = LINES.filter((l) => !!real.sounds[lineId('naturalist', l.id)]).length;
ok('in the shipped manifest the second set is whole or absent, never part of one', partial === 0 || partial === LINES.length, { linesOfTheSecondSet: partial });

// ---- the default: silent, and nothing of the second set is fetched
{
  const r = await makeRig({}, 'core', 7, { manifest: withFixtures });
  r.step(0.5);
  const read = allSixCues(r);
  await settle();
  const st = voiceState(r);
  ok('NARRATION IS OFF BY DEFAULT: a whole outing through all six cues and nothing is said by any narrator', read.length === 0 && st.said === 0 && st.on === false && st.narrator === 'voxcpm2' && st.voxcpm2 === LINES.length);
  ok('and the second narrator\'s clips are not fetched for a player who has not asked for them', st.naturalist === 0 && st.files === LINES.length);
  // chosen, but narration still off: kept, silent, and still not fetched
  r.audio.setSettings({ ...r.audio.settings, narrator: 'naturalist' });
  r.step(1); await settle();
  const read2 = allSixCues(r);
  ok('the second narrator chosen with narration off: still nothing is said and nothing fetched (the choice waits)', read2.length === 0 && voiceState(r).naturalist === 0 && voiceState(r).narrator === 'naturalist');
}

// ---- all six cues, by each narrator
for (const n of NARRATORS as readonly Narrator[]) {
  const r = await makeRig({ voiceOn: true, narrator: n }, 'core', 7, { manifest: withFixtures });
  r.step(0.5); await settle(); r.step(0.1);
  const read = allSixCues(r);
  ok(`${n} reads all six cues, each from its own moment (start, offer, peak, swell, flat, glide), with its own clips and no other`, read.join() === LINES.map((l) => lineId(n, l.id)).join() && voiceState(r).fellBack === 0, read);
}

// The default set is ready for the first cue. A failed file must not change the saved narrator.
{
  const r = await makeRig({ voiceOn: true }, 'core');
  const expected = LINES.map((l) => lineId('voxcpm2', l.id));
  ok('the main voice is ready immediately, without a frame or a saved choice',
    allSixCues(r).join() === expected.join() && voiceState(r).fellBack === 0 && voiceState(r).naturalist === 0);
  ok('the six main clips match the script, the verified audio and the original level', LINES.every((line, i) => {
    const clip = real.sounds[expected[i]];
    return clip?.file === `voice/voxcpm2/${line.id}.ogg` && clip.group === 'voice.voxcpm2' &&
      clip.bus === 'voice' && clip.class === 'voice' && clip.origin === 'generated' &&
      clip.meta?.text === line.text && clip.meta.wordsMatch === 1 && clip.meta.model === 'VoxCPM2' &&
      Math.abs(clip.lufs - real.sounds[lineId('george', line.id)].lufs) < 0.5;
  }));
  const file = real.sounds[lineId('voxcpm2', 'peak')].file;
  const missing = readManifest();
  delete missing.sounds[lineId('voxcpm2', 'peak')];
  ok('a partial main set is not advertised', !narratorsIn(missing).includes('voxcpm2') && narratorsIn(missing).includes('george'));
  const warn = console.warn;
  const warnings: string[] = [];
  try {
    console.warn = (...a: unknown[]) => { warnings.push(a.map(String).join(' ')); };
    const broken = await makeRig({ voiceOn: true }, 'core', 7, { failFiles: [file] });
    const cues = allSixCues(broken);
    ok('George covers only a failed main clip, then Tidewater resumes', cues.join() ===
      LINES.map((l) => lineId(l.id === 'peak' ? 'george' : 'voxcpm2', l.id)).join() &&
      voiceState(broken).fellBack === 1 && voiceState(broken).narrator === 'voxcpm2' &&
      warnings.filter((w) => w.includes('original voice reads this cue')).length === 1, { cues, warnings });
  } finally { console.warn = warn; }
}

// ---- the second set is fetched when it is first wanted; a cue that comes before it has arrived is read by the original
{
  const warns: string[] = [];
  const warn = console.warn; console.warn = (...a: unknown[]) => { warns.push(a.map(String).join(' ')); };
  const r = await makeRig({ voiceOn: true }, 'core', 7, { manifest: withFixtures });
  r.step(0.5);
  r.audio.setSettings({ ...r.audio.settings, narrator: 'naturalist' });
  // the very next event, before a frame has run and before any fetch could have come back
  const first = spoken(r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' }));
  ok('the narrator changed and a cue arrives before the new set is in: the original reads it (never silence), and it is counted', first.join() === 'voice.start' && voiceState(r).fellBack === 1);
  r.step(0.1); await settle(); r.step(LINE_GAP_S + 1);
  const second = spoken(r.emit('outing:peak', {}));
  ok('the set is fetched by then, and the next cue is the new narrator\'s', second.join() === 'voice.naturalist.peak' && voiceState(r).naturalist === LINES.length);
  ok('the fallback was said once in the console, with which clip and why', warns.filter((w) => w.includes('voice.naturalist.start')).length === 1 && /original voice reads this cue/.test(warns.join('\n')), warns);
  console.warn = warn;
}

// ---- changing narrator while a line is being read
{
  const r = await makeRig({ voiceOn: true, narrator: 'george' }, 'all', 7, { manifest: withFixtures });
  r.step(0.5);
  const a = spoken(r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' }));
  r.step(0.3);
  const src = r.ctx.lastSource, startedBefore = r.ctx.started, saidBefore = r.audio.parts.voice.said;
  r.audio.setSettings({ ...r.audio.settings, narrator: 'naturalist' });
  r.step(0.4);
  const during = voiceState(r);
  ok('the narrator is changed 0.3 s into a line: the line goes on to its end in the voice that began it (nothing is stopped, nothing restarted, nothing said twice)',
    a.join() === 'voice.start' && !!src && !src.ended && during.speaking === true && r.ctx.started === startedBefore && r.audio.parts.voice.said === saidBefore && during.last === 'voice.start');
  r.step(LINE_GAP_S + 1);
  const b = spoken(r.emit('outing:peak', {}));
  ok('and the next cue is read by the new narrator', b.join() === 'voice.naturalist.peak');
  // back again, and at once another cue: the gap still holds, so two readings never overlap
  r.audio.setSettings({ ...r.audio.settings, narrator: 'george' });
  const c = spoken(r.emit('outing:glide', {}));
  ok(`a change of narrator does not open the ${LINE_GAP_S} s gap: a cue straight after one is not read by anyone, so two readings never overlap`, c.length === 0 && r.audio.parts.voice.said === saidBefore + 1);
  // changing back and forth many times starts nothing
  const n0 = r.ctx.started;
  for (let i = 0; i < 40; i++) { r.audio.setSettings({ ...r.audio.settings, narrator: i % 2 ? 'george' : 'naturalist' }); r.step(0.05); }
  ok('flicking the choice forty times starts no sound and replays no cue', r.ctx.started === n0 && r.audio.parts.voice.said === saidBefore + 1);
}

// ---- narration off, and mute, in the middle of a line
{
  const r = await makeRig({ voiceOn: true, narrator: 'naturalist' }, 'all', 7, { manifest: withFixtures });
  r.step(0.5);
  r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' });
  r.step(0.3);
  const gain = (): number => (r.audio.core.bus.voice.gain as unknown as { value: number }).value;
  const before = gain();
  r.audio.setSettings({ ...r.audio.settings, voiceOn: false });
  ok('narration switched off in the middle of a line: the voice bus is shut in that call, whoever is reading', before > 0.5 && gain() === 0);
  r.audio.setSettings({ ...r.audio.settings, voiceOn: true });
  r.audio.setMaster(0.8, true);
  ok('muted in the middle of a line: the master is at zero in that call', (r.audio.core.master.gain as unknown as { value: number }).value === 0);
  r.audio.setMaster(0.8, false);
  r.step(LINE_GAP_S + 1);
  ok('and when both are back the next cue is read, once, by the narrator still chosen', spoken(r.emit('outing:peak', {})).join() === 'voice.naturalist.peak');
}

// ---- clips that are not there
{
  const warns: string[] = [];
  const warn = console.warn; console.warn = (...a: unknown[]) => { warns.push(a.map(String).join(' ')); };
  // (a) a build without the second set, and a save that asks for it
  const r = await makeRig({ voiceOn: true, narrator: 'naturalist' }, 'core', 7, { manifest: without });
  r.step(0.5); await settle();
  const read = allSixCues(r);
  ok('a build without the second set, and a save that asks for it: the original reads every cue, play is not interrupted, and the build offers Tidewater and the original', read.join() === LINES.map((l) => lineId('george', l.id)).join() && voiceState(r).fellBack === LINES.length && r.audio.narrators().join() === 'voxcpm2,george', read);
  ok('each of those is said once in the console as not in this build', LINES.every((l) => warns.filter((w) => w.includes(lineId('naturalist', l.id)) && w.includes('not in this build')).length === 1));
  // (b) one file of the set fails to load
  const r2 = await makeRig({ voiceOn: true, narrator: 'naturalist' }, 'core', 7, { manifest: withFixtures, failFiles: [(() => { const m = readManifest(); withFixtures(m); return m.sounds[lineId('naturalist', 'peak')].file; })()] });
  r2.step(0.5); await settle(); r2.step(0.1);
  const read2 = allSixCues(r2);
  ok('one clip of the set fails to load: that cue alone is read by the original, the other five by the chosen narrator, and nothing throws', read2.join() === LINES.map((l) => lineId(l.id === 'peak' ? 'george' : 'naturalist', l.id)).join() && voiceState(r2).fellBack === 1, read2);
  console.warn = warn;
}

// ---- the rules that hold whoever reads
{
  const r = await makeRig({ voiceOn: true, narrator: 'naturalist' }, 'all', 7, { manifest: withFixtures });
  r.step(0.5);
  r.emit('outing:start', { length: 'free', seed: 1, date: '2026-12-20' });
  const free = spoken(r.emit('event:offer', { event: 'x' })).length + spoken(r.emit('outing:peak', {})).length;
  r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' }); r.step(LINE_GAP_S + 1);
  r.emit('craft:board', { craft: 'm33', kind: 'fly', name: 'Macchi M.33' });
  const flying = spoken(r.emit('outing:glide', {})).length;
  r.emit('craft:leave', { craft: 'm33', kind: 'fly', forced: false });
  ok('free exploration and flight are as silent with the second narrator as with the first', free === 0 && flying === 0);
  // the music is held down for the whole of a line, whoever reads it and however long they take, and comes back after
  const longest = Math.max(...LINES.map((l) => r.manifest.sounds[lineId('naturalist', l.id)].duration));
  const glide = r.manifest.sounds[lineId('naturalist', 'glide')].duration;
  r.emit('outing:glide', {});
  r.step(0.3);
  const speaking = r.audio.parts.voice.state().speaking === true, down = r.audio.core.isDucked('music');
  r.step(glide - 0.4);
  const stillDown = r.audio.core.isDucked('music');
  r.step(Math.max(0.6, LINE_DUCK_S - glide + 0.6));
  const back = !r.audio.core.isDucked('music');
  ok(`the music gives way to the second narrator and stays down to the end of the line (the way home, ${glide.toFixed(2)} s; the longest of this set is ${longest.toFixed(2)} s), then comes back`, speaking && down && stillDown && back, { speaking, down, stillDown, back });
}
{
  // and for the original it is as it was: down for at least 2.2 s, and to the end of any line longer than that
  const r = await makeRig({ voiceOn: true, narrator: 'george' }, 'all', 7, { manifest: withFixtures });
  r.step(0.5);
  r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' });
  r.step(LINE_DUCK_S - 0.1);
  const held = r.audio.core.isDucked('music');
  r.step(0.4);
  ok(`under the original's first line (${r.manifest.sounds['voice.start'].duration.toFixed(2)} s) the music is down for ${LINE_DUCK_S} s, as it always was`, held && !r.audio.core.isDucked('music'));
}

// ---- the line about a flat entry waits for the splash it is about
{
  const r = await makeRig({ voiceOn: true, narrator: 'naturalist' }, 'all', 7, { manifest: withFixtures });
  r.step(0.5);
  r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' }); r.step(LINE_GAP_S + 1);
  r.emit('entry', { kind: 'flat' });
  const n = r.audio.heard.length;
  r.emit('entry', { kind: 'flat' });
  const h = r.audio.heard.slice(n).find((x) => x.id.startsWith('voice.'));
  ok(`a second flat entry: the line is asked for in that call and begins ${FLAT_LINE_AFTER_S} s later, after the slap (it was said in the same instant, under it)`, !!h && h.id === 'voice.naturalist.flat' && Math.abs(h.lateMs - FLAT_LINE_AFTER_S * 1000) < 5 && r.audio.core.isDucked('music'), h ?? null);
  r.step(FLAT_LINE_AFTER_S + r.manifest.sounds[lineId('naturalist', 'flat')].duration - 0.2);
  ok('and the music is still down as that line ends', r.audio.core.isDucked('music'));
}

// ---- the recordings themselves, when the build has them
if (hasSecond) {
  const bad: string[] = [];
  for (const l of LINES) {
    const s = real.sounds[lineId('naturalist', l.id)], g = real.sounds[lineId('george', l.id)];
    if (s.class !== 'voice' || s.bus !== 'voice' || s.group !== NARRATOR_SETS.naturalist.group) bad.push(`${l.id}: class, bus or group`);
    if (s.file === g.file || !s.file.startsWith('voice/naturalist/')) bad.push(`${l.id}: file ${s.file}`);
    if ((s.meta as Record<string, unknown> | undefined)?.fixture) bad.push(`${l.id}: a fixture has been shipped`);
    if ((s.meta as Record<string, unknown> | undefined)?.text !== l.text || (s.meta as Record<string, unknown> | undefined)?.wordsMatch !== 1) bad.push(`${l.id}: the words were not confirmed`);
    if (Math.abs(s.lufs - g.lufs) > 0.5) bad.push(`${l.id}: ${s.lufs} LUFS against the original's ${g.lufs}`);
    if (s.origin !== 'generated' || !/synthetic/i.test(String(s.author)) || !s.source || !s.licence) bad.push(`${l.id}: provenance`);
    if (/attenborough|sound(s)? like|in the style of|imitat|resembl/i.test(`${s.source} ${s.says} ${s.author} ${JSON.stringify(s.meta)}`)) bad.push(`${l.id}: the record likens the voice to a person`);
  }
  ok('the second narrator\'s six clips: their own files and group, levelled with the original\'s (within 0.5 LU), the words confirmed, credited as a synthetic voice by its own name, likened to nobody', bad.length === 0, bad);
  const voices = new Set(LINES.map((l) => String((real.sounds[lineId('naturalist', l.id)].meta as Record<string, unknown>).voiceId ?? '')));
  ok('all six are one speaker (the same voice id in every record)', voices.size === 1 && ![...voices][0].includes(' ') && [...voices][0].length > 8, [...voices]);
} else ok('this build has no second set of recordings: the wiring above ran on labelled fixtures, and the build offers Tidewater and the original', narratorsIn(real).join() === 'voxcpm2,george');
done();
