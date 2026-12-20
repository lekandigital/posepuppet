// The butterfly by a lazy body: a third of a lift of the arms. Its bursts are weak: it cannot climb as a full lift does.
import base, { policy, score } from './bird-fly.mjs';
export default {
  ...base,
  name: 'bird-butterfly-lazy',
  describe: 'The butterfly by a lazy body: a third of a lift. Beyond what the air gives it, it hardly climbs.',
  seconds: 150,
  flags: 'animal=butterfly&birdDebug',
  goal: { animal: 'butterfly', persona: 'lazy', plan: 'flight' },
  policy,
  score(o) {
    const { out, fails, F, need } = score(o);
    need(F.lazyStart !== undefined || F.downEarly !== undefined || F.failed === 'never lifted off', 'the lazy flight was not flown');
    // What a third of a lift is worth: the height it gained in twenty seconds beyond what the air itself rose by. A full
    // lift climbs 1.4 m/s (28 m in that time); a third of one must give under a fifth of that (5 m).
    // (Until 2026-12-20 this asked for no climb at all, 1.5 m, and took no account of the air. In the still garden of
    // 12-09 it climbed 2.1 m on 28 lazy lifts and failed by 0.6 m; from the lighthouse, where the breeze rises over
    // the headland faster than a monarch sinks, it rose 20 m and so does a monarch with its wings held still.)
    const gain = F.lazyStart === undefined ? 0 : Math.round((F.lazyEnd - F.lazyStart - (F.lazyAir || 0)) * 10) / 10;
    need(!(gain > 5), `weak lifts climbed ${gain} m beyond the air's own rise in twenty seconds (${F.lazyStart} to ${F.lazyEnd} m; the air rose ${F.lazyAir || 0} m)`);
    // (a lift too small to be a beat at all never lifts it off: that is the detector doing its work)
    const never = F.failed === 'never lifted off';
    if (never) fails.splice(fails.indexOf(F.failed), 1);
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : never ? 'PASS: a third of a lift is not a beat: it never left its flower' : `PASS: on a third of a lift it went from ${F.lazyStart} to ${F.lazyEnd} m in twenty seconds while the air itself rose ${F.lazyAir || 0} m: ${gain} m of its own, where a full lift gives 28`;
    return out;
  },
};
