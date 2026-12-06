// Approach the float, board a rowing boat, row out round a mark and back, and step off — all by
// body. The player starts as the dolphin (standing start), swims to the boat, raises both arms to
// board, rows with reach-and-pull strokes (leaning to steer), comes back to the float, lets the boat
// run down, and raises both arms to tie up.
// (tw-row-boat.mjs is the same outing in the rowboat)
export default {
  name: 'tw-row',
  describe: 'Swim to the float, board a rowing boat by raising both arms, row out round a mark 70 m off and back, and step off.',
  seconds: 330,
  goal: { boat: 'scull', mark: { x: -12, z: 46 }, spm: 26 },
  policy: function (s, t, mem, goal) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const A = s.arcade;
    if (!A) return { tag: 'no arcade layer', done: true };
    if (mem.stage === undefined) { mem.stage = 'swim'; mem.t0 = t; mem.log = { boat: goal.boat }; }
    if (s.body && s.body.source !== 'none' && !s.body.calibrated) return { tag: 'standing start' };
    const L = mem.log;
    const berth = A.berths ? A.berths[goal.boat] : null;
    if (!berth) return { tag: `no ${goal.boat} in this world`, done: true };
    const steerTo = (x, z, px, pz, psi, sense) => { let e = Math.atan2(x - px, z - pz) - psi; e = Math.atan2(Math.sin(e), Math.cos(e)); return { e, lean: clamp(sense * e * 22, -12, 12) }; };

    if (mem.stage === 'swim') {
      // As the dolphin: straight at the boat, at the surface, easing off on the way in. The boats lie
      // behind the float in water the dolphin cannot enter (under 1.8 m is shore to the swim
      // simulation, and its current holds a swimmer a few metres off the float's seaward edge), so
      // the player comes in from the sea and is offered the boat when level with her across the
      // float. (Until Dec 6 this aimed 4 m to the shore side of the boat, where a dolphin cannot swim.)
      const tx = berth.x, tz = berth.z;
      const d = Math.hypot(tx - s.x, tz - s.z);
      mem.offers = mem.offers || [];
      if (A.near && mem.offers[mem.offers.length - 1] !== A.near) mem.offers.push(A.near);
      if (A.near === goal.boat) { mem.stage = 'board'; mem.t1 = t; mem.tries = (mem.tries || 0) + 1; L.swimS = L.swimS ?? +(t - mem.t0).toFixed(1); L.offers = mem.offers.join(' > '); return { tag: 'at the boat', note: `offered the ${goal.boat} after ${(t - mem.t0).toFixed(1)} s of swimming (offers on the way in: ${L.offers}); raising both arms to board` }; }
      if (t - mem.t0 > 90) return { tag: 'gave up swimming', done: true, note: `was never offered the ${goal.boat} in 90 s (offered: ${mem.offers.join(' > ') || 'nothing'})` };
      const st = steerTo(tx, tz, s.x, s.z, s.yaw, s.steer ?? 1);
      const depth = -s.y, wantPitch = clamp((1.2 - depth) * 0.25, -0.35, 0.35);
      const kick = d > 22 ? { hz: 1.3, amp: 0.25 } : { hz: 0.7, amp: 0.2 }; // easy kicks on the way in (a dolphin that stops kicking stops)
      return { tag: 'swimming to the boat', pose: { leanX: st.lean, leanY: clamp((wantPitch - s.pitch) * 25, -8, 10) }, kick };
    }
    if (mem.stage === 'board') {
      if (A.mode === 'arcade' && A.craft) {
        const held = (t - mem.t1).toFixed(1);
        // the craft that was on offer when the arms went up is the craft that must be boarded
        if (A.craft.id !== goal.boat) { L.wrongCraft = A.craft.id; return { tag: 'wrong craft', done: true, note: `raised both arms while offered the ${goal.boat} and was put aboard the ${A.craft.id}` }; }
        mem.stage = 'settle'; mem.t1 = t; L.boardHeldS = +held;
        return { tag: 'aboard', note: `aboard the ${goal.boat} after holding the arms up for ${held} s` };
      }
      if (t - mem.t1 > 12) return { tag: 'boarding failed', done: true, note: 'raised both arms for 12 s and was not taken aboard' };
      return { tag: 'both arms up (board)', pose: { armsOut: 1, armsUp: 1 } };
    }
    const c = A.craft;
    if (!c) {
      if (mem.stage === 'leave') { const first = !mem.said; mem.said = true; return first ? { tag: 'ashore', done: true, note: 'stepped off at the float' } : { tag: 'ashore', done: true }; }
      return { tag: 'lost the boat', done: true };
    }
    const row = (spm, amp = 1) => ({ spm, amp });
    if (mem.stage === 'settle') { if (t - mem.t1 > 2) { mem.stage = 'out'; mem.tOut = t; mem.d0 = { x: c.x, z: c.z }; mem.top = 0; } return { tag: 'settling in the boat' }; }
    mem.top = Math.max(mem.top || 0, c.speed);
    if (mem.stage === 'out') {
      // clear the float first (row west along it), then round the mark
      const clear = c.x < 9 || c.z > 4 || t - mem.tOut > 40;
      const target = clear ? goal.mark : { x: 4, z: berth.z - 3 };
      const st = steerTo(target.x, target.z, c.x, c.z, c.psi, -1);
      const dm = Math.hypot(goal.mark.x - c.x, goal.mark.z - c.z);
      if (dm < 9) { mem.stage = 'back'; L.outS = +(t - mem.tOut).toFixed(1); L.topSpeed = +mem.top.toFixed(2); mem.tBack = t; return { tag: 'at the mark', note: `rounded the mark after ${L.outS} s of rowing; top speed ${L.topSpeed} m/s` }; }
      if (t - mem.tOut > 150) return { tag: 'never reached the mark', done: true, note: `still ${dm.toFixed(0)} m from the mark after 150 s (speed ${c.speed.toFixed(1)} m/s, ${c.status})` };
      return { tag: clear ? 'rowing to the mark' : 'rowing clear of the float', pose: { leanX: st.lean }, row: row(goal.spm) };
    }
    if (mem.stage === 'back') {
      // home: a point on the shore side of the float, west of the berth; ease off on the way in
      // land on whichever side of the float she comes in from (the float lies about 2 m seaward of the small boats' berths)
      if (mem.side === undefined) mem.side = c.z > berth.z + 4 ? 1 : -1;
      const home = { x: berth.x - 9, z: mem.side > 0 ? berth.z + 9.5 : berth.z - 5 };
      const st = steerTo(home.x, home.z, c.x, c.z, c.psi, -1);
      const dh = Math.hypot(home.x - c.x, home.z - c.z);
      if (dh < 9) { mem.stage = 'stop'; mem.tStop = t; L.backS = +(t - mem.tBack).toFixed(1); return { tag: 'home', note: `back at the float after ${L.backS} s; letting her run down` }; }
      if (t - mem.tBack > 150) return { tag: 'never got home', done: true, note: `did not get back to the float in 150 s` };
      // the landing, as a sculler does it: easy strokes when pointing at the float; when not, stop
      // rowing and lean (the inside blade trails and swings her round)
      if (dh < 30) {
        if (Math.abs(st.e) > 0.5 && c.speed > 0.8) return { tag: 'swinging round on a trailed blade', pose: { leanX: st.lean > 0 ? 12 : -12 } };
        return { tag: 'easy strokes in', pose: { leanX: st.lean }, row: row(18, 0.6) };
      }
      return { tag: 'rowing home', pose: { leanX: st.lean }, row: row(goal.spm) };
    }
    if (mem.stage === 'stop') {
      if (c.speed < 1.2 || t - mem.tStop > 20) { mem.stage = 'leave'; mem.tLeave = t; }
      return { tag: 'easy: running down', pose: { crouch: c.speed > 2 ? 0.7 : 0 } };
    }
    if (mem.stage === 'leave') {
      if (t - mem.tLeave > 12) return { tag: 'could not step off', done: true, note: 'raised both arms for 12 s at the float and was not put ashore' };
      return { tag: 'both arms up (step off)', pose: { armsOut: 1, armsUp: 1 } };
    }
    return { tag: mem.stage };
  },
  score({ mem, samples }) {
    const L = mem.log || {};
    const last = samples.at(-1)?.s?.arcade;
    const ashore = last && last.mode !== 'arcade';
    const strokes = last?.session?.strokes ?? 0;
    const row = last?.session?.distanceM?.row ?? 0;
    return {
      boat: L.boat, 'swim to the float (s)': L.swimS ?? 'not reached', 'out to the mark (s)': L.outS ?? 'not reached', 'top speed (m/s)': L.topSpeed ?? '-',
      'back to the float (s)': L.backS ?? 'not reached', 'stepped off at the end': ashore ? 'yes' : 'no', 'strokes the session counted': strokes, 'distance rowed (m)': Math.round(row),
      'offers on the way in': L.offers ?? '-', 'arms held to board (s)': L.boardHeldS ?? '-',
      verdict: L.wrongCraft ? `FAIL: put aboard the ${L.wrongCraft}` : L.outS && L.backS && ashore ? 'PASS: boarded, rowed out and back, and stepped off, by body' : 'FAIL',
    };
  },
};
