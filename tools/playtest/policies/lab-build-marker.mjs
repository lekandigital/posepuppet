// lab-build-marker — which build did the page really run? (09 Playtest Lab, 2026-12-20)
// For tests/lab-served-build.sh: a scratch copy of the game gets one line added to its compiled entry
// (src/main.ts sets window.__LAB_BUILD_MARKER to a random number made for that one test: a number and
// nothing else, no machine, no user, no path). This policy plays nothing: it reads that marker from
// the running page for a few seconds and passes only if it is the number that was meant (LAB_MARKER).
// A page with no marker is the unchanged game, which is the right answer when LAB_MARKER is "none".
const want = process.env.LAB_MARKER ?? 'none';
export default {
  name: 'lab-build-marker',
  describe: `Read the build marker compiled into the running page (expected: ${want}).`,
  seconds: 8,
  goal: { want },
  policy: function (s, t, mem) { mem.marker = window.__LAB_BUILD_MARKER === undefined ? 'none' : String(window.__LAB_BUILD_MARKER); return t > 3 ? { tag: 'read', done: true, note: `the page's marker: ${mem.marker}` } : { tag: 'reading' }; },
  score({ mem, goal }) { return { 'marker in the running page': mem.marker ?? 'not read', expected: goal.want, verdict: mem.marker === goal.want ? 'PASS: the page ran the build that was meant' : `FAIL: the page ran "${mem.marker}", not "${goal.want}"` }; },
};
