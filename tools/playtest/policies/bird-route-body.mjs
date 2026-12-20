// The monarch's route by BODY (a synthetic body's landmarks through the real body-input chain; no keys): at rest where
// it lives (the lighthouse's rail), one lift of the arms and away, down to the nearest flowers, onto one, off again,
// home to the rail, leave by both arms. The same route bird-route.mjs flies by keys and by Mouse Aim; the flight is
// written down frame by frame (player.json: mem.trace) so the three can be laid side by side.
//   node tools/playtest/play.mjs tidewater --policy=bird-route-body --inject --out=<a new folder>
import base, { policy, score } from './bird-fly.mjs';
const make = (persona, extra = {}) => ({
  ...base,
  name: `bird-route-body${persona === 'regular' ? '' : '-' + persona}`,
  describe: `The monarch's route by a ${persona === 'seated' ? 'seated body (waist-up framing)' : 'standing body'}: off the lighthouse's rail with one lift of the arms, down to the nearest flowers, onto one, off again, home to the rail, leave by both arms.`,
  seconds: 720,
  flags: 'animal=butterfly&birdDebug',
  goal: { animal: 'butterfly', persona, plan: 'route' },
  policy,
  ...extra,
  score(o) {
    const { out, fails, F, n, has, need } = score(o);
    need(F.restOn === 'lighthouse', `it did not begin on the lighthouse (${F.restOn})`);
    need(has('bird:takeoff', (e) => e.from === 'lighthouse'), 'one lift of the arms did not take it off the rail');
    need(F.backDown === undefined && F.awayOut > 0.8, `after that one lift, arms at the sides, it was not away (back down on: ${F.backDown}; out ${F.awayOut} m)`);
    need(F.awayLow === undefined || F.awayLow > -0.6, `it dropped off the rail (${F.awayLow} m)`);
    need(n('flap') >= 10, `the body's lifts were not counted (${n('flap')})`);
    need(F.landedOn && F.landedOn.on === 'flower' && F.landedOn.off < 1.5, `it did not settle on the flowers it flew down to (${JSON.stringify(F.landedOn)}${F.flowerMissed ? '; never reached' : ''})`);
    need(has('bird:takeoff', (e) => e.from === 'flower'), 'it did not fly again from the flower');
    need(F.homeOn === 'lighthouse', `it did not come home to the rail (${F.homeOn}${F.homeMissed ? '; never reached' : ''})`);
    need(F.left !== undefined, 'could not leave it by body');
    out.trace = o.mem.trace ? o.mem.trace.rows.length : 0;
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : `PASS: off the rail by one lift (${F.awayOut} m out two seconds on, ${F.awayY} m ${F.awayY < 0 ? 'below' : 'above'} the rail), down to a ${F.landedOn.plant} in ${F.landedOn.after} s, off again, home to the rail in ${F.homeAfter} s, left by both arms; ${n('flap')} lifts counted`;
    return out;
  },
});
export { make };
export default make('regular');
