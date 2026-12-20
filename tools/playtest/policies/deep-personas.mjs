// The diver: one player for the underwater routes (Tidewater 19), by keyboard or by body. NOT a
// policy itself (as verb-personas.mjs is not).
//
// It swims a route laid from the ruins' own placement in whatever world it finds itself in
// (s.arcade.ruins, published by src/arcade/underwater/module.ts), by the inputs a player has:
//   keys    W / S pitch, A / D turn, Space swim, X brake: real key events (09's harness presses them
//           in the page for a policy that returns `keys`; the offline player does the same)
//   lean    a standing body: lean forward / back to dive and climb, sideways to turn, kick to swim
//   point   a waist-up or seated body, whose forward lean is the squat (the dive that winds the coil):
//           one arm held out ahead to dive deeper (`point: true`: 09's harness needs a pose for it, see
//           COORDINATION/REQUESTS.md; the offline player has one), lean back to climb, sideways to turn
// It sees the game a reaction time late and holds a target clearance over the bed, not a scripted
// position: the depth it reaches is the depth the controls let it reach.
//
// diverFor(input, route) returns the policy function (self-contained source: the harness sends it to
// the page as text). Routes:
//   'tour'    surface → down the colonnade → the basin floor (a level pass, a pause) → through the
//             temple → a slow turn round it → past the ruined wall → up to open water
//   'column'  straight at a standing column at half its height, held for G.seconds (a solid must stop or turn it)
//   'pillar'  straight at one of the temple's pillars from outside
//   'wall'    straight at the ruined wall (a target wide enough to be hit at the burst's nine metres a second)
//   'roof'    under the temple's roof, then the climb held (the roof must hold it down)
//   'bed'     the dive held all the way down over open sand, then held on (the bed must hold it up)
// What it measured is in mem (legs, the deepest point, the least water under the body and to stone,
// touches, corrections, the camera's boom and eye); summary(mem) makes the score's rows.

const R = { leanX: 40, leanY: 40, crouch: 2, tall: 2, armsOut: 2.5, armsUp: 2.5, handsFwd: 2.5, yaw: 90, stepX: 0.8 };
export const BODIES = {
  keys: { input: 'keys', performer: { seed: 1, rates: R } },
  lean: { input: 'lean', performer: { seed: 1, rates: R }, kick: { hz: 1.2, amp: 0.25 }, squat: 0.6, lean: 9 },
  point: { input: 'point', performer: { seed: 3, framing: 'upper', rates: { ...R, leanY: 60 } }, kick: { hz: 1.2, amp: 0.25 }, fold: 30, lean: 9 },
};

/** The player. P = body, G = goal. Runs in the page; must not close over anything. */
const DIVER = function (s, t, mem, P, G) {
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const A = s.arcade;
  if (!A) return { tag: 'no arcade layer', done: true };
  // (with ?deep=off there is no `deep` block: the same route is then swum on what the parent build offers, by the
  // host's own depth reading, so the two can be compared)
  const D = A.deep || { off: true, on: false, depth: -s.y, bed: (s.depthHere ?? 0) + s.y, bodyBed: 99, stone: 99, touches: 0, pushes: 0 };
  const Rn = A.ruins, V = A.verb;
  const keys = P.input === 'keys';
  if (mem.i === undefined) {
    Object.assign(mem, { i: 0, legAt: t, legs: [], maxDepth: 0, minBed: 99, minBodyBed: 99, minStone: 99, minEye: 99, minBoom: 1, touches0: D.touches || 0, pushes0: D.pushes || 0, blocked: [], through: false, holdAt: null, said: {}, seq: 0, trail: [], stuckS: 0, deepS: 0, layerOn: [], startT: null, floorHit: null, speedAtBed: [] });
  }
  if (!Rn || !Rn.temple) return { tag: 'no ruins in this world', done: true, note: mem.said.none ? undefined : (mem.said.none = 'the drowned temple is not placed (or switched off): nothing to swim') };
  for (const e of A.bus || []) { if (e.seq <= mem.seq) continue; mem.seq = e.seq; if (e.type === 'deep:layer') mem.layerOn.push({ on: e.data.on, t: +t.toFixed(1), depth: e.data.depthM }); if (e.type === 'air:start' && !e.data.hop) mem.leapt = (mem.leapt || 0) + 1; if (e.type === 'burst') mem.bursts = (mem.bursts || 0) + 1; }

  // ---- a body first takes the standing start and the sea trial, by doing what the cue says
  if (!keys) {
    if (!s.body || !s.body.calibrated) return { tag: 'standing start', pose: {} };
    if (mem.calT === undefined) mem.calT = t;
    if (t - mem.calT < 1.3 && V && !V.trial) return { tag: 'settling' };
    if (V && V.trial) {
      const st = V.trial.step, fold = P.fold !== undefined;
      const squat = fold ? { leanY: P.fold } : { crouch: P.squat };
      if (st === 'lean-a') return { tag: 'trial lean', pose: { leanX: P.lean } };
      if (st === 'lean-b') return { tag: 'trial lean back', pose: { leanX: -P.lean } };
      if (st === 'swim') {
        // the trial's swim is toward the open water the route begins in, not wherever the start happens to face
        // (north, at the island: in the Moanara cove thirteen seconds of that ends beside the float, where the trial's
        // next step, both arms up, boards a craft and the trial never ends: seen in the page, 2026-12-20)
        let e = Math.atan2(Rn.axis.x - s.x, Rn.axis.z0 - 34 - s.z) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
        return { tag: 'trial swim', pose: { leanX: clamp((s.steer ?? 1) * e * 14, -7, 7) }, kick: P.kick };
      }
      if (st === 'squat-1' || st === 'squat-2') return { tag: 'trial squat', pose: squat };
      if (st === 'up-2') return { tag: 'trial up', pose: fold ? { armsUp: 1 } : {} };
      if (st === 'arms') return { tag: 'trial arms', pose: V.trial.t < 1.3 ? { armsUp: 1 } : {} };
      return { tag: 'trial' };
    }
  }
  if (mem.startT === null) { mem.startT = t; mem.legAt = t; }

  // ---- the route, laid once from where the ruins are in this world
  if (!mem.route) {
    const T = Rn.temple, ax = Rn.axis, c0 = (Rn.columns && Rn.columns[0]) || [ax.x, ax.z0];
    const routes = {
      tour: [
        { tag: 'out to the colonnade', x: ax.x, z: ax.z0 - 34, y: -1.4, r: 6 },
        { tag: 'dive to the colonnade', x: ax.x, z: ax.z0 - 4, clear: 2.4, r: 3 },
        { tag: 'down the colonnade', x: ax.x, z: (ax.z0 + ax.z1) / 2, clear: 1.8, r: 2.5 },
        { tag: 'into the basin', x: ax.x, z: ax.z1 + 3, clear: 1.4, r: 2.5 },
        { tag: 'level pass over the basin floor', x: T.in.x, z: T.in.z - 2, clear: 1.0, r: 1.8, slow: true },
        { tag: 'pause on the basin floor', hold: 3, clear: 1.0 },
        { tag: 'into the temple', x: T.in.x, z: T.in.z, clear: 1.5, r: 1.6, slow: true },
        { tag: 'under the roof', x: T.x, z: T.z, clear: 1.6, r: 1.6, slow: true, mark: 'through' },
        { tag: 'out of the temple', x: T.out.x, z: T.out.z, clear: 1.6, r: 1.8, slow: true },
        { tag: 'slow turn round the temple (south)', x: T.x - 11, z: T.z + 7, clear: 2.2, r: 3, coast: true },
        { tag: 'round the temple (west)', x: T.x - 12, z: T.z - 5, clear: 2.4, r: 3 },
        ...(Rn.ruin ? [{ tag: 'past the ruined wall', x: Rn.ruin.x - 8, z: Rn.ruin.z - 9, clear: 2.5, r: 3 }] : []),
        { tag: 'back up the colonnade', x: ax.x, z: ax.z1 - 4, clear: 3, r: 3 },
        { tag: 'climb to open water', x: ax.x, z: ax.z0 - 22, y: -2.2, r: 7, surface: true },
      ],
      column: [
        { tag: 'come round to the column', x: c0[0], z: c0[1] - 22, clear: 3, r: 3 },
        { tag: 'line up on the column', x: c0[0], z: c0[1] - 13, clear: 3, r: 1.0, slow: true },
        { tag: 'straight at the column', x: c0[0], z: c0[1], clear: 3, r: 0.1, press: G.seconds || 5, fast: !!G.fast },
      ],
      pillar: [
        { tag: 'line up on the pillar', x: T.x + Math.sin(T.heading + Math.PI + Math.PI / 8) * 18, z: T.z + Math.cos(T.heading + Math.PI + Math.PI / 8) * 18, clear: 2, r: 2.5 },
        { tag: 'straight at the pillar', x: T.x + Math.sin(T.heading + Math.PI + Math.PI / 8) * 4.9, z: T.z + Math.cos(T.heading + Math.PI + Math.PI / 8) * 4.9, clear: 2, r: 0.1, press: G.seconds || 5, fast: !!G.fast },
      ],
      wall: Rn.ruin ? [
        { tag: 'line up on the ruined wall', x: Rn.ruin.x - 17, z: Rn.ruin.z - 12, clear: 2.2, r: 3 },
        { tag: 'straight at the ruined wall', x: Rn.ruin.x, z: Rn.ruin.z, clear: 2.2, r: 0.1, press: G.seconds || 5, fast: !!G.fast },
      ] : [],
      roof: [
        { tag: 'down to the temple', x: T.in.x, z: T.in.z - 6, clear: 1.6, r: 2.5 },
        { tag: 'under the roof', x: T.x, z: T.z, clear: 1.8, r: 1.2, slow: true },
        { tag: 'the climb held under the roof', hold: G.seconds || 5, climb: true },
      ],
      bed: [
        { tag: 'out over open sand', x: ax.x - 38, z: ax.z0 + 4, y: -1.4, r: 6 },
        { tag: 'the dive held to the bed and on', x: ax.x - 38, z: ax.z0 + 60, press: G.seconds || 8, dive: true, r: 0.1 },
      ],
    };
    mem.route = routes[G.route || 'tour'];
  }

  // ---- what this look shows
  mem.maxDepth = Math.max(mem.maxDepth, D.depth);
  if (D.depth > 4) { mem.minBed = Math.min(mem.minBed, D.bed); mem.minBodyBed = Math.min(mem.minBodyBed, D.bodyBed); }
  if (typeof D.stone === 'number') mem.minStone = Math.min(mem.minStone, D.stone);
  if (D.cam) { mem.minEye = Math.min(mem.minEye, D.cam.eye); mem.minBoom = Math.min(mem.minBoom, D.cam.boom); }
  if (D.on) mem.deepS += 1 / 30;
  // the temple's floor, measured by being there: the water under the body, from the layer's own reading of the bed
  // (the site's own figure is used until then, and on the parent build, where the host's reading is of the roof)
  // (A copy of the game made before 2026-12-20 04:15 gives the temple's ROOF TOP as its floor in `ruins`: where the
  // two disagree by more than 2 m the measured one is used.)
  const dC = Math.hypot(s.x - Rn.temple.x, s.z - Rn.temple.z);
  if (!D.off && typeof D.bed === 'number' && dC < 2.5 && (mem.tfD === undefined || dC < mem.tfD)) { mem.tfD = dC; mem.tf = +(s.y - D.bed).toFixed(2); }
  mem.floor = mem.tf !== undefined && Math.abs(mem.tf - Rn.temple.floor) > 2 ? mem.tf : Rn.temple.floor;
  if (D.min) mem.cum = D.min; // the page's own minima over every frame (a look 30 times a second can miss a touch)
  mem.layerOff = !!D.off; mem.touches = (D.touches || 0) - mem.touches0; mem.pushes = (D.pushes || 0) - mem.pushes0; mem.worstPen = D.worstPen || 0; mem.roofRefused = D.roofRefused || 0;
  // how high over the bed the body was carried inside the temple's plan (a lift over the roof shows here)
  if (dC < 3.5) { mem.inYMax = Math.max(mem.inYMax ?? -999, s.y); mem.inYMin = Math.min(mem.inYMin ?? 999, s.y); }
  if (mem.inYMax !== undefined) { mem.inTempleMax = +(mem.inYMax - mem.floor).toFixed(2); mem.inTempleMin = +(mem.inYMin - mem.floor).toFixed(2); }
  if (mem.trail.length === 0 || t - mem.trail[mem.trail.length - 1].t >= 1) mem.trail.push({ t: +t.toFixed(1), x: +s.x.toFixed(1), y: +s.y.toFixed(1), z: +s.z.toFixed(1), bed: D.bed, leg: mem.i });

  const leg = mem.route[mem.i];
  const finish = (note) => ({ tag: 'done', done: true, note: mem.said.done ? undefined : (mem.said.done = note) });
  if (!leg) return finish(`route ${G.route || 'tour'} swum in ${(t - mem.startT).toFixed(0)} s: deepest ${mem.maxDepth.toFixed(1)} m, least water under the body ${mem.minBodyBed.toFixed(2)} m`);
  const next = (why) => { mem.legs.push({ tag: leg.tag, s: +(t - mem.legAt).toFixed(1), why, depth: D.depth, bed: D.bed }); mem.i++; mem.legAt = t; mem.holdAt = null; mem.press0 = null; };
  const el = t - mem.legAt;

  // ---- steering and depth, as intents
  let turn = 0, pitchWant = null, swim = 1, brake = false;
  if (leg.hold !== undefined) {
    // a pause: the brake (keys), or stillness (a body does nothing at all)
    if (el > leg.hold) { next('held'); return { tag: leg.tag }; }
    brake = !leg.climb; swim = 0;
    if (leg.climb) { pitchWant = -1.2; swim = 1; }
    else pitchWant = 0;
  } else {
    const dx = leg.x - s.x, dz = leg.z - s.z, dist = Math.hypot(dx, dz);
    const bearing = wrap(Math.atan2(dx, dz) - s.yaw);
    turn = bearing;
    if (leg.press !== undefined) {
      // a negative: the input is held straight at the thing for a time, whatever happens
      if (mem.press0 === null || mem.press0 === undefined) { if (dist < 9 || leg.dive) mem.press0 = t; }
      if (mem.press0 !== null && mem.press0 !== undefined && t - mem.press0 > leg.press) { next('pressed'); return { tag: leg.tag }; }
    } else if (dist < leg.r) {
      if (leg.mark === 'through' && s.y - mem.floor < 4.2) mem.through = true; // under the roof (its underside is 4.7 m above the floor), not over it
      next('reached'); return { tag: leg.tag };
    } else if (el > (leg.limit || 45)) { mem.blocked.push({ leg: leg.tag, x: +s.x.toFixed(1), y: +s.y.toFixed(1), z: +s.z.toFixed(1), dist: +dist.toFixed(1) }); next('TIMED OUT'); return { tag: leg.tag }; }
    // depth: an absolute height (near the surface) or a clearance over the bed
    if (leg.dive) pitchWant = 1.4;
    else if (leg.y !== undefined) { const err = leg.y - s.y; pitchWant = clamp(-err * 0.35, -1.1, 1.1); }
    else { const err = D.bed - leg.clear; pitchWant = clamp(err * 0.45, -0.9, 1.1); }
    if (leg.slow) swim = dist > 2 ? 0.6 : 0.35;
    if (leg.coast) swim = 0.3;
    // the pace a person keeps: slower where the way is narrow, slower still to come round a tight turn
    // (the dolphin turns in half the room at half the speed), the full pace in open water
    mem.pace = leg.fast ? 99 : leg.slow ? 2.6 : leg.coast ? 2.0 : Math.abs(turn) > 0.7 ? 2.8 : dist < 6 ? 3.6 : 5.4;
  }
  // stuck: no progress for a second (reported). A person held up against stone turns away and comes round
  // again: so does the diver (a turn held one way for a second and a half, the other way the next time)
  const moved = mem.lastP ? Math.hypot(s.x - mem.lastP.x, s.z - mem.lastP.z, s.y - mem.lastP.y) : 1;
  if (!mem.lastP || t - mem.lastP.t > 1) {
    if (mem.lastP && moved < 0.25 && leg.hold === undefined && leg.press === undefined) { mem.stuckS += t - mem.lastP.t; mem.awayUntil = t + 1.5; mem.awaySide = -(mem.awaySide || -1); mem.turnedAway = (mem.turnedAway || 0) + 1; }
    mem.lastP = { x: s.x, y: s.y, z: s.z, t };
  }
  if (mem.awayUntil && t < mem.awayUntil && leg.hold === undefined && leg.press === undefined) { turn = mem.awaySide * 1.2; swim = 1; }
  // near the surface the climb is eased off, so that coming up is not a leap (holding the climb through the surface
  // is the old breach, as it always was)
  if (pitchWant !== null && pitchWant < 0 && s.y > -6 && !leg.climb) pitchWant = Math.max(pitchWant, -0.2 * Math.min(1, Math.max(0, (-s.y - 1.4) / 4.6)));

  const steerSign = s.steer ?? 1;
  if (keys) {
    const k = [];
    // turn: tap toward the bearing (a key is all or nothing; small errors are left alone)
    const tr = turn * steerSign;
    if (Math.abs(turn) > (leg.press !== undefined ? 0.02 : 0.07)) k.push(tr > 0 ? 'KeyD' : 'KeyA'); // (aimed with care when the point is to hit something)
    if (pitchWant !== null) {
      const e = pitchWant - s.pitch;
      if (e > 0.1) k.push('KeyW'); else if (e < -0.1) k.push('KeyS');
    }
    const pace = mem.pace ?? 5.4;
    if (brake || (leg.hold === undefined && s.speed > pace + 2.2)) k.push('KeyX'); // (the brake, to come down from a fast run)
    else if (swim > 0 && s.speed < pace) k.push('Space'); // (Space while under the pace: on and off, as a hand does)
    if (leg.fast) k.push('ShiftLeft');
    return { tag: leg.tag, keys: k, noBody: true };
  }
  // a body: leans. Forward (+) noses down, back noses up. The waist-up body never leans forward (that is
  // its squat): it points one arm ahead to go down, and lets it fall to level off
  let leanY = 0, point = false;
  if (pitchWant !== null) {
    const e = pitchWant - s.pitch;
    if (P.input === 'point') { if (e > 0.12) point = true; else if (e < -0.08) leanY = clamp(e * 22, -9, 0); }
    else leanY = clamp(e * 22, -9, 10);
  }
  const leanX = clamp(steerSign * turn * 14, -8, 8);
  const pose = brake ? {} : { leanX, leanY };
  // a body keeps its pace by kicking or gliding (a steady rhythm at speed builds the surge: nine metres a second
  // is no pace for a doorway)
  const kick = swim > 0 && !brake && s.speed < (mem.pace ?? 5.4) ? { hz: P.kick.hz, amp: P.kick.amp } : undefined;
  return { tag: leg.tag, pose, kick, point: point && !brake };
};

export function diverFor(body, goal) {
  const P = BODIES[body];
  if (!P) throw new Error(`unknown diver body ${body}`);
  return new Function('s', 't', 'mem', `const P = ${JSON.stringify(P)}; const G = ${JSON.stringify(goal)}; return (${DIVER.toString()})(s, t, mem, P, G);`);
}

/** what the diver did, as a score's rows */
export function summary(mem) {
  const f = (v, d = 2) => (typeof v === 'number' && Math.abs(v) < 90 ? +v.toFixed(d) : null);
  return {
    'legs': (mem.legs ?? []).map((l) => `${l.tag} ${l.s} s${l.why === 'reached' || l.why === 'held' || l.why === 'pressed' ? '' : ' ' + l.why}`).join(' → '),
    'deepest (m below the surface)': f(mem.maxDepth, 1),
    'least water under the reference point (m)': f(mem.minBed),
    'least water under the body (m)': f(mem.minBodyBed),
    'least water between the body and stone (m)': f(mem.minStone),
    'camera: least water between the eye and stone (m)': f(mem.minEye),
    'camera: shortest boom (share of its length)': f(mem.minBoom),
    'seconds in the deep layer': f(mem.deepS, 1),
    'the layer (on / off, depth)': (mem.layerOn ?? []).map((l) => `${l.on ? 'on' : 'off'} ${l.depth} m @${l.t}`).join(', '),
    'under the temple roof': !!mem.through,
    'height over the temple floor while inside its plan (m, least to most; the roof\'s underside is 4.7)': mem.inTempleMin !== undefined ? `${f(mem.inTempleMin, 1)} to ${f(mem.inTempleMax, 1)}` : 'never inside',
    'touches of stone / corrections out of stone / deepest overlap before one (m)': `${mem.touches ?? 0} / ${mem.pushes ?? 0} / ${f(mem.worstPen ?? 0, 3)}`,
    'the page\'s own minima over every frame': mem.cum ? `stone ${mem.cum.stone} m, bed ${mem.cum.bodyBed} m, eye ${mem.cum.eye} m, boom ${mem.cum.boom}, deepest ${mem.cum.maxDepth} m` : '(none: the layer is off)',
    'legs given up (blocked)': (mem.blocked ?? []).length ? mem.blocked : 0,
    'times held up and turned away': mem.turnedAway ?? 0,
    'seconds without moving (outside a pause)': f(mem.stuckS, 1),
    'leaps': mem.leapt ?? 0,
    'bursts': mem.bursts ?? 0,
  };
}

/** the verdict of a route, from what the diver measured (a negative passes when the solid held) */
export function verdict(mem, route, body) {
  const c = mem.cum || {}, blocked = (mem.blocked ?? []).length;
  const stone = typeof c.stone === 'number' ? c.stone : mem.minStone, bodyBed = typeof c.bodyBed === 'number' ? c.bodyBed : mem.minBodyBed;
  const fail = [];
  if (mem.layerOff) fail.push('the underwater layer is off (deep=off): this is the parent build\'s behaviour');
  if (!mem.said || !mem.said.done) fail.push(`the route was not finished (at leg ${mem.i ?? 0}: ${(mem.route && mem.route[mem.i] && mem.route[mem.i].tag) || '?'})`);
  if (stone < 0) fail.push(`a part of the body was ${(-stone).toFixed(2)} m inside stone`);
  if (bodyBed < 0.03) fail.push(`a part of the body came within ${bodyBed.toFixed(2)} m of the bed`);
  if (route === 'tour') {
    if (blocked) fail.push(`${blocked} leg(s) given up: ${mem.blocked.map((b) => b.leg).join(', ')}`);
    if (!mem.through) fail.push('it did not pass under the temple roof');
    if (mem.maxDepth < -mem.floor - 2) fail.push(`deepest ${mem.maxDepth.toFixed(1)} m: not within 2 m of the basin floor (${(-mem.floor).toFixed(1)} m)`);
    const leaps = mem.leapt ?? 0, allowed = body === 'keys' ? 0 : 2; // a body's sea trial has one leap in it; its climb out may end in one
    if (leaps > allowed) fail.push(`${leaps} leaps (at most ${allowed} expected)`);
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: the tour in ${(mem.legs ?? []).reduce((a, l) => a + l.s, 0).toFixed(0)} s, to ${mem.maxDepth.toFixed(1)} m (the basin floor is ${(-mem.floor).toFixed(1)} m), under the roof, no leg given up; least water to stone ${Number(stone).toFixed(2)} m, under the body ${Number(bodyBed).toFixed(2)} m`;
  }
  if (route === 'column' || route === 'pillar' || route === 'wall') {
    if (!(mem.touches > 0) && !mem.layerOff && fail.length === 0) return `SKIP: the line missed the ${route} (least water to it ${Number(stone).toFixed(2)} m), so nothing was tested: this is not a collision result; play it again`;
    if (!(mem.touches > 0)) fail.push('it never met the stone (the line missed)');
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: held against the ${route} for ${(mem.legs ?? []).slice(-1)[0]?.s ?? '?'} s: never inside it (least water to stone ${Number(stone).toFixed(2)} m), ${mem.touches} touch(es), ${mem.pushes} correction(s)`;
  }
  if (route === 'roof') {
    if (mem.inTempleMax === undefined) fail.push('it never got inside the temple');
    else if (mem.inTempleMax > 4.6) fail.push(`inside the temple's plan it was ${mem.inTempleMax.toFixed(1)} m over the floor: through or over the roof (underside 4.7 m)`);
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: the climb held under the roof: never higher than ${mem.inTempleMax.toFixed(1)} m over the floor inside the temple (underside 4.7 m), never inside stone (${Number(stone).toFixed(2)} m)`;
  }
  if (route === 'bed') {
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: the dive held to the bed and on: deepest ${mem.maxDepth.toFixed(1)} m, least water under the body ${Number(bodyBed).toFixed(2)} m, under the reference point ${Number(mem.minBed).toFixed(2)} m`;
  }
  return fail.length ? `FAIL: ${fail.join('; ')}` : 'PASS';
}

/** a policy object for a route and a body (the files beside this one are one line each) */
export function deepPolicy(name, body, route, o = {}) {
  const B = BODIES[body];
  return {
    name,
    describe: o.describe,
    seconds: o.seconds ?? 170,
    ...(body === 'keys' ? { persona: 'keyboard' } : {}),
    ...(o.flags ? { flags: o.flags } : {}),
    state: ['deep', 'ruins', 'verb', 'bus'],
    performer: B.performer,
    policy: diverFor(body, { route, seconds: o.press ?? 6, fast: !!o.fast }),
    score({ mem }) { return { ...summary(mem), verdict: verdict(mem, route, body) }; },
  };
}
