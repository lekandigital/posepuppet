// H16: a flying animal's posture changes the air's resistance, within its species' own model. The glider (the
// Pteranodon) with its wings spread against its wings swept back by the player (Q, or arms down at the sides): the
// same animal at the SAME airspeed meets a different drag, because the wing it is holding is a different wing (span 6.0
// to 3.6 m, area 2.85 to 1.88 m²: pteranodon/species.ts `fold`; core/flight.ts wingOf). Nothing else is in it: no speed
// is given for a posture, lift still only carries its weight, and nothing asks for a crouch.
//   npx tsx test/arcade/bird/posture.ts
import { ok, done } from '../_t';
import { flightStep, trimOf, wingOf } from '../../../src/arcade/craft/bird/core/flight';
import { G0, RHO, newFlight, noIntent, seeded, stillAir, type Intent } from '../../../src/arcade/craft/bird/core/types';
import { PTERANODON as sp } from '../../../src/arcade/craft/bird/pteranodon/species';
import { r2 } from './_fly';

const W = sp.massKg * G0;
/** drag in steady flight at airspeed V carrying its weight, with the wing held `open` (1 spread, 0 swept): the core's own terms */
function dragAt(open: number, V: number) {
  const w = wingOf(sp, open, 0), q = 0.5 * RHO * V * V, cl = W / (q * w.area), cd = w.cdProfile + w.ki * cl * cl;
  return { D: q * (w.area * cd + sp.aero.bodyDragM2), cl, ki: w.ki, stalled: cl > w.clMax };
}
/** flown on the core from the same start (300 m, its trimmed glide) into a headwind, with one thing asked throughout */
function flown(ask: Partial<Intent>, head: number, seconds = 40) {
  const tr = trimOf(sp, wingOf(sp, 1, 0)), s = newFlight(0, 300, 0, 0); s.vz = tr.v * Math.cos(tr.gamma); s.vy = tr.v * Math.sin(tr.gamma); s.theta = tr.theta;
  const rand = seeded(7), air = stillAir(); air.z = -head;
  for (let i = 0; i < seconds * 60; i++) flightStep(sp, s, { ...noIntent(), ...ask }, air, 1 / 60, rand);
  return { airspeed: s.airspeed, sink: -s.vy, perMetre: s.z / (300 - s.y), lift: s.lift, drag: s.drag, open: s.open };
}
const SWEPT: Partial<Intent> = { fold: true, spread: 0 };

// ---- the two wings
{
  const a = wingOf(sp, 1, 0), b = wingOf(sp, 0, 0);
  ok('swept back, its wing is three fifths of the span and two thirds of the area: nearly half the aspect ratio, so nearly twice the induced drag factor; the section and the body are the same', Math.abs(b.span / a.span - 0.6) < 1e-9 && Math.abs(b.area / a.area - 0.66) < 1e-9 && b.cdProfile === a.cdProfile && Math.abs(b.ki / a.ki - 1.833) < 0.01, { span: [a.span, r2(b.span)], area: [a.area, r2(b.area)], inducedFactor: [r2(a.ki * 1000) / 1000, r2(b.ki * 1000) / 1000], profile: a.cdProfile, bodyDragM2: sp.aero.bodyDragM2 });
}
// ---- the same airspeed, the two postures
{
  const at = (V: number) => dragAt(0, V).D / dragAt(1, V).D;
  ok('at the SAME airspeed the posture changes the drag: at its 12 m/s glide the swept wing drags four tenths more (the short wing works harder for the same lift)', at(12) > 1.35 && at(12) < 1.47, { spreadN: r2(dragAt(1, 12).D), sweptN: r2(dragAt(0, 12).D), ratio: r2(at(12)) });
  ok('  at 16 m/s the two are the same; faster, the swept wing drags LESS: a tenth less at 18, a sixth at 20, a quarter at 28 (less wing in the wind)', Math.abs(at(16) - 1) < 0.02 && at(18) < 0.93 && at(20) < 0.86 && at(28) < 0.77 && at(28) > 0.7, [16, 18, 20, 24, 28].map((V) => `${V} m/s: ${r2(at(V))}`));
  ok('  and the swept wing cannot fly as slowly: it stalls at 12 m/s where the spread wing stalls under 10', dragAt(0, 11.5).stalled && !dragAt(1, 10).stalled && !dragAt(0, 12.5).stalled);
}
// ---- flown: matched start, matched wind
{
  const s0 = flown({}, 0), q0 = flown(SWEPT, 0);
  ok('flown from the same start in still air: swept, it settles nearly three metres a second faster and sinks two thirds faster (14.7 m/s sinking 1.7 against 12.0 sinking 1.0); its best glide is the spread wing\'s', q0.airspeed > s0.airspeed + 2.4 && q0.sink > 1.5 * s0.sink && s0.perMetre > q0.perMetre + 2.5 && q0.open < 0.02, { spread: `${r2(s0.airspeed)} m/s sinking ${r2(s0.sink)}, ${r2(s0.perMetre)} m per metre`, swept: `${r2(q0.airspeed)} m/s sinking ${r2(q0.sink)}, ${r2(q0.perMetre)} m per metre` });
  ok('  no speed is given for the posture: in both the lift is its weight and nothing more (259 N), and the drag is the wing\'s own at that speed', Math.abs(s0.lift - W) < 0.02 * W && Math.abs(q0.lift - W) < 0.02 * W && Math.abs(q0.drag - dragAt(0, q0.airspeed).D) < 0.6 && Math.abs(s0.drag - dragAt(1, s0.airspeed).D) < 0.6, { weightN: r2(W), liftSpread: r2(s0.lift), liftSwept: r2(q0.lift), dragSwept: r2(q0.drag), byTheWingAtThatSpeed: r2(dragAt(0, q0.airspeed).D) });
  const s7 = flown({}, 7), q7 = flown(SWEPT, 7), s10 = flown({}, 10), q10 = flown(SWEPT, 10);
  ok('against the bay\'s ordinary 7 m/s breeze the spread wing still goes further for the height it spends (6.3 m against 5.1 for each metre lost)', s7.perMetre > q7.perMetre + 1, { spread: r2(s7.perMetre), swept: r2(q7.perMetre) });
  ok('  against a 10 m/s wind the swept wing does (3.6 against 3.5): that is what drawing the wings in is for, and all it is for', q10.perMetre > s10.perMetre && q10.perMetre < s10.perMetre + 0.3, { spread: r2(s10.perMetre), swept: r2(q10.perMetre) });
  const d = flown({ pitch: -1 }, 0), dq = flown({ ...SWEPT, pitch: -1 }, 0);
  ok('  nose right down as well, swept it is six metres a second faster than spread (29.7 against 24.1): a stoop', dq.airspeed > d.airspeed + 5, { spread: r2(d.airspeed), swept: r2(dq.airspeed) });
}

done();
