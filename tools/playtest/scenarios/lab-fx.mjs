// The fixture's scenario (tests/lab-pipeline.mjs): four steps on the lab's stand-in game, one of
// each kind a table must tell apart: a pass the game's bus bears out, a PASS the bus does not bear
// out (a false success: a failure), a policy that is not in this tree, and a run with no verdict.
import { score } from './_lib.mjs';
export default {
  name: 'lab-fx', title: 'Fixture', game: 'fixture',
  asks: 'Does a table tell a pass from a false success, from a policy that is not here, from a run with no verdict?',
  steps: [
    { id: 'swim', policy: 'lab-fx-swim', inject: false, requires: ['breach'] },
    { id: 'liar', policy: 'lab-fx-liar', inject: false, flags: 'fault=no-air', requires: ['breach'] },
    { id: 'missing', policy: 'lab-fx-not-landed', inject: false },
    { id: 'mute', policy: 'lab-fx-mute', inject: false },
  ],
  columns: [{ title: 'Leaps', value: (run) => score(run, 'leaps') }],
  checks: ({ byId }) => [{ ok: byId.swim.run ? byId.swim.passed === true : null, text: 'the fixture is swum and a leap is counted' }],
};
