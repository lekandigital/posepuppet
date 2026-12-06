// The reference player through the sea trial and four leaps at swell or better, with rests.
// Standard assist. Shows the standard cycle and its timings.
//   node tools/playtest/play.mjs tidewater --policy=verb-regular --inject [--capture]
import { PERSONAS, policyFor, summary } from './verb-personas.mjs';
export default {
  name: 'verb-regular',
  describe: 'Regular: sea trial, then four leaps from swell or better with a rest between. Cue, burst and surface timings; heights; entries.',
  seconds: 200,
  flags: 'assist=standard&persona=regular',
  state: ['verb', 'bus'],
  performer: PERSONAS.regular.performer,
  policy: policyFor('regular', { mode: 'leaps', leaps: 5, tier: 2, rest: 3, seconds: 140 }),
  score({ mem }) {
    const r = summary(mem);
    const L = (mem.leaps ?? []).filter((l) => mem.trialDoneT !== undefined && l.t > mem.trialDoneT);
    const cue = (mem.cueLat ?? []).every((x) => x <= 150);
    const rise = (mem.rise ?? []).filter((x) => x >= 800 && x <= 1400).length;
    const ok = L.length >= 4 && L.every((l) => l.m >= 2.5 && l.entry === 'clean') && cue && rise >= (mem.rise ?? []).length - 1;
    return { ...r, verdict: ok ? `PASS: ${L.length} clean leaps of ${Math.min(...L.map((l) => l.m)).toFixed(1)} to ${Math.max(...L.map((l) => l.m)).toFixed(1)} m after the trial; every cue within 150 ms; stand to surface 0.8 to 1.4 s` : 'FAIL' };
  },
};
