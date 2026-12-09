// The butterfly by a lazy body: a third of a lift of the arms. Its bursts are weak: it cannot climb as a full lift does.
import base, { policy, score } from './bird-fly.mjs';
export default {
  ...base,
  name: 'bird-butterfly-lazy',
  describe: 'The butterfly by a lazy body: a third of a lift. It sinks back to the ground.',
  seconds: 150,
  flags: 'animal=butterfly&birdDebug',
  goal: { animal: 'butterfly', persona: 'lazy', plan: 'flight' },
  policy,
  score(o) {
    const { out, fails, F, need } = score(o);
    need(F.lazyStart !== undefined || F.downEarly !== undefined || F.failed === 'never lifted off', 'the lazy flight was not flown');
    need(!(F.lazyEnd > (F.lazyStart || 0) + 1.5), `weak lifts climbed (${F.lazyStart} to ${F.lazyEnd} m above the ground)`);
    // (a lift too small to be a beat at all never lifts it off: that is the detector doing its work)
    const never = F.failed === 'never lifted off';
    if (never) fails.splice(fails.indexOf(F.failed), 1);
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : never ? 'PASS: a third of a lift is not a beat: it never left its flower' : `PASS: on a third of a lift it went from ${F.lazyStart} to ${F.lazyEnd} m above the ground: it cannot climb`;
    return out;
  },
};
