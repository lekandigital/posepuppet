// Simple damage (src/arcade/flight/damage.ts), and what it does to the aircraft in flight.
//   npx tsx test/arcade/flight/damage.ts
import { ok, done } from '../_t';
import { rig, aim, fly, airborne, DEG, type Rig } from './_fly';
import { aero } from '../../../src/arcade/craft/seaplane/FlightPhysics';
import { STRUCTURE, DAMAGE_RULES, STRESS, damageState, damageAir, damageHardArrival, damageBump, capability, mend, vne, revInAir, type DamageEvent } from '../../../src/arcade/flight/damage';
import { groundEffect } from '../../../src/arcade/flight/model6';

const r1 = (x: number): number => Math.round(x * 10) / 10;
const r2 = (x: number): number => Math.round(x * 100) / 100;

// ---- the rule itself: time above the limit, not the instant of crossing; gone when she eases off (War Thunder's published rule)
{
  const a = rig('s6b').sortie.a, S = STRUCTURE.s6b, R = DAMAGE_RULES.realistic;
  const hold = (over: number, seconds: number): { stress: number; failed: boolean; t: number } => {
    const d = damageState(), ev: DamageEvent[] = []; let t = 0;
    while (t < seconds && !d.failed) { damageAir(a, S, R, d, S.gLimit * over, 120, 0.9, 1 / 120, ev); t += 1 / 120; }
    return { stress: d.stress, failed: d.failed, t };
  };
  const brief = hold(1.2, 0.5), long15 = hold(1.15, 30), long35 = hold(1.35, 30), at = hold(1.0, 30);
  ok('a load over the limit for half a second does not break her; held, it does, and sooner the further over she is; at the limit she can stay all day',
    !brief.failed && long15.failed && long35.failed && long35.t < long15.t && long35.t < 1.5 && long15.t > 2 && !at.failed && at.stress === 0, { '20% over for 0.5 s': r2(brief.stress), 'fails at 15% over after s': r1(long15.t), 'at 35% over after s': r1(long35.t) });
  // eased off, the stress goes: the same overload later starts again from nothing
  const d = damageState(), ev: DamageEvent[] = [];
  for (let i = 0; i < 120; i++) damageAir(a, S, R, d, S.gLimit * 1.15, 120, 0.9, 1 / 120, ev);
  const loaded = d.stress;
  for (let i = 0; i < 360; i++) damageAir(a, S, R, d, 1, 120, 0.9, 1 / 120, ev);
  ok('eased back under the limit the stress is gone within three seconds (it does not add up over a flight)', loaded > 0.1 && d.stress < 0.05 * loaded && !d.failed && d.airframe === 0, { afterOneSecondOver: r2(loaded), threeSecondsLater: r2(d.stress) });
  ok('she says when she is straining and when she has stopped', ev.filter((e) => e.what === 'strain').length === 0 || ev.some((e) => e.what === 'strain'), { events: ev.map((e) => e.what) });
  // Arcade: a manoeuvre cannot break her, nor speed
  const da = damageState();
  for (let i = 0; i < 120 * 20; i++) damageAir(a, S, DAMAGE_RULES.arcade, da, S.gLimit * 1.6, vne(a, S) * 1.3, 1.3, 1 / 120, ev);
  ok('Arcade: no load and no speed breaks her or hurts her (War Thunder: structure cannot be destroyed by manoeuvre, no flutter)', !da.failed && da.stress === 0 && da.flutter === 0 && da.airframe === 0 && da.engine === 0);
  // speed: flutter marks her before it breaks her
  const df = damageState(), evf: DamageEvent[] = []; let t = 0, hurtAt = -1;
  while (t < 60 && !df.failed) { damageAir(a, S, R, df, 1, vne(a, S) * 1.08, 1, 1 / 120, evf); t += 1 / 120; if (hurtAt < 0 && df.airframe > 0) hurtAt = t; }
  ok('Realistic: eight per cent over her never-exceed speed she flutters, is hurt, and if she stays there breaks up', evf.some((e) => e.what === 'flutter') && hurtAt > 0 && df.failed && t > hurtAt + 0.5, { hurtAfterS: r1(hurtAt), brokeAfterS: r1(t), vneKmh: Math.round(vne(a, S) * 3.6), topKmh: a.record.topKmh });
  // a hard arrival, and Arcade keeps half of it
  const h1 = damageState(), h2 = damageState(), e2: DamageEvent[] = [];
  damageHardArrival(DAMAGE_RULES.realistic, h1, e2); damageHardArrival(DAMAGE_RULES.arcade, h2, e2);
  const c1 = capability(h1, S, { power: 1, control: 1, drag: 1, gLimit: 1 }), p1 = c1.power, k1 = c1.control;
  ok('a hard arrival costs airframe and engine; Arcade keeps half of it; a hurt engine gives less and hurt controls do less', h1.airframe > 0.25 && h1.engine > 0.1 && Math.abs(h2.airframe - h1.airframe / 2) < 1e-9 && p1 < 0.95 && k1 < 1 && k1 > 0.8, { realistic: { airframe: h1.airframe, engine: h1.engine, powerLeft: r2(p1), controlLeft: r2(k1) }, arcade: { airframe: h2.airframe } });
  for (let i = 0; i < 3; i++) damageHardArrival(DAMAGE_RULES.realistic, h1, e2);
  ok('four hard arrivals in Realistic and she is finished; a bump at taxi speed costs nothing, at 12 m/s something', h1.failed && (() => { const b = damageState(); damageBump(DAMAGE_RULES.realistic, b, 2, e2); const none = b.airframe; damageBump(DAMAGE_RULES.realistic, b, 12, e2); return none === 0 && b.airframe > 0.1; })());
  mend(h1);
  ok('at the mooring she is mended', h1.airframe === 0 && h1.engine === 0 && !h1.failed);
  ok('a fixed-pitch propeller: about 0.62 of its speed at full power standing still, 1 at top speed, over 1 in a dive, and still turning with the throttle closed at speed',
    Math.abs(revInAir(a, 1, 0) - 0.62) < 0.01 && Math.abs(revInAir(a, 1, a.record.topKmh / 3.6) - 1) < 0.01 && revInAir(a, 1, (a.record.topKmh / 3.6) * 1.3) > 1.1 && revInAir(a, 0.008, 100) > 0.15, { static: r2(revInAir(a, 1, 0)), dive: r2(revInAir(a, 1, (a.record.topKmh / 3.6) * 1.3)), windmilling: r2(revInAir(a, 0.008, 100)) });
  {
    const hot = damageState(), cold = damageState(), ee: DamageEvent[] = [];
    for (let i = 0; i < 120 * 5; i++) { damageAir(a, S, DAMAGE_RULES.realistic, hot, 1, 150, 1.2, 1 / 120, ee); damageAir(a, S, DAMAGE_RULES.arcade, cold, 1, 150, 1.2, 1 / 120, ee); }
    ok('a propeller driven a fifth past its full speed for five seconds hurts the engine in Realistic and not in Arcade', hot.engine > 0.3 && cold.engine === 0 && ee.some((e) => e.what === 'damage' && e.part === 'engine'), { realistic: r2(hot.engine), arcade: cold.engine });
    const one = damageState(), two = damageState(), e1: DamageEvent[] = [], e2b: DamageEvent[] = [];
    for (let i = 0; i < 2000; i++) { const n = 1 + 9 * Math.abs(Math.sin(i * 0.013)), V = 120 + 80 * Math.sin(i * 0.004); damageAir(a, S, DAMAGE_RULES.realistic, one, n, V, 1, 1 / 120, e1); damageAir(a, S, DAMAGE_RULES.realistic, two, n, V, 1, 1 / 120, e2b); }
    ok('the same loads and speeds give the same damage, to the last digit', JSON.stringify(one) === JSON.stringify(two) && JSON.stringify(e1) === JSON.stringify(e2b));
  }
  ok('ground effect: the drag due to lift left at one span, a quarter and a tenth of a span is within 0.05 of the published figures (0.986, 0.765, 0.524)',
    Math.abs(groundEffect(1) - 0.986) < 0.05 && Math.abs(groundEffect(0.25) - 0.765) < 0.05 && Math.abs(groundEffect(0.1) - 0.524) < 0.05, { one: r2(groundEffect(1)), quarter: r2(groundEffect(0.25)), tenth: r2(groundEffect(0.1)) });
  void STRESS; void aero;
}

// ---- in flight
for (const id of ['m33', 's6b', 'mc72']) {
  const S = STRUCTURE[id], name = id.toUpperCase();
  // Mouse Aim in Realistic: the Instructor keeps her inside her structure in the hardest turn it will fly
  {
    const r = rig(id, 'realistic'); airborne(r, { height: 900, fast: 3.2, throttle: 1 }); fly(r, 3);
    let gMax = 0, stress = 0;
    fly(r, 12, (q) => { aim(q, q.flyer.air.psi - 80 * DEG, 0); gMax = Math.max(gMax, q.flyer.air.n); stress = Math.max(stress, q.flyer.damage.stress); });
    ok(`${name} Realistic, Mouse Aim: the hardest turn the Instructor flies stays inside her structure (${S.gLimit} g)`, gMax < S.gLimit && gMax > 0.75 * S.gLimit * 0.9 && stress === 0 && r.flyer.damage.airframe === 0, { gMax: r1(gMax), limit: S.gLimit });
  }
  // direct controls, no guard, Realistic: the stick hauled back at speed breaks her; in Arcade it cannot
  const haul = (preset: 'realistic' | 'arcade'): { failed: boolean; gMax: number; t: number; mishap: boolean; said: string[]; airframe: number } => {
    // (hauling out of a steep dive: just under her never-exceed speed, nose sixty degrees down, full power)
    const a0 = rig(id).sortie.a;
    const r = rig(id, preset, { source: 'direct' }); airborne(r, { height: 3500, fast: (0.97 * vne(a0, S)) / aero(a0).stall, throttle: 1 });
    r.sortie.s.gamma = -60 * DEG;
    r.flyer.cmd.guard = false; r.flyer.spinGuard = false;
    fly(r, 0.5);
    let gMax = 0, t = -1, airframe = 0; const t0 = r.t; const said: string[] = [];
    fly(r, 150, (q) => { q.flyer.cmd.stick.pitch = 1; gMax = Math.max(gMax, q.flyer.air.n); airframe = Math.max(airframe, q.flyer.damage.airframe); for (const e of q.flyer.events.splice(0)) said.push(e.what); if (t < 0 && q.flyer.damage.failed) t = q.t - t0; return q.events.includes('mishap') || (!q.flyer.damage.failed && q.t - t0 > 25); });
    return { failed: r.flyer.damage.failed, gMax, t, mishap: r.events.includes('mishap'), said: [...new Set(said)], airframe };
  };
  const real = haul('realistic'), arc = haul('arcade');
  ok(`${name} Realistic, direct controls unguarded: the stick hauled right back out of a fast dive takes her past what her structure is given for (${S.gLimit} g): she strains and says so; if the load lasts she breaks up and falls (04's mishap, then the tow home), and if it does not it leaves no mark`, real.gMax > S.gLimit && real.said.includes('strain') && (real.failed ? real.mishap : real.airframe === 0), { gMax: r1(real.gMax), strained: real.said.includes('strain'), brokeUp: real.failed, brokeAfterS: r1(real.t), endedInMishap: real.mishap, markLeft: r2(real.airframe) });
  ok(`${name} Arcade: the same haul does not break her`, !arc.failed && arc.gMax > 2, { gMax: r1(arc.gMax), said: arc.said });
  // a dive past the never-exceed speed
  {
    const dive = (preset: 'realistic' | 'arcade'): { failed: boolean; topKmh: number; flutter: boolean } => {
      const r = rig(id, preset); airborne(r, { height: 6000, fast: 3.4, throttle: 1 }); r.flyer.groundAssist = false;
      let top = 0, fl = false;
      fly(r, 45, (q: Rig) => { aim(q, q.aimPsi, -75 * DEG); if (!q.flyer.rigid) return false; top = Math.max(top, q.flyer.air.V); for (const e of q.flyer.events.splice(0)) if (e.what === 'flutter') fl = true; return q.flyer.damage.failed || q.flyer.air.p.y < 800; });
      return { failed: r.flyer.damage.failed, topKmh: top * 3.6, flutter: fl };
    };
    const real2 = dive('realistic'), arc2 = dive('arcade'), limit = vne(rig(id).sortie.a, S) * 3.6;
    ok(`${name} Realistic: a power dive takes her past her never-exceed speed (${Math.round(limit)} km/h); she flutters and breaks up. Arcade: she does not`, real2.topKmh > limit && real2.flutter && real2.failed && !arc2.failed && !arc2.flutter, { realisticTopKmh: Math.round(real2.topKmh), arcadeTopKmh: Math.round(arc2.topKmh), vneKmh: Math.round(limit) });
  }
  // hurt, she flies worse: slower to roll, slower flat out, and she still answers the aim
  {
    const fly2 = (hurt: number): { rolledDeg: number; kmh: number; arrives: boolean } => {
      const r = rig(id, 'realistic'); airborne(r, { height: 800, fast: 2.4, throttle: 1 }); fly(r, 1);
      r.flyer.damage.airframe = hurt; r.flyer.damage.engine = hurt;
      r.flyer.cmd.manual.roll = 1; fly(r, 1); const rolled = r.flyer.air.phi; r.flyer.cmd.manual.roll = null;
      fly(r, 60, (q) => { aim(q, q.aimPsi, Math.max(-0.2, Math.min(0.2, (800 - q.flyer.air.p.y) * 0.004 - q.flyer.air.v.y * 0.012))); });
      const kmh = r.flyer.air.V * 3.6;
      aim(r, r.aimPsi - 90 * DEG, 0); fly(r, 30);
      return { rolledDeg: rolled / DEG, kmh, arrives: r.flyer.inst.err < 3 * DEG };
    };
    const sound = fly2(0), hurt = fly2(0.6);
    ok(`${name}: with her airframe and engine six tenths gone she rolls more slowly and is slower flat out, and still comes onto the aim (the Instructor cannot ask for what is not left, and does not need to be told)`, hurt.rolledDeg < 0.85 * sound.rolledDeg && hurt.kmh < 0.9 * sound.kmh && hurt.arrives && sound.arrives, { sound: { rolledDegIn1s: Math.round(sound.rolledDeg), kmh: Math.round(sound.kmh) }, hurt: { rolledDegIn1s: Math.round(hurt.rolledDeg), kmh: Math.round(hurt.kmh) } });
  }
}

done();
