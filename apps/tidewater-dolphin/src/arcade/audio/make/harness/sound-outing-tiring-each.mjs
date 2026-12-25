// 06 Sound, for a TRIAL tree only: 02's whole outing by body (cur-outing.mjs, prompt 02's policy, unchanged), played by
// someone who tires in EVERY event: ten seconds into each event they stop kicking for five seconds, and then go on.
//
// Why (2026-12-25): the line "The swell is still there, if you want it." is said when the surge falls a tier inside an
// event, once in an event, and never within 25 seconds of the line before it. sound-outing-tiring.mjs tires once, in
// the FIRST event, and there the fall comes about 15 seconds after "Something is gathering out there." (the offer's
// line), so the spacing rule holds the swell line back, rightly, and no later event has a fall: in the Swim played
// through Today on 2026-12-25 it was not said. A player who tires in a later event hears it. This is that player.
// Nothing of 02's file is edited (its own policy function is called for every step; its kick is withheld for those
// five seconds of each event).
//
// To use: copy this file into tools/playtest/policies/ of a trial tree (beside cur-outing.mjs, which it imports), then
//   node tools/playtest/play.mjs tidewater-sound --policy=sound-outing-tiring-each --inject --flags=soundProbe --out=<new folder>
// The lab's verdict on such a run says nothing about the sound.
import base from './cur-outing.mjs';

export default {
  ...base,
  name: 'sound-outing-tiring-each',
  describe: 'cur-outing by a player who tires in every event: ten seconds into each event they stop kicking for five seconds (the surge falls inside the event), then go on.',
  // (the lab sends a policy to the page as its source text, so 02's function is carried inside this one)
  policy: new Function('s', 't', 'mem', 'goal', `
    const outing = ${base.policy.toString()};
    const out = outing(s, t, mem, goal);
    const C = s.arcade && s.arcade.current;
    const inEvent = !!(C && C.phase === 'event');
    if (inEvent && !mem.tireWasIn) { mem.tireN = (mem.tireN || 0) + 1; mem.tireAt = t; }
    mem.tireWasIn = inEvent;
    if (inEvent && t - mem.tireAt > 10 && t - mem.tireAt < 15 && out && out.kick) {
      const rest = Object.assign({}, out, { tag: 'tired: not kicking, inside event ' + mem.tireN });
      delete rest.kick;
      if (mem.tireSaid !== mem.tireN) { mem.tireSaid = mem.tireN; rest.note = 'stopped kicking for five seconds, ten seconds into event ' + mem.tireN + (C && C.event ? ' (' + C.event + ')' : ''); }
      return rest;
    }
    return out;
  `),
};
