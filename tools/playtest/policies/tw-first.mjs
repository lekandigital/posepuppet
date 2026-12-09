// The first five minutes, as someone who has never seen the game (09 Playtest Lab).
//
// The player does only what the screen tells them and what the help card says: stands for the
// standing start; if the game runs a trial of its own (01 The Verb's sea trial) does each step as
// its cue asks; then kicks and swims; follows the current's light when there is one (02 The
// Current); and every so often tries the one thing the help card promises, a breach, the way the
// build in hand describes it (dive and climb fast at the Keel tag; squat and stand fast once the
// verb exists). It never presses a key.
//
// It is written at the reference form: play it as the Newcomer (the scenario does) and the
// persona makes it shallow, slow, uneven and hesitant.
//
//   node tools/playtest/play.mjs tidewater --policy=tw-first --inject --persona=newcomer
//
// What it records: seconds from the first frame to "upright", to the first kick the game counted,
// to the first surge tier (when the build has tiers), and to the first breach.
export default {
  name: 'tw-first',
  describe: 'A first-time player: the standing start, whatever trial the game runs, kicking, following what is on screen, and trying for a first breach. No keys.',
  seconds: 300,
  flags: 'assist=full',
  state: ['verb', 'current', 'bus'],
  policy: function (s, t, mem) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const A = s.arcade || {};
    if (mem.f === undefined) mem.f = { upright: null, kick: null, tier: null, breach: null, breachM: null, tries: 0, trial: [], kicks0: s.kicks, breaches0: s.breaches, seq: 0, stage: 'swim', stageAt: 0, followed: 0 };
    const F = mem.f;
    for (const e of A.bus || []) {
      if (e.seq <= F.seq) continue; F.seq = e.seq;
      if (e.type === 'surge:tier' && e.data && e.data.direction === 'up' && F.tier === null) F.tier = +t.toFixed(1);
      if ((e.type === 'air:apex' || e.type === 'jump') && e.data && e.data.metres >= 0.3 && F.breach === null) { F.breach = +t.toFixed(1); F.breachM = e.data.metres; }
      if (e.type === 'trial:step' && e.data) F.trial.push(e.data.step);
    }
    if (s.kicks > F.kicks0 && F.kick === null) F.kick = +t.toFixed(1);
    if (s.breaches > F.breaches0 && F.breach === null) { F.breach = +t.toFixed(1); }
    // the standing start: stand until the game says it has "upright". (In the first frames the game has not yet
    // seen a body at all: that is not "ready". A keyboard player has no body and no standing start.)
    const keysOnly = !!(mem.lab && mem.lab.persona && mem.lab.persona.keys);
    if (!keysOnly && !(s.body && s.body.calibrated)) return { tag: 'standing start' };
    if (F.upright === null) { F.upright = +t.toFixed(1); return { tag: 'ready', note: keysOnly ? 'no body: playing by keys' : `the game took "upright" after ${t.toFixed(1)} s` }; }
    if (F.breach !== null && !F.said) { F.said = true; return { tag: 'first breach', note: `first breach ${F.breach} s after the first frame${F.breachM ? ` (${F.breachM.toFixed(1)} m)` : ''}` }; }
    if (F.breach !== null && t > F.breach + 6) return { tag: 'done', done: true };

    // ---- the game's own trial (01): do what each step's cue asks
    const V = A.verb;
    if (V && V.trial) {
      const st = V.trial.step;
      if (st === 'lean-a') return { tag: 'trial: lean', pose: { leanX: 9 } };
      if (st === 'lean-b') return { tag: 'trial: lean the other way', pose: { leanX: -9 } };
      if (st === 'squat-1' || st === 'squat-2') return { tag: `trial: ${st}`, pose: { crouch: 0.6 } };
      if (st === 'up-1' || st === 'up-2') return { tag: `trial: ${st}` };
      if (st === 'arms') return { tag: 'trial: arms', pose: V.trial.t < 1.3 ? { armsUp: 1 } : {} };
      return { tag: 'trial: swim', pose: {}, kick: { hz: 1.2, amp: 0.25 } };
    }

    // ---- where to swim: the current's light when there is one, else out into the deep of the bay and round
    const cur = A.current && A.current.aim ? A.current.aim : null;
    if (cur) F.followed++;
    const cx = cur ? cur.x : -10, cz = cur ? cur.z : 125;
    const far = Math.hypot(s.x - cx, s.z - cz);
    let steer = 0;
    if (cur || far > 45) { let e = Math.atan2(cx - s.x, cz - s.z) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); steer = clamp((s.steer ?? 1) * e * 14, -8, 8); }
    const depth = -s.y, level = clamp(((depth < 1.2 ? 0.1 : depth > 3 ? -0.15 : 0) - s.pitch) * 25, -8, 8);
    const kick = { hz: 1.2, amp: 0.25 };
    const swim = (tag) => ({ tag, pose: { leanX: steer, leanY: level }, kick });
    const el = t - F.upright;
    const deep = (s.depthHere ?? 0) > 6;

    // ---- trying for a breach, every twenty seconds or so of swimming, in deep water
    if (F.stage === 'swim') {
      if (el > 12 && t - F.stageAt > (F.tries ? 18 : 6) && deep && Math.abs(steer) < 4 && s.phase !== 'air') { F.stage = V ? 'squat' : 'dive'; F.stageAt = t; F.tries++; }
      return swim(cur ? 'following the light' : 'swimming');
    }
    if (F.stage === 'squat') { // the verb: squat to dive, hold, stand fast
      if (t - F.stageAt > 1.6) { F.stage = 'stand'; F.stageAt = t; }
      return { tag: 'squat (dive)', pose: { crouch: 0.6 } };
    }
    if (F.stage === 'stand') { if (t - F.stageAt > 3.5) { F.stage = 'swim'; F.stageAt = t; } return { tag: 'stand tall' }; }
    if (F.stage === 'dive') { // the help card at the Keel tag: "Dive, then climb fast: Breach"
      // down to five and a half metres (or as deep as there is room, or six seconds), nose well down
      const room = (s.depthHere ?? 99) - depth;
      if (depth > 5.5 || room < 1.5 || t - F.stageAt > 6) { F.stage = 'climb'; F.stageAt = t; }
      return { tag: 'dive (lean forward)', pose: { leanX: steer * 0.3, leanY: clamp((0.7 - s.pitch) * 25, -8, 10) }, kick };
    }
    if (F.stage === 'climb') {
      // "climb fast": lean back hard, and the card's other line, "Both hands forward: a burst of speed"; held until
      // the dolphin is out of the water or eight seconds have gone. (The first version of this policy climbed for
      // three seconds without the burst and never left the water, as Regular or as Newcomer: the tour's own way,
      // which this now is, breaches in under three seconds as Regular. Found in the baseline of 2026-12-09.)
      if (s.phase === 'air' || t - F.stageAt > 8) { F.stage = 'swim'; F.stageAt = t; }
      return { tag: 'climb fast (lean back, hands forward)', pose: { leanY: clamp((-0.9 - s.pitch) * 25, -8, 10), handsFwd: 1 }, kick };
    }
    return swim('swimming');
  },
  score({ mem, lab }) {
    const F = mem.f || {};
    const out = {
      'to "upright" (s)': F.upright, 'to the first counted kick (s)': F.kick, 'to the first surge tier (s)': F.tier ?? 'this build has no tiers', 'to the first breach (s)': F.breach, 'first breach (m)': F.breachM ?? null,
      'tries at a breach': F.tries, 'trial steps the game ran': (F.trial || []).join(' → ') || 'none', 'steps spent following the current\'s light': F.followed || 0,
      'longest stretch with nothing on screen to do or follow (s)': lab ? lab.dead.longestS : null,
    };
    const fails = [];
    if (F.upright === null) fails.push('the game never took "upright"');
    if (F.kick === null) fails.push('no kick was ever counted');
    if (F.breach === null) fails.push('no breach in the time allowed');
    else if (F.breach - (F.upright ?? 0) > 90) fails.push(`the first breach came ${Math.round(F.breach - F.upright)} s after "upright" (the target is under 90)`);
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : `PASS: upright at ${F.upright} s, first kick counted at ${F.kick} s, first breach ${Math.round(F.breach - F.upright)} s after "upright"`;
    return out;
  },
};
