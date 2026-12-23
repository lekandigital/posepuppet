// One narrator, on by default. The legacy level survives without a player-facing slider.
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { ok, done } from '../_t';
import { busLevels, DEFAULT_SETTINGS, MIX, NARRATOR, narrationLevelAtSwitchOn, readSettings } from '../../../src/arcade/audio/mix';
import type { SoundManifest } from '../../../src/arcade/audio/manifest';
import { FLAT_LINE_AFTER_S, LINE_AFTER_PHRASE_S, LINE_DUCK_S, LINE_GAP_S, lineId, LINES, NARRATOR_SET, narrationFor, narrationIn } from '../../../src/arcade/audio/parts/voice';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { liveSection, narrationSwitchedOn } from '../../../src/arcade/audio/adapter';
import audioModule from '../../../src/arcade/audio/module';
import { Progress } from '../../../src/arcade/core/Progress';
import { Bus } from '../../../src/arcade/kernel/bus';
import { APP, readManifest } from './_fakeaudio';
import { makeRig, type Rig } from './_rig';

const SRC_ARCADE = join(APP, 'src', 'arcade');
const real = readManifest();
const IDS = LINES.map((l) => lineId(l.id));
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const voiceState = (r: Rig): Record<string, unknown> => r.audio.parts.voice.state();
const spoken = (ids: string[]): string[] => ids.filter((id) => id.startsWith('voice.'));
const withWarnings = async <T>(f: (warns: string[]) => Promise<T>): Promise<T> => {
  const warns: string[] = [], warn = console.warn;
  console.warn = (...a: unknown[]) => { warns.push(a.map(String).join(' ')); };
  try { return await f(warns); } finally { console.warn = warn; }
};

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

// ---- one narrator, and nothing else of narration in the build
{
  const voiceRecords = Object.entries(real.sounds).filter(([, s]) => s.class === 'voice').map(([id]) => id).sort();
  ok(`the build's manifest has exactly six spoken records, the narrator's: ${NARRATOR.id}`, voiceRecords.join() === [...IDS].sort().join() && narrationIn(real), voiceRecords);
  const underVoice = Object.values(real.sounds).filter((s) => s.file.startsWith('voice/')).map((s) => s.file).sort();
  ok('and no record of any class points into voice/ but those six files', underVoice.join() === LINES.map((l) => `voice/${NARRATOR.id}/${l.id}.ogg`).sort().join(), underVoice);
  const dir = join(APP, 'public', 'audio', 'arcade', 'voice');
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f).slice(dir.length + 1)])).filter((f) => !f.endsWith('.DS_Store'));
  const onDisk = walk(dir).sort();
  ok('on disk, the folder the game serves narration from holds those six files and no other (no other speaker\'s recording can be fetched from the build)', onDisk.join() === LINES.map((l) => `${NARRATOR.id}/${l.id}.ogg`).sort().join(), onDisk);
  // the code the game runs names no other narrator: the sound's own source, without its archive and its workshop
  const skip = new Set(['archive', 'make', 'listen']);
  const files = (d: string): string[] => readdirSync(d).flatMap((f) => (skip.has(f) ? [] : statSync(join(d, f)).isDirectory() ? files(join(d, f)) : f.endsWith('.ts') ? [join(d, f)] : []));
  const naming = files(join(SRC_ARCADE, 'audio')).filter((f) => { const t = readFileSync(f, 'utf8'); return /voice\.david|naturalist|george|raspy and soft|speechSynthesis/i.test(t) || /soundNarrator|\bNARRATORS\b|narratorOf|NARRATOR_NAME|NARRATOR_SETS/.test(t); }).map((f) => f.slice(SRC_ARCADE.length + 1));
  ok('the sound\'s running code names no other narrator and no choice of one (the earlier sets are in archive/narrators/, which nothing imports or fetches)', naming.length === 0, naming);
  ok('the earlier sets are kept, outside what the game serves', ['george', 'naturalist', 'voxcpm2', 'elevenlabs-david'].every((n) => LINES.every((l) => existsSync(join(SRC_ARCADE, 'audio', 'archive', 'narrators', n, `${l.id}.ogg`)))) && existsSync(join(SRC_ARCADE, 'audio', 'archive', 'narrators', 'records.json')));
}

// ---- what a settings sheet is told: whether this build can speak, and whether narration is on. No choice.
{
  const offer = narrationFor(real, { voiceOn: true });
  ok('a sheet is told, from the manifest alone, that this build speaks with one narrator and that narration is on', offer.narrators.join() === NARRATOR.id && offer.names[NARRATOR.id] === NARRATOR.name && Object.keys(offer.names).length === 1 && offer.chosen === NARRATOR.id && offer.on === true, offer);
  ok('there is never more than one entry, so a sheet that offers a choice only for two or more offers none', narrationFor(real, { voiceOn: false }).narrators.length === 1 && narrationFor(real, { voiceOn: false }).on === false);
  const none = narrationFor(null, { voiceOn: false });
  ok('before the manifest has been read there is nothing to say and nothing is claimed', none.narrators.length === 0 && none.chosen === null && Object.keys(none.names).length === 0, none);
  const five = readManifest(); delete five.sounds[lineId('glide')];
  ok('five lines of six is not narration: a build with one missing does not claim it', !narrationIn(five) && narrationFor(five, { voiceOn: true }).narrators.length === 0 && narrationFor(five, { voiceOn: true }).chosen === null);
}

// ---- the setting: on or off and a level; a narrator saved by an earlier build is not read and changes nothing
ok('narration is on in a new save, and the settings have no narrator in them', DEFAULT_SETTINGS.voiceOn === true && !('narrator' in DEFAULT_SETTINGS) && !('narrator' in readSettings({ master: 1 })) && readSettings(null).voiceOn === true);
{
  const base = { master: 0.9, music: 0.5, effects: 1, quieter: false, voiceOn: true, voice: 0.6, pteranodonVoice: true };
  const plain = JSON.stringify(readSettings(base));
  ok('a save that an earlier build wrote a narrator into (any of the three, or anything else) reads exactly as one without: narration stays as the player left it', ['voxcpm2', 'george', 'naturalist', 'david', 'someone else', 7, {}, [], null].every((narrator) => JSON.stringify(readSettings(JSON.parse(JSON.stringify({ ...base, narrator })))) === plain) && readSettings(base).voiceOn === true && readSettings(base).voice === 0.6);
  const off = readSettings({ ...base, voiceOn: false, narrator: 'naturalist' });
  ok('narration left off stays off, with its level and the other settings as they were', off.voiceOn === false && off.voice === 0.6 && off.pteranodonVoice === true && off.music === 0.5 && busLevels(off).voice === 0 && busLevels({ ...off, voiceOn: true }).voice === 0.6);
}

// ---- through the game's own progress document (core/Progress.ts), as it is written to the browser's storage and read back
{
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
  const SHEET = { master: 1, music: 0.8, effects: 1, quieter: false, pteranodonVoice: false }; // the keys 07's sheet makes the section with
  const p1 = new Progress(store, () => new Date(2026, 11, 21, 9));
  const s1 = p1.section<Record<string, unknown>>('sound', { ...SHEET });
  const fresh = readSettings(s1.data).voiceOn;
  s1.data.voiceOn = true; s1.data.voice = 0.7; s1.save();        // narration turned on, and its level set, as the sheet's controls write
  s1.data.quieter = true; s1.save();
  const again = readSettings(new Progress(store, () => new Date(2026, 11, 22, 9)).section<Record<string, unknown>>('sound', { ...SHEET }).data); // the page loaded again
  ok('a new save enables David, and with a legacy level, it is there when the page is loaded again, after other settings were changed', fresh === true && again.voiceOn === true && again.voice === 0.7 && again.quieter === true, { fresh, again });
  // a save from a build that had a choice of narrator
  const s3 = new Progress(store, () => new Date(2026, 11, 23, 9)).section<Record<string, unknown>>('sound', { ...SHEET });
  s3.data.narrator = 'george'; s3.save();
  const doc = new Progress(store, () => new Date(2026, 11, 24, 9)).section<Record<string, unknown>>('sound', { ...SHEET });
  const read = readSettings(doc.data);
  ok('a narrator in an old save is left where it is (nothing of the player\'s is rewritten) and is not read: narration is still on, at the level set', doc.data.narrator === 'george' && read.voiceOn === true && read.voice === 0.7 && !('narrator' in read), { saved: doc.data.narrator, read });
}

// ---- the settings are read from the document as it is now, not from an object kept since the game loaded
{
  const mem = new Map<string, string>();
  const p = new Progress({ getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } }, () => new Date(2026, 11, 21, 9));
  const kept = p.section<Record<string, unknown>>('sound', { master: 1, music: 0.8, effects: 1, quieter: false, pteranodonVoice: false }); // what the sound was given as the game loaded
  kept.data.voiceOn = false;
  const later = p.section<Record<string, unknown>>('sound', {}); // anyone asking for the section again: the store puts a NEW object in the document
  later.data.voiceOn = true; later.save();
  const stale = readSettings(kept.data), live = readSettings(liveSection(p, 'sound', kept.data));
  ok('narration turned on through progress.section() after the game has loaded is heard without a reload (the store hands out a new object each time: the one kept from the first call never sees it)', stale.voiceOn === false && live.voiceOn === true);
  ok('with no section in the document at all, what the sound was given is used', liveSection({ data: {} }, 'sound', kept.data) === kept.data && liveSection({ data: null }, 'sound', kept.data) === kept.data);
}

// ---- a saved level from an older sheet, zero included, as a save is READ (the sound's side of it; no sheet needed)
{
  const kept = readSettings({ master: 1, music: 0.8, effects: 1, quieter: false, voiceOn: true, voice: 0.35, pteranodonVoice: false });
  ok('an old save\'s narration level is the level he is read at, whatever a sheet shows of it', kept.voice === 0.35 && busLevels(kept).voice === 0.35 && busLevels({ ...kept, voiceOn: false }).voice === 0);
  const zero = readSettings({ master: 1, music: 0.8, effects: 1, quieter: false, voiceOn: true, voice: 0, pteranodonVoice: false });
  ok('THE RAW LEGACY SAVE, read: a save with the narration level at ZERO and narration on has the narrator enabled and silent (the voice bus is at 0). Reading a save raises no level by itself (decided by Lekan, 2026-12-23: the level goes back only when the player switches narration on, which is checked next)', zero.voiceOn === true && zero.voice === 0 && busLevels(zero).voice === 0, zero);
}

// ---- the decision of 2026-12-23: switched from off to on with the saved level at zero, the level goes back to 1.
// Through the module's own install (its listener is the first thing it sets up, before it looks for a browser), the
// kernel's own bus and the game's own progress document; the settings are changed the way 07's sheet changes them:
// written in place, saved, then `settings:change { area, key, value }` published (ui/sources.ts `changed`).
{
  ok('the rule: a level of zero becomes the default (1); any level above zero, and a save with no level, is left as it is', narrationLevelAtSwitchOn(0) === DEFAULT_SETTINGS.voice && DEFAULT_SETTINGS.voice === 1 && narrationLevelAtSwitchOn(-0.2) === 1 && [0.05, 0.35, 0.6, 1, undefined, null, '0', Number.NaN].every((v) => narrationLevelAtSwitchOn(v) === null));
  const mem = new Map<string, string>();
  let writes = 0;
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { writes++; mem.set(k, v); } };
  const LEGACY = { master: 0.4, music: 0.8, effects: 1, quieter: false, pteranodonVoice: false, voiceOn: false, voice: 0, narrator: 'george' };
  const before = new Progress(store, () => new Date(2026, 11, 20, 9));
  (before.data as unknown as { sections: Record<string, unknown> }).sections = { sound: { ...LEGACY } };
  before.save();                                                          // the save an older build left
  const asLeft = [...mem.values()][0];
  const p = new Progress(store, () => new Date(2026, 11, 23, 9));          // the page loaded
  const bus = new Bus();
  audioModule.install({ bus } as never, { progress: p } as never);
  writes = 0;
  const sec = (): Record<string, unknown> => liveSection(p, 'sound', {});
  const tell = (area: string, key: string, value: unknown): void => { p.save(); bus.emit('settings:change' as never, { area, key, value } as never); }; // 07's `changed`
  ok('a save with the level at zero and narration off, LOADED: nothing is rewritten (no write to storage, the section as it was left)', writes === 0 && JSON.stringify(sec()) === JSON.stringify(LEGACY) && [...mem.values()][0] === asLeft, { writes, section: sec() });
  sec().master = 0.5; tell('sound', 'master', 0.5);                       // another sound setting changed in the sheet
  tell('sound', 'voiceOn', false);                                        // narration "switched off" (it is off)
  tell('ui', 'voiceOn', true);                                            // someone else's setting of the same name
  bus.emit('settings:change' as never, { area: 'sound', key: 'voiceOn', value: true } as never); // said to be on, while the save says off
  ok('nothing but the switch puts the level back: another setting changed, narration switched off, another owner\'s setting, and an event the save does not agree with all leave it at zero', sec().voice === 0 && sec().voiceOn === false && writes === 3, { voice: sec().voice, writes });
  writes = 0;
  sec().voiceOn = true; tell('sound', 'voiceOn', true);                   // THE SWITCH, as 07's sheet makes it
  const on = readSettings(sec());
  const reloaded = readSettings(liveSection(new Progress(store, () => new Date(2026, 11, 24, 9)), 'sound', {}));
  ok('NARRATION SWITCHED ON WITH THE SAVED LEVEL AT ZERO: the level is 1, in the document the sheet holds and in storage (there when the page is loaded again); every other setting is as it was, the master volume among them', sec().voice === 1 && on.voiceOn === true && busLevels(on).voice === 1 && on.master === 0.5 && on.music === 0.8 && sec().narrator === 'george' && reloaded.voiceOn === true && reloaded.voice === 1 && reloaded.master === 0.5 && writes === 2, { section: sec(), reloaded, writes });
  const kept: unknown[] = [];
  let extra = 0;
  for (const level of [0.05, 0.35, 0.6, 1]) {
    sec().voiceOn = false; sec().voice = level; tell('sound', 'voiceOn', false);
    writes = 0;
    sec().voiceOn = true; tell('sound', 'voiceOn', true);
    kept.push(sec().voice); extra += writes - 1;                          // one write is the sheet's own
  }
  ok('A LEVEL ABOVE ZERO IS KEPT by the switch, however low, and the sound writes nothing for it', kept.join() === '0.05,0.35,0.6,1' && extra === 0, { kept, extra });
  // a save with no level at all (07's sheet makes the section without one): it reads as the default, and nothing is written
  delete sec().voice; sec().voiceOn = false; p.save(); writes = 0;
  sec().voiceOn = true; tell('sound', 'voiceOn', true);
  ok('a save with no narration level at all is read at the default and is given no key it did not have', !('voice' in sec()) && readSettings(sec()).voice === 1 && writes === 1);
  // a save that ALREADY has narration on at zero: loaded, it is as it is (the raw legacy save above); off and on again brings him back
  sec().voiceOn = true; sec().voice = 0; p.save();
  const p2 = new Progress(store, () => new Date(2026, 11, 25, 9));
  const bus2 = new Bus();
  audioModule.install({ bus: bus2 } as never, { progress: p2 } as never);
  const sec2 = (): Record<string, unknown> => liveSection(p2, 'sound', {});
  const loadedOn = { ...readSettings(sec2()) };
  sec2().voiceOn = false; p2.save(); bus2.emit('settings:change' as never, { area: 'sound', key: 'voiceOn', value: false } as never);
  const offStill = sec2().voice;
  sec2().voiceOn = true; p2.save(); bus2.emit('settings:change' as never, { area: 'sound', key: 'voiceOn', value: true } as never);
  ok('a save that already has narration ON at zero is not touched by loading (enabled and silent, as it was left); the player switching it off and on again is the switch, and the level is then 1', loadedOn.voiceOn === true && loadedOn.voice === 0 && offStill === 0 && sec2().voice === 1 && readSettings(sec2()).voiceOn === true, { loaded: loadedOn, offStill, after: sec2() });
  ok('a build with no progress document, and an event with nothing in it, are no fault', narrationSwitchedOn(null, { type: 'settings:change', data: { area: 'sound', key: 'voiceOn', value: true } }) === false && narrationSwitchedOn({ data: {}, save() {} }, { type: 'settings:change', data: null }) === false && narrationSwitchedOn({ data: { sections: {} }, save() {} }, { type: 'settings:change', data: { area: 'sound', key: 'voiceOn', value: true } }) === false);
}

// ---- and the level that came back is under the master volume and the mute, as every level is
{
  const doc = { sections: { sound: { master: 0.4, music: 0.8, effects: 1, quieter: false, pteranodonVoice: false, voiceOn: true, voice: 0 } as Record<string, unknown> } };
  const r = await makeRig(readSettings({ ...doc.sections.sound, voiceOn: false }), 'all');
  const voice = r.audio.core.bus.voice.gain as unknown as { value: number };
  const master = r.audio.core.master.gain as unknown as { value: number };
  r.audio.setMaster(1, false);
  r.step(0.5);
  const masterBefore = master.value;
  const put = narrationSwitchedOn({ data: doc, save() {} }, { type: 'settings:change', data: { area: 'sound', key: 'voiceOn', value: true } });
  r.audio.setSettings(readSettings(doc.sections.sound));                  // what the module does a moment later: the settings, from the save
  r.step(0.5);
  const line = spoken(r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-23' }));
  ok('after the level comes back the narrator is read at his own level (voice bus 1) UNDER THE MASTER VOLUME, which the switch has not moved (0.4 of the output, before and after)', put && line.join() === lineId('start') && voice.value === 1 && Math.abs(master.value - masterBefore) < 1e-9 && Math.abs(masterBefore - 0.4) < 1e-9 && readSettings(doc.sections.sound).master === 0.4, { voiceBus: voice.value, masterBefore, masterAfter: master.value });
  r.audio.setMaster(1, true);
  ok('and UNDER THE MUTE: muted, the output is at zero with narration on and the level back', master.value === 0 && voice.value === 1);
  // switched on while muted: the level comes back in the save, and nothing is heard until the mute is lifted
  const doc2 = { sections: { sound: { master: 1, music: 0.8, effects: 1, quieter: false, pteranodonVoice: false, voiceOn: true, voice: 0 } as Record<string, unknown> } };
  const r2 = await makeRig(readSettings({ ...doc2.sections.sound, voiceOn: false }), 'all');
  r2.audio.setMaster(1, true);
  r2.step(0.5);
  narrationSwitchedOn({ data: doc2, save() {} }, { type: 'settings:change', data: { area: 'sound', key: 'voiceOn', value: true } });
  r2.audio.setSettings(readSettings(doc2.sections.sound));
  r2.step(0.5);
  const m2 = r2.audio.core.master.gain as unknown as { value: number };
  const whileMuted = m2.value;
  r2.audio.setMaster(1, false);
  ok('switched on WHILE MUTED: the level is back in the save, the output stays at zero, and lifting the mute is what lets him be heard', doc2.sections.sound.voice === 1 && whileMuted === 0 && m2.value > 0, { whileMuted, after: m2.value });
}

// ---- with prompt 07's sheet, in a tree that has it (a merge of game/07-glass: this branch does not)
// 07 owns the interface. Lekan, 2026-12-23: only Narration on or off may be visible for narration. So nothing here
// uses a level control: an old saved level is put into the section directly, as a save has it.
{
  const gearPath = join(SRC_ARCADE, 'ui', 'logic', 'gear.ts'), fixPath = join(SRC_ARCADE, 'ui', 'gallery', 'fixtures.ts');
  if (existsSync(gearPath) && existsSync(fixPath)) {
    type Ctl = { kind: string; id: string; label?: string; get(): unknown; set(v: unknown): void };
    const gear = (await import(gearPath)) as { gearSections(s: unknown): { id: string; controls: Ctl[] }[]; SOUND_DEFAULTS: Record<string, unknown> };
    const fix = (await import(fixPath)) as { gearFixture(a: () => void, b: () => string, c: () => void, d: () => boolean): Record<string, unknown> & { sectionOrMake(n: string, d: Record<string, unknown>): Record<string, unknown> } };
    const host = fix.gearFixture(() => {}, () => 'plain', () => {}, () => true);
    // the sheet is given what THIS build's sound gives a sheet (one narrator), not the gallery's own stand-in list
    const offer = narrationFor(real, { voiceOn: true });
    host.narrators = () => offer.narrators.map((id) => ({ id, name: offer.names[id] ?? id }));
    const snd = host.sectionOrMake('sound', { ...gear.SOUND_DEFAULTS });
    const sound = (): Ctl[] => gear.gearSections(host).find((x) => x.id === 'sound')!.controls;
    const ctl = (id: string): Ctl | undefined => sound().find((c) => c.id === id);
    const forNarration = (): string[] => sound().filter((c) => ['voiceOn', 'voice', 'narrator'].includes(c.id) || /narrat/i.test(c.label ?? '')).map((c) => c.id);
    // The sheet's `changed` as 07's own ui/sources.ts has it (save, then `settings:change` on the kernel's bus): the
    // gallery's fixture has it empty, and sources.ts itself cannot be loaded outside a browser build. That 07's file
    // still does exactly this is read from its text below; the same behaviour in the page, with nothing stood in
    // for, is make/harness/narration-sheet.mjs.
    const mem = new Map<string, string>();
    let writes = 0;
    const p = new Progress({ getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { writes++; mem.set(k, v); } }, () => new Date(2026, 11, 23, 9));
    (p.data as unknown as { sections: Record<string, unknown> }).sections = { sound: snd }; // the document holds the object the sheet holds, as sectionOrMake leaves it
    const bus = new Bus();
    audioModule.install({ bus } as never, { progress: p } as never);
    (host as { changed: unknown }).changed = (area: string, key: string, value: unknown): void => { p.save(); bus.emit('settings:change' as never, { area, key, value } as never); };
    const srcOf = (f: string): string => readFileSync(join(SRC_ARCADE, 'ui', f), 'utf8');
    const changedIn07 = /changed\(area: string, key: string, value: unknown\): void \{\s*this\.save\(\);\s*this\.k\.bus\.emit\('settings:change', \{ area, key, value \}\);\s*\}/.test(srcOf('sources.ts'));
    const switchIn07 = /id: 'voiceOn'[^\n]*set: \(v\) => \{ snd\.voiceOn = v; s\.changed\('sound', 'voiceOn', v\); \}/.test(srcOf(join('logic', 'gear.ts')));
    ok('THE CONTRACT WITH 07, read from 07\'s own files: its Narration switch writes `voiceOn` in place and calls `changed(\'sound\', \'voiceOn\', v)`, and `changed` saves and then publishes `settings:change { area, key, value }`. The sound\'s rule hangs on exactly that. If this fails, 07\'s switch has changed and the rule must be looked at again with 07', changedIn07 && switchIn07, { changedIn07, switchIn07 });
    snd.voice = 0.6; // a level an older sheet saved
    const asSaved = JSON.stringify(snd);
    for (const c of sound()) c.get(); // the sheet opened: every control built and read
    ok('07\'s sheet, opened and read: nothing in the saved sound section is rewritten, nothing is written to storage, and no narrator is written into it', JSON.stringify(snd) === asSaved && !('narrator' in snd) && writes === 0, { before: asSaved, after: JSON.stringify(snd), writes });
    ok('fresh Glass switch is on, without an explicit preference or a write', ctl('voiceOn')!.get() === true && !('voiceOn' in snd) && writes === 0);
    ctl('voiceOn')!.set(false);
    const shownOff = forNarration();
    ctl('voiceOn')!.set(true);
    const on = readSettings(snd), shownOn = forNarration();
    ctl('voiceOn')!.set(false);
    const off = readSettings(snd);
    ok('07\'s sheet: the Narration switch alone turns narration on and off, in the keys the sound reads; the level an older sheet saved (above zero) is left as it was and is the level he is read at', on.voiceOn === true && off.voiceOn === false && on.voice === 0.6 && off.voice === 0.6 && snd.voice === 0.6 && busLevels(on).voice === 0.6 && busLevels(off).voice === 0, { on, off });
    ok('07\'s sheet shows ONE control for narration, the switch, with narration off and with it on (Lekan, 2026-12-23: "The only narration control visible to players is Narration On/Off"). If this fails, the control named here is 07\'s to take out: nothing in the sound depends on it', shownOff.join() === 'voiceOn' && shownOn.join() === 'voiceOn', { narrationOff: shownOff, narrationOn: shownOn });
    snd.voice = 0; // a level an older sheet saved at the bottom of its slider; narration is off
    p.save(); writes = 0;
    const zeroSaved = JSON.stringify(snd);
    for (const c of sound()) c.get(); // the sheet opened on that save
    const openedOnZero = JSON.stringify(snd) === zeroSaved && writes === 0;
    ctl('voiceOn')!.set(true);
    const zero = readSettings(snd);
    const inStorage = readSettings(liveSection(new Progress({ getItem: (k: string) => mem.get(k) ?? null, setItem: () => {} }, () => new Date(2026, 11, 24, 9)), 'sound', {}));
    ok('THE AGREED BEHAVIOUR, with 07\'s sheet (Lekan, 2026-12-23): on a save whose narration level is zero, opening the sheet rewrites nothing; the Narration switch turned on puts the level back to 1, in the object the sheet holds and in storage, and the narrator is heard (voice bus 1). The switch is 07\'s; the level is put back by the sound on the switch\'s own `settings:change`', openedOnZero && zero.voiceOn === true && snd.voice === 1 && busLevels(zero).voice === 1 && inStorage.voiceOn === true && inStorage.voice === 1, { openedOnZero, saved: { voiceOn: snd.voiceOn, voice: snd.voice }, voiceBus: busLevels(zero).voice, inStorage: { voiceOn: inStorage.voiceOn, voice: inStorage.voice } });
    ctl('voiceOn')!.set(false);
    ctl('voiceOn')!.set(true);
    ok('and switched off and on again after that, the level stays where it is (1): the rule has nothing more to do', snd.voice === 1 && readSettings(snd).voiceOn === true);
  } else ok('prompt 07\'s sheet is not in this tree (this branch is cut from the Keel tag): the checks with its own controls run in a merge with game/07-glass', true);
}

// ---- explicit off
{
  const r = await makeRig({ voiceOn: false }, 'core');
  r.step(0.5);
  const read = allSixCues(r);
  await settle();
  const st = voiceState(r);
  ok('EXPLICITLY DISABLED: a whole outing through all six cues and nothing is said', read.length === 0 && st.said === 0 && st.missed === 0 && st.on === false && st.narrator === NARRATOR.id);
}

// ---- all six cues
{
  const r = await makeRig({}, 'core');
  const read = allSixCues(r); // no frame has run: the clips came with the core
  const st = voiceState(r);
  ok('with narration on the narrator reads all six cues, each from its own moment (start, offer, peak, swell, flat, glide), ready from the first without a frame, and nothing else is spoken', read.join() === IDS.join() && st.said === LINES.length && st.missed === 0 && st.files === LINES.length && st.last === lineId('glide'), read);
  ok('every sound of the whole run that went to the voice bus was one of the narrator\'s six', r.audio.heard.filter((h) => r.manifest.sounds[h.id]?.bus === 'voice').every((h) => IDS.includes(h.id)));
}

// ---- the level a line is read at
{
  const r = await makeRig({ voiceOn: true }, 'core');
  const seen: { id: string; lufs: number }[] = [];
  const shots = (r.audio as unknown as { shots: { play(id: string, o: { lufs: number }): unknown } }).shots, play = shots.play.bind(shots);
  shots.play = (id, o) => { if (id.startsWith('voice.')) seen.push({ id, lufs: o.lufs }); return play(id, o); };
  allSixCues(r);
  ok(`every line is read at one level, the narrator's own (${MIX.line} LUFS before master trim)`, seen.length === LINES.length && seen.every((x) => x.lufs === MIX.line) && MIX.line === -17, seen);
}

// ---- two readings never overlap
{
  const r = await makeRig({ voiceOn: true }, 'core');
  r.step(0.5);
  const a = spoken(r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' }));
  r.step(3);
  const b = spoken(r.emit('event:offer', { event: 'narrows' }));
  r.step(LINE_GAP_S);
  const c = spoken(r.emit('outing:peak', {}));
  ok(`a cue inside ${LINE_GAP_S} s of the last line is not read; the next one after the gap is`, a.join() === lineId('start') && b.length === 0 && c.join() === lineId('peak') && voiceState(r).said === 2 && voiceState(r).missed === 0);
}

// ---- a clip that is not there: nothing is said for that cue, by anyone, and play goes on
await withWarnings(async (warns) => {
  // (a) one file of the six fails to load
  const r = await makeRig({ voiceOn: true }, 'core', 7, { failFiles: [real.sounds[lineId('peak')].file] });
  const read: string[] = [];
  read.push(...spoken(r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' }))); r.step(LINE_GAP_S + 1);
  read.push(...spoken(r.emit('event:offer', { event: 'narrows' }))); r.step(LINE_GAP_S + 1);
  const n0 = r.audio.heard.length;
  const atPeak = r.emit('outing:peak', {});
  const ducked = r.audio.core.isDucked('music');
  const st = voiceState(r);
  ok('one clip fails to load: at its cue nothing is spoken by anyone, the music is not turned down for a line that is not there, and it is counted', spoken(atPeak).length === 0 && r.audio.heard.slice(n0).every((h) => r.manifest.sounds[h.id]?.bus !== 'voice') && !ducked && st.missed === 1 && st.speaking === false && st.files === LINES.length - 1, { atPeak, st });
  // the next cue straight away: a line that was not said does not open the gap
  r.step(1);
  r.emit('event:accept', { event: 'narrows' });
  const next = spoken(r.emit('surge:tier', { tier: 1, direction: 'down' }));
  ok('and the next cue is read as usual, a second later (a line that was not said does not start the gap)', next.join() === lineId('swell'));
  r.step(LINE_GAP_S + 1);
  r.emit('outing:peak', {}); r.step(LINE_GAP_S + 1);
  read.push(...spoken(r.emit('outing:glide', {})));
  ok('the other cues are the narrator\'s own, and the missing clip is said once in the console however often its cue comes', read.join() === [lineId('start'), lineId('offer'), lineId('glide')].join() && voiceState(r).missed === 2 && warns.filter((w) => w.includes('narration:') && w.includes(lineId('peak'))).length === 1 && /nothing is said for this cue/.test(warns.join('\n')) && !/reads this cue/.test(warns.join('\n')), warns);
});
await withWarnings(async (warns) => {
  // (b) a build with no narration at all, and a save with narration on
  const r = await makeRig({ voiceOn: true }, 'core', 7, { manifest: (m: SoundManifest) => { for (const id of IDS) delete m.sounds[id]; } });
  r.step(0.5); await settle();
  const read = allSixCues(r);
  ok('a build without the recordings, and a save with narration on: nothing is spoken, nothing throws, every cue is counted, each is said once in the console as not in this build, and the build claims no narration', read.length === 0 && voiceState(r).missed === LINES.length && voiceState(r).said === 0 && IDS.every((id) => warns.filter((w) => w.includes(id) && w.includes('not in this build')).length === 1) && !r.audio.narrates() && !r.audio.core.isDucked('music'), { read, warns });
});

// ---- narration off, and mute, in the middle of a line
{
  const r = await makeRig({ voiceOn: true }, 'all');
  r.step(0.5);
  r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' });
  r.step(0.3);
  const gain = (): number => (r.audio.core.bus.voice.gain as unknown as { value: number }).value;
  const before = gain();
  r.audio.setSettings({ ...r.audio.settings, voiceOn: false });
  ok('narration switched off in the middle of a line: the voice bus is shut in that call', before > 0.5 && gain() === 0);
  r.audio.setSettings({ ...r.audio.settings, voiceOn: true });
  r.audio.setMaster(0.8, true);
  ok('muted in the middle of a line: the master is at zero in that call', (r.audio.core.master.gain as unknown as { value: number }).value === 0);
  r.audio.setMaster(0.8, false);
  r.step(LINE_GAP_S + 1);
  ok('and when both are back the next cue is read, once', spoken(r.emit('outing:peak', {})).join() === lineId('peak'));
}

// ---- a line after the voice bus has been idle (found in the game, 2026-12-23)
{
  const r = await makeRig({ voiceOn: true }, 'all');
  const bus = r.audio.core.bus.voice.gain as unknown as { value: number; last: string };
  r.step(0.5);
  r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' });
  r.step(0.5);
  r.audio.setSettings({ ...r.audio.settings, voiceOn: false }); // switched off during the line
  r.step(5);                                                     // the line is over: nothing plays into the voice bus
  r.audio.setSettings({ ...r.audio.settings, voiceOn: true });  // and on again, while the bus is idle
  const whileIdle = bus.last;
  r.step(LINE_GAP_S + 1);
  const line = spoken(r.emit('outing:peak', {}));
  ok('narration switched off during a line and on again: the NEXT line puts the voice bus at its level at once, as a step. (The level set while the bus was idle is a fade, and a browser does not run a fade on a node nothing is playing through: in the game the next line began 17 dB down)', whileIdle === 'setTargetAtTime' && line.join() === lineId('peak') && bus.last === 'setValueAtTime' && bus.value === 1, { whileIdle, atTheLine: bus.last, level: bus.value });
  r.audio.setSettings({ ...r.audio.settings, voice: 0.4 });     // a level changed between lines, the bus idle again
  r.step(LINE_GAP_S + 1);
  spoken(r.emit('outing:glide', {}));
  ok('and a level changed between two lines is the level the next line begins at', bus.last === 'setValueAtTime' && bus.value === 0.4, { atTheLine: bus.last, level: bus.value });
}

// ---- when nothing is said, and what the music does under a line
{
  const r = await makeRig({ voiceOn: true }, 'all');
  r.step(0.5);
  r.emit('outing:start', { length: 'free', seed: 1, date: '2026-12-20' });
  const free = spoken(r.emit('event:offer', { event: 'x' })).length + spoken(r.emit('outing:peak', {})).length;
  r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' }); r.step(LINE_GAP_S + 1);
  r.emit('craft:board', { craft: 'm33', kind: 'fly', name: 'Macchi M.33' });
  const flying = spoken(r.emit('outing:glide', {})).length;
  r.emit('craft:leave', { craft: 'm33', kind: 'fly', forced: false });
  ok('free exploration and flight are silent', free === 0 && flying === 0);
  // the music is held down for the whole of a line, however long it is, and comes back after
  const longest = Math.max(...IDS.map((id) => r.manifest.sounds[id].duration));
  const glide = r.manifest.sounds[lineId('glide')].duration;
  r.emit('outing:glide', {});
  r.step(0.3);
  const speaking = voiceState(r).speaking === true, down = r.audio.core.isDucked('music');
  r.step(glide - 0.4);
  const stillDown = r.audio.core.isDucked('music');
  r.step(Math.max(0.6, LINE_DUCK_S - glide + 0.6));
  const back = !r.audio.core.isDucked('music');
  ok(`the music gives way to the narrator and stays down to the end of the line (the way home, ${glide.toFixed(2)} s, the longest: ${longest.toFixed(2)} s), then comes back`, speaking && down && stillDown && back && glide === longest, { speaking, down, stillDown, back });
}
{
  // a short line: down for at least LINE_DUCK_S
  const r = await makeRig({ voiceOn: true }, 'all');
  r.step(0.5);
  r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' });
  const first = r.manifest.sounds[lineId('start')].duration;
  r.step(LINE_DUCK_S - 0.1);
  const held = r.audio.core.isDucked('music');
  r.step(0.4);
  ok(`under the first line (${first.toFixed(2)} s) the music is down for ${LINE_DUCK_S} s`, first < LINE_DUCK_S && held && !r.audio.core.isDucked('music'));
}

// ---- the line about a flat entry waits for the splash it is about
{
  const r = await makeRig({ voiceOn: true }, 'all');
  r.step(0.5);
  r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' }); r.step(LINE_GAP_S + 1);
  r.emit('entry', { kind: 'flat' });
  const n = r.audio.heard.length;
  r.emit('entry', { kind: 'flat' });
  const h = r.audio.heard.slice(n).find((x) => x.id.startsWith('voice.'));
  ok(`a second flat entry: the line is asked for in that call and begins ${FLAT_LINE_AFTER_S} s later, after the slap`, !!h && h.id === lineId('flat') && Math.abs(h.lateMs - FLAT_LINE_AFTER_S * 1000) < 5 && r.audio.core.isDucked('music'), h ?? null);
  r.step(FLAT_LINE_AFTER_S + r.manifest.sounds[lineId('flat')].duration - 0.2);
  ok('and the music is still down as that line ends', r.audio.core.isDucked('music'));
}

// ---- a line lets a phrase of progress ring first (the way home is announced in the same frame as the last event's mark)
{
  const r = await makeRig({ voiceOn: true }, 'all');
  r.step(0.5);
  r.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' }); r.step(LINE_GAP_S + 1);
  r.emit('event:end', { event: 'breach-line', number: 5.8, unit: 'm', mark: 1 });
  const n = r.audio.heard.length;
  r.emit('mark:earned', { on: 'breach-line', mark: 1 });
  r.emit('outing:glide', { place: 'lighthouse' });
  const h = r.audio.heard.slice(n), mark = h.find((x) => x.id.startsWith('progress.mark')), line = h.find((x) => x.id === lineId('glide'));
  ok(`the last event's mark and the way home in the same instant, as the game sends them: the mark sounds at once and the line begins ${LINE_AFTER_PHRASE_S} s later, when the mark has rung (they began together, and the line's first sentence stood level with the bell)`, !!mark && mark.lateMs < 5 && !!line && Math.abs(line.lateMs - LINE_AFTER_PHRASE_S * 1000) < 5 && r.audio.core.isDucked('music'), { mark: mark ?? null, line: line ?? null });
  r.step(LINE_AFTER_PHRASE_S + r.manifest.sounds[lineId('glide')].duration - 0.2);
  ok('the music stays down through the wait and to the end of the line', r.audio.core.isDucked('music') && voiceState(r).speaking === true);
  // a phrase that began half a second before the cue: the line waits the rest; one long past: no wait
  r.step(LINE_GAP_S + 1);
  r.emit('place:first', { place: 'lighthouse', name: 'The lighthouse', found: 4, total: 9 }); r.step(0.5);
  const n2 = r.audio.heard.length; r.emit('outing:peak', {});
  const part = r.audio.heard.slice(n2).find((x) => x.id === lineId('peak'));
  r.step(LINE_GAP_S + 1);
  r.emit('mark:earned', { on: 'x', mark: 2 }); r.step(LINE_AFTER_PHRASE_S + 0.3);
  const n3 = r.audio.heard.length; r.emit('outing:peak', {});
  const none = r.audio.heard.slice(n3).find((x) => x.id === lineId('peak'));
  ok('a phrase that began half a second before the cue: the line waits only the rest of the time; one that has rung already: the line is said at once', !!part && Math.abs(part.lateMs - (LINE_AFTER_PHRASE_S - 0.5) * 1000) < 40 && !!none && none.lateMs < 5, { part: part?.lateMs, none: none?.lateMs });
  // with the flat entry's own wait: the longer of the two, not their sum
  r.step(LINE_GAP_S + 1);
  r.emit('entry', { kind: 'flat' }); r.emit('mark:earned', { on: 'x', mark: 1 });
  const n4 = r.audio.heard.length; r.emit('entry', { kind: 'flat' });
  const flat = r.audio.heard.slice(n4).find((x) => x.id === lineId('flat'));
  ok('a flat entry\'s line beside a mark waits the longer of its two waits, not both', !!flat && Math.abs(flat.lateMs - Math.max(FLAT_LINE_AFTER_S, LINE_AFTER_PHRASE_S) * 1000) < 5, flat ?? null);
}

// ---- exact masters and provenance. Git hashes include the blob header.
{
  const archive = join(SRC_ARCADE, 'audio/archive/narrators');
  const records = JSON.parse(readFileSync(join(archive, 'records.json'), 'utf8')).sounds;
  const blobs: Record<string, string> = {
    start: '71a29ca88cf821651c377a8dedbadcb2f7d61d55',
    offer: 'c95b688285e563079db3c91c89f98c8614215ba3',
    peak: '9200eea05427bf9fd6d918eac9dcbe160786b60b',
    swell: '239ccf59114f200a5cd2c1f72edf00050e9c1f22',
    flat: '6ae6a57dcbbe1267fb40dbe67c71c2a4b8786b69',
    glide: '2c96a5c307efb39621e5ba3158c244706ec7f40c',
  };
  ok('David has the selected voice ID', NARRATOR.id === 'voxcpm2' && NARRATOR.name === 'David' && NARRATOR.voiceId === 'voxcpm2-r64-step60-ref02');
  for (const [cue, blob] of Object.entries(blobs)) {
    const id = lineId(cue), s = real.sounds[id], m = s.meta!;
    const clip = readFileSync(join(APP, 'public/audio/arcade', s.file));
    const hash = createHash('sha1').update(`blob ${clip.length}\0`).update(clip).digest('hex');
    ok(`${id} is the original Git blob, also preserved in the archive`, hash === blob && clip.equals(readFileSync(join(archive, 'voxcpm2', cue + '.ogg'))), hash);
    const original = records[id];
    ok(`${id} retains all measurements and provenance except the display name`,
      isDeepStrictEqual(s, { ...original, meta: { ...original.meta, voice: 'David' } }) && m.voiceId === NARRATOR.voiceId
      && m.model === 'VoxCPM2' && m.mode === 'ultimate' && m.rank === 64 && m.checkpoint === 60
      && m.reference === 'ref_02' && m.cfg === 1.5 && m.steps === 60);
  }
}
ok('missing and malformed preferences default on, only a boolean false turns narration off',
  [null, 42, [], {}, { voiceOn: 'false' }, { voiceOn: 0 }, { voiceOn: null }, { voiceOn: {} }].every((v) => readSettings(v).voiceOn)
  && !readSettings({ voiceOn: false }).voiceOn);

// ---- the recordings themselves
{
  const bad: string[] = [];
  for (const l of LINES) {
    const s = real.sounds[lineId(l.id)];
    const meta = (s.meta ?? {}) as Record<string, unknown>;
    if (s.class !== 'voice' || s.bus !== 'voice' || s.group !== NARRATOR_SET.group) bad.push(`${l.id}: class, bus or group`);
    if (s.file !== `voice/${NARRATOR.id}/${l.id}.ogg` || !existsSync(join(APP, 'public', 'audio', 'arcade', s.file))) bad.push(`${l.id}: file ${s.file}`);
    if (meta.fixture) bad.push(`${l.id}: a fixture has been shipped`);
    if (meta.text !== l.text || meta.wordsMatch !== 1) bad.push(`${l.id}: the words were not confirmed`);
    if (Math.abs(s.lufs - -23) > 0.5) bad.push(`${l.id}: ${s.lufs} LUFS (the line is recorded at -23)`);
    if (s.origin !== 'generated' || !/synthetic narrator/i.test(String(s.author)) || !s.source || !s.licence) bad.push(`${l.id}: provenance`);
    if (meta.voiceKind === 'library' && !/Voice Library/.test(String(s.source))) bad.push(`${l.id}: a library voice not said to be one`);
    if (/attenborough|sound(s)? like|in the style of|imitat|resembl/i.test(`${s.source} ${s.says} ${s.author} ${s.made} ${JSON.stringify(s.meta)}`)) bad.push(`${l.id}: the record likens the voice to a person`);
  }
  ok('the six clips: their own files in the core voice group, at the line\'s level, the words confirmed by a recogniser, credited as a synthetic voice generated locally, likened to nobody', bad.length === 0, bad);
  const voices = new Set(LINES.map((l) => String((real.sounds[lineId(l.id)].meta as Record<string, unknown>).voiceId ?? '')));
  ok('all six are one speaker (the same voice id in every record)', voices.size === 1 && ![...voices][0].includes(' ') && [...voices][0].length > 8, [...voices]);
}
done();
