// The air as the butterfly meets it near the ground (src/arcade/craft/bird/butterfly/nearAir.ts), the wind shadow of
// the lighthouse (butterfly/lighthouse.ts) and a touch of rising ground (butterfly/Butterfly.ts touchGround): the
// monarch's own reading of the shared air, which no other animal reads. Pure numbers, on made-up ground and on the
// island's own at the lighthouse.
//   npx tsx test/arcade/bird/nearair.ts
import { ok, done } from '../_t';
import { Air, windProfile } from '../../../src/arcade/craft/bird/core/air';
import { newFlight, stillAir } from '../../../src/arcade/craft/bird/core/types';
import { MONARCH } from '../../../src/arcade/craft/bird/butterfly/species';
import { bankLee, nearGround, PLUME_WHOLE_M } from '../../../src/arcade/craft/bird/butterfly/nearAir';
import { axisOf, insideTower, towerShadow, type Placed } from '../../../src/arcade/craft/bird/butterfly/lighthouse';
import { touchGround } from '../../../src/arcade/craft/bird/butterfly/Butterfly';
import { r3 } from './_fly';

const r2 = (x: number) => Math.round(x * 100) / 100;
const WIND = { x: 7, z: 0 };

// ---------------------------------------------------------------- the rise of the air over a slope
// a long ramp rising toward +x at three in ten, the wind blowing up it
const ramp = (x: number) => 10 + 0.3 * x;
const rampG = (x: number, _z: number) => ramp(x);
const shared = (g: (x: number, z: number) => number, sun = 0, thermals: never[] = []) => new Air({ ground: g, wind: () => WIND, sun: () => sun, thermals }, { gustScaleM: MONARCH.gustScaleM, slopeScaleM: MONARCH.slopeScaleM, seed: 3 });
{
  const air = shared(rampG), rows: { agl: number; was: number; now: number; here: number }[] = [];
  for (const agl of [0.3, 1, 2, 5, 10, 30]) {
    const a = stillAir(); air.sample(0, ramp(0) + agl, 0, 0, a);
    const was = a.ridge, y0 = a.y, x0 = a.x, z0 = a.z, gust0 = a.gust, sh0 = a.shelter;
    nearGround(a, rampG, 0, ramp(0) + agl, 0, WIND, MONARCH.slopeScaleM);
    rows.push({ agl, was: r2(was), now: r2(a.ridge), here: r2(windProfile(agl, true)) });
    if (agl === 1) {
      ok('the sample\'s rising air is changed by exactly what the slope\'s rise changed by, and nothing else of it is touched (the wind, the gust, the shelter)', Math.abs(a.y - y0 - (a.ridge - was)) < 1e-9 && a.x === x0 && a.z === z0 && a.gust === gust0 && a.shelter === sh0, { upWas: r2(y0), upNow: r2(a.y) });
    }
  }
  ok('the shared air lifts a flier over a slope by the WHOLE breeze times the slope from a metre up (7 m/s up three in ten: 2.1 m/s; it fades only over tens of metres)', rows.every((r) => r.was > 1.2 && r.was < 2.2) && rows[1].was > 2, rows.map((r) => [r.agl, r.was]));
  ok('the butterfly meets the air\'s OWN speed there times the slope: a third of a metre up it rises under 1.1 m/s, at ten metres as the shared air has it', rows[0].now < 1.1 && rows[0].now > 0.4 && Math.abs(rows[4].now - rows[4].was) < 0.25 && rows.slice(1, 5).every((r, i) => r.now >= rows[i].now), rows.map((r) => [r.agl, r.now]));
  ok('  which is the breeze there (its fall toward the ground) times the slope', rows.slice(0, 5).every((r) => Math.abs(r.now - 7 * 0.3 * r.here * Math.exp(-r.agl / 70)) < 0.06), rows.map((r) => [r.agl, r.now, r2(7 * 0.3 * r.here)]));
  // down the far side the air sinks less than it rose
  const down = (x: number, _z: number) => 10 - 0.3 * x;
  const a = stillAir(); shared(down).sample(0, 12, 0, 0, a); nearGround(a, down, 0, 12, 0, WIND, MONARCH.slopeScaleM);
  ok('down a lee slope the air sinks, and less than it rose (four tenths of it, of air that the slope itself partly shelters)', a.ridge < -0.05 && a.ridge > -0.75, r2(a.ridge));
  // from higher up only ground of a size to match is felt: a two-metre hummock does not move the air ten metres over it
  const hummock = (x: number, _z: number) => 5 + 2 * Math.exp(-(x * x) / 4);
  const b = stillAir(); shared(hummock).sample(-1.2, 15, 0, 0, b); const sharedUp = b.ridge;
  nearGround(b, hummock, -1.2, 15, 0, WIND, MONARCH.slopeScaleM);
  const c = stillAir(); shared(hummock).sample(-1.2, hummock(-1.2, 0) + 0.4, 0, 0, c); nearGround(c, hummock, -1.2, hummock(-1.2, 0) + 0.4, 0, WIND, MONARCH.slopeScaleM);
  ok('a hummock two metres high does not move the air ten metres above it (the shared air: several m/s up there), and does lift what flies up its side', Math.abs(b.ridge) < 0.35 && sharedUp > 1.5 && c.ridge > 0.3, { tenMetresOver: r2(b.ridge), sharedAirThere: r2(sharedUp), upItsSide: r2(c.ridge) });
  // sheltered air does not rise up a slope it is not moving up
  const d = stillAir(); shared(rampG).sample(0, ramp(0) + 1, 0, 0, d); d.shelter = 0.8; nearGround(d, rampG, 0, ramp(0) + 1, 0, WIND, MONARCH.slopeScaleM);
  ok('air kept off by something upwind does not rise up the slope either (four fifths sheltered: a fifth of the rise)', Math.abs(d.ridge - 0.2 * rows[1].now) < 0.03, r2(d.ridge));
}

// ---------------------------------------------------------------- rising air off warm ground
{
  const flat = () => 20;
  const th = [{ id: 0, x: 0, z: 0, radius: 110, strength: 3.7, top: 500 }] as never[];
  const air = shared(flat, 1, th), rows: number[][] = [];
  for (const agl of [0.5, 2, 5, 10, 20, 40]) {
    const a = stillAir(); air.sample(5, 20 + agl, 5, 0, a);
    const was = a.thermal; nearGround(a, flat, 5, 20 + agl, 5, WIND, MONARCH.slopeScaleM);
    rows.push([agl, r2(was), r2(a.thermal)]);
  }
  ok('under a high sun the shared air rises as fast two metres over the ground as twenty (a soaring animal\'s air)', rows[1][1] > 0.5 && rows[1][1] > 0.5 * rows[4][1], rows.map((r) => [r[0], r[1]]));
  ok(`for the butterfly it gathers with height: hardly begun at half a metre, half at five, whole from ${PLUME_WHOLE_M} m`, rows[0][2] < 0.2 * Math.max(rows[0][1], 1e-6) + 1e-9 && Math.abs(rows[2][2] - 0.5 * rows[2][1]) < 0.02 && rows[4][2] === rows[4][1] && rows[5][2] === rows[5][1], rows);
  ok('  never more than the shared air has, at any height', rows.every((r) => r[2] <= r[1] + 1e-9));
}

// ---------------------------------------------------------------- the lee of a bank
{
  const flat = () => 5;
  // a bank: ground six metres higher from x = −8 westward; the wind from the west (toward +x): upwind is −x
  const bank = (x: number, _z: number) => (x < -8 ? 11 : x < -4 ? 11 - 1.5 * (x + 8) : 5);
  ok('over level ground nothing to speak of is kept off (under 3 % at any height: the ground itself is the wind profile\'s business)', [0.02, 0.1, 0.5, 2, 10].every((h) => bankLee(flat, 0, 5 + h, 0, -1, 0) < 0.03), [0.02, 0.1, 0.5, 2].map((h) => r3(bankLee(flat, 0, 5 + h, 0, -1, 0))));
  const low = bankLee(bank, 0, 5.6, 0, -1, 0), high = bankLee(bank, 0, 12, 0, -1, 0), far = bankLee(bank, 40, 5.6, 0, -1, 0), upwind = bankLee(bank, 0, 5.6, 0, 1, 0);
  ok('low behind a bank that stands above it within 24 m upwind: three quarters of the wind kept off, and never more', low > 0.7 && low <= 0.75, r2(low));
  ok('above the bank\'s top, far downwind of it, or with the bank downwind: nothing', high === 0 && far < 0.01 && upwind < 0.01, { above: high, far: r3(far), bankDownwind: r3(upwind) });
  const mid = [8, 9.5, 10.5, 11.2].map((y) => r2(bankLee(bank, 0, y, 0, -1, 0)));
  ok('  and it comes on smoothly as the flier comes down behind it', mid.every((v, i) => i === 0 || v < mid[i - 1]) && mid[0] <= 0.75 && mid[3] < 0.05, mid);
  ok('the sea is level: a bank that is under water keeps nothing off', bankLee((x) => (x < -5 ? -1 : -6), 0, 0.3, 0, -1, 0) < 0.03);
}

// ---------------------------------------------------------------- the lighthouse's wind shadow
{
  const L: Placed = { x: 226, y: 20.855, z: 136, yaw: 0.6116, s: 1 } as Placed, AX = axisOf(L);
  const W = Math.hypot(6.34, 2.96), wx = 6.34 / W, wz = 2.96 / W;
  const at = (along: number, across: number, y: number) => towerShadow(L, AX.x + wx * along - wz * across, y, AX.z + wz * along + wx * across, wx, wz);
  const mid = 28; // seven metres up the tower
  const behind = [4.5, 6, 8, 12, 20, 40].map((d) => r2(at(d, 0, mid)));
  ok('close behind the tower most of the breeze is kept off, and the shadow fades down the wind: half gone by twenty metres, little left at forty', behind[0] > 0.7 && behind[0] <= 0.93 && behind[4] < 0.5 && behind[5] < 0.3 && behind.every((v, i) => i === 0 || v <= behind[i - 1] + 1e-9), behind);
  ok('beside the tower and upwind of it there is none (the wind is not slowed out to the sides; its speeding round the flanks is not modelled)', at(0, 8, mid) < 0.05 && at(6, 9, mid) < 0.05 && at(-12, 0, mid) < 0.08, { beside: r3(at(0, 8, mid)), besideBehind: r3(at(6, 9, mid)), upwind: r3(at(-12, 0, mid)) });
  ok('hard against the windward wall the air is stopped by the wall (it does not blow through)', at(-4.2, 0, mid) > 0.3, r2(at(-4.2, 0, mid)));
  ok('above the lantern there is no shadow, and just under its top it is weaker than lower down (the wake is fed from above)', at(5, 0, L.y + 21) === 0 && at(4.6, 0, L.y + 18.2) < 0.75 * at(4.6, 0, L.y + 5), { over: at(5, 0, L.y + 21), underTheTop: r2(at(4.6, 0, L.y + 18.2)), lowDown: r2(at(4.6, 0, L.y + 5)) });
  ok('the shadow turns with the wind: with the breeze from the other side it lies on the other side', towerShadow(L, AX.x + wx * 14, mid, AX.z + wz * 14, -wx, -wz) < 0.08 && towerShadow(L, AX.x - wx * 6, mid, AX.z - wz * 6, -wx, -wz) > 0.5);
  let most = 0; for (let a = -20; a <= 40; a += 0.5) for (let c = -12; c <= 12; c += 0.5) for (const y of [22, 26, 30, 34]) most = Math.max(most, at(a, c, y));
  ok('it never keeps off all of the wind (at most 95 %, tower and house together)', most <= 0.995 && most > 0.8, r3(most));
  ok('the place on the rail in the tower\'s lee is in its shadow (most of the breeze kept off); the places on its flanks have most of the breeze', at(2.9, 0, 35.02) > 0.7 && at(0, 2.9, 35.02) < 0.45 && at(0, -2.9, 35.02) < 0.45, { lee: r2(at(2.9, 0, 35.02)), flanks: [r2(at(0, 2.9, 35.02)), r2(at(0, -2.9, 35.02))], facingTheWind: r2(at(-2.9, 0, 35.02)) });
  void insideTower;
}

// ---------------------------------------------------------------- a touch of the ground
{
  const flat = () => 3, foot = 0.012;
  const s = newFlight(0, 3.01, 0, 0); s.vx = 0.4; s.vz = 4; s.vy = -1.2;
  touchGround(s, flat, foot);
  ok('on level ground a touch is what it always was: back on the surface, its speed along the ground kept, off again at a third of a metre a second', Math.abs(s.y - (3 + foot + 0.006)) < 1e-9 && s.vy === 0.35 && s.vx === 0.4 && s.vz === 4, { y: r3(s.y), vy: s.vy });
  // a bank rising at one in one toward +z, flown straight at, climbing less steeply than it rises
  const bank = (_x: number, z: number) => 3 + Math.max(z, 0);
  const b = newFlight(0, bank(0, 2) - 0.05, 2, 0); b.vz = 4; b.vy = 1;
  touchGround(b, bank, foot);
  const into = b.vz * -Math.SQRT1_2 + b.vy * Math.SQRT1_2; // its speed along the bank's normal (which leans back from +z)
  ok('rising ground flown INTO (climbing, but less steeply than the bank): it is put on the surface, what it had toward the bank is gone, and it goes on along it', Math.abs(b.y - (bank(0, 2) + foot + 0.006)) < 1e-9 && into > -1e-9 && b.vz > 0 && b.vz < 4 && b.vy > 0.35, { vz: r2(b.vz), vy: r2(b.vy), towardTheBank: r3(into) });
  // flown on from there for a second with nothing but that rule, it never gets under the ground
  let under = 0; const c = newFlight(0, 3.4, -1, 0); c.vz = 4.5; c.vy = 0.6;
  for (let i = 0; i < 60; i++) { c.z += c.vz / 60; c.y += c.vy / 60; const h = c.y - bank(c.x, c.z); if (h <= foot + 0.004 && (c.vy <= 0.05 || h < 0)) touchGround(c, bank, foot); under = Math.max(under, bank(c.x, c.z) - c.y); }
  ok('  frame after frame it follows the bank up and is never inside it', under <= 0 && c.y > 4, { deepest: r3(under), endsAt: r2(c.y) });
}

done();
