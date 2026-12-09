// What the sound may read (prompt 06's request of 2026-12-09): the propeller's speed is ONE number
// for the drawing, the read-out and telemetry; the engine says when it stops; load, planing, spray
// and the air she feels are there every frame and behave as an engine and a float do.
//   npx tsx test/arcade/seaplane/telemetry.ts
import { ok, done } from '../_t';
import { BERTHS, ground } from './_headless';

{
  const { Sortie, REV } = await import('../../../src/arcade/craft/seaplane/Sortie');
  const F = await import('../../../src/arcade/craft/seaplane/FlightPhysics');
  const P = await import('../../../src/arcade/craft/seaplane/Pilot');
  const { ENGINES } = await import('../../../src/arcade/craft/seaplane/figures');
  const SPEC: Record<string, { draft: number; ride: number }> = { m33: { draft: 0.45, ride: 0.45 * 0.85 }, s6b: { draft: 0.5, ride: 0.5 * 0.85 }, mc72: { draft: 0.52, ride: 0.52 * 0.85 } };
  const WIND = { x: 2, z: 6.7 };
  type T = { rpm: number; engineRpm: number; rev: number; load: number; planing: number; spray: number; waterDrag: number; engine: boolean; starting: boolean; mode: string; air: { kmh: number; fromDeg: number; windKmh: number; windFromDeg: number } };
  const make = (id: string, wind = WIND) => {
    const c = new Sortie(id, BERTHS[id], SPEC[id]);
    const events: string[] = [];
    const keys = { ...P.NO_KEYS };
    const step = (seconds: number, active = true): void => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        const out = c.step(1 / 60, { body: null, keys, wind, waterH: 0, ground }, active);
        for (const e of out.events) events.push(String((e as { what: string }).what));
      }
    };
    const tel = (): T => c.telemetry() as unknown as T;
    return { c, events, keys, step, tel };
  };

  for (const id of ['m33', 's6b', 'mc72']) {
    const a = F.AIRFRAMES[id], E = ENGINES[id];
    // ---- at her berth, stopped
    const S = make(id);
    S.step(0.5, false);
    let t = S.tel();
    ok(`${id}: moored and stopped, nothing turns and nothing is thrown (rpm 0, load 0, planing 0, spray 0)`, t.rpm === 0 && t.engineRpm === 0 && t.load === 0 && t.planing === 0 && t.spray === 0 && !t.engine, t);
    // the bay's breeze over a moored aircraft: 7 m/s from just west of north; she lies bows west, so it is on her right
    ok(`${id}: moored in the bay's breeze she feels it (25 km/h, from 343°, on her right side)`, Math.abs(t.air.kmh - 25.2) < 0.5 && Math.abs(t.air.windKmh - 25.2) < 0.5 && Math.abs(t.air.windFromDeg - 343.4) < 1 && t.air.fromDeg > 60 && t.air.fromDeg < 90, t.air);

    // ---- start her: the starter turns the propeller slowly, then she ticks over
    S.step(1.2, true);            // aboard; the first second the lever is not read
    S.keys.more = true; S.step(0.4, true); S.keys.more = false;
    t = S.tel();
    ok(`${id}: the starter turns the propeller, slowly (starting, between 0 and ${Math.round(REV.starter * a.propRpm)} rev/min)`, t.starting && !t.engine && t.rpm > 0 && t.rpm <= REV.starter * a.propRpm + 1 && S.events.includes('starter'), { rpm: t.rpm, events: S.events });
    S.step(11, true);             // started, cast off, lying free at taxi power
    t = S.tel();
    const idle = REV.idle + (1 - REV.idle) * (c => c)(S.c.s.power);
    ok(`${id}: running at taxi power the propeller's speed follows her power (rev ${t.rev.toFixed(2)}), and the crankshaft's is ${E.engineRpm} to the propeller's ${E.propRpm}`, t.engine && Math.abs(t.rev - idle) < 0.02 && Math.abs(t.rpm - a.propRpm * t.rev) <= 1 && Math.abs(t.engineRpm / Math.max(t.rpm, 1) - E.engineRpm / a.propRpm) < 0.01, { rev: t.rev, rpm: t.rpm, engineRpm: t.engineRpm, power: S.c.s.power });
    ok(`${id}: the read-out, the drawing and telemetry take the same number (rev is a field of the sortie, between 0 and 1)`, S.c.rev === t.rev && t.rev > 0 && t.rev <= 1);

    // ---- full power, standing start: the engine labours, the floats climb the hump, spray flies, then she planes
    // (the full aid holds her straight and lifts her off by herself, so no hand is needed on the run)
    S.c.assist = 'full';
    S.keys.full = true;
    let peakLoad = 0, peakSpray = 0, peakDrag = 0, planedAt = -1, revJump = 0, last = t.rev, maxPlaning = 0;
    for (let i = 0; i < 60 * 70 && S.c.s.mode === 'water'; i++) {
      S.step(1 / 60, true);
      t = S.tel();
      peakLoad = Math.max(peakLoad, t.load); peakSpray = Math.max(peakSpray, t.spray); peakDrag = Math.max(peakDrag, t.waterDrag); maxPlaning = Math.max(maxPlaning, t.planing);
      revJump = Math.max(revJump, Math.abs(t.rev - last)); last = t.rev;
      if (planedAt < 0 && t.planing > 0.98) planedAt = S.c.s.v;
    }
    ok(`${id}: on the take-off run the engine pulls nearly all it can (load peaks at ${peakLoad.toFixed(2)}) and the propeller never jumps (largest change in a frame ${revJump.toFixed(3)})`, peakLoad > 0.85 && peakLoad <= 1 && revJump < 0.04, { peakLoad, revJump });
    ok(`${id}: spray flies on the run (peak ${peakSpray.toFixed(2)}), the water's hold peaks at the hump (${peakDrag.toFixed(2)} of static thrust), and she is planing by ${Math.round(planedAt * 3.6)} km/h`, peakSpray > 0.3 && peakSpray <= 1 && peakDrag > 0.1 && peakDrag < 0.9 && maxPlaning > 0.98 && planedAt > a.humpV && planedAt <= 1.75 * a.humpV, { peakSpray, peakDrag, planedAt });
    S.step(6, true);              // off the water and climbing away
    t = S.tel();
    ok(`${id}: in the air nothing is planing and nothing is thrown; the air she feels is her airspeed, dead ahead`, t.mode === 'air' && t.planing === 0 && t.spray === 0 && t.waterDrag === 0 && Math.abs(t.air.kmh - S.c.s.airspeed * 3.6) < 0.5 && Math.abs(t.air.fromDeg) < 0.5, { mode: t.mode, air: t.air });
    // flat out and level the propeller has unloaded: less thrust for the same power
    S.step(40, true);
    const fast = S.tel();
    ok(`${id}: at speed the engine pulls less than on the run (load ${fast.load.toFixed(2)} against ${peakLoad.toFixed(2)}) with the propeller at full speed`, fast.mode === 'air' && fast.load < peakLoad - 0.15 && fast.load > 0.1 && fast.rev > 0.97, { load: fast.load, rev: fast.rev, kmh: S.c.s.airspeed * 3.6 });
    // throttle closed in the air: the propeller runs down slowly, the engine pulls nothing
    S.keys.full = false; S.keys.less = true; S.step(2.5, true); S.keys.less = false; S.step(4, true);
    t = S.tel();
    ok(`${id}: throttle closed in the air: no load, the propeller run down to a tick-over (rev ${t.rev.toFixed(2)}), the engine still running`, t.engine && t.load < 0.05 && t.rev < 0.3 && t.rev > 0.1, { load: t.load, rev: t.rev });
  }

  // ---- the cockpit's needles read the same numbers (instruments.ts: the FlightGear aircraft's own tables)
  {
    const I = await import('../../../src/arcade/craft/seaplane/instruments');
    const hand = (id: string, node: RegExp) => I.INSTRUMENTS[id].find((h) => node.test(h.node))!;
    const full = (id: string): number => ENGINES[id].engineRpm;
    ok('every needle has a dial to turn on and either a table that rises or a rate; no aircraft is without a tachometer and an airspeed needle', Object.entries(I.INSTRUMENTS).every(([, hs]) => hs.some((h) => h.reads === 'engineRpm') && hs.some((h) => h.reads === 'knots') && hs.every((h) => h.face.length > 0 && (h.perUnit !== undefined || (h.table!.length >= 2 && h.table!.every((r, i, t) => i === 0 || r[0] > t[i - 1][0]))))));
    const s6 = hand('s6b', /rpm_needle$/), m1 = hand('m33', /needle1$/), m2 = hand('m33', /needle2$/), c1 = hand('mc72', /tachimeter1/);
    ok('at full throttle each tachometer stands where its dial has the engine\'s speed: the S.6B\'s at 3,200 (210°), the M.C.72\'s two at 3,300 (252°), the M.33\'s slow hand at 2,200 (79°) with the fast hand 2.2 turns on', Math.abs(I.handDeg(s6, full('s6b')) - 210) < 0.5 && Math.abs(I.handDeg(c1, full('mc72')) - 252.4) < 0.5 && Math.abs(I.handDeg(m1, full('m33')) - 79.2) < 0.5 && Math.abs(I.handDeg(m2, full('m33')) - 792) < 1, { s6b: I.handDeg(s6, full('s6b')), mc72: I.handDeg(c1, full('mc72')), m33: [I.handDeg(m1, full('m33')), I.handDeg(m2, full('m33'))] });
    ok('stopped, a needle lies on its dial\'s zero (the S.6B\'s tachometer rests 28° round, as its dial is drawn), and beyond the dial\'s end it stays at the end', I.handDeg(s6, 0) === 28 && I.handDeg(c1, 0) === 0 && I.handDeg(s6, 9000) === 332 && I.handDeg(c1, -5) === 0);
    const R = I.readings({ engineRpm: 3200, airKmh: 610, heightM: 304.8, climbMs: 5.08 });
    ok('the gauges read knots, feet and feet a minute from the game\'s metres: 610 km/h is 329 kt, 304.8 m is 1,000 ft (one turn of the altimeter\'s fast hand), 5.08 m/s is 1,000 ft/min', Math.abs(R.knots - 329.4) < 0.1 && Math.abs(R.feet - 1000) < 0.1 && Math.abs(R.feetPerMin - 1000) < 0.1 && Math.abs(I.handDeg(hand('m33', /Needle1$/), R.feet) - 360) < 0.1 && Math.abs(I.handDeg(hand('m33', /vsi/), R.feetPerMin) - 84) < 0.1, R);
    ok('the airspeed needles climb with speed and are not past their dials at each aircraft\'s top speed (M.33 320 km/h, S.6B 610, M.C.72 709)', [['m33', 320], ['s6b', 610], ['mc72', 709]].every(([id, kmh]) => { const h = hand(id as string, /asi|Speed/); const t = h.table!; const v = (kmh as number) / 1.852; return v < t[t.length - 1][0] && I.handDeg(h, v) > I.handDeg(h, v * 0.5); }));
    // in a sortie: the tachometer follows the propeller's one speed through the gearing
    const S = make('s6b');
    S.step(1.2, true); S.keys.more = true; S.step(0.4, true); S.keys.more = false; S.step(11, true);
    const t = S.tel();
    ok('in a sortie the S.6B\'s tachometer needle stands at telemetry\'s engineRpm: what the cockpit shows is what the sound is given', Math.abs(I.handDeg(s6, ENGINES.s6b.engineRpm * S.c.rev) - I.handDeg(s6, t.engineRpm)) < 0.2 && t.engineRpm > 500, { engineRpm: t.engineRpm, deg: I.handDeg(s6, t.engineRpm) });
  }

  // ---- the engine says when it stops: stepping off, an abandoned start, a tow
  {
    const S = make('m33');
    S.step(1.2, true); S.keys.more = true; S.step(0.4, true); S.keys.more = false; S.step(4, true);
    ok('the engine is running after a start, and no stop has been announced', S.c.s.engine && S.events.filter((e) => e === 'engine-off').length === 0, S.events);
    S.c.leave(); S.c.moor(); S.step(0.2, false);
    ok('stepping off stops her engine, and it is announced once (engine-off: the kernel publishes craft:engine { state: "off" })', !S.c.s.engine && S.events.filter((e) => e === 'engine-off').length === 1, S.events);
    S.step(6, false);
    ok('the propeller runs down after the stop: turning a second later, still within six', S.c.rev < 0.02 && S.events.filter((e) => e === 'engine-off').length === 1, { rev: S.c.rev });
    const R = make('s6b');
    R.step(1.2, true); R.keys.more = true; R.step(0.3, true); R.keys.more = false;
    const starting = R.c.s.startT > 0 && !R.c.s.engine;
    R.c.leave(); R.c.moor(); R.step(0.2, false);
    ok('a start abandoned before she fires is announced as a stop too (the starter\'s sound has an end)', starting && R.events.includes('starter') && !R.events.includes('engine-on') && R.events.filter((e) => e === 'engine-off').length === 1, R.events);
    const W = make('mc72');
    W.step(1.2, true); W.keys.more = true; W.step(0.4, true); W.keys.more = false; W.step(12, true);
    W.c.mishap('test: put on the rocks'); W.step(0.1, true);
    ok('a mishap stops the engine, announced once', !W.c.s.engine && W.events.filter((e) => e === 'engine-off').length === 1, W.events);
  }
}
done();
