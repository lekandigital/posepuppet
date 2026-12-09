// The short smoke scenario that tools/arcade/check.sh --play runs: is the game alive by body?
import { score } from './_lib.mjs';
export default {
  name: 'smoke', title: 'Smoke',
  asks: 'The game loads, takes the standing start, and a Regular player swims the tour by body (a minute).',
  steps: [{ id: 'tour', policy: 'tw-tour', persona: 'regular', seconds: 300 }],
  columns: [{ title: 'Goals', value: (run) => score(run, 'goals reached') }, { title: 'To "upright" s', value: (run) => (run.analysis.notes[0] ? run.analysis.notes[0].tS : null) }],
  checks: ({ byId }) => [{ ok: byId.tour.run ? byId.tour.passed === true : null, text: 'the tour is swum by body: the wreck, the temple, a breach, the dock' }],
};
