// Make a rival: swim one timed passage (the colonnade run: the wreck to the drowned temple) as a
// synthetic player of a given strength, through the real input chain, and keep the run the game
// recorded. cur-rivals-export.mjs turns several of these runs into src/arcade/progress/rivals.data.ts.
// (09 Playtest Lab owns the making of rivals from its personas; this is what 02 uses until they arrive.)
//   --flags=persona=newcomer|regular|chaser   and  --flags=…&noCurrent  (no outing in the way)
export default {
  name: 'cur-rival',
  describe: 'Swim the colonnade run (wreck to temple) as one persona and keep the recorded run, for a rival ghost.',
  seconds: 150,
  flags: 'noCurrent',
  state: ['passage', 'clock'],
  goal: { from: { x: 56, z: 114, depth: 9 }, to: { x: 4.5, z: 156, depth: 14 }, passage: 'wreck-temple' },
  policy: function (s, t, mem, goal) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const A = s.arcade;
    if (!A) return { tag: 'no arcade layer', done: true };
    if (s.body && s.body.source !== 'none' && !s.body.calibrated) return { tag: 'standing start' };
    if (mem.stage === undefined) { mem.stage = 'to-start'; mem.persona = new URLSearchParams(location.search).get('persona') || 'regular'; mem.t0 = t; }
    const P = { newcomer: { hz: 0.95, amp: 0.16 }, easy: { hz: 1.05, amp: 0.2 }, regular: { hz: 1.2, amp: 0.25 }, keen: { hz: 1.35, amp: 0.28 }, chaser: { hz: 1.5, amp: 0.3 } }[mem.persona] || { hz: 1.2, amp: 0.25 };
    const steer = (x, z, wantDepth) => {
      let e = Math.atan2(x - s.x, z - s.z) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
      const depth = -s.y;
      let wantPitch = clamp((wantDepth - depth) * 0.2, -0.6, 0.6);
      if (s.depthHere != null && s.depthHere - depth < 1.6 && wantPitch > 0) wantPitch = -0.1;
      return { leanX: clamp((s.steer ?? 1) * e * 20, -12, 12), leanY: clamp((wantPitch - s.pitch) * 25, -8, 10) };
    };
    const tgt = mem.stage === 'to-start' ? goal.from : goal.to;
    const d = Math.hypot(tgt.x - s.x, tgt.z - s.z);
    if (mem.stage === 'to-start' && d < 7 && Math.abs(-s.y - tgt.depth) < 5) { mem.stage = 'run'; mem.t1 = t; return { tag: 'at the wreck', note: `reached the wreck after ${(t - mem.t0).toFixed(1)} s; setting off for the temple` }; }
    if (mem.stage === 'run' && !A.passage && mem.started) {
      // the passage ended: take the run the game kept
      const rec = window.__ARCADE.progress.data.records.passages['swim:' + goal.passage];
      // (from 2026-12-24 a record says which course and which body it was made over and in: progress/course.ts)
      const keys = Object.keys(window.__ARCADE.progress.data.records.passages);
      mem.result = rec ? { seconds: rec.bestS, path: rec.ghost, persona: mem.persona, date: ((window.__ARCADE.state(['clock']).clock) || {}).date || '', course: rec.course || null, body: rec.body || null, records: keys } : null;
      mem.stage = 'done';
      return { tag: 'done', done: true, note: rec ? `the colonnade run in ${rec.bestS} s as ${mem.persona} (${rec.ghost ? rec.ghost.length / 4 : 0} samples kept); the record says its course is "${rec.course || 'NOT SAID'}" and its body "${rec.body || 'NOT SAID'}"; records kept: ${keys.join(', ')}` : `the passage did not record a run under swim:${goal.passage} (records kept: ${keys.join(', ') || 'none'})` };
    }
    if (mem.stage === 'run' && A.passage) mem.started = true;
    if (mem.stage === 'done') return { tag: 'done', done: true };
    if (t - mem.t0 > 140) return { tag: 'gave up', done: true, note: `never finished the passage (stage ${mem.stage})` };
    const st = steer(tgt.x, tgt.z, tgt.depth);
    return { tag: mem.stage === 'run' ? 'the colonnade run' : 'to the wreck', pose: { leanX: st.leanX, leanY: st.leanY }, kick: mem.stage === 'run' ? P : { hz: 1.2, amp: 0.25 } };
  },
  score({ mem }) {
    const r = mem.result;
    return { persona: mem.persona, seconds: r ? r.seconds : null, samples: r && r.path ? r.path.length / 4 : 0, verdict: r && r.path && r.path.length >= 40 ? `PASS: a run of ${r.seconds} s kept` : 'FAIL: no run kept' };
  },
};
