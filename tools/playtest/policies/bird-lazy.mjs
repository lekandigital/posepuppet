// A lazy flier cannot hold height. The Pteranodon vaulted off its ledge and then beaten with a third of a beat for 45 s:
// it must come down, where full beats (bird-fly) climb.
//   node tools/playtest/play.mjs tidewater --policy=bird-lazy --inject
import base, { policy, score } from './bird-fly.mjs';
export default {
  ...base,
  name: 'bird-lazy',
  describe: 'The Pteranodon by a lazy body: a third of a beat. It cannot hold its height.',
  seconds: 200,
  goal: { animal: 'pteranodon', persona: 'lazy', plan: 'flight' },
  policy,
  score(o) {
    const { out, fails, F, n, need } = score(o);
    need(F.vaultBy === 'legs', 'no vault');
    need(F.lazyStart !== undefined && F.lazyEnd < F.lazyStart - 8, `a third of a beat held its height (${F.lazyStart} to ${F.lazyEnd} m in ${Math.round(F.lazyT || 0)} s)`);
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : `PASS: beating a third of a beat (${n('flap')} beats counted) it came down from ${Math.round(F.lazyStart)} to ${Math.round(F.lazyEnd)} m in ${Math.round(F.lazyT)} s: lazy movement is worth little`;
    return out;
  },
};
