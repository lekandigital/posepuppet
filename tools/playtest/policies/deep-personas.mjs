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
  // (2026-12-25) In a captured run on a machine that presents no canvas (the box), Astra's frame is given the harness's
  // frame mirror as its scene, once: without it the film is the interface over a black bay (every captured play of
  // this day's queue 3 was). As 08's swimmer, 04's mirrorToAstra and 02's cur-frame do. Nothing of the game changes.
  if (typeof window !== 'undefined' && !mem.sceneAsked && window.__FLY_MIRROR && !window.__FLY_MIRROR.toAstra && window.__GLASS && window.__GLASS.astra && typeof window.__GLASS.astra.remount === 'function') {
    const m = document.querySelector('#fly-mirror');
    if (m) { mem.sceneAsked = true; window.__FLY_MIRROR.toAstra = true; try { Promise.resolve(window.__GLASS.astra.remount(m)).catch(() => {}); } catch (e) { /* the film is then the interface over black, as before */ } }
  }
  if (mem.i === undefined) {
    Object.assign(mem, { i: 0, legAt: t, legs: [], maxDepth: 0, minBed: 99, minBodyBed: 99, minStone: 99, minCut: 99, minEye: 99, minNear: 99, eyeSaid: false, minBoom: 1, touches0: D.touches || 0, pushes0: D.pushes || 0, blocked: [], through: false, holdAt: null, said: {}, seq: 0, trail: [], stuckS: 0, deepS: 0, layerOn: [], startT: null, floorHit: null, speedAtBed: [], g: null, pinch0: null });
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
      // (2026-12-25) Under Astra's frame, the default interface of the combined game, BOTH ARMS RAISED AND HELD for 1.1 s
      // is the interface's pause (src/arcade/ui/astra-ui/game.ts, `hold`), and the trial's last two steps ask for the
      // arms ("Now up, arms high", "Both arms up, then down"). The diver held them 1.3 s here: three tours of this day
      // (d19b-L-tour-lean-01, d19b-L-tour-point-01, d19b-M-tour-point-chair-01) were paused 1.1 s after the arms went
      // up and stayed under that menu to their time limit, the body's gate shut: nothing swum. The arms are now up for
      // 0.7 s (the step itself lasts 0.8 s at the least); a seated or waist-up body, whose arms are up from the step
      // before, only lowers them.
      if (st === 'arms') return { tag: 'trial arms', pose: !fold && V.trial.t < 0.7 ? { armsUp: 1 } : {} };
      return { tag: 'trial' };
    }
    // ---- a menu over the bay when the body would swim (it can still happen: a slow frame makes the arms' second
    // longer): closed the way a body can close it, both arms up and held (0.9 s to resume), after they have been down
    // for half a second (the interface counts a fresh raise). Said in the result; given up after twelve seconds.
    if (A.card === 'menu' && !mem.pauseGaveUp) {
      if (mem.pauseAt === undefined || mem.pauseAt === null) { mem.pauseAt = t; mem.pauses = (mem.pauses || 0) + 1; }
      const h = t - mem.pauseAt;
      if (h > 12) { mem.pauseGaveUp = true; mem.pausedS = (mem.pausedS || 0) + h; }
      else {
        mem.legAt = t;
        return { tag: 'paused by the interface: both arms up to resume', pose: h < 0.5 ? {} : { armsUp: 1 }, note: mem.said.pause ? undefined : (mem.said.pause = `the interface PAUSED the bay at ${t.toFixed(1)} s (its menu card is open; the body's play is not taken behind it): both arms raised and held is its pause, and the sea trial had just asked for the arms. Resuming by the same gesture`) };
      }
    } else if (mem.pauseAt !== undefined && mem.pauseAt !== null && A.card !== 'menu') {
      mem.pausedS = (mem.pausedS || 0) + (t - mem.pauseAt); mem.resumedAt = t; mem.pauseAt = null; mem.resumes = (mem.resumes || 0) + 1;
    }
    if (mem.resumedAt !== undefined && t - mem.resumedAt < 0.8) { mem.legAt = t; return { tag: 'arms down after the resume', pose: {} }; }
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
        // (lined up twenty-four metres out, not eighteen: at eighteen the turn onto the line swung the dolphin's side
        // into the carved head, which stands five metres from that point, and THAT was the run's first touch: offline
        // it was passed as the pillar's until the first touch had to be the pillar's own. 2026-12-22)
        { tag: 'line up on the pillar', x: T.x + Math.sin(T.heading + Math.PI + Math.PI / 8) * 24, z: T.z + Math.cos(T.heading + Math.PI + Math.PI / 8) * 24, clear: 2, r: 2.5 },
        { tag: 'straight at the pillar', x: T.x + Math.sin(T.heading + Math.PI + Math.PI / 8) * 4.9, z: T.z + Math.cos(T.heading + Math.PI + Math.PI / 8) * 4.9, clear: 2, r: 0.1, press: G.seconds || 5, fast: !!G.fast },
      ],
      wall: (() => {
        if (!Rn.ruin) return [];
        // ONE straight line, laid in the wall's own frame along the inside of leg A, head-on to the west face of leg B
        // (the long whole wall), and held on through the stone: twenty-one metres of it with clear water a body's
        // width either side two metres over the bed (test/arcade/underwater/_lines.ts '-16,-1.25,5.02,-1.25'), flown
        // as the oblique routes fly theirs (on the line before the burst), so that the first stone met is the wall.
        // (Until 2026-12-22 this leg aimed at the ruin's own origin, which is OPEN WATER inside the corner of its two
        // legs, straight from the colonnade's end, fifty degrees round. On the burst the dolphin overshot that turn,
        // met other stone first (the temple's step, a fallen column, a fragment of the ruin eight metres off) and
        // then circled the point at 9 m/s: its "first met at 7.8 m/s" was never the wall's. Seen in the page's own
        // trail of four plays, 2026-12-22. Where the first touch was is now measured and judged: see verdict.)
        const yw = typeof Rn.ruin.yaw === 'number' ? Rn.ruin.yaw : -0.5, c = Math.cos(yw), sn = Math.sin(yw);
        const W = (mx, mz) => ({ x: Rn.ruin.x + mx * c + mz * sn, z: Rn.ruin.z - mx * sn + mz * c });
        const from = G.from || [-16, -1.25], aim = G.aim || [5.02, -1.25];
        const pre = W(from[0], from[1]), far = W(aim[0] + 30, aim[1]), P0 = W(aim[0], aim[1]);
        return [
          { tag: 'out to the colonnade', x: ax.x, z: ax.z0 - 34, y: -1.4, r: 6 },
          { tag: 'dive between the rows', x: ax.x, z: ax.z0 + 2, clear: 3.4, r: 3 },
          { tag: 'line up on the ruined wall', x: ax.x, z: ax.z1 - 1, clear: 3.0, r: 2 },
          { tag: 'onto the run-in', x: pre.x, z: pre.z, clear: 3.0, r: 2.6 },
          { tag: 'straight at the ruined wall', x: far.x, z: far.z, clear: 3.2, high: G.high ?? 3.2, low: G.low ?? 2.6, ...(typeof Rn.ruin.base === 'number' ? { y: Rn.ruin.base + (G.over ?? 4.3) } : {}), r: 0.1, glance: true, block: true, press: G.seconds || 5, fast: !!G.fast, pace: G.fast ? 99 : 5.4, burstFrom: G.burstFrom ?? 10, offMax: G.offMax ?? 2.5, turnMax: G.turnMax ?? 0.9, lead: G.lead ?? 0.3, hand: 'hold', d: { x: c, z: -sn }, P: P0, limit: 40 },
        ];
      })(),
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
          { tag: 'at the wall, at an angle', x: far.x, z: far.z, clear: 4.5, low: lo, r: 0.1, glance: true, press: G.seconds || 4, fast: G.pace === 'fast',  pace, hand: G.hand || 'hold', ...(G.lead === 0 ? {} : { lead: G.lead ?? 0.3 }), d: V(d[0], d[1]), P: P0, limit: 40 },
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
  // (the camera. Since 2026-12-23 the game says three things: `cut`, the water round the point the boom was cut at;
  // `eye`, round the eye itself; `near`, round its lens's near plane. Before, `eye` was the cut point and the other two were not said.)
  if (D.cam) {
    const says = typeof D.cam.cut === 'number';
    mem.minCut = Math.min(mem.minCut, says ? D.cam.cut : D.cam.eye); mem.minBoom = Math.min(mem.minBoom, D.cam.boom);
    if (says) { mem.eyeSaid = true; mem.minEye = Math.min(mem.minEye, D.cam.eye); if (typeof D.cam.near === 'number') mem.minNear = Math.min(mem.minNear, D.cam.near); }
  }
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
    if (mem.touch1 === undefined && (D.touches || 0) > mem.touches0) { let j = h.length - 1; while (j > 0 && t - h[j].t < 0.3) j--; const dt = t - h[j].t, path = dt > 0 ? Math.hypot(s.x - h[j].x, s.y - h[j].y, s.z - h[j].z) / dt : 0; mem.touch1 = { t: +t.toFixed(1), leg: leg ? leg.tag : 'done', speed: +Math.max(...h.slice(j).map((q) => q.v)).toFixed(2), pathSpeed: +path.toFixed(2), speedIn: +(h.length > 1 ? h[h.length - 2].v : s.speed).toFixed(2), depth: +D.depth.toFixed(1), x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2),
        // (how far, in plan, from the stone this leg is held against: a column's or a pillar's own middle. The wall's is measured from its two legs, below)
        fromTarget: leg && leg.press !== undefined && !leg.glance && !leg.dive && typeof leg.x === 'number' ? +Math.hypot(s.x - leg.x, s.z - leg.z).toFixed(2) : null }; } }
  // ---- an oblique meeting, measured: from the run-in to the moment it is away
  if (D.pinch && mem.pinch0 === null) mem.pinch0 = { holds: D.pinch.holds, wedgeBacks: D.pinch.wedgeBacks, backOuts: D.pinch.backOuts, backOffs: D.pinch.backOffs || 0 };
  if (D.pinch && mem.pinch0) mem.pinch = { holds: D.pinch.holds - mem.pinch0.holds, wedgeBacks: D.pinch.wedgeBacks - mem.pinch0.wedgeBacks, backOuts: D.pinch.backOuts - mem.pinch0.backOuts, backOffs: (D.pinch.backOffs || 0) - mem.pinch0.backOffs };
  if (leg && leg.glance && !mem.g) mem.g = { t0: t, hist: [], met: null, slid: 0, along: 0, minSpeed: 99, minStone: 99, minBed: 99, minCut: 99, minEye: 99, minBoom: 1, rise: 0, sink: 0, jump: 0, pressEnd: null, away: null, lastTouch: null, touches0: D.touches || 0 };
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
      // (how far the dolphin's middle is from the corner's two legs, in plan: its nose reaches 1.2 m. The ruin has other
      // stone, low blocks inside the corner and fragments round it: a first touch of one of those is not the wall's)
      const mxw = dxw * w.W[2] - dzw * w.W[3], mzw = dxw * w.W[3] + dzw * w.W[2];
      const segD = (px, pz, ax2, az2, bx2, bz2) => { const ux = bx2 - ax2, uz = bz2 - az2, k = Math.max(0, Math.min(1, ((px - ax2) * ux + (pz - az2) * uz) / (ux * ux + uz * uz))); return Math.hypot(px - ax2 - ux * k, pz - az2 - uz * k); };
      g.met = { t: +t.toFixed(2), x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), depth: +D.depth.toFixed(1), speed: +Math.max(sp, ...h.slice(j).map((q) => q.v)).toFixed(2),
        // AT FIRST CONTACT: the dolphin's own speed at the last look before the one that saw the touch (the look that
        // sees it is already slowed by the stone), and at that look. `speed` above is the most over the last third of
        // a second, which a burst that died on the way in still shows: it qualifies nothing (2026-12-22)
        speedIn: +(h.length > 1 ? h[h.length - 2].v : s.speed).toFixed(2), speedAt: +s.speed.toFixed(2), incidence: sp > 0.3 ? +((Math.acos(Math.min(1, Math.max(0, into / sp))) * 180) / Math.PI).toFixed(0) : null, into: +into.toFixed(2), along: +Math.abs(alongRaw).toFixed(2), normal: gn ? gn.map((q) => +q.toFixed(2)) : null, wallNormal: nl > 0.3, part: D.last ? D.last.sphere : null,
        face: Math.abs(nmz) >= Math.abs(nmx) ? (nmz < 0 ? 'leg A, its north face' : 'leg A, its south face') : (nmx < 0 ? 'leg B, its west face' : 'leg B, its east face'),
        inWallFrame: [+mxw.toFixed(2), +mzw.toFixed(2)], toLegs: +Math.min(segD(mxw, mzw, 1.5, w.Az, 5.75, w.Az), segD(mxw, mzw, 5.15, -3.5, 5.15, 1.0)).toFixed(2), fromP: +Math.hypot(s.x - leg.P.x, s.z - leg.P.z).toFixed(2) };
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
      if (D.cam) { const says = typeof D.cam.cut === 'number'; g.minCut = Math.min(g.minCut, says ? D.cam.cut : D.cam.eye); if (says) g.minEye = Math.min(g.minEye, D.cam.eye); g.minBoom = Math.min(g.minBoom, D.cam.boom); }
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
        leg.clear = toGo > 9 ? (leg.high ?? 4.5) : leg.low;
        // (the last nine metres at the wall's own middle height, measured from the WALL'S base where the game says it:
        // on the original island the bed at its foot is 1.43 m over that, so this is the same two metres over the bed;
        // in Moanara the wall stands 0.29 m further out of the bed, and two metres over the bed there was 0.29 m lower
        // on the wall: below the top of a low ridge of the ruin that lies inside the corner beside the run-in, which
        // was then the first stone met in seven offline plays of ten. 2026-12-22)
        if (!leg.block && mem.wall && typeof mem.wall.base === 'number') { if (toGo > 9) delete leg.y; else leg.y = mem.wall.base + 1.43 + leg.low; }
        // (2026-12-22, tried and dropped for the fast run-in: the burst held from twelve to twenty-four metres out
        // whatever the line does, the aim further ahead the faster it goes, the bank counted in the turn. Each met the
        // stone at 9 m/s and each lost the line more often than this does: the keys are all or nothing, and at 9 m/s
        // the piers a metre either side of the line are met first. So the run-in is as it was, and a meeting slower
        // than FAST_MIN is said to be what it is: not a fast contact. test/arcade/underwater/_fastin.ts has the figures.)
        // (a line with clear water all the way, the head-on one, says from how far out it may be on the burst: leg.burstFrom)
        leg.settle = toGo > (leg.fast ? (leg.burstFrom ?? 12) : 9) || (toGo > 3 && (off > (leg.offMax ?? (leg.fast ? 1.2 : 0.7)) || Math.abs(turn) > (leg.turnMax ?? 0.5)));
        // (the head-on line has no piers beside it: once it is on the burst it stays on it, as a person who has committed does)
        if (leg.block && leg.fast) { if (!leg.settle) leg.onBurst = true; if (leg.onBurst) leg.settle = false; }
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
    let tr = turn * steerSign, want = Math.abs(turn) > (leg.press !== undefined ? 0.02 : 0.07);
    if (typeof leg.lead === 'number') {
      // (the head-on run: the key is let go as the nose comes round, by how fast it is turning, as a hand does. Without
      // it the turn key was held until the bearing was right, the nose swung past, and the dolphin wove a metre and a
      // half either side of the line at 9 m/s: offline it met the wall's face at 7 m/s or more in five to seven plays
      // of twelve; with it, in twelve of twelve, at 8.99 m/s. 2026-12-22, _fastin.ts)
      const q = mem.yawPrev; mem.yawPrev = { yaw: s.yaw, t };
      const rate = q && t > q.t ? wrap(s.yaw - q.yaw) / (t - q.t) : 0; mem.yawRate = (mem.yawRate ?? rate) * 0.6 + rate * 0.4;
      const u = turn - leg.lead * mem.yawRate; tr = u * steerSign; want = Math.abs(u) > 0.03;
    }
    if (want) k.push(tr > 0 ? 'KeyD' : 'KeyA'); // (aimed with care when the point is to hit something)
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

// The page's own camera, every frame (2026-12-23). The figure the layer publishes as the camera's "eye" (cam.eye, min.eye:
// DeepCameraCollision.lastEyeClearM) is the water round the point at which the collision CUT THE BOOM at the rig's last
// question, which is where the rig then steers the eye, not where the eye is: the rig damps the eye toward that point
// and, last of all in its frame, puts it out of stone itself (clampPoint, 0.45 m). On 2026-12-22 a route failed on
// that figure (0.16 m and 0.24 m with the view dragged round at the carved head). This measures the eye ITSELF: the
// page's camera, in a frame callback of its own, against the same stone the game uses (arcade.underwater.world.solid):
// the water round the eye, and round the four corners and the middle of the lens's near plane (what would show the
// inside of stone if it went in). It reads; it changes nothing. Offline there is no page and it does nothing.
const EYE = (s, t, mem) => {
  if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') return;
  const W = window;
  if (!W.__deepEyeProbe) {
    const P = W.__deepEyeProbe = { n: 0, eye: 1e9, eyeAt: null, near: 1e9, nearAt: null, cut: 1e9, cutAt: null, under45: 0, under25: 0, nearUnder5: 0, nearIn: 0, cutUnder25: 0, shortBoom: 0, closest: 1e9, closestAt: null, rows: [], s: null, t: 0, err: null,
      // (2026-12-23, the framing) seconds are the page's own clock between frames
      at: 0, secs: 0, closeS: 0, closeSpells: 0, closeLongest: 0, closeRun: 0, closeBy: {}, turn: new Array(61).fill(0), turnMax: 0, turnMaxAt: null, turnOver240: 0, fwd: null, blindS: 0, offS: 0, roundMax: 0, roundOver30S: 0,
      swingS: 0, swingRound: 0, swingUp: 0, swingStats: null, mode: null, backS: [], waitS: -1 };
    const n = { x: 0, y: 0, z: 0 }, r3 = (v) => Math.round(v * 1000) / 1000;
    const tick = () => {
      try {
        const app = W.__app, U = app && app.arcade && app.arcade.underwater, cam = app && app.camera, q0 = P.s;
        // (where the dolphin IS this frame: the game's own simulation. The diver's last look at it is up to a look old,
        // and a dolphin swimming away from its camera was then read as nearer the eye than it was: found 2026-12-23)
        const ds = app && app.dolphin && app.dolphin.sim && app.dolphin.sim.state;
        const q = q0 && ds && typeof ds.x === 'number' ? Object.assign({}, q0, { x: ds.x, y: ds.y, z: ds.z, yaw: ds.yaw, swim: ds.phase !== 'air' }) : q0;
        if (U && U.world && U.camera && cam && cam.position && cam.matrixWorld && q && q.deep) {
          const p = cam.position, e = cam.matrixWorld.elements;
          const d = U.world.solid(p.x, p.y, p.z, n);
          // the near plane: its middle and its four corners (the camera looks down its own -z; e holds its right, up and back)
          const nr = cam.near, th = Math.tan(((cam.fov || 55) * Math.PI) / 360) * nr, tw = th * (cam.aspect || 16 / 9);
          let dn = U.world.solid(p.x - e[8] * nr, p.y - e[9] * nr, p.z - e[10] * nr, n);
          for (let a = -1; a <= 1; a += 2) for (let b = -1; b <= 1; b += 2) {
            const v = U.world.solid(p.x - e[8] * nr + e[0] * tw * a + e[4] * th * b, p.y - e[9] * nr + e[1] * tw * a + e[5] * th * b, p.z - e[10] * nr + e[2] * tw * a + e[6] * th * b, n);
            if (v < dn) dn = v;
          }
          const cut = typeof U.camera.lastCutClearM === 'number' ? U.camera.lastCutClearM : U.camera.lastEyeClearM, boom = U.camera.lastBoom, far = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
          // ---- the framing (2026-12-23): how long the eye is in against the dolphin, how fast the picture turns, whether
          // the dolphin is seen, and what the swing (?deepCam=swing) is doing
          const now = performance.now(), dtS = P.at ? Math.min(0.1, (now - P.at) / 1000) : 0; P.at = now;
          if (dtS > 0 && q.swim) {
            P.secs += dtS;
            if (far < 1.6) { P.closeS += dtS; P.closeRun += dtS; P.closeBy[q.where] = (P.closeBy[q.where] || 0) + dtS; P.waitS = -1; }
            else { if (P.closeRun > 0) { P.closeSpells++; if (P.closeRun > P.closeLongest) P.closeLongest = P.closeRun; P.waitS = 0; } P.closeRun = 0; if (P.waitS >= 0) { if (far >= 3) { if (P.backS.length < 200) P.backS.push(P.waitS); P.waitS = -1; } else P.waitS += dtS; } }
            const f = [-e[8], -e[9], -e[10]];
            if (P.fwd && !q.placed) {
              const rate = (Math.acos(Math.max(-1, Math.min(1, f[0] * P.fwd[0] + f[1] * P.fwd[1] + f[2] * P.fwd[2]))) * 180) / Math.PI / dtS;
              P.turn[Math.min(60, Math.floor(rate / 10))]++;
              if (rate > P.turnMax) { P.turnMax = rate; P.turnMaxAt = r3(P.t); }
              if (rate > 240) P.turnOver240++;
            }
            P.fwd = f;
            // stone on the line from the eye to the dolphin (the last 0.6 m is the dolphin's own)
            const steps = Math.max(1, Math.ceil(far / 0.2));
            for (let i = 1; i < steps; i++) { const k = i / steps; if ((1 - k) * far < 0.6) break; if (U.world.solid(p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k, p.z + (q.z - p.z) * k, n) < 0.08) { P.blindS += dtS; break; } }
            // the dolphin's middle on the picture
            const tx = q.x - p.x, ty = q.y - p.y, tz = q.z - p.z, zc = tx * f[0] + ty * f[1] + tz * f[2];
            if (!(zc > 0 && Math.abs((tx * e[0] + ty * e[1] + tz * e[2]) / zc) <= tw / nr && Math.abs((tx * e[4] + ty * e[5] + tz * e[6]) / zc) <= th / nr)) P.offS += dtS;
            // how far round from straight behind the dolphin the eye is (only where the pointer is not dragging the view)
            if (!q.dragged && typeof q.yaw === 'number') { let off = Math.atan2(p.x - q.x, p.z - q.z) - (q.yaw + Math.PI); off = (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) * 180) / Math.PI; if (off > P.roundMax) P.roundMax = off; if (off > 30) P.roundOver30S += dtS; }
            const sw = typeof U.camera.swingState === 'function' ? U.camera.swingState() : null;
            P.mode = U.camera.swinging ? 'swing' : 'default';
            if (sw && sw.on) { P.swingS += dtS; if (Math.abs(sw.roundDeg) > P.swingRound) P.swingRound = Math.abs(sw.roundDeg); if (sw.upDeg > P.swingUp) P.swingUp = sw.upDeg; }
            if (U.camera.swingStats) P.swingStats = Object.assign({}, U.camera.swingStats);
          } else P.fwd = null;
          const row = () => ({ t: r3(P.t), eye: r3(d), near: r3(dn), cut: r3(Math.min(9, cut)), boom: r3(boom), eyeToDolphin: r3(far), cam: [r3(p.x), r3(p.y), r3(p.z)], dolphin: [r3(q.x), r3(q.y), r3(q.z)], fov: cam.fov, nearPlane: nr });
          P.n++;
          if (d < P.eye) { P.eye = d; P.eyeAt = row(); }
          if (dn < P.near) { P.near = dn; P.nearAt = row(); }
          if (cut < P.cut) { P.cut = cut; P.cutAt = row(); }
          if (far < P.closest) { P.closest = far; P.closestAt = row(); }
          if (d < 0.45 - 0.005) P.under45++;
          if (d < 0.25) P.under25++;
          if (dn < 0.05) P.nearUnder5++;
          if (dn < 0) P.nearIn++;
          if (boom < 0.2) P.shortBoom++;
          if (cut < 0.25) { P.cutUnder25++; if (P.rows.length < 24 && (P.rows.length === 0 || P.t - P.rows[P.rows.length - 1].t >= 0.1)) P.rows.push(row()); }
        }
      } catch (err) { P.err = String(err); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  const P = W.__deepEyeProbe;
  { // (where the dolphin is, for the framing's own account: under the temple, at the carved head, at the ruined wall)
    const R = s && s.arcade && s.arcade.ruins, near = (o, r) => !!o && Math.hypot(s.x - o.x, s.z - o.z) < r;
    const where = !R ? 'elsewhere' : near(R.temple, 7.5) ? 'under the temple' : near(R.head, 6) ? 'at the carved head' : near(R.ruin, 9) ? 'at the ruined wall' : 'elsewhere';
    const placed = P.s && s && typeof s.x === 'number' && Math.hypot(s.x - P.s.x, s.y - P.s.y, s.z - P.s.z) > 3; // (put somewhere else by the route: not a turn of the picture)
    P.t = t; P.s = s && typeof s.x === 'number' ? { x: s.x, y: s.y, z: s.z, yaw: s.yaw, deep: !!(s.arcade && s.arcade.deep), swim: s.phase !== 'air', where, dragged: !!mem.wantDrag, placed } : null;
  }
  const f = (v) => (v > 1e8 ? null : Math.round(v * 1000) / 1000);
  mem.eyeProbe = { frames: P.n, eye: f(P.eye), eyeAt: P.eyeAt, near: f(P.near), nearAt: P.nearAt, cut: f(P.cut), cutAt: P.cutAt, framesEyeUnder45: P.under45, framesEyeUnder25: P.under25, framesNearUnder5cm: P.nearUnder5, framesNearInStone: P.nearIn, framesCutUnder25: P.cutUnder25, framesBoomUnderAFifth: P.shortBoom, closest: f(P.closest), closestAt: P.closestAt, rows: P.rows, err: P.err,
    framing: (() => {
      const r2 = (v) => Math.round(v * 100) / 100, total = P.turn.reduce((a, b) => a + b, 0);
      let p99 = 0; if (total) { let acc = 0; for (let i = 0; i <= 60; i++) { acc += P.turn[i]; if (acc >= total * 0.99) { p99 = i * 10 + 10; break; } } }
      return { seconds: r2(P.secs), closeS: r2(P.closeS + 0), closeSpells: P.closeSpells + (P.closeRun > 0 ? 1 : 0), closeLongestS: r2(Math.max(P.closeLongest, P.closeRun)), closeBy: Object.fromEntries(Object.entries(P.closeBy).map(([k, v]) => [k, r2(v)])),
        turnMaxDegS: Math.round(P.turnMax), turnMaxAt: P.turnMaxAt, turnP99DegS: p99, framesOver240: P.turnOver240, blindS: r2(P.blindS), offPictureS: r2(P.offS), roundMaxDeg: Math.round(P.roundMax), roundOver30S: r2(P.roundOver30S),
        backMeanS: P.backS.length ? r2(P.backS.reduce((a, b) => a + b, 0) / P.backS.length) : null, backMaxS: P.backS.length ? r2(Math.max(...P.backS)) : null,
        mode: P.mode, swingS: r2(P.swingS), swingRoundDeg: Math.round(P.swingRound), swingUpDeg: Math.round(P.swingUp), swingStats: P.swingStats };
    })() };
};

export function diverFor(body, goal) {
  const P = BODIES[body];
  if (!P) throw new Error(`unknown diver body ${body}`);
  return new Function('s', 't', 'mem', `const P = ${JSON.stringify(P)}; const G = ${JSON.stringify(goal)}; ${goal && goal.drag ? `(${DRAG.toString()})(s, t, mem); ` : ''}(${EYE.toString()})(s, t, mem); return (${DIVER.toString()})(s, t, mem, P, G);`);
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
    'camera: least water between stone and the point the boom was cut at (m; the figure published as the "eye" until 2026-12-23)': f(mem.minCut),
    'camera: least water between stone and the eye itself / its lens\'s near plane, as the game says them (m)': mem.eyeSaid ? `${f(mem.minEye)} / ${f(mem.minNear)}` : '(this copy of the game does not say: see THE EYE ITSELF below, measured in the page)',
    'camera: shortest boom (share of its length)': f(mem.minBoom),
    ...(mem.wantDrag ? { 'the pointer (a drag on the view that never stops, through the page\'s own mouse handlers): drags sent / pixels dragged / the view turned round the dolphin, by the page\'s camera (turns)': mem.drag ? `${mem.drag.sent} / ${mem.drag.px} / ${(Math.abs(mem.drag.swept) / (2 * Math.PI)).toFixed(1)}` : 'no page to drag in (an offline play)' } : {}),
    'seconds in the deep layer': f(mem.deepS, 1),
    'the layer (on / off, depth)': (mem.layerOn ?? []).map((l) => `${l.on ? 'on' : 'off'} ${l.depth} m @${l.t}`).join(', '),
    'under the temple roof': !!mem.through,
    'height over the temple floor while inside its plan (m, least to most; the roof\'s underside is 4.7)': mem.inTempleMin !== undefined ? `${f(mem.inTempleMin, 1)} to ${f(mem.inTempleMax, 1)}` : 'never inside',
    'touches of stone / corrections out of stone / deepest overlap before one (m)': `${mem.touches ?? 0} / ${mem.pushes ?? 0} / ${f(mem.worstPen ?? 0, 3)}`,
    'the page\'s own minima over every frame': mem.cum ? (typeof mem.cum.cut === 'number'
      ? `stone ${mem.cum.stone} m, bed ${mem.cum.bodyBed} m, the eye itself ${mem.cum.eye} m, its lens's near plane ${mem.cum.near} m, the point the boom was cut at ${mem.cum.cut} m, boom ${mem.cum.boom} of its length (${mem.cum.boomM} m), the eye nearest the dolphin ${mem.cum.dist} m, in against it (under 1.6 m) for ${mem.cum.closeS} s, stone on the line to it for ${mem.cum.blindS} s, deepest ${mem.cum.maxDepth} m`
      : `stone ${mem.cum.stone} m, bed ${mem.cum.bodyBed} m, the point the boom was cut at ${mem.cum.eye} m (this copy calls it "eye"), boom ${mem.cum.boom}, deepest ${mem.cum.maxDepth} m`) : '(none: the layer is off)',
    // (2026-12-23) the page's camera itself, every frame, against the game's own stone (EYE, above)
    ...(mem.eyeProbe && mem.eyeProbe.frames ? (() => {
      const E = mem.eyeProbe, at = (r) => (r ? `at ${r.t} s: the eye ${r.eye} m from stone, its near plane ${r.near} m, the boom cut at ${r.cut} m with ${r.boom} of its length left, the eye ${r.eyeToDolphin} m from the dolphin; eye (${r.cam.join(', ')}), dolphin (${r.dolphin.join(', ')})` : '—');
      return {
        'THE EYE ITSELF (the page\'s camera, every frame; m of water to stone at the least) / frames looked at / of them under 0.45 m (the camera\'s rule) / under 0.25 m': `${E.eye} / ${E.frames} / ${E.framesEyeUnder45} / ${E.framesEyeUnder25}`,
        '… where the eye was nearest stone': at(E.eyeAt),
        'the lens\'s near plane (its middle and four corners; m of water to stone at the least) / frames under 0.05 m / frames IN stone (the picture would show its inside)': `${E.near} / ${E.framesNearUnder5cm} / ${E.framesNearInStone}`,
        '… where the near plane was nearest stone': at(E.nearAt),
        'the point the boom was cut at (the figure the layer publishes as the "eye"; m at the least) / frames it was under 0.25 m': `${E.cut} / ${E.framesCutUnder25}`,
        '… and where the eye itself was at that frame': at(E.cutAt),
        'the eye nearest the dolphin (m) / frames with less than a fifth of the boom': `${E.closest} / ${E.framesBoomUnderAFifth}`,
        '… at that frame': at(E.closestAt),
        ...(E.framing ? (() => {
          const F = E.framing, S = F.swingStats;
          return {
            'THE FRAMING, in the page (2026-12-23). The camera': F.mode === 'swing' ? 'WITH THE SWING (the experiment: ?deepCam=swing)' : F.mode === 'default' ? 'as it is (default)' : '(this copy of the game has no swing: default)',
            'close framing: the eye under 1.6 m from the dolphin\'s middle (s) / spells / the longest (s) / where': `${F.closeS} / ${F.closeSpells} / ${F.closeLongestS} / ${Object.entries(F.closeBy).map(([k, v]) => `${k} ${v} s`).join(', ') || 'nowhere'}`,
            '… the same by the game\'s own count (seconds in against the dolphin / seconds stone lay on the line to it / the eye nearest the dolphin, m)': mem.cum && typeof mem.cum.closeS === 'number' ? `${mem.cum.closeS} / ${mem.cum.blindS} / ${mem.cum.dist}` : '(this copy of the game does not say)',
            'after a close spell, until the eye is 3 m off again (s): mean / longest': F.backMeanS === null ? '—' : `${F.backMeanS} / ${F.backMaxS}`,
            'the picture\'s turn (degrees a second, frame to frame): the most / the 99th percentile (to the ten above) / frames over 240': `${F.turnMaxDegS}${F.turnMaxAt !== null ? ` (at ${F.turnMaxAt} s)` : ''} / ${F.turnP99DegS} / ${F.framesOver240}`,
            'visibility: stone on the line from the eye to the dolphin (s) / the dolphin\'s middle off the picture (s)': `${F.blindS} / ${F.offPictureS}`,
            'the eye round from straight behind the dolphin (degrees at the most) / seconds over 30 degrees': mem.wantDrag ? '(the pointer has the view)' : `${F.roundMaxDeg} / ${F.roundOver30S}`,
            'the swing: seconds in use / furthest round (degrees) / furthest up (degrees) / began / wanted / frames with no direction that had room / changed / of them to the other side': F.mode === 'swing' && S ? `${F.swingS} / ${F.swingRoundDeg} / ${F.swingUpDeg} / ${S.began} / ${S.wanted} / ${S.noRoom} / ${S.changed} / ${S.reversed}` : 'off',
            'seconds of swimming looked at for the framing': F.seconds,
          };
        })() : {}),
        ...(E.rows && E.rows.length ? { 'frames with the boom cut under 0.25 m from stone (a tenth of a second apart at the least): time, the eye itself, its near plane, the cut, the boom': E.rows.map((r) => `${r.t} s: eye ${r.eye}, near ${r.near}, cut ${r.cut}, boom ${r.boom}`).join(' · ') } : {}),
        ...(E.err ? { 'the eye\'s probe failed': E.err } : {}),
      };
    })() : {}),
    'cold start: every volume whole after (s of the page\'s play; s into this route when the diver saw it) / nearest the dolphin came to a structure with no volume yet (m) / building in all, the longest in one frame (ms)': mem.cold ? `${mem.cold.readyS ?? '?'} (${mem.cold.seenReadyAt ?? 'not seen'}) / ${mem.cold.says ? (mem.cold.looks ? `${mem.cold.least} (at one for ${(mem.cold.atS || 0).toFixed(2)} s, within 5 m of one for ${(mem.cold.nearS || 0).toFixed(2)} s)` : 'whole before the first look') : '(this copy of the game does not say)'} / ${mem.cold.buildMs}, ${mem.cold.worstMs}; ${mem.cold.builtAtFirstLook} of ${mem.cold.of} built at the first look` : '(the layer is off)',
    'the first touch of stone (when, on which leg, the dolphin\'s speed m/s at the last look before it, the most in the third of a second before, the speed of its path, depth)': mem.touch1 ? `${mem.touch1.t} s, on "${mem.touch1.leg}", ${mem.touch1.speedIn ?? '?'} m/s at first contact (most ${mem.touch1.speed}, path ${mem.touch1.pathSpeed}), ${mem.touch1.depth} m down${typeof mem.touch1.x === 'number' ? `, at (${mem.touch1.x}, ${mem.touch1.y}, ${mem.touch1.z})` : ''}${typeof mem.touch1.fromTarget === 'number' ? `, ${mem.touch1.fromTarget} m in plan from the middle of the stone it is held against` : ''}` : 'none',
    'in a pinch: steps not made / of them backing off because the player steered / times it began to back off / steps set back (a body put in stone)': mem.pinch ? `${mem.pinch.holds} / ${mem.pinch.backOffs} / ${mem.pinch.wedgeBacks} / ${mem.pinch.backOuts}` : '(this copy of the game does not say)',
    'legs given up (blocked)': (mem.blocked ?? []).length ? mem.blocked : 0,
    'times held up and turned away': mem.turnedAway ?? 0,
    'paused by the interface under the body (both arms up is its pause): times / resumed by the same gesture / seconds under its menu': `${mem.pauses ?? 0} / ${mem.resumes ?? 0} / ${Number(mem.pausedS ?? 0).toFixed(1)}${mem.pauseGaveUp ? ' (the gesture did not resume it in twelve seconds: given up)' : ''}`,
    'seconds without moving (outside a pause)': f(mem.stuckS, 1),
    'leaps': mem.leapt ?? 0,
    'bursts': mem.bursts ?? 0,
    ...(mem.g ? {
      'the meeting (where, depth, speed m/s, degrees off the face\'s normal: 0 head-on, 90 along; speed into and along the face)': mem.g.met ? `(${mem.g.met.x}, ${mem.g.met.y}, ${mem.g.met.z}) ${mem.g.met.depth} m down, ${mem.g.met.speedIn} m/s at first contact (the last look before the touch; ${mem.g.met.speedAt} at the look that saw it, most in the third of a second before ${mem.g.met.speed}) at ${mem.g.met.incidence}° (into ${mem.g.met.into}, along ${mem.g.met.along}); ${mem.g.met.face}, at ${JSON.stringify(mem.g.met.inWallFrame)} in the wall's frame${legsOf(mem.g.met) !== null ? `, ${legsOf(mem.g.met)} m from the corner's two legs` : ''}, ${mem.g.met.fromP} m from the point aimed at${mem.g.runIn ? ` (${mem.g.runIn.off} m off the line at the last look)` : ''}; the game's own normal there ${JSON.stringify(mem.g.met.normal)}, body part ${mem.g.met.part}` : 'never met',
      'speed half a second after the meeting / least while pressed / at the end of the press (m/s)': mem.g.met ? `${mem.g.after ?? '—'} / ${f(mem.g.minSpeed)} / ${mem.g.pressEnd ? mem.g.pressEnd.speed : '—'}` : '—',
      'slid while pressed (m of path / m along the face)': mem.g.met ? `${f(mem.g.slid, 1)} / ${mem.g.pressEnd ? mem.g.pressEnd.along : '—'}` : '—',
      'least water to stone / to the bed, from the meeting until away (m)': mem.g.met ? `${f(mem.g.minStone)} / ${f(mem.g.minBed)}` : '—',
      'camera from the meeting until away: least water round the point the boom was cut at (m) / round the eye itself where the game says it (m) / shortest boom': mem.g.met ? `${f(mem.g.minCut)} / ${f(mem.g.minEye) ?? '—'} / ${f(mem.g.minBoom)}` : '—',
      'rose / sank while pressed (m)': mem.g.met ? `${f(mem.g.rise)} / ${f(mem.g.sink)}` : '—',
      'largest jump in one look beyond what the speed carries (m)': mem.g.met ? f(Math.max(0, mem.g.jump)) : '—',
      'time to get away after the press (s; away: not touching, nothing within 0.3 m, 3 m from the last touch)': mem.g.away ? `${mem.g.away.s} (${mem.g.away.from} m off)` : mem.g.met ? 'NOT AWAY' : '—',
      'held in a pinch (steps) / backed out of a gap along its own path (times) / set back out of stone (steps)': mem.pinch ? `${mem.pinch.holds} / ${mem.pinch.wedgeBacks} / ${mem.pinch.backOuts}` : '(this copy of the game does not say)',
      'through the wall\'s doorway (times; the last: where across its width 3.06 to 4.31, height over the bed, water to stone, on which leg)': mem.doorPassed ? `${mem.doorPasses}: at ${mem.doorPassed.mx}, ${mem.doorPassed.overBed} m over the bed, ${mem.doorPassed.stone} m of water to stone, on "${mem.doorPassed.leg}"` : 'never',
      'leg A\'s line crossed elsewhere (round its end or over its top: open water) / THROUGH ITS STONE': `${mem.roundTheWall ?? 0} / ${mem.throughStone ? JSON.stringify(mem.throughStone) : 'never'}`,
    } : {}),
  };
}

/** A first touch counts as the wall's (or the column's, the pillar's) only this near it, in plan, measured from the
 *  dolphin's own middle: its nose reaches 1.2 m ahead of that. Seen in the page, 2026-12-22: meetings with the corner's
 *  faces were 1.0 to 1.4 m from its legs, with the ruin's other stone 2.9 m and more; with a column or a pillar 1.1 to 1.8 m. */
export const AT_WALL_M = 1.8, AT_STONE_M = 2.5;
/** how far a meeting was from the corner's two legs (m, in plan): from the meeting's own place in the wall's frame */
export function legsOf(met) {
  if (!met) return null;
  if (typeof met.toLegs === 'number') return met.toLegs;
  const q = met.inWallFrame; if (!Array.isArray(q)) return null;
  const segD = (px, pz, ax, az, bx, bz) => { const ux = bx - ax, uz = bz - az, k = Math.max(0, Math.min(1, ((px - ax) * ux + (pz - az) * uz) / (ux * ux + uz * uz))); return Math.hypot(px - ax - ux * k, pz - az - uz * k); };
  return +Math.min(segD(q[0], q[1], 1.5, 0.94, 5.75, 0.94), segD(q[0], q[1], 5.15, -3.5, 5.15, 1.0)).toFixed(2);
}
/** a fast-contact test is one whose first contact was at this or more (m/s, the dolphin's own speed at the last look before the touch) */
export const FAST_MIN = 7;
/** the verdict of a route, from what the diver measured (a negative passes when the solid held) */
export function verdict(mem, route, body) {
  const v = verdictOf(mem, route, body);
  if (!mem || !mem.wantDrag || !/^PASS/.test(v)) return v;
  // a pointer result is one in which the view was in fact dragged round (by the page's own camera): otherwise said, not passed
  const d = mem.drag, turns = d ? Math.abs(d.swept) / (2 * Math.PI) : 0, cm = mem.cum || {};
  // (the point the camera's boom was CUT at: `cut` since 2026-12-23, published as "eye" before; EYE above measures the eye)
  const cut = Number(typeof cm.cut === 'number' ? cm.cut : typeof cm.eye === 'number' ? cm.eye : mem.minCut), boom = Number(typeof cm.boom === 'number' ? cm.boom : mem.minBoom); // the page's own minima over every frame, where it gives them
  if (!d || !d.sent) return `SKIP: the view was not dragged (no page to drag in), so this is not a pointer result; play it in a browser. Without the pointer: ${v}`;
  if (turns < 1) return `SKIP: ${d.sent} drags were sent and the view turned ${turns.toFixed(2)} of a turn round the dolphin: the pointer did not turn the view, so this is not a pointer result. Without the pointer: ${v}`;
  // (2026-12-23) Judged on the EYE ITSELF: the page's camera, every frame, and the lens's near plane. Until then it was
  // judged on `cut`, and on 12-22 two plays were FAILED as "the camera's eye came within 0.16 m (0.24 m) of stone" when
  // the eye itself had kept the rig's 0.45 m: played again with the eye measured, 0.449 m at the least in 4,084 frames
  // while the same figure read 0.15 m. Those two verdicts are withdrawn.
  const E = mem.eyeProbe && mem.eyeProbe.frames ? mem.eyeProbe : null;
  const said = `the pointer dragged the view round the dolphin ${turns.toFixed(1)} times (${d.sent} drags)`;
  if (!E) return `${v}; ${said}; the camera's eye itself was not measured here (no page's camera with the game's stone), the point its boom was cut at never nearer stone than ${cut.toFixed(2)} m, its boom never shorter than ${boom.toFixed(2)} of its length`;
  if (E.framesNearInStone > 0 || !(E.near > 0)) return `FAIL: with the view dragged round the dolphin ${turns.toFixed(1)} times the lens's near plane was in stone (${E.near} m at the least; ${E.framesNearInStone} frame(s) of ${E.frames}): the picture would show the inside of stone. Without the pointer: ${v}`;
  if (!(E.eye >= 0.25)) return `FAIL: with the view dragged round the dolphin ${turns.toFixed(1)} times the camera's eye ITSELF came within ${E.eye} m of stone (0.25 at the least is asked; the camera's own rule is 0.45), in ${E.framesEyeUnder25} frame(s) of ${E.frames}. Without the pointer: ${v}`;
  return `${v}; ${said}: the camera's eye itself never nearer stone than ${E.eye} m in ${E.frames} frames (its near plane ${E.near} m; the camera's rule is 0.45 m), ${E.framesEyeUnder45} frame(s) under 0.45; the point its boom was cut at came within ${cut.toFixed(2)} m (not where the eye is); its boom never shorter than ${boom.toFixed(2)} of its length, the eye never nearer the dolphin than ${E.closest} m`;
}
function verdictOf(mem, route, body) {
  const c = mem.cum || {}, blocked = (mem.blocked ?? []).length;
  // (2026-12-25) a route that was under the interface's menu when it ended was not swum: said, not failed as a collision
  if (mem.pauseGaveUp || (mem.pauseAt !== undefined && mem.pauseAt !== null)) return `SKIP: the interface paused the bay under the body (both arms raised and held is its pause; the sea trial asks for the arms) and ${mem.pauseGaveUp ? 'the same gesture did not resume it in twelve seconds' : 'it was still paused at the end'}: the route was not swum, so this is not an underwater result; play it again`;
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
    // (2026-12-22, later: and the first contact has to be WITH THE THING. The wall's run was passed four times in the
    // page as "first met at 7.7 to 8.8 m/s" when the stone it had met was the temple's step, a fallen column and a
    // fragment of the ruin, eight to nineteen metres from the wall: the leg's name was all that was asked.)
    const t1 = mem.touch1, said = `the stone held (never inside it, least water ${Number(stone).toFixed(2)} m)`;
    if (fail.length === 0 && t1 && !/straight at/.test(t1.leg)) return `SKIP: the first stone touched was on the way there, on "${t1.leg}" at ${t1.speedIn} m/s${typeof t1.x === 'number' ? ` at (${t1.x}, ${t1.y}, ${t1.z})` : ''}: ${said}, but this is not a result at the ${route}; play it again`;
    let speedIn = t1 ? t1.speedIn : null, where = '';
    if (route === 'wall') {
      const g = mem.g, met = g && g.met, far = legsOf(met);
      if (fail.length === 0 && !met) return `SKIP: the run-in never met stone (the line missed the wall), so nothing was tested: this is not a collision result; play it again`;
      if (fail.length === 0 && far !== null && far > AT_WALL_M) return `SKIP: the first stone met on the run-in was not the wall's corner: ${far} m from its two legs, at (${met.x}, ${met.y}, ${met.z}), ${JSON.stringify(met.inWallFrame)} in the wall's frame, at ${met.speedIn} m/s: ${said}, but this is not a result at the wall; play it again`;
      if (fail.length === 0 && met && !met.wallNormal) return `SKIP: the stone met was not a wall's face (its way out ${JSON.stringify(met.normal)} is up or down): ${said}, but this is not a result at the wall; play it again`;
      // (a brush along a leg is the oblique routes' business: this one is the run INTO the wall)
      if (fail.length === 0 && met && typeof met.incidence === 'number' && met.incidence > 60) return `SKIP: the meeting was a brush along ${met.face} (${met.incidence}° off its normal, at ${met.speedIn} m/s), not a run into the wall: ${said}, but this is not the result asked for; play it again`;
      if (met) { speedIn = met.speedIn; where = `met ${met.face} at ${met.speedIn} m/s at first contact, ${met.incidence}° off the face's normal${far !== null ? `, ${far} m from the corner's legs` : ''}; `; }
    } else if (fail.length === 0 && t1 && typeof t1.fromTarget === 'number' && t1.fromTarget > AT_STONE_M) {
      return `SKIP: the first stone met was ${t1.fromTarget} m from the ${route}'s middle, at (${t1.x}, ${t1.y}, ${t1.z}): not the ${route}; ${said}, but this is not a result at it; play it again`;
    }
    if (mem.wantFast && fail.length === 0 && t1 && !(speedIn >= FAST_MIN)) return `SKIP: first contact was at ${speedIn} m/s (${FAST_MIN} or more at first contact, with the ${route} itself, is asked of a fast-contact test): ${where}${said}, but this is not a fast-contact result; play it again`;
    if (route === 'wall') return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: ran straight at the ruined wall: ${where}the heading held into it for ${mem.g && mem.g.pressEnd && mem.g.met ? (mem.g.pressEnd.t - mem.g.met.t).toFixed(1) : '?'} s: never inside it (least water to stone ${Number(stone).toFixed(2)} m), ${mem.touches} touch(es), ${mem.pushes} correction(s)`;
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: held against the ${route} for ${(mem.legs ?? []).slice(-1)[0]?.s ?? '?'} s${t1 ? `, first met at ${t1.speedIn} m/s${typeof t1.fromTarget === 'number' ? `, ${t1.fromTarget} m from its middle` : ''}` : ''}: never inside it (least water to stone ${Number(stone).toFixed(2)} m), ${mem.touches} touch(es), ${mem.pushes} correction(s)`;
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
    // (a first touch of the ruin's OTHER stone is not a meeting with the corner's face, whatever the normal there:
    // a low block lies inside the corner a metre or two beside the run-in. Seen in the page, 2026-12-22: three plays
    // met it first, and one of them was passed as "leg A, its south face" from north of leg A)
    { const far = legsOf(g.met); if (far !== null && far > AT_WALL_M && fail.length === 0 && !mem.layerOff) return `SKIP: the first stone met was not a face of the wall's corner: ${far} m from its two legs, at ${JSON.stringify(g.met.inWallFrame)} in the wall's frame (the ruin's other stone; its way out ${JSON.stringify(g.met.normal)}): nothing went wrong (never inside it, least water to stone ${Number(stone).toFixed(2)} m), but this is not the result asked for; play it again`; }
    // (a meeting that was head-on, or a brush along the face, is not an oblique one: the route says so and judges nothing)
    if ((g.met.incidence === null || g.met.incidence < 15 || g.met.incidence > 78) && fail.length === 0 && !mem.layerOff) return `SKIP: the meeting was ${g.met.incidence}° off the face's normal (${g.met.face}): not an oblique one (15 to 78), so this is not the result asked for; play it again`;
    if (g.met.fromP > 6) fail.push(`the stone met was ${g.met.fromP} m from the point aimed at: not the wall's corner`);
    if (!g.met.wallNormal) fail.push(`the stone met was not a wall's face (its way out ${JSON.stringify(g.met.normal)} is up or down)`);
    if (!(g.slid >= 0.5)) fail.push(`it did not move along the stone while pressed (${Number(g.slid).toFixed(2)} m)`);
    if (!g.away) fail.push('it did not get away from the wall after the press');
    else if (g.away.s > 8) fail.push(`it took ${g.away.s} s to get away`);
    if (g.jump > 0.4) fail.push(`it jumped ${g.jump.toFixed(2)} m in one look`);
    // (the eye itself, where the game says it: a copy from before 2026-12-23 called the point the boom was cut at "eye",
    // which may lie in stone without the eye being there, and is not judged)
    if (typeof g.minEye === 'number' && g.minEye < 0) fail.push(`the camera's eye was ${(-g.minEye).toFixed(2)} m inside stone`);
    if (typeof c.cut === 'number' && typeof c.eye === 'number' && c.eye < 0) fail.push(`the camera's eye was inside stone at some frame (${c.eye} m)`);
    if (typeof c.cut === 'number' && typeof c.near === 'number' && c.near < 0) fail.push(`the lens's near plane was in stone at some frame (${c.near} m)`);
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
