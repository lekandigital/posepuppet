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
    // (The monarch's wander SETTLES on purpose: "coming down on a flower when one is near, lifting off again", five
    // seconds of every nine at rest. Written on 2026-12-09, when the flowers near it were a few; since 08's headland
    // has nineteen flowering plants there is nearly always one within its aim, and in a build with everyone it was at
    // rest for more than half of three minutes: 29 landings, "in the air only 84 s of 180" (06, 2026-12-23). That was
    // this policy's own hand, not the flight. For the monarch the measure is now: the animal the whole time, in the
    // air or at rest on what it settled on, and in the air for at least a quarter of it. The Pteranodon's is as it was.)
    const perched = Math.round(F.perched || 0), total = minutes * 60;
    if (animal === 'butterfly') {
      need((F.airSeconds || 0) + perched >= total * 0.85, `it was flying or at rest for only ${(F.airSeconds || 0) + perched} s of ${total}`);
      need((F.airSeconds || 0) >= total * 0.25, `it was in the air only ${F.airSeconds || 0} s of ${total}`);
    } else need((F.airSeconds || 0) >= total * 0.5, `it was in the air only ${F.airSeconds || 0} s of ${total}`);
    out.restSeconds = perched;
    need(asked.length === 0, `events or refusals in free flight: ${asked.join(', ')}`);
    out.airSeconds = F.airSeconds || 0;
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : `PASS: chosen by the fleet's board(id) with nothing in the way, ${F.airSeconds} s in the air${animal === 'butterfly' ? ` and ${perched} s at rest on what it settled on` : ''} over ${minutes} minutes, and nothing was asked: no cue, number, card, marker, prompt or event`;
    return out;
  },
});
export { make };
export default make('pteranodon', 3);
