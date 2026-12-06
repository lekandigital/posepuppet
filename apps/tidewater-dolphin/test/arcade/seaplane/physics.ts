// The Schneider seaplanes' flight physics (src/arcade/craft/seaplane/FlightPhysics.ts) — 04 Seaplanes' area.
//   npx tsx test/arcade/seaplane/physics.ts
import { ok, done } from '../_t';

{
  const F = await import('../../../src/arcade/craft/seaplane/FlightPhysics');
  const env = { wind: { x: 0, z: 0 }, waterH: 0, groundH: -5, floatDrop: 1.3 };
  const report: Record<string, unknown> = {};
  for (const a of [F.M33, F.S6B, F.MC72]) {
    const P = F.performance(a);
    ok(`${a.name}: level top speed at full power is the documented ${a.record.topKmh} km/h (±3 %)`, Math.abs(P.topKmh / a.record.topKmh - 1) < 0.03, { topKmh: +P.topKmh.toFixed(0), stallKmh: +P.stallKmh.toFixed(0), 'kg/m2': +P.wingLoading.toFixed(0) });
    // take-off from rest, no wind: hold her straight with rudder, ease the stick back at flying speed
    const s = F.flightState(0, 0, 0);
    let t = 0, swingMax = 0, unstickT = -1, unstickD = 0, humpT = 0, peakR = 0;
    while (t < 120 && s.mode === 'water') {
      const yaw = Math.max(-1, Math.min(1, -s.chi * -6)); // right rudder against a swing to the left (χ rising)
      F.flightStep(a, s, { pitch: s.airspeed > 0.95 * F.aero(a).stall ? 0.7 : 0.2, roll: 0, yaw: Math.max(-1, Math.min(1, s.chi * 6)), throttle: 1 }, env, 1 / 120);
      void yaw;
      swingMax = Math.max(swingMax, Math.abs(s.chi));
      if (s.waterDrag > peakR) { peakR = s.waterDrag; humpT = t; }
      t += 1 / 120;
    }
    unstickT = t; unstickD = s.distance;
    ok(`${a.name}: gets off the water under her own power`, s.mode === 'air' && unstickT < 90, { seconds: +unstickT.toFixed(1), runM: Math.round(unstickD), unstickKmh: Math.round(s.airspeed * 3.6), humpAtS: +humpT.toFixed(1) });
    // climb out for 20 s at a steady speed, then level and accelerate
    let climbPeak = 0;
    for (let i = 0; i < 20 * 120; i++) { F.flightStep(a, s, { pitch: s.airspeed > 1.5 * F.aero(a).stall ? 0.25 : -0.05, roll: 0, yaw: 0, throttle: 1 }, env, 1 / 120); climbPeak = Math.max(climbPeak, s.vs); }
    ok(`${a.name}: climbs away`, s.y > 60 && climbPeak > 4, { altitudeAfter20s: Math.round(s.y), bestClimbMs: +climbPeak.toFixed(1) });
    // a 60-degree banked turn at speed holds about two g and comes round
    for (let i = 0; i < 25 * 120; i++) F.flightStep(a, s, { pitch: -Math.max(-1, Math.min(1, s.gamma * 6)), roll: 0, yaw: 0, throttle: 1 }, env, 1 / 120);
    const chi0 = s.chi, v0 = s.airspeed;
    let gMax = 0;
    for (let i = 0; i < 8 * 120; i++) { F.flightStep(a, s, { pitch: 0.55 - Math.max(-1, Math.min(1, s.gamma * 4)), roll: 60 / 70, yaw: 0, throttle: 1 }, env, 1 / 120); gMax = Math.max(gMax, s.loadFactor); }
    ok(`${a.name}: a right bank turns her right (heading χ decreases) and loads the wing`, s.chi < chi0 - 0.4 && gMax > 1.6 && gMax < 4.5, { turnedDeg: Math.round((chi0 - s.chi) * 180 / Math.PI), g: +gMax.toFixed(2), kmh: Math.round(v0 * 3.6) });
    report[a.id] = { stallKmh: Math.round(P.stallKmh), topKmh: Math.round(P.topKmh), takeoffS: +unstickT.toFixed(0), takeoffRunM: Math.round(unstickD), climbMs: +climbPeak.toFixed(0), swingDegUncorrected: 0 };
  }
  // torque: the S.6B swings on take-off if the rudder is left alone; the M.C.72 (contra-rotating) does not
  const swing = (a: typeof F.S6B): number => { const s = F.flightState(); for (let i = 0; i < 12 * 120 && s.mode === 'water'; i++) F.flightStep(a, s, { pitch: 0.2, roll: 0, yaw: 0, throttle: 1 }, env, 1 / 120); return s.chi * 180 / Math.PI; };
  const sw = { s6b: swing(F.S6B), mc72: swing(F.MC72), m33: swing(F.M33) };
  ok('with the rudder left alone the S.6B swings left by tens of degrees on the take-off run; the contra-rotating M.C.72 runs straight', sw.s6b > 25 && Math.abs(sw.mc72) < 1 && sw.m33 > 3 && sw.m33 < sw.s6b, Object.fromEntries(Object.entries(sw).map(([k, v]) => [k, Math.round(v)])));
  // stall: slow flight with the stick held back cannot hold height; the wing lets go
  {
    const a = F.S6B, s = F.flightState(); s.mode = 'air'; s.y = 600; s.v = 1.4 * F.aero(a).stall; s.engine = true; s.power = 0.035;
    let stalled = false, lost = 0;
    for (let i = 0; i < 25 * 120; i++) { F.flightStep(a, s, { pitch: 1, roll: 0, yaw: 0, throttle: 0 }, { ...env }, 1 / 120); stalled = stalled || s.stalled; lost = 600 - s.y; }
    ok('throttle closed and the stick held back: she stalls and sinks instead of floating', stalled && lost > 80, { lostM: Math.round(lost) });
  }
  // landing: a flat, slow, wings-level arrival is a touchdown; diving in is not
  {
    const a = F.M33, A = F.aero(a);
    const land = (gamma: number, v: number, phi = 0): string[] => { const s = F.flightState(); s.mode = 'air'; s.y = 4; s.v = v; s.gamma = gamma; s.phi = phi; s.engine = true; s.power = 0.035; for (let i = 0; i < 6 * 120 && s.mode === 'air' && !s.events.some((e) => e.startsWith('crash')); i++) F.flightStep(a, s, { pitch: 0.15, roll: phi / (70 * Math.PI / 180), yaw: 0, throttle: 0 }, env, 1 / 120); return s.events; };
    const good = land(-0.03, 1.2 * A.stall), dive = land(-0.5, 2.2 * A.stall), wingLow = land(-0.03, 1.2 * A.stall, 0.75);
    ok('a flat, slow, level arrival is a touchdown; a dive or a wing dug in is not', good.includes('touchdown') && dive.some((e) => e.startsWith('crash')) && wingLow.some((e) => e.startsWith('crash')), { good, dive, wingLow });
  }
  // wind: taking off into a 10 m/s wind is a shorter run than downwind
  {
    const run = (wz: number): number => { const s = F.flightState(); let t = 0; while (t < 150 && s.mode === 'water') { F.flightStep(F.M33, s, { pitch: s.airspeed > 0.95 * F.aero(F.M33).stall ? 0.7 : 0.2, roll: 0, yaw: Math.max(-1, Math.min(1, s.chi * 6)), throttle: 1 }, { ...env, wind: { x: 0, z: wz } }, 1 / 120); t += 1 / 120; } return s.distance; };
    const into = run(-10), down = run(10);
    ok('into a 10 m/s wind the take-off run is much shorter than downwind', into < 0.6 * down, { intoWindM: Math.round(into), downwindM: Math.round(down) });
  }
  // a whole flight on the flying aid, as a player at the keys would fly it: full power, ease back
  // near lift-off speed, climb, a turn back, power off, a descent, and let her settle on the water
  for (const a of [F.M33, F.S6B, F.MC72]) {
    const A = F.aero(a), s = F.flightState(0, 0, 0), c = { pitch: 0, roll: 0, yaw: 0, throttle: 0 }, stick = { x: 0, y: 0, lever: 0 };
    const seen: string[] = [];
    let phase = 'run', t = 0, top = 0, turned = 0, chi0 = 0, maxG = 0, minSpeedAir = 1e9;
    while (t < 420 && phase !== 'done') {
      const h = s.y - env.waterH;
      if (phase === 'run') { stick.lever = 1; stick.x = Math.max(-1, Math.min(1, s.chi * 6)); stick.y = s.airspeed > 0.9 * A.stall ? 0.8 : 0; if (s.mode === 'air') { phase = 'climb'; stick.x = 0; } }
      else if (phase === 'climb') { stick.y = 0.7; if (h > 120) { phase = 'turn'; chi0 = s.chi; } }
      else if (phase === 'turn') { stick.y = 0; stick.x = 1; turned = Math.abs(s.chi - chi0); if (turned > Math.PI) { phase = 'down'; stick.x = 0; } }
      else if (phase === 'down') { stick.lever = 0; stick.y = -0.5; if (s.mode === 'water') phase = 'stop'; }
      else if (phase === 'stop') { stick.lever = 0; stick.y = 0; if (s.v < 2) phase = 'done'; }
      F.assist(a, s, stick, h, c);
      F.flightStep(a, s, c, env, 1 / 120);
      for (const e of s.events.splice(0)) seen.push(e);
      if (seen.some((e) => e.startsWith('crash'))) break;
      if (s.mode === 'air') { top = Math.max(top, h); maxG = Math.max(maxG, s.loadFactor); minSpeedAir = Math.min(minSpeedAir, s.airspeed); }
      t += 1 / 120;
    }
    report[a.id + ':aided'] = `${Math.round(t)} s, top ${Math.round(top)} m, ${maxG.toFixed(1)} g, slowest ${Math.round(minSpeedAir * 3.6)} km/h, ${seen.join(' ')}`;
    ok(`${a.name}: on the flying aid, a whole flight from the water and back onto it (stick held forward all the way down)`, phase === 'done' && seen.includes('unstick') && seen[seen.length - 1] === 'touchdown' && !seen.some((e) => e.startsWith('crash')), seen.join(','));
    ok(`${a.name}: the aid stays inside the aircraft (g and stall margin)`, maxG < 3.2 && minSpeedAir > 0.98 * A.stall, `${maxG.toFixed(2)} g, ${(minSpeedAir / A.stall).toFixed(2)} of stall`);
  }
  // hands off after lift-off: she climbs clear of the waves, then holds level (the demo's levelling)
  {
    const a = F.M33, s = F.flightState(0, 0, 0), c = { pitch: 0, roll: 0, yaw: 0, throttle: 0 }, stick = { x: 0, y: 0, lever: 1 };
    let t = 0; const seen: string[] = [];
    while (t < 120) { const h = s.y - env.waterH; stick.y = s.mode === 'water' && s.airspeed > 0.9 * F.aero(a).stall ? 0.8 : 0; stick.x = s.mode === 'water' ? Math.max(-1, Math.min(1, s.chi * 6)) : 0; F.assist(a, s, stick, h, c); F.flightStep(a, s, c, env, 1 / 120); for (const e of s.events.splice(0)) seen.push(e); t += 1 / 120; }
    ok('hands off after lift-off: clear of the water, wings level, level flight', s.mode === 'air' && s.y - env.waterH > 4 && Math.abs(s.gamma) < 0.02 && Math.abs(s.phi) < 0.02 && seen.filter((e) => e !== 'starter' && e !== 'engine-on' && e !== 'unstick').length === 0, `${(s.y - env.waterH).toFixed(1)} m, gamma ${s.gamma.toFixed(3)}, ${seen.join(',')}`);
  }
  // slow after a long climb, stick hard over and held back (what a player at the keys does)
  for (const a of [F.M33, F.S6B]) {
    const A = F.aero(a), s = F.flightState(); s.mode = 'air'; s.y = 300; s.v = 1.15 * A.stall; s.engine = true; s.power = 1;
    const c = { pitch: 0, roll: 0, yaw: 0, throttle: 1 }, stick = { x: 1, y: 1, lever: 1 };
    let stalled = false, maxPhi = 0, minV = 1e9, turned = s.chi;
    for (let i = 0; i < 20 * 120; i++) { F.assist(a, s, stick, s.y, c); F.flightStep(a, s, c, { ...env }, 1 / 120); stalled = stalled || s.stalled; maxPhi = Math.max(maxPhi, Math.abs(s.phi)); minV = Math.min(minV, s.v); }
    turned = Math.abs(s.chi - turned);
    ok(`${a.name}: slow, stick hard over and held back: the aid banks only as far as the speed can carry, and she does not stall`, !stalled && minV > A.stall && turned > 0.5, `max bank ${(maxPhi * 57.3).toFixed(0)} deg, slowest ${(minV / A.stall).toFixed(2)} of stall, turned ${(turned * 57.3).toFixed(0)} deg, height ${s.y.toFixed(0)} m`);
  }
  console.log('     flight figures (computed):', JSON.stringify(report));
}

done();
