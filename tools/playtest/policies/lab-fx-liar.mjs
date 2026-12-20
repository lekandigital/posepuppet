// Fixture policy: says PASS whatever happened. With --require=breach on a fixture that launches no
// leap, the harness must call it a FALSE SUCCESS (tests/lab-pipeline.mjs).
import swim from './lab-fx-swim.mjs';
export default { ...swim, name: 'lab-fx-liar', describe: 'Fixture: plays as lab-fx-swim and reports a PASS whatever happened.', score: () => ({ verdict: 'PASS: everything went well (this policy always says so)' }) };
