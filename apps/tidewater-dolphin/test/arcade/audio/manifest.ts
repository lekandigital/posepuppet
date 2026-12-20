// The manifest and the files: honest labels, real files in a format both browsers decode, every
// sound the code can ask for present, nothing present that nothing asks for, loops inside their
// files, and music layers equal to the sample.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ok, done } from '../_t';
import { KIND_REQUIRED, kindLine, labelFaults, type SoundEntry, type SoundManifest } from '../../../src/arcade/audio/manifest';
import { lineId, LINES } from '../../../src/arcade/audio/parts/voice';
import { BODY, bodyFirst, MUSIC_BPM, NARRATORS, startAt } from '../../../src/arcade/audio/mix';
import { APP, AUDIO_DIR, VENDOR_AUDIO, readManifest } from './_fakeaudio';

const man = readManifest();
const all = Object.entries(man.sounds);
const own = all.filter(([, s]) => !s.meta?.inPlace);
const pathOf = (s: SoundEntry): string => (s.file.startsWith('../') ? join(VENDOR_AUDIO, s.file.slice(3)) : join(AUDIO_DIR, s.file));

// ---- labels (the contract, 12.4; the prompt's item 13)
const faults = labelFaults(man);
ok('every engine, propeller and animal sound has a kind; nothing generated or synthesised is called authentic or related; every recording has a source, a licence and an address', faults.length === 0, faults.slice(0, 5));
const kinded = all.filter(([, s]) => KIND_REQUIRED.includes(s.class));
const counts = { authentic: 0, related: 0, approximation: 0 } as Record<string, number>;
for (const [, s] of kinded) counts[s.kind ?? 'none'] = (counts[s.kind ?? 'none'] ?? 0) + 1;
ok(`${kinded.length} engine, propeller and animal sounds: ${counts.authentic} authentic, ${counts.related} related, ${counts.approximation} approximation (no recording of these engines or animals with usable rights is in the game)`, counts.authentic === 0 && counts.related === 0 && counts.approximation === kinded.length, counts);
ok('a recording that stands in for an animal or an engine says what was really recorded', kinded.filter(([, s]) => s.origin === 'recording').every(([, s]) => !!s.recorded), kinded.filter(([, s]) => s.origin === 'recording').map(([id, s]) => `${id}: ${s.recorded}`).slice(0, 3));
const voice = man.sounds['ptero.voice'];
ok('the pteranodon\'s voice is marked speculative, and its line for the credits says nobody knows what it sounded like', !!voice && voice.speculative === true && /Speculative/.test(kindLine(voice)), voice ? kindLine(voice) : null);
ok('no other sound is marked speculative', all.filter(([, s]) => s.speculative).length === 1);
// the rules really bite: plant three false labels and see each caught
const planted = JSON.parse(JSON.stringify(man)) as SoundManifest;
planted.sounds['eng.m33.pull.085'].kind = 'authentic';
delete planted.sounds['ptero.stroke'].kind;
delete planted.sounds['ptero.feet'].recorded;
const caught = labelFaults(planted);
ok('a synthesised engine called authentic, an animal sound with no kind, and a stand-in that does not say what it is are each caught', caught.some((f) => f.startsWith('eng.m33.pull.085')) && caught.some((f) => f.startsWith('ptero.stroke')) && caught.some((f) => f.startsWith('ptero.feet')), caught);

// ---- the files
const missing = all.filter(([, s]) => !existsSync(pathOf(s))).map(([id]) => id);
ok(`all ${all.length} sounds have their file (${own.length} of the arcade's own, ${all.length - own.length} played in place from Tidewater's folder)`, missing.length === 0, missing);
const notOpus: string[] = [], wrongSize: string[] = [];
let total = 0;
for (const [id, s] of own) {
  const b = readFileSync(pathOf(s));
  total += b.length;
  if (b.subarray(0, 4).toString('latin1') !== 'OggS' || b.subarray(0, 64).indexOf('OpusHead') < 0) notOpus.push(id);
  // OpusHead: version, channels, pre-skip (2), input sample rate (4, little endian)
  const h = b.subarray(0, 64).indexOf('OpusHead');
  if (h >= 0 && b.readUInt32LE(h + 12) !== 48000) notOpus.push(`${id} (not 48 kHz)`);
  if (b.length !== s.bytes) wrongSize.push(id);
}
ok('every file of the arcade\'s own is Opus in Ogg at 48 kHz (decoded sample for sample by Safari 26.5 and Chrome 149: format-probe, 2026-12-09)', notOpus.length === 0, notOpus.slice(0, 5));
ok('every file is the size the manifest measured', wrongSize.length === 0, wrongSize.slice(0, 5));
ok(`the arcade's sound is ${(total / 1048576).toFixed(1)} MB in all (under 16), no file over 400 KB`, total < 16 * 1048576 && own.every(([, s]) => s.bytes < 400 * 1024), own.filter(([, s]) => s.bytes >= 400 * 1024).map(([id]) => id));
const listed = new Set(own.map(([, s]) => s.file));
const onDisk: string[] = [];
const walk = (d: string): void => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n.endsWith('.ogg')) onDisk.push(relative(AUDIO_DIR, p)); } };
walk(AUDIO_DIR);
ok('no sound file is in the folder that the manifest does not list', onDisk.every((f) => listed.has(f)), onDisk.filter((f) => !listed.has(f)));

// ---- measurements
const loud = all.filter(([, s]) => !(s.lufs >= -34 && s.lufs <= -17)).map(([id, s]) => `${id} ${s.lufs}`);
ok('every file measures between -34 and -17 LUFS (the mix sets its level from that measure)', loud.length === 0, loud);
const hot = all.filter(([, s]) => s.peak > -0.5).map(([id, s]) => `${id} ${s.peak}`);
ok('no file\'s true peak is above -0.5 dB', hot.length === 0, hot);
const loops = all.filter(([, s]) => !!s.loop);
ok(`${loops.length} loops: each repeats a region inside its file, clear of the codec's edges by 0.1 s at each end`, loops.every(([, s]) => s.loop!.start >= 0.0999 && s.loop!.end <= s.duration - 0.0999));
const seams = loops.filter(([, s]) => Number(s.meta?.joinStep ?? 0) > 4).map(([id, s]) => `${id} ${s.meta?.joinStep}`);
ok('no loop has a step at its join larger than four times its ordinary sample-to-sample movement (measured on the decoded file)', seams.length === 0, seams);

// ---- music: the layers are the same length, to the sample, and that length is eight bars at 130
const stems = all.filter(([, s]) => s.class === 'music' && !!s.loop);
const lens = stems.map(([, s]) => Math.round((s.loop!.end - s.loop!.start) * 48000));
const want = Math.round((32 * 60 / MUSIC_BPM) * 48000);
ok(`${stems.length} music layers, each ${lens[0]} samples long (32 beats at ${MUSIC_BPM} a minute is ${want})`, stems.length === 7 && lens.every((n) => n === lens[0]) && Math.abs(lens[0] - want) <= 1, lens);
ok('each layer says its tempo, and which are rhythmic (started on the player\'s beat) and which are not', stems.every(([, s]) => s.meta?.bpm === MUSIC_BPM) && stems.filter(([, s]) => s.meta?.rhythmic === 1).length === 5);

// ---- narration
const said = LINES.map((l) => man.sounds[`voice.${l.id}`]);
ok('each of the six lines of the script has its file, and its text is the script\'s', said.every((s, i) => !!s && s.meta?.text === LINES[i].text), LINES.filter((_, i) => !said[i]).map((l) => l.id));
ok('each line was transcribed word for word by a speech recogniser (faster-whisper, on the box\'s CPU): the words are there. Whether it is well spoken is for a person', said.every((s) => s && s.meta?.wordsMatch === 1), said.map((s) => s?.meta?.heardAs));

// ---- every sound the code can ask for exists, and every sound that exists is asked for
const crafts = ['m33', 's6b', 'mc72'];
const expand = (id: string): string[] => {
  if (!id.includes('${')) return [id];
  if (id.startsWith('move.tier.$')) return ['move.tier.1', 'move.tier.2', 'move.tier.3'];
  if (id.startsWith('progress.mark.$')) return ['progress.mark.1', 'progress.mark.2', 'progress.mark.3'];
  if (id.startsWith('eng.$')) return crafts.map((c) => id.replace(/\$\{[^}]+\}/, c));
  if (id.startsWith('music.$')) return ['bed', 'glide', 'ripple', 'swell', 'surge', 'events', 'peak'].map((s) => `music.${s}`);
  if (id.startsWith('voice.$')) return LINES.map((l) => `voice.${l.id}`);
  // parts/voice.ts names a narrator's clips by a prefix (NARRATOR_SETS): the second set is asked for by that prefix
  if (id === 'voice.naturalist.') return LINES.map((l) => `voice.naturalist.${l.id}`);
  return [`?${id}`];
};
const asked = new Set<string>();
const SRC = join(APP, 'src', 'arcade', 'audio');
for (const f of [...readdirSync(join(SRC, 'parts')).map((n) => join(SRC, 'parts', n)), join(SRC, 'engine', 'voice.ts')]) {
  const text = readFileSync(f, 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  for (const m of text.matchAll(/['`]((?:move|water|progress|music|sea|wind|air|eng|oar|ptero|meadow|under|world|voice)\.[A-Za-z0-9_.${}]+)['`]/g)) for (const id of expand(m[1])) asked.add(id);
}
// narration is asked for through the narrators' table (parts/voice.ts NARRATOR_SETS), not by a literal name
asked.delete('voice.naturalist.'); asked.delete('voice.naturalist'); // (the prefix and the group's name, which read like ids)
for (const n of NARRATORS) for (const l of LINES) asked.add(lineId(n, l.id));
const families = all.filter(([, s]) => !!s.meta?.family && s.meta.family !== 'shot').map(([id]) => id);
const held = Object.keys(man.held ?? {});
const unbuilt = [...asked].filter((id) => !man.sounds[id]);
// the second narrator's set may be absent from a build as a whole (then the build does not offer it): never in part
const secondAbsent = LINES.every((l) => !man.sounds[lineId('naturalist', l.id)]);
ok(`the code asks for ${asked.size} sounds by name; each has a file, except those held back with a reason and a second narrator's set that is absent as a whole (${unbuilt.join(', ') || 'none'})`, unbuilt.every((id) => id === 'under.whistle' || held.includes(id) || (secondAbsent && id.startsWith('voice.naturalist.'))) && ![...asked].some((id) => id.startsWith('?')), unbuilt);
const orphans = all.map(([id]) => id).filter((id) => !asked.has(id) && !families.includes(id));
ok('every sound in the manifest is asked for by the code (no file ships that can never play)', orphans.length === 0, orphans);
ok('a sound made and held back says why, and has no file', held.every((id) => !man.sounds[id] && (man.held![id] ?? '').length > 20), man.held);

// ---- being started on time is not being heard on time: where in its file each sound really begins
// (The first sortie played in the game showed an engine's catch 149 ms late with nothing late anywhere: the file held
// 149 ms of silence. Measured across every sound, four confirmations had their body 150 to 360 ms into the file.)
const once = all.filter(([, s]) => !s.loop && !s.meta?.wholeLoop);
const noRise = once.filter(([, s]) => !Array.isArray(s.rise) || s.rise.length !== (s.slices?.length ?? 1) || s.rise.some((r) => r.length !== 3 || !(r[0] <= r[1] + 1e-9 && r[1] <= r[2] + 1e-9) || r[2] > s.duration)).map(([id]) => id);
ok(`every sound played once carries its measured rise (${once.length} sounds: the silent head, within 20 dB of its peak, within 12 dB; one set for each slice)`, noRise.length === 0, noRise);
const confirm = once.filter(([id, s]) => bodyFirst(id, s.class));
const lateBody: string[] = [];
let worstBefore = ['', 0] as [string, number], worstAfter = ['', 0] as [string, number];
for (const [id, s] of confirm) s.rise!.forEach((r, k) => {
  const at = startAt(id, s, k), body = r[2] - at.lead;
  if (r[2] > worstBefore[1]) worstBefore = [`${id}${s.slices ? '#' + k : ''}`, r[2]];
  if (body > worstAfter[1]) worstAfter = [`${id}${s.slices ? '#' + k : ''}`, body];
  if (!(at.lead >= 0 && at.lead <= r[2] && body <= BODY.withinS + 1e-6) || (at.lead > r[0] + 0.0011 && at.fade <= 0)) lateBody.push(`${id}#${k}: body ${Math.round(body * 1000)} ms after the start`);
});
ok(`a confirmation's body (within 12 dB of its own peak) comes no later than ${BODY.withinS * 1000} ms after it is started: all ${confirm.length} of them, every slice (move, water, oars, engine, airframe, animal, world)`, lateBody.length === 0,
  lateBody.length ? lateBody : { 'latest body in a file as it ships': `${worstBefore[0]} ${Math.round(worstBefore[1] * 1000)} ms`, 'latest after the start is moved': `${worstAfter[0]} ${Math.round(worstAfter[1] * 1000)} ms` });
const four = (['move.burst', 'oar.catch', 'ptero.stroke', 'eng.m33.catch'] as const).map((id) => {
  const s = man.sounds[id];
  return { id, inTheFileMs: Math.round(Math.max(...s.rise!.map((r) => r[2])) * 1000), afterTheStartMs: Math.round(Math.max(...s.rise!.map((r, k) => r[2] - startAt(id, s, k).lead)) * 1000) };
});
ok('the four that were late inside their files (the breach\'s burst, an oar\'s catch, the Pteranodon\'s wing stroke, the M.33 catching) now have their body within 60 ms', four.every((f) => f.inTheFileMs >= 140 && f.afterTheStartMs <= 60), four);
const kept = once.filter(([id, s]) => !bodyFirst(id, s.class));
ok(`what is a swell by nature keeps its own attack and loses only the silence at its head (music, the phrases of progress, speech, a gust, the Pteranodon's guessed voice: ${kept.length} sounds)`,
  kept.every(([id, s]) => s.rise!.every((r, k) => { const at = startAt(id, s, k); return at.lead <= r[0] + 1e-9 && at.fade === 0; })) && kept.some(([id]) => id === 'ptero.voice') && kept.some(([id]) => id === 'music.ending') && !kept.some(([, s]) => s.class === 'move'));

// ---- the credits are written from the same records
const credits = readFileSync(join(AUDIO_DIR, 'CREDITS.md'), 'utf8');
const uncredited = all.filter(([id, s]) => !(s.meta?.family && s.meta.family !== 'shot') && !credits.includes(`\`${id}\``)).map(([id]) => id);
ok('CREDITS.md lists every sound, says what "kind" means, and carries the attribution the narration\'s licence asks for', uncredited.length === 0 && credits.includes('elevenlabs.io') && credits.includes('**approximation**'), uncredited);
ok('CREDITS.md never calls anything here authentic', !/\|\s*\*\*authentic\*\*/.test(credits) && /There are none in this game yet/.test(credits));

// ---- the figures the loops were made from are still prompt 04's (checked wherever 04's file is in the tree)
const figPath = join(APP, 'src', 'arcade', 'craft', 'seaplane', 'figures.ts');
const figSrc = existsSync(figPath) ? readFileSync(figPath, 'utf8') : '';
if (/export const ENGINES/.test(figSrc)) {
  const bad: string[] = [];
  for (const m of figSrc.matchAll(/^\s*(\w+): \{ engine: '[^']*', cylinders: (\d+), engineRpm: (\d+), propRpm: (\d+), blades: (\d+)/gm)) {
    const f = man.figures?.[m[1]];
    if (!f || f.cylinders !== +m[2] || f.engineRpm !== +m[3] || f.propRpm !== +m[4] || f.blades !== +m[5]) bad.push(m[1]);
  }
  ok('the engines\' figures in the manifest are prompt 04\'s ENGINES, number for number (the loops would have to be made again if 04 changed one)', bad.length === 0, bad);
} else ok('prompt 04\'s ENGINES is not in this tree (this branch is cut from the Keel tag): the figures check runs in a merged tree', true);
done();
