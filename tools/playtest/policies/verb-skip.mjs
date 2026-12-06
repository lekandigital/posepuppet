// Porpoising: at ripple or better, quick shallow dips (about 40% of the squat, one a second) skip
// the dolphin along the surface faster than it swims. Reference body, calibration skipped.
//   node tools/playtest/play.mjs tidewater --policy=verb-skip --inject [--capture]
import { PERSONAS, policyFor, summary } from './verb-personas.mjs';
export default {
  name: 'verb-skip',
  describe: 'Porpoising by a reference body: skips counted, speed against swimming at the same tier.',
  seconds: 70,
  flags: 'assist=standard&trial=skip',
  state: ['verb', 'bus'],
  performer: PERSONAS.regular.performer,
  policy: policyFor('regular', { mode: 'skip', seconds: 16, tier: 1, hz: 1.0, depth: 0.4 }),
  score({ mem }) {
    const r = summary(mem);
    const ok = (mem.hops ?? 0) >= 10 && mem.skipSpeed > mem.swimSpeed + 0.8;
    return { 'skips': mem.hops ?? 0, 'top speed skipping (m/s)': +(mem.skipSpeed ?? 0).toFixed(2), 'top speed swimming before (m/s)': +(mem.swimSpeed ?? 0).toFixed(2), 'top tier reached': r['top tier reached'], verdict: ok ? `PASS: ${mem.hops} skips; ${mem.skipSpeed.toFixed(1)} m/s against ${mem.swimSpeed.toFixed(1)} m/s swimming` : 'FAIL' };
  },
};
