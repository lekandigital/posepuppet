// Lazy movement must earn little. This player calibrates properly in the sea trial, then does half
// of everything: half-depth kicks, a half-depth squat held briefly, a slow stand. FULL assist (the
// kindest setting), so the result does not depend on strictness. Target: after the trial the surge
// never passes ripple and no leap reaches 1.5 m.
//   node tools/playtest/play.mjs tidewater --policy=verb-lazy --inject [--capture]
import { PERSONAS, policyFor, summary } from './verb-personas.mjs';
export default {
  name: 'verb-lazy',
  describe: 'Lazy: calibrates properly, then half-depth everything. Target: at most ripple, under 1.5 m.',
  seconds: 200,
  flags: 'assist=full&persona=lazy',
  state: ['verb', 'bus'],
  performer: PERSONAS.lazy.performer,
  policy: policyFor('lazy', { mode: 'leaps', leaps: 99, rest: 2, seconds: 75 }),
  score({ mem, samples }) {
    const r = summary(mem);
    const after = (mem.leaps ?? []).filter((l) => mem.trialDoneT !== undefined && l.t > mem.trialDoneT + 0.5);
    // the surge after the trial has drained away (10 s after it ends), from the game's own state
    const t0 = samples.find((x) => x.s.arcade && x.s.arcade.verb && !x.s.arcade.verb.trial && x.s.body && x.s.body.calibrated)?.t ?? 0;
    const late = samples.filter((x) => x.t > t0 + 10000 && x.s.arcade && x.s.arcade.verb);
    const tier = late.length ? Math.max(...late.map((x) => x.s.arcade.verb.tier)) : -1;
    const surge = late.length ? Math.max(...late.map((x) => x.s.arcade.verb.surge)) : -1;
    const best = after.length ? Math.max(...after.map((l) => l.m ?? 0)) : 0;
    const ok = mem.trialDoneT !== undefined && late.length > 0 && tier <= 1 && best < 1.5;
    return { ...r, 'after the trial: highest tier': tier, 'after the trial: highest surge': surge, 'after the trial: leaps (m)': after.map((l) => (l.m ?? 0).toFixed(2)).join(', ') || 'none left the water', verdict: ok ? `PASS: lazy play stays at tier ${tier} (surge ${surge}) and its best leap is ${best.toFixed(2)} m` : `FAIL: tier ${tier}, best ${best.toFixed(2)} m` };
  },
};
