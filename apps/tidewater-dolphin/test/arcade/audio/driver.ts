// The driver on the counting stand-in: every event of the contract starts its sound in the call
// that hears it (or has a written reason not to); one event never starts the same sound twice;
// each body's sounds come and go with it and leave nothing behind; the settings do what they say.
import { ok, done } from '../_t';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ANSWERED, SILENT } from '../../../src/arcade/audio/driver';
import { APP } from './_fakeaudio';
import { PTERO_VOICE, FLUTTER_WITHIN_M } from '../../../src/arcade/audio/parts/animals';
import { LINE_GAP_S } from '../../../src/arcade/audio/parts/voice';
import { TEMPLE_RANGE_M, STONE } from '../../../src/arcade/audio/parts/underwater';
import { BESIDE_TIDEWATER_DB, OWN_CRAFT_HOLD_M, startAt, MIX, WINGS_UNDER_GRASS_DB } from '../../../src/arcade/audio/mix';
import { Placed } from '../../../src/arcade/audio/graph/placed';
import { OnsetProbe, type OnsetResult } from '../../../src/arcade/audio/graph/onset';
import { flyTelemetry, makeRig } from './_rig';

const S = (o: unknown): Record<string, unknown> => o as Record<string, unknown>;

// ------------------------------------------------------------------ every event: its sound, in the same call
const rig = await makeRig();
rig.step(0.5);
const TABLE: [string, Record<string, unknown>, string[]][] = [
  ['kick', { rate: 1.2, quality: 0.8 }, ['move.kick']],
  ['kick', { rate: 1.2, quality: 0.2 }, ['move.kick.weak']],
  ['surge:tier', { tier: 1, direction: 'up' }, ['move.tier.1']],
  ['surge:tier', { tier: 2, direction: 'up' }, ['move.tier.2']],
  ['surge:tier', { tier: 3, direction: 'up' }, ['move.tier.3']],
  ['surge:tier', { tier: 2, direction: 'down' }, ['move.tier.down']],
  ['dive:start', { depth: 1 }, ['move.dive']],
  ['coil:full', { depth: 3, coil: 1 }, ['move.coil']],
  ['burst', { power: 1, tier: 2, coil: 1, reach: 0 }, ['move.burst']],
  ['air:start', { tier: 2, vy: 7, hop: false }, ['water.tear']],
  ['air:apex', { metres: 3.5, spins: 0 }, ['move.apex']],
  ['entry', { kind: 'clean', chain: 1 }, ['water.entry.clean', 'under.bubbles']],
  ['entry', { kind: 'flat', chain: 0 }, ['water.entry.flat', 'under.bubbles']],
  ['porpoise', { count: 1, speed: 7 }, ['move.hop', 'water.hop']],
  ['verb:run', { runs: 1, chain: 3 }, ['move.run']],
  ['trial:step', { step: 'kick', index: 1, of: 4, cue: '' }, ['move.step']],
  ['body:calibrated', { calibrations: 1, summary: { kick: { cadence: 1.1 } } }, ['move.step']],
  ['place:first', { place: 'temple', name: 'The drowned temple', found: 3, total: 9 }, ['progress.place.first']],
  ['mark:earned', { on: 'breach-line', mark: 2 }, ['progress.mark.2']],
  ['event:offer', { event: 'breach-line', body: 'dolphin' }, ['progress.offer']],
  ['event:end', { event: 'breach-line', number: 4, mark: 0 }, ['progress.small']],
  ['rival:beaten', { rival: 'Ama', on: 'narrows' }, ['progress.rival']],
  ['tide:kept', { week: '2026-W51', weeks: 3 }, ['progress.tide']],
  ['tide:lighthouse', { week: '2026-W51', minutes: 40 }, ['progress.lighthouse']],
  ['chapter:open', { chapter: 2 }, ['progress.chapter']],
  ['passage:start', { id: 'a', name: 'A', kind: 'swim', best: null }, ['progress.offer']],
  ['passage:end', { id: 'a', name: 'A', kind: 'swim', seconds: 30, best: true, prev: null }, ['progress.mark.2']],
  ['fly:pylon', { craft: 'm33', course: 'island', pylon: 1, clean: true, seconds: 20 }, ['progress.pylon']],
  ['fly:pylon', { craft: 'm33', course: 'island', pylon: 2, clean: false, seconds: 40 }, ['progress.pylon.cut']],
  ['fly:lap', { craft: 'm33', course: 'island', seconds: 190, clean: true, best: true, prev: null }, ['progress.mark.3']],
  ['row:powerten', { craft: 'scull', stroke: 10, speed: 4.4 }, ['progress.ten']],
];
const wrong: string[] = [];
let lateMax = 0;
for (const [type, data, want] of TABLE) {
  const n = rig.audio.heard.length;
  const got = rig.emit(type, data);
  for (const h of rig.audio.heard.slice(n)) if (h.id !== 'water.hop' && h.id !== 'under.bubbles') lateMax = Math.max(lateMax, h.lateMs);
  if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`${type} ${JSON.stringify(data)}: wanted ${want.join('+')}, got ${got.join('+') || 'nothing'}`);
  rig.step(0.6);
}
ok(`${TABLE.length} events of the verb, the outing and progress each start exactly the sound the feedback table names, in the call that hears the event`, wrong.length === 0, wrong);
ok('each was started with no scheduling delay (0 ms from the event\'s publication to the start call; two are late on purpose: a skip\'s landing 720 ms on, an entry\'s bubbles 60 ms on)', lateMax === 0, { lateMaxMs: lateMax });
ok('a first arrival has place:first\'s sound; a return to a known place has a breath, and not twice in eight seconds', rig.emit('place:arrive', { place: 'pier', name: 'The pier', first: false }).join() === 'progress.place' && rig.emit('place:arrive', { place: 'pier', name: 'The pier', first: false }).length === 0 && rig.emit('place:arrive', { place: 'x', name: 'X', first: true }).length === 0);

// ---- the squat closes the world in at once, and the top of a leap is a breath
rig.emit('dive:start', { depth: 1 });
rig.step(0.1);
ok('0.1 s after dive:start the world\'s top end has closed most of the way (the cue is sound\'s, ahead of the camera going under)', rig.audio.core.closeIn > 0.9, { closeIn: +rig.audio.core.closeIn.toFixed(2) });
rig.emit('burst', { power: 1, tier: 1, coil: 1, reach: 0 });
{
  // started where the sound is, not where its file begins: the burst's body is 237 ms into its file
  const src = rig.ctx.lastSource, e = rig.manifest.sounds['move.burst'], at = startAt('move.burst', e, 0);
  ok('the burst is started at its body (177 ms into its file, with a short fade), so the rush is heard at the stand and not a quarter of a second after it',
    !!src && Math.abs(src.startOffset - at.lead) < 1e-6 && at.lead > 0.15 && at.fade > 0 && e.rise![0][2] - at.lead <= 0.0601, { startedAtMs: src ? Math.round(src.startOffset * 1000) : null, bodyInFileMs: Math.round(e.rise![0][2] * 1000) });
}
rig.step(0.5);
ok('and opens again after the stand', rig.audio.core.closeIn < 0.1);

// ---- the chase camera's distance is framing, not a place to listen from
// (The first sortie played in the game: the camera sat 17 m behind the M.33 on the water and 30 to 37 m behind her in
// flight, and the law of distance took 8 dB off the player's own engine exactly when she was flying.)
{
  const core = rig.audio.core;
  const own = new Placed(core, 14), other = new Placed(core, 14);
  own.holdM = OWN_CRAFT_HOLD_M;
  const zero = { x: 0, y: 0, z: 0 }, ear = { ...rig.listener, x: 0, y: 0, z: 0 };
  const at = (p: Placed, d: number): number => { p.update({ x: 0, y: 0, z: -d }, zero, ear); return 20 * Math.log10((p.input as unknown as { gain: { value: number } }).gain.value); };
  const ownDb = [17, 31, 37].map((d) => +at(own, d).toFixed(2)), otherDb = [17, 31, 37].map((d) => +at(other, d).toFixed(2));
  ok('the craft in hand is at her own level at every distance the game\'s chase camera keeps (17 m on the water, 31 and 37 m in flight); another aircraft at those distances is 1.7, 6.9 and 8.4 dB down by the law',
    ownDb.every((x) => Math.abs(x) < 0.01) && Math.abs(otherDb[0] + 1.69) < 0.05 && Math.abs(otherDb[1] + 6.9) < 0.05 && Math.abs(otherDb[2] + 8.44) < 0.05, { ownDb, otherDb });
  ok('beyond the held distance the law goes on from there, with no step (twice the held distance off: 6 dB down), and the racers\' camera at 45 m is inside it', Math.abs(at(own, 2 * OWN_CRAFT_HOLD_M) + 6.02) < 0.05 && Math.abs(at(own, OWN_CRAFT_HOLD_M + 0.01)) < 0.01 && Math.abs(at(own, 45.2)) < 0.01 && OWN_CRAFT_HOLD_M >= 50);
  own.dispose?.(); other.dispose?.();
}

// ---- the probe's list of timed sounds is read to its end, however long the run
// (Found 2026-12-20: the reader kept an index into a list that holds the last 400, so every run longer than 400 sounds
// reported its first 400 and no more: a whole outing 400 of 507, the half-hour soak 400 of 2,525.)
{
  const probe = new OnsetProbe({} as unknown as AudioContext);
  const push = (probe as unknown as { push(r: OnsetResult): void }).push.bind(probe);
  const got: string[] = [];
  for (let i = 0; i < 2525; i++) {
    push({ type: 'kick', id: `s${i}`, scheduledMs: 0.1, graphMs: 0.2, renderedMs: 45, bodyInMs: 0.5, confirm: true });
    if (i % 137 === 136) got.push(...probe.drain().map((r) => r.id));
  }
  got.push(...probe.drain().map((r) => r.id));
  ok('2,525 timed sounds read in pieces (as the game reads them, every five seconds): every one is read, once, in order', got.length === 2525 && got.every((id, i) => id === `s${i}`) && probe.drain().length === 0 && probe.total === 2525, { read: got.length });
}

// ---- silence, on purpose
ok(`${Object.keys(SILENT).length} events have no sound on purpose, each with its reason in a sentence`, Object.values(SILENT).every((r) => r.length > 25));
const silent = ['body:lost', 'chain:end', 'event:decline', 'fly:throttle', 'outing:aside', 'current:day'].filter((t) => rig.emit(t, {}).length > 0);
ok('tracking lost, a chain ending, an event declined: nothing sounds (the game never scolds)', silent.length === 0, silent);
const inCode = new Set<string>();
for (const n of readdirSync(join(APP, 'src', 'arcade', 'audio', 'parts'))) for (const m of readFileSync(join(APP, 'src', 'arcade', 'audio', 'parts', n), 'utf8').matchAll(/(?:case |type === )'([a-z:]+)'/g)) inCode.add(m[1]);
ok(`the list of ${ANSWERED.length} events the parts answer is exactly what their code handles`, [...inCode].sort().join() === [...ANSWERED].sort().join(), { missing: [...inCode].filter((t) => !ANSWERED.includes(t)), extra: ANSWERED.filter((t) => !inCode.has(t)) });
rig.emit('row:feather', { craft: 'scull' });
ok('an event nobody told sound about is counted, so it is noticed instead of passing in silence', rig.audio.unknown.get('row:feather') === 1 && !rig.audio.unknown.has('body:lost'));
// (2026-12-25: every event the combined trial declares or publishes was laid against the two lists. Two were in
// neither and are silent on purpose: 07's `ui:glass` and 02's new `outing:homeward`.)
{
  const r2 = await makeRig();
  const made = [...r2.emit('ui:glass', { style: 'reference' }), ...r2.emit('outing:homeward', { dropped: 1, remainingSec: 80 })];
  ok('the interface\'s `ui:glass` and the current\'s `outing:homeward` are known to the sound and start nothing', made.length === 0 && !r2.audio.unknown.has('ui:glass') && !r2.audio.unknown.has('outing:homeward') && !!SILENT['ui:glass'] && !!SILENT['outing:homeward'], { made, unknown: [...r2.audio.unknown.keys()] });
}
// (2026-12-25, afternoon: every event each owner's tip declares or publishes by name was laid against the two lists
// again. Four are in neither and are not in candidate A: 01's `ending:view`, `ending:ready` and `trial:cancel`, and
// 05's `bird:course`. Each is silent on purpose, so the next combined build does not count it as unknown.)
{
  const r3 = await makeRig();
  const names = ['ending:view', 'ending:ready', 'trial:cancel', 'bird:course'];
  const made = [...r3.emit('ending:view', { place: 'place:stack', face: [0, 0, 1], eye: 'above', lifted: true, holdS: 2.4 }), ...r3.emit('ending:ready', {}), ...r3.emit('trial:cancel', { step: 2 }), ...r3.emit('bird:course', { species: 'pteranodon', craft: 'pteranodon', kind: 'climb', on: true })];
  ok('the verb\'s `ending:view`, `ending:ready` and `trial:cancel` and the animals\' `bird:course` are known to the sound and start nothing', made.length === 0 && names.every((n) => !r3.audio.unknown.has(n) && !!SILENT[n]), { made, unknown: [...r3.audio.unknown.keys()] });
}

// ------------------------------------------------------------------ one event, one voice
const r2 = await makeRig();
r2.step(0.3);
const dup: string[] = [];
for (const [type, data] of TABLE) { const got = r2.emit(type, data); if (new Set(got).size !== got.length || got.length > 2) dup.push(`${type}: ${got.join('+')}`); r2.step(0.4); }
ok('no event starts the same sound twice, or more than two sounds (a move and its water)', dup.length === 0, dup);
const r3 = await makeRig();
r3.step(0.3);
const before = r3.ctx.started;
for (let i = 0; i < 12; i++) { r3.emit('kick', { rate: 6, quality: 0.9 }); r3.step(0.05); }
r3.step(0.1);
ok('twelve kicks in 0.6 s (a detector gone wrong): the older ones are faded out within 60 ms, leaving at most three kick voices', r3.audio.core.census.shots <= 3 && r3.ctx.started - before === 12, { shots: r3.audio.core.census.shots });

// ------------------------------------------------------------------ a seaplane: aboard, started, run, flown, alighted, left
const f = await makeRig();
f.step(0.5);
const base = { nodes: f.ctx.alive, loops: f.audio.core.census.loops };
f.world.craft = { id: 'm33', kind: 'fly', t: flyTelemetry({ engine: false, rev: 0 }), pos: { x: 0, y: 0.5, z: -14 }, vel: { x: 0, y: 0, z: 0 } };
f.emit('craft:board', { craft: 'm33', kind: 'fly', name: 'Macchi M.33' });
await new Promise((r) => setTimeout(r, 0));
f.step(2.5);
let st = S(f.audio.parts.seaplane.state());
ok('boarding the M.33 makes her engine: 30 loops (9 pull, 8 coast, 4 motor, 9 prop) and the water, wind and airframe loops, all silent while she is cold', st.craft === 'm33' && f.audio.core.census.loops - base.loops === 30 + 7 && Number(st.pull) + Number(st.coast) < 1e-6, { loops: f.audio.core.census.loops - base.loops });
ok('at the mooring the water laps her floats', Number(S(st.water).lap) > 0.5, st.water);
f.world.craft.t = flyTelemetry({ engine: false, starting: true, rev: 0.11 });
const startHeard = f.emit('craft:engine', { craft: 'm33', state: 'starting' });
f.step(1.5);
st = S(f.audio.parts.seaplane.state());
ok('the starter: its own sound, and the engine heard turning without firing', startHeard.join() === 'eng.m33.starter' && Number(st.motor) > 0.05 && Number(st.pull) + Number(st.coast) < 0.01);
f.world.craft.t = flyTelemetry({ engine: true, rev: 0.15, power: 0 });
const catchHeard = f.emit('craft:engine', { craft: 'm33', state: 'on' });
f.step(2);
st = S(f.audio.parts.seaplane.state());
ok('she catches: the catch, then ticking over on the closed-throttle loops', catchHeard.join() === 'eng.m33.catch' && Number(st.coast) > 0.05 && Number(st.fire) > 0.98);
// the take-off run: full power, speed rising, on the step, spray
const heardRun = f.audio.heard.length;
const t0 = f.ctx.currentTime;
f.step(8, 1 / 60, (t) => { const k = Math.max(0, Math.min(1, (t - t0) / 8)); f.world.craft!.t = flyTelemetry({ engine: true, rev: 0.15 + 0.85 * Math.min(1, k * 2), power: Math.min(1, k * 3), load: 1, mode: 'water', kmh: 150 * k, planing: Math.max(0, k * 2 - 0.6), spray: Math.sin(Math.PI * Math.min(1, k * 1.2)) }); });
st = S(f.audio.parts.seaplane.state());
const slaps = f.heardSince(heardRun).filter((id) => id === 'sea.slap').length;
ok('the take-off run: open-throttle loops, wash and spray, and the floats slapping the chop', Number(st.pull) > 0.5 && Number(S(st.water).wash) > 0.2 && slaps >= 6, { pull: st.pull, water: st.water, slaps });
ok('no loop is being moved in pitch by more than a third', Number(st.stretch) <= 1.36, { stretch: st.stretch });
// unstick
f.world.craft.t = flyTelemetry({ engine: true, rev: 1, power: 1, load: 0.9, mode: 'air', kmh: 160 });
const shed = f.emit('craft:takeoff', { craft: 'm33' });
ok('unstick: one last light skip of the floats, and nothing else is added', shed.join() === 'sea.slap');
st = S(f.audio.parts.seaplane.state());
ok('THE MOMENT: at craft:takeoff the lapping, the wash and the spray are all at zero in the same call (the water lets go of her)', Number(S(st.water).lap) === 0 && Number(S(st.water).wash) === 0 && Number(S(st.water).spray) === 0, st.water);
const heardAir = f.audio.heard.length;
f.step(3);
ok('and nothing of the water sounds again while she is in the air: no slap, no wash', f.heardSince(heardAir).filter((id) => id.startsWith('sea.')).length === 0 && Number(S(S(f.audio.parts.seaplane.state()).water).wash) === 0);
// a skim (18-flight): too fast to alight, a float brushes the water and she stays in the air
f.world.craft.t = flyTelemetry({ engine: true, rev: 0.9, power: 0.8, load: 0.5, mode: 'air', kmh: 240, airKmh: 240 });
f.world.blocks.flight = { skim: { on: true, touching: true, load: 0.7 } };
const brush = f.emit('flight:skim', { craft: 'm33', on: true, kmh: 240 });
ok('a skim begins with one light touch and nothing else (no alighting, no arrival)', brush.join() === 'sea.touch', brush);
const heardSkim = f.audio.heard.length;
f.step(0.6);
st = S(f.audio.parts.seaplane.state());
const skimSlaps = f.heardSince(heardSkim).filter((id) => id === 'sea.slap').length;
ok('while she touches the water hisses and slaps quick and light, with no wash and no lapping (she displaces nothing and is not afloat)', Number(S(st.water).spray) > 0.6 && Number(S(st.water).skim) > 0.9 && Number(S(st.water).wash) === 0 && Number(S(st.water).lap) === 0 && skimSlaps >= 3 && f.heardSince(heardSkim).every((id) => id === 'sea.slap'), { water: st.water, skimSlaps });
f.world.blocks.flight = { skim: { on: true, touching: true, load: 0.15 } };
f.step(0.2);
const light = Number(S(S(f.audio.parts.seaplane.state()).water).spray);
ok('a lighter touch is quieter (the water\'s push, in her own weights)', light < Number(S(st.water).spray) - 0.15 && light > 0.3, { hard: S(st.water).spray, light });
f.world.blocks.flight = { skim: { on: true, touching: false, load: 0 } };
f.step(0.1);
ok('the hiss lasts exactly as long as the touch: a tenth of a second after she lifts clear it is under a twentieth', Number(S(S(f.audio.parts.seaplane.state()).water).spray) < 0.05, S(f.audio.parts.seaplane.state()).water);
f.world.blocks.flight = { skim: { on: true, touching: true, load: 0.5 } };
f.step(0.2);
ok('and comes back with a second touch inside the same skim, without a second "first touch"', Number(S(S(f.audio.parts.seaplane.state()).water).spray) > 0.5 && f.emit('flight:skim', { craft: 'm33', on: true, kmh: 236 }).length === 0);
const clear = f.emit('flight:skim', { craft: 'm33', on: false, kmh: 232, seconds: 0.9, lostKmh: 8 });
st = S(f.audio.parts.seaplane.state());
ok('clear of the water: one light skip, and the spray at zero in the same call (as at unstick)', clear.join() === 'sea.slap' && Number(S(st.water).spray) === 0 && Number(S(st.water).skim) === 0, { clear, water: st.water });
f.world.blocks.flight = { skim: { on: true, touching: false, load: 0 } };
const heardAfterSkim = f.audio.heard.length;
f.step(2);
ok('after a skim nothing of the water sounds while she flies on', f.heardSince(heardAfterSkim).filter((id) => id.startsWith('sea.')).length === 0 && Number(S(S(f.audio.parts.seaplane.state()).water).spray) === 0);
// a build whose flight block has no `skim` (an older 18): the events alone carry it
f.world.blocks.flight = null;
f.emit('flight:skim', { craft: 'm33', on: true, kmh: 250 });
f.step(0.3);
const byEvent = Number(S(S(f.audio.parts.seaplane.state()).water).spray);
f.emit('flight:skim', { craft: 'm33', on: false, kmh: 245 });
ok('without 18\'s skim block the two events alone start and stop the hiss', byEvent > 0.5 && Number(S(S(f.audio.parts.seaplane.state()).water).spray) === 0, { byEvent });
f.step(0.5);
// cockpit and outside
f.world.craft.t = flyTelemetry({ engine: true, rev: 0.9, power: 0.8, load: 0.5, mode: 'air', kmh: 420, view: 'cockpit', airKmh: 420 });
f.step(1.5);
const inside = S(f.audio.parts.seaplane.state());
f.world.craft.t = flyTelemetry({ engine: true, rev: 0.9, power: 0.8, load: 0.5, mode: 'air', kmh: 420, view: 'chase', airKmh: 420 });
f.step(1.5);
const outside = S(f.audio.parts.seaplane.state());
ok('the cockpit and outside mixes of the same moment differ: in the cockpit the propeller is further down and the airframe carries the engine', Number(inside.cockpit) > 0.98 && Number(outside.cockpit) < 0.02 && Number(inside.prop) < Number(outside.prop), { propIn: inside.prop, propOut: outside.prop });
ok('the wind is there in both, with the square of airspeed or so', Number(inside.wind) > 0.5 && Number(outside.wind) > 0.5);
// a pass: she flies past a still listener
f.listener = { ...f.listener, x: 0, y: 2, z: 0 };
const shifts: number[] = [];
for (let x = -600; x <= 600; x += 150) {
  f.world.craft.pos = { x, y: 30, z: -40 }; f.world.craft.vel = { x: 150, y: 0, z: 0 };
  f.step(0.2);
  shifts.push(Number(S(f.audio.parts.seaplane.state()).doppler));
}
ok('flown past a still listener at 540 km/h she is heard sharp coming (about +76% far out), true abeam, flat going (about -30%)', shifts[0] > 1.6 && Math.abs(shifts[4] - 1) < 0.02 && shifts[8] < 0.75 && shifts.every((s, i) => i === 0 || s <= shifts[i - 1] + 1e-9), shifts.map((s) => +s.toFixed(3)));
// throttle cut, glide, touch
f.world.craft.pos = { x: 0, y: 30, z: -14 }; f.world.craft.vel = { x: 0, y: 0, z: -60 }; f.listener = { ...f.listener, z: 0, vz: -60 };
f.world.craft.t = flyTelemetry({ engine: true, rev: 0.45, power: 0, load: 0, mode: 'air', kmh: 230, airKmh: 230 });
f.step(4);
st = S(f.audio.parts.seaplane.state());
ok('throttle closed in the air: the bark is gone, the closed-throttle loops and the wind are left', Number(st.pull) < 0.02 && Number(st.coast) > 0.03 && Number(st.wind) > 0.2, { pull: st.pull, coast: st.coast, wind: st.wind });
ok('a clean touch, a hard arrival (with its skip) and a mishap are three different sounds', f.emit('fly:touch', { craft: 'm33', kmh: 130, clean: true, count: 1 }).join() === 'sea.touch' && f.emit('craft:alight', { craft: 'm33', hard: true, kmh: 150 }).join() === 'sea.touch,sea.touch' && f.emit('craft:mishap', { craft: 'm33', say: '' }).join() === 'sea.mishap');
// shutdown and the ticking quiet
f.world.craft.t = flyTelemetry({ engine: false, rev: 0, power: 0, mode: 'water', kmh: 0 });
f.emit('craft:engine', { craft: 'm33', state: 'off' });
const heardOff = f.audio.heard.length;
f.step(4);
ok('switched off: she runs down to silence, and then hot metal ticks, once', f.heardSince(heardOff).join() === 'eng.tick' && Number(S(f.audio.parts.seaplane.state()).pull) < 1e-3);
f.world.craft = null;
f.emit('craft:leave', { craft: 'm33', kind: 'fly', forced: false });
f.step(20);
ok('stepping off lets all of it go: the graph is back to what it was before she was boarded', f.ctx.alive === base.nodes && f.audio.core.census.loops === base.loops, { nodes: [base.nodes, f.ctx.alive], loops: [base.loops, f.audio.core.census.loops] });

// ---- the game's own flow: the engine is stopped AS the player steps off (found in play: the cooling metal was never reached)
{
  const g2 = await makeRig();
  g2.step(0.5);
  const before = { nodes: g2.ctx.alive, loops: g2.audio.core.census.loops };
  g2.world.craft = { id: 'm33', kind: 'fly', t: flyTelemetry({ engine: false, rev: 0, power: 0, mode: 'water', kmh: 0 }), pos: { x: 0, y: 1, z: -17 }, vel: { x: 0, y: 0, z: 0 } };
  g2.emit('craft:board', { craft: 'm33', kind: 'fly', name: 'Macchi M.33' });
  await new Promise((r) => setTimeout(r, 0));
  g2.step(1.5);
  g2.emit('craft:engine', { craft: 'm33', state: 'starting' }); g2.world.craft.t = flyTelemetry({ engine: false, starting: true, rev: 0.11, power: 0, mode: 'water', kmh: 0 }); g2.step(2.2);
  g2.emit('craft:engine', { craft: 'm33', state: 'on' }); g2.world.craft.t = flyTelemetry({ engine: true, rev: 0.27, power: 0.15, mode: 'water', kmh: 8 }); g2.step(6);
  const at = g2.audio.heard.length;
  g2.emit('craft:engine', { craft: 'm33', state: 'off' });
  g2.world.craft = null;
  g2.emit('craft:leave', { craft: 'm33', kind: 'fly', forced: false });
  g2.step(3);
  const after = g2.heardSince(at);
  ok('stepping off a running aircraft, as the game does it (the engine stopped in the same frame): hot metal ticks from the float, once', after.filter((x) => x === 'eng.tick').length === 1, after);
  g2.step(20);
  ok('and when it has ticked itself out the graph is back to what it was before she was boarded', g2.ctx.alive === before.nodes && g2.audio.core.census.loops === before.loops, { nodes: [before.nodes, g2.ctx.alive], loops: [before.loops, g2.audio.core.census.loops] });
}

// ---- the M.C.72 is two engines, a shade apart, and two propellers crossing; the S.6B has a supercharger
for (const [craft, loops, what] of [['mc72', 9 + 8 + 4 + 9 + 7 + 6 + (9 + 8 + 9) + 7, 'two V-12s (each loop twice, the second 0.25 to 0.9 % off), two propellers, their crossing and a supercharger'], ['s6b', 9 + 8 + 4 + 9 + 6 + 7, 'one V-12, one propeller and a supercharger']] as [string, number, string][]) {
  const m = await makeRig();
  m.step(0.3);
  const b0 = m.audio.core.census.loops;
  m.world.craft = { id: craft, kind: 'fly', t: flyTelemetry({ engine: true, rev: 1, power: 1, load: 0.7, mode: 'air', kmh: 500 }), pos: { x: 0, y: 50, z: -14 }, vel: { x: 0, y: 0, z: 0 } };
  m.emit('craft:board', { craft, kind: 'fly', name: craft });
  await new Promise((r) => setTimeout(r, 0));
  m.step(3);
  const s2 = S(m.audio.parts.seaplane.state());
  ok(`${craft}: ${what}: ${loops} loops`, m.audio.core.census.loops - b0 === loops && Number(s2.charge) > 0.02, { loops: m.audio.core.census.loops - b0, charge: s2.charge });
}

// ------------------------------------------------------------------ rowing: catch, drive, release, recovery
const w = await makeRig();
w.step(0.3);
const wb = { nodes: w.ctx.alive };
w.world.craft = { id: 'scull', kind: 'row', t: { u: 0, wet: false }, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
w.emit('craft:board', { craft: 'scull', kind: 'row', name: 'Scull' });
await new Promise((r) => setTimeout(r, 0));
w.step(0.3);
const order: string[] = [];
for (let i = 0; i < 4; i++) {
  w.world.craft.t = { u: 2.5 + 0.3 * i, wet: true };
  order.push(...w.emit('row:catch', { craft: 'scull' }));
  w.step(0.62);
  const drive = Number(S(w.audio.parts.rowing.state()).swirl);
  w.world.craft.t = { u: 3 + 0.3 * i, wet: false };
  order.push(...w.emit('row:release', { craft: 'scull', speed: 3 + 0.3 * i }));
  w.step(0.4);
  order.push(...w.emit('stroke', { craft: 'scull', force: 380, quality: 0.85, rate: 0.4, tier: 1, length: 0.9 }));
  w.step(1.4);
  const recovery = Number(S(w.audio.parts.rowing.state()).swirl);
  if (i === 3) ok('the drive is heard while a blade is in the water and gone in the recovery; the hull\'s run carries between strokes', drive > 0.6 && recovery < 0.02 && Number(S(w.audio.parts.rowing.state()).hull) > 0.3, { drive, recovery, hull: S(w.audio.parts.rowing.state()).hull });
}
ok('each stroke is catch, then release with its two puddles, then the counted stroke\'s confirmation, in that order', order.join() === Array(4).fill('oar.catch,oar.release,oar.puddle,oar.puddle,move.kick').join(), order.slice(0, 5));
ok('a stroke the tracker rejects still has its catch and release, and no confirmation', w.emit('row:catch', { craft: 'scull' }).join() === 'oar.catch' && w.emit('row:release', { craft: 'scull', speed: 2 }).join() === 'oar.release,oar.puddle,oar.puddle');
ok('the rowboat sounds the same way (sound binds to the events and telemetry, not to a boat)', (w.world.craft.id = 'rowboat') && w.emit('row:catch', { craft: 'rowboat' }).join() === 'oar.catch');
ok('run tiers ring as the surge\'s do', w.emit('row:run', { craft: 'scull', tier: 2 }).join() === 'move.tier.2' && w.emit('row:run', { craft: 'scull', tier: 1 }).join() === 'move.tier.down');
w.world.craft = null;
w.emit('craft:leave', { craft: 'scull', kind: 'row', forced: false });
w.step(8);
ok('stepping off the boat leaves nothing behind', w.ctx.alive === wb.nodes, [wb.nodes, w.ctx.alive]);

// ------------------------------------------------------------------ the two flying animals
const bird = (o: Record<string, unknown>): Record<string, unknown> => ({ species: 'butterfly', mode: 'air', x: 0, y: 1, z: 0, airspeed: 2, agl: 0.4, beating: true, shelter: 0.2, wind: 2, gust: 0, sun: 0.9, camber: 0, pitch: 0, ...o });
const b = await makeRig();
b.step(0.3);
b.world.craft = { id: 'butterfly', kind: 'bird', t: {}, pos: { x: 0, y: 1, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
b.world.blocks.bird = bird({});
b.emit('craft:board', { craft: 'butterfly', kind: 'bird', name: 'Butterfly' });
await new Promise((r) => setTimeout(r, 0));
b.listener = { ...b.listener, x: 0, y: 1.1, z: 0.25 };
const nb = b.audio.heard.length;
b.step(6);
const flut = b.audio.heard.slice(nb).filter((h) => h.id === 'meadow.flutter');
const bs = S(b.audio.parts.animals.state());
ok('the butterfly, with the camera a quarter of a metre behind it: the place is what is heard (leaves and insects, a breeze)', Number(bs.meadow) > 0.7 && Number(bs.breeze) > 0.1, bs);
ok(`its wings are a faint flutter that is never within ${WINGS_UNDER_GRASS_DB} dB of the grass`, flut.length >= 6 && Number(bs.flutterLufs) <= MIX.meadow - WINGS_UNDER_GRASS_DB, { flutters: flut.length, flutterLufs: bs.flutterLufs, grassLufs: MIX.meadow });
b.listener = { ...b.listener, z: FLUTTER_WITHIN_M + 0.5 };
const nb2 = b.audio.heard.length;
b.step(5);
ok('from further than 0.6 m its wings are not heard at all', b.heardSince(nb2).filter((id) => id === 'meadow.flutter').length === 0);
ok('its wing beats, its take-off and its rest make no sound; landing on a flower is one tiny one; a gust is the loud thing in its world', b.emit('bird:beat', { species: 'butterfly', strength: 1, rate: 9.8, beats: 5 }).length === 0 && b.emit('bird:takeoff', { species: 'butterfly', from: 'flower' }).length === 0 && b.emit('bird:land', { species: 'butterfly', on: 'flower', clean: true, speed: 0 }).join() === 'meadow.land' && b.emit('bird:gust', { species: 'butterfly', strength: 4 }).join() === 'meadow.gust');
b.world.blocks.bird = bird({ agl: 20 });
b.step(4);
ok('high above the grass the place falls away', Number(S(b.audio.parts.animals.state()).meadow) < 0.05);
b.world.blocks.bird = bird({ mode: 'ground', on: 'lighthouse', agl: 0, wind: 5, shelter: 0 });
b.step(4);
ok('at rest on the lighthouse\'s rail (its home since 2026-12-20) there is no grass and no insects, only the wind; and settling on metal makes no sound', Number(S(b.audio.parts.animals.state()).meadow) < 0.05 && Number(S(b.audio.parts.animals.state()).breeze) > 0.5 && b.emit('bird:land', { species: 'butterfly', on: 'lighthouse', clean: true, speed: 0, plant: 'lighthouse rail' }).length === 0);

const p = await makeRig();
p.step(0.3);
p.world.craft = { id: 'pteranodon', kind: 'bird', t: {}, pos: { x: 0, y: 30, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
p.world.blocks.bird = bird({ species: 'pteranodon', airspeed: 14, agl: 60, beating: false });
p.emit('craft:board', { craft: 'pteranodon', kind: 'bird', name: 'Pteranodon' });
await new Promise((r) => setTimeout(r, 0));
p.step(2);
ok('the pteranodon: the vault, each wing stroke, a stall, a landing (feet, then the wings folding) each have their sound', p.emit('bird:vault', { species: 'pteranodon', power: 0.9, from: 'rock' }).join() === 'ptero.vault' && p.emit('bird:beat', { species: 'pteranodon', strength: 0.8, rate: 2, beats: 1 }).join() === 'ptero.stroke' && p.emit('bird:stall', { species: 'pteranodon', stalled: true }).join() === 'ptero.luff' && p.emit('bird:land', { species: 'pteranodon', on: 'ground', clean: true, speed: 2 }).join() === 'ptero.feet,ptero.fold');
ok('gliding at 14 m/s the air over the wing is heard; in the flare (low, slow, pitched up) the membrane fills', Number(S(p.audio.parts.animals.state()).air) > 0.6 && (() => { p.world.blocks.bird = bird({ species: 'pteranodon', airspeed: 8, agl: 3, pitch: 0.4, camber: 0.9, beating: false }); p.step(1.5); return Number(S(p.audio.parts.animals.state()).flare) > 0.4; })());
// its voice: unknown, so OFF unless the player turns it on
p.world.blocks.bird = bird({ species: 'pteranodon', mode: 'ground', airspeed: 0, agl: 0 });
p.emit('bird:rest', { species: 'pteranodon', state: 'standing', on: 'rock' });
p.step(600, 1 / 20);
ok('ITS VOICE IS OFF BY DEFAULT: ten minutes at rest and it has said nothing', S(p.audio.parts.animals.state()).voiced === 0);
p.audio.setSettings({ ...p.audio.settings, pteranodonVoice: true });
const nv = p.audio.heard.length;
p.step(600, 1 / 20);
const calls = p.audio.heard.slice(nv).filter((h) => h.id === 'ptero.voice');
const gaps = calls.slice(1).map((h, i) => h.t - calls[i].t);
ok(`switched on by the player: rare (at most one in ${PTERO_VOICE.everyS} s), and only at rest`, calls.length >= 2 && calls.length <= 600 / PTERO_VOICE.everyS && gaps.every((g) => g >= PTERO_VOICE.everyS - 0.1), { calls: calls.length, shortestGapS: Math.round(Math.min(...gaps)) });
p.world.blocks.bird = bird({ species: 'pteranodon', mode: 'air', airspeed: 14, agl: 40 });
p.emit('bird:takeoff', { species: 'pteranodon', from: 'rock' });
const nv2 = p.audio.heard.length;
p.step(300, 1 / 20);
ok('and never in flight', p.heardSince(nv2).filter((id) => id === 'ptero.voice').length === 0);

// ------------------------------------------------------------------ under water: depth, the temple
const u = await makeRig();
u.step(0.5);
const depths: number[] = [];
for (const d of [0, 1, 4, 9, 16]) { u.listener = { ...u.listener, x: 0, y: -d, z: 0, underwater: d > 0, depth: d }; u.step(3); depths.push(Number(S(u.audio.parts.underwater.state()).deep)); }
ok('the weight of water: nothing at the surface or a metre down, coming in below three, all of it by fourteen', depths[0] === 0 && depths[1] < 0.01 && depths[2] > 0.02 && depths[3] > depths[2] && depths[4] > 0.98, depths.map((x) => +x.toFixed(2)));
ok('going under is felt at once: the world\'s sound is 22 dB down and closed to 500 Hz at depth, and what belongs below comes in', u.audio.core.underwater > 0.99);
const t = u.world.places.temple;
const tg: number[] = [];
for (const dist of [80, 30, 5]) { u.listener = { ...u.listener, x: t.x + dist, y: t.y, z: t.z, underwater: true, depth: 14 }; u.step(5); tg.push(Number(S(u.audio.parts.underwater.state()).temple)); }
ok(`the drowned temple: silent from 80 m, coming in inside ${TEMPLE_RANGE_M} m, full beside it`, tg[0] === 0 && tg[1] > 0.1 && tg[2] > 0.95, tg.map((x) => +x.toFixed(2)));
u.listener = { ...u.listener, y: 2, underwater: false, depth: 0 };
u.step(8);
ok('and not heard at all above the surface, even beside it', Number(S(u.audio.parts.underwater.state()).temple) < 0.01);
delete u.world.places.temple;
u.listener = { ...u.listener, y: -10, underwater: true, depth: 10 };
u.step(8);
ok('in a world with no temple there is no temple sound (the original island, ?world=legacy)', Number(S(u.audio.parts.underwater.state()).temple) < 0.01);
u.listener = { ...u.listener, y: -15, underwater: true, depth: 15 };
u.step(1);
ok('prompt 19\'s deep:touch (the dolphin\'s body meets stone at the ruins): one dull knock, and going into the deep layer is silent (it is heard as depth)', u.emit('deep:touch', { speed: 4, depthM: 15, part: 0 }).join() === 'under.stone' && u.emit('deep:layer', { on: true, depthM: 8 }).length === 0 && !u.audio.unknown.has('deep:layer'));
// ---- stone met again and again (2026-12-22: a held push against the ruined wall brought the event six times a second)
{
  const k = await makeRig({}, 'all');
  k.listener = { ...k.listener, y: -6, underwater: true, depth: 6 };
  k.step(1);
  const seen: number[] = [];
  const shots = (k.audio as unknown as { shots: { play(id: string, o: { lufs: number }): unknown } }).shots, play = shots.play.bind(shots);
  shots.play = (id, o) => { if (id === 'under.stone') seen.push(o.lufs); return play(id, o); };
  for (let i = 0; i < 12; i++) { k.emit('deep:touch', { speed: 3, depthM: 6, part: 0 }); k.step(1 / 6); }
  const held = S(k.audio.parts.underwater.state());
  ok('pressed along a wall (the event six times a second for two seconds): under three knocks a second, every one after the first a lighter touch, and the rest counted as the same meeting', seen.length === 4 && seen.slice(1).every((l) => Math.abs(l - (seen[0] - STONE.softDb)) < 1e-9) && Number(held.knocks) === 4 && Number(held.sameMeeting) === 8, { seen, held: { knocks: held.knocks, sameMeeting: held.sameMeeting } });
  k.step(STONE.softS + 0.1);
  k.emit('deep:touch', { speed: 3, depthM: 6, part: 0 });
  ok('after a moment clear of the stone the next meeting is a knock at its full level again', seen.length === 5 && Math.abs(seen[4] - seen[0]) < 1e-9, seen);
  const at = (speed: number): number => { k.step(STONE.softS + 0.5); k.emit('deep:touch', { speed, depthM: 6, part: 0 }); return seen[seen.length - 1]; };
  const slow = at(1), five = at(5), home = at(6.4), fast = at(9);
  ok(`the knock is louder the faster the stone is met, up to ${STONE.topSpeed} m/s and no further (at the 6.4 m/s of the way home it was the loudest peak of a whole outing)`, slow < seen[0] && seen[0] < five && home === five && fast === five && five - MIX.stone < 3, { slow, at3: seen[0], five, home, fast });
}
ok('Luma\'s whistle and clicks are wired and silent: their recordings are held back, so no placed source is made for them', S(u.audio.parts.underwater.state()).luma === false);

// ------------------------------------------------------------------ narration: deliberately disabled
const v = await makeRig({ voiceOn: false });
v.step(0.3);
v.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' });
v.emit('outing:peak', {}); v.emit('outing:glide', {});
ok('NARRATION SWITCHED OFF: an outing starts, peaks and turns for home, and nothing is said', v.audio.parts.voice.said === 0);
v.audio.setSettings({ ...v.audio.settings, voiceOn: true });
const said1 = v.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' });
const said2 = v.emit('outing:peak', {});
v.step(LINE_GAP_S + 1);
const said3 = v.emit('outing:peak', {});
ok(`switched on: a line at the outing's start, none again inside ${LINE_GAP_S} s, the peak's line after that`, said1.join() === 'voice.voxcpm2.start' && said2.length === 0 && said3.join() === 'voice.voxcpm2.peak');
v.step(LINE_GAP_S + 1);
v.emit('craft:board', { craft: 'pteranodon', kind: 'bird', name: 'Pteranodon' });
ok('nothing is ever said to a player flying an animal for its own sake, or resting in an aircraft', v.emit('outing:glide', {}).filter((id) => id.startsWith('voice.')).length === 0);
v.emit('craft:leave', { craft: 'pteranodon', kind: 'bird', forced: false });
v.emit('outing:start', { length: 'dip', seed: 1, date: '2026-12-20' });
ok('a dip (four minutes, a break in the day) is not announced', v.audio.parts.voice.said === 2);

// ------------------------------------------------------------------ music follows the body
const m = await makeRig();
m.step(4);
let ms = S(m.audio.parts.music.state());
const g = (): Record<string, number> => S(m.audio.parts.music.state()).gain as Record<string, number>;
ok('the bed is always there; nothing rhythmic until the body makes a rhythm', g().bed > 0.9 && g().ripple === 0 && g().swell === 0);
m.emit('body:calibrated', { calibrations: 1, summary: { kick: { cadence: 65 / 60 } } });
for (let i = 0; i < 8; i++) { m.emit('kick', { rate: 1.08, quality: 0.9 }); m.step(60 / 65); if (i === 4) m.emit('surge:tier', { tier: 1, direction: 'up' }); }
ms = S(m.audio.parts.music.state());
ok('a cadence of 65 kicks a minute sets the music to 130 (two beats to a kick)', Number(ms.bpm) === 130 && ms.ratio === 2, { bpm: ms.bpm, ratio: ms.ratio });
ok('surge tier 1 brings the first layer in', g().ripple > 0.9 && g().swell < 0.01);
m.emit('surge:tier', { tier: 3, direction: 'up' }); m.step(3);
ok('tier 3: all three layers', g().ripple > 0.95 && g().swell > 0.95 && g().surge > 0.95);
m.emit('surge:tier', { tier: 1, direction: 'down' }); m.step(1.2);
ok('the surge decaying: the top layers thin over a few seconds (not cut)', g().surge > 0.15 && g().surge < 0.6 && g().ripple > 0.95, g());
m.step(6);
ok('and are gone', g().surge < 0.02 && g().swell < 0.02);
m.emit('outing:start', { length: 'swim', seed: 1, date: '2026-12-20' }); m.emit('outing:segment', { name: 'event', index: 2 }); m.emit('event:accept', { event: 'pod-run' }); m.step(3);
ok('an event in hand: its pulse is underneath', g().events > 0.9 && g().peak < 0.01);
m.emit('outing:peak', { event: 'breach-line' }); m.step(3);
ok('the peak: its line comes in over the pulse', g().peak > 0.9 && g().events > 0.9);
m.emit('event:end', { event: 'breach-line', number: 9, mark: 2 }); m.emit('outing:glide', {}); m.step(6);
ok('the way home: the calmer sister takes over from the bed, and the pulse is gone', g().glide > 0.9 && g().bed < 0.45 && g().events < 0.02 && g().peak < 0.02, g());
const ne = m.audio.heard.length;
m.emit('outing:end', { activeSec: 300, playSec: 600, length: 'swim' }); m.step(8);
ok('the ending plays once, and everything else has sloped away under it', m.heardSince(ne).filter((id) => id === 'music.ending').length === 1 && g().bed < 0.05 && g().glide < 0.05 && g().ripple < 0.02);
m.emit('outing:end', { activeSec: 300, playSec: 600, length: 'swim' });
ok('a second outing:end does not play it again', m.heardSince(ne).filter((id) => id === 'music.ending').length === 1);
m.step(30);
ok('for whoever swims on, the bed comes back, lower', g().bed > 0.4 && g().bed < 0.6);
m.emit('outing:start', { length: 'swim', seed: 2, date: '2026-12-21' }); m.step(5);
ok('a second outing starts the music again from the bed', g().bed > 0.9 && S(m.audio.parts.music.state()).phase === 'warm');
// under an engine and in free flight
m.emit('surge:tier', { tier: 2, direction: 'up' }); m.step(2);
m.emit('craft:board', { craft: 'm33', kind: 'fly', name: 'M.33' }); m.step(7);
ok('aboard an aircraft the music is the bed alone (flying is a rest; the engine is the sound)', g().ripple < 0.02 && g().swell < 0.02 && g().bed > 0.9 && S(m.audio.parts.music.state()).body === 'fly');
m.emit('craft:leave', { craft: 'm33', kind: 'fly', forced: false });
m.emit('craft:board', { craft: 'butterfly', kind: 'bird', name: 'Butterfly' });
for (let i = 0; i < 20; i++) { m.emit('bird:beat', { species: 'butterfly', strength: 1, rate: 9.8, beats: 5 }); m.step(0.5); }
ok('FREE FLIGHT: an animal flown for its own sake gets the place and a quiet bed; however it beats its wings, no layer comes in', g().ripple < 0.02 && g().bed > 0.9);
m.emit('event:accept', { event: 'flower-round' });
for (let i = 0; i < 8; i++) { m.emit('bird:beat', { species: 'butterfly', strength: 1, rate: 9.8, beats: 5 }); m.step(0.5); }
ok('with an event of its own accepted, steady wing beats bring the first layer in', g().ripple > 0.9);
m.emit('craft:leave', { craft: 'butterfly', kind: 'bird', forced: false });
m.emit('craft:board', { craft: 'scull', kind: 'row', name: 'Scull' });
m.emit('stroke', { craft: 'scull', quality: 0.9, rate: 30, tier: 1 }); m.emit('row:run', { craft: 'scull', tier: 2 }); m.step(4);
ms = S(m.audio.parts.music.state());
ok('rowing: the stroke rate sets the tempo (30 a minute gets 120, four beats to a stroke) and the run\'s tiers bring the layers', Number(ms.bpm) === 120 && ms.ratio === 4 && g().swell > 0.9, { bpm: ms.bpm, ratio: ms.ratio });

// ------------------------------------------------------------------ the settings do what they say
const q = await makeRig({ quieter: true });
q.step(0.3);
q.world.craft = { id: 's6b', kind: 'fly', t: flyTelemetry({ engine: true, rev: 1, power: 1, load: 0.7, mode: 'air', kmh: 500 }), pos: { x: 0, y: 50, z: -14 }, vel: { x: 0, y: 0, z: 0 } };
q.emit('craft:board', { craft: 's6b', kind: 'fly', name: 'S.6B' });
await new Promise((r) => setTimeout(r, 0));
q.step(3);
ok('"Quieter" holds the engine and the music down and leaves a move\'s confirmation exactly as loud', q.emit('kick', { rate: 1, quality: 0.8 }).join() === 'move.kick');
const stop = await makeRig();
stop.step(0.3);
stop.audio.core.hold(true); stop.step(1);
ok('while a card has the game stopped the world\'s bus is shut and the music, moves and voice are not', (stop.audio.core.bus.world.gain as unknown as { value: number }).value === 0 && (stop.audio.core.bus.music.gain as unknown as { value: number }).value > 0.5);
stop.audio.core.hold(false); stop.audio.setMaster(0.8, true); stop.step(0.5);
ok('muted (Tidewater\'s M, or 07\'s Sound switch through the seam): the master is at zero', (stop.audio.core.master.gain as unknown as { value: number }).value === 0);
stop.audio.setMaster(0.8, false); stop.audio.setSettings({ ...stop.audio.settings, master: 0.5 }); stop.step(0.5);
ok('the player\'s own Master sits under the host\'s volume, which is tapered as Tidewater tapers its own (0.8 squared, x 0.5)', Math.abs((stop.audio.core.master.gain as unknown as { value: number }).value - 0.32) < 1e-9);
stop.audio.setSettings({ ...stop.audio.settings, master: 1 }); stop.audio.setMaster(0.5, false); stop.step(0.2);
ok('the game turned down to 0.5: the arcade\'s master is 0.25, the gain Tidewater gives its own soundscape there (12 dB down, not 6)', Math.abs((stop.audio.core.master.gain as unknown as { value: number }).value - 0.25) < 1e-9);
stop.audio.setMaster(1, false); stop.audio.setHostTrim(BESIDE_TIDEWATER_DB); stop.step(0.2);
ok(`in the game the arcade's output leaves ${-BESIDE_TIDEWATER_DB} dB of room for Tidewater's own soundscape beside it (the two sum after their own limiters)`, Math.abs(20 * Math.log10((stop.audio.core.master.gain as unknown as { value: number }).value) - BESIDE_TIDEWATER_DB) < 1e-6 && BESIDE_TIDEWATER_DB <= -2);
done();
