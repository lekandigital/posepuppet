// The verb, measured: one leap at each surge tier by a reference body (calibration skipped), with
// the timings the specification sets targets for. For each leap: the tier, coil and power the game
// used, squat-to-cue, stand-to-burst and stand-to-surface in milliseconds of page time, the height,
// and the entry. The player swims a slow circle over the deep water south of the pier.
//
//   node tools/playtest/play.mjs tidewater --policy=verb-probe --inject [--capture] [--flags=probe=3,3]
//   (probe=<tiers, comma separated> chooses the leaps; the default is 0,1,2,3,3)
//
// Times are taken with performance.now() at the moment the policy commands the body, against the
// `ms` stamp of the bus event that answers it: the whole chain (a body moving at human speed,
// continuity, body-input, the legs detector, the game) is inside the number.
export default {
  name: 'verb-probe',
  describe: 'One leap at each surge tier (0, 1, 2, 3, 3) by a reference body: cue, burst and surface timings, heights, entries.',
  seconds: 170,
  flags: 'trial=skip&assist=standard',
  state: ['verb', 'bus'],
  policy: function (s, t, mem) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const A = s.arcade;
    if (!A || !A.verb) return { tag: 'no verb', done: true };
    const now = performance.now();
    if (mem.i === undefined) { mem.i = 0; mem.leaps = []; mem.seq = 0; mem.stage = 'kick'; mem.cur = {}; mem.targets = (new URLSearchParams(location.search).get('probe') || '0,1,2,3,3').split(',').map(Number); }
    for (const e of A.bus || []) {
      if (e.seq <= mem.seq) continue;
      mem.seq = e.seq;
      if (e.type === 'dive:start' && mem.squatMs && mem.cur.cueMs === undefined) mem.cur.cueMs = Math.round(e.ms - mem.squatMs);
      if (e.type === 'coil:full' && mem.squatMs) mem.cur.coilFullMs = Math.round(e.ms - mem.squatMs);
      if (e.type === 'burst' && mem.standMs) { mem.cur.burstMs = Math.round(e.ms - mem.standMs); mem.cur.power = e.data.power; mem.cur.coil = e.data.coil; mem.cur.tier = e.data.tier; }
      if (e.type === 'air:start' && mem.standMs && !e.data.hop) mem.cur.riseMs = Math.round(e.ms - mem.standMs);
      if (e.type === 'air:apex') mem.cur.apex = e.data.metres;
      if (e.type === 'entry') { mem.cur.entry = e.data.kind; mem.cur.chain = e.data.chain; mem.cur.entryAt = t; }
    }
    if (!s.body || !s.body.calibrated) return { tag: 'standing start' };
    const V = A.verb;
    // a slow circle over deep water: steer back toward the middle when far from it
    const cx = 0, cz = 85;
    const far = Math.hypot(s.x - cx, s.z - cz);
    let steer = 0;
    if (far > 40) { let e = Math.atan2(cx - s.x, cz - s.z) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); steer = clamp((s.steer ?? 1) * e * 14, -7, 7); }
    const level = clamp((0 - s.pitch) * 25, -8, 8);
    const target = mem.targets[mem.i];
    if (target === undefined) return { tag: 'done', done: true, note: mem.said ? undefined : (mem.said = `leaps: ${mem.leaps.map((l) => `t${l.tier} ${l.apex} m ${l.entry}`).join(', ')}`) };

    if (mem.stage === 'kick') {
      // build the surge to the tier wanted (tier 0: no kicking at all), in water deep enough, heading steady
      const ready = V.tier >= target && far <= 45 && Math.abs(steer) < 2 && s.depthHere > 5 && (mem.stageAt === undefined || t - mem.stageAt > 2.5);
      if (mem.stageAt === undefined) mem.stageAt = t;
      if (ready) { mem.stage = 'squat'; mem.squatAt = t; mem.squatMs = now; mem.cur = { want: target, depth0: -s.y }; return { tag: 'squat', pose: { crouch: 0.6 } }; }
      return { tag: `kick to tier ${target}`, pose: { leanX: steer, leanY: level }, kick: target > 0 ? { hz: 1.2, amp: 0.25 } : undefined };
    }
    if (mem.stage === 'squat') {
      if (t - mem.squatAt >= 1.7) { mem.stage = 'air'; mem.standAt = t; mem.standMs = now; mem.cur.depthAtStand = Math.round(-s.y * 10) / 10; return { tag: 'stand' }; }
      return { tag: 'squat', pose: { crouch: 0.6 } };
    }
    if (mem.stage === 'air') {
      // stand tall and still until the entry, then a breath, then the next one
      if (mem.cur.entry && t - mem.cur.entryAt > 1.2) {
        mem.leaps.push(mem.cur); mem.i++; mem.stage = 'kick'; mem.stageAt = undefined; mem.squatMs = 0; mem.standMs = 0;
        return { tag: 'next', note: `leap ${mem.i}: tier ${mem.cur.tier} · ${mem.cur.apex} m · ${mem.cur.entry} · cue ${mem.cur.cueMs} ms · burst ${mem.cur.burstMs} ms · surface ${mem.cur.riseMs} ms` };
      }
      if (t - mem.standAt > 9) { mem.cur.entry = mem.cur.entry || 'none'; mem.cur.entryAt = t - 2; }
      return { tag: 'tall and still' };
    }
    return { tag: 'idle' };
  },
  score({ mem }) {
    const L = mem.leaps ?? [];
    const row = (l) => `tier ${l.tier} (wanted ${l.want}) coil ${l.coil} power ${l.power} · from ${l.depthAtStand} m · cue ${l.cueMs} ms · burst ${l.burstMs} ms · surface ${l.riseMs} ms · apex ${l.apex} m · ${l.entry}`;
    const inBand = L.filter((l) => l.riseMs >= 900 && l.riseMs <= 1450).length;
    const ok = L.length >= 1 && L.every((l) => l.cueMs <= 150) && inBand >= Math.max(1, L.length - 1);
    return { leaps: L.map(row), 'cue (ms)': L.map((l) => l.cueMs).join(', '), 'stand to surface (ms)': L.map((l) => l.riseMs).join(', '), 'apex (m)': L.map((l) => l.apex).join(', '), verdict: ok ? `PASS: ${L.length} leaps, every cue within 150 ms, stand to surface about a second` : 'FAIL' };
  },
};
