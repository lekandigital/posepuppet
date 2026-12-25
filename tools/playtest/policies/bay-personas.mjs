// The swimmer: one player for the bay's routes (Tidewater 08), by keyboard or by body. NOT a policy
// itself (as verb-personas.mjs and deep-personas.mjs are not). Its steering and its bodies are 19
// Underwater's diver (tools/playtest/policies/deep-personas.mjs, 2026-12-20), which was written for
// the drowned temple alone; this one swims whatever the bay layer lays (src/arcade/world/bay/):
//
//   route      the first exploration route, as the game publishes it (state block `bayMap`): from the
//              water below the lighthouse out to the sea stack, under the drowned bridge's middle arch,
//              down the colonnade, under the roof stone, through the temple, past the wreck garden, home
//   reverse    the same route the other way round
//   bottom     the same route held a metre and a half over the bed wherever the water is over five metres
//   fast       the same route at the burst's pace on its open legs (the swim-throughs at a person's pace)
//   places     every place of the bay that stands still in swimmable water, nearest first, until each
//              has said it was arrived at (the kernel's own place:arrive)
//   finishes   every finishing place the bay offers, each arrived at and faced the way it says
//   and the negatives, where stone must hold:
//   pier       straight at a pier of the drowned bridge, held          crown    the climb held under its middle arch
//   capstone   the climb held under the roof stone                     post     at one of its columns, on the slant
//   all        the first route, then every other place a dolphin can reach, then the five finishing places: one swim
//              (one play slot on a shared machine where three were being waited for)
//   waterline  for a film of the lens at the waterline: along the surface over the bright shallows, down to five
//              metres in the stack's water, a climb at the burst and a leap, and the water again (W03)
//   stack      straight at the sea stack at the surface, held; then let go and watched for five seconds (a
//              leap out of the press comes after the keys are up: 2026-12-25, the test's clock hid one)
//
// Inputs (a player's own, nothing else):
//   keys    W / S pitch, A / D turn, Space swim, X brake, Shift the burst: real key events
//   lean    a standing body: lean forward / back to dive and climb, sideways to turn, kick to swim
// It sees the game a reaction time late and holds a depth or a clearance over the bed; the depth it
// reaches is the depth the controls let it reach. On a build without 19's layer (game/08-bay alone)
// there is no `deep` block and no stone to meet: the route is then swum on what the host offers, and
// the verdict says which it was.
//
// swimmerFor(body, goal) returns the policy function (self-contained source: the harness sends it to
// the page as text). summary(mem) and verdict(mem, route, body) make the score.

const R = { leanX: 40, leanY: 40, crouch: 2, tall: 2, armsOut: 2.5, armsUp: 2.5, handsFwd: 2.5, yaw: 90, stepX: 0.8 };
/** where each route begins, by the bay layer's own names (?bayStart) */
export const STARTS = { route: 'lighthouse', reverse: 'lighthouse', bottom: 'lighthouse', fast: 'lighthouse', pier: 'bridge', crown: 'bridge', capstone: 'colonnade', post: 'colonnade', stack: 'stack', waterline: 'lighthouse', all: 'lighthouse' };
export const BODIES = {
  keys: { input: 'keys', performer: { seed: 1, rates: R } },
  lean: { input: 'lean', performer: { seed: 1, rates: R }, kick: { hz: 1.2, amp: 0.25 }, squat: 0.6, lean: 9 },
};

/** The player. P = body, G = goal. Runs in the page; must not close over anything. */
const SWIMMER = function (s, t, mem, P, G) {
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const A = s.arcade;
  if (!A) return { tag: 'no arcade layer', done: true };
  // (without 19's layer there is no `deep` block: the host's own depth reading stands in)
  const D = A.deep || { off: true, on: false, depth: -s.y, bed: (s.depthHere ?? 0) + s.y, bodyBed: 99, stone: 99, touches: 0, pushes: 0 };
  const V = A.verb;
  const keys = P.input === 'keys';
  if (mem.i === undefined) {
    Object.assign(mem, { i: 0, legAt: t, legs: [], maxDepth: 0, minBed: 99, minBodyBed: 99, minStone: 99, minEye: 99, minBoom: 1, touches0: D.touches || 0, pushes0: D.pushes || 0, blocked: [], threads: {}, arrived: [], holdAt: null, said: {}, seq: 0, trail: [], stuckS: 0, deepS: 0, startT: keys ? t : null, leapt: 0 });
  }
  // the map: the places, the sites and the route of THIS world, read once (it is large and does not change)
  if (!mem.map) {
    mem.map = A.bayMap || (typeof window !== 'undefined' && window.__ARCADE && window.__ARCADE.state ? window.__ARCADE.state(['bayMap']).bayMap : null) || null;
  }
  const M = mem.map;
  if (!M) return { tag: 'no bay layer in this build', done: true, note: mem.said.none ? undefined : (mem.said.none = 'the build publishes no bayMap: it is not game/08-bay or a merge of it') };
  // ---- stone that is still being made. 19 builds its volumes a little each frame (about 25 s after Start on the Mac
  // at 60 frames a second, 08's categories last in its queue), and until a category is whole its old block stands
  // in: no way under an arch, and nothing solid above 2.5 m under at the stack. A route through stone waits for it
  // and says how long it waited. (Found 2026-12-21: bay-block-capstone, started beside the colonnade, was under the
  // roof stone 13 s after Start on a loaded box and rode over a block: the page reported no stone anywhere.)
  if (!D.off && D.ready === false && mem.stoneWait === undefined) {
    if (mem.waitFrom === undefined) mem.waitFrom = t;
    if (t - mem.waitFrom < 180) return { tag: 'waiting for the stone to be whole (' + D.built + ' of ' + D.of + ')' };
    mem.stoneWait = -1; // (never whole in three minutes: swum as it is, and said)
  } else if (mem.waitFrom !== undefined && mem.stoneWait === undefined) {
    mem.stoneWait = t - mem.waitFrom; mem.legAt = t; if (keys) mem.startT = t;
  }
  for (const e of A.bus || []) {
    // (an arrival is counted once by its place, whenever it is seen; a leap once by its place in the bus's order)
    if (e.type === 'place:arrive') { if (mem.arrived.indexOf(e.data.place) < 0) mem.arrived.push(e.data.place); continue; }
    if (e.seq <= mem.seq) continue;
    mem.seq = e.seq;
    if (e.type === 'air:start' && !e.data.hop) mem.leapt++;
  }

  // ---- a body first takes the standing start and the sea trial, by doing what the cue says (19's diver, as it stands)
  if (!keys) {
    if (!s.body || !s.body.calibrated) return { tag: 'standing start', pose: {} };
    if (mem.calT === undefined) mem.calT = t;
    if (t - mem.calT < 1.3 && V && !V.trial) return { tag: 'settling' };
    if (V && V.trial) {
      const st = V.trial.step;
      if (st === 'lean-a') return { tag: 'trial lean', pose: { leanX: P.lean } };
      if (st === 'lean-b') return { tag: 'trial lean back', pose: { leanX: -P.lean } };
      if (st === 'swim') {
        // toward open water, away from the float (in the Moanara cove the float is thirteen seconds north of the spawn)
        const tx = M.route ? M.route.start.x : s.x, tz = M.route ? M.route.start.z : s.z + 60;
        let e = Math.atan2(tx - s.x, tz - s.z) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
        return { tag: 'trial swim', pose: { leanX: clamp((s.steer ?? 1) * e * 14, -7, 7) }, kick: P.kick };
      }
      if (st === 'squat-1' || st === 'squat-2') return { tag: 'trial squat', pose: { crouch: P.squat } };
      if (st === 'up-2') return { tag: 'trial up', pose: {} };
      if (st === 'arms') return { tag: 'trial arms', pose: V.trial.t < 1.3 ? { armsUp: 1 } : {} };
      return { tag: 'trial' };
    }
  }
  if (mem.startT === null) { mem.startT = t; mem.legAt = t; }

  // ---- the route, laid once from what this world's bay layer says
  if (!mem.route) {
    const Rt = M.route, S = M.sites || {};
    const leg = (w, more) => Object.assign({ tag: w.name, x: w.x, z: w.z, y: -w.depth, r: w.within, place: w.place, thread: !!w.thread }, more || {});
    const start = Rt ? { tag: 'to the water below the lighthouse', x: Rt.start.x, z: Rt.start.z, y: -1.5, r: 7 } : null;
    const routes = {};
    if (Rt) {
      const fwd = Rt.legs.map((w) => leg(w, w.thread ? { slow: true } : null));
      routes.route = [start, ...fwd];
      // the other way round: the same points backwards, ending where it began
      routes.reverse = [start, ...Rt.legs.slice(0, -1).reverse().map((w) => leg(w, w.thread ? { slow: true } : null)), Object.assign({}, start, { tag: 'home water, below the lighthouse' })];
      // along the bottom: a metre and a half over the bed wherever there are more than five metres of water (the
      // openings are all taller than that over their floors); near the surface as laid
      routes.bottom = [start, ...Rt.legs.map((w) => (w.depth > 5 ? leg(w, { y: undefined, clear: 1.5, slow: !!w.thread }) : leg(w)))];
      routes.fast = [start, ...Rt.legs.map((w) => leg(w, w.thread || w.within < 4 ? { slow: false } : { fast: true }))];
    }
    const B = S.bridge, Rf = S.roof, St = S.stack;
    if (Rt && St) {
      // the lens at the waterline, for a film: the chase camera rides just under the surface behind a dolphin half a
      // metre down, the sea crossing it; then a dive, a climb at the burst, a leap, and the water again
      const sh = Rt.legs.find((w) => /clear shallows/.test(w.name)) || Rt.start;
      const px = St.x - 15, pz = St.z + 6; // the stack's own place: open water at its foot, clear of the rock
      routes.waterline = [
        // (r was 5 until 2026-12-25: in the page the default assist holds the dolphin 1.2 m down, 0.7 m under these
        // marks, and the swimmer passed the first one 5.03 m to the side: 5.10 m off, given up after 60 s with the
        // leap still filmed (bay08b-A19b-waterline-moanara-01). A mark for a film needs no such precision.)
        { tag: 'along the surface over the bright shallows', x: sh.x, z: sh.z, y: -0.5, r: 9, slow: true },
        { tag: 'on along the surface toward the stack', x: (sh.x + px) / 2, z: (sh.z + pz) / 2, y: -0.5, r: 9 },
        { tag: 'down to five metres', x: px - 22, z: pz + 10, y: -5.5, r: 6 },
        { tag: 'the climb at the burst, and the leap', hold: 3.2, climb: true, fast: true },
        { tag: 'the water again, and watched', watch: 6 },
      ];
    }
    if (B) {
      // the bridge lies across the way under it: its piers stand either side of the middle arch, half the arch's width (and a little) along its own length
      const fx = Math.sin(B.psi), fz = Math.cos(B.psi), lx = fz, lz = -fx;
      const off = B.width / 2 + 1.6;
      const px = B.x + lx * off, pz = B.z + lz * off, mid = (B.floor + B.crown) / 2;
      routes.pier = [
        { tag: 'line up on the pier', x: px - fx * 22, z: pz - fz * 22, y: mid, r: 3 },
        { tag: 'straight at the pier', x: px, z: pz, y: mid, r: 0.1, press: G.seconds || 6, fast: !!G.fast },
        { tag: 'let go, and watched', watch: 5 },
      ];
      routes.crown = [
        { tag: 'down to the arch', x: B.x - fx * 16, z: B.z - fz * 16, y: mid, r: 3 },
        { tag: 'under the middle arch', x: B.x, z: B.z, y: mid, r: 1.4, slow: true },
        { tag: 'the climb held under the arch', hold: G.seconds || 6, climb: true, under: 'bridge' },
      ];
    }
    if (Rf) {
      const mid = (Rf.bed + Rf.under) / 2;
      routes.capstone = [
        { tag: 'down the colonnade', x: Rf.x, z: Rf.z - 22, y: Math.max(mid, -12), r: 3 },
        { tag: 'under the roof stone', x: Rf.x, z: Rf.z, y: mid, r: 1.3, slow: true },
        { tag: 'the climb held under the roof stone', hold: G.seconds || 6, climb: true, under: 'roof' },
      ];
      const p0 = (Rf.posts && Rf.posts[0]) || { x: Rf.x - 5, z: Rf.z - 3 };
      // on the slant: from the open sand to the west of the aisle, a line that meets the column thirty degrees off the aisle's own
      routes.post = [
        { tag: 'line up on the column, on the slant', x: p0.x - 9, z: p0.z - 15.6, y: mid, r: 2.5 },
        { tag: 'at the column, on the slant', x: p0.x, z: p0.z, y: mid, r: 0.1, press: G.seconds || 6, fast: !!G.fast },
        { tag: 'let go, and watched', watch: 5 },
      ];
    }
    if (St) {
      routes.stack = [
        { tag: 'line up on the stack', x: St.x - 30, z: St.z + 14, y: -1.4, r: 5 },
        { tag: 'straight at the stack', x: St.x, z: St.z, y: -1.4, r: 0.1, press: G.seconds || 6, fast: !!G.fast },
        // (the keys come up and the look goes on: what the press set going is still the press's doing. On 2026-12-25 the
        // burst's press ended a tenth of a second before the dolphin leapt through the stack on the original island)
        { tag: 'let go, and watched', watch: 5 },
      ];
    }
    // every place that stands still in swimmable water, nearest first from the spawn
    {
      const still = (M.places || []).filter((p) => !p.moves && p.x !== null && p.id !== 'village' && p.id !== 'lighthouse');
      const order = []; let cx = s.x, cz = s.z; const left = still.slice();
      while (left.length) { let bi = 0, bd = 1e9; for (let i = 0; i < left.length; i++) { const d = Math.hypot(left[i].x - cx, left[i].z - cz); if (d < bd) { bd = d; bi = i; } } const p = left.splice(bi, 1)[0]; order.push(p); cx = p.x; cz = p.z; }
      routes.places = order.map((p) => ({ tag: 'to ' + p.name, x: p.x, z: p.z, y: Math.min(-1.4, Math.max(p.y, -9)), r: Math.max(2.5, p.r * 0.5), place: p.id, arrive: true, limit: 150 }));
      routes.finishes = (M.finishes || []).map((f) => ({ tag: 'finish: ' + f.name, x: f.x, z: f.z, y: -1.4, r: 6, finish: f.id, face: f.face, limit: 150 }));
    }
    // everything in one swim: the route, then the places it did not pass (a leg whose place has already said it was arrived
    // at is done the moment it is asked), then the finishing places
    if (routes.route) routes.all = [...routes.route, ...routes.places, ...routes.finishes];
    mem.route = routes[G.route || 'route'] || [];
    if (!mem.route.length) return { tag: 'nothing to swim', done: true, note: mem.said.none ? undefined : (mem.said.none = `this world has no '${G.route || 'route'}' (its places are not all there)`) };
  }

  // ---- what this look shows
  mem.maxDepth = Math.max(mem.maxDepth, D.depth);
  if (D.depth > 4) { mem.minBed = Math.min(mem.minBed, D.bed); mem.minBodyBed = Math.min(mem.minBodyBed, D.bodyBed); }
  if (typeof D.stone === 'number') mem.minStone = Math.min(mem.minStone, D.stone);
  if (D.cam) { mem.minEye = Math.min(mem.minEye, D.cam.eye); mem.minBoom = Math.min(mem.minBoom, D.cam.boom); }
  if (D.on) mem.deepS += 1 / 30;
  if (D.min) mem.cum = D.min; // the page's own minima over every frame (a look thirty times a second can miss a touch)
  // In the page: the body against the stone ITSELF at this look, in the water and in the air (19's volumes, the body's
  // own spheres of src/dolphin/sim.ts DEEP_SIM.BODY as they are at b23628e2). `deep.stone` is the simulation's own
  // figure and is not kept in a flight: on 2026-12-25 a leap flew through the sea stack and only its landing showed.
  // And, in a captured run on a machine that presents no canvas (the box), Astra's frame is given the mirror's picture
  // as its scene once, as 04's mirrorToAstra and 02's cur-frame do: without it the film is the interface over black.
  if (typeof window !== 'undefined' && window.__ARCADE) {
    const U = window.__ARCADE.underwater;
    if (U && U.world && typeof U.world.solid === 'function') {
      const n = { x: 0, y: 0, z: 0 };
      const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw), sp = Math.sin(s.pitch), cp = Math.cos(s.pitch), cr = Math.cos(s.roll || 0), sr = Math.sin(s.roll || 0);
      const fx = sy * cp, fy = -sp, fz = cy * cp, ux = sy * sp * cr + cy * sr, uy = cp * cr, uz = cy * sp * cr - sy * sr;
      let least = 99;
      for (const b of [[0.80, -0.04, 0.40], [0.28, -0.02, 0.40], [-0.40, 0.10, 0.36], [-0.25, 0.42, 0.22], [-1.25, 0.0, 0.32]]) { const d = U.world.solid(s.x + fx * b[0] + ux * b[1], s.y + fy * b[0] + uy * b[1], s.z + fz * b[0] + uz * b[1], n) - b[2]; if (d < least) least = d; }
      const O = mem.outside || (mem.outside = { looks: 0, min: 99, inStone: 0, airLooks: 0, airMin: 99, airInStone: 0 });
      O.looks++; if (least < O.min) O.min = least; if (least < 0) O.inStone++;
      if (s.phase === 'air') { O.airLooks++; if (least < O.airMin) O.airMin = least; if (least < 0) O.airInStone++; }
    }
    if (!mem.sceneAsked && window.__FLY_MIRROR && !window.__FLY_MIRROR.toAstra && window.__GLASS && window.__GLASS.astra && typeof window.__GLASS.astra.remount === 'function') {
      const m = document.querySelector('#fly-mirror');
      if (m) { mem.sceneAsked = true; window.__FLY_MIRROR.toAstra = true; try { Promise.resolve(window.__GLASS.astra.remount(m)).catch(() => {}); } catch (e) { /* the film is then the interface over black, as before */ } }
    }
  }
  mem.arcRefused = D.arcRefused || 0;
  mem.layerOff = !!D.off; mem.touches = (D.touches || 0) - mem.touches0; mem.pushes = (D.pushes || 0) - mem.pushes0; mem.worstPen = D.worstPen || 0;
  if (mem.trail.length === 0 || t - mem.trail[mem.trail.length - 1].t >= 1) mem.trail.push({ t: +t.toFixed(1), x: +s.x.toFixed(1), y: +s.y.toFixed(1), z: +s.z.toFixed(1), bed: D.bed, leg: mem.i });
  // a swim-through is threaded when the body has been inside its opening: within its width of the middle of it, and
  // under its roof (over it does not count, and neither does going round)
  {
    const S = M.sites || {};
    const inside = (name, x, z, r, lo, hi) => { if (Math.hypot(s.x - x, s.z - z) < r && s.y > lo && s.y < hi) mem.threads[name] = (mem.threads[name] || 0) + 1; };
    if (S.bridge) inside('bridge', S.bridge.x, S.bridge.z, 2.6, S.bridge.floor, S.bridge.crown - 0.2);
    if (S.roof) inside('roof', S.roof.x, S.roof.z, 2.6, S.roof.bed, S.roof.under - 0.2);
    if (S.temple) inside('temple', S.temple.x, S.temple.z, 2.6, S.temple.floor, S.temple.floor + 4.5);
    // how high it was carried inside each opening's plan (a lift over the top shows here)
    const top = (name, x, z, r, floor) => { if (Math.hypot(s.x - x, s.z - z) < r) { const k = 'top_' + name; mem[k] = Math.max(mem[k] ?? -999, s.y - floor); } };
    if (S.bridge) top('bridge', S.bridge.x, S.bridge.z, 1.8, S.bridge.floor);
    if (S.roof) top('roof', S.roof.x, S.roof.z, 2.2, S.roof.bed);
  }

  const leg = mem.route[mem.i];
  const finish = (note) => ({ tag: 'done', done: true, note: mem.said.done ? undefined : (mem.said.done = note) });
  if (!leg) return finish(`route ${G.route || 'route'} swum in ${(t - mem.startT).toFixed(0)} s: deepest ${mem.maxDepth.toFixed(1)} m, arrived at ${mem.arrived.join(', ') || 'nowhere'}`);
  const next = (why) => { mem.legs.push({ tag: leg.tag, s: +(t - mem.legAt).toFixed(1), why, depth: D.depth, bed: D.bed }); mem.i++; mem.legAt = t; mem.holdAt = null; mem.press0 = null; };
  const el = t - mem.legAt;

  // ---- steering and depth, as intents
  let turn = 0, pitchWant = null, swim = 1, brake = false;
  if (leg.watch !== undefined) {
    // nothing pressed, everything still read (above): the swimmer is left to whatever the last leg set going
    if (s.phase === 'air') mem.airLooks = (mem.airLooks || 0) + 1;
    if (el > leg.watch && s.phase !== 'air') { next('watched'); return { tag: leg.tag }; }
    return keys ? { tag: leg.tag, keys: [], noBody: true } : { tag: leg.tag, pose: {} };
  }
  if (leg.hold !== undefined) {
    if (el > leg.hold) { next('held'); return { tag: leg.tag }; }
    brake = !leg.climb; swim = 0;
    if (leg.climb) { pitchWant = -1.2; swim = 1; if (leg.fast) mem.pace = 99; } else pitchWant = 0;
  } else {
    const dx = leg.x - s.x, dz = leg.z - s.z, dist = Math.hypot(dx, dz);
    turn = wrap(Math.atan2(dx, dz) - s.yaw);
    if (leg.press !== undefined) {
      if (mem.press0 === null || mem.press0 === undefined) { if (dist < 10) mem.press0 = t; }
      if (mem.press0 !== null && mem.press0 !== undefined && t - mem.press0 > leg.press) { next('pressed'); return { tag: leg.tag }; }
      if (el > 90) { mem.blocked.push({ leg: leg.tag, x: +s.x.toFixed(1), y: +s.y.toFixed(1), z: +s.z.toFixed(1), dist: +dist.toFixed(1) }); next('TIMED OUT'); return { tag: leg.tag }; }
    } else if (leg.arrive ? mem.arrived.indexOf(leg.place) >= 0 : dist < leg.r) {
      if (leg.finish) { mem.finished = mem.finished || []; mem.finished.push({ id: leg.finish, d: +dist.toFixed(1) }); }
      next('reached'); return { tag: leg.tag };
    } else if (el > (leg.limit || 60)) { mem.blocked.push({ leg: leg.tag, x: +s.x.toFixed(1), y: +s.y.toFixed(1), z: +s.z.toFixed(1), dist: +dist.toFixed(1) }); next('TIMED OUT'); return { tag: leg.tag }; }
    // depth: an absolute height, or a clearance over the bed
    if (leg.y !== undefined) { const err = leg.y - s.y; pitchWant = clamp(-err * 0.35, -1.1, 1.1); }
    else { const err = D.bed - leg.clear; pitchWant = clamp(err * 0.45, -0.9, 1.1); }
    // never nearer the bed than a metre and a quarter on the way to a point (a route is laid over a real floor)
    if (D.bed < 1.25 && pitchWant > -0.3 && leg.press === undefined) pitchWant = -0.3;
    if (leg.slow) swim = dist > 2 ? 0.6 : 0.35;
    // the pace a person keeps: slower where the way is narrow or the turn is tight, the full pace in open water
    mem.pace = leg.fast ? 99 : leg.slow ? 2.8 : Math.abs(turn) > 0.7 ? 2.8 : dist < 6 ? 3.6 : 5.4;
  }
  // stuck: no progress for a second (counted). A person held up against stone turns away and comes round again
  const moved = mem.lastP ? Math.hypot(s.x - mem.lastP.x, s.z - mem.lastP.z, s.y - mem.lastP.y) : 1;
  if (!mem.lastP || t - mem.lastP.t > 1) {
    if (mem.lastP && moved < 0.25 && leg.hold === undefined && leg.press === undefined) { mem.stuckS += t - mem.lastP.t; mem.awayUntil = t + 1.5; mem.awaySide = -(mem.awaySide || -1); mem.turnedAway = (mem.turnedAway || 0) + 1; }
    mem.lastP = { x: s.x, y: s.y, z: s.z, t };
  }
  if (mem.awayUntil && t < mem.awayUntil && leg.hold === undefined && leg.press === undefined) { turn = mem.awaySide * 1.2; swim = 1; }
  // near the surface the climb is eased off, so that coming up is not a leap
  if (pitchWant !== null && pitchWant < 0 && s.y > -6 && !leg.climb) pitchWant = Math.max(pitchWant, -0.2 * Math.min(1, Math.max(0, (-s.y - 1.4) / 4.6)));

  const steerSign = s.steer ?? 1;
  if (keys) {
    const k = [];
    const tr = turn * steerSign;
    if (Math.abs(turn) > (leg.press !== undefined ? 0.02 : 0.07)) k.push(tr > 0 ? 'KeyD' : 'KeyA');
    if (pitchWant !== null) { const e = pitchWant - s.pitch; if (e > 0.1) k.push('KeyW'); else if (e < -0.1) k.push('KeyS'); }
    const pace = mem.pace ?? 5.4;
    if (brake || (leg.hold === undefined && s.speed > pace + 2.2)) k.push('KeyX');
    // (Under Astra's frame the FIRST key of a visit that is pressed while the focus is in the page, held, is one kick
    // and a drift: 1.7 m/s falling to 0.33 m/s in twelve seconds with the key still down. Found 2026-12-25 in the
    // default game: the swimmer made 33 m in its first minute. Not the verb (01, REQUESTS.md 2026-12-25 15:32): the
    // interface passes that key into its frame, the page's window blurs, and the swim controls forget a held key on a
    // blur; a script's held key sends no repeat, so nothing says it is down until the next press. So while it is
    // nearly still the swimmer taps, half a second down and half a second up, as a person told "Tap Space to kick" does.)
    else if (swim > 0 && s.speed < pace && !(s.speed < 1.5 && Math.floor(t * 2) % 2 === 1)) k.push('Space');
    if (leg.fast) k.push('ShiftLeft');
    return { tag: leg.tag, keys: k, noBody: true };
  }
  // a standing body: leans. Forward noses down, back noses up; sideways turns; a kick swims
  let leanY = 0;
  if (pitchWant !== null) leanY = clamp((pitchWant - s.pitch) * 22, -9, 10);
  const leanX = clamp(steerSign * turn * 14, -8, 8);
  const pose = brake ? {} : { leanX, leanY };
  const kick = swim > 0 && !brake && s.speed < (mem.pace ?? 5.4) ? { hz: P.kick.hz, amp: P.kick.amp } : undefined;
  return { tag: leg.tag, pose, kick };
};

export function swimmerFor(body, goal) {
  const P = BODIES[body];
  if (!P) throw new Error(`unknown swimmer body ${body}`);
  return new Function('s', 't', 'mem', `const P = ${JSON.stringify(P)}; const G = ${JSON.stringify(goal)}; return (${SWIMMER.toString()})(s, t, mem, P, G);`);
}

/** what the swimmer did, as a score's rows */
export function summary(mem) {
  const f = (v, d = 2) => (typeof v === 'number' && Math.abs(v) < 90 ? +v.toFixed(d) : null);
  return {
    'legs': (mem.legs ?? []).map((l) => `${l.tag} ${l.s} s${l.why === 'reached' || l.why === 'held' || l.why === 'pressed' || l.why === 'watched' ? '' : ' ' + l.why}`).join(' → '),
    'places that said they were arrived at': (mem.arrived ?? []).join(', '),
    'swim-throughs threaded (looks inside each opening)': mem.threads ?? {},
    'deepest (m below the surface)': f(mem.maxDepth, 1),
    'least water under the body (m)': f(mem.minBodyBed),
    'least water between the body and stone (m)': f(mem.minStone),
    'waited for the stone to be whole (s)': mem.stoneWait === undefined ? 0 : mem.stoneWait < 0 ? 'never whole in 180 s' : Math.round(mem.stoneWait),
    'camera: least water between the eye and stone (m)': f(mem.minEye),
    'camera: shortest boom (share of its length)': f(mem.minBoom),
    'highest over the floor inside the bridge\'s arch / under the roof stone (m)': `${f(mem.top_bridge, 1)} / ${f(mem.top_roof, 1)}`,
    'touches of stone / corrections out of stone / deepest overlap before one (m)': `${mem.touches ?? 0} / ${mem.pushes ?? 0} / ${f(mem.worstPen ?? 0, 3)}`,
    'the body against the stone itself at every look (measured in the page, outside the simulation)': mem.outside ? `${mem.outside.looks} looks, least ${Number(mem.outside.min).toFixed(2)} m, ${mem.outside.inStone} with a part in stone; in the air ${mem.outside.airLooks} looks, least ${mem.outside.airLooks ? Number(mem.outside.airMin).toFixed(2) + ' m' : 'none'}, ${mem.outside.airInStone} in stone` : '(not measured: no page, or no underwater layer)',
    'leaps refused because their arc would meet stone': mem.arcRefused ?? 0,
    'the page\'s own minima over every frame': mem.cum ? `stone ${mem.cum.stone} m, bed ${mem.cum.bodyBed} m, eye ${mem.cum.eye} m, boom ${mem.cum.boom}, deepest ${mem.cum.maxDepth} m` : '(none: no underwater layer in this build)',
    'legs given up': (mem.blocked ?? []).length ? mem.blocked : 0,
    'times held up and turned away': mem.turnedAway ?? 0,
    'seconds without moving (outside a pause)': f(mem.stuckS, 1),
    'leaps': mem.leapt ?? 0,
  };
}

/** the verdict of a route, from what the swimmer measured (a negative passes when the stone held) */
export function verdict(mem, route, body) {
  const c = mem.cum || {}, blocked = (mem.blocked ?? []).length;
  const stone = typeof c.stone === 'number' ? c.stone : mem.minStone, bodyBed = typeof c.bodyBed === 'number' ? c.bodyBed : mem.minBodyBed;
  const M = mem.map || {}, S = M.sites || {};
  const fail = [];
  if (!mem.said || !mem.said.done) fail.push(`the route was not finished (at leg ${mem.i ?? 0}: ${(mem.route && mem.route[mem.i] && mem.route[mem.i].tag) || '?'})`);
  if (mem.said && mem.said.none) return `SKIP: ${mem.said.none}`;
  if (mem.stoneWait < 0) fail.push('the page never said its stone was whole (three minutes): what was swum against was partly blocks');
  if (stone < 0) fail.push(`a part of the body was ${(-stone).toFixed(2)} m inside stone`);
  if (mem.outside && mem.outside.inStone > 0) fail.push(`measured against the stone itself, a part of the body was in it at ${mem.outside.inStone} look(s) (${mem.outside.airInStone} of them in the air), ${(-mem.outside.min).toFixed(2)} m at the deepest`);
  if (bodyBed < 0.03) fail.push(`a part of the body came within ${bodyBed.toFixed(2)} m of the bed`);
  const legsS = (mem.legs ?? []).reduce((a, l) => a + l.s, 0).toFixed(0);
  if (route === 'route' || route === 'reverse' || route === 'bottom' || route === 'fast') {
    if (blocked) fail.push(`${blocked} leg(s) given up: ${mem.blocked.map((b) => b.leg).join(', ')}`);
    const th = mem.threads || {};
    for (const name of ['bridge', 'roof', 'temple']) if (S[name] && !th[name]) fail.push(`the ${name === 'bridge' ? 'bridge\'s middle arch' : name === 'roof' ? 'roof stone' : 'temple'} was not swum through (never inside its opening)`);
    for (const id of ['stack', 'bridge', 'roof', 'temple', 'garden']) if ((M.places || []).some((p) => p.id === id) && (mem.arrived || []).indexOf(id) < 0) fail.push(`the place '${id}' never said it was arrived at`);
    // (at the burst's pace a climb to the surface ends in a leap: that is the verb, not a fault of the route)
    if (route !== 'fast' && (mem.leapt ?? 0) > (body === 'keys' ? 0 : 2)) fail.push(`${mem.leapt} leaps`);
    if ((mem.stuckS ?? 0) > 4) fail.push(`${mem.stuckS.toFixed(1)} s without moving`);
    // with no underwater layer the openings are closed blocks: the route cannot be threaded, and that is the answer
    if (mem.layerOff && fail.length) return `FAIL (no underwater layer in this build: the openings are met as blocks): ${fail.join('; ')}`;
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: the ${route === 'route' ? 'route' : route === 'reverse' ? 'route in reverse' : route === 'bottom' ? 'route along the bottom' : 'route at pace'} in ${legsS} s, to ${mem.maxDepth.toFixed(1)} m; under the arch, under the roof stone and through the temple; arrived at ${(mem.arrived || []).join(', ')}; least water to stone ${Number(stone).toFixed(2)} m, under the body ${Number(bodyBed).toFixed(2)} m${mem.layerOff ? ' (NO underwater layer: nothing solid was there to meet)' : ''}`;
  }
  if (route === 'pier' || route === 'post' || route === 'stack') {
    if (mem.layerOff) return 'SKIP: no underwater layer in this build: there is no stone to hold (play it on a merge with game/19-underwater)';
    if (!(mem.touches > 0) && fail.length === 0) return `SKIP: the line missed (least water to stone ${Number(stone).toFixed(2)} m), so nothing was tested: this is not a collision result; play it again`;
    if (!(mem.touches > 0)) fail.push('it never met the stone (the line missed)');
    // (a leap out of a press at stone is the stone's doing or the player's: either way it is said)
    const leaps = mem.leapt ?? 0;
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: held against the ${route === 'pier' ? 'bridge\'s pier' : route === 'post' ? 'roof\'s column, on the slant' : 'sea stack'} for ${(mem.legs ?? []).filter((l) => l.why === 'pressed').slice(-1)[0]?.s ?? '?'} s and watched for ${(mem.legs ?? []).filter((l) => l.why === 'watched').slice(-1)[0]?.s ?? 0} s after: never inside it (least water to stone ${Number(stone).toFixed(2)} m), ${mem.touches} touch(es), ${mem.pushes} correction(s), ${leaps} leap(s)`;
  }
  if (route === 'crown' || route === 'capstone') {
    if (mem.layerOff) return 'SKIP: no underwater layer in this build: there is no roof to hold (play it on a merge with game/19-underwater)';
    const site = route === 'crown' ? S.bridge : S.roof, top = route === 'crown' ? mem.top_bridge : mem.top_roof;
    const under = site ? (route === 'crown' ? site.crown - site.floor : site.under - site.bed) : 0;
    if (top === undefined) fail.push('it never got under it');
    else if (top > under + 0.05) fail.push(`inside its plan it was ${top.toFixed(1)} m over the floor: through or over the stone (underside ${under.toFixed(1)} m)`);
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: the climb held under the ${route === 'crown' ? 'bridge\'s middle arch' : 'roof stone'}: never higher than ${top.toFixed(1)} m over the floor inside its plan (underside ${under.toFixed(1)} m), never inside stone (${Number(stone).toFixed(2)} m)`;
  }
  if (route === 'all') {
    if (blocked) fail.push(`${blocked} leg(s) given up: ${mem.blocked.map((b) => b.leg).join(', ')}`);
    const th = mem.threads || {};
    for (const name of ['bridge', 'roof', 'temple']) if (S[name] && !th[name]) fail.push(`the ${name === 'bridge' ? 'bridge\'s middle arch' : name === 'roof' ? 'roof stone' : 'temple'} was not swum through`);
    const want = (M.places || []).filter((p) => !p.moves && p.x !== null && p.id !== 'village' && p.id !== 'lighthouse').map((p) => p.id);
    const missed = want.filter((id) => (mem.arrived || []).indexOf(id) < 0);
    if (missed.length) fail.push(`never arrived at: ${missed.join(', ')}`);
    const fins = (M.finishes || []).map((f) => f.id), got = (mem.finished || []).map((f) => f.id);
    const noFin = fins.filter((id) => got.indexOf(id) < 0);
    if (noFin.length) fail.push(`finishing places never reached: ${noFin.join(', ')}`);
    if ((mem.stuckS ?? 0) > 8) fail.push(`${mem.stuckS.toFixed(1)} s without moving`);
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: the route (under the arch, under the roof stone, through the temple), ${want.length} places arrived at (${(mem.arrived || []).join(', ')}) and ${fins.length} finishing places reached, in ${legsS} s, to ${mem.maxDepth.toFixed(1)} m; least water to stone ${Number(stone).toFixed(2)} m, under the body ${Number(bodyBed).toFixed(2)} m; ${mem.leapt ?? 0} leap(s)`;
  }
  if (route === 'waterline') {
    if (blocked) fail.push(`${blocked} leg(s) given up: ${mem.blocked.map((b) => b.leg).join(', ')}`);
    if (!((mem.leapt ?? 0) >= 1)) fail.push('it never left the water (no leap to film)');
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: along the surface, down to ${mem.maxDepth.toFixed(1)} m, ${mem.leapt} leap(s), and the water again, in ${legsS} s; least water to stone ${Number(stone).toFixed(2)} m`;
  }
  if (route === 'places') {
    const want = (M.places || []).filter((p) => !p.moves && p.x !== null && p.id !== 'village' && p.id !== 'lighthouse').map((p) => p.id);
    const missed = want.filter((id) => (mem.arrived || []).indexOf(id) < 0);
    if (missed.length) fail.push(`never arrived at: ${missed.join(', ')}`);
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: ${want.length} places arrived at in ${legsS} s (${(mem.arrived || []).join(', ')})`;
  }
  if (route === 'finishes') {
    const want = (M.finishes || []).map((f) => f.id), got = (mem.finished || []).map((f) => f.id);
    const missed = want.filter((id) => got.indexOf(id) < 0);
    if (!want.length) return 'SKIP: this build offers no finishing places';
    if (missed.length) fail.push(`never reached: ${missed.join(', ')}`);
    return fail.length ? `FAIL: ${fail.join('; ')}` : `PASS: ${want.length} finishing places reached in ${legsS} s (${got.join(', ')})`;
  }
  return fail.length ? `FAIL: ${fail.join('; ')}` : 'PASS';
}

/** a policy object for a route and a body (the files beside this one are one line each) */
export function bayPolicy(name, body, route, o = {}) {
  const B = BODIES[body];
  // where each begins (?bayStart: the bay layer puts the dolphin there): the route at its own start, a negative squarely off its stone
  const flags = [STARTS[route] ? `bayStart=${STARTS[route]}` : null, o.flags].filter(Boolean).join('&');
  return {
    name,
    describe: o.describe,
    seconds: o.seconds ?? 240,
    ...(body === 'keys' ? { persona: 'keyboard' } : {}),
    ...(flags ? { flags } : {}),
    state: ['deep', 'verb', 'bus', 'bay'],
    performer: B.performer,
    policy: swimmerFor(body, { route, seconds: o.press ?? 6, fast: !!o.fast }),
    score({ mem }) { return { ...summary(mem), verdict: verdict(mem, route, body) }; },
  };
}
