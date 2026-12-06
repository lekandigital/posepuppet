// The skill ceiling: a player with full depth, a fast clean stand with the arms thrown up and good
// timing goes for chains. Standard assist. Target: a chain of three (a run) is achievable.
//   node tools/playtest/play.mjs tidewater --policy=verb-chaser --inject [--capture]
import { PERSONAS, policyFor, summary } from './verb-personas.mjs';
export default {
  name: 'verb-chaser',
  describe: 'Chaser: sea trial, builds to surge, then chains leaps off clean entries. Target: a chain of three.',
  seconds: 220,
  flags: 'assist=standard&persona=chaser',
  state: ['verb', 'bus'],
  performer: PERSONAS.chaser.performer,
  policy: policyFor('chaser', { mode: 'leaps', leaps: 8, tier: 3, chain: true, chainKick: 3.8, seconds: 160 }),
  score({ mem }) {
    const r = summary(mem);
    const chain = r['longest chain'];
    return { ...r, verdict: chain >= 3 ? `PASS: a chain of ${chain}; best leap ${r['best leap (m)'].toFixed(1)} m` : `FAIL: longest chain ${chain}` };
  },
};
