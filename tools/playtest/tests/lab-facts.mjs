#!/usr/bin/env node
// Planted cases for the lab's own readings of a run (lib/facts.mjs). Each case here is a mistake the lab has made
// once, or a fault it must not let through: a made-up run goes in, and the requirement must come out met or not met.
// No browser and no game. The skim cases write made-up records into a fresh temporary folder of their own (left there).
//
//   node tools/playtest/tests/lab-facts.mjs        exit 0 when every case reads as it should, 1 otherwise
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { factsFromRun, checkRequires } from '../lib/facts.mjs';

let ok = 0, bad = 0;
const check = (name, got, want) => {
  if (got === want) { ok++; console.log(`  ok    ${name}`); } else { bad++; console.log(`  WRONG ${name}: read ${got}, should be ${want}`); }
};
const met = (requirement, run) => {
  const [res] = checkRequires([requirement], factsFromRun(run));
  return res.met;
};

// ---- free flight on a tree that has 02's director in it (focus-animals-free-01, 2026-12-21)
const E = (t, type, d = {}) => ({ t: t * 1000, type, d });
const board = E(2.27, 'craft:board', { craft: 'pteranodon', kind: 'bird' });
const started = [E(1.98, 'outing:start', { length: 'swim' }), E(1.98, 'outing:segment', { name: 'warm', index: 0 })];
console.log('no-outing-aloft');
check('an outing begun as the dolphin and set aside at the boarding is not an outing in flight', met('no-outing-aloft', { events: [...started, E(2.25, 'outing:aside', { index: 0 }), board, E(6.2, 'bird:takeoff', { from: 'rock' })] }), true);
check('the same run still fails the strict no-outing (an outing did start)', met('no-outing', { events: [...started, E(2.25, 'outing:aside'), board] }), false);
check('no outing at all, animal boarded', met('no-outing-aloft', { events: [board] }), true);
check('a running outing that was NOT set aside', met('no-outing-aloft', { events: [...started, board] }), false);
check('an outing set aside far too late (4 s after boarding)', met('no-outing-aloft', { events: [...started, board, E(6.3, 'outing:aside')] }), false);
check('an outing that came back during the flight', met('no-outing-aloft', { events: [...started, E(2.25, 'outing:aside'), board, E(40, 'outing:resume', { index: 0 })] }), false);
check('an event offered during the flight', met('no-outing-aloft', { events: [E(2.25, 'outing:aside'), board, E(30, 'event:offer', { id: 'x' })] }), false);
check('an outing started during the flight', met('no-outing-aloft', { events: [board, E(30, 'outing:start', {})] }), false);
check('a passage begun during the flight', met('no-outing-aloft', { events: [board, E(30, 'passage:start', { id: 'p' })] }), false);
check('no animal boarded: nothing to read, so not met', met('no-outing-aloft', { events: started }), false);
check('a seaplane boarded is not a flying animal', met('no-outing-aloft', { events: [E(2, 'craft:board', { craft: 'm33', kind: 'plane' })] }), false);

// ---- underwater (focus-swimming-03, 2026-12-21): what "no stone within reach" and "came back up" mean
const deepRun = (rows) => ({
  events: [],
  samples: rows.map(([t, depth, stone, eye, bodyBed, touches = 0, touching = false], i) => ({
    t: t * 1000,
    s: { x: i * 2, y: -depth, z: 0, speed: 3, phase: 'swim', breaches: 0, arcade: { deep: { ready: true, on: true, depth, stone, cam: { eye, boom: 1 }, bodyBed, touches, touching, pushes: 0 } } },
  })),
});
console.log('underwater');
const tourThenSink = deepRun([[0, 1, null, null, 9], [5, 12, 2, 1, 3], [10, 19, 0.4, 0.5, 0.2], [20, 2.2, null, null, 12], [30, 9.3, null, null, 5]]);
check('came back to 2.2 m after the deepest, then sank again: surfaced', met('surfaced', tourThenSink), true);
check('never came back above 8 m: not surfaced', met('surfaced', deepRun([[0, 1, null, null, 9], [10, 19, 1, 1, 1], [20, 8, null, null, 4]])), false);
check('never deeper than 4 m: not a tour, so not surfaced', met('surfaced', deepRun([[0, 1, null, null, 9], [10, 4, null, null, 6], [20, 1, null, null, 9]])), false);
check('no stone within reach all run: the camera is clear', met('camera-clear', deepRun([[0, 1, null, null, 9], [10, 12, null, null, 0.4]])), true);
check('no stone within reach all run: no penetration', met('no-penetration', deepRun([[0, 1, null, null, 9], [10, 12, null, null, 0.4]])), true);
check('the body 0.1 m inside stone at one frame', met('no-penetration', deepRun([[0, 1, 2, 1, 9], [10, 12, -0.1, 1, 0.4], [20, 3, 2, 1, 5]])), false);
check('the eye 0.2 m inside stone at one frame', met('camera-clear', deepRun([[0, 1, 2, 1, 9], [10, 12, 0.3, -0.2, 0.4]])), false);
check('the body under the bed at one frame', met('above-bed', deepRun([[0, 1, 2, 1, 9], [10, 12, 0.3, 0.5, -0.05]])), false);
check('no touch all run: touched-stone not met (a miss is not a contact)', met('touched-stone', deepRun([[0, 1, 2, 1, 9], [10, 12, 0.3, 0.5, 1]])), false);
const touchThenAway = deepRun([[0, 5, 6, 3, 4], [1, 5, 0.05, 1, 4, 1, true], [2, 5, 0.05, 1, 4, 2, true], [6, 5, null, null, 4, 2, false], [9, 5, null, null, 4, 2, false]]);
check('touched, then 14 m off in clear water with no stone near: got away', met('got-away', touchThenAway), true);
const touchAndStay = deepRun([[0, 5, 6, 3, 4], [1, 5, 0.05, 1, 4, 1, true], [2, 5, 0.02, 1, 4, 2, true], [3, 5, 0.02, 1, 4, 3, true]]);
check('touched and still touching at the end: did not get away', met('got-away', touchAndStay), false);
check('a slow first contact is not a fast impact', met('fast-impact:7', touchThenAway), false);
// an approach still gathering speed (19's burst from twelve metres out): 6.6 m/s three tenths of a second before, 7.8 in the frame before the touch
const sp = (rows) => { const run = deepRun(rows.map((r) => r.slice(0, 7))); rows.forEach((r, i) => { run.samples[i].s.speed = r[7]; run.samples[i].s.x = r[8]; }); return run; };
const burst = sp([[0, 5, 6, 3, 4, 0, false, 6.0, 0], [0.3, 5, 2, 3, 4, 0, false, 6.6, 1.9], [0.5, 5, 0.3, 3, 4, 0, false, 7.4, 3.3], [0.6, 5, 0.08, 3, 4, 0, false, 7.8, 4.05], [0.62, 5, 0.05, 1, 4, 1, true, 6.7, 4.2], [2.6, 5, null, null, 4, 1, false, 8, 12]]);
check('gathering speed up to the touch: judged by the speed in the frame before it (7.8), a fast impact', met('fast-impact:7', burst), true);
check('the same approach is not an impact at 8 m/s', met('fast-impact:8', burst), false);
const awayInBox = deepRun([[0, 5, 6, 3, 4], [1, 5, 0.05, 1, 4, 1, true], [2, 5, 0.05, 1, 4, 2, true], [6, 5, 0.35, 1, 4, 2, false], [9, 5, 0.35, 1, 4, 2, false]]);
check('14 m off, not touching, the game reading its most (0.35 m) inside a structure\'s box: got away', met('got-away', awayInBox), true);
const stillNear = deepRun([[0, 5, 6, 3, 4], [1, 5, 0.05, 1, 4, 1, true], [2, 5, 0.05, 1, 4, 2, true], [6, 5, 0.2, 1, 4, 2, false], [9, 5, 0.2, 1, 4, 2, false]]);
check('14 m off but 0.2 m from stone at the end: not clear away', met('got-away', stillNear), false);

// ---- sound: does the mixer follow the listener through the surface (policies/lab-sound.mjs)
{
  const { mixerLags } = await import('../policies/lab-sound.mjs');
  // the listener goes under at 10 s and out at 20 s; the mixer is looked at thirty times a second
  const tape = (changes, end) => { const L = []; let u = 0; for (let t = 0; t <= end; t += 0.05) { if (changes.includes(+t.toFixed(2))) u = 1 - u; L.push({ t: +t.toFixed(2), u }); } return L; };
  const looks = (mixAt, end) => { const R = []; for (let t = 0; t <= end; t += 1 / 30) R.push({ t, mix: mixAt(t) }); return R; };
  const worst = (r) => (r.lags.length ? Math.max(...r.lags) : null);
  console.log('sound');
  let r = mixerLags(tape([10, 20], 30), looks((t) => (t >= 10.05 && t < 20.05 ? 1 : 0), 30));
  check('the mixer across 0.05 s after each of two changes', r.lags.length === 2 && worst(r) < 0.1 && r.unjudged === 0, true);
  r = mixerLags(tape([10, 20], 30), looks((t) => (t >= 10.05 ? 1 : 0), 30));
  check('the mixer never came back out, with ten seconds of looks after the change: never followed', worst(r), Infinity);
  r = mixerLags(tape([10, 20, 27], 30), looks((t) => (t >= 10.05 && t < 20.05 ? 1 : 0), 26));
  check('a change a second after the last look is not judged (and is counted as such)', r.lags.length === 2 && worst(r) < 0.1 && r.unjudged === 1, true);
  r = mixerLags(tape([10, 10.2, 20], 30), looks((t) => (t >= 20.05 ? 1 : 0), 30));
  check('a listener that dips under for a fifth of a second is a blip, not a failure', r.blips >= 1 && worst(r) < 0.1, true);
  r = mixerLags(tape([10], 30), looks((t) => (t >= 10.9 ? 1 : 0), 30));
  check('the mixer 0.9 s behind is measured as that', Math.abs(worst(r) - 0.9) < 0.05, true);
}

// ---- narration: who read each line, from the engine's own voice state (policies/lab-naturalist.mjs)
{
  const { linesRead, judgeLines } = await import('../policies/lab-naturalist.mjs');
  const look = (t, said, last) => ({ t: t * 1000, s: { arcade: { audio: { voice: { said, last, fellBack: 0 } } } } });
  const cues = [{ line: 'start', t: 2 }, { line: 'offer', t: 102 }, { line: 'peak', t: 276 }, { line: 'glide', t: 407 }];
  const all = [look(0.1, 0, ''), look(2.2, 1, 'voice.naturalist.start'), look(50, 1, 'voice.naturalist.start'), look(102.4, 2, 'voice.naturalist.offer'), look(276.1, 3, 'voice.naturalist.peak'), look(407.5, 4, 'voice.naturalist.glide')];
  const j = (samples, c = cues) => judgeLines(c, linesRead(samples), 25);
  console.log('narration');
  let r = j(all);
  check('four lines begun at their four moments, all the Naturalist\'s', r.byNaturalist.length === 4 && !r.unread.length && !r.byOriginal.length, true);
  r = j([look(0.1, 0, ''), look(2.2, 1, 'voice.start'), look(102.4, 2, 'voice.naturalist.offer'), look(276.1, 3, 'voice.naturalist.peak'), look(407.5, 4, 'voice.naturalist.glide')]);
  check('the original narrator read the first line (a fallback)', r.byOriginal.map((c) => c.line).join(), 'start');
  r = j([look(0.1, 0, ''), look(2.2, 1, 'voice.naturalist.start'), look(276.1, 2, 'voice.naturalist.peak'), look(407.5, 3, 'voice.naturalist.glide')]);
  check('nothing began at the offer: unread', r.unread.map((c) => c.line).join(), 'offer');
  r = j([look(0.1, 0, ''), look(2.2, 1, 'voice.naturalist.start'), look(90, 2, 'voice.naturalist.flat'), look(276.1, 3, 'voice.naturalist.peak'), look(407.5, 4, 'voice.naturalist.glide')]);
  check('an offer 12 s after another line is inside the gap: not expected, not held against the build', r.inGap.map((c) => c.line).join() + '|' + r.unread.length, 'offer|0');
  r = j([look(2.2, 1, 'voice.naturalist.start'), look(102.4, 2, 'voice.naturalist.offer'), look(276.1, 3, 'voice.naturalist.peak'), look(407.5, 4, 'voice.naturalist.glide')]);
  check('a line begun before the first look is still counted', r.byNaturalist.length, 4);
  r = j([look(0.1, 0, ''), look(2.2, 1, 'voice.naturalist.start'), look(102.4, 3, 'voice.naturalist.swell'), look(276.1, 4, 'voice.naturalist.peak'), look(407.5, 5, 'voice.naturalist.glide')]);
  check('two lines begun between two looks: who read the offer cannot be said', r.unsure.map((c) => c.line).join(), 'offer');
}

// ---- flight: the camera's way back from a free look (policies/lab-flight.mjs)
{
  const { cameraReturn, JUMP_DEG_S } = await import('../policies/lab-flight.mjs');
  const C = { t: 0, dt: 1, cfx: 2, cfy: 3, cfz: 4, lookYaw: 5 };
  // the camera swings back from 120 degrees round at `rate` degrees a second; `frames` are the frames' lengths in ms
  const swing = (rate, frames, snapAt = -1, snapDeg = 0) => { const rows = []; let t = 0, yaw = 120; rows.push([0, 0, Math.sin(yaw * Math.PI / 180), 0, Math.cos(yaw * Math.PI / 180), yaw * Math.PI / 180]); frames.forEach((ms, i) => { t += ms / 1000; yaw = Math.max(0, yaw - rate * ms / 1000 - (i === snapAt ? snapDeg : 0)); rows.push([t, ms / 1000, Math.sin(yaw * Math.PI / 180), 0, Math.cos(yaw * Math.PI / 180), yaw * Math.PI / 180]); }); return rows; };
  const even = Array(30).fill(16.7), dropped = [...Array(8).fill(16.7), 33.3, ...Array(20).fill(16.7)];
  console.log('flight');
  let r = cameraReturn(swing(480, even), C);
  check('a steady return at 480 degrees a second on even frames is no jump', r.jumpRate <= JUMP_DEG_S && r.jump < 15 && r.settled !== null, true);
  r = cameraReturn(swing(480, dropped), C);
  check('the same return with one frame of double length: over 15 degrees in that frame, and still no jump', r.jump > 15 && r.jumpRate <= JUMP_DEG_S, true);
  r = cameraReturn(swing(480, even, 5, 40), C);
  check('a snap of 40 degrees in one frame is a jump', r.jumpRate > JUMP_DEG_S, true);
  r = cameraReturn(swing(10, even), C);
  check('a camera that never comes back is not settled', r.settled, null);
}

// ---- the skim (18 Flight): the lab's reading of a record 18's wt-trace.mjs wrote (policies/lab-skim.mjs --read=)
// Made-up records in a fresh temporary folder of this test's own; nothing is flown.
{
  const tmp = mkdtempSync(join(tmpdir(), 'lab-skim-read-'));
  const SKIM = fileURLToPath(new URL('../policies/lab-skim.mjs', import.meta.url));
  const stats0 = { flights: 0, alightings: 0, firm: 0, mishaps: 0 };
  const row = (what, o = {}) => ({ what, mode: 'air', kmh: 200, contacts: 0, damage: 0, bus: [], stats: stats0, ...o });
  const pass = (name, o = {}, rows = null) => { const r = rows ?? [row('start'), row('graze:touch', { contacts: 1, bus: ['flight:skim:on'] }), row('end:' + name, { contacts: 3, bus: ['flight:skim:on', 'flight:skim:off'] })]; return { name, plane: 'm33', kmh: 200, low: -0.2, peakG: 1.9, most: 0.7, deepestCm: 20, rows: r, end: r.at(-1), ...o }; };
  const record = (passes, o = {}) => ({ ok: true, errors: [], mishaps: 0, end: { mode: 'air' }, gameSeconds: 100, url: 'http://127.0.0.1:1/?bench', skim: { skimOn: true, seaPoints: 10, passes }, ...o });
  let n = 0;
  const reads = (which, rec) => { const d = join(tmp, String(++n)); mkdirSync(join(d, 'flight'), { recursive: true }); if (rec) writeFileSync(join(d, 'flight', 'result.json'), JSON.stringify(rec)); return spawnSync(process.execPath, [SKIM, which, join(d, 'read'), `--read=${join(d, 'flight')}`], { encoding: 'utf8' }).status; };
  const dry = (name, o = {}) => pass(name, { low: 2.4, ...o }, [row('start'), row('near-miss:held'), row('end:' + name)]);
  console.log('skim');
  check('both passes touched and flew on: a pass', reads('skim', record([pass('pass200'), pass('pass280')])), 0);
  check('a pass that never touched the water is a failure (a miss is not a skim)', reads('skim', record([pass('pass200'), dry('pass280')])), 1);
  check('a craft:alight on the bus at one moment', reads('skim', record([pass('pass200'), pass('pass280', {}, [row('start'), row('brush:touch', { contacts: 1, bus: ['craft:alight'] }), row('end:pass280', { contacts: 1 })])])), 1);
  check("04's stats moved (one firm alighting counted)", reads('skim', record([pass('pass200'), pass('pass280', {}, [row('start'), row('end:pass280', { contacts: 2, stats: { ...stats0, alightings: 1, firm: 1 } })])])), 1);
  check('not flying at one named moment', reads('skim', record([pass('pass200', {}, [row('start'), row('brush:held', { contacts: 1, mode: 'water' }), row('end:pass200', { contacts: 1 })]), pass('pass280')])), 1);
  check('2.7 g in a pass', reads('skim', record([pass('pass200', { peakG: 2.7 }), pass('pass280')])), 1);
  check('damage at one moment', reads('skim', record([pass('pass200'), pass('pass280', {}, [row('start'), row('end:pass280', { contacts: 1, damage: 0.2 })])])), 1);
  check('the second speed was never flown', reads('skim', record([pass('pass200')])), 1);
  check('the build says its skim is off', reads('skim', record([pass('pass200'), pass('pass280')], { skim: { skimOn: false, passes: [pass('pass200'), pass('pass280')] } })), 1);
  check('the layer as it was: no contact, keel never under 1.5 m', reads('without', record([dry('pass200'), dry('pass280')], { skim: { skimOn: false, passes: [dry('pass200'), dry('pass280')] } })), 0);
  check('the layer as it was, but her keel came to 1.2 m', reads('without', record([], { skim: { skimOn: false, passes: [dry('pass200'), dry('pass280', { low: 1.2 })] } })), 1);
  check('the layer as it was, but she touched', reads('without', record([], { skim: { skimOn: false, passes: [dry('pass200'), pass('pass280')] } })), 1);
  const crash = pass('unsafe280', {}, [row('unsafe:met', { mode: 'wreck', damage: 1, bus: ['craft:mishap'], stats: { ...stats0, mishaps: 1 } })]);
  check('a ten-degree dive ended in a mishap', reads('dive', record([pass('pass280'), crash], { ok: false, mishaps: 1 })), 0);
  check('a ten-degree dive that flew on is a failure', reads('dive', record([pass('pass280'), pass('unsafe280')])), 1);
  check('the dive was never flown', reads('dive', record([pass('pass280')])), 1);
  check("18's script threw: not a verdict (exit 6)", reads('skim', { error: 'place refused (is ?flyHarness on?)', errors: [] }), 6);
  check("18's script wrote no result: not a verdict (exit 6)", reads('skim', null), 6);
}

console.log(`\nlab-facts: ${ok} passed, ${bad} failed (${ok} of ${ok + bad} planted runs read as they should)`);
process.exit(bad ? 1 : 0);
