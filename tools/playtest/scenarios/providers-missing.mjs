// A required provider deliberately left out (09 Playtest Lab, 2026-12-25; P08).
//
// This scenario is played against a DISPOSABLE FIXTURE, never against a candidate: a copy of the game tree made by
// tools/playtest/tests/make-missing-provider.sh with one owner's module file left out, so that the owner's system is
// never installed. The lab's `providers` part must then FAIL on it. It is a control: it shows that the gate can fail,
// and is never a pass of anything.
//
//   tools/playtest/tests/make-missing-provider.sh <game tree> <new folder> [<module path under apps/tidewater-dolphin>]
//   <frozen harness>/tools/playtest/box.sh scenario providers-missing --from=<that new folder> --name=<a new name>
//
// The same part against the unchanged tree is step `frame-providers` of scenarios/acceptance.mjs, and against a
// production-shaped build its step `production`.
export default {
  name: 'providers-missing', title: 'A required provider left out of a disposable copy: the providers gate must fail',
  asks: 'With one owner\'s module file left out of a copy of the game, does the lab\'s providers part say that a required provider is missing?',
  steps: ({ flags, world }) => [
    { id: 'control-missing', script: 'policies/lab-frame.mjs', says: 'real presses and keys in the frame', args: ({ dir, url }) => ['providers', dir, url, '--need=body,session,craft,fleet,ui,verb,current,outing,flight,fly,row,bird,bay,deep,ruins,passage,breach,audio', ...(flags ? [`--flags=${flags}`] : []), ...(world ? [`--expect-world=${world}`] : [])],
      control: { expect: 'fail', says: 'a copy of the game with one required provider\'s module left out' } },
    // (the same copy BUILT as it would be shipped and served as plain files: P08 asks for the failure on a
    // production-shaped build. Either the build refuses, or the built game is played and says what it lacks: the record
    // says which. Added 2026-12-25: the first table of this scenario was of the dev server only.)
    { id: 'control-missing-built', script: 'production.mjs', says: 'built and served as plain files', args: ({ dir }) => [dir, 'providers', '--need=body,session,craft,fleet,ui,verb,current,outing,flight,fly,row,bird,bay,deep,ruins,passage,breach,audio', ...(flags ? [`--flags=${flags}`] : []), ...(world ? [`--expect-world=${world}`] : [])],
      control: { expect: 'fail', says: 'the same copy built and served as plain files' } },
  ],
  columns: [{ title: 'What it said', value: (run) => (run ? String(run.verdict ?? run.outcome ?? '').slice(0, 160) : null) },
    { title: 'What was missing', value: (run) => (run && Array.isArray(run.checks) ? run.checks.filter((c) => c.judged && c.ok === false).map((c) => c.text).join(' · ').slice(0, 260) : null) }],
  notes: ['Which module was left out is in the fixture\'s own `.fixture.txt` and in the tree label of this table. The fixture is a copy made for this; the tree it was copied from is not written to.'],
};
