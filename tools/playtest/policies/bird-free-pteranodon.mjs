// Free flight: on a profile that is saving and whose log is at chapter one (?journey), the player chooses the Pteranodon
// the way a menu will (the fleet's board(id): no gate), and flies for some minutes with no aim. Checked: it could be chosen;
// nothing was locked; nothing was asked in the air (no cue, number, card, marker, prompt or event); the session's own counters
// went on quietly. (On game/05-bird alone the chapters do not exist yet: the run that matters is in a trial merge with
// game/02-current: FLY_BOX_TREE=trial. See docs/arcade/05-bird.md.)
//   node tools/playtest/play.mjs tidewater --policy=bird-free-pteranodon --inject [--flags=birdFreeMinutes=10]
import base, { policy, score } from './bird-fly.mjs';
const make = (animal, minutes) => ({
  ...base,
  name: `bird-free-${animal}`,
  describe: `Free flight as the ${animal} on a saving profile at chapter one: chosen as a menu will choose it, flown for ${minutes} minutes with no aim; nothing locked, nothing asked.`,
  seconds: minutes * 60 + 120,
  flags: 'journey&birdDebug',
  state: ['bird', 'bus', 'birdEvent', 'session'],
  goal: { animal, persona: 'regular', plan: 'free', choose: 'menu', minutes },
  policy,
  score(o) {
    const { out, fails, F, ev, need } = score(o);
    const asked = Object.keys(ev).filter((k) => /^event:|^craft:refuse/.test(k));
    need(F.boarded === true, `the fleet's board('${animal}') did not take it (${F.boarded})`);
    need((F.airSeconds || 0) >= minutes * 60 * 0.5, `it was in the air only ${F.airSeconds || 0} s of ${minutes * 60}`);
    need(asked.length === 0, `events or refusals in free flight: ${asked.join(', ')}`);
    out.airSeconds = F.airSeconds || 0;
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : `PASS: chosen by the fleet's board(id) with nothing in the way, ${F.airSeconds} s in the air over ${minutes} minutes, and nothing was asked: no cue, number, card, marker, prompt or event`;
    return out;
  },
});
export { make };
export default make('pteranodon', 3);
