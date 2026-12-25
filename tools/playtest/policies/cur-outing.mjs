// A whole outing, by body, from the standing start to the ending: the player follows today's
// current (the light on the water, with Luma at its head), goes through every gate it is offered,
// does what each event asks, takes the rests as rests, glides home, and raises both arms to close
// the ending. No key is pressed.
//
// The player sees only what a person sees: where the light leads next (the game says where the
// ribbon's next turn is), the gate, the one line of cue, Luma. It is given no map.
//
//   --flags=length=dip|swim|voyage        which outing (default: swim)
//   --flags=persona=newcomer|regular|tired|chaser   who is playing (default: regular)
//   --flags=events=narrows,escort         offer only these events
//   --date=2026-12-25                      which day's current
//
// Personas (docs/arcade/design/GAMEPLAY_VALIDATION.md): Newcomer kicks shallow, slow and unevenly
// and hesitates at every gate; Regular is the reference form at a steady 1.2 a second; Tired is
// Regular for five minutes, then a third slower and shallower, and lets the hard events go by;
// Chaser kicks deep and fast. (09 Playtest Lab owns the personas proper; these are the same limits,
// applied inside this policy until its own arrive.)
//
// cur-decline.mjs, cur-wander.mjs and cur-week.mjs are this policy with a different `goal`.
export default {
  name: 'cur-outing',
  describe: 'Play a whole outing by body: follow the current and Luma, take every event, rest in the rests, glide home, close the ending by raising both arms.',
  seconds: 1500,
  // (only what is needed every step is sampled; the ending, the tide and the log are read once, when the ending is up)
  // (and of that, only `current`: markers, the prompt and the clock are read when a step needs them)
  state: ['current'],
  goal: { decline: 'none', wander: false, days: 1 },
  policy: function (s, t, mem, goal) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const A = s.arcade;
    if (!A) return { tag: 'no arcade layer', done: true };
    const C = A.current;
    if (!C) return { tag: 'no director in this build', done: true };
    // what is not sampled every frame, read when wanted
    const more = (name) => { const W = window.__ARCADE; return W ? W.state([name])[name] : null; };
    if (mem.init === undefined) {
      mem.init = true;
      // A long run: the harness keeps a sample of the game's state for every frame drawn, and a
      // quarter of an hour of them is more than the page can hand back when the Mac is short of
      // memory (two runs were lost that way on 2026-12-09). Its in-page sampler can keep one frame
      // in N: one in ten is kept here (about five a second). Every frame's time is still recorded,
      // and the policy itself still sees the game every step.
      if (window.__PLAYTEST && window.__PLAYTEST.start) window.__PLAYTEST.start(undefined, goal.sampleEvery || 10);
      const q = new URLSearchParams(location.search);
      mem.persona = q.get('persona') || goal.persona || 'regular';
      mem.outings = []; mem.day = 0; mem.notes = 0; mem.maxWait = 0; mem.noLight = 0; mem.noLightMax = 0; mem.dead = 0; mem.deadMax = 0;
      mem.lastT = t; mem.offers = 0; mem.accepted = 0; mem.declinedByMe = 0; mem.strayed = 0; mem.cues = []; mem.lumaModes = {}; mem.lumaFar = 0; mem.lumaAhead = 0; mem.lumaSamples = 0;
      mem.gateSeen = -1; mem.gateAt = 0; mem.declineThis = false; mem.wanderDone = false; mem.dropDone = false; mem.finishKey = false;
    }
    const dt = Math.max(0, t - mem.lastT); mem.lastT = t;
    // ---- who is playing
    const P = {
      newcomer: { hz: 0.95, amp: 0.16, jitter: 0.25, easy: 0.8, hard: 1.15, hesitate: 1.6, gain: 15 },
      regular: { hz: 1.2, amp: 0.25, jitter: 0, easy: 0.95, hard: 1.5, hesitate: 0.3, gain: 20 },
      tired: { hz: 1.2, amp: 0.25, jitter: 0.05, easy: 0.95, hard: 1.5, hesitate: 0.5, gain: 20 },
      chaser: { hz: 1.45, amp: 0.3, jitter: 0, easy: 1.0, hard: 1.9, hesitate: 0.2, gain: 22 },
    }[mem.persona] || { hz: 1.2, amp: 0.25, jitter: 0, easy: 0.95, hard: 1.5, hesitate: 0.3, gain: 20 };
    const played = mem.outStart !== undefined ? t - mem.outStart : 0;
    const spent = mem.persona === 'tired' && played > 300;
    const fade = spent ? 0.67 : 1;
    const wobble = 1 + P.jitter * Math.sin(t * 0.83) * Math.sin(t * 0.31 + 1);
    const kickAt = (hz) => ({ hz: clamp(hz * fade * wobble, 0.5, 2.4), amp: P.amp * fade });
    // ---- the outing's own clock, looked at once a second while one runs (2026-12-25: what the countdown did through a hand-over)
    try {
      const dir = window.__ARCADE.director || window.__ARCADE.current, c = dir && dir.clock ? dir.clock() : null;
      if (c && (c.state === 'running' || c.state === 'waiting') && typeof c.remainingSec === 'number' && (mem.clockAt === undefined || t - mem.clockAt >= 1)) {
        const k = mem.clock || (mem.clock = { looks: 0, first: c.remainingSec, total: c.totalSec, rose: 0, fellMost: 0, fellAt: null, last: null, lastT: null });
        if (k.last !== null) { const fell = (k.last - c.remainingSec) - (t - k.lastT); if (c.remainingSec > k.last + 0.6) k.rose++; if (fell > k.fellMost) { k.fellMost = +fell.toFixed(1); k.fellAt = +(t - (mem.outStart ?? t)).toFixed(0); } }
        k.looks++; k.last = c.remainingSec; k.lastT = t; mem.clockAt = t;
      }
    } catch (e) { /* a build without the clock */ }

    // ---- (cur-freeflight) a body that asks nothing is chosen before anything else, the way a menu
    // will choose it (07 builds the chooser, which calls the fleet's board(id)): before the standing start
    if (goal.freeflight && mem.ff === undefined) {
      const W = window.__ARCADE;
      const log = W.state(['log', 'flags']);
      const ok = !!W.fleet.board(goal.freeflight.craft);
      mem.ff = { stage: ok ? 'air1' : 'none', boarded: ok, chapter: log.log ? log.log.chapter : null, openBay: log.log ? log.log.openBay : null, air1: null, air2: null, n: 0 };
    }

    // ---- the standing start
    if (s.body && s.body.source !== 'none' && !s.body.calibrated) return { tag: `standing start (${s.body.phase})` };
    if (mem.outStart === undefined) { mem.outStart = t; return { tag: 'ready', note: `the game took "upright" after ${t.toFixed(1)} s; persona ${mem.persona}` }; }

    // ---- the ending: read it, then both arms up
    if (A.card === 'ending') {
      if (mem.endAt === undefined) {
        mem.endAt = t;
        // read what the game says of the outing, once (this is the game's own report, not a hook into it)
        const R = window.__ARCADE.state(['ending', 'outing', 'tide', 'log', 'marks', 'today', 'sealegs']);
        const E = R.ending || {}, last = (R.outing && R.outing.last) || {};
        mem.outings.push({ day: (more('clock') || {}).date || '', seconds: +(t - mem.outStart).toFixed(1), ending: E, last, tide: R.tide, log: R.log, marks: R.marks, today: R.today, sealegs: R.sealegs, hour: R.outing ? R.outing.hour : null, conditions: R.outing ? R.outing.conditions : null });
        // (the director's own record of it, and what its clock did: from 2026-12-25)
        const K = mem.clock; mem.clock = undefined; mem.clockAt = undefined;
        const own = last.plannedSec !== undefined ? `; the director's record: ended by "${last.by}", planned ${last.plannedSec} s, ran ${last.ranSec} s, ${last.clockLeft} s left on its clock, way home trimmed ${last.homeTrim ?? 0} s, put down ${JSON.stringify(last.dropped || [])}` : '';
        const clk = K ? `; its countdown, ${K.looks} looks a second apart: began at ${K.first} of ${K.total} s, rose ${K.rose} times, last read ${K.last} s, and the most it fell beyond the time that passed between two looks was ${K.fellMost} s (${K.fellAt} s in)` : '';
        return { tag: 'the ending', note: `the ending is up after ${(t - mem.outStart).toFixed(0)} s: ${E.title || '?'}; ${(last.results || []).length} events finished, ${last.declined || 0} declined${own}${clk}` };
      }
      // arms down for a moment (reading it), then both up
      if (t - mem.endAt < 4.5) return { tag: 'reading the ending' };
      return { tag: 'both arms up (close the ending)', pose: { armsOut: 1, armsUp: 1 } };
    }
    if (mem.endAt !== undefined) {
      // the card has closed
      mem.closedBy = 'arms';
      mem.endAt = undefined;
      mem.day++;
      if (mem.day >= (goal.days || 1)) return { tag: 'done', done: true, note: `the ending closed when both arms were raised; ${mem.outings.length} outing(s) played` };
      // a week: the next day's current (the game's clock is moved on; nothing else is touched)
      const gap = goal.gaps && goal.gaps[mem.day] ? goal.gaps[mem.day] : 1;
      const cur = window.__ARCADE && window.__ARCADE.current;
      const date = cur ? cur.nextDay(gap) : '';
      mem.outStart = t; mem.gateSeen = -1;
      return { tag: 'next day', note: `the clock moved on ${gap} day(s) to ${date}` };
    }

    // ---- (cur-freeflight) in the air: fly where one likes, and write down anything the game asks
    if (goal.freeflight && mem.ff && (mem.ff.stage === 'air1' || mem.ff.stage === 'air2')) {
      const F = mem.ff, W = window.__ARCADE, K = A.mode === 'arcade' ? A.craft : null, G = goal.freeflight;
      // (what the policy sees is a reaction time old: for a moment after boarding it still shows the dolphin)
      if (!K || K.id !== G.craft) {
        if (F.waitK === undefined) F.waitK = t;
        if (t - F.waitK < 2) return { tag: 'taking wing' };
        F.stage = 'lost';
        return { tag: 'not aboard the flyer', note: `expected to be flying the ${G.craft}; mode ${A.mode}` };
      }
      F.waitK = undefined;
      if (!F[F.stage]) {
        F[F.stage] = { t0: t, clock0: C.t || 0, phase0: C.phase, i0: C.i, along0: C.along, active0: A.session.activeSec, kicks0: A.session.kicks, beats0: K.beats || 0, left: { x: s.x, z: s.z }, asked: [], phases: {}, aside: 0, notAside: 0, free: 0, out: 0, bide: 0, steps: 0, lumaFarthest: 0, clockMoved: 0, overLand: 0, far: 0, activeFlap: 0, activeGlide: 0, chapterLine: 0, landing: false };
        return { tag: F.stage === 'air1' ? 'in the air before setting off' : 'taking wing in the middle of the outing', note: F.stage === 'air1' ? `chose the ${G.craft} before the standing start was over (log chapter ${F.chapter}, open bay ${F.openBay}); the current is ${C.phase}` : `chose the ${G.craft} ${C.segT} s into a ${C.kind} (the outing's clock reads ${C.t} s)` };
      }
      const R = F[F.stage], el = t - R.t0, H = W.state(['hud']).hud || {};
      // anything that asks, offers a target, times, or ends
      const ask = (what) => { if (R.asked.length < 12 && R.asked.indexOf(what) < 0) R.asked.push(what); };
      if (C.cue) ask(`cue: ${C.cue}`);
      if (H.cue && H.cue.text) ask(`cue slot: ${H.cue.text}`);
      for (const key of Object.keys(H.number || {})) ask(`number: ${key}`);
      if (A.card && A.card !== 'none') ask(`card: ${A.card}`);
      for (const m of more('markers') || []) if (m.id.indexOf('cur:gate') === 0 || m.id === 'cur:home') ask(`marker: ${m.id}`);
      if (C.run) ask(`event running: ${C.run.id}`);
      if (H.prompt && /later page of the log/.test(H.prompt.text || '') && /flyer/i.test(H.prompt.text)) R.chapterLine++;
      R.steps++; R.phases[C.phase] = (R.phases[C.phase] || 0) + 1;
      if (C.aside) R.aside++; else R.notAside++;
      if (C.free) R.free++;
      if (el > 3) { if (C.out) R.out++; if (C.luma && C.luma.mode === 'bide') R.bide++; R.n3 = (R.n3 || 0) + 1; if (C.luma) R.lumaFarthest = Math.max(R.lumaFarthest, Math.hypot(C.luma.x - R.left.x, C.luma.z - R.left.z)); }
      R.clockMoved = Math.max(R.clockMoved, Math.abs((C.t || 0) - R.clock0));
      if (K.overLand) R.overLand += dt;
      R.far = Math.max(R.far, Math.hypot(K.x - R.left.x, K.z - R.left.z));
      // where to: a round of the bay that crosses the shore, then back to where the water was left
      const span = F.stage === 'air1' ? G.first : G.second;
      const round = [[20, 140], [-70, 165], [-150, 95], [-125, -15], [-45, -75], [70, -45], [80, 60], [40, 120]];
      const to = (x, z) => { let e = Math.atan2(x - K.x, z - K.z) - K.psi; e = Math.atan2(Math.sin(e), Math.cos(e)); return clamp(e * 22, -12, 12); };
      const flapping = el < span * 0.4;
      if (flapping) R.activeFlap = A.session.activeSec - R.active0; else R.activeGlide = A.session.activeSec - R.active0 - R.activeFlap;
      if (el < span) {
        const w = round[Math.min(round.length - 1, R.wp || 0)];
        if (Math.hypot(w[0] - K.x, w[1] - K.z) < 28) R.wp = ((R.wp || 0) + 1) % round.length;
        // wing beats for the first two-fifths (active minutes, honestly counted), then a glide with the arms in
        return flapping ? { tag: 'flying: beating', pose: { leanX: to(w[0], w[1]), armsOut: 1, armsUp: 0.5 }, flap: { hz: 0.8, amp: 0.45 } } : { tag: 'flying: gliding', pose: { leanX: to(w[0], w[1]) } };
      }
      // back over open water, and down: a dolphin again where one comes down
      const home = F.stage === 'air1' ? { x: 4, z: 96 } : R.left;
      if (Math.hypot(home.x - K.x, home.z - K.z) > 26 && el < span + 90) return { tag: 'flying back to the water', pose: { leanX: to(home.x, home.z) } };
      R.kicks = A.session.kicks - R.kicks0; R.beats = (K.beats || 0) - R.beats0; R.seconds = +el.toFixed(1);
      R.clockEnd = C.t || 0; R.phaseEnd = C.phase;
      W.fleet.leave(true);
      F.landedAt = t;
      const was = F.stage;
      F.stage = was === 'air1' ? 'swim1' : 'swim2';
      return { tag: 'down into the water', note: `${R.seconds} s in the air (${Math.round(R.far)} m from where the water was left, ${Math.round(R.overLand)} s over land, ${R.beats} wing beats): asked ${R.asked.length ? R.asked.join(' | ') : 'nothing'}; the current was ${Object.keys(R.phases).join('/')}, its clock moved ${R.clockMoved.toFixed(1)} s; Luma bided ${R.n3 ? Math.round((100 * R.bide) / R.n3) : 0} % of the time, never more than ${Math.round(R.lumaFarthest)} m from there` };
    }
    if (goal.freeflight && mem.ff && (mem.ff.stage === 'swim1' || mem.ff.stage === 'swim2')) {
      const F = mem.ff;
      // what the current does once they are in the water again (looked at for a few seconds, then play goes on)
      const key = F.stage === 'swim1' ? 'after1' : 'after2';
      if (!F[key]) F[key] = { started: false, resumed: false, lumaCame: -1 };
      const el = t - F.landedAt;
      if (C.phase !== 'offered' && C.phase !== 'none') F[key].started = true;
      if (!C.aside) F[key].resumed = true;
      if (F[key].lumaCame < 0 && C.luma && C.luma.mode !== 'bide') F[key].lumaCame = +el.toFixed(1);
      // the second flight: in the middle of the first rest
      if (F.stage === 'swim1' && C.phase === 'easy' && C.kind === 'rest' && C.segT > 5 && A.mode === 'dolphin') {
        const ok = !!window.__ARCADE.fleet.board(goal.freeflight.craft);
        F.stage = ok ? 'air2' : 'none';
        return { tag: 'taking wing', note: ok ? 'boarded the flyer in the middle of a rest' : 'could NOT board the flyer in the middle of a rest' };
      }
    }

    // ---- what the player can see, kept for the report
    if (C.cue && mem.cues[mem.cues.length - 1] !== C.cue) mem.cues.push(C.cue);
    if (C.gate && !C.gate.open && Math.hypot(C.gate.x - s.x, C.gate.z - s.z) < 30) mem.maxWait = Math.max(mem.maxWait, C.waitMax || 0);
    const lit = (C.motes || 0) > 0 || C.phase === 'event';
    mem.noLight = lit ? 0 : mem.noLight + dt; mem.noLightMax = Math.max(mem.noLightMax, mem.noLight);
    // "nothing to do or look at": no light to follow, no event, no cue, and Luma nowhere near
    const lumaD = C.luma ? Math.hypot(C.luma.x - s.x, C.luma.z - s.z) : 999;
    const something = lit || !!C.cue || lumaD < 40;
    mem.dead = something ? 0 : mem.dead + dt; mem.deadMax = Math.max(mem.deadMax, mem.dead);
    if (C.luma) { mem.lumaModes[C.luma.mode] = (mem.lumaModes[C.luma.mode] || 0) + dt; mem.lumaSamples++; if (lumaD > 45) mem.lumaFar += dt; }
    // (Luma coming back for a player who wandered is noticed whenever it is seen from the moment they
    // leave, not only inside the wander's own seconds: she sets off 3.5 s after they are 34 m off the
    // way, and in one play that was half a second after the wander's sixteen were up)
    if (C.luma && C.luma.mode === 'return' && mem.wanderAt !== undefined) mem.lumaReturned = true;

    // ---- steering toward a point, at a depth
    const steer = (x, z, wantDepth) => {
      let e = Math.atan2(x - s.x, z - s.z) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
      const depth = -s.y;
      let wantPitch = clamp((wantDepth - depth) * 0.22, -0.55, 0.55);
      if (s.depthHere != null && s.depthHere - depth < 1.5 && wantPitch > 0) wantPitch = -0.1; // never nose into the sand
      return { leanX: clamp((s.steer ?? 1) * e * P.gain, -12, 12), leanY: clamp((wantPitch - s.pitch) * 25, -8, 10), e };
    };
    const aim = C.aim;
    const phase = C.phase;
    if (phase === 'none') {
      // free swim after an ending that was not closed by this policy
      return { tag: 'no current', pose: { leanX: 2 }, kick: kickAt(P.easy) };
    }

    // ---- a wander (cur-wander): leave the current during a rest, and come back
    if (goal.wander && phase === 'easy' && C.kind === 'rest' && !mem.wanderDone) {
      // (at right angles to the way the current leads, not to the way the player happens to face: the
      // first wander run turned from its own heading, which ran along the new stretch, and got 14 m off)
      if (mem.wanderAt === undefined) { mem.wanderAt = t; mem.wanderAlong = C.along; mem.wanderYaw = (aim ? Math.atan2(aim.x - s.x, aim.z - s.z) : s.yaw) + 1.6; return { tag: 'wandering off', note: `leaving the current in a rest (it had led ${C.along} m of ${C.legLength})` }; }
      if (t - mem.wanderAt < 20) {
        mem.strayed = Math.max(mem.strayed, C.off || 0);
        if (C.luma && C.luma.mode === 'return') mem.lumaReturned = true;
        const x = s.x + Math.sin(mem.wanderYaw) * 30, z = s.z + Math.cos(mem.wanderYaw) * 30;
        const st = steer(x, z, 1.6);
        return { tag: 'wandering off', pose: { leanX: st.leanX, leanY: st.leanY }, kick: kickAt(P.hz) };
      }
      mem.wanderDone = true;
      mem.waited = C.along >= mem.wanderAlong - 1 && C.kind === 'rest';
      return { tag: 'coming back', note: `wandered ${mem.strayed} m off the current for 20 s; it ${mem.waited ? 'waited where it was' : 'did NOT wait'}; Luma ${mem.lumaReturned ? 'came back for the player' : 'did not come back'}` };
    }
    // (cur-wander) the camera loses the player for three seconds, once, in the middle of an event
    if (goal.wander && phase === 'event' && !mem.dropDone && C.run && C.run.t > 6) {
      if (mem.dropAt === undefined) { mem.dropAt = t; return { tag: 'tracking lost', note: 'the camera loses the player for 3 s during an event', dropout: true }; }
      if (t - mem.dropAt < 3) return { tag: 'tracking lost', dropout: true };
      mem.dropDone = true;
    }
    // (cur-wander) Finish, pressed in the middle of things (the button on the bar; End is its key)
    if (goal.finishAt && !mem.finishKey && played > goal.finishAt) { mem.finishKey = true; return { tag: 'Finish', key: 'End', note: `pressed Finish ${played.toFixed(0)} s in, during ${phase}${C.event ? ' (' + C.event + ')' : ''}` }; }

    if (phase === 'offered') return { tag: 'waiting for the current', kick: kickAt(P.easy) };

    // Swim by a gate: a boat's length outside the post. First to a point abreast of the gate and 13 m
    // to its side, and only once past its line on beyond it. (Steering straight for a point beyond
    // the gate from close in front of it crossed the line inside the post, which is a yes: the
    // first decline run took an event it meant to leave.)
    const swimBy = (g, name) => {
      const side = 13;
      const fx = Math.sin(g.psi), fz = Math.cos(g.psi), rx = Math.cos(g.psi), rz = -Math.sin(g.psi);
      const ahead = (s.x - g.x) * fx + (s.z - g.z) * fz, across = (s.x - g.x) * rx + (s.z - g.z) * rz;
      const out = Math.abs(across) > 9.5;
      const px = g.x + rx * side + fx * (ahead > -2 || out ? 45 : -1), pz = g.z + rz * side + fz * (ahead > -2 || out ? 45 : -1);
      const st = steer(px, pz, 1.6);
      return { tag: `swimming past ${name}`, pose: { leanX: st.leanX, leanY: st.leanY }, kick: kickAt(P.hz) };
    };
    // Which gate this is, and whether this player means to leave it (decided once, when it is first seen)
    const meet = (index, event) => {
      if (mem.gateSeen === index) return;
      mem.gateSeen = index; mem.gateAt = -1; mem.offers++;
      const n = mem.offers;
      mem.declineThis = goal.decline === 'all' || (goal.decline === 'odd' && n % 2 === 1) || (spent && (event === 'against-the-tide' || event === 'breach-line' || event === 'porpoise-sprint'));
    };

    // ---- the gate: through it, or (cur-decline) past it. (As a swimmer: a boat's gate is rowed
    // through, further down. The first hand-over run boarded the boat and then steered the dolphin
    // it had left at the gate, and sat at the float for a quarter of an hour.)
    if (phase === 'gate' && C.gate && A.mode !== 'arcade') {
      const g = C.gate;
      meet(C.i, C.event);
      if (C.target) {
        // the humpback: come up beside her (or, declining, swim on)
        if (mem.declineThis) { const st = steer(s.x + Math.sin(s.yaw + 0.6) * 40, s.z + Math.cos(s.yaw + 0.6) * 40, 1.6); return { tag: 'letting her pass', pose: { leanX: st.leanX, leanY: st.leanY }, kick: kickAt(P.easy) }; }
        const st = steer(C.target.x, C.target.z, clamp(-C.target.y, 1.5, 9));
        return { tag: 'to the humpback', pose: { leanX: st.leanX, leanY: st.leanY }, kick: kickAt(P.hz) };
      }
      if (!g.open) {
        // wait where Luma is playing: ease toward the gate and idle short of it
        const d = Math.hypot(g.x - s.x, g.z - s.z);
        const st = steer(g.x - Math.sin(g.psi) * 12, g.z - Math.cos(g.psi) * 12, 1.6);
        return { tag: 'waiting for the gate', pose: { leanX: st.leanX, leanY: st.leanY }, kick: d > 22 ? kickAt(P.easy) : undefined };
      }
      if (mem.gateAt < 0) { mem.gateAt = t; return { tag: 'the gate is open', note: `${C.event} is offered (rest so far ${C.restT} s, needed ${C.restNeed} s)` }; }
      // a newcomer looks at it for a moment first
      if (t - mem.gateAt < P.hesitate) return { tag: 'looking at the gate', kick: kickAt(P.easy) };
      if (mem.declineThis) {
        return swimBy(g, C.event);
      }
      // Through the middle, and on: for the gate's middle until about on its axis (within three
      // metres of it), and only then on through. (Aiming on from anywhere within nine metres, as
      // first written, took a swimmer who came to the gate from one side across its line outside
      // the post: the event was "declined" by a player who meant to take it, in both worlds on
      // 2026-12-20.) A person steers between two posts they can see; this does the same.
      const gfx = Math.sin(g.psi), gfz = Math.cos(g.psi);
      const offAxis = Math.abs((s.x - g.x) * gfz - (s.z - g.z) * gfx), gAhead = (s.x - g.x) * gfx + (s.z - g.z) * gfz;
      const on = offAxis < 3 || gAhead > 1;
      const tx = on ? g.x + gfx * 20 : g.x, tz = on ? g.z + gfz * 20 : g.z;
      const st = steer(tx, tz, 1.6);
      return { tag: `through the gate (${C.event})`, pose: { leanX: st.leanX, leanY: st.leanY }, kick: kickAt(P.hz) };
    }

    // ---- at the float: board, or step off, with both arms
    if (phase === 'board') {
      // (aboard the wrong craft: give her up where she lies, as Backspace does, and come again)
      if (A.mode === 'arcade') { if (C.want && A.craft && A.craft.id !== C.want) return { tag: `aboard the wrong craft (${A.craft.id}): giving her up`, key: 'Backspace', note: `boarded the ${A.craft.id}, the current is waiting for the ${C.want}` }; return { tag: 'aboard' }; }
      if (aim && Math.hypot(aim.x - s.x, aim.z - s.z) > 6 && !mem.armsUpAt) { const st = steer(aim.x, aim.z, 1.2); return { tag: 'to the float', pose: { leanX: st.leanX, leanY: st.leanY }, kick: Math.hypot(aim.x - s.x, aim.z - s.z) > 22 ? kickAt(P.hz) : { hz: 0.7, amp: 0.2 } }; }
      // Both arms go up only when the craft on offer is the one the current is waiting for: the
      // float's craft lie side by side, and the arms board whichever was on offer when they rose
      // (the first hand-over runs boarded a seaplane that was on offer a second before the rowboat).
      if (A.near && (!C.want || A.near === C.want)) { if (!mem.armsUpAt) mem.armsUpAt = t; return { tag: `both arms up (board the ${A.near})`, pose: { armsOut: 1, armsUp: 1 } }; }
      mem.armsUpAt = 0;
      // level with her along the float: ease to the place the current marks, and wait for her to be the one on offer
      if (aim && Math.hypot(aim.x - s.x, aim.z - s.z) > 2.5) { const st = steer(aim.x, aim.z, 1.2); return { tag: `alongside, easing level with the ${C.want || 'boat'}${A.near ? ` (the ${A.near} is on offer)` : ''}`, pose: { leanX: st.leanX, leanY: st.leanY }, kick: { hz: 0.7, amp: 0.2 } }; }
      return { tag: `alongside, waiting for the ${C.want || 'boat'} to be on offer${A.near ? ` (the ${A.near} is)` : ''}`, kick: { hz: 0.6, amp: 0.15 } };
    }
    mem.armsUpAt = 0;
    const boat = A.mode === 'arcade' ? A.craft : null;
    if (boat) {
      // Rowing, as Keel's own rowing policy does it (tw-row.mjs, which passes): reach-and-pull
      // strokes; a rowed boat turns AWAY from the lean; out from behind the float by its west end
      // before heading anywhere; home to a point beside her berth, easy strokes in, let her run
      // down, both arms up. (The first three hand-over runs: steered the dolphin it had left; boarded
      // the seaplane beside her; leaned the wrong way and rowed at the float for a quarter of an hour.)
      const berth = (A.berths || {})[boat.id] || { x: boat.x, z: boat.z };
      const to = (x, z) => { let e = Math.atan2(x - boat.x, z - boat.z) - boat.psi; e = Math.atan2(Math.sin(e), Math.cos(e)); return { e, lean: clamp(-e * 22, -12, 12) }; };
      if (mem.boatId !== boat.id) { mem.boatId = boat.id; mem.boatT = t; mem.landSide = undefined; mem.stopT = undefined; }
      if (t - mem.boatT < 2) return { tag: 'settling in the boat' };
      if (phase === 'ashore') {
        if (mem.landSide === undefined) mem.landSide = boat.z > berth.z + 4 ? 1 : -1;
        const home = { x: berth.x - 9, z: mem.landSide > 0 ? berth.z + 9.5 : berth.z - 5 };
        const st = to(home.x, home.z), dh = Math.hypot(home.x - boat.x, home.z - boat.z);
        if (dh < 9 || mem.stopT !== undefined) {
          if (mem.stopT === undefined) mem.stopT = t;
          if (boat.speed > 1.2 && t - mem.stopT < 20) return { tag: 'easy: running down', pose: { crouch: boat.speed > 2 ? 0.7 : 0 } };
          return { tag: 'both arms up (step off)', pose: { armsOut: 1, armsUp: 1 } };
        }
        if (dh < 30) {
          if (Math.abs(st.e) > 0.5 && boat.speed > 0.8) return { tag: 'swinging round on a trailed blade', pose: { leanX: st.lean > 0 ? 12 : -12 } };
          return { tag: 'easy strokes in', pose: { leanX: st.lean }, row: { spm: 18, amp: 0.6 } };
        }
        return { tag: 'rowing home', pose: { leanX: st.lean }, row: { spm: 24, amp: 1 } };
      }
      mem.stopT = undefined; mem.landSide = undefined;
      // clear the float first: west along its shore side, then out
      const clear = boat.x < 9 || boat.z > 4 || t - mem.boatT > 42;
      // For the middle of her gate; from six metres out, straight on through it and out the other
      // side, from whichever side she has come to it (a rowed boat turns in a wide arc: a gate is
      // entered from either side). Runs four to six aimed along the gate's own heading and she
      // crossed its line wide of the post each time.
      let tgt;
      if (!clear) tgt = { x: 4, z: berth.z - 3 };
      else if (phase === 'gate' && C.gate) {
        const g = C.gate, gd = Math.hypot(g.x - boat.x, g.z - boat.z) || 1;
        if (mem.thruI !== C.i) { mem.thruI = C.i; mem.thru = null; }
        if (!mem.thru && gd < 6) mem.thru = { x: g.x + ((g.x - boat.x) / gd) * 18, z: g.z + ((g.z - boat.z) / gd) * 18 };
        tgt = mem.thru || { x: g.x, z: g.z };
      } else tgt = aim ? aim : { x: boat.x + Math.sin(boat.psi) * 30, z: boat.z + Math.cos(boat.psi) * 30 };
      const st = to(tgt.x, tgt.z);
      return { tag: !clear ? 'rowing clear of the float' : phase === 'event' ? `rowing (${C.event})` : phase === 'gate' ? 'rowing to the gate' : 'rowing', pose: { leanX: st.lean }, row: { spm: phase === 'event' ? 26 : 24, amp: 1 } };
    }
    mem.boatId = undefined;

    // ---- an event
    if (phase === 'event' && C.run) {
      const id = C.run.id;
      mem.accepted = Math.max(mem.accepted, 0);
      if (id === 'deep-hold') {
        // down, and stay down: a squat sinks the dolphin; circle slowly over the place
        return { tag: 'deep hold', pose: { crouch: 0.85, leanX: 3, leanY: clamp((0.25 - s.pitch) * 25, -8, 10) }, kick: kickAt(P.easy) };
      }
      if (id === 'breach-line') {
        // dive, then climb fast: the leap that the game already has
        if (mem.br !== 'climb' && mem.br !== 'dive') { mem.br = 'dive'; mem.brT = t; mem.brN = s.breaches; }
        const depth = -s.y;
        if (s.breaches > mem.brN) { mem.br = 'dive'; mem.brT = t; mem.brN = s.breaches; }
        if (mem.br === 'dive' && (depth > 5.2 || t - mem.brT > 7)) { mem.br = 'climb'; mem.brT = t; }
        if (mem.br === 'climb' && t - mem.brT > 9) { mem.br = 'dive'; mem.brT = t; }
        const st = aim ? steer(aim.x, aim.z, 3) : { leanX: 0 };
        if (mem.br === 'dive') return { tag: 'breach line: dive', pose: { leanX: st.leanX * 0.5, leanY: clamp((0.7 - s.pitch) * 25, -8, 10) }, kick: kickAt(P.hard) };
        return { tag: 'breach line: climb', pose: { leanX: st.leanX * 0.3, leanY: clamp((-0.9 - s.pitch) * 25, -8, 10), handsFwd: 1 }, kick: kickAt(P.hard) };
      }
      mem.br = undefined;
      if (id === 'escort' && C.target) {
        // beside her, a little ahead of her flank, at her depth and her pace
        const w = C.target, side = 9;
        const d = Math.hypot(w.x - s.x, w.z - s.z);
        const tx = w.x + Math.sin(w.yaw) * 10 + Math.cos(w.yaw) * side, tz = w.z + Math.cos(w.yaw) * 10 - Math.sin(w.yaw) * side;
        const st = steer(tx, tz, clamp(-w.y - 1, 1.5, 9));
        return { tag: 'escort', pose: { leanX: st.leanX, leanY: st.leanY }, kick: d > 16 ? kickAt(P.hz) : { hz: 0.75, amp: P.amp * fade } };
      }
      if (id === 'narrows') {
        // the next gate of the line (the nearest one standing ahead)
        const gs = (more('markers') || []).filter((m) => m.id.indexOf('cur:narrows:') === 0).sort((a, b) => Number(a.id.split(':')[2]) - Number(b.id.split(':')[2]));
        const g = gs[0];
        if (g) { const st = steer(g.x, g.z, 1.4); return { tag: 'narrows', pose: { leanX: st.leanX, leanY: st.leanY }, kick: kickAt(P.easy + 0.1) }; }
      }
      if (id === 'pod-run' && C.luma) {
        // stay with them: quicker when they draw ahead, easier when alongside
        const d = Math.hypot(C.luma.x - s.x, C.luma.z - s.z);
        const st = aim ? steer(aim.x, aim.z, 1.5) : { leanX: 0, leanY: 0 };
        return { tag: 'pod run', pose: { leanX: st.leanX, leanY: st.leanY }, kick: kickAt(d > 13 ? P.hz * 1.25 : d < 5 ? P.easy : P.hz) };
      }
      const hard = id === 'against-the-tide' || id === 'porpoise-sprint';
      if (aim) { const st = steer(aim.x, aim.z, 1.5); return { tag: id, pose: { leanX: st.leanX, leanY: st.leanY }, kick: kickAt(hard ? P.hard : P.hz) }; }
      return { tag: id, pose: { leanX: 3 }, kick: kickAt(P.hz) };
    }

    // ---- a gate has come into sight ahead (from 75 m): a player who means to leave it begins to swim wide of it now
    if (phase === 'easy' && C.sight && A.mode !== 'arcade') {
      meet(C.i + 1, C.sight.event);
      if (mem.declineThis) return swimBy(C.sight, C.sight.event);
    }

    // ---- an easy stretch: follow the light, at the pace the stretch asks
    if (aim) {
      const st = steer(aim.x, aim.z, 1.7);
      const rest = C.kind === 'rest' || C.kind === 'glide';
      // the day's skill, when it is the leap or the dive: do as Luma does, once or twice
      if (C.kind === 'skill' && (C.skill === 'breach' || C.skill === 'clean-entry' || C.skill === 'dive') && C.segT > 6 && s.depthHere > 6.5) {
        const depth = -s.y;
        if (mem.sk === undefined || s.breaches > (mem.skN ?? -1) && mem.sk === 'climb') { mem.sk = 'dive'; mem.skT = t; mem.skN = s.breaches; mem.skTries = (mem.skTries || 0) + 1; }
        if ((mem.skTries || 0) <= 2) {
          if (mem.sk === 'dive' && (depth > 5 || t - mem.skT > 6)) { mem.sk = 'climb'; mem.skT = t; }
          if (mem.sk === 'climb' && t - mem.skT > 8) { mem.sk = 'dive'; mem.skT = t; mem.skTries++; }
          if (mem.sk === 'dive') return { tag: 'skill: down with Luma', pose: { leanX: st.leanX * 0.4, leanY: clamp((0.7 - s.pitch) * 25, -8, 10) }, kick: kickAt(P.hz) };
          if (C.skill !== 'dive') return { tag: 'skill: up to the light', pose: { leanX: st.leanX * 0.3, leanY: clamp((-0.9 - s.pitch) * 25, -8, 10), handsFwd: 1 }, kick: kickAt(P.hz) };
        }
      } else if (C.kind !== 'skill') { mem.sk = undefined; mem.skTries = 0; }
      // In an easy stretch the player follows Luma and does not pass her: close up behind her, they let it run.
      const ahead = C.luma ? Math.sin(s.yaw) * (C.luma.x - s.x) + Math.cos(s.yaw) * (C.luma.z - s.z) : 99;
      const closing = C.kind !== 'steady' && C.luma && lumaD < 6.5 && ahead > 0;
      return { tag: closing ? `${C.kind}: easing behind Luma` : C.kind || 'following', pose: { leanX: st.leanX, leanY: st.leanY }, kick: closing ? undefined : kickAt(rest ? P.easy : C.kind === 'steady' ? P.hz : P.hz * 0.95) };
    }
    return { tag: 'no light to follow', pose: { leanX: 2 }, kick: kickAt(P.easy) };
  },
  score({ mem }) {
    const outs = mem.outings ?? [];
    const out = { persona: mem.persona, 'outings played': outs.length, 'closed by': mem.closedBy ?? 'not closed', 'longest wait at a closed gate (s)': +(mem.maxWait ?? 0).toFixed(1), 'longest stretch with no light and no event (s)': +(mem.noLightMax ?? 0).toFixed(1), 'longest stretch with nothing to do or look at (s)': +(mem.deadMax ?? 0).toFixed(1) };
    const fails = [];
    outs.forEach((o, n) => {
      const L = o.last || {}, E = o.ending || {};
      const plan = L.plan || [], act = L.actual || [];
      const evs = act.filter((r) => r.kind === 'event');
      const done = evs.filter((r) => r.outcome === 'done');
      const shortRest = done.filter((r) => r.restBefore + 0.05 < r.restNeeded);
      const total = act.reduce((a, r) => a + r.seconds, 0);
      const peak = act.find((r) => r.kind === 'event' && r.peak && r.outcome === 'done');
      const peakAt = peak && total > 0 ? (peak.at + peak.seconds / 2) / total : null;
      const tag = outs.length > 1 ? `day ${n + 1} (${o.day})` : `${L.length || '?'} on ${o.day}`;
      out[`${tag}: length`] = `${L.length} · ${L.mood} · planned ${plan.reduce((a, r) => a + r.seconds, 0)} s, played ${Math.round(total)} s`;
      out[`${tag}: events`] = evs.map((r) => `${r.event}${r.peak ? '*' : ''} ${r.outcome}${r.outcome === 'done' ? ` ${r.number} (mark ${r.mark}, ${r.seconds} s, rest before ${r.restBefore} s of ${r.restNeeded} needed)` : ''}`).join(' | ') || 'none';
      out[`${tag}: peak at`] = peakAt === null ? 'no peak finished' : `${Math.round(peakAt * 100)} % of the outing`;
      out[`${tag}: finish`] = `${L.finished ? 'reached' : 'not reached'} ${L.finish ?? ''} · ending "${E.title ?? 'none'}" · best moment: ${E.moment ? `${E.moment.what} (${E.moment.number} ${E.moment.unit})${E.moment.image ? ' with its still' : ' NO STILL'}` : 'none'}`;
      out[`${tag}: after`] = `tide ${o.tide ? `${o.tide.weeks} wk, ${o.tide.state}, ${Math.round(o.tide.weekSec / 60)} min this week` : '?'} · log chapter ${o.log ? o.log.chapter : '?'} ${o.log ? `${o.log.found}/${o.log.total}` : ''} · marks ${o.marks ? `${o.marks.low} low, ${o.marks.high} high, ${o.marks.spring} spring` : '?'}`;
      if (!E.title) fails.push(`${tag}: no ending card`);
      if (shortRest.length) fails.push(`${tag}: ${shortRest.length} rest(s) shorter than the event before`);
    });
    if (!outs.length) fails.push('no outing reached its ending');
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : `PASS: ${outs.length} outing(s) from the standing start to the ending by body, every rest at least as long as its event`;
    return out;
  },
};
