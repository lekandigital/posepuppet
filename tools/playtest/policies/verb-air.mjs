// K010, recorded in active play (2026-12-25): the aerial spin, the timed swell bonus, the waterline
// shot and the view's recovery, by a reference body in the default game. Six leaps at the top tier:
// the second and the fourth are spun (a hard lean held on the way up and let go at the top, so the
// turn in hand is finished), the others are stood tall and still.
//
//   node tools/playtest/play.mjs tidewater --policy=verb-air --inject [--capture]
//
// For each leap, from the game's own bus and state: tier, coil, power, the speed it left the water
// with against the speed the burst asked for (the difference is the swell bonus: up to five per
// cent on a rising sea, none on a falling one), the height, the turns, the entry; whether the cut
// to the waterline view was made, whether the dolphin was on the screen and the lens above the
// water while it was in the air, and how long after the entry the view was the chase view again.
//
// (Corrected 2026-12-25 after its first run, `verb-7818205f-air-moanara-01`, which FAILED by this
// script's own fault: it took a leap's turns from `air:apex`, and at the top of a leap a spin begun
// on the way up is not finished (the roll was 5.4 rad of the 6.28 there; it was a whole turn at the
// entry and the game counted one). The turns are now read at the entry, where the game counts them
// (`verb.leap.spins`); the count at the top is kept beside it. And in a captured run on the box
// Astra's surface is given the lab's frame mirror, as verb-frame.mjs does: without it the recording
// is the interface over black (04, `DECISIONS.md` 2026-12-25 11:31, item 10).)
export default {
  name: 'verb-air',
  describe: 'Six top-tier leaps by a reference body, two of them spun: the spin, the swell bonus, the waterline shot and the view coming back.',
  seconds: 230,
  flags: 'trial=skip&assist=standard',
  state: ['verb', 'bus'],
  policy: function (s, t, mem) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const A = s.arcade;
    if (!A || !A.verb) return { tag: 'no verb', done: true };
    // a captured run on the box: the bay's picture reaches Astra's surface only through the frame mirror
    if (!mem.remount && t > 3 && typeof window !== 'undefined' && window.__GLASS && window.__GLASS.astra && window.__GLASS.astra.isShown && typeof window.__GLASS.astra.remount === 'function') {
      const m = document.querySelector('#fly-mirror');
      if (m) { mem.remount = 'asked'; try { Promise.resolve(window.__GLASS.astra.remount(m)).catch(() => {}); } catch (e) { mem.remount = 'refused: ' + String(e && e.message).slice(0, 80); } }
    }
    if (mem.i === undefined) { mem.i = 0; mem.leaps = []; mem.seq = 0; mem.stage = 'kick'; mem.cur = {}; mem.n = 6; }
    const V = A.verb;
    for (const e of A.bus || []) {
      if (e.seq <= mem.seq) continue;
      mem.seq = e.seq;
      if (e.type === 'burst' && mem.stage === 'air') { mem.cur.power = e.data.power; mem.cur.coil = e.data.coil; mem.cur.tier = e.data.tier; mem.cur.reach = e.data.reach; }
      if (e.type === 'air:start' && !e.data.hop && mem.stage === 'air') { mem.cur.vy = e.data.vy; mem.cur.airAt = t; }
      if (e.type === 'air:apex' && mem.stage === 'air') { mem.cur.apex = e.data.metres; mem.cur.spinsAtTop = e.data.spins; mem.cur.apexAt = t; }
      // (the turns are counted at the entry: `verb.leap` is the leap just landed by the time `entry` is said)
      if (e.type === 'entry' && mem.stage === 'air') { mem.cur.entry = e.data.kind; mem.cur.entryAt = t; mem.cur.spins = V.leap && typeof V.leap.spins === 'number' ? V.leap.spins : null; mem.cur.score = V.leap ? V.leap.score : null; mem.cur.shotAtEntry = V.shot ? V.shot.on : null; mem.cur.shots = V.shot ? V.shot.n : null; mem.cur.stats = V.shotStats ? V.shotStats.last : null; }
    }
    // the view coming back: the first step after the entry on which the waterline shot is off
    if (mem.stage === 'air' && mem.cur.entryAt !== undefined && mem.cur.backS === undefined && V.shot && !V.shot.on) { mem.cur.backS = Math.round((t - mem.cur.entryAt) * 100) / 100; mem.cur.shotEnded = V.shot.ended; }
    if (!s.body || !s.body.calibrated) return { tag: 'standing start' };
    const cx = 0, cz = 85;
    const far = Math.hypot(s.x - cx, s.z - cz);
    let steer = 0;
    if (far > 40) { let e = Math.atan2(cx - s.x, cz - s.z) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); steer = clamp((s.steer ?? 1) * e * 14, -7, 7); }
    const level = clamp((0 - s.pitch) * 25, -8, 8);
    if (mem.i >= mem.n) return { tag: 'done', done: true };
    const spun = mem.i === 1 || mem.i === 3;
    if (mem.stage === 'kick') {
      const ready = V.tier >= 3 && far <= 45 && Math.abs(steer) < 2 && s.depthHere > 6 && (mem.stageAt === undefined || t - mem.stageAt > 2.5);
      if (mem.stageAt === undefined) mem.stageAt = t;
      if (ready) { mem.stage = 'squat'; mem.squatAt = t; mem.cur = { spun, shots0: V.shot ? V.shot.n : 0 }; return { tag: 'squat', pose: { crouch: 0.6 } }; }
      return { tag: 'kick to the top tier', pose: { leanX: steer, leanY: level }, kick: { hz: 1.2, amp: 0.25 } };
    }
    if (mem.stage === 'squat') {
      if (t - mem.squatAt >= 1.7) { mem.stage = 'air'; mem.standAt = t; return { tag: 'stand' }; }
      return { tag: 'squat', pose: { crouch: 0.6 } };
    }
    if (mem.stage === 'air') {
      if (mem.cur.entry && t - mem.cur.entryAt > 2.4) {
        mem.cur.cutMade = mem.cur.shots !== null && mem.cur.shots > mem.cur.shots0;
        mem.leaps.push(mem.cur); mem.i++; mem.stage = 'kick'; mem.stageAt = undefined;
        const l = mem.cur;
        return { tag: 'next', note: `leap ${mem.i}${l.spun ? ' (spun)' : ''}: tier ${l.tier} · left the water at ${l.vy} m/s · ${l.apex} m · ${l.spins} turn(s) at the entry (${l.spinsAtTop} at the top) · ${l.entry} · cut ${l.cutMade} · the view back ${l.backS} s after the entry` };
      }
      if (t - mem.standAt > 10) { mem.cur.entry = mem.cur.entry || 'none'; mem.cur.entryAt = mem.cur.entryAt ?? t - 3; }
      // a spin: lean hard from the moment it is in the air until the top, then tall and still
      if (spun && s.phase === 'air' && mem.cur.apexAt === undefined) return { tag: 'spin', pose: { leanX: mem.i === 1 ? 22 : -22 } };
      // (a note at the top of each leap, so that the run's own contact sheet has a picture of it in the air)
      if (mem.cur.apexAt !== undefined && !mem.cur.noted && s.phase === 'air') { mem.cur.noted = true; return { tag: 'tall and still', note: `leap ${mem.i + 1}${spun ? ' (spun)' : ''} at the top: ${mem.cur.apex} m` }; }
      return { tag: 'tall and still' };
    }
    return { tag: 'idle' };
  },
  score({ mem }) {
    const L = mem.leaps ?? [];
    const TF = [0.47, 0.67, 0.85, 1.0], V_MAX = 9.0, REACH = 0.1;
    const rows = L.map((l) => {
      const asked = V_MAX * TF[l.tier ?? 0] * (l.coil ?? 0) * (l.power ?? 0) * (1 + REACH * (l.reach ?? 0));
      const bonus = asked > 0 && l.vy ? (l.vy / asked - 1) * 100 : null;
      return { ...l, asked: +asked.toFixed(3), bonusPct: bonus === null ? null : +bonus.toFixed(2) };
    });
    const spun = rows.filter((l) => l.spun), plain = rows.filter((l) => !l.spun);
    const bonuses = rows.map((l) => l.bonusPct).filter((b) => b !== null);
    const row = (l) => `tier ${l.tier} coil ${l.coil} power ${l.power} · asked ${l.asked} m/s, left at ${l.vy} m/s (swell ${l.bonusPct} %) · ${l.apex} m · ${l.spins} turn(s) at the entry (${l.spinsAtTop} at the top)${l.spun ? ' SPUN' : ''} · score ${l.score} · ${l.entry} · cut ${l.cutMade} · in the air: ${l.stats ? `${l.stats.on} of ${l.stats.air} frames on screen with the lens above water (${l.stats.under} under)` : 'no figures'} · view back ${l.backS} s after the entry (${l.shotEnded})`;
    const spinOk = spun.length >= 1 && spun.every((l) => (l.spins ?? 0) >= 1), plainOk = plain.every((l) => (l.spins ?? 0) === 0);
    const bonusOk = bonuses.length >= 4 && bonuses.every((b) => b > -0.6 && b < 5.6);
    const cutOk = rows.filter((l) => l.cutMade).length >= rows.length - 1;
    const backOk = rows.filter((l) => l.cutMade).every((l) => l.backS !== undefined && l.backS > 0.3 && l.backS < 1.6);
    const seenOk = rows.filter((l) => l.cutMade && l.stats && l.stats.air > 0).every((l) => l.stats.on / l.stats.air >= 0.85);
    const ok = rows.length >= 5 && spinOk && plainOk && bonusOk && cutOk && backOk && seenOk;
    const why = [rows.length >= 5 ? '' : `only ${rows.length} leaps`, spinOk ? '' : 'a spun leap counted no turn', plainOk ? '' : 'a leap that was not spun counted a turn', bonusOk ? '' : `a swell bonus outside 0 to 5 per cent (${bonuses.join(', ')})`, cutOk ? '' : 'the waterline cut was not made', backOk ? '' : 'the view did not come back within 1.6 s of an entry', seenOk ? '' : 'the dolphin was off the screen or the lens under water for more than 15 % of a leap'].filter(Boolean).join('; ');
    return {
      'the bay in the recording': mem.remount ? `Astra's surface was given the frame mirror (${mem.remount})` : 'no frame mirror in the page (a run that is not captured, or a machine that presents its canvas)',
      leaps: rows.map(row),
      'turns (spun leaps)': spun.map((l) => l.spins).join(', '), 'turns (plain leaps)': plain.map((l) => l.spins).join(', '),
      'swell bonus (% of exit speed, each leap)': bonuses.join(', '), 'swell bonus: least and most': bonuses.length ? `${Math.min(...bonuses)} to ${Math.max(...bonuses)}` : 'none',
      'entries': rows.map((l) => l.entry).join(', '), 'view back after the entry (s)': rows.map((l) => l.backS).join(', '),
      verdict: ok ? `PASS: ${rows.length} top-tier leaps; the spun ones turned ${spun.map((l) => l.spins).join(' and ')} time(s) and the others not at all; the swell bonus ran from ${Math.min(...bonuses)} to ${Math.max(...bonuses)} % of exit speed; the waterline cut was made for ${rows.filter((l) => l.cutMade).length} of ${rows.length}; the view was back ${Math.min(...rows.filter((l) => l.backS !== undefined).map((l) => l.backS))} to ${Math.max(...rows.filter((l) => l.backS !== undefined).map((l) => l.backS))} s after each entry` : `FAIL: ${why}`,
    };
  },
};
