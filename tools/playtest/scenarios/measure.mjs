// A performance measurement: the Mac, alone, uncaptured. Each step takes the measurement lock: it
// waits until no other game run and no transfer is going on, and holds new ones back while it runs.
// On any other machine it refuses: a frame rate measured on the box is never the game's.
import { score } from './_lib.mjs';
export default {
  name: 'measure', title: 'Measure (the Mac, alone, uncaptured)',
  asks: 'Frame pacing along the tour and through three rounds of Breach, measured on the Mac with the machine to itself. The only scenario whose frame rates may be quoted as the game\'s.',
  steps: ({ where }) => {
    const skip = where === 'mac' ? undefined : `this is ${where}: performance is measured on the Mac only (box first does not apply to frame rate)`;
    return [
      { id: 'tour', policy: 'tw-tour', persona: 'regular', seconds: 300, options: ['--measure'], skip },
      { id: 'breach', policy: 'tw-breach', persona: 'regular', seconds: 170, options: ['--measure'], skip },
    ];
  },
  columns: [
    { title: 'Mean fps', value: (run) => run.analysis.frame && run.analysis.frame.fps },
    { title: 'p50 ms', value: (run) => run.analysis.frame && run.analysis.frame.p50ms },
    { title: 'p95 ms', value: (run) => run.analysis.frame && run.analysis.frame.p95ms },
    { title: 'p99 ms', value: (run) => run.analysis.frame && run.analysis.frame.p99ms },
    { title: 'Over 33 ms', value: (run) => run.analysis.frame && `${run.analysis.frame.over33} %` },
    { title: 'Under pressure', value: (run) => (run.pressure && run.pressure.length ? run.pressure.join(', ') : 'no') },
    { title: 'What the policy counted', value: (run) => score(run, 'goals reached') ?? score(run, 'jump heights (m)') },
  ],
  checks: ({ runs }) => {
    const got = runs.filter((x) => x.run);
    if (!got.length) return [{ ok: null, text: 'not measured here: run it on the Mac (node tools/playtest/scenario.mjs measure, with the dev server up and nothing else playing)' }];
    return [
      { ok: got.every((x) => x.run.measurement === true && !(x.run.pressure ?? []).length), text: 'every step was a measurement taken with the machine quiet (no pressure flag)' },
      { ok: got.every((x) => x.run.analysis.frame && x.run.analysis.frame.p95ms <= 18.5), text: `95 % of frames inside 18.5 ms (sixty a second with a little slack): ${got.map((x) => `${x.id} ${x.run.analysis.frame ? x.run.analysis.frame.p95ms : '?'} ms`).join(', ')}` },
    ];
  },
  notes: ['Final performance evidence is First Light\'s to take, on the merged build. This scenario is how.'],
};
