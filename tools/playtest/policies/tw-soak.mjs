// A soak: a Regular player swims a round of the bay for half an hour, breaching once a lap (09 Playtest Lab).
// Never captured: play it with a still every half minute, which is all a soak needs to be looked at.
//
//   node tools/playtest/play.mjs tidewater --policy=tw-soak --inject --persona=regular --stills=30 [--seconds=1800]
//
// What it is for: memory that grows, frame time that creeps, tracking that does not come back,
// a player who ends up stuck. The report's "frame time over the run" and "page memory" lines and
// its warning signs are the result; the policy itself only keeps the player busy and counts laps.
export default {
  name: 'tw-soak',
  describe: 'Half an hour of swimming a round of the bay with a breach each lap. For memory growth, frame-time creep and stuck states; a still every half minute.',
  seconds: 1800,
  sampleEvery: 12,
  goal: { round: [{ x: 56, z: 110, depth: 8 }, { x: 4.5, z: 150, depth: 12 }, { x: -30, z: 115, depth: 4 }, { x: 25, z: 95, depth: 4, breach: true }] },
  policy: function (s, t, mem, goal) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    if (mem.k === undefined) mem.k = { i: 0, laps: 0, legAt: 0, breaches0: s.breaches, timeouts: 0, air: 0, dive: null };
    const K = mem.k;
    if (s.body && s.body.source !== 'none' && !s.body.calibrated) return { tag: 'standing start' };
    if (K.readyAt === undefined) { K.readyAt = t; K.legAt = t; }
    const w = goal.round[K.i];
    const d = Math.hypot(w.x - s.x, w.z - s.z), depth = -s.y;
    let e = Math.atan2(w.x - s.x, w.z - s.z) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
    const steer = clamp((s.steer ?? 1) * e * 20, -12, 12);
    let wantPitch = clamp((w.depth - depth) * 0.2, -0.6, 0.6);
    if (s.depthHere != null && s.depthHere - depth < 1.6 && wantPitch > 0) wantPitch = -0.1;
    const next = (why) => { K.i = (K.i + 1) % goal.round.length; if (K.i === 0) K.laps++; K.legAt = t; K.dive = null; return why; };
    if (t - K.legAt > 90) { K.timeouts++; next(); }
    if (w.breach && d < 16) {
      // dive, then climb fast (the help card's breach), once
      if (K.dive === null) K.dive = t;
      if (s.phase === 'air') { K.air++; const note = `lap ${K.laps + 1}: breached`; next(); return { tag: 'in the air', note }; }
      if (t - K.dive < 2.4 && depth < 5) return { tag: 'breach: dive', pose: { leanX: steer * 0.3, leanY: clamp((0.75 - s.pitch) * 25, -8, 10) }, kick: { hz: 2.0, amp: 0.28 } };
      if (t - K.dive < 6) return { tag: 'breach: climb', pose: { leanY: clamp((-1.0 - s.pitch) * 25, -8, 10) }, kick: { hz: 2.2, amp: 0.3 } };
      next();
    } else if (d < 9) next();
    return { tag: `lap ${K.laps + 1}, mark ${K.i + 1}`, pose: { leanX: steer, leanY: clamp((wantPitch - s.pitch) * 25, -8, 10) }, kick: { hz: 1.2, amp: 0.25 } };
  },
  score({ mem, lab }) {
    const K = mem.k || {};
    const out = { laps: K.laps ?? 0, 'breaches (frames in the air counted once a lap)': K.air ?? 0, 'legs that ran out of time': K.timeouts ?? 0,
      'frame time, first fifth to last fifth': lab && lab.frames ? `${lab.frames.firstMs} to ${lab.frames.lastMs} ms (${lab.frames.creepPct} %)` : 'too short to say',
      'page memory': lab && lab.memory ? `${lab.memory.firstMB} to ${lab.memory.lastMB} MB` : 'not read',
      'stuck states': lab ? lab.stuck.length : null };
    const fails = [];
    if ((K.laps ?? 0) < 1) fails.push('not one lap completed');
    if (lab && lab.stuck.length) fails.push(`${lab.stuck.length} stuck state(s)`);
    if (lab && lab.warnings.some((w) => w.id === 'creep')) fails.push('frame time crept');
    if (lab && lab.warnings.some((w) => w.id === 'memory')) fails.push('memory grew');
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : `PASS: ${K.laps} laps, no stuck state, no frame-time creep, no memory growth`;
    return out;
  },
};
