// Tidewater tour: from the spawn, swim to the wreck (12.5 m down at the foot of the kelp wall), on
// to the drowned temple (about 18 m down), come up and breach in open water, then go to the boat
// dock by the pier. A human-like controller: steer by leaning toward the target, pitch by leaning
// forward or back, kick at a steady 1.2 a second with a deep (15 %) torso wave.
// Site positions come from the game's own placement record (additions.manifest(), WORLD.boatDock).
export default {
  name: 'tw-tour',
  describe: 'Swim from the spawn to the wreck, the drowned temple, breach in open water, then reach the boat dock.',
  seconds: 300,
  goal: {
    legTimeoutS: 75,
    waypoints: [
      { name: 'the wreck', x: 56, z: 110, depth: 9, r: 9, dr: 5 },
      { name: 'the drowned temple', x: 4.5, z: 150, depth: 15, r: 12, dr: 6 },
      { name: 'open water (breach here)', x: 25, z: 95, depth: 5, r: 14, dr: 5, breach: true },
      { name: 'the boat dock', x: 64.5, z: 42, depth: 1, r: 8, dr: 3 },
    ],
  },
  policy: function (s, t, mem, goal) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    if (mem.i === undefined) { mem.i = 0; mem.legStart = 7.6; mem.breachStart = s.breaches; mem.path = 0; mem.px = s.x; mem.pz = s.z; mem.legs = []; }
    mem.path += Math.hypot(s.x - mem.px, s.z - mem.pz); mem.px = s.x; mem.pz = s.z;
    if (s.body && s.body.source !== 'none') {
      // the game's own standing start (arcade layer): do what the screen asks — stand tall until it says ready
      if (!s.body.calibrated) { mem.legStart = t + 0.6; return { tag: `standing start (${s.body.phase})` }; }
      if (mem.readyAt === undefined) { mem.readyAt = t; return { tag: 'ready', note: `the game took "upright" after ${t.toFixed(1)} s` }; }
      if (t < mem.readyAt + 0.6) return { tag: 'ready' };
    } else {
      // no body layer in the page: the opening a careful player would do — stand until the game has its
      // "upright" (4.2 s), T-pose to recentre, stand
      if (t < 4.6) return { tag: 'stand' };
      if (t < 6.8) return { tag: 'T-pose (recentre)', pose: { armsOut: 1 } };
      if (t < 7.6) return { tag: 'stand' };
    }
    const wp = goal.waypoints[mem.i];
    if (!wp) return { tag: 'finished', done: true };
    const dx = wp.x - s.x, dz = wp.z - s.z, dist = Math.hypot(dx, dz), depth = -s.y;
    const kick = { hz: 1.2, amp: 0.25 };
    if (mem.legFrom === undefined) mem.legFrom = { x: s.x, z: s.z, path: mem.path };
    const finishLeg = (how) => {
      const straight = Math.hypot(wp.x - mem.legFrom.x, wp.z - mem.legFrom.z);
      mem.legs.push({ to: wp.name, how, seconds: +(t - mem.legStart).toFixed(1), swum: +(mem.path - mem.legFrom.path).toFixed(0), straight: +straight.toFixed(0) });
      mem.i++; mem.legStart = t; mem.legFrom = undefined; mem.breachPhase = undefined;
    };
    if (t - mem.legStart > goal.legTimeoutS) { finishLeg('gave up'); return { tag: 'gave up', note: `gave up on ${wp.name} after ${goal.legTimeoutS} s (still ${dist.toFixed(0)} m away, ${depth.toFixed(1)} m deep)`, kick }; }
    // breach manoeuvre once in the breach area
    if (wp.breach && (mem.breachPhase || dist < wp.r)) {
      if (!mem.breachPhase) { mem.breachPhase = 'dive'; mem.breachT = t; return { tag: 'breach: dive', note: `reached ${wp.name}; diving to set up a breach`, kick }; }
      if (s.breaches > mem.breachStart) { const n = `BREACH after ${(t - mem.breachT).toFixed(1)} s of trying`; mem.breachStart = s.breaches; finishLeg('breached'); return { tag: 'breached', note: n, kick }; }
      if (t - mem.breachT > 30) { finishLeg('no breach'); return { tag: 'no breach', note: `could not breach in 30 s (top of the attempt: ${depth.toFixed(1)} m deep, ${s.speed.toFixed(1)} m/s)`, kick }; }
      if (mem.breachPhase === 'dive') {
        if (depth > 5.5 || t - mem.breachT > 8) mem.breachPhase = 'climb';
        return { tag: 'breach: dive', pose: { leanY: clamp((0.7 - s.pitch) * 25, -8, 10) }, kick };
      }
      // climb: lean back hard, hands forward for the burst
      if (depth > 7) mem.breachPhase = 'climb';
      return { tag: 'breach: climb + burst', pose: { leanY: clamp((-0.9 - s.pitch) * 25, -8, 10), handsFwd: 1 }, kick };
    }
    if (dist < wp.r && Math.abs(depth - wp.depth) < wp.dr) { const n = `reached ${wp.name} in ${(t - mem.legStart).toFixed(1)} s`; finishLeg('reached'); return { tag: 'arrived', note: n, kick }; }
    let e = Math.atan2(dx, dz) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
    // e > 0: the target is toward increasing sim yaw, which is the LEFT of the screen. With screen-sense
    // steering (s.steer = -1) that means lean left; in the Checkpoint 10 sense (s.steer = +1) lean "right".
    const leanX = clamp((s.steer ?? 1) * e * 20, -12, 12);
    let wantPitch = clamp(Math.atan2(wp.depth - depth, Math.max(dist, 8)) * 1.6, -0.6, 0.6);
    if (s.depthHere != null && s.depthHere - depth < 1.6 && wantPitch > 0) wantPitch = -0.1; // do not nose into the sand
    const leanY = clamp((wantPitch - s.pitch) * 25, -8, 10);
    return { tag: `to ${wp.name}`, pose: { leanX, leanY }, kick };
  },
  score({ mem }) {
    const legs = mem.legs ?? [];
    const out = { 'goals reached': `${legs.filter((l) => l.how === 'reached' || l.how === 'breached').length} of 4` };
    for (const l of legs) out[l.to] = `${l.how} · ${l.seconds} s · swam ${l.swum} m for a ${l.straight} m straight line`;
    return out;
  },
};
