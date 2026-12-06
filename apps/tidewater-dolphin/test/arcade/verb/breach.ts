// The Breach side game's state machine (src/arcade/play/Breach.ts) — 01 The Verb's area.
//   npx tsx test/arcade/verb/breach.ts
import { ok, done } from '../_t';
import { Breach } from '../../../src/arcade/play/Breach';

{
  let best = 0;
  const b = new Breach(0, (h) => { const isBest = h > best; if (isBest) best = h; return isBest; });
  ok('idle until started', !b.active);
  b.start();
  let st = b.state();
  const base = { phase: 'swim' as const, y: -2, waterline: 0, speed: 3, depth: 2, kickRate: 1.2, kicks: 0, floor: 9 };
  for (let i = 0; i < 60 * 9; i++) st = b.update(1 / 60, base);
  ok('ten seconds to find a rhythm', st.phase === 'rhythm' && st.left < 1.2);
  for (let i = 0; i < 90; i++) st = b.update(1 / 60, base);
  ok('then the sprint, with a cue that asks for depth first', st.phase === 'sprint' && /dive/i.test(st.cue), st.cue);
  st = b.update(1 / 60, { ...base, depth: 5, y: -5, speed: 7 });
  ok('at speed and depth the cue says climb', /climb/i.test(st.cue), st.cue);
  for (const y of [0.4, 1.3, 2.2, 2.7, 2.4, 1.2, 0.3]) st = b.update(1 / 60, { ...base, phase: 'air', y, speed: 8 });
  ok('in the air the height is the rise above the waterline', st.phase === 'air' && Math.abs(st.height - 2.7) < 1e-9);
  st = b.update(1 / 60, { ...base, y: -0.5 });
  ok('landing scores the peak, in metres', st.phase === 'result' && st.result === 2.7 && st.isBest && best === 2.7, st);
  for (let i = 0; i < 120; i++) st = b.update(1 / 60, { ...base, kicks: 1 });
  ok('one kick does not restart', st.phase === 'result');
  st = b.update(1 / 60, { ...base, kicks: 2 });
  ok('two kicks start the next round, no button', st.phase === 'rhythm');
  for (let i = 0; i < 60 * 27; i++) st = b.update(1 / 60, base);
  ok('a sprint that never leaves the water scores no jump, and says how', st.phase === 'result' && st.result === 0 && /dive first/i.test(st.cue), st.cue);
}

{
  const b = new Breach(0, () => false);
  b.start();
  const shallow = { phase: 'swim' as const, y: -1, waterline: 0, speed: 3, depth: 1, kickRate: 1.2, kicks: 0, floor: 2.2 };
  let st = b.state();
  for (let i = 0; i < 60 * 14; i++) st = b.update(1 / 60, shallow);
  ok('in shallow water the game waits and says where to go, instead of starting a sprint that cannot work', st.phase === 'rhythm' && st.shallow && /deep-water/i.test(st.cue), st.cue);
  st = b.update(1 / 60, { ...shallow, floor: 8 });
  ok('reaching deep water starts the sprint at once', st.phase === 'sprint' && !st.shallow);
}


// ---- with the verb: the same game, played by squat and stand, and a clean entry keeps the round open
{
  let best = 0;
  const b = new Breach(0, (h) => { const isBest = h > best; if (isBest) best = h; return isBest; });
  const verb = { tier: 2, coil: 0, diving: false, leaps: 0, last: null as null | { metres: number; clean: boolean; burst: boolean }, chainLeft: 0, fold: false };
  const base = { phase: 'swim' as const, y: -2, waterline: 0, speed: 3, depth: 2, kickRate: 1.2, kicks: 0, floor: 9 };
  const step = (o: Record<string, unknown> = {}, n = 1) => { let st = b.state(); for (let i = 0; i < n; i++) st = b.update(1 / 60, { ...base, ...o, verb: { ...verb } }); return st; };
  b.start();
  let st = step({}, 60 * 10 + 2);
  ok('with the verb the sprint asks for the squat and the stand', st.phase === 'sprint' && /squat/i.test(st.cue) && /stand up/i.test(st.cue), st.cue);
  verb.diving = true; verb.coil = 0.5;
  ok('while the coil winds it says hold', /hold/i.test(step().cue));
  verb.coil = 1;
  ok('when the coil is full it says stand up fast', /stand up, fast/i.test(step().cue), step().cue);
  verb.diving = false;
  st = step({ phase: 'air', y: 3.4 }, 30);
  ok('in the air it asks for tall and still', st.phase === 'air' && /tall and still/i.test(st.cue));
  // a clean entry from a burst, with the chain window open: the round goes on
  verb.leaps = 1; verb.last = { metres: 3.5, clean: true, burst: true }; verb.chainLeft = 8;
  st = step({ y: -0.6 });
  ok('a clean entry from a burst keeps the round open for the chain window', st.phase === 'sprint' && st.chain === 1 && st.air === 3.5 && Math.abs(st.left - 8) < 0.1 && /again/i.test(st.cue), st);
  step({ phase: 'air', y: 3 }, 20);
  verb.leaps = 2; verb.last = { metres: 3.0, clean: true, burst: true }; verb.chainLeft = 8;
  st = step({ y: -0.6 });
  ok('a second leap adds to the chain', st.phase === 'sprint' && st.chain === 2 && st.air === 6.5, st);
  step({ phase: 'air', y: 2.6 }, 20);
  verb.leaps = 3; verb.last = { metres: 2.5, clean: true, burst: true }; verb.chainLeft = 8;
  st = step({ y: -0.6 });
  ok('a run of three ends the round: the number is the metres of air in the chain', st.phase === 'result' && st.result === 9 && st.chain === 3 && st.isBest && best === 9, st);
  // next round: a flat entry ends it at once
  st = step({ kicks: 2 }, 120);
  ok('two kicks start the next round', st.phase === 'rhythm' && st.chain === 0 && st.air === 0);
  step({}, 60 * 10 + 2);
  step({ phase: 'air', y: 4.2 }, 20);
  verb.leaps = 4; verb.last = { metres: 4.4, clean: false, burst: true }; verb.chainLeft = 0;
  st = step({ y: -0.6 });
  ok('a flat entry ends the round with that leap: a single leap is its own height, as it always was', st.phase === 'result' && st.result === 4.4 && st.chain === 1, st);
  // the old way (no burst) is one leap and the result
  step({ kicks: 4 }, 120);
  step({}, 60 * 10 + 2);
  step({ phase: 'air', y: 2.2 }, 20);
  verb.leaps = 5; verb.last = { metres: 2.3, clean: true, burst: false }; verb.chainLeft = 8;
  st = step({ y: -0.6 });
  ok('a leap made the old way (no burst) ends the round, clean or not', st.phase === 'result' && st.result === 2.3, st);
  // the chain window running out ends the round with what was made
  step({ kicks: 6 }, 120);
  step({}, 60 * 10 + 2);
  step({ phase: 'air', y: 3 }, 20);
  verb.leaps = 6; verb.last = { metres: 3.1, clean: true, burst: true }; verb.chainLeft = 2;
  step({ y: -0.6 });
  st = step({}, 60 * 2 + 5);
  ok('the window running out ends the round with the air already made', st.phase === 'result' && st.result === 3.1, st);
  // an event runs rounds back to back
  b.stop(); b.auto = true; b.start();
  step({}, 60 * 10 + 2); step({ phase: 'air', y: 3 }, 20);
  verb.leaps = 7; verb.last = { metres: 3.2, clean: false, burst: true };
  step({ y: -0.6 });
  st = step({}, 60 * 4);
  ok('run by an event, the next round starts by itself, and the best of the event is kept', st.phase === 'rhythm' && b.sessionBest === 3.2, { phase: st.phase, best: b.sessionBest });
  const fold = new Breach(0, () => false); fold.start();
  let fs = fold.state();
  for (let i = 0; i < 60 * 10 + 2; i++) fs = fold.update(1 / 60, { ...base, verb: { ...verb, fold: true } });
  ok('waist-up and seated players are asked to fold and to sit tall', /fold forward/i.test(fs.cue) && /sit tall/i.test(fs.cue), fs.cue);
}
done();
