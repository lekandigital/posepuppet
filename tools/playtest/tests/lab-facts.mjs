#!/usr/bin/env node
// Planted cases for the lab's own readings of a run (lib/facts.mjs). Each case here is a mistake the lab has made
// once, or a fault it must not let through: a made-up run goes in, and the requirement must come out met or not met.
// No browser, no game, no files written.
//
//   node tools/playtest/tests/lab-facts.mjs        exit 0 when every case reads as it should, 1 otherwise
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

console.log(`\n${ok} of ${ok + bad} read as they should`);
process.exit(bad ? 1 : 0);
