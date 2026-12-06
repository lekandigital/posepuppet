// The flat entry: a player who crouches again while the dolphin is still in the air. Reference
// body, calibration skipped, standard assist. Used to look at the belly flop and its splash, and to
// check that it costs the chain and the surge and nothing else.
//   node tools/playtest/play.mjs tidewater --policy=verb-flat --inject [--capture]
import { PERSONAS, policyFor, summary } from './verb-personas.mjs';
export default {
  name: 'verb-flat',
  describe: 'Two leaps from swell by a player who crouches in the air: flat entries.',
  seconds: 110,
  flags: 'assist=standard&trial=skip',
  state: ['verb', 'bus'],
  performer: PERSONAS.regular.performer,
  policy: policyFor('regular', { mode: 'leaps', leaps: 2, tier: 2, rest: 3, sloppy: true, seconds: 90 }),
  score({ mem }) {
    const r = summary(mem);
    const L = mem.leaps ?? [];
    const ok = L.length >= 2 && L.every((l) => l.entry === 'flat');
    return { ...r, verdict: ok ? `PASS: ${L.length} flat entries (${L.map((l) => l.m.toFixed(1)).join(', ')} m)` : 'FAIL' };
  },
};
