// Rowing by body (03 Oars): one closed-loop player for an outing and for each rowing event, in
// either boat, as four kinds of rower. The other row-*.mjs files are this policy with another goal.
//
//   plan     'outing'    swim to the float, board by raising both arms, row out round a mark and
//                        back, land on a trailed blade, hold water, step off
//            'crossing' | 'powerten' | 'regatta'
//                        board, row round the west end of the float and through the day gate (which
//                        begins the event: the game is told which with ?rowEvent=), and row the event
//   persona  'regular'   reach-and-pull strokes with the arms and a rocking trunk, legs in view and
//                        straight (the harness's own `row` stroke): full length, no hinge
//            'whole'     the same reach with the hips and knees bending: made from pose targets
//            'lazy'      half-length strokes
//            'seated'    framed from the waist up (the legs are out of the picture); holds water
//                        with the arms out wide, since a seated rower cannot sit down lower
//
// The player sees only what the game shows (state 220 ms late) and moves a rate-limited synthetic
// body; no key is pressed and no test hook is called.
import { withMirror } from './fly-mirror.mjs';

export default {
  name: 'row-outing',
  describe: 'Regular rower: swim to the float, board the scull by raising both arms, row out round a mark 70 m off and back, land and step off.',
  seconds: 330,
  flags: 'crafts=scull,rowboat',
  state: ['rowEvents', 'row'],
  goal: { boat: 'scull', plan: 'outing', persona: 'regular', mark: { x: -12, z: 46 }, spm: 26 },
  // (on the box a captured run needs 04's frame mirror for its picture: withMirror installs it there and is nothing on the Mac)
  policy: withMirror(function (s, t, mem, goal) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const A = s.arcade;
    if (!A) return { tag: 'no arcade layer', done: true };
    if (mem.stage === undefined) { mem.stage = 'swim'; mem.t0 = t; mem.log = { boat: goal.boat, persona: goal.persona, plan: goal.plan, tiers: [], qualities: [], lengths: [], hinges: [] }; }
    if (s.body && s.body.source !== 'none' && !s.body.calibrated) return { tag: 'standing start' };
    const L = mem.log;
    const berth = A.berths ? A.berths[goal.boat] : null;
    if (!berth) return { tag: `no ${goal.boat} in this world`, done: true };
    const steerTo = (x, z, px, pz, psi, sense) => { let e = Math.atan2(x - px, z - pz) - psi; e = Math.atan2(Math.sin(e), Math.cos(e)); return { e, lean: clamp(sense * e * 22, -12, 12) }; };
    const seated = goal.persona === 'seated';

    // ---- the stroke, by persona: what the body does to row at `spm`, steering with `lean`
    const stroke = (spm, lean, tag, easy) => {
      const base = { leanX: lean };
      if (goal.persona === 'whole' && !easy) {
        // reach with the hips and knees bending, then stand and pull: the legs are in the picture
        // (the phase is carried from step to step, so that a change of rate does not jump the body)
        const dt = mem.sT === undefined ? 0 : t - mem.sT;
        mem.sPh = dt > 0 && dt < 0.2 ? ((mem.sPh || 0) + (dt * spm) / 60) % 1 : 0.4;
        mem.sT = t;
        const ph = mem.sPh;
        return { tag, pose: ph < 0.36 ? { ...base, handsFwd: 0, crouch: 0, leanY: -4 } : { ...base, handsFwd: 1, crouch: 0.5, leanY: 10 } };
      }
      // (easy: shorter strokes with the arms; for a rower whose reach was learnt from whole strokes a full arm stroke is already an easy one)
      return { tag, pose: base, row: { spm, amp: goal.persona === 'lazy' ? 0.5 : easy ? (goal.persona === 'whole' ? 1 : 0.6) : 1 } };
    };
    // hold water: sit down low (standing), or both arms out wide (seated)
    const hold = (tag) => ({ tag, pose: seated ? { armsOut: 1 } : { crouch: 0.7 } });

    if (mem.stage === 'swim') {
      // as the dolphin: straight at the boat, easing off on the way in (she lies behind the float,
      // in water a dolphin cannot enter: the offer comes when the swimmer is level with her)
      const d = Math.hypot(berth.x - s.x, berth.z - s.z);
      mem.offers = mem.offers || [];
      if (A.near && mem.offers[mem.offers.length - 1] !== A.near) mem.offers.push(A.near);
      if (A.near === goal.boat) { mem.stage = 'board'; mem.t1 = t; L.swimS = +(t - mem.t0).toFixed(1); L.offers = mem.offers.join(' > '); return { tag: 'at the boat', note: `offered the ${goal.boat} after ${L.swimS} s of swimming; raising both arms to board` }; }
      if (t - mem.t0 > 90) return { tag: 'gave up swimming', done: true, note: `was never offered the ${goal.boat} in 90 s (offered: ${mem.offers.join(' > ') || 'nothing'})` };
      const st = steerTo(berth.x, berth.z, s.x, s.z, s.yaw, s.steer ?? 1);
      const depth = -s.y, wantPitch = clamp((1.2 - depth) * 0.25, -0.35, 0.35);
      return { tag: 'swimming to the boat', pose: { leanX: st.lean, leanY: clamp((wantPitch - s.pitch) * 25, -8, 10) }, kick: d > 22 ? { hz: 1.3, amp: 0.25 } : { hz: 0.7, amp: 0.2 } };
    }
    if (mem.stage === 'board') {
      if (A.mode === 'arcade' && A.craft) {
        if (A.craft.id !== goal.boat) { L.wrongCraft = A.craft.id; return { tag: 'wrong craft', done: true, note: `put aboard the ${A.craft.id}, not the ${goal.boat}` }; }
        mem.stage = 'settle'; mem.t1 = t; L.dry = A.craft.dry; L.kicksAtBoarding = (A.session && A.session.kicks) || 0;
        return { tag: 'aboard', note: `aboard the ${goal.boat}` };
      }
      if (t - mem.t1 > 12) return { tag: 'boarding failed', done: true, note: 'raised both arms for 12 s and was not taken aboard' };
      return { tag: 'both arms up (board)', pose: { armsOut: 1, armsUp: 1 } };
    }
    const c = A.craft;
    if (!c) {
      if (mem.stage === 'leave') { const first = !mem.said; mem.said = true; return first ? { tag: 'ashore', done: true, note: 'stepped off at the float' } : { tag: 'ashore', done: true }; }
      return { tag: 'lost the boat', done: true };
    }
    // ---- what the boat tells of each stroke, kept for the score
    if (c.strokes !== mem.nStrokes) {
      mem.nStrokes = c.strokes;
      if (c.stroke && c.strokes > 0 && c.rowMode === 'body') { L.qualities.push(c.stroke.quality); L.lengths.push(c.stroke.length); L.hinges.push(c.stroke.hinge); }
    }
    L.topTier = Math.max(L.topTier || 0, c.tier || 0);
    L.topSpeed = Math.max(L.topSpeed || 0, c.speed);
    if (c.aground) L.aground = (L.aground || 0) + 1;
    if (c.armed) L.armed = true;
    if (c.lastTen) L.lastTen = c.lastTen;
    L.strokes = c.strokes; L.distance = c.distance;
    // the sea against her deck ends, as the boat reports it (a boat on one point reports nothing)
    if (typeof c.deckSea === 'number' && mem.stage !== 'settle') { L.deckN = (L.deckN || 0) + 1; if (c.deckSea > 0) L.deckOver = (L.deckOver || 0) + 1; L.deckMax = Math.max(L.deckMax ?? -9, c.deckSea); }

    if (mem.stage === 'settle') { if (t - mem.t1 > 2) { mem.stage = goal.plan === 'outing' ? 'out' : 'clear'; mem.tOut = t; } return { tag: 'settling in the boat' }; }

    if (goal.plan === 'outing') {
      if (mem.stage === 'out') {
        // clear the float first (row west along it), then round the mark
        const clear = c.x < 9 || c.z > 4 || t - mem.tOut > 40;
        const target = clear ? goal.mark : { x: 4, z: berth.z - 3 };
        const st = steerTo(target.x, target.z, c.x, c.z, c.psi, -1);
        const dm = Math.hypot(goal.mark.x - c.x, goal.mark.z - c.z);
        if (dm < 9) { mem.stage = 'back'; L.outS = +(t - mem.tOut).toFixed(1); mem.tBack = t; return { tag: 'at the mark', note: `rounded the mark after ${L.outS} s of rowing; top speed ${L.topSpeed.toFixed(2)} m/s, tier ${L.topTier}` }; }
        if (t - mem.tOut > 150) return { tag: 'never reached the mark', done: true, note: `still ${dm.toFixed(0)} m from the mark after 150 s (speed ${c.speed.toFixed(1)} m/s, ${c.status})` };
        return stroke(goal.spm, st.lean, clear ? 'rowing to the mark' : 'rowing clear of the float');
      }
      if (mem.stage === 'back') {
        if (mem.side === undefined) mem.side = c.z > berth.z + 4 ? 1 : -1;
        const home = { x: berth.x - 9, z: mem.side > 0 ? berth.z + 9.5 : berth.z - 5 };
        const st = steerTo(home.x, home.z, c.x, c.z, c.psi, -1);
        const dh = Math.hypot(home.x - c.x, home.z - c.z);
        if (dh < 9) { mem.stage = 'stop'; mem.tStop = t; L.backS = +(t - mem.tBack).toFixed(1); return { tag: 'home', note: `back at the float after ${L.backS} s; letting her run down` }; }
        if (t - mem.tBack > 150) return { tag: 'never got home', done: true, note: 'did not get back to the float in 150 s' };
        // the landing, as a sculler does it: easy strokes when pointing at the float; when not, stop
        // rowing and lean (the inside blade trails and swings her round)
        if (dh < 30) {
          if (Math.abs(st.e) > 0.5 && c.speed > 0.8) return { tag: 'swinging round on a trailed blade', pose: { leanX: st.lean > 0 ? 12 : -12 } };
          return stroke(18, st.lean, 'easy strokes in', true);
        }
        return stroke(goal.spm, st.lean, 'rowing home');
      }
      if (mem.stage === 'stop') {
        if (c.speed < 1.2 || t - mem.tStop > 20) { mem.stage = 'leave'; mem.tLeave = t; L.heldFrom = mem.heldFrom; }
        if (c.speed > 2) { if (mem.heldFrom === undefined) mem.heldFrom = +c.speed.toFixed(2); return hold('holding water'); }
        return { tag: 'easy: running down' };
      }
      if (mem.stage === 'leave') {
        if (t - mem.tLeave > 12) return { tag: 'could not step off', done: true, note: 'raised both arms for 12 s at the float and was not put ashore' };
        return { tag: 'both arms up (step off)', pose: { armsOut: 1, armsUp: 1 } };
      }
      return { tag: mem.stage };
    }

    // ---- an event: round the west end of the float, through the day gate, and row what it begins
    const E = A.rowEvents || {};
    if (mem.stage === 'clear') {
      // West along the shore side of the float until she is clear of its end; then onto the gate's
      // own centreline well short of it, and up the centreline through the posts (a boat that turns
      // in 12 m cannot be aimed at a gate from the side: twice she crossed its line outside a post)
      const gate = E.gate || { x: 5, z: 32, width: 12 };
      if (E.active) { mem.stage = 'event'; mem.tEvent = t; L.gateS = +(t - mem.tOut).toFixed(1); L.event = E.active; return { tag: 'through the gate', note: `rowed through the day gate after ${L.gateS} s: ${E.active} begins` }; }
      if (t - mem.tOut > 260) return { tag: 'never reached the gate', done: true, note: `no event after 260 s of rowing (today: ${E.today}; at ${c.x.toFixed(0)}, ${c.z.toFixed(0)})` };
      if (!mem.clearOfFloat && (c.x < 9 || c.z > 4)) mem.clearOfFloat = true;
      // where she crossed the gate's line, for the record
      if (mem.lastZ !== undefined && mem.lastZ < gate.z && c.z >= gate.z) mem.crossX = c.x;
      mem.lastZ = c.z;
      // past the line and nothing began: she went outside a post. Go back down and line up again
      if (!mem.again && c.z > gate.z + 6) { mem.again = true; L.gateMisses = (L.gateMisses || 0) + 1; return { tag: 'missed the gate', note: `crossed the gate's line at x ${(mem.crossX ?? c.x).toFixed(1)} (the posts are at ${gate.x - gate.width / 2} and ${gate.x + gate.width / 2}) and nothing began: going round again` }; }
      if (mem.again && c.z < gate.z - 20) mem.again = false;
      const q = !mem.clearOfFloat ? { x: 6, z: berth.z - 2.5 }
        : mem.again ? { x: gate.x + (c.x < gate.x ? -16 : 16), z: gate.z - 26 }
        : { x: gate.x, z: Math.min(c.z + 9, gate.z + 16) };
      const st = steerTo(q.x, q.z, c.x, c.z, c.psi, -1);
      // with the mark well off the bow, do as a sculler does: stop rowing and trail the inside blade
      if (Math.abs(st.e) > 0.9 && c.speed > 0.8) return { tag: 'swinging round on a trailed blade', pose: { leanX: st.lean > 0 ? 12 : -12 } };
      return stroke(goal.spm, st.lean, !mem.clearOfFloat ? 'rowing clear of the float' : mem.again ? 'going round to line up again' : 'rowing up the gate\'s centreline');
    }
    if (mem.stage === 'event') {
      L.eventPhase = E.phase;
      if (E.last && !E.active) { L.result = E.last; mem.stage = 'after'; mem.tAfter = t; return { tag: 'event over', note: `${E.last.id}: ${E.last.number} ${E.last.unit}, mark ${E.last.mark}${E.last.time ? `, ${E.last.time} s, place ${E.last.place}` : ''}${E.last.best ? ' (a best)' : ''}` }; }
      if (E.phase === 'result') { if (!mem.resultSaid) { mem.resultSaid = true; L.shown = { number: E.number, mark: E.mark, cue: E.cue }; } return { tag: 'reading the result' }; }
      if (E.refused) { L.refused = E.refused; }
      if (t - mem.tEvent > (goal.limit || 300)) return { tag: 'event ran out of time', done: true, note: `the event was still ${E.phase} after ${goal.limit || 300} s` };
      const tg = E.target;
      const lean = tg ? steerTo(tg.x, tg.z, c.x, c.z, c.psi, -1).lean : 0;
      // a power ten: lift the rate for the ten strokes; the regatta: row it at race rate
      const spm = goal.plan === 'powerten' && E.phase === 'live' ? goal.spm + 6 : goal.plan === 'regatta' && E.phase === 'live' ? goal.spm + (goal.race || 2) : goal.spm;
      return stroke(spm, lean, `${E.active || goal.plan} · ${E.phase}`);
    }
    if (mem.stage === 'after') { if (t - mem.tAfter > 1.5) return { tag: 'done', done: true }; return { tag: 'easy' }; }
    return { tag: mem.stage };
  }),
  score({ mem, samples }) {
    const L = mem.log || {};
    const last = samples.at(-1)?.s?.arcade;
    const mean = (a) => (a && a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : null);
    const late = (a) => (a || []).slice(4);
    const out = {
      boat: L.boat, persona: L.persona, plan: L.plan,
      'swim to the float (s)': L.swimS ?? 'not reached',
      'no sea in the hull (the hull mask is on)': L.dry === undefined ? '-' : L.dry ? 'yes' : 'NO',
      'strokes the boat counted': L.strokes ?? 0, 'strokes the session counted': last?.session?.strokes ?? 0, 'kicks counted while aboard': Math.max(0, (last?.session?.kicks ?? 0) - (L.kicksAtBoarding ?? 0)),
      'stroke length against the reach (mean, after the first four)': mean(late(L.lengths)), 'hinge (mean)': mean(late(L.hinges)), 'quality (mean)': mean(late(L.qualities)),
      'top run tier': L.topTier ?? 0, 'power ten armed': L.armed ? 'yes' : 'no', 'top speed (m/s)': L.topSpeed ? +L.topSpeed.toFixed(2) : '-',
      'distance rowed (m)': Math.round(L.distance ?? 0), 'times aground': L.aground ?? 0,
      'sea over her deck ends (% of the time aboard; at most, cm)': L.deckN ? `${((100 * (L.deckOver || 0)) / L.deckN).toFixed(1)}; ${Math.round(L.deckMax * 100)}` : 'not reported (she floats on one point)',
      ...(L.gateMisses ? { 'times she missed the gate and came round': L.gateMisses } : {}),
    };
    // what each persona is expected to show
    const tier = L.topTier ?? 0;
    const want = L.persona === 'lazy' ? tier <= 1 : L.persona === 'regular' ? tier === 2 : tier === 3;
    const tierLine = L.persona === 'lazy' ? 'a lazy rower never passes the first tier' : L.persona === 'regular' ? 'arms and trunk with straight legs in view settle in the second tier' : 'reaches the top tier';
    if (L.plan === 'outing') {
      const ashore = last && last.mode !== 'arcade';
      Object.assign(out, { 'out to the mark (s)': L.outS ?? 'not reached', 'back to the float (s)': L.backS ?? 'not reached', 'held water from (m/s)': L.heldFrom ?? '-', 'stepped off at the end': ashore ? 'yes' : 'no' });
      const done = L.outS && L.backS && ashore;
      out.verdict = L.wrongCraft ? `FAIL: put aboard the ${L.wrongCraft}` : !done ? 'FAIL: the outing was not completed' : !want ? `FAIL: top tier ${tier} (expected: ${tierLine})` : `PASS: boarded, rowed out and back, and stepped off, by body; ${tierLine} (tier ${tier})`;
    } else {
      const r = L.result;
      Object.assign(out, { 'through the gate after (s)': L.gateS ?? 'not reached', event: L.event ?? '-', number: r ? `${r.number} ${r.unit}` : '-', mark: r ? r.mark : '-', 'seconds': r ? r.seconds : '-', ...(r && r.time ? { 'race time (s)': r.time, place: r.place } : {}), ...(L.lastTen ? { 'power ten': `${L.lastTen.speed} m/s at the tenth, ${L.lastTen.full} of 10 full length` } : {}), ...(L.refused ? { refused: L.refused } : {}) });
      const ran = r && !r.refused && (L.plan === 'regatta' ? r.place > 0 : L.plan === 'powerten' ? r.number > 0 : r.number > 0);
      out.verdict = !L.gateS ? 'FAIL: never got through the day gate' : !ran ? `FAIL: the ${L.plan} was not completed${L.refused ? ' (' + L.refused + ')' : ''}` : `PASS: began the ${L.plan} by rowing through the gate and completed it by body: ${r.number} ${r.unit}, mark ${r.mark}${r.time ? `, ${r.time} s, place ${r.place} of 4` : ''}`;
    }
    return out;
  },
};
