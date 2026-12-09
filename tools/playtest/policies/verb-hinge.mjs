// A standing player whose squat tips the trunk forward 25 degrees, as most people's does. The
// forward lean is part of the squat: it must not also be read as "nose down", or the dolphin
// dives far past the six metres a squat is worth and the leap comes late. Standard assist.
//   node tools/playtest/play.mjs tidewater --policy=verb-hinge --inject [--capture]
import { PERSONAS, policyFor, summary } from './verb-personas.mjs';
export default {
  name: 'verb-hinge',
  describe: 'A squat with the trunk tipped forward: sea trial, then four leaps. Target: leaps as high as an upright squat\'s, and stand to surface within 1.4 s.',
  seconds: 200,
  flags: 'assist=standard&persona=hinge',
  state: ['verb', 'bus'],
  performer: PERSONAS.hinge.performer,
  policy: policyFor('hinge', { mode: 'leaps', leaps: 5, tier: 2, rest: 3, seconds: 140 }),
  score({ mem }) {
    const r = summary(mem);
    const L = (mem.leaps ?? []).filter((l) => mem.trialDoneT !== undefined && l.t > mem.trialDoneT);
    const rise = mem.rise ?? [];
    const ok = L.length >= 4 && L.every((l) => l.m >= 2.5 && l.entry === 'clean') && rise.every((x) => x <= 1400);
    return { ...r, verdict: ok ? `PASS: ${L.length} clean leaps of ${Math.min(...L.map((l) => l.m)).toFixed(1)} to ${Math.max(...L.map((l) => l.m)).toFixed(1)} m after the trial; stand to surface ${Math.min(...rise)} to ${Math.max(...rise)} ms` : `FAIL: ${L.length} leaps (${L.map((l) => `${(l.m || 0).toFixed(1)} ${l.entry}`).join(', ')}); stand to surface ${rise.join(', ')} ms` };
  },
};
