// bird-fly.mjs — the flying animals flown BY BODY: the player every bird-* policy is. A synthetic
// body's landmarks go through the real body-input chain (the flap detector included) into the game;
// no key is pressed and nothing is set from outside once the animal is in hand. (05 Bird.)
//
//   node tools/playtest/play.mjs tidewater --policy=bird-fly --inject [--capture]
//
// One policy function, told what to fly by `goal`:
//   goal.animal    'pteranodon' | 'butterfly'
//   goal.persona   'regular' (full beats, standing) | 'lazy' (a third of a beat) | 'seated' (framed from the waist up)
//   goal.plan      'flight' (the whole of it: lift off, every manoeuvre, a landing, leaving)
//                  'event'  (the animal's event, begun by ?birdEvent=)
//                  'free'   (free flight for goal.minutes, watching that nothing is asked)
//                  'route'  (the monarch: from where it lives down to the nearest flowers, onto one, off again, home, leave;
//                            the flight written down frame by frame in mem.trace)
//   goal.choose    'flag' (?animal= has chosen it) | 'menu' (the policy calls the fleet's board(id), as 07's menu will)
// The function runs in the page (the harness sends its source), so everything it uses is inside it.
// It reads where the warm ground and the flowers are from window.__BIRD (?birdDebug): what a player
// learns by looking; it steers by them with the body only.

export function policy(s, t, mem, goal) {
  const A = s.arcade;
  if (!A) return { tag: 'no arcade layer', done: true };
  const G = goal || {}, who = G.animal || 'pteranodon', persona = G.persona || 'regular', plan = G.plan || 'flight';
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
  const r1 = (x) => Math.round(x * 10) / 10;
  if (!mem.init) {
    mem.init = true; mem.phase = 'start'; mem.tp = t; mem.ev = {}; mem.seq = 0; mem.log = []; mem.f = {}; mem.asked = []; mem.askT = 0; mem.tries = 0;
    mem.amp = persona === 'lazy' ? 0.17 : 0.5;
  }
  // ---- what the game published (kept by kind)
  for (const e of A.bus || []) if (e.seq > mem.seq) {
    mem.seq = e.seq;
    if (/^bird:|^event:|^craft:|^mode:/.test(e.type) || e.type === 'glide' || e.type === 'flap') (mem.ev[e.type] = mem.ev[e.type] || []).push(Object.assign({ t: r1(t) }, e.data));
  }
  if (s.body && s.body.source !== 'none' && !s.body.calibrated) return { tag: 'standing start' };
  const b = A.bird, F = mem.f, dtp = t - mem.tp;
  const go = (p) => { mem.phase = p; mem.tp = t; mem.log.push([r1(t), p, b ? b.mode : A.mode, b ? b.asl : null]); };
  const seen = (type, pred) => (mem.ev[type] || []).some(pred || (() => true));
  // lean (degrees, + = to the player's right) that brings the heading to `want`: a right turn lowers the heading
  const leanTo = (want, gain, max) => clamp(-wrap(want - b.psi) * (gain || 14), -(max || 12), max || 12);
  const bearing = (x, z) => Math.atan2(x - b.x, z - b.z);
  const OUT = { armsOut: 1 };                         // wings spread: a glide
  const beat = (amp, hz) => ({ hz: hz || 1.3, amp: amp || mem.amp });
  // ---- once a second while flying outside an event: is anything being asked? (read on demand: it is too much to sample)
  if (b && b.mode === 'air' && t - mem.askT > 1 && plan !== 'event') {
    mem.askT = t;
    // (read with the animal's state of the same moment: what the policy sees is a reaction time old, and a hint at rest is not an ask in the air)
    const h = window.__ARCADE.state(['hud', 'markers', 'bird']), hud = h.bird && h.bird.mode === 'air' ? h.hud || {} : {}, said = [];
    if (hud.cue && hud.cue.text) said.push('cue: ' + hud.cue.text);
    if (hud.number && Object.keys(hud.number).length) said.push('number: ' + Object.keys(hud.number).join(','));
    if (hud.card && hud.card.open && hud.card.open !== 'none') said.push('card: ' + hud.card.open);
    // (the animal's OWN line is information, not an ask, and is kept apart: since 2026-12-25 a monarch says how to settle
    // on what is within its aim and, in a breeze stronger than it is, where the wind is from; a Pteranodon coming down
    // under fourteen metres says how to flare: butterfly/guide.ts, pteranodon/Pteranodon.ts approachLine)
    const OWN = /to settle on |stronger than you|^Slack air here|to flare for landing|^Flaring: |^Too fast to land on its feet/;
    if (hud.prompt && hud.prompt.text && OWN.test(hud.prompt.text)) { const own = hud.prompt.text.replace(/[\d.]+ m\b/g, 'N m'); mem.told = mem.told || []; if (mem.told.indexOf(own) < 0) mem.told.push(own); }
    else if (hud.prompt && hud.prompt.text && !/Body input live/.test(hud.prompt.text) && !/settle first/.test(hud.prompt.text)) said.push('prompt: ' + hud.prompt.text);
    if (h.bird && h.bird.mode === 'air') for (const m of h.markers || []) if (!/^fleet:/.test(m.id)) said.push('marker: ' + m.id);
    for (const x of said) if (mem.asked.indexOf(x) < 0) mem.asked.push(x);
    F.airSeconds = (F.airSeconds || 0) + 1;
  }

  // ------------------------------------------------------------------ choosing it
  if (mem.phase === 'start') {
    if (b && b.species === who) { F.chosenAt = r1(t); F.home = { x: b.x, y: b.y, z: b.z, on: b.on, plant: b.plant }; go(plan === 'free' ? 'idle' : who === 'pteranodon' ? 'gather' : plan === 'route' ? 'ready' : 'bask'); return { tag: 'chosen' }; }
    if (G.choose === 'menu' && dtp > 1.5 && !mem.asked0) { mem.asked0 = true; F.boarded = window.__ARCADE.fleet.board(who); }
    if (dtp > 25) return { tag: 'never became the animal', done: true };
    return { tag: 'waiting to become it' };
  }
  if (!b) {
    // the player is no longer the animal
    if (mem.phase === 'leave' || mem.phase === 'left') { if (mem.phase !== 'left') { F.left = r1(t); go('left'); } return { tag: 'left', done: dtp > 1.5 }; }
    return { tag: 'not the animal', done: dtp > 3 };
  }
  if (mem.phase === 'idle') { if (dtp > 2) go(who === 'pteranodon' ? 'gather' : 'lift'); return { tag: 'at rest' }; }
  const W = window.__BIRD;
  const thermals = () => (W && W.thermals() ? W.thermals() : []);

  // ================================================================== the Pteranodon
  if (who === 'pteranodon') {
    switch (mem.phase) {
      case 'gather': {
        // seated: no legs to squat with; the push is a full beat of the arms (the forelimbs do the launching)
        if (persona === 'seated') { if (b.mode === 'air') { F.vaultBy = 'arms'; go('climb'); } if (dtp > 14) { F.failed = 'no vault'; return { tag: 'no vault', done: true }; } return { tag: 'arm vault', flap: beat(0.5, 1) }; }
        if (dtp > 1.0) go('push');
        return { tag: 'squat', pose: { crouch: 0.65 } };
      }
      case 'push': {
        if (b.mode === 'air' || b.mode === 'launch') { F.vaultBy = 'legs'; F.h0 = b.asl; go('climb'); return { tag: 'vaulted', pose: OUT }; }
        if (dtp > 2.5) { if (++mem.tries > 3) { F.failed = 'no vault'; return { tag: 'no vault', done: true }; } go('gather'); }
        return { tag: 'stand fast', pose: OUT };
      }
      case 'climb': {
        if (F.h0 === undefined) F.h0 = b.asl;
        F.hClimb = Math.max(F.hClimb || 0, b.asl - F.h0); F.resAfterClimb = b.reserve;
        if (b.mode !== 'air' && b.mode !== 'launch') { F.downAt = r1(t); go(plan === 'flight' && persona !== 'lazy' ? 'ground' : 'over'); return {}; }
        if (persona === 'lazy') {
          // a lazy flier keeps beating a third of a beat: can it hold its height?
          F.lazyStart = F.lazyStart === undefined ? b.asl : F.lazyStart; F.lazyEnd = b.asl; F.lazyT = dtp;
          if (dtp > 45) go('over');
          return { tag: 'lazy beats', pose: OUT, flap: beat(0.17, 1.4) };
        }
        if (!mem.wind) mem.wind = window.__ARCADE.fleet.ctx.wind;
        if (dtp > 20 || b.reserve < 0.42) { F.hAfterClimb = b.asl; go('toThermal'); }
        return { tag: 'beating', pose: { leanX: dtp < 12 ? 0 : leanTo(A.craft && A.craft.lift ? bearing(A.craft.lift.x, A.craft.lift.z) : Math.atan2(-mem.wind.x, -mem.wind.z), 10, 9) }, flap: beat() };
      }
      case 'glide': {
        if (dtp > 5) { F.glide = { v: b.airspeed, sink: b.sink, gliding: b.gliding }; mem.psi0 = b.psi; mem.turned = 0; mem.last = b.psi; go('turnR'); }
        return { tag: 'glide', pose: OUT };
      }
      case 'turnR': {
        mem.turned += wrap(b.psi - mem.last); mem.last = b.psi; F.bankR = Math.max(F.bankR || 0, b.bank);
        if (dtp > 6) { F.turnR = Math.round(mem.turned * 57.3); mem.turned = 0; go('turnL'); }
        return { tag: 'lean right', pose: { armsOut: 1, leanX: 12 } };
      }
      case 'turnL': {
        mem.turned += wrap(b.psi - mem.last); mem.last = b.psi;
        if (dtp > 6) { F.turnL = Math.round(mem.turned * 57.3); go('slow'); }
        return { tag: 'lean left', pose: { armsOut: 1, leanX: -12 } };
      }
      case 'slow': { if (dtp > 5) { F.slow = b.airspeed; F.slowStalled = b.stalled; go('fast'); } return { tag: 'lean back', pose: { armsOut: 1, leanY: -10 } }; }
      case 'fast': { if (dtp > 3) { F.fast = b.airspeed; go('swept'); } return { tag: 'lean forward', pose: { armsOut: 1, leanY: 10 } }; }
      case 'swept': { F.swept = Math.min(F.swept === undefined ? 1 : F.swept, b.open); if (dtp > 3) go('cross'); return { tag: 'arms down', pose: {} }; }
      case 'toThermal': {
        // toward the rising air: `craft.lift` is where the best of it is at this height (a player has the feel of the air)
        if (b.mode !== 'air') { F.downAt = r1(t); go('ground'); return {}; }
        const L = A.craft && A.craft.lift, upwind = Math.atan2(-mem.wind.x, -mem.wind.z);
        if (b.thermal > 0.5 && b.rising > 1.2 && b.agl > 45) { F.hIn = b.asl; F.hBest = b.asl; go('circle'); }
        if (plan === 'free') { F.freeFor = r1(t - F.chosenAt); if (t - F.chosenAt > (G.minutes || 3) * 60) { go('over'); return {}; } }
        else if (dtp > 170) { F.thermalMissed = true; go('cross'); }
        const cmd = { tag: 'to the rising air', pose: { armsOut: 1, leanX: leanTo(L ? bearing(L.x, L.z) : upwind) } };
        if (b.agl < 40 && b.reserve > 0.05) cmd.flap = beat();
        return cmd;
      }
      case 'circle': {
        if (b.mode !== 'air') { F.downAt = r1(t); go('ground'); return {}; }
        F.hBest = Math.max(F.hBest, b.asl);
        const L = A.craft && A.craft.lift;
        if (plan === 'free') {
          // free flight: no aim. It circles while the air lifts it, wanders off when it likes, and comes back to the air
          F.freeFor = r1(t - F.chosenAt); F.freeTop = Math.max(F.freeTop || 0, b.asl);
          if (t - F.chosenAt > (G.minutes || 3) * 60) { go('over'); return {}; }
          if (dtp > 150) { go('toThermal'); return {}; }
        } else if (b.asl > F.hIn + (G.climbTo || 60) || dtp > (G.circleFor || 200)) { F.circled = r1(dtp); go(plan === 'event' ? 'eventWait' : plan === 'flight' ? 'glide' : 'cross'); }
        // a steady lean keeps it circling; when the core is slipping away, it turns back toward where it is at this height
        const out = L && (b.thermal < 0.45 || L.d > 45);
        const cmd = { tag: out ? 'back into the core' : 'circling', pose: { armsOut: 1, leanX: out ? leanTo(bearing(L.x, L.z), 20, 12) : 8, leanY: b.airspeed > 12.3 ? -6 : 0 } };
        if (b.agl < 35 && b.reserve > 0.05) cmd.flap = beat();
        return cmd;
      }
      case 'eventWait': { if (b.mode !== 'air' || dtp > 200 || (A.birdEvent && !A.birdEvent.running)) go('over'); return { tag: 'soaring on', pose: { armsOut: 1, leanX: 11 } }; }
      case 'cross': {
        if (b.mode !== 'air') { F.downAt = r1(t); go('ground'); return {}; }
        if (!mem.beach) {
          const g = (x, z) => window.__app.terrainData.heightAt(x, z);
          for (let z = -20; z > -90 && !mem.beach; z -= 2) for (const x of [-40, -70, -20, -100, 10]) { const h = g(x, z); if (h > 1.0 && h < 2.2 && Math.abs(g(x + 6, z) - h) < 0.6 && Math.abs(g(x, z - 6) - h) < 1.2) { mem.beach = { x, z, y: h }; break; } }
          if (!mem.beach) mem.beach = { x: -40, z: -52, y: 1.5 };
        }
        const gate = { x: mem.beach.x, z: mem.beach.z + 170 }, d = Math.hypot(gate.x - b.x, gate.z - b.z);
        if (d < 45 && b.asl < 40) { F.crossed = r1(dtp); go('approach'); }
        if (dtp > 260) { F.crossTimedOut = true; go('approach'); }
        const cmd = { tag: 'the crossing', pose: { armsOut: 1, leanX: leanTo(bearing(gate.x, gate.z)) } };
        if (b.asl > 30 + d * 0.1) cmd.pose = { armsOut: 0.45, leanX: cmd.pose.leanX, leanY: 9 };   // far too high: wings half swept, nose down
        else if (b.asl < 14 && b.reserve > 0.1) cmd.flap = beat();
        return cmd;
      }
      case 'approach': {
        if (b.mode !== 'air') { F.downAt = r1(t); go('ground'); return {}; }
        const T = mem.beach, d = Math.hypot(T.x - b.x, T.z - b.z), want = Math.min(40, 1.2 + d * 0.11);
        const lx = leanTo(bearing(T.x, T.z), 16, 10);
        if (dtp > 150) { F.approachTimedOut = true; go('over'); }
        // the flare: arms wide and high, held; and a lean back to put it on its feet
        if (d < 40 || b.agl < 3.2) { mem.flared = true; return { tag: 'flare', pose: { armsOut: 1, armsUp: 0.72, leanX: lx, leanY: b.agl < 2.2 ? -9 : b.agl > want + 2 ? 8 : 0 } }; }
        if (b.agl < want - 1.5) return { tag: 'low: beats', pose: { leanX: lx, leanY: -5 }, flap: b.reserve > 0.05 ? beat() : undefined };
        if (b.agl > want + 4) return { tag: 'high: swept', pose: { armsOut: 0.45, leanX: lx, leanY: 9 } };
        return { tag: 'approach', pose: { armsOut: 1, leanX: lx } };
      }
      case 'ground': {
        // on the ground or the sea: stand a moment, then leave it
        F.endMode = b.mode; F.endOn = b.on;
        if (b.mode === 'landing') return { tag: 'coming to a stand' };
        if (dtp > 3) go('leave');
        return { tag: 'at rest' };
      }
      case 'over': { F.endMode = b.mode; F.endAsl = b.asl; go('leave'); return {}; }
      case 'leave': {
        // at rest: both arms straight up, held. In the air there is no leaving by body: the run ends here
        if (!b || (b.mode !== 'stand' && b.mode !== 'water')) return { tag: 'ended in the air', done: true, pose: OUT };
        if (dtp < 1.2) return { tag: 'arms down first' };
        if (dtp > 9) return { tag: 'could not leave by body', done: true };
        return { tag: 'both arms up to leave', pose: { armsUp: 1 } };
      }
      default: return { tag: mem.phase, done: true };
    }
  }

  // ================================================================== the butterfly
  const perches = () => (W ? W.animals.find((c) => c.id === 'butterfly').perches.all : []);
  // toward a point, by body (the rule test/arcade/bird/_keys.ts flies offline, kept the same by hand): lean for the heading;
  // hold its own height (lean forward when above it, back when below, beating all the while); within its aim (beside the
  // flower, over it, or flying at it from under three metres: what the read-out's Flower row shows) arms down, and the
  // animal does the rest; having passed it, straight on until there is room, then round and at it again; far off and
  // making no way against the wind, low over the ground. `aim`: is P a flower to settle on (else a place to fly to)
  const toPoint = (P, aim, tag) => {
    const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), dy = b.y - P.y, d3 = Math.hypot(d, dy);
    const fx = Math.sin(b.psi), fz = Math.cos(b.psi), e = wrap(Math.atan2(dx, dz) - b.psi);
    const toward = d > 1e-3 ? (dx * fx + dz * fz) / d : 1;
    const lx = leanTo(bearing(P.x, P.z), 10, 12);
    if (aim && (d3 < 0.93 || (d < 0.64 && dy > 0 && dy < 1.8) || (d3 < 2.7 && (dx * fx + dz * fz) / Math.max(d3, 1e-3) > 0.866))) return { tag: tag + ': arms down', pose: { leanX: lx } };
    if (b.agl < 0.12) return { tag: tag + ': up off the ground', pose: { leanX: lx, leanY: -9 }, flap: beat(mem.amp, 1.6) };
    if (mem.awayOf !== tag) { mem.awayOf = tag; mem.away = false; }
    if (!mem.away && d < 2.5 && toward < 0.2) mem.away = true; else if (mem.away && (d > 4.5 || toward > 0.8)) mem.away = false;
    // a breeze it cannot make way against is flown under: a couple of metres up among the trees, where the canopy keeps
    // most of it off; within fifteen metres of where it is going it comes up to it. And never into rising ground
    // (far from where it is going it keeps a metre and a half of air under it whatever the target's height: the
    // ground rises on the way from the lighthouse to the hill's flowers, and "higher than the flower" there is not
    // "too high": the second traced body flight folded its wings from the rail and went straight into the headland)
    const low = !mem.away && d > 15 && b.wind > 2.2, over = Math.min(low ? b.agl - 2.2 : dy, d > 6 ? b.agl - 1.5 : 1e9);
    void e;
    const steer = { leanX: mem.away ? 0 : lx };
    // Height is kept with the WINGS, as a body keeps it (the first traced body flight, 2026-12-20, beat without a pause
    // and leaned forward to come down: a lean is 0.6 of a nose key at most, the beats and the air rising over the
    // headland more than made it up, and it hung 30 m over the wood for four minutes and then rose to 74 m over its
    // own lighthouse). Too high by far: arms down, and it drops. Too high: arms held out, leaning forward, a glide down.
    // Too low: beats, leaning back. Where it wants to be: beats, a little forward.
    if (b.agl < 0.8 && d > 4) return { tag: tag + ': up off the ground', pose: Object.assign({ leanY: -9 }, steer), flap: beat(mem.amp, 1.7) };
    if (over > 6 && d > 5 && b.agl > 9) return { tag: tag + ': far too high: arms down, a drop', pose: steer };
    if (over > (low ? 0.8 : 0.35)) return { tag: tag + ': gliding down', pose: Object.assign({ armsOut: 1, leanY: 7 }, steer) };
    if (over < (low ? -0.7 : -0.15)) return { tag: tag + ': beats, leaning back', pose: Object.assign({ leanY: -9 }, steer), flap: beat(mem.amp, 1.7) };
    return { tag: tag + (mem.away ? ': past it, going round' : ': beats'), pose: Object.assign({ leanY: 4 }, steer), flap: beat(mem.amp, 1.7) };
  };
  switch (mem.phase) {
    case 'bask': {
      F.openBest = Math.max(F.openBest || 0, A.craft ? A.craft.wingsOpen : 0);
      if (dtp > 3.5) go('close');
      return { tag: 'arms wide: wings open to the sun', pose: OUT };
    }
    case 'close': { if (dtp > 1.5) { F.closed = A.craft ? A.craft.wingsOpen : 1; go('lift'); } return { tag: 'arms down: wings closed' }; }
    case 'ready': {
      // the route (lighthouse, flowers, home): at rest a moment first, the flight written down from here
      if (dtp < 0.1 && W && W.trace && !mem.tracing) { mem.tracing = true; W.trace.start(); }
      F.restY = b.y; F.restOn = b.on;
      if (dtp > 2) go('lift');
      return { tag: 'at rest where it lives' };
    }
    case 'lift': {
      if (b.mode === 'air' || b.mode === 'takeoff') { F.liftedFrom = F.home && F.home.on; go(plan === 'free' ? 'wander' : plan === 'route' ? 'away' : 'bursts'); return { tag: 'away', pose: OUT }; }
      if (dtp > 12) { F.failed = 'never lifted off'; return { tag: 'never lifted off', done: true }; }
      return { tag: 'lift the arms and let them fall', flap: beat(mem.amp, 1) };
    }
    case 'away': {
      // one beat and nothing more for two seconds (arms at the sides, as a player's are after one lift): is it away, or back on its perch, or falling?
      F.awayLow = Math.min(F.awayLow === undefined ? 9 : F.awayLow, b.y - F.home.y);
      if (b.mode !== 'air' && b.mode !== 'takeoff') { F.backDown = b.on; go('toFlower'); return {}; }
      if (dtp > 2) { F.awayOut = Math.round(Math.hypot(b.x - F.home.x, b.z - F.home.z) * 100) / 100; F.awayY = Math.round((b.y - F.home.y) * 100) / 100; go('toFlower'); }
      return { tag: 'arms at the sides after the one lift' };
    }
    case 'bursts': {
      if (b.mode !== 'air') { if (b.mode === 'perched') { F.downEarly = b.on; go('lift'); } return { tag: 'not flying', pose: OUT }; }
      F.vmax = Math.max(F.vmax || 0, b.airspeed); F.beatHz = b.beatHz || F.beatHz; F.y0 = F.y0 === undefined ? b.y : F.y0; F.yBursts = b.y;
      // (how far the AIR rose in the same time is kept beside it: over the lighthouse's headland the breeze rises faster
      // than a monarch sinks, and everything climbs there, beaten or not)
      if (persona === 'lazy') { F.lazyStart = F.lazyStart === undefined ? b.asl : F.lazyStart; F.lazyEnd = b.asl; F.lazyAir = r1((F.lazyAir || 0) + (b.rising || 0) * Math.min(0.2, t - (mem.lazyT || t))); mem.lazyT = t; if (dtp > 20) go('over'); return { tag: 'lazy lifts', pose: { leanY: -6 }, flap: beat(0.17, 1.4) }; }
      if (dtp > 3.5) go('glide');
      return { tag: 'bursts', pose: { leanY: dtp < 1.2 ? -8 : 0 }, flap: beat(mem.amp, 1.6) };
    }
    case 'glide': { if (b.mode !== 'air') { go('lift'); return {}; } if (dtp > 1.2) { F.glide = { v: b.airspeed, climb: b.climb, gliding: b.gliding }; mem.turned = 0; mem.last = b.psi; go('turn'); } return { tag: 'arms wide: a glide', pose: OUT }; }
    case 'turn': {
      if (b.mode !== 'air') { go('lift'); return {}; }
      mem.turned += wrap(b.psi - mem.last); mem.last = b.psi;
      // (2.2 s: a lean takes half a second to make, which a key does not)
      if (dtp > 2.2) { F.turned = Math.round(mem.turned * 57.3); go(plan === 'event' ? 'round' : 'toFlower'); }
      return { tag: 'lean: a new heading', pose: { leanX: 12 }, flap: beat(mem.amp, 1.7) };
    }
    case 'toFlower': {
      if (b.mode === 'perched') {
        const off = mem.fl ? Math.round(Math.hypot(b.x - mem.fl.x, b.z - mem.fl.z) * 100) / 100 : null;
        // down somewhere on the way (the ground, a leaf): a player lifts off again and flies on; counted, and told
        if (plan === 'route' && off !== null && off > 8 && dtp < 250) {
          if (!mem.strayAt) { mem.strayAt = t; F.strays = (F.strays || []).concat([{ on: b.on, plant: b.plant, off, after: r1(dtp) }]); }
          return t - mem.strayAt > 1 ? { tag: 'down short of the flowers: lift off again', flap: beat(mem.amp, 1) } : { tag: 'down short of the flowers' };
        }
        F.landedOn = { on: b.on, plant: b.plant, off, after: r1(dtp) }; go('rest'); return { tag: 'settled' };
      }
      mem.strayAt = 0;
      if (b.mode === 'landing') return { tag: 'settling' };
      if (!mem.fl) { const all = perches().filter((p) => Math.hypot(p.x - F.home.x, p.z - F.home.z) > 2.5).sort((p, q) => Math.hypot(p.x - F.home.x, p.z - F.home.z) - Math.hypot(q.x - F.home.x, q.z - F.home.z)); mem.fl = all[0] ? { x: all[0].x, y: all[0].y, z: all[0].z, plant: all[0].plant } : null; if (!mem.fl) { go('toGround'); return {}; } }
      if (dtp > (plan === 'route' ? 260 : 110)) { F.flowerMissed = true; go(plan === 'route' ? 'toHome' : 'toGround'); }
      return toPoint(mem.fl, true, 'to the flower');
    }
    case 'rest': {
      F.restWings = A.craft ? A.craft.wingsOpen : null;
      if (dtp > 2.5) go('bask2');
      return { tag: 'arms down: resting on the flower' };
    }
    case 'bask2': { F.open2 = Math.max(F.open2 || 0, A.craft ? A.craft.wingsOpen : 0); if (dtp > 3) go('close2'); return { tag: 'arms wide: basking', pose: OUT }; }
    case 'close2': { if (dtp > 1.5) go('lift2'); return { tag: 'arms down' }; }
    case 'lift2': {
      if (b.mode === 'air' || b.mode === 'takeoff') { mem.G = { x: (b.x + F.home.x) / 2 + 1.5, z: (b.z + F.home.z) / 2 + 1.5 }; go(plan === 'route' ? 'toHome' : 'toGround'); return { tag: 'away', pose: OUT }; }
      if (dtp > 12) { F.failed = 'never lifted off the second flower'; return { tag: 'stuck', done: true }; }
      return { tag: 'lift off again', flap: beat(mem.amp, 1) };
    }
    case 'toHome': {
      // back to where it lives (the lighthouse's rail), and onto it
      if (b.mode === 'perched') { F.homeOn = b.on; F.homeOff = Math.round(Math.hypot(b.x - F.home.x, b.z - F.home.z) * 100) / 100; F.homeAfter = r1(dtp); go('leave'); return { tag: 'home' }; }
      if (b.mode === 'landing') return { tag: 'settling' };
      if (dtp > 300) { F.homeMissed = true; go('over'); }
      return toPoint(F.home, true, 'home');
    }
    case 'toGround': {
      if (b.mode === 'perched') { F.groundOn = b.on; go('leave'); return { tag: 'down' }; }
      if (b.mode === 'landing') return { tag: 'settling' };
      if (!mem.G) mem.G = { x: b.x + 2, z: b.z + 2 };
      if (dtp > 60) { F.groundMissed = true; go('over'); }
      const d = Math.hypot(mem.G.x - b.x, mem.G.z - b.z), lx = leanTo(bearing(mem.G.x, mem.G.z), 10, 12);
      if (d < 6 && b.agl < 0.5) return { tag: 'low over the ground: arms down', pose: { leanX: lx } };
      if (d > 1.2 && b.agl < 0.7) return { tag: 'burst', pose: { leanX: lx, leanY: -6 }, flap: beat(mem.amp, 1.4) };
      if (d > 1.2 && b.agl < 1.3) return { tag: 'burst', pose: { leanX: lx }, flap: beat(mem.amp, 1.1) };
      return { tag: 'glide down', pose: { armsOut: 1, leanX: lx } };
    }
    case 'round': {
      // the event: flower after flower for as long as it runs
      const E = A.birdEvent;
      if (E && !E.running && E.mark >= 0) { F.eventNumber = E.number; F.eventMark = E.mark; go('over'); return { tag: 'event over' }; }
      if (dtp > 220) go('over');
      // (it sits a moment, then lifts its arms and lets them fall UNTIL it is off: until 2026-12-20 this asked for a
      // lift for one frame in every 1.2 s, which is no beat at all, and it sat on its first flower to the end of the
      // round: the "one flower" of both days' runs)
      const key = (p) => p.plant + ':' + Math.round(p.x * 5) + ':' + Math.round(p.z * 5);
      // (where it sits is visited, whichever flower it had flown at: a plant's flowers are a third of a metre apart)
      if (b.mode === 'perched') { mem.visited = mem.visited || []; for (const k of [mem.fl && mem.flKey, b.on === 'flower' && key(b)]) if (k && mem.visited.indexOf(k) < 0) mem.visited.push(k); mem.fl = null; if (!mem.satAt) mem.satAt = t; return t - mem.satAt > 1.2 ? { tag: 'lift off', flap: beat(mem.amp, 1) } : { tag: 'on a flower' }; }
      mem.satAt = 0;
      if (b.mode !== 'air') return { tag: b.mode, pose: OUT };
      if (!mem.fl) {
        // (the nearest flower it has not sat on, however near: the next flower of the same plant is a hop. Until
        // 2026-12-20 nothing within 0.6 m was looked at, which in the home garden of 12-09 meant the next plant and at
        // the hill's heliconia means one 86 m away)
        const all = perches().filter((p) => p.on !== 'lighthouse' && (mem.visited || []).indexOf(key(p)) < 0).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
        if (!all[0]) return { tag: 'no more flowers', pose: OUT };
        mem.fl = { x: all[0].x, y: all[0].y, z: all[0].z, plant: all[0].plant }; mem.flKey = key(all[0]);
      }
      return toPoint(mem.fl, true, 'to a flower');
    }
    case 'wander': {
      // free flight: bursts and glides wherever, turning now and then, coming down on a flower when one is near, lifting off again
      const minutes = G.minutes || 3;
      F.freeFor = r1(t - (F.chosenAt || 0));
      if (t - F.chosenAt > minutes * 60) { go('over'); return {}; }
      if (b.mode === 'perched') { F.perched = (F.perched || 0) + 1 / 30; return dtp % 9 < 5 ? { tag: 'resting' } : { tag: 'lift off', flap: beat(mem.amp, 1) }; }
      if (b.mode !== 'air') return { tag: b.mode, pose: OUT };
      const leanW = 9 * Math.sin(t / 7) + (Math.hypot(b.x - F.home.x, b.z - F.home.z) > 25 ? leanTo(bearing(F.home.x, F.home.z), 8, 10) : 0);
      const near = A.craft && A.craft.flower;
      if (near && near.aim && Math.floor(t / 23) % 2 === 0) return { tag: 'arms down: a flower is within its aim' };
      if (b.agl < 0.8) return { tag: 'burst', pose: { leanX: leanW, leanY: -6 }, flap: beat(mem.amp, 1.4) };
      if (b.agl < 2.2 && Math.floor(t / 2.5) % 2 === 0) return { tag: 'burst', pose: { leanX: leanW }, flap: beat(mem.amp, 1.2) };
      return { tag: 'glide', pose: { armsOut: 1, leanX: leanW } };
    }
    case 'over': { F.endMode = b.mode; go('leave'); return {}; }
    case 'leave': {
      if (mem.tracing && W && W.trace && !mem.trace) { W.trace.stop(); mem.trace = W.trace.take(); }
      if (b.mode !== 'perched') return { tag: 'ended in the air', done: true, pose: OUT };
      if (dtp < 1.2) return { tag: 'arms down first' };
      if (dtp > 9) return { tag: 'could not leave by body', done: true };
      return { tag: 'both arms up to leave', pose: { armsUp: 1 } };
    }
    default: return { tag: mem.phase, done: true };
  }
}

/** the checks a whole flight must meet, by animal and persona */
export function score({ mem }) {
  const F = mem.f || {}, ev = mem.ev || {}, G = mem.goalSeen || {};
  const n = (k) => (ev[k] || []).length, has = (k, p) => (ev[k] || []).some(p || (() => true));
  const out = { phases: (mem.log || []).map((x) => `${x[0]}:${x[1]}`).join(' '), flight: F };
  const fails = [];
  const need = (cond, what) => { if (!cond) fails.push(what); };
  need(F.chosenAt !== undefined, 'never became the animal');
  need(!F.failed, F.failed);
  need((mem.asked || []).length === 0, `asked in free flight: ${(mem.asked || []).join(' | ')}`);
  out.events = Object.fromEntries(Object.entries(ev).map(([k, v]) => [k, v.length]));
  out.asked = mem.asked || [];
  out.toldByTheAnimal = mem.told || [];
  out.failsList = fails;
  return { out, fails, F, ev, n, has, need };
}

export default {
  name: 'bird-fly',
  describe: 'The Pteranodon by body, a regular player standing: vault by a squat and a stand, climb on beats, glide, turn both ways, slow and fast, circle up in rising air, cross the bay, flare and land on its feet, leave it with both arms up.',
  seconds: 900,
  flags: 'animal=pteranodon&birdDebug',
  state: ['bird', 'bus', 'birdEvent'],
  goal: { animal: 'pteranodon', persona: 'regular', plan: 'flight' },
  policy,
  score(o) {
    const { out, fails, F, n, has, need } = score(o);
    need(F.vaultBy === 'legs' && has('bird:vault'), 'no vault by a squat and a stand');
    need(F.hClimb > 12, `beating did not climb it (${F.hClimb} m)`);
    need(n('flap') >= 5, `the body\'s beats were not counted (${n('flap')})`);
    need(F.glide && F.glide.gliding && F.glide.sink > 0.4 && F.glide.sink < 2.2, 'no steady glide');
    need(F.turnR < -70 && F.turnL > 50, `did not turn both ways (${F.turnR}, ${F.turnL})`);
    need(F.slow < F.fast - 2 && !F.slowStalled, `lean back / forward did not slow and quicken it (${F.slow}, ${F.fast}; stalled ${F.slowStalled})`);
    need(F.swept < 0.5, 'arms down did not sweep the wings');
    need(F.hBest - F.hIn >= 30, `did not gain 30 m circling in rising air (${Math.round((F.hBest || 0) - (F.hIn || 0))} m)`);
    need(has('bird:land', (e) => e.on === 'ground' && e.clean), 'no clean landing on its feet');
    need(F.left !== undefined, 'could not leave it by body');
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : `PASS: vaulted by body, climbed ${Math.round(F.hClimb)} m on beats, glided, turned ${F.turnR}° and ${F.turnL}°, gained ${Math.round(F.hBest - F.hIn)} m circling in rising air, crossed, flared and landed on its feet, left by both arms`;
    return out;
  },
};
