// Minimal personas for the verb's policies (prompt 01 The Verb), and the one player function they
// share. NOT a policy itself. Prompt 09 Playtest Lab owns personas for the whole game; these are
// the minimal ones the prompt allows until its are available, kept in the policies folder so the
// harness is untouched.
//
// A persona is a body (limits on the synthetic performer, given to the harness through the policy's
// `performer`) and a way of playing (how deep it kicks and squats, how fast it stands, how long it
// hesitates). Every persona takes the standing start and the sea trial by doing what the game's cue
// says: the game's own calibration is then part of what is tested.
//
//   newcomer  shallow kicks (60% of the reference), slow uneven cadence, shallow slow squats, starts
//             leaning, hesitates before each new thing
//   regular   the reference form: 1.2 kicks a second, a full squat, a brisk stand
//   chaser    deep fast kicks, a deep squat, a fast stand with the arms thrown up, chains leaps
//   lazy      calibrates properly, then does half of everything, slowly
//   seated    waist-up framing: folds forward to dive, sits tall with the arms up to burst
//
// policyFor(persona, goal) returns the policy function (self-contained source: the harness sends it
// to the page as text). Goals:
//   { mode: 'leaps', leaps: n, tier: 0..3, rest: seconds, chain: bool }   build the surge, leap, repeat
//   { mode: 'skip', seconds }                                              porpoise along the surface
//   { mode: 'hold', seconds }                                              dive and hold
//   { mode: 'swim', seconds }                                              just kick (lazy: can it earn anything?)
// `sloppy: true` makes the player crouch again in the air (a flat entry); `gate: 'breach'` waits for
// the Breach game's sprint before diving; `event: true` plays until the event the policy asked for
// (?event=<id>) has ended, and records its number and mark.

const R = { leanX: 40, leanY: 40, crouch: 2, tall: 2, armsOut: 2.5, armsUp: 2.5, handsFwd: 2.5, yaw: 90, stepX: 0.8 };

export const PERSONAS = {
  newcomer: { name: 'newcomer', performer: { seed: 11, rates: { ...R, crouch: 1.25 } }, kick: { hz: 0.95, amp: 0.15, jitter: 0.25 }, squat: 0.42, hold: 1.7, hesitate: 1.4, lean: 6, startLean: 7, reach: false, kickTime: 9 },
  regular: { name: 'regular', performer: { seed: 1, rates: R }, kick: { hz: 1.2, amp: 0.25, jitter: 0 }, squat: 0.6, hold: 1.5, hesitate: 0.3, lean: 9, startLean: 0, reach: false, kickTime: 0 },
  chaser: { name: 'chaser', performer: { seed: 5, rates: { ...R, crouch: 3.2 } }, kick: { hz: 1.35, amp: 0.3, jitter: 0 }, squat: 0.7, hold: 1.3, hesitate: 0.1, lean: 11, startLean: 0, reach: true, kickTime: 0 },
  lazy: { name: 'lazy', performer: { seed: 7, rates: R }, kick: { hz: 1.2, amp: 0.25, jitter: 0 }, squat: 0.6, hold: 1.5, hesitate: 0.3, lean: 9, startLean: 0, reach: false, kickTime: 0,
    // after the trial: half of everything
    after: { kick: { hz: 1.0, amp: 0.125, jitter: 0 }, squat: 0.42, hold: 0.8, standS: 0.55, dipScale: 0.6 } },
  // a standing player whose squat tips the trunk forward, as most people's does (the others squat with a plumb trunk)
  hinge: { name: 'hinge', performer: { seed: 1, rates: { ...R, leanY: 90 } }, kick: { hz: 1.2, amp: 0.25, jitter: 0 }, squat: 0.6, hinge: 25, hold: 1.5, hesitate: 0.3, lean: 9, startLean: 0, reach: false, kickTime: 0 },
  seated: { name: 'seated', performer: { seed: 3, framing: 'upper', rates: { ...R, leanY: 60 } }, kick: { hz: 1.2, amp: 0.25, jitter: 0 }, fold: 30, hold: 1.5, hesitate: 0.3, lean: 9, startLean: 0, reach: true, kickTime: 0 },
};

/** The player. P = persona, G = goal. Runs in the page; must not close over anything. */
const PLAYER = function (s, t, mem, P, G) {
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const A = s.arcade;
  if (!A || !A.verb) return { tag: 'no verb', done: true };
  const V = A.verb;
  const now = performance.now();
  if (mem.seq === undefined) {
    Object.assign(mem, { seq: 0, leaps: [], cur: null, hops: 0, tierMax: 0, trialSteps: [], stage: 'start', stageAt: 0, cueLat: [], burstLat: [], rise: [], said: {}, kicksWeak: 0, kicksGood: 0, speedMax: 0, swimSpeed: 0, skipSpeed: 0, holdBest: 0 });
  }
  // ---- what the game published since the last look
  for (const e of A.bus || []) {
    if (e.seq <= mem.seq) continue;
    mem.seq = e.seq;
    const d = e.data || {};
    if (e.type === 'body:calibrated' && d.summary === undefined && mem.calMs === undefined) { mem.calMs = e.ms; mem.calT = t; }
    if (e.type === 'trial:step') mem.trialSteps.push(d.step);
    if (e.type === 'trial:done') { mem.trialDoneT = t; mem.cal = d.summary; mem.freeT = undefined; }
    if (e.type === 'event:end') mem.eventEnd = { event: d.event, number: d.number, unit: d.unit, mark: d.mark, t };
    if (e.type === 'kick') { if (d.quality < 0.3) mem.kicksWeak++; else mem.kicksGood++; }
    if (e.type === 'surge:tier' && d.direction === 'up') mem.tierMax = Math.max(mem.tierMax, d.tier);
    if (e.type === 'dive:start' && mem.squatMs) { mem.cueLat.push(Math.round(e.ms - mem.squatMs)); mem.squatMs = 0; }
    if (e.type === 'burst') { mem.cur = { tier: d.tier, coil: d.coil, power: d.power, reach: d.reach, t }; if (mem.standMs) mem.burstLat.push(Math.round(e.ms - mem.standMs)); }
    if (e.type === 'air:start' && !d.hop) { if (mem.standMs) { mem.rise.push(Math.round(e.ms - mem.standMs)); mem.standMs = 0; } if (!mem.cur) mem.cur = { tier: d.tier, coil: 0, power: 0, reach: 0, t }; }
    if (e.type === 'air:apex' && mem.cur) mem.cur.m = d.metres;
    if (e.type === 'entry' && mem.cur) {
      mem.cur.entry = d.kind; mem.cur.chain = d.chain; mem.cur.at = t;
      if ((mem.cur.m || 0) >= 0.3) {
        mem.leaps.push(mem.cur);
        if (mem.firstBreachT === undefined && mem.calT !== undefined) mem.firstBreachT = +(t - mem.calT).toFixed(1);
      }
      mem.lastEntry = { kind: d.kind, t };
      mem.cur = null;
    }
    if (e.type === 'porpoise') { mem.hops++; mem.skipSpeed = Math.max(mem.skipSpeed, d.speed); }
  }
  mem.speedMax = Math.max(mem.speedMax, s.speed);
  const fold = P.fold !== undefined;
  const stillLeaning = t < 1.6 && P.startLean;
  if (!s.body || !s.body.calibrated) return { tag: 'standing start', pose: stillLeaning ? { leanX: P.startLean } : {} };

  // the game decides in the first second whether there is a sea trial: wait for it
  if (mem.calT !== undefined && t - mem.calT < 1.3 && !V.trial) return { tag: 'settling' };
  // after the trial (or with none) a persona may play differently from how it calibrated (lazy)
  const Q = !V.trial && P.after ? Object.assign({}, P, P.after) : P;
  const squatPose = fold ? { leanY: Q.fold } : Q.hinge ? { crouch: Q.squat, leanY: Q.hinge } : { crouch: Q.squat };
  // a wide circle over the deep water south of the pier (what a guide would lead; the game has none yet).
  // A chain at surge speed covers about 65 m a leap: it needs the room.
  const cx = -10, cz = 125, far = Math.hypot(s.x - cx, s.z - cz);
  let steer = 0;
  if (far > 55) { let e = Math.atan2(cx - s.x, cz - s.z) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); steer = clamp((s.steer ?? 1) * e * 14, -7, 7); }
  const level = fold ? 0 : clamp((0 - s.pitch) * 25, -8, 8);
  const hz = Q.kick.hz * (1 + (Q.kick.jitter || 0) * Math.sin(t * 1.7 + 0.6 * Math.sin(t * 0.37)));
  const kick = { hz, amp: Q.kick.amp };
  const swim = (tag) => ({ tag, pose: { leanX: steer, leanY: level }, kick });
  // hesitation: a new instruction is acted on a moment late
  const cueKey = V.trial ? `trial:${V.trial.step}` : mem.stage;
  if (cueKey !== mem.cueKey) { mem.cueKey = cueKey; mem.cueAt = t; }
  const hesitating = t - mem.cueAt < (V.trial ? Q.hesitate : 0);

  // ---- the sea trial: do what the cue says
  if (V.trial) {
    const st = V.trial.step;
    if (hesitating && st !== 'swim') return { tag: `trial ${st} (hesitating)`, pose: mem.heldPose || {}, kick: mem.heldKick };
    let out;
    if (st === 'lean-a') out = { tag: 'trial lean', pose: { leanX: Q.lean } };
    else if (st === 'lean-b') out = { tag: 'trial lean back', pose: { leanX: -Q.lean } };
    else if (st === 'swim') out = swim('trial swim');
    else if (st === 'squat-1' || st === 'squat-2') { if (mem.cueAt === t || !mem.squatMs) mem.squatMs = mem.squatMs || now; out = { tag: `trial ${st}`, pose: squatPose }; }
    else if (st === 'up-1' || st === 'up-2') { if (!mem.standMs && st === 'up-2') mem.standMs = now; out = { tag: `trial ${st}`, pose: fold || Q.reach ? (st === 'up-2' ? { armsUp: 1 } : {}) : {} }; }
    else if (st === 'arms') out = { tag: 'trial arms', pose: V.trial.t < 1.3 ? { armsUp: 1 } : {} };
    else out = { tag: 'trial' };
    mem.heldPose = out.pose; mem.heldKick = out.kick;
    if (st !== 'squat-1' && st !== 'squat-2') mem.squatMs = 0;
    return out;
  }
  if (mem.freeT === undefined) { mem.freeT = t; mem.stage = 'kick'; mem.stageAt = t; mem.standMs = 0; mem.squatMs = 0; }
  const el = t - mem.freeT;
  const finish = (note) => ({ tag: 'done', done: true, note: mem.said.done ? undefined : (mem.said.done = note) });
  if (G.event && mem.eventEnd && t - mem.eventEnd.t > 1.5) return finish(`event ${mem.eventEnd.event}: ${mem.eventEnd.number} ${mem.eventEnd.unit}, mark ${mem.eventEnd.mark}`);
  const gateOk = G.gate !== 'breach' || (A.breach && A.breach.phase === 'sprint');

  // ---- free play
  if (G.mode === 'swim') {
    if (el > G.seconds) return finish(`swam ${G.seconds} s: top tier ${mem.tierMax}`);
    return swim('swim');
  }
  if (G.mode === 'hold') {
    if (mem.stage === 'kick') { if (t - mem.stageAt > 4 && far <= 65 && s.depthHere > 5) { mem.stage = 'hold'; mem.stageAt = t; } return swim('swim out'); }
    if (mem.stage === 'hold') { if (t - mem.stageAt > G.seconds) { mem.stage = 'up'; mem.stageAt = t; } return { tag: 'hold the dive', pose: squatPose }; }
    if (t - mem.stageAt > 4 && !G.event) return finish(`held a dive ${G.seconds} s`);
    return t - mem.stageAt > 4 ? swim('rest') : { tag: 'up' };
  }
  if (G.mode === 'skip') {
    if (mem.stage === 'kick') {
      mem.swimSpeed = Math.max(mem.swimSpeed, s.speed);
      if (V.tier >= (G.tier ?? 1) && t - mem.stageAt > 6 && far <= 65) { mem.stage = 'skip'; mem.stageAt = t; }
      return swim('build the surge');
    }
    if (t - mem.stageAt > G.seconds && !G.event) return finish(`${mem.hops} skips, top speed ${mem.skipSpeed.toFixed(1)} m/s (swimming ${mem.swimSpeed.toFixed(1)})`);
    return { tag: 'skip', pose: { leanX: steer }, dip: { hz: G.hz ?? 1.0, depth: (G.depth ?? 0.4) * (Q.dipScale ?? 1) } };
  }
  // mode 'leaps'
  if (!G.event && mem.leaps.length >= G.leaps && mem.stage !== 'air') return finish(`${mem.leaps.length} leaps: ${mem.leaps.map((l) => `${(l.m || 0).toFixed(1)} m ${l.entry}${l.chain > 1 ? ' ×' + l.chain : ''}`).join(', ')}`);
  if (!G.event && el > (G.seconds ?? 150)) return finish(`time up: ${mem.leaps.length} leaps`);
  if (mem.stage === 'kick') {
    const kicked = t - mem.stageAt;
    // with a chain in hand the next leap must begin inside the window: kick a few seconds and go, whatever the tier
    const chaining = G.chain && V.chain > 0;
    const tierOk = chaining ? true : G.tier === undefined ? kicked >= (Q.kickTime || 6) : V.tier >= G.tier || kicked > 40;
    const chainOk = chaining ? kicked >= (G.chainKick ?? 3.6) : true;
    // (with a chain in hand the dive does not wait for a straight heading)
    const placed = chaining ? far <= 90 : far <= 65 && Math.abs(steer) < 2.5;
    if (tierOk && chainOk && gateOk && kicked >= (G.minKick ?? 1.2) && placed && s.depthHere > 5 && s.phase === 'swim') {
      mem.stage = 'squat'; mem.stageAt = t; mem.squatMs = now;
      return { tag: 'squat', pose: squatPose };
    }
    return swim(`kick${G.tier !== undefined ? ' to tier ' + G.tier : ''}`);
  }
  if (mem.stage === 'squat') {
    if (t - mem.stageAt >= Q.hold) { mem.stage = 'stand'; mem.stageAt = t; mem.standMs = now; }
    return { tag: 'squat', pose: squatPose };
  }
  if (mem.stage === 'stand' || mem.stage === 'air') {
    const dtS = t - mem.stageAt;
    if (mem.stage === 'stand') {
      // a slow stander comes up in steps
      if (Q.standS && dtS < Q.standS) return { tag: 'stand (slowly)', pose: fold ? { leanY: Q.fold * (1 - dtS / Q.standS) } : { crouch: Q.squat * (1 - dtS / Q.standS) } };
      mem.stage = 'air'; mem.airAt = t;
    }
    const since = t - mem.airAt;
    const landed = mem.lastEntry && mem.lastEntry.t > mem.airAt;
    if (landed && t - mem.lastEntry.t > (G.chain ? 0.25 : (G.rest ?? 2))) { mem.stage = 'kick'; mem.stageAt = t; return swim('again'); }
    if (!landed && since > 7) { mem.stage = 'kick'; mem.stageAt = t; return swim('no leap'); }
    // arms up through the stand (the reach); a sloppy player crouches again in the air
    if (G.sloppy && s.phase === 'air' && since > 0.5) return { tag: 'crouching in the air', pose: { crouch: 0.5 } };
    return { tag: 'tall and still', pose: (Q.reach || fold) && since < 0.9 ? { armsUp: 1 } : {} };
  }
  return { tag: 'idle' };
};

/** the policy function for a persona and a goal (self-contained source) */
export function policyFor(persona, goal) {
  const P = PERSONAS[persona];
  if (!P) throw new Error(`unknown persona ${persona}`);
  return new Function('s', 't', 'mem', `const P = ${JSON.stringify(P)}; const G = ${JSON.stringify(goal)}; return (${PLAYER.toString()})(s, t, mem, P, G);`);
}

/** the common part of a score: what the persona did, with the timings */
export function summary(mem) {
  // (an event's result, when the policy ran one, is in mem.eventEnd)
  const med = (a) => (a && a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);
  const L = mem.leaps ?? [];
  return {
    'sea trial steps': (mem.trialSteps ?? []).join(' → ') || '(skipped)',
    'sea trial took (s)': mem.trialDoneT !== undefined && mem.calT !== undefined ? +(mem.trialDoneT - mem.calT).toFixed(1) : null,
    'calibration': mem.cal ? `squat ${mem.cal.squat.depth} at ${mem.cal.squat.standSpeed}/s · kick ${mem.cal.kick.depth} at ${mem.cal.kick.cadence} Hz · lean ${mem.cal.lean.left}/${mem.cal.lean.right} · ${mem.cal.framing}` : '(generic)',
    'first breach after the standing start (s)': mem.firstBreachT ?? null,
    'top tier reached': mem.tierMax ?? 0,
    'kicks: good / weak': `${mem.kicksGood ?? 0} / ${mem.kicksWeak ?? 0}`,
    leaps: L.map((l) => `tier ${l.tier} · coil ${l.coil} · power ${l.power}${l.reach ? ' +reach' : ''} · ${(l.m ?? 0).toFixed(2)} m · ${l.entry}${l.chain > 1 ? ' · chain ' + l.chain : ''}`),
    'best leap (m)': L.length ? Math.max(...L.map((l) => l.m ?? 0)) : 0,
    'longest chain': L.length ? Math.max(...L.map((l) => l.chain ?? 0)) : 0,
    'squat to cue, median (ms)': med(mem.cueLat),
    'stand to burst, median (ms)': med(mem.burstLat),
    'stand to surface (ms)': (mem.rise ?? []).join(', '),
  };
}
