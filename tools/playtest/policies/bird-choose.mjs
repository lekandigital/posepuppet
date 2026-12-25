// Choosing an animal by body, where every body is chosen: at the float. The dolphin swims to the animal's spot on the
// water seaward of the float's west end and raises both arms; it is the Pteranodon. (bird-choose-butterfly: the monarch,
// twelve metres further out.) Until 07's menu exists this is how a player with no keyboard becomes one.
//   node tools/playtest/play.mjs tidewater --policy=bird-choose --inject
// The swimmer of 2026-12-09 kicked all the way in at four metres a second and circled the spot without ever being
// nearer than four metres; this one stops kicking nine metres off and glides in, as a person does.
export default {
  name: 'bird-choose',
  describe: 'Swim to the water off the float\'s west end and raise both arms: the player becomes the animal offered there.',
  seconds: 150,
  state: ['bird', 'birds', 'bus'],
  goal: { animal: 'pteranodon' },
  policy: function (s, t, mem, goal) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const A = s.arcade;
    if (!A) return { tag: 'no arcade layer', done: true };
    if (mem.stage === undefined) { mem.stage = 'swim'; mem.t0 = t; mem.offers = []; mem.log = { want: goal.animal }; }
    if (s.body && s.body.source !== 'none' && !s.body.calibrated) return { tag: 'standing start' };
    const me = (A.birds || []).find((c) => c.id === goal.animal);
    if (!me || !me.choose) return { tag: 'no such animal', done: true };
    if (mem.stage === 'swim') {
      if (A.near && mem.offers[mem.offers.length - 1] !== A.near) mem.offers.push(A.near);
      if (A.near === goal.animal) {
        mem.stage = 'board'; mem.t1 = t; mem.log.swimS = +(t - mem.t0).toFixed(1);
        // (F027, 2026-12-25: what won, where the swimmer was, and how far that is from the animal's spot and from every
        // craft's berth: the nearest other craft, and its own reach for a swimmer, are what could have won instead)
        const r1 = (v) => Math.round(v * 10) / 10, B = A.berths || {};
        const others = Object.keys(B).filter((id) => id !== goal.animal && B[id] && Number.isFinite(B[id].x)).map((id) => ({ id, m: r1(Math.hypot(B[id].x - s.x, B[id].z - s.z)) })).sort((a, b) => a.m - b.m);
        mem.log.won = { id: A.near, at: { x: r1(s.x), z: r1(s.z) }, spot: { x: r1(me.choose.x), z: r1(me.choose.z) }, fromItsSpotM: r1(Math.hypot(me.choose.x - s.x, me.choose.z - s.z)), reachM: 5.5, speed: r1(s.speed), nearestOthers: others.slice(0, 3) };
        return { tag: 'offered it' };
      }
      if (t - mem.t0 > 100) return { tag: 'never offered', done: true };
      let e = Math.atan2(me.choose.x - s.x, me.choose.z - s.z) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
      const d = Math.hypot(me.choose.x - s.x, me.choose.z - s.z), depth = -s.y, wantPitch = clamp((1.2 - depth) * 0.25, -0.35, 0.35);
      return { tag: 'swimming to the float\'s west end', pose: { leanX: clamp((s.steer ?? 1) * e * 22, -12, 12), leanY: clamp((wantPitch - s.pitch) * 25, -8, 10) }, kick: d > 18 ? { hz: 1.3, amp: 0.25 } : d > 9 || s.speed < 1.1 ? { hz: 0.7, amp: 0.2 } : undefined };
    }
    if (mem.stage === 'board') {
      if (A.mode === 'arcade' && A.craft) { mem.log.became = A.craft.id; mem.log.heldS = +(t - mem.t1).toFixed(1); mem.log.bird = A.bird ? { species: A.bird.species, mode: A.bird.mode, on: A.bird.on } : null; mem.stage = 'there'; mem.t2 = t; return { tag: 'became it' }; }
      if (t - mem.t1 > 12) return { tag: 'arms up for 12 s and nothing', done: true };
      return { tag: 'both arms up', pose: { armsOut: 1, armsUp: 1 } };
    }
    return { tag: 'the animal', done: t - mem.t2 > 3 };
  },
  score({ mem }) {
    const L = mem.log || {};
    const ok = L.became === L.want && L.bird && L.bird.species === L.want;
    return { ...L, offers: (mem.offers || []).join(' > '), verdict: ok ? `PASS: offered the ${L.want} at its spot off the float's west end after ${L.swimS} s of swimming${L.won ? ` (${L.won.fromItsSpotM} m from the spot, of a reach of ${L.won.reachM}; the nearest other craft, the ${L.won.nearestOthers[0] ? L.won.nearestOthers[0].id + ', ' + L.won.nearestOthers[0].m + ' m off' : 'none'})` : ''}, and became it by raising both arms (${L.heldS} s); it is ${L.bird.mode} on its ${L.bird.on}` : `FAIL: wanted the ${L.want}, became ${L.became || 'nothing'} (offered: ${(mem.offers || []).join(' > ') || 'nothing'})` };
  },
};
