// sorting.mjs — where a step of a scenario's table belongs in the split table (09 Playtest Lab, 2026-12-25).
// Read by split.mjs; held by tests/lab-split.mjs. The rules, and nothing else decides:
//   passed    its class is `pass`
//   failed    `fail`; a harness that broke; a step's own check that did not hold; a control that did not behave
//   skipped   it was played and declined to judge: the policy's own SKIP, or a check that could not be made on the
//             machine (`inconclusive`). NEVER a pass
//   blocked   it could not be played: not the meant build or a machine limit (`environment`), or a feature or policy
//             that is not in the build (`unavailable` without a SKIP of the policy's own). NEVER a pass
//   unrun     it was never started
//   control   a step that is there to show a gate can fail, and behaved as one: counted nowhere
export function sort(step) {
  const cls = step.class;
  if (cls === 'control') return 'control';
  if (cls === 'control-unexpected') return 'failed';
  if (step.state === 'not run') return cls === 'unavailable' ? 'blocked' : 'unrun';
  if (step.state === 'failed to run') return cls === 'environment' ? 'blocked' : 'failed';
  if (step.expect && step.expect.ok === false) return 'failed';
  if (cls === 'pass') return 'passed';
  if (cls === 'fail' || cls === 'harness') return 'failed';
  // (a policy that was played and said SKIP declined to judge: skipped. A feature or policy that is not there, or a
  // machine that could not play: blocked)
  if (cls === 'unavailable') return /^SKIP/.test(String(step.verdict ?? step.why ?? '')) ? 'skipped' : 'blocked';
  if (cls === 'environment') return 'blocked';
  if (cls === 'inconclusive') return 'skipped';
  return 'skipped'; // an unknown class is never promoted to a pass, whatever its verdict's first word
}
