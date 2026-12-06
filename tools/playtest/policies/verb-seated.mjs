// Waist-up framing (the camera sees no legs; a seated player is read the same way): the dive is a
// forward fold, the burst is sitting tall fast with both arms thrown up. The whole verb, and the
// top tier, on the player's own scale. Standard assist.
//   node tools/playtest/play.mjs tidewater --policy=verb-seated --inject [--capture]
import { PERSONAS, policyFor, summary } from './verb-personas.mjs';
export default {
  name: 'verb-seated',
  describe: 'Seated / waist-up: sea trial by fold and reach, then leaps from the top tier. Target: the top tier and a leap over 4 m.',
  seconds: 220,
  flags: 'assist=standard&persona=seated',
  state: ['verb', 'bus'],
  performer: PERSONAS.seated.performer,
  policy: policyFor('seated', { mode: 'leaps', leaps: 4, tier: 3, rest: 3, seconds: 150 }),
  score({ mem }) {
    const r = summary(mem);
    const framing = mem.cal ? mem.cal.framing : '?';
    const best = r['best leap (m)'];
    const ok = framing !== 'full' && mem.tierMax === 3 && best >= 4;
    return { ...r, framing, verdict: ok ? `PASS: framing ${framing}, top tier reached, best leap ${best.toFixed(1)} m` : `FAIL: framing ${framing}, top tier ${mem.tierMax}, best ${best.toFixed(1)} m` };
  },
};
