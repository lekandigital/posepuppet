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
//   'head'    the carved stone head, from a frame of the page (needs ?deepTestPlace): the dolphin is put where the page
//             had it a second and a half before it was first held there on 2026-12-21 (coming round the head's
//             south-west flank in a hard turn, 4.7 m/s), and swum on as the tour swims it: for the temple's gate,
//             under its roof, out, and up. G.again does it over (0: once). The head's shell has an opening 0.67 m
//             wide there: the dolphin's nose fits it and its chest does not
//   'glance'  AT AN ANGLE at a face of the ruined wall's corner (G.face, G.angle off the face's normal, G.pace
//             slow | cruise | fast, G.hand hold | steer): the heading held through the stone (or the turn held
//             into it) for G.seconds while it slides along, then away to open water, then through the wall's
//             own doorway and out (an open passage beside the stone must stay one)
// The ruined wall, at swimming height, is a corner of thin wall with a doorway in one leg (measured in
// test/arcade/underwater/_wallmodel.ts and _wallelev.ts; the same figures are used by the offline sweep _glance.ts).
// In the wall's own frame (x to its right, z ahead; world = centre + rotation by ruins.ruin.yaw):
//   leg A  along x from 1.5 to 5.75 at z 0.94, a quarter of a metre thick; a DOORWAY in it from x 3.06 to 4.31,
//          from the bed to 2.1 m over it
//   leg B  along z from -3.5 to 1.0 at x 5.15 (the long whole wall); they meet at (5.3, 1.0)
//   north of A and west of B is the inside of the corner: open to the north-west, toward the colonnade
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
    Object.assign(mem, { i: 0, legAt: t, legs: [], maxDepth: 0, minBed: 99, minBodyBed: 99, minStone: 99, minEye: 99, minBoom: 1, touches0: D.touches || 0, pushes0: D.pushes || 0, blocked: [], through: false, holdAt: null, said: {}, seq: 0, trail: [], stuckS: 0, deepS: 0, layerOn: [], startT: null, floorHit: null, speedAtBed: [], g: null, pinch0: null });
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
  if (mem.startT === null) { mem.startT = t; mem.legAt = t; mem.wantFast = !!G.fast || G.pace === 'fast'; }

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
        // (down the MIDDLE of the colonnade to the line-up, five metres from either row, and three metres over the bed
        // all the way in: laid along the west row the dolphin brushed a column at 4.5 m/s before it had lined up, and
        // that brush, not the wall, was the run's first touch. Seen in the page, 2026-12-21; 09 measured the same.)
        { tag: 'out to the colonnade', x: ax.x, z: ax.z0 - 34, y: -1.4, r: 6 },
        { tag: 'dive between the rows', x: ax.x, z: ax.z0 + 2, clear: 3.4, r: 3 },
        { tag: 'line up on the ruined wall', x: ax.x, z: ax.z1 - 1, clear: 3.0, r: 2 },
        { tag: 'straight at the ruined wall', x: Rn.ruin.x, z: Rn.ruin.z, clear: 3.0, r: 0.1, press: G.seconds || 5, fast: !!G.fast },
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
      head: (() => {
        // the page's frames: L-tour-lean-c-191309 at 59.43 s, and L-tour-lean-175937 at 88.34 s
        // (taken on the original island, where the head is at (-9, -17.91, 147). In a world that has it elsewhere, in
        // Moanara 2.85 m lower, the frames are moved with it: the same approach to the same stone, no longer the page's own)
        const H0 = { x: -9, y: -17.91, z: 147 }, H = Rn.head || H0, sh = { x: H.x - H0.x, y: H.y - H0.y, z: H.z - H0.z };
        const moved = Math.hypot(sh.x, sh.y, sh.z) > 0.05;
        mem.headShift = moved ? +sh.y.toFixed(2) : 0;
        const frames = [{ x: -8.43, y: -16.19, z: 149.76, yaw: 3.587, pitch: -0.24, roll: -0.71, speed: 4.7 }, { x: -8.79, y: -15.82, z: 150.35, yaw: 3.532, pitch: -0.34, roll: -0.63, speed: 3.9 }]
          .map((f) => (moved ? { ...f, x: f.x + sh.x, y: f.y + sh.y, z: f.z + sh.z } : f));
        const legs = [];
        for (let i = 0; i <= (G.again || 0); i++) {
          legs.push({ tag: `put where the page had it (${i + 1})`, place: G.place || frames[i % 2] });
          legs.push({ tag: 'into the temple', x: T.in.x, z: T.in.z, clear: 1.5, r: 1.6, slow: true, limit: 40, head: true });
          legs.push({ tag: 'under the roof', x: T.x, z: T.z, clear: 1.6, r: 1.6, slow: true, mark: 'through' });
          legs.push({ tag: 'out of the temple', x: T.out.x, z: T.out.z, clear: 1.6, r: 1.8, slow: true });
        }
        legs.push({ tag: 'back up the colonnade', x: ax.x, z: ax.z1 - 4, clear: 3, r: 3 });
        legs.push({ tag: 'climb to open water', x: ax.x, z: ax.z0 - 22, y: -2.2, r: 7, surface: true });
        return legs;
      })(),
      glance: (() => {
        if (!Rn.ruin) return [];
        const yw = typeof Rn.ruin.yaw === 'number' ? Rn.ruin.yaw : -0.5, c = Math.cos(yw), sn = Math.sin(yw); // (-0.5: where the wall is first tried; a copy of the game older than 2026-12-21 does not say)
        const W = (mx, mz) => ({ x: Rn.ruin.x + mx * c + mz * sn, z: Rn.ruin.z - mx * sn + mz * c });
        const V = (mx, mz) => ({ x: mx * c + mz * sn, z: -mx * sn + mz * c });
        // The run-in is ONE straight line, laid in the wall's own frame from G.from to G.aim (a point on a face) and
        // held on through the stone: thirteen metres of it, so that the dolphin is on the line and at its pace when
        // it arrives. Which face is met, and at what angle, is read from the game's own contact normal. The lines
        // (each checked for clear water a body's width either side, test/arcade/underwater/_lines.ts):
        //   from the north, between the two piers, onto leg A's north face beside its doorway (default: G.from, G.aim unset)
        //   from the north-west onto leg B's west face, sliding into the corner (G.from [-6.4, -12.4], G.aim [5.02, -1.2])
        //   from the west, along the inside of leg A, onto leg B nearly head-on
        const A0 = { z: 0.94 }, from = G.from || [-3.3, -11.2], aim = G.aim || [2.0, 0.82];
        const dl = Math.hypot(aim[0] - from[0], aim[1] - from[1]), d = [(aim[0] - from[0]) / dl, (aim[1] - from[1]) / dl];
        const pre = W(from[0], from[1]), far = W(aim[0] + d[0] * 30, aim[1] + d[1] * 30), P0 = W(aim[0], aim[1]);
        // the way in: down the run-in's own line from forty metres back, high over the boulder field north of the wall
        // (nothing stands within a metre of that line: test/arcade/underwater/_transit.ts), so that the first stone
        // the dolphin meets on this route is the wall
        const dW = V(d[0], d[1]), backW = (k) => ({ x: pre.x - dW.x * k, z: pre.z - dW.z * k }), t1 = backW(42), t2 = backW(24), t3 = backW(10);
        const nook = W(-2.5, -3.0);
        mem.wall = { W: [Rn.ruin.x, Rn.ruin.z, c, sn], doorX: [3.06, 4.31], Az: A0.z, base: typeof Rn.ruin.base === 'number' ? Rn.ruin.base : null };
        const lo = G.clear ?? 2.0; // (the wall's own middle height over the bed at its foot)
        const pace = G.pace === 'slow' ? 2.6 : G.pace === 'fast' ? 99 : 5.4;
        const legs = [
          { tag: 'out toward the wall', x: t1.x, z: t1.z, y: -1.4, r: 6 },
          { tag: 'dive on the wall\'s line', x: t2.x, z: t2.z, clear: 5, r: 3.5 },
          { tag: 'over the boulders', x: t3.x, z: t3.z, clear: 4.5, r: 3 },
          { tag: 'onto the run-in', x: pre.x, z: pre.z, clear: 4.5, r: 2.6 },
          { tag: 'at the wall, at an angle', x: far.x, z: far.z, clear: 4.5, low: lo, r: 0.1, glance: true, press: G.seconds || 4, fast: G.pace === 'fast',  pace, hand: G.hand || 'hold', d: V(d[0], d[1]), P: P0, limit: 40 },
          // away: to open water on whichever side of the wall the press left it (a heading held at leg A beside its
          // doorway takes the dolphin through the doorway: it is then south of the wall), and on out past the ruin
          { tag: 'away to open water', pick: [nook, W(3.6, 6.5)], x: nook.x, z: nook.z, clear: lo + 0.3, r: 2.2, away: true, limit: 25 },
        ];
        if (G.door === true) {
          // the wall's own doorway, deliberately, from the inside of the corner out to the south (a body goes through
          // it within about fifteen degrees of straight: it is lined up on from six metres off, slowly)
          const dn = W(3.69, -5.2), ds = W(3.69, 4.2), dd = V(0, 1);
          legs.push({ tag: 'line up on the doorway', x: dn.x, z: dn.z, clear: 1.3, r: 1.2, slow: true, limit: 25 });
          legs.push({ tag: 'through the doorway', x: ds.x, z: ds.z, clear: 1.05, r: 1.0, slow: true, mark: 'door', line: { x: dn.x, z: dn.z, dx: dd.x, dz: dd.z }, limit: 25 });
        }
        legs.push({ tag: 'out past the ruin', pick: [t3, W(1.0, 16.5)], x: t3.x, z: t3.z, clear: 3.0, r: 3 });
        return legs;
      })(),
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
  // cold start (2026-12-22): how long the solid volumes took to be whole, and how near the dolphin came meanwhile to a
  // structure whose volume was not built yet (there its category's field stands in for it, as a block)
  if (typeof D.nearUnbuilt === 'number' || D.ready !== undefined) {
    const c = mem.cold || (mem.cold = { least: 999, looks: 0, seenReadyAt: null, builtAtFirstLook: D.built ?? null, of: D.of ?? null, says: typeof D.nearUnbuilt === 'number' });
    // (… and for how long it was AT one, in its plan box where the stand-in is the block, and within five metres of one)
    const dl = c.lastT === undefined ? 0 : Math.min(0.2, t - c.lastT); c.lastT = t;
    if (!D.ready) { c.looks++; if (typeof D.nearUnbuilt === 'number') { c.least = Math.min(c.least, D.nearUnbuilt); if (D.nearUnbuilt <= 0) c.atS = (c.atS || 0) + dl; if (D.nearUnbuilt < 5) c.nearS = (c.nearS || 0) + dl; } }
    else if (c.seenReadyAt === null) c.seenReadyAt = +(t - (mem.startT ?? t)).toFixed(1);
    c.readyS = D.readyS ?? null; c.buildMs = D.buildMs ?? null; c.worstMs = D.sliceMs ?? null;
  }
  mem.layerOff = !!D.off; mem.touches = (D.touches || 0) - mem.touches0; mem.pushes = (D.pushes || 0) - mem.pushes0; mem.worstPen = D.worstPen || 0; mem.roofRefused = D.roofRefused || 0;
  // how high over the bed the body was carried inside the temple's plan (a lift over the roof shows here)
  if (dC < 3.5) { mem.inYMax = Math.max(mem.inYMax ?? -999, s.y); mem.inYMin = Math.min(mem.inYMin ?? 999, s.y); }
  if (mem.inYMax !== undefined) { mem.inTempleMax = +(mem.inYMax - mem.floor).toFixed(2); mem.inTempleMin = +(mem.inYMin - mem.floor).toFixed(2); }
  if (mem.trail.length === 0 || t - mem.trail[mem.trail.length - 1].t >= 1) mem.trail.push({ t: +t.toFixed(1), x: +s.x.toFixed(1), y: +s.y.toFixed(1), z: +s.z.toFixed(1), bed: D.bed, leg: mem.i });

  const leg = mem.route[mem.i];
  // ---- the first touch of stone on the route: when, on which leg, and how fast the dolphin was going (the fastest of
  // the third of a second before: a "fast" negative that arrived at the cruising pace is not one; seen by 09, 2026-12-21)
  { const h = mem.spd || (mem.spd = []); h.push({ t, v: s.speed, x: s.x, y: s.y, z: s.z }); if (h.length > 24) h.shift();
    if (mem.touch1 === undefined && (D.touches || 0) > mem.touches0) { let j = h.length - 1; while (j > 0 && t - h[j].t < 0.3) j--; const dt = t - h[j].t, path = dt > 0 ? Math.hypot(s.x - h[j].x, s.y - h[j].y, s.z - h[j].z) / dt : 0; mem.touch1 = { t: +t.toFixed(1), leg: leg ? leg.tag : 'done', speed: +Math.max(...h.slice(j).map((q) => q.v)).toFixed(2), pathSpeed: +path.toFixed(2), speedIn: +(h.length > 1 ? h[h.length - 2].v : s.speed).toFixed(2), depth: +D.depth.toFixed(1) }; } }
  // ---- an oblique meeting, measured: from the run-in to the moment it is away
  if (D.pinch && mem.pinch0 === null) mem.pinch0 = { holds: D.pinch.holds, wedgeBacks: D.pinch.wedgeBacks, backOuts: D.pinch.backOuts, backOffs: D.pinch.backOffs || 0 };
  if (D.pinch && mem.pinch0) mem.pinch = { holds: D.pinch.holds - mem.pinch0.holds, wedgeBacks: D.pinch.wedgeBacks - mem.pinch0.wedgeBacks, backOuts: D.pinch.backOuts - mem.pinch0.backOuts, backOffs: (D.pinch.backOffs || 0) - mem.pinch0.backOffs };
  if (leg && leg.glance && !mem.g) mem.g = { t0: t, hist: [], met: null, slid: 0, along: 0, minSpeed: 99, minStone: 99, minBed: 99, minEye: 99, minBoom: 1, rise: 0, sink: 0, jump: 0, pressEnd: null, away: null, lastTouch: null, touches0: D.touches || 0 };
  if (mem.g && !mem.g.done) {
    const g = mem.g, h = g.hist;
    h.push({ t, x: s.x, y: s.y, z: s.z, v: s.speed, st: typeof s.time === 'number' ? s.time : t }); if (h.length > 40) h.shift();
    const prev = h.length > 1 ? h[h.length - 2] : null, step = prev ? Math.hypot(s.x - prev.x, s.y - prev.y, s.z - prev.z) : 0;
    if (D.touching) g.lastTouch = { x: s.x, y: s.y, z: s.z, t };
    if (!g.met && (D.touches || 0) > g.touches0 && leg && leg.glance) {
      g.runIn = mem.runIn || null;
      // the first touch: how fast, and at what angle to the stone's own face there (the game's contact normal), from
      // the path of the last third of a second, not from where the nose points
      let j = h.length - 1; while (j > 0 && t - h[j].t < 0.3) j--;
      const dt = t - h[j].t, vx = dt > 0 ? (s.x - h[j].x) / dt : 0, vz = dt > 0 ? (s.z - h[j].z) / dt : 0, sp = Math.hypot(vx, vz);
      const gn = D.last && D.last.n ? D.last.n : null, w = mem.wall;
      // (the normal's level part; a face is a wall where that is most of it)
      const nl = gn ? Math.hypot(gn[0], gn[2]) : 0, nx = nl > 0.3 ? gn[0] / nl : -leg.d.x, nz = nl > 0.3 ? gn[2] / nl : -leg.d.z;
      const into = -(vx * nx + vz * nz), tx = -nz, tz = nx, alongRaw = vx * tx + vz * tz, sg = alongRaw >= 0 ? 1 : -1;
      // which leg of the corner (in the wall's own frame the way out of leg A is along z, of leg B along x)
      const nmx = nx * w.W[2] - nz * w.W[3], nmz = nx * w.W[3] + nz * w.W[2];
      const dxw = s.x - w.W[0], dzw = s.z - w.W[1];
      g.met = { t: +t.toFixed(2), x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), depth: +D.depth.toFixed(1), speed: +Math.max(sp, ...h.slice(j).map((q) => q.v)).toFixed(2),
        // AT FIRST CONTACT: the dolphin's own speed at the last look before the one that saw the touch (the look that
        // sees it is already slowed by the stone), and at that look. `speed` above is the most over the last third of
        // a second, which a burst that died on the way in still shows: it qualifies nothing (2026-12-22)
        speedIn: +(h.length > 1 ? h[h.length - 2].v : s.speed).toFixed(2), speedAt: +s.speed.toFixed(2), incidence: sp > 0.3 ? +((Math.acos(Math.min(1, Math.max(0, into / sp))) * 180) / Math.PI).toFixed(0) : null, into: +into.toFixed(2), along: +Math.abs(alongRaw).toFixed(2), normal: gn ? gn.map((q) => +q.toFixed(2)) : null, wallNormal: nl > 0.3, part: D.last ? D.last.sphere : null,
        face: Math.abs(nmz) >= Math.abs(nmx) ? (nmz < 0 ? 'leg A, its north face' : 'leg A, its south face') : (nmx < 0 ? 'leg B, its west face' : 'leg B, its east face'),
        inWallFrame: [+(dxw * w.W[2] - dzw * w.W[3]).toFixed(2), +(dxw * w.W[3] + dzw * w.W[2]).toFixed(2)], fromP: +Math.hypot(s.x - leg.P.x, s.z - leg.P.z).toFixed(2) };
      g.y0 = s.y; g.tx = tx * sg; g.tz = tz * sg; g.nx = nx; g.nz = nz; g.p0 = { x: s.x, z: s.z };
    }
    if (g.met && !g.pressEnd) {
      g.slid += step; g.minSpeed = Math.min(g.minSpeed, s.speed);
      if (!g.after && t - g.met.t >= 0.5) g.after = +s.speed.toFixed(2);
      g.rise = Math.max(g.rise, s.y - g.y0); g.sink = Math.max(g.sink, g.y0 - s.y);
    }
    if (g.met) {
      if (typeof D.stone === 'number') g.minStone = Math.min(g.minStone, D.stone);
      if (typeof D.bodyBed === 'number') g.minBed = Math.min(g.minBed, D.bodyBed);
      if (D.cam) { g.minEye = Math.min(g.minEye, D.cam.eye); g.minBoom = Math.min(g.minBoom, D.cam.boom); }
      // a jump: further in one look than the speed carries it in the time the SIMULATION moved on by (a frame that
      // came late catches up several steps at once: by the look's own clock that read as 0.45 m in 15 ms, in open
      // water too; seen in the page on a loaded box, 2026-12-21), with a quarter as much again for rounding
      if (prev) { const dts = (typeof s.time === 'number' ? s.time : t) - prev.st; if (dts > 0) g.jump = Math.max(g.jump, step - Math.max(s.speed, prev.v) * dts * 1.25 - 0.02); }
    }
    if (g.pressEnd && !g.away) {
      const from = g.lastTouch ? Math.hypot(s.x - g.lastTouch.x, s.y - g.lastTouch.y, s.z - g.lastTouch.z) : 99;
      if (!D.touching && D.stone >= 0.3 && from >= 3) { g.away = { s: +(t - g.pressEnd.t).toFixed(2), from: +from.toFixed(1) }; g.done = true; }
    }
  }
  if (mem.wall && mem.g && mem.g.met) {
    // leg A's own line, crossed: through its doorway (inside the doorway's width, under its lintel), or elsewhere
    // (round its free end, over its top: open water too). Between the last look and this one.
    const w = mem.wall, dx = s.x - w.W[0], dz = s.z - w.W[1], mx = dx * w.W[2] - dz * w.W[3], mz = dx * w.W[3] + dz * w.W[2];
    // (heights are over the wall's own base where the game says it: the lintel is 3.4 m over that and the leg's top
    // 5 m or more, whatever the bed is in this world; a copy that does not say is judged by the height over the bed)
    const hh = w.base !== null ? s.y - w.base : D.bed + 1.25;
    const q = mem.doorPrev; mem.doorPrev = { mx, mz, bed: D.bed, h: hh };
    if (q && Math.sign(mz - w.Az) !== Math.sign(q.mz - w.Az) && Math.sign(mz - w.Az) !== 0 && Math.sign(q.mz - w.Az) !== 0) {
      const k = (w.Az - q.mz) / (mz - q.mz || 1e-9), cx = q.mx + (mx - q.mx) * k, cb = q.bed + (D.bed - q.bed) * k, ch = q.h + (hh - q.h) * k;
      if (cx > w.doorX[0] && cx < w.doorX[1] && ch < 3.3) { mem.doorPasses = (mem.doorPasses || 0) + 1; mem.doorPassed = { mx: +cx.toFixed(2), overBed: +cb.toFixed(2), stone: +Number(D.stone).toFixed(2), t: +t.toFixed(1), leg: leg ? leg.tag : 'done' }; }
      else if (cx > 1.3 && cx < 5.6 && ch < 4.6) mem.throughStone = { mx: +cx.toFixed(2), overBed: +cb.toFixed(2), overTheWallsBase: +ch.toFixed(2), t: +t.toFixed(1) }; // (inside the leg's own length, below its top, outside its doorway: through the stone)
      else mem.roundTheWall = (mem.roundTheWall || 0) + 1;
    }
  }
  const finish = (note) => ({ tag: 'done', done: true, note: mem.said.done ? undefined : (mem.said.done = note) });
  if (!leg) return finish(`route ${G.route || 'tour'} swum in ${(t - mem.startT).toFixed(0)} s: deepest ${mem.maxDepth.toFixed(1)} m, least water under the body ${mem.minBodyBed.toFixed(2)} m`);
  const next = (why) => { mem.legs.push({ tag: leg.tag, s: +(t - mem.legAt).toFixed(1), why, depth: D.depth, bed: D.bed }); mem.i++; mem.legAt = t; mem.holdAt = null; mem.press0 = null; };
  const el = t - mem.legAt;
  if (leg.pick && !leg.picked) { const south = !!(mem.doorPrev && mem.wall && mem.doorPrev.mz > mem.wall.Az); const q = leg.pick[south ? 1 : 0]; leg.x = q.x; leg.z = q.z; leg.picked = south ? 'south of the wall' : 'north of the wall'; }

  // ---- put where a frame of the page had it (the test hook of ?deepTestPlace)
  if (leg.place) {
    const put = globalThis.__deepTestPlace;
    if (typeof put !== 'function') { mem.noPlace = true; mem.i = mem.route.length; return { tag: 'no test hook', done: true, note: mem.said.hook ? undefined : (mem.said.hook = 'this build has no ?deepTestPlace hook: nothing was played') }; }
    // (not while it is in the air or coming down: a body's sea trial ends in a leap, and a dolphin put at the head in
    // mid-leap finishes the leap from there. Played offline at thirty frames a second it landed fifty metres off.)
    if (s.phase !== 'swim') mem.legAt = t; // (in the air: the two and a half seconds begin when it is back in the water)
    if (s.phase !== 'swim' || t - mem.legAt < 2.5) return { tag: 'settling before it is put', pose: {} };
    put(leg.place); mem.placed = (mem.placed || 0) + 1; mem.lastP = null; mem.awayUntil = 0;
    next('placed'); return { tag: leg.tag };
  }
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
    if (leg.line) {
      // on the line, not merely toward its end: the aim is a point on it three metres ahead of where the dolphin is abreast of it
      const al = (s.x - leg.line.x) * leg.line.dx + (s.z - leg.line.z) * leg.line.dz + 3;
      turn = wrap(Math.atan2(leg.line.x + leg.line.dx * al - s.x, leg.line.z + leg.line.dz * al - s.z) - s.yaw);
    }
    if (leg.glance) {
      // an oblique meeting: the heading held through the stone from the run-in on (the aim is thirty metres beyond
      // it), for leg.press seconds from the first touch; or, with the 'steer' hand, the turn held INTO the stone
      const g = mem.g;
      if (g && g.met) {
        if (leg.hand === 'steer') { const side = Math.cos(s.yaw) * g.nx - Math.sin(s.yaw) * g.nz; turn = side >= 0 ? -1.2 : 1.2; }
        if (t - g.met.t > leg.press) { g.pressEnd = { t, x: +s.x.toFixed(2), z: +s.z.toFixed(2), speed: +s.speed.toFixed(2), along: +((s.x - g.p0.x) * g.tx + (s.z - g.p0.z) * g.tz).toFixed(2) }; next('pressed'); return { tag: leg.tag }; }
      } else {
        if (el > (leg.limit || 14)) { next('MISSED'); return { tag: leg.tag }; }
        // the run-in: ON the line, not merely along it (a person lines up on a wall they mean to brush: the aim is a
        // point on the line five metres ahead of where the dolphin is abreast of it), slowly until it is on it
        const along = (s.x - leg.P.x) * leg.d.x + (s.z - leg.P.z) * leg.d.z, off = Math.abs((s.x - leg.P.x) * leg.d.z - (s.z - leg.P.z) * leg.d.x);
        const ahead = along + 5, tx = leg.P.x + leg.d.x * ahead, tz = leg.P.z + leg.d.z * ahead;
        turn = wrap(Math.atan2(tx - s.x, tz - s.z) - s.yaw);
        mem.runIn = { off: +off.toFixed(2), toGo: +(-along).toFixed(1) };
        // Two piers three metres tall stand either side of the line seven to thirteen metres out: it comes in over
        // them, unhurried, and goes down to the wall's middle height for the last nine metres (the first pier's corner is at
        // ten and a half, a metre aside: sooner than that brushes it) and up to its pace (the burst from twelve: it takes room)
        const toGo = -along;
        leg.clear = toGo > 9 ? 4.5 : leg.low;
        // (2026-12-22, tried and dropped for the fast run-in: the burst held from twelve to twenty-four metres out
        // whatever the line does, the aim further ahead the faster it goes, the bank counted in the turn. Each met the
        // stone at 9 m/s and each lost the line more often than this does: the keys are all or nothing, and at 9 m/s
        // the piers a metre either side of the line are met first. So the run-in is as it was, and a meeting slower
        // than FAST_MIN is said to be what it is: not a fast contact. test/arcade/underwater/_fastin.ts has the figures.)
        leg.settle = toGo > (leg.fast ? 12 : 9) || (toGo > 3 && (off > (leg.fast ? 1.2 : 0.7) || Math.abs(turn) > 0.5));
      }
    } else if (leg.press !== undefined) {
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
    mem.pace = leg.pace ? (leg.settle ? Math.min(leg.pace, 3.2) : leg.pace) : leg.fast ? 99 : leg.slow ? 2.6 : leg.coast ? 2.0 : Math.abs(turn) > 0.7 ? 2.8 : dist < 6 ? 3.6 : 5.4;
  }
  // stuck: no progress for a second (reported). A person held up against stone turns away and comes round
  // again: so does the diver: a turn held ONE way until it has come round a hundred degrees (or four and a half
  // seconds have gone), the other way the next time. (Until 2026-12-21 it was a second and a half each way whatever
  // the body: a leaning body turns forty degrees in that, so in the inside corner of the ruined wall the diver swung
  // to and fro for as long as it was left there and never came round. A turn that ended as soon as the dolphin
  // "faced where it was going" was tried and was worse: stone that stands straight between the dolphin and its goal
  // is faced from the first moment; in the page a standing body was sent back out of a hollow of the carved head
  // fifteen times.)
  const moved = mem.lastP ? Math.hypot(s.x - mem.lastP.x, s.z - mem.lastP.z, s.y - mem.lastP.y) : 1;
  if (!mem.lastP || t - mem.lastP.t > 1) {
    if (mem.lastP && moved < 0.25 && leg.hold === undefined && leg.press === undefined) {
      mem.heldUp = (mem.heldUp || 0) + 1; mem.stuckS += t - mem.lastP.t;
      if (!(mem.awayUntil && t < mem.awayUntil)) { mem.awayUntil = t + 4.5; mem.awayFrom = t; mem.awayYaw = s.yaw; mem.awaySide = -(mem.awaySide || -1); mem.turnedAway = (mem.turnedAway || 0) + 1; }
    }
    mem.lastP = { x: s.x, y: s.y, z: s.z, t };
  }
  if (mem.awayUntil && t < mem.awayUntil && leg.hold === undefined && leg.press === undefined) {
    // (done when the dolphin has come round a hundred degrees from where it was held up: for a keyboard that is the
    // second and a half it always was, for a leaning body three or four)
    if (Math.abs(wrap(s.yaw - mem.awayYaw)) > 1.75) mem.awayUntil = 0;
    else { turn = mem.awaySide * 1.2; swim = 1; }
  }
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
    if (leg.fast && !leg.settle) k.push('ShiftLeft');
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

// The pointer (2026-12-22). A pointer only LOOKS: a drag on the view turns the camera round the dolphin and tips it
// (swimControls.ts "mouse look"); it steers nothing. Where a goal says `drag`, the diver also drags the view without
// stopping, through the page's OWN mouse handlers (mousedown, mousemove and mouseup dispatched on the game's canvas:
// synthetic events, so everything from the browser's listener inward is the game's; nothing of the game is reached
// round them), a turn of the view every five seconds, tipped up and down every three, and measures from the page's
// own camera how far the view was in fact turned round the dolphin. Offline there is no page to drag in: this does
// nothing there (the offline player takes a `look` of its own: test/arcade/underwater/look.ts), and the verdict says so.
const DRAG = (s, t, mem) => {
  mem.wantDrag = true;
  if (typeof document === 'undefined' || typeof window === 'undefined' || !s) return;
  const d = mem.drag || (mem.drag = { t, sent: 0, px: 0, swept: 0, last: null });
  const dt = Math.min(0.2, Math.max(0, t - d.t)); d.t = t;
  // how far round the dolphin the eye stands from its heading, by the page's camera (forward is (sin yaw, cos yaw))
  const cam = window.__app && window.__app.camera;
  if (cam && cam.position && typeof s.x === 'number') {
    let rel = Math.atan2(cam.position.x - s.x, cam.position.z - s.z) - s.yaw; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    if (d.last !== null) { const q = rel - d.last; d.swept += Math.atan2(Math.sin(q), Math.cos(q)); }
    d.last = rel;
  }
  const c = document.querySelector('canvas');
  if (!c || !(dt > 0)) return;
  const RAD_PER_PX = 0.0022; // MOUSE_LOOK_RAD_PER_PX at the default sensitivity
  const dx = -Math.round(((2 * Math.PI / 5) * dt) / RAD_PER_PX), dy = -Math.round((0.9 * Math.cos((2 * Math.PI * t) / 3) * dt) / RAD_PER_PX);
  if (!dx && !dy) return;
  const r = c.getBoundingClientRect(), x0 = Math.round(r.left + r.width / 2), y0 = Math.round(r.top + r.height / 2);
  const ev = (type, o) => c.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, button: 0, ...o }));
  ev('mousedown', { buttons: 1, clientX: x0, clientY: y0 });
  ev('mousemove', { buttons: 1, clientX: x0 + dx, clientY: y0 + dy, movementX: dx, movementY: dy });
  ev('mouseup', { buttons: 0, clientX: x0 + dx, clientY: y0 + dy });
  d.sent++; d.px += Math.abs(dx) + Math.abs(dy);
};

export function diverFor(body, goal) {
  const P = BODIES[body];
  if (!P) throw new Error(`unknown diver body ${body}`);
  return new Function('s', 't', 'mem', `const P = ${JSON.stringify(P)}; const G = ${JSON.stringify(goal)}; ${goal && goal.drag ? `(${DRAG.toString()})(s, t, mem); ` : ''}return (${DIVER.toString()})(s, t, mem, P, G);`);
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
    ...(mem.wantDrag ? { 'the pointer (a drag on the view that never stops, through the page\'s own mouse handlers): drags sent / pixels dragged / the view turned round the dolphin, by the page\'s camera (turns)': mem.drag ? `${mem.drag.sent} / ${mem.drag.px} / ${(Math.abs(mem.drag.swept) / (2 * Math.PI)).toFixed(1)}` : 'no page to drag in (an offline play)' } : {}),
    'seconds in the deep layer': f(mem.deepS, 1),
    'the layer (on / off, depth)': (mem.layerOn ?? []).map((l) => `${l.on ? 'on' : 'off'} ${l.depth} m @${l.t}`).join(', '),
    'under the temple roof': !!mem.through,
    'height over the temple floor while inside its plan (m, least to most; the roof\'s underside is 4.7)': mem.inTempleMin !== undefined ? `${f(mem.inTempleMin, 1)} to ${f(mem.inTempleMax, 1)}` : 'never inside',
    'touches of stone / corrections out of stone / deepest overlap before one (m)': `${mem.touches ?? 0} / ${mem.pushes ?? 0} / ${f(mem.worstPen ?? 0, 3)}`,
    'the page\'s own minima over every frame': mem.cum ? `stone ${mem.cum.stone} m, bed ${mem.cum.bodyBed} m, eye ${mem.cum.eye} m, boom ${mem.cum.boom}, deepest ${mem.cum.maxDepth} m` : '(none: the layer is off)',
    'cold start: every volume whole after (s of the page\'s play; s into this route when the diver saw it) / nearest the dolphin came to a structure with no volume yet (m) / building in all, the longest in one frame (ms)': mem.cold ? `${mem.cold.readyS ?? '?'} (${mem.cold.seenReadyAt ?? 'not seen'}) / ${mem.cold.says ? (mem.cold.looks ? `${mem.cold.least} (at one for ${(mem.cold.atS || 0).toFixed(2)} s, within 5 m of one for ${(mem.cold.nearS || 0).toFixed(2)} s)` : 'whole before the first look') : '(this copy of the game does not say)'} / ${mem.cold.buildMs}, ${mem.cold.worstMs}; ${mem.cold.builtAtFirstLook} of ${mem.cold.of} built at the first look` : '(the layer is off)',
    'the first touch of stone (when, on which leg, the dolphin\'s speed m/s at the last look before it, the most in the third of a second before, the speed of its path, depth)': mem.touch1 ? `${mem.touch1.t} s, on "${mem.touch1.leg}", ${mem.touch1.speedIn ?? '?'} m/s at first contact (most ${mem.touch1.speed}, path ${mem.touch1.pathSpeed}), ${mem.touch1.depth} m down` : 'none',
    'in a pinch: steps not made / of them backing off because the player steered / times it began to back off / steps set back (a body put in stone)': mem.pinch ? `${mem.pinch.holds} / ${mem.pinch.backOffs} / ${mem.pinch.wedgeBacks} / ${mem.pinch.backOuts}` : '(this copy of the game does not say)',
    'legs given up (blocked)': (mem.blocked ?? []).length ? mem.blocked : 0,
    'times held up and turned away': mem.turnedAway ?? 0,
    'seconds without moving (outside a pause)': f(mem.stuckS, 1),
    'leaps': mem.leapt ?? 0,
    'bursts': mem.bursts ?? 0,
    ...(mem.g ? {
      'the meeting (where, depth, speed m/s, degrees off the face\'s normal: 0 head-on, 90 along; speed into and along the face)': mem.g.met ? `(${mem.g.met.x}, ${mem.g.met.y}, ${mem.g.met.z}) ${mem.g.met.depth} m down, ${mem.g.met.speedIn} m/s at first contact (the last look before the touch; ${mem.g.met.speedAt} at the look that saw it, most in the third of a second before ${mem.g.met.speed}) at ${mem.g.met.incidence}° (into ${mem.g.met.into}, along ${mem.g.met.along}); ${mem.g.met.face}, at ${JSON.stringify(mem.g.met.inWallFrame)} in the wall's frame, ${mem.g.met.fromP} m from the point aimed at${mem.g.runIn ? ` (${mem.g.runIn.off} m off the line at the last look)` : ''}; the game's own normal there ${JSON.stringify(mem.g.met.normal)}, body part ${mem.g.met.part}` : 'never met',
      'speed half a second after the meeting / least while pressed / at the end of the press (m/s)': mem.g.met ? `${mem.g.after ?? '—'} / ${f(mem.g.minSpeed)} / ${mem.g.pressEnd ? mem.g.pressEnd.speed : '—'}` : '—',
      'slid while pressed (m of path / m along the face)': mem.g.met ? `${f(mem.g.slid, 1)} / ${mem.g.pressEnd ? mem.g.pressEnd.along : '—'}` : '—',
      'least water to stone / to the bed, from the meeting until away (m)': mem.g.met ? `${f(mem.g.minStone)} / ${f(mem.g.minBed)}` : '—',
      'camera from the meeting until away: least water round the eye (m) / shortest boom': mem.g.met ? `${f(mem.g.minEye)} / ${f(mem.g.minBoom)}` : '—',
      'rose / sank while pressed (m)': mem.g.met ? `${f(mem.g.rise)} / ${f(mem.g.sink)}` : '—',
      'largest jump in one look beyond what the speed carries (m)': mem.g.met ? f(Math.max(0, mem.g.jump)) : '—',
      'time to get away after the press (s; away: not touching, nothing within 0.3 m, 3 m from the last touch)': mem.g.away ? `${mem.g.away.s} (${mem.g.away.from} m off)` : mem.g.met ? 'NOT AWAY' : '—',
      'held in a pinch (steps) / backed out of a gap along its own path (times) / set back out of stone (steps)': mem.pinch ? `${mem.pinch.holds} / ${mem.pinch.wedgeBacks} / ${mem.pinch.backOuts}` : '(this copy of the game does not say)',
      'through the wall\'s doorway (times; the last: where across its width 3.06 to 4.31, height over the bed, water to stone, on which leg)': mem.doorPassed ? `${mem.doorPasses}: at ${mem.doorPassed.mx}, ${mem.doorPassed.overBed} m over the bed, ${mem.doorPassed.stone} m of water to stone, on "${mem.doorPassed.leg}"` : 'never',
      'leg A\'s line crossed elsewhere (round its end or over its top: open water) / THROUGH ITS STONE': `${mem.roundTheWall ?? 0} / ${mem.throughStone ? JSON.stringify(mem.throughStone) : 'never'}`,
    } : {}),
  };
}

/** a fast-contact test is one whose first contact was at this or more (m/s, the dolphin's own speed at the last look before the touch) */
export const FAST_MIN = 7;
/** the verdict of a route, from what the diver measured (a negative passes when the solid held) */
export function verdict(mem, route, body) {
  const v = verdictOf(mem, route, body);
  if (!mem || !mem.wantDrag || !/^PASS/.test(v)) return v;
  // a pointer result is one in which the view was in fact dragged round (by the page's own camera): otherwise said, not passed
  const d = mem.drag, turns = d ? Math.abs(d.swept) / (2 * Math.PI) : 0, cm = mem.cum || {};
  const eye = Number(typeof cm.eye === 'number' ? cm.eye : mem.minEye), boom = Number(typeof cm.boom === 'number' ? cm.boom : mem.minBoom); // the page's own minima over every frame, where it gives them
  if (!d || !d.sent) return `SKIP: the view was not dragged (no page to drag in), so this is not a pointer result; play it in a browser. Without the pointer: ${v}`;
  if (turns < 1) return `SKIP: ${d.sent} drags were sent and the view turned ${turns.toFixed(2)} of a turn round the dolphin: the pointer did not turn the view, so this is not a pointer result. Without the pointer: ${v}`;
  if (!(eye >= 0.25)) return `FAIL: with the view dragged round the dolphin ${turns.toFixed(1)} times the camera's eye came within ${eye.toFixed(2)} m of stone (0.25 at the least is asked). Without the pointer: ${v}`;
  return `${v}; the pointer dragged the view round the dolphin ${turns.toFixed(1)} times (${d.sent} drags), the camera's eye never nearer stone than ${eye.toFixed(2)} m, its boom never shorter than ${boom.toFixed(2)} of its length`;
}
function verdictOf(mem, route, body) {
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
    // (a negative that is meant to be AT SPEED and arrived slower, or met something else on the way first, tested the
    // stone at the cruising pace: said, not passed)
    // (2026-12-22: "at speed" is the dolphin's own speed AT FIRST CONTACT, the last look before the touch: FAST_MIN or more)
    if (mem.wantFast && fail.length === 0 && mem.touch1 && (!(mem.touch1.speedIn >= FAST_MIN) || !/straight at/.test(mem.touch1.leg))) return `SKIP: the first touch was at ${mem.touch1.speedIn} m/s on "${mem.touch1.leg}" (${FAST_MIN} or more at first contact, on the straight, is asked): the stone held (never inside it, least water ${Number(stone).toFixed(2)} m), but this is not a fast-contact result; play it again`;
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: held against the ${route} for ${(mem.legs ?? []).slice(-1)[0]?.s ?? '?'} s${mem.touch1 ? `, first met at ${mem.touch1.speedIn} m/s` : ''}: never inside it (least water to stone ${Number(stone).toFixed(2)} m), ${mem.touches} touch(es), ${mem.pushes} correction(s)`;
  }
  if (route === 'roof') {
    if (mem.inTempleMax === undefined) fail.push('it never got inside the temple');
    else if (mem.inTempleMax > 4.6) fail.push(`inside the temple's plan it was ${mem.inTempleMax.toFixed(1)} m over the floor: through or over the roof (underside 4.7 m)`);
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: the climb held under the roof: never higher than ${mem.inTempleMax.toFixed(1)} m over the floor inside the temple (underside 4.7 m), never inside stone (${Number(stone).toFixed(2)} m)`;
  }
  if (route === 'head') {
    if (mem.noPlace) return 'SKIP: this build has no ?deepTestPlace hook: nothing was played';
    const heads = (mem.legs ?? []).filter((l) => l.tag === 'into the temple');
    if (blocked) fail.push(`${blocked} leg(s) given up: ${mem.blocked.map((b) => `${b.leg} at (${b.x}, ${b.y}, ${b.z})`).join(', ')}`);
    if (!mem.through) fail.push('it did not pass under the temple roof');
    const slow = heads.filter((l) => l.s > 25);
    if (slow.length) fail.push(`from the head to the temple's gate took ${slow.map((l) => l.s).join(', ')} s`);
    const p = mem.pinch || {};
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: put at the carved head ${mem.placed}× where the page had it${mem.headShift ? ` on the original island (moved ${mem.headShift} m with this world's head)` : ''}, and each time on to the temple's gate (${heads.map((l) => l.s + ' s').join(', ')}), under its roof and out; never inside stone (least water ${Number(stone).toFixed(2)} m, to the bed ${Number(bodyBed).toFixed(2)} m); steps not made in a pinch ${p.holds ?? '?'}, of them backing off ${p.backOffs ?? '?'} (it began to ${p.wedgeBacks ?? '?'}×)`;
  }
  if (route === 'glance') {
    const g = mem.g;
    if (!g || !g.met) { if (!mem.layerOff && fail.length <= 1 && !(stone < 0)) return `SKIP: the line missed the wall (least water to stone ${Number(stone).toFixed(2)} m), so nothing was tested: this is not a collision result; play it again`; fail.push('it never met the wall'); return `FAIL: ${fail.join('; ')}`; }
    if (mem.throughStone) fail.push(`it crossed the wall's own line through the stone: ${JSON.stringify(mem.throughStone)}`);
    // (a meeting that was head-on, or a brush along the face, is not an oblique one: the route says so and judges nothing)
    if ((g.met.incidence === null || g.met.incidence < 15 || g.met.incidence > 78) && fail.length === 0 && !mem.layerOff) return `SKIP: the meeting was ${g.met.incidence}° off the face's normal (${g.met.face}): not an oblique one (15 to 78), so this is not the result asked for; play it again`;
    if (g.met.fromP > 6) fail.push(`the stone met was ${g.met.fromP} m from the point aimed at: not the wall's corner`);
    if (!g.met.wallNormal) fail.push(`the stone met was not a wall's face (its way out ${JSON.stringify(g.met.normal)} is up or down)`);
    if (!(g.slid >= 0.5)) fail.push(`it did not move along the stone while pressed (${Number(g.slid).toFixed(2)} m)`);
    if (!g.away) fail.push('it did not get away from the wall after the press');
    else if (g.away.s > 8) fail.push(`it took ${g.away.s} s to get away`);
    if (g.jump > 0.4) fail.push(`it jumped ${g.jump.toFixed(2)} m in one look`);
    if (typeof g.minEye === 'number' && g.minEye < 0) fail.push(`the camera's eye was ${(-g.minEye).toFixed(2)} m inside stone`);
    if (typeof c.eye === 'number' && c.eye < 0) fail.push(`the camera's eye was inside stone at some frame (${c.eye} m)`);
    if (blocked) fail.push(`${blocked} leg(s) given up: ${mem.blocked.map((b) => b.leg).join(', ')}`);
    if (mem.route && mem.route.some((l) => l.mark === 'door') && !mem.doorPassed) fail.push('it never went through the wall\'s doorway');
    // A FAST-contact meeting is one that was at FAST_MIN or more at first contact (the dolphin's own speed at the last
    // look before the touch). Slower, and with nothing wrong, it is a good oblique meeting at another pace: said, not
    // passed as this test. (2026-12-22: on 12-21 a meeting at 6.55 m/s was passed as deep-glance-fast: 09's finding.)
    if (mem.wantFast && fail.length === 0 && !(g.met.speedIn >= FAST_MIN)) return `SKIP: first contact was at ${g.met.speedIn} m/s (${FAST_MIN} or more is asked of a fast-contact test): met ${g.met.face} at ${g.met.incidence}° and nothing went wrong (never inside it, least water to stone ${Number(stone).toFixed(2)} m, away in ${g.away.s} s), but this is not a fast-contact result; play it again`;
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: met ${g.met.face} at ${g.met.speedIn} m/s at first contact, ${g.met.incidence}° off the face's normal; swam ${Number(g.slid).toFixed(1)} m of path during the press${g.pressEnd && typeof g.pressEnd.along === 'number' ? `, ending ${Math.abs(g.pressEnd.along).toFixed(1)} m along the face from where it met it` : ''} (${g.after ?? '?'} m/s half a second on); never inside it (least water to stone ${Number(stone).toFixed(2)} m, to the bed ${Number(bodyBed).toFixed(2)} m); away in ${g.away.s} s${mem.doorPassed ? `; through its doorway ${mem.doorPasses}×` : ''}${mem.pinch && mem.pinch.wedgeBacks ? `; backed out of a gap ${mem.pinch.wedgeBacks}×` : ''}`;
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
    policy: diverFor(body, { route, seconds: o.press ?? (route === 'glance' ? 4 : 6), fast: !!o.fast, ...(o.goal || {}) }),
    score({ mem }) { return { ...summary(mem), verdict: verdict(mem, route, body) }; },
  };
}
