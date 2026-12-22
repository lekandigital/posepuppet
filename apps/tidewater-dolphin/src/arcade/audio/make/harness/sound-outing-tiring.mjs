// 06 Sound, for a TRIAL tree only: 02's whole outing by body (cur-outing.mjs, prompt 02's policy, unchanged), played by
// someone who tires once: ten seconds into the first event they stop kicking for five seconds, and then go on.
//
// Why: one of the six narration lines ("The swell is still there, if you want it.") is said when the surge falls a tier
// INSIDE an event. In eight outings played by the lab's regular and newcomer personas over three days the surge fell
// only in the rests between events, so that line had never been said in the game. A person does tire inside an event;
// no persona of the lab's does it on purpose. This is the smallest thing that does: nothing of 02's file is edited
// (its own policy function is called for every step, and its kick is withheld for those five seconds).
//
// To use: copy this file into tools/playtest/policies/ of a trial tree (beside cur-outing.mjs, which it imports), then
//   node tools/playtest/play.mjs tidewater-sound --policy=sound-outing-tiring --inject --flags=soundProbe --out=<new folder> [--seconds=170]
// The lab's verdict on such a run says nothing about the sound (a run cut at 170 s is "not finished").
import base from './cur-outing.mjs';

export default {
  ...base,
  name: 'sound-outing-tiring',
  describe: 'cur-outing by a player who tires once: ten seconds into the first event they stop kicking for five seconds (the surge falls inside the event), then go on.',
  // (the lab sends a policy to the page as its source text, so 02's function is carried inside this one)
  policy: new Function('s', 't', 'mem', 'goal', `
    const outing = ${base.policy.toString()};
    const out = outing(s, t, mem, goal);
    const C = s.arcade && s.arcade.current;
    if (C && C.phase === 'event' && mem.tiredAt === undefined) mem.tiredAt = t;
    if (mem.tiredAt !== undefined && t - mem.tiredAt > 10 && t - mem.tiredAt < 15 && out && out.kick) {
      const rest = Object.assign({}, out, { tag: 'tired: not kicking, inside the event' });
      delete rest.kick;
      if (!mem.tiredSaid) { mem.tiredSaid = true; rest.note = 'stopped kicking for five seconds, ten seconds into ' + (C && C.event ? C.event : 'the event'); }
      return rest;
    }
    return out;
  `),
};
