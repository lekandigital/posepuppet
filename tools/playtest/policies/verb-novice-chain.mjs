// Can a novice chain? The Newcomer body tries: after each clean entry it kicks for a few seconds and
// squats again, inside the chain window, as the Chaser does. Target: rare. A chain link has to be a
// real leap (1.2 m or more), which needs the surge rebuilt between leaps; shallow, uneven kicks do
// not rebuild it in time. Standard assist (full assist widens the window; this is the fair test).
//   node tools/playtest/play.mjs tidewater --policy=verb-novice-chain --inject [--capture]
import { PERSONAS, policyFor, summary } from './verb-personas.mjs';
export default {
  name: 'verb-novice-chain',
  describe: 'Newcomer trying to chain like the Chaser. Target: a chain of three is rare (not reached here).',
  seconds: 200,
  flags: 'assist=standard&persona=newcomer',
  state: ['verb', 'bus'],
  performer: PERSONAS.newcomer.performer,
  policy: policyFor('newcomer', { mode: 'leaps', leaps: 9, chain: true, chainKick: 4.4, seconds: 130 }),
  score({ mem }) {
    const r = summary(mem);
    const chain = r['longest chain'];
    const L = mem.leaps ?? [];
    return { ...r, verdict: L.length >= 5 && chain < 3 ? `PASS: ${L.length} leaps and the longest chain was ${chain}` : `FAIL: ${L.length} leaps, longest chain ${chain}` };
  },
};
