// K010, recorded in active play (2026-12-25): the breach at a KEYBOARD, in the default game. No body
// and no camera: Space tapped to kick until the surge is at the second tier or better, C held to
// dive and wind the coil, let go to burst. Three leaps. (The body is the instrument; this is the
// desk's way of trying it, and it has never had a policy.)
//
//   node tools/playtest/play.mjs tidewater --policy=verb-keys --inject --persona=keyboard [--capture]
export default {
  name: 'verb-keys',
  describe: 'Three leaps at a keyboard: Space tapped to build the surge, C held to dive, let go to burst. The waterline shot and the view coming back.',
  seconds: 150,
  persona: 'keyboard',
  flags: 'trial=skip&assist=standard',
  state: ['verb', 'bus'],
  policy: function (s, t, mem) {
    const A = s.arcade;
    if (!A || !A.verb) return { tag: 'no verb', done: true, noBody: true };
    if (mem.i === undefined) { mem.i = 0; mem.leaps = []; mem.seq = 0; mem.stage = 'kick'; mem.cur = {}; mem.step = 0; }
    const V = A.verb;
    mem.step++;
    for (const e of A.bus || []) {
      if (e.seq <= mem.seq) continue;
      mem.seq = e.seq;
      if (e.type === 'dive:start' && mem.stage === 'dive') mem.cur.dive = true;
      if (e.type === 'coil:full' && mem.stage === 'dive') mem.cur.coilFull = true;
      if (e.type === 'burst') { mem.cur.power = e.data.power; mem.cur.coil = e.data.coil; mem.cur.tier = e.data.tier; mem.cur.burstAt = t; }
      if (e.type === 'air:start' && !e.data.hop) { mem.cur.vy = e.data.vy; mem.cur.riseS = mem.cur.upAt !== undefined ? Math.round((t - mem.cur.upAt) * 100) / 100 : null; }
      if (e.type === 'air:apex') mem.cur.apex = e.data.metres;
      if (e.type === 'entry') { mem.cur.entry = e.data.kind; mem.cur.entryAt = t; mem.cur.shots = V.shot ? V.shot.n : null; mem.cur.stats = V.shotStats ? V.shotStats.last : null; }
    }
    if (mem.stage === 'air' && mem.cur.entryAt !== undefined && mem.cur.backS === undefined && V.shot && !V.shot.on) { mem.cur.backS = Math.round((t - mem.cur.entryAt) * 100) / 100; mem.cur.shotEnded = V.shot.ended; }
    if (mem.i >= 3) return { tag: 'done', done: true, noBody: true };
    // Keep over the deep water south of the pier with A / D. Which key turns which way is found once,
    // by holding D for most of a second and seeing which way the heading went.
    const cx = 0, cz = 95, far = Math.hypot(s.x - cx, s.z - cz);
    let turn = null;
    if (mem.sign === undefined) {
      if (mem.probeAt === undefined) { mem.probeAt = t; mem.probeYaw = s.yaw; }
      if (t - mem.probeAt < 0.8) return { tag: 'which key turns which way', keys: ['KeyD', 'Space'], noBody: true };
      const dy = Math.atan2(Math.sin(s.yaw - mem.probeYaw), Math.cos(s.yaw - mem.probeYaw));
      if (Math.abs(dy) > 0.02) mem.sign = dy > 0 ? 1 : -1; else { mem.probeAt = undefined; return { tag: 'which key turns which way', keys: ['Space'], noBody: true }; }
    }
    if (far > 28 || mem.turning) {
      let e = Math.atan2(cx - s.x, cz - s.z) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
      mem.turning = far > 12 && Math.abs(e) > 0.15;
      if (mem.turning) turn = (e > 0) === (mem.sign > 0) ? 'KeyD' : 'KeyA';
    }
    if (mem.stage === 'kick') {
      if (mem.stageAt === undefined) mem.stageAt = t;
      const ready = V.tier >= 2 && s.depthHere > 6 && !turn && t - mem.stageAt > 3;
      if (ready) { mem.stage = 'dive'; mem.diveAt = t; mem.cur = { shots0: V.shot ? V.shot.n : 0, source: s.source, tierAtDive: V.tier }; return { tag: 'C held', keys: ['KeyC'], noBody: true }; }
      // a tap of Space every 0.4 s (three steps down, nine up)
      const keys = [];
      if (mem.step % 12 < 3) keys.push('Space');
      if (turn) keys.push(turn);
      return { tag: 'Space tapped', keys, noBody: true };
    }
    if (mem.stage === 'dive') {
      if (t - mem.diveAt >= 1.8) { mem.stage = 'air'; mem.cur.upAt = t; return { tag: 'C let go', keys: [], noBody: true }; }
      return { tag: 'C held', keys: ['KeyC'], noBody: true };
    }
    if (mem.stage === 'air') {
      if (mem.cur.entry && t - mem.cur.entryAt > 2.4) {
        mem.cur.cutMade = mem.cur.shots !== null && mem.cur.shots > mem.cur.shots0;
        mem.leaps.push(mem.cur); mem.i++; mem.stage = 'kick'; mem.stageAt = undefined;
        const l = mem.cur;
        return { tag: 'next', noBody: true, note: `leap ${mem.i}: tier ${l.tier} · ${l.apex} m · ${l.entry} · C let go to the surface ${l.riseS} s · cut ${l.cutMade} · the view back ${l.backS} s after the entry` };
      }
      if (t - mem.cur.upAt > 10) { mem.cur.entry = mem.cur.entry || 'none'; mem.cur.entryAt = mem.cur.entryAt ?? t - 3; }
      return { tag: 'hands off', keys: [], noBody: true };
    }
    return { tag: 'idle', noBody: true };
  },
  score({ mem }) {
    const L = mem.leaps ?? [];
    const row = (l) => `tier ${l.tier} (at the dive ${l.tierAtDive}) coil ${l.coil} power ${l.power} · the dive was said ${!!l.dive}, the coil filled ${!!l.coilFull} · C let go to the surface ${l.riseS} s · left at ${l.vy} m/s · ${l.apex} m · ${l.entry} · cut ${l.cutMade} · in the air ${l.stats ? `${l.stats.on} of ${l.stats.air} frames on screen, lens above water` : 'no figures'} · view back ${l.backS} s (${l.shotEnded}) · input "${l.source}"`;
    const real = L.filter((l) => (l.apex ?? 0) >= 1.2);
    const ok = L.length === 3 && real.length === 3 && L.every((l) => l.dive && l.power > 0 && (l.entry === 'clean' || l.entry === 'flat') && l.source === 'keyboard') && L.filter((l) => l.cutMade).every((l) => l.backS !== undefined && l.backS < 1.6);
    return {
      leaps: L.map(row), 'apex (m)': L.map((l) => l.apex).join(', '), 'entries': L.map((l) => l.entry).join(', '), 'C let go to the surface (s)': L.map((l) => l.riseS).join(', '),
      verdict: ok ? `PASS: three leaps at the keyboard (${L.map((l) => l.apex).join(', ')} m; ${L.map((l) => l.entry).join(', ')}), each a dive said at once and a burst when C was let go; the waterline cut made for ${L.filter((l) => l.cutMade).length} of 3` : `FAIL: ${L.length} leaps (${L.map((l) => `${l.apex} m ${l.entry}`).join(', ')}); a leap of 1.2 m or more, a dive said, a burst and an entry are wanted of each, with the keyboard as the input`,
    };
  },
};
