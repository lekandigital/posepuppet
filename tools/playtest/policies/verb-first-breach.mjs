// A new player's first minute and a half: the standing start, the sea trial by following the game's
// cues, and the first breach (the trial's second stand). Persona: Newcomer (shallow kicks at 60% of
// the reference, a slow uneven cadence, shallow slow squats, starts leaning, hesitates). Full assist,
// which is what a new player has.
//   node tools/playtest/play.mjs tidewater --policy=verb-first-breach --inject [--capture]
import { PERSONAS, policyFor, summary } from './verb-personas.mjs';
export default {
  name: 'verb-first-breach',
  describe: 'Newcomer from a fresh profile: standing start, sea trial by following the cues, first breach. Target: a breach within 90 s of the standing start.',
  seconds: 150,
  flags: 'assist=full&persona=newcomer',
  state: ['verb', 'bus'],
  performer: PERSONAS.newcomer.performer,
  policy: policyFor('newcomer', { mode: 'leaps', leaps: 3, rest: 3, seconds: 70 }),
  score({ mem }) {
    const r = summary(mem);
    const first = mem.firstBreachT;
    const steps = (mem.trialSteps ?? []).length;
    const ok = first !== undefined && first <= 90 && mem.trialDoneT !== undefined;
    return { ...r, verdict: ok ? `PASS: first breach ${first} s after the standing start, sea trial finished (${steps} steps)` : `FAIL: first breach ${first ?? 'never'}, trial ${mem.trialDoneT !== undefined ? 'finished' : 'not finished'}` };
  },
};
