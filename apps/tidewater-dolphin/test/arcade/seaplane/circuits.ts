// Whole flights without a screen: the pilot layer, the flying aid and the physics run together, as
// the craft runs them (Seaplane.js: the pilot at the frame rate, the aid and the physics at 120 Hz),
// with a body's axes scripted. Each airframe flies a circuit at each level of the aid; then the
// things a body does wrong (a lean that runs on, a lean forward that runs on, the throttle closed
// anywhere, the tracker losing the player in a turn) are held for a long time and must not end in
// the sea; then the things only the expert level allows.
//   npx tsx test/arcade/seaplane/circuits.ts
import { ok, done } from '../_t';

{
  const F = await import('../../../src/arcade/craft/seaplane/FlightPhysics');
  const P = await import('../../../src/arcade/craft/seaplane/Pilot');
  type Level = 'full' | 'standard' | 'expert';
  type Body = { leanX: number; leanY: number; crouch: number; armsOut: number; armsRaised: number };
  const still: Body = { leanX: 0, leanY: 0, crouch: 0, armsOut: 0, armsRaised: 0 };
  const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
  const env = (): { wind: { x: number; z: number }; waterH: number; groundH: number; floatDrop: number } => ({ wind: { x: 0, z: 0 }, waterH: 0, groundH: -40, floatDrop: 0.5 });

  interface Sim {
    a: typeof F.M33; A: ReturnType<typeof F.aero>; s: ReturnType<typeof F.flightState>; p: ReturnType<typeof P.pilotState>;
    t: number; events: string[]; maxBank: number; maxG: number; minFast: number; stalled: boolean; crashed: boolean; minH: number;
  }
  const sim = (a: typeof F.M33): Sim => ({ a, A: F.aero(a), s: F.flightState(0, 0, 0), p: P.pilotState(), t: 0, events: [], maxBank: 0, maxG: 0, minFast: 9, stalled: false, crashed: false, minH: 1e9 });
  /** run `secs` (or until `until` says stop) with a body that does `body(sim)` each frame */
  const run = (S: Sim, level: Level, secs: number, body: (S: Sim) => Body | null, until: (S: Sim) => boolean = () => false, e = env()): void => {
    const c = { pitch: 0, roll: 0, yaw: 0, throttle: 0 };
    const end = S.t + secs;
    while (S.t < end && !S.crashed && !until(S)) {
      P.pilotStep(S.p, 1 / 60, body(S), P.NO_KEYS, { notches: P.NOTCHES[S.a.id] });
      S.p.events.length = 0;
      for (let k = 0; k < 2; k++) {
        F.assist(S.a, S.s, S.p, S.s.y - e.waterH, c, level);
        F.flightStep(S.a, S.s, c, e, 1 / 120);
        for (const ev of S.s.events.splice(0)) { S.events.push(ev); if (ev.startsWith('crash')) S.crashed = true; }
      }
      S.t += 1 / 60;
      if (S.s.mode === 'air') {
        S.maxBank = Math.max(S.maxBank, Math.abs(S.s.phi)); S.maxG = Math.max(S.maxG, S.s.loadFactor);
        S.minFast = Math.min(S.minFast, S.s.airspeed / S.A.stall); S.stalled = S.stalled || S.s.stalled; S.minH = Math.min(S.minH, S.s.y);
      }
    }
  };
  /** in the air at a height and speed, wings level, at a notch */
  const airborne = (a: typeof F.M33, h: number, fast: number, notch: number): Sim => {
    const S = sim(a); S.s.mode = 'air'; S.s.y = h; S.s.v = fast * S.A.stall; S.s.engine = true; S.p.notch = notch; S.p.lever = P.NOTCHES[a.id][notch]; S.s.power = S.p.lever; S.p.source = 'body';
    return S;
  };
  const report: Record<string, unknown> = {};

  // ================================================================ a circuit, each airframe, each level
  for (const a of [F.M33, F.S6B, F.MC72]) {
    for (const level of ['full', 'standard'] as Level[]) {
      const S = sim(a), full = level === 'full';
      // arms out to full power; hold her straight with a lean in proportion to the swing; lean back at flying speed unless the aid lifts her
      run(S, level, 170, (q) => ({ ...still, armsOut: q.p.notch < 3 ? 1 : 0, leanX: Math.max(-0.62, Math.min(0.62, q.s.chi * 3)), leanY: !full && q.s.airspeed > F.ROTATE_AT * q.A.stall ? -0.55 : 0 }), (q) => q.s.mode === 'air');
      const offT = S.t, offM = S.s.distance, offKmh = S.s.airspeed * 3.6, swing = Math.abs(S.s.chi);
      // climb (the full level does it by itself; the regular leans back to 80 m)
      run(S, level, 60, (q) => ({ ...still, leanY: full ? 0 : -0.45 }), (q) => q.s.y > (full ? 30 : 80));
      // a quick dip to cruise power, fly out, then a left turn held until she points home
      run(S, level, 0.5, () => ({ ...still, crouch: 0.9 }));
      run(S, level, 25, () => still);
      const cruiseKmh = S.s.airspeed * 3.6, cruiseH = S.s.y;
      const x0 = S.s.x, z0 = S.s.z;
      run(S, level, 120, () => ({ ...still, leanX: -0.62 }), (q) => Math.abs(wrap(q.s.chi - Math.PI)) < 0.12);
      const turnS = S.t, turnDiaM = Math.hypot(S.s.x - x0, S.s.z - z0), turnH = S.s.y;
      run(S, level, 20, () => still);
      // stay down: the throttle closes; stand, and let her glide in, settle and stop
      run(S, level, 1.4, () => ({ ...still, crouch: 0.9 }));
      const closedH = S.s.y;
      run(S, level, 400, () => still, (q) => q.s.mode === 'water' && q.s.v < 2.5);
      const touch = S.events.filter((e) => e.startsWith('touchdown'));
      ok(`${a.name}, ${level} aid: a circuit by body axes, from the water and back onto it, without a mishap`, !S.crashed && S.events.includes('unstick') && touch.length === 1 && S.s.mode === 'water' && S.s.v < 2.5, S.events.join(','));
      ok(`${a.name}, ${level} aid: a clean alighting, never stalled, never under 1.1 times the stalling speed, never past 62° of bank`, touch[0] === 'touchdown' && !S.stalled && S.minFast > 1.1 && S.maxBank < 62 * Math.PI / 180, { touch, slowest: +S.minFast.toFixed(2), bankDeg: +(S.maxBank * 57.3).toFixed(0), g: +S.maxG.toFixed(2) });
      ok(`${a.name}, ${level} aid: the turn is level (within 25 m) and she closes the throttle with height in hand`, Math.abs(turnH - cruiseH) < 25 && closedH > 20, { cruiseH: Math.round(cruiseH), afterTurn: Math.round(turnH), closedAt: Math.round(closedH) });
      report[`${a.id}:${level}`] = `off ${offT.toFixed(0)} s ${Math.round(offM)} m ${Math.round(offKmh)} km/h swing ${(swing * 57.3).toFixed(0)}° · cruise ${Math.round(cruiseKmh)} km/h · half turn ${Math.round(turnDiaM)} m across in ${(turnS - offT).toFixed(0)} s after lift-off · whole ${S.t.toFixed(0)} s`;
    }
  }

  // ================================================================ what a body does wrong
  for (const a of [F.M33, F.S6B, F.MC72]) {
    // a lean that runs on: a full minute of full lean at full power and at cruise power
    for (const [notch, fast] of [[3, 2.6], [2, 1.9]] as const) {
      const S = airborne(a, 60, fast, notch);
      run(S, 'full', 60, () => ({ ...still, leanX: 0.62 }));
      ok(`${a.name}, full aid: a full lean held for a minute at ${P.NOTCH_NAMES[notch]} power is a level turn, not a wingtip in the sea`, !S.crashed && !S.stalled && S.minH > 30 && S.maxBank < 61 * Math.PI / 180, { lowest: Math.round(S.minH), bankDeg: +(S.maxBank * 57.3).toFixed(0), turns: +(Math.abs(S.s.chi) / (2 * Math.PI)).toFixed(1) });
    }
    {
      // leaning forward and staying there, power on
      const S = airborne(a, 120, 2.2, 3);
      run(S, 'full', 45, () => ({ ...still, leanY: 0.55 }));
      ok(`${a.name}, full aid: a lean forward held for 45 s with the power on levels out above the sea`, !S.crashed && S.minH > 8 && S.s.mode === 'air', { lowest: +S.minH.toFixed(1), speedKmh: Math.round(S.s.airspeed * 3.6) });
      const T = airborne(a, 120, 2.2, 3);
      run(T, 'standard', 45, () => ({ ...still, leanY: 0.55 }));
      ok(`${a.name}, standard aid: the same lean forward ends held off the water or on it, never in it`, !T.crashed, { lowest: +T.minH.toFixed(1), mode: T.s.mode, events: T.events.join(',') });
    }
    {
      // leaning forward and to one side at once, low and fast
      const S = airborne(a, 25, 2.4, 3);
      run(S, 'full', 40, () => ({ ...still, leanX: -0.62, leanY: 0.55 }));
      ok(`${a.name}, full aid: forward and hard over together, from 25 m: still flying`, !S.crashed && S.minH > 6 && S.s.mode === 'air', { lowest: +S.minH.toFixed(1), bankDeg: +(S.maxBank * 57.3).toFixed(0) });
    }
    // the throttle closed anywhere, and the body stands still: she must arrive on the water, not in it
    for (const level of ['full', 'standard'] as Level[]) for (const [h, fast, bank] of [[300, 2.6, 0], [60, 1.9, 0], [150, 1.4, 0], [40, 2.4, 0.9]] as const) {
      const S = airborne(a, h, fast, 3); S.s.phi = bank;
      run(S, level, 1.4, () => ({ ...still, crouch: 0.9 }));
      run(S, level, 500, () => still, (q) => q.s.mode === 'water' && q.s.v < 2.5);
      const touch = S.events.filter((e) => e.startsWith('touchdown'));
      ok(`${a.name}, ${level} aid: throttle closed at ${h} m and ${fast} times the stalling speed${bank ? ', in a bank' : ''}, hands off: she glides in and alights`, !S.crashed && touch.length >= 1 && touch[0] === 'touchdown' && !S.stalled && S.minFast > 1.08, { touch, slowest: +S.minFast.toFixed(2), seconds: Math.round(S.t) });
    }
    {
      // the tracker loses the player in a full turn
      const S = airborne(a, 80, 2.0, 2);
      run(S, 'full', 6, () => ({ ...still, leanX: 0.62 }));
      const banked = Math.abs(S.s.phi);
      run(S, 'full', 4, () => null);
      const after = Math.abs(S.s.phi), h4 = S.s.y;
      run(S, 'full', 30, () => null);
      ok(`${a.name}: the tracker loses the player in a turn: wings level in four seconds, and she flies on level`, banked > 0.6 && after < 0.08 && !S.crashed && Math.abs(S.s.y - h4) < 15 && Math.abs(S.s.phi) < 0.02, { bankedDeg: +(banked * 57.3).toFixed(0), after4sDeg: +(after * 57.3).toFixed(1), drift: +(S.s.y - h4).toFixed(1) });
    }
    {
      // slow, hard over, leaning back: every level but expert refuses to stall her
      const S = airborne(a, 300, 1.2, 3);
      run(S, 'standard', 25, () => ({ ...still, leanX: 0.62, leanY: -0.55 }));
      ok(`${a.name}, standard aid: slow, hard over and leaning back for 25 s: no stall`, !S.stalled && !S.crashed && S.minFast > 1.02, { slowest: +S.minFast.toFixed(2), bankDeg: +(S.maxBank * 57.3).toFixed(0) });
    }
  }

  // ================================================================ the take-off run, by level
  {
    const swing = (a: typeof F.M33, level: Level): number => { const S = sim(a); S.p.notch = 3; S.p.lever = 1; S.p.source = 'body'; run(S, level, 14, () => still, (q) => q.s.mode === 'air'); return Math.abs(S.s.chi) * 57.3; };
    const s6 = { full: swing(F.S6B, 'full'), standard: swing(F.S6B, 'standard'), expert: swing(F.S6B, 'expert') };
    ok('S.6B, nobody leaning: the swing in 14 s of full power is most of a quarter turn for the expert, about two thirds of that at the standard level, and a quarter of it at the full level', s6.expert > 60 && s6.standard > 0.5 * s6.expert && s6.standard < 0.8 * s6.expert && s6.full > 8 && s6.full < 0.4 * s6.expert, Object.fromEntries(Object.entries(s6).map(([k, v]) => [k, Math.round(v)])));
    ok('M.C.72 (contra-rotating): no swing at any level', swing(F.MC72, 'expert') < 0.5);
    // the full level lifts her off; the others wait for the lean back
    const liftsHerself = (a: typeof F.M33, level: Level): boolean => { const S = sim(a); S.p.notch = 3; S.p.lever = 1; S.p.source = 'body'; run(S, level, 150, (q) => ({ ...still, leanX: Math.max(-0.62, Math.min(0.62, q.s.chi * 3)) }), (q) => q.s.mode === 'air'); return S.s.mode === 'air' && S.s.airspeed < 1.45 * S.A.stall; };
    ok('the full level lifts each of them off at flying speed with nobody leaning back', liftsHerself(F.M33, 'full') && liftsHerself(F.S6B, 'full') && liftsHerself(F.MC72, 'full'));
    ok('the standard level does not: the S.6B stays on the water until the player leans back', !liftsHerself(F.S6B, 'standard'));
  }

  // ================================================================ only the expert
  {
    const S = airborne(F.S6B, 600, 2.4, 3);
    run(S, 'expert', 12, () => ({ ...still, leanX: 0.62 }));
    const T = airborne(F.S6B, 600, 2.4, 3);
    run(T, 'standard', 12, () => ({ ...still, leanX: 0.62 }));
    ok('S.6B at 2.4 times the stalling speed, a full 10° lean: the expert banks past 65° and pulls over 2.5 g; the standard level stays under 60° and 2 g', S.maxBank > 65 * Math.PI / 180 && S.maxG > 2.5 && T.maxBank < 60 * Math.PI / 180 && T.maxG < 2, { expert: `${(S.maxBank * 57.3).toFixed(0)}°, ${S.maxG.toFixed(2)} g`, standard: `${(T.maxBank * 57.3).toFixed(0)}°, ${T.maxG.toFixed(2)} g` });
    const turn = (q: Sim): number => Math.abs(q.s.chi) * 57.3;
    ok('and comes round faster for it', turn(S) > 1.25 * turn(T), { expertDeg: Math.round(turn(S)), standardDeg: Math.round(turn(T)) });
    // the expert can stall her, and gets her back by letting go
    const U = airborne(F.M33, 500, 1.25, 3);
    run(U, 'expert', 20, () => ({ ...still, leanX: 0.62, leanY: -0.55 }), (q) => q.s.stalled);
    const stalledAt = U.t, hStall = U.s.y;
    run(U, 'expert', 12, () => ({ ...still, leanY: 0.3 }));
    run(U, 'expert', 15, () => still);
    ok('M.33, expert: slow, hard over and leaning back stalls her; easing forward and letting go flies her out of it', U.stalled && stalledAt < 20 && !U.s.stalled && !U.crashed && U.s.y > 150 && Math.abs(U.s.gamma) < 0.12, { stalledAfterS: +stalledAt.toFixed(1), lostM: Math.round(hStall - U.s.y), fast: +(U.s.airspeed / U.A.stall).toFixed(2) });
    // no hold-off for the expert: closing the throttle and standing still at speed is a firm arrival or worse
    const V = airborne(F.S6B, 40, 2.2, 3);
    run(V, 'expert', 1.4, () => ({ ...still, crouch: 0.9 })); run(V, 'expert', 200, () => ({ ...still, leanY: 0.3 }), (q) => q.s.mode === 'water');
    ok('S.6B, expert: flown onto the water fast with no flare, nothing holds her off (a firm arrival or a mishap)', V.events.some((e) => e === 'touchdown-hard' || e.startsWith('crash')), V.events.join(','));
  }

  // ================================================================ the notches are what they are said to be
  for (const a of [F.M33, F.S6B, F.MC72]) {
    const n = P.NOTCHES[a.id];
    const S = sim(a); S.s.engine = true; S.p.notch = 1; S.p.lever = n[1]; S.p.source = 'body';
    run(S, 'standard', 90, () => still);
    const taxi = S.s.v * 3.6;
    const T = airborne(a, 300, 2, 2); run(T, 'standard', 150, () => still);
    const cruise = T.s.airspeed / T.A.stall;
    const U = airborne(a, 300, 2, 1); run(U, 'standard', 150, () => still);
    // in the air the taxi notch is slow flight: she holds her height or sinks gently, and the aid keeps her off the stall
    ok(`${a.name}: the taxi notch settles at a taxi (15 to 26 km/h); in the air it is slow flight, never under 1.15 times the stalling speed; the cruise notch holds about twice her stalling speed, level`, taxi > 15 && taxi < 26 && S.s.mode === 'water' && cruise > 1.8 && cruise < 2.15 && Math.abs(T.s.vs) < 0.5 && U.s.y < 345 && U.minFast > 1.15, { taxiKmh: Math.round(taxi), cruiseKmh: Math.round(T.s.airspeed * 3.6), cruiseOverStall: +cruise.toFixed(2), taxiNotchInTheAir: `${Math.round(U.s.y - 300)} m in two and a half minutes, never under ${U.minFast.toFixed(2)} of the stalling speed` });
    report[`${a.id}:notches`] = `taxi ${Math.round(taxi)} km/h · cruise ${Math.round(T.s.airspeed * 3.6)} km/h`;
  }

  // ================================================================ three aircraft, not one envelope
  {
    const q = (a: typeof F.M33): { stall: number; top: number; cruiseTurnM: number; offS: number } => {
      const S = sim(a); run(S, 'full', 170, (z) => ({ ...still, armsOut: z.p.notch < 3 ? 1 : 0, leanX: Math.max(-0.62, Math.min(0.62, z.s.chi * 3)) }), (z) => z.s.mode === 'air');
      const T = airborne(a, 200, 2, 2); run(T, 'standard', 30, () => still); const x0 = T.s.x, z0 = T.s.z; run(T, 'standard', 200, () => ({ ...still, leanX: 0.62 }), (z) => Math.abs(wrap(z.s.chi - Math.PI)) < 0.1);
      return { stall: S.A.stall * 3.6, top: F.performance(a).topKmh, cruiseTurnM: Math.hypot(T.s.x - x0, T.s.z - z0), offS: S.t };
    };
    const m = q(F.M33), s = q(F.S6B), c = q(F.MC72);
    ok('the M.33 is the slow, light one: she stalls at under two thirds of the racers\' speed and turns in under half the room at cruise', m.stall < 0.66 * s.stall && m.stall < 0.66 * c.stall && m.cruiseTurnM < 0.5 * s.cruiseTurnM && m.cruiseTurnM < 0.5 * c.cruiseTurnM, { m33: `${Math.round(m.stall)} km/h, ${Math.round(m.cruiseTurnM)} m`, s6b: `${Math.round(s.stall)} km/h, ${Math.round(s.cruiseTurnM)} m`, mc72: `${Math.round(c.stall)} km/h, ${Math.round(c.cruiseTurnM)} m` });
    ok('the M.C.72 is the fastest flat out, the S.6B next, the M.33 a long way behind', c.top > s.top + 60 && s.top > m.top + 200, { m33: Math.round(m.top), s6b: Math.round(s.top), mc72: Math.round(c.top) });
    report.offS = { m33: Math.round(m.offS), s6b: Math.round(s.offS), mc72: Math.round(c.offS) };
  }

  // ================================================================ the game's estimate of where she stops is the aircraft's own
  for (const a of [F.M33, F.S6B, F.MC72]) for (const level of ['full', 'standard'] as Level[]) {
    const S = airborne(a, 90, 2, 2); run(S, level, 20, () => still);
    const e = env(), pre = F.predictAlight(a, S.s, level, e, e.waterH), d0 = S.s.distance;
    run(S, level, 1.4, () => ({ ...still, crouch: 0.9 })); run(S, level, 500, () => still, (z) => z.s.mode === 'water' && z.s.v < 3);
    const real = S.s.distance - d0;
    ok(`${a.name}, ${level} aid: "she would stop ${Math.round(pre.stopM)} m on" is within 12 % of where a body closing the throttle then does stop`, pre.ok && Math.abs(pre.stopM / real - 1) < 0.12, { predictedM: Math.round(pre.stopM), flownM: Math.round(real), touchM: Math.round(pre.touchM), seconds: Math.round(pre.seconds) });
  }

  // ================================================================ the two gentler events, on the sortie itself
  {
    const { Sortie, ALIGHT_AT } = await import('../../../src/arcade/craft/seaplane/Sortie');
    const K = await import('../../../src/arcade/events/seaplane/cards');
    const { ground, BERTHS } = await import('./_headless');
    // ---- what the three cards ask of 02's director (2026-12-25, F005): a chapter, and no room. A card with room is laid a
    // course, and an event with a course is left 75 m off it after eight seconds: every flying event in an outing was put
    // down, unscored, eight seconds after lift-off (played in a page twice before it was seen). The cards themselves are in
    // module.ts, which needs the engine: its source is read.
    {
      const { readFileSync } = await import('node:fs');
      const { fileURLToPath } = await import('node:url');
      const src = readFileSync(fileURLToPath(new URL('../../../src/arcade/events/seaplane/module.ts', import.meta.url)), 'utf8');
      ok('a seaplane\'s card asks for her chapter and for no room of the bay', JSON.stringify(K.flyNeeds(4)) === '{"chapter":4}' && JSON.stringify(K.flyNeeds(6)) === '{"chapter":6}');
      ok('all three cards take their needs from that one rule, and none says "room" (the M.33\'s from chapter four, a racer\'s from six)', (src.match(/needs: flyNeeds\(/g) || []).length === 3 && !/\broom:/.test(src) && /needs: flyNeeds\(body === 'm33' \? 4 : 6\)/.test(src));
      ok('and each is taken on by being near her, not through a gate', (src.match(/\.\.\.nearHer\(/g) || []).length === 3 && /accept: 'near'/.test(src));
    }
    const spec: Record<string, { draft: number; ride: number }> = { m33: { draft: 0.45, ride: 0.38 }, s6b: { draft: 0.5, ride: 0.43 }, mc72: { draft: 0.52, ride: 0.44 } };
    for (const id of ['m33', 's6b', 'mc72']) for (const level of ['full', 'standard'] as Level[]) {
      // coming home up the bay's line at cruise power, 110 m up, six kilometres out
      const S = new Sortie(id, BERTHS[id], spec[id]);
      S.assist = level; S.phase = 'free'; S.aboardT = 5;
      const s = S.s; s.mode = 'air'; s.engine = true; s.x = K.TOUCH_AT.x; s.z = K.TOUCH_AT.z + 6000; s.y = 110; s.chi = Math.PI; s.v = 2 * S.A.stall;
      S.pilot.notch = 2; S.pilot.lever = S.notches[2]; S.pilot.source = 'body'; s.power = S.pilot.lever;
      const input = { body: { ...still, seated: false }, keys: P.NO_KEYS, wind: { x: 0, z: 0 }, waterH: 0, ground };
      const seen: string[] = [];
      let t = 0, touchM: number | null = null, touchKmh = 0, slowest = 1e9, flewOn = false, closedAt = -1, stage = 'in';
      while (t < 400 && !flewOn && !S.wreck) {
        const toBuoy = Math.hypot(s.x - K.TOUCH_AT.x, s.z - K.TOUCH_AT.z);
        // close the throttle when she would touch by the buoy (a second and a half early, for the dip); arms out as soon as she is down; lean back at flying speed unless the aid lifts her
        if (stage === 'in' && S.cue.touchM > 0 && S.cue.touchM + S.s.v * 1.5 >= toBuoy) { stage = 'closing'; closedAt = t; }
        input.body.crouch = stage === 'closing' && t - closedAt < 1.4 ? 0.9 : 0;
        input.body.armsOut = stage === 'down' && S.pilot.notch < 3 ? 1 : 0;
        input.body.leanY = stage === 'down' && level !== 'full' && s.airspeed > F.ROTATE_AT * S.A.stall ? -0.55 : 0;
        for (const e of S.step(1 / 60, input, true).events) {
          seen.push(e.what);
          if ((e.what === 'alighted' || e.what === 'alighted-hard') && touchM === null) { touchM = Math.hypot(s.x - K.TOUCH_AT.x, s.z - K.TOUCH_AT.z); touchKmh = e.kmh ?? 0; stage = 'down'; }
          if (e.what === 'airborne' && touchM !== null) flewOn = true;
        }
        if (stage === 'down') slowest = Math.min(slowest, s.v);
        t += 1 / 60;
      }
      const mark = K.touchMark(touchM, flewOn);
      ok(`${S.a.name}, ${level} aid: a touch-and-go by body axes: she touches within 150 m of the buoy, the arms go out, and she is flying again without having stopped`, touchM !== null && touchM < 150 && flewOn && !S.wreck && slowest > 8 && mark >= 2 && seen.includes('alighted'), { fromBuoyM: touchM === null ? null : Math.round(touchM), touchKmh, slowestOnTheWaterKmh: Math.round(slowest * 3.6), mark, seconds: Math.round(t) });
    }
    ok('marks: a touch that is not flown on from earns none; the scenic return is marked by where she comes to rest', K.touchMark(20, false) === 0 && K.touchMark(20, true) === 3 && K.touchMark(100, true) === 2 && K.touchMark(400, true) === 1 && K.returnMark(null) === 0 && K.returnMark(90) === 3 && K.returnMark(250) === 2 && K.returnMark(900) === 1 && K.TOUCH_AT.z > ALIGHT_AT.z + 300);
  }

  console.log('     circuits (computed):', JSON.stringify(report));
}

done();
