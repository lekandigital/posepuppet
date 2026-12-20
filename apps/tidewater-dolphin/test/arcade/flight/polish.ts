// The Instructor's three changes of the follow-up of 2026-12-20 (src/arcade/flight/instructor.ts), without a screen.
//   npx tsx test/arcade/flight/polish.ts
// Each is flown both ways (as it was on 2026-12-09, and as it is), in every aircraft and both presets, so that what
// was wrong stays on the record beside what replaced it:
//   push   an ordinary dive is pushed into with the wings level; it used to be given up for a roll right round
//   turn   a turn is cut down to what her wing can give while holding her up, and only part of the pull is made
//          before she has rolled onto it; it used to balloon her nose-high and take her past the vertical
import { ok, done } from '../_t';
import { rig, airborne, aim, fly, DEG, type Rig } from './_fly';
import type { PresetId } from '../../../src/arcade/flight/modes';

const r1 = (x: number): number => Math.round(x * 10) / 10;
const start = (id: string, preset: PresetId, was: boolean): Rig => {
  const R = rig(id, preset); R.flyer.pushWide = !was; R.flyer.holdUp = !was;
  airborne(R, { height: 1200, fast: 2.4, throttle: 0.8 }); fly(R, 3);
  return R;
};

for (const id of ['m33', 's6b', 'mc72']) for (const preset of ['arcade', 'realistic'] as PresetId[]) {
  // ---- the ring drawn 45 degrees down in a fifth of a second (a hand's ordinary dive)
  const dive = (was: boolean) => {
    const R = start(id, preset, was), a = R.flyer.air, e0 = R.aimElev; let t = 0, bank = 0, gMin = 9, gMax = -9, arrive = -1, level = 0;
    fly(R, 9, (_r, dt) => { t += dt; aim(R, R.aimPsi, e0 - 45 * DEG * Math.min(1, t / 0.2)); bank = Math.max(bank, Math.abs(a.phi) / DEG); gMin = Math.min(gMin, a.n); gMax = Math.max(gMax, a.n); const err = R.flyer.inst.err / DEG; if (arrive < 0 && t > 0.2 && err < 2) arrive = t; if (err > 2.5 || Math.abs(a.phi) > 5 * DEG) level = t; });
    return { bankMax: r1(bank), g: [r1(gMin), r1(gMax)], onTheAimS: r1(arrive), settledS: r1(level) };
  };
  const dWas = dive(true), dNow = dive(false);
  ok(`${id} ${preset}: a 45 degree dive as it was: the push is given up and she rolls right over (past 150 degrees of bank) to pull`, dWas.bankMax > 150 && dWas.g[1] > 2, dWas);
  ok(`${id} ${preset}: the same dive now: pushed into with the wings within 5 degrees of level, inside 1.6 times her preset's push, on the aim no more than 1.3 s after the old way was (sooner, in the M.33) and settled over half a second sooner in every aircraft`,
    dNow.bankMax < 5 && dNow.g[0] >= R_push(preset) * 1.6 - 0.15 && dNow.g[1] < 1.6 && dNow.onTheAimS > 0 && dNow.onTheAimS < dWas.onTheAimS + 1.3 && dNow.settledS < dWas.settledS - 0.5, dNow);

  // ---- the ring moved 45 degrees along the horizon in a quarter of a second (a hard level turn)
  const turn = (was: boolean) => {
    const R = start(id, preset, was), a = R.flyer.air, p0 = R.aimPsi, th0 = a.theta, y0 = a.p.y; let t = 0, bank = 0, up = 0, climbed = 0, sank = 0, arrive = -1, gMax = 0;
    fly(R, 10, (_r, dt) => { t += dt; aim(R, p0 + 45 * DEG * Math.min(1, t / 0.25), 0); bank = Math.max(bank, Math.abs(a.phi) / DEG); up = Math.max(up, (a.theta - th0) / DEG); climbed = Math.max(climbed, a.p.y - y0); sank = Math.min(sank, a.p.y - y0); gMax = Math.max(gMax, a.n); if (arrive < 0 && t > 0.25 && R.flyer.inst.err / DEG < 2) arrive = t; });
    return { noseRoseDeg: r1(up), bankMax: r1(bank), climbedM: r1(climbed), sankM: r1(sank), gMax: r1(gMax), onTheAimS: r1(arrive), endBankDeg: r1(a.phi / DEG), endOffDeg: r1(R.flyer.inst.err / DEG) };
  };
  const tWas = turn(true), tNow = turn(false);
  ok(`${id} ${preset}: a level 45 degree turn as it was: her nose balloons over 10 degrees above the horizon and she rolls past the vertical`, tWas.noseRoseDeg > 10 && tWas.bankMax > 98, tWas);
  ok(`${id} ${preset}: the same turn now: her nose stays within 8 degrees of the horizon, she stops short of 92 degrees of bank, and arrives wings level on the aim within a second and a half of the old time (which it made by climbing: a quarter of the height now)`,
    tNow.noseRoseDeg < 8 && tNow.bankMax < 92 && tNow.bankMax > 70 && tNow.onTheAimS > 0 && tNow.onTheAimS < tWas.onTheAimS + 1.5 && Math.abs(tNow.endBankDeg) < 2 && tNow.endOffDeg < 1 && tNow.climbedM < Math.max(8, 0.3 * tWas.climbedM) && tNow.sankM > -25, tNow);
}
function R_push(preset: PresetId): number { return preset === 'arcade' ? -1.2 : -0.8; }

// ---- a climb she cannot sustain: the ring held far above what she can climb at, for a minute, at full power
//   climb   she is flown at the best climb there is with flying speed in hand; she used to hold her nose on the ring
//           until her wing gave out, and nod there for as long as the ring was left
import { aero } from '../../../src/arcade/craft/seaplane/FlightPhysics';
for (const id of ['m33', 's6b', 'mc72']) for (const preset of ['arcade', 'realistic'] as PresetId[]) {
  const hold = (was: boolean, up: number, throttle: number, height = 400) => {
    const R = rig(id, preset); R.flyer.keepSpeed = !was;
    airborne(R, { height, fast: 1.6, throttle }); fly(R, 3);
    const a = R.flyer.air, A = aero(R.sortie.a), e0 = R.aimElev; let t = 0, lo = 99, hi = -99, slowest = 9, vsSum = 0, n = 0, spun = false; const lims = new Set<string>();
    fly(R, 60, (_r, dt) => { t += dt; aim(R, R.aimPsi, e0 + up * DEG * Math.min(1, t / 0.5)); slowest = Math.min(slowest, a.V / A.stall); if (Math.abs(a.rRate) > 1.2) spun = true; if (t > 30) { lo = Math.min(lo, a.theta / DEG); hi = Math.max(hi, a.theta / DEG); vsSum += a.v.y; n++; if (R.flyer.inst.limiter) lims.add(R.flyer.inst.limiter); } });
    return { nodDeg: r1(hi - lo), slowestOverStall: Math.round(slowest * 100) / 100, pitchDeg: r1((hi + lo) / 2), climbMs: r1(vsSum / Math.max(n, 1)), limiter: [...lims].join('+'), spun };
  };
  const up = id === 'm33' ? 45 : 55;
  const was = hold(true, up, 1), now = hold(false, up, 1);
  ok(`${id} ${preset}: the ring held ${up} degrees up at full power, as it was: her speed falls under her stalling speed and she is left at her wing's limit`, was.slowestOverStall < 1.0 && /alpha/.test(was.limiter) && !was.spun, was);
  ok(`${id} ${preset}: the same now: she never comes within a tenth of her stalling speed, settles to a steady climb (her nose still within a degree and a half over the last half minute) and is still climbing`,
    now.slowestOverStall >= 1.1 && now.nodDeg < 1.5 && now.climbMs > 3 && now.limiter === 'speed' && !now.spun && now.nodDeg <= was.nodDeg + 0.2, now);
  // the throttle closed with the ring left high: a steady glide with speed in hand, not a mush at the stall
  // (from 1,500 m: a racer comes down 500 m in the minute, and the last of a glide begun lower is the alighting, not the glide)
  const gWas = hold(true, 40, 0, 1500), gNow = hold(false, 40, 0, 1500);
  ok(`${id} ${preset}: the throttle closed and the ring left 40 degrees up: she glides steadily with flying speed in hand (as it was, at her stalling speed)`,
    gNow.slowestOverStall >= 1.1 && gNow.nodDeg < 2 && gNow.climbMs < 0 && gWas.slowestOverStall < gNow.slowestOverStall - 0.08, { was: gWas, now: gNow });
  // a climb she CAN sustain is not touched at all
  const easy = (was2: boolean) => { const R = rig(id, preset); R.flyer.keepSpeed = !was2; airborne(R, { height: 400, fast: 1.8, throttle: 1 }); fly(R, 2); const e0 = R.aimElev; let t = 0; fly(R, 12, (_r, dt) => { t += dt; aim(R, R.aimPsi, e0 + 12 * DEG * Math.min(1, t / 0.5)); }); return { y: R.flyer.air.p.y, v: R.flyer.air.V, th: R.flyer.air.theta }; };
  const eA = easy(true), eB = easy(false);
  ok(`${id} ${preset}: a climb of 12 degrees that she can sustain is flown exactly as it was (the same height, speed and attitude to the last digit)`, eA.y === eB.y && eA.v === eB.v && eA.th === eB.th, { heightM: r1(eB.y) });
}
done();
