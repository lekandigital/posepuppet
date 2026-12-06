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

done();
