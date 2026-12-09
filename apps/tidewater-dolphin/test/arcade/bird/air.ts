// The shared air (src/arcade/craft/bird/core/air.ts): the wind's profile, slope lift, thermals, gusts, shelter.
//   npx tsx test/arcade/bird/air.ts
import { ok, done } from '../_t';
import { Air, findThermals, thermalAt, windProfile, type AirWorld, type Thermal } from '../../../src/arcade/craft/bird/core/air';
import { stillAir } from '../../../src/arcade/craft/bird/core/types';
import { Plants } from '../../../src/arcade/craft/bird/butterfly/plants';
import { r2 } from './_fly';

// a hill: a ridge running along x, rising to 60 m at z = 0, the sea beyond z = 150
const hill = (_x: number, z: number): number => (z > 150 ? -5 : Math.max(0, 60 * Math.exp(-(z * z) / (2 * 60 * 60))));
const world = (over: Partial<AirWorld> = {}): AirWorld => ({ ground: hill, wind: () => ({ x: 0, z: -7 }), sun: () => 1, thermals: [], ...over });
const out = stillAir();

// ---- the wind slackens toward the ground
ok('the wind at 10 m is the wind; at 1 m over grass about half of it; at 10 cm a fifth', Math.abs(windProfile(10, true) - 1) < 1e-9 && windProfile(1, true) > 0.5 && windProfile(1, true) < 0.62 && windProfile(0.1, true) > 0.15 && windProfile(0.1, true) < 0.25, { '1m': r2(windProfile(1, true)), '10cm': r2(windProfile(0.1, true)) });
ok('over the sea it keeps more of its strength low down', windProfile(1, false) > windProfile(1, true) + 0.1, r2(windProfile(1, false)));

// ---- slope lift: up on the windward side, down in the lee, fading with height
{
  const air = new Air(world(), { gustScaleM: 55, slopeScaleM: 24, seed: 1, realism: 0 }); // (realism 0: no gusts in the way)
  air.realism = 0;
  const up = air.sample(0, hill(0, 60) + 15, 60, 0, { ...out }).ridge;      // the wind blows toward −z: z = +60 is the windward face
  const lee = air.sample(0, hill(0, -60) + 15, -60, 0, { ...out }).ridge;
  const high = air.sample(0, hill(0, 60) + 150, 60, 0, { ...out }).ridge;
  const flat = air.sample(0, 15, 400, 0, { ...out }).ridge;
  ok('the wind meeting the slope rises: 2 to 5 m/s on a 7 m/s wind', up > 2 && up < 5, r2(up));
  ok('in the lee it sinks, less than it rose to windward (the flow leaves the slope, and the wind there is slack)', lee < -0.3 && lee > -0.6 * up, r2(lee));
  ok('150 m above the slope most of it is gone', high < 0.2 * up && high > 0, r2(high));
  ok('over the open sea there is none', Math.abs(flat) < 1e-6, flat);
}

// ---- thermals
{
  const th: Thermal = { id: 0, x: 0, z: 300, radius: 70, strength: 3, top: 500 };
  const o = { up: 0, core: 0 }, calm = { x: 0, z: 0 };
  const at = (x: number, y: number, sun = 1, wind = calm) => { thermalAt(th, x, y, 300, 0, wind, sun, o); return o.up; };
  ok('in the core, a quarter of the way up, it rises at about its strength', at(0, 115) > 2.6 && at(0, 115) < 3.1, r2(at(0, 115)));
  ok('weaker near the ground and near its top; nothing above it', at(0, 4) < 0.5 * at(0, 115) && at(0, 420) < 0.5 * at(0, 115) && at(0, 520) === 0, { low: r2(at(0, 4)), high: r2(at(0, 420)) });
  ok('a ring of sinking air round it', at(100, 115) < -0.05, r2(at(100, 115)));
  ok('nothing far from it', at(400, 115) === 0);
  ok('a low sun makes a weaker thermal (the afternoon\'s still carries); night none', at(0, 115, 0.5) > 0.7 * at(0, 115) && at(0, 115, 0.1) < 0.45 * at(0, 115) && at(0, 115, 0) === 0, { half: r2(at(0, 115, 0.5)), low: r2(at(0, 115, 0.1)) });
  // in a wind it slants: at height h it lies h × wind ÷ (0.8 × its rate of rise) × 0.9 downwind
  const slant = (h: number) => { let best = -1, bx = 0; for (let x = 0; x <= 2000; x += 5) { thermalAt(th, x, h, 300, 0, { x: 6, z: 0 }, 1, o); if (o.up > best) { best = o.up; bx = x; } } return bx; };
  ok('in a 6 m/s wind its core at 100 m up lies about 225 m downwind, and at 200 m about 450 m', Math.abs(slant(100) - 225) < 20 && Math.abs(slant(200) - 450) < 30, { at100: slant(100), at200: slant(200) });
  ok('and directly over the warm ground at 200 m there is nothing of it', (() => { thermalAt(th, 0, 200, 300, 0, { x: 6, z: 0 }, 1, o); return o.up === 0; })());
  const air = new Air(world({ ground: () => 2, thermals: [th], wind: () => calm }), { gustScaleM: 55, slopeScaleM: 24, seed: 1 });
  air.realism = 0;
  const s = air.sample(0, 117, 300, 0, { ...out });
  ok('the air sample reports it: rising, in the core', s.thermal > 2.5 && s.core > 0.95 && s.y > 2.5, { thermal: r2(s.thermal), core: r2(s.core) });
}

// ---- where thermals stand: found from the ground, the same every time, never over water
{
  const g = (x: number, z: number) => (z > 0 ? -3 : 4 + 0.01 * Math.abs(x));
  const warm = (x: number, z: number) => (Math.hypot(x - 200, z + 300) < 150 ? 0.9 : Math.hypot(x + 400, z + 500) < 150 ? 0.6 : 0.15);
  const a = findThermals(g, warm, { x0: -800, x1: 800, z0: -900, z1: 300 }), b = findThermals(g, warm, { x0: -800, x1: 800, z0: -900, z1: 300 });
  ok('the same world gives the same thermals', JSON.stringify(a) === JSON.stringify(b) && a.length > 2, a.length);
  ok('the warmest patch has the strongest, and it stands on it', Math.hypot(a[0].x - 200, a[0].z + 300) < 120 && a[0].strength > a[a.length - 1].strength, { x: a[0].x, z: a[0].z, w: r2(a[0].strength) });
  ok('none over the sea, none closer together than the spacing', a.every((t) => g(t.x, t.z) > 0) && a.every((t, i) => a.every((u, j) => i === j || Math.hypot(t.x - u.x, t.z - u.z) >= 220)));
}

// ---- gusts: a share of the wind, larger over land and in the lee, none in a calm
{
  const mk = (w: AirWorld) => new Air(w, { gustScaleM: 2.2, slopeScaleM: 1.5, seed: 3 });
  const rms = (air: Air, x: number, y: number, z: number) => { let s = 0; for (let i = 0; i < 400; i++) s += air.sample(x, y, z, i * 0.13, { ...out }).gust ** 2; return Math.sqrt(s / 400); };
  const land = rms(mk(world({ ground: () => 3 })), 0, 13, 0), sea = rms(mk(world({ ground: () => -5 })), 0, 10, 0), calm = rms(mk(world({ ground: () => -5, wind: () => ({ x: 0, z: 0 }) })), 0, 10, 0);
  ok('over land in a 7 m/s wind the lumps are about a fifth of it', land > 0.7 && land < 2.2, r2(land));
  ok('over the sea they are smaller', sea < 0.7 * land, r2(sea));
  ok('in a calm over the sea there are none', calm < 1e-6, calm);
  const a1 = mk(world()).sample(3, 20, 5, 12.3, { ...out }), a2 = mk(world()).sample(3, 20, 5, 12.3, { ...out });
  ok('the same place and time give the same air', a1.x === a2.x && a1.y === a2.y && a1.z === a2.z);
  const gentle = mk(world({ ground: () => 3 })); gentle.realism = 0.45;
  ok('the generous setting gentles the wind and its lumps', rms(gentle, 0, 13, 0) < 0.6 * land && Math.hypot(gentle.sample(0, 13, 0, 1, { ...out }).x, gentle.sample(0, 13, 0, 1, { ...out }).z) < 6);
}

// ---- shelter and shade: the plants as a butterfly meets them
{
  const P = new Plants({ shrubs: [{ x: 0, y: 0, z: 0, s: 1 }], trees: [{ x: 30, y: 0, z: 0, s: 1 }] });
  const wx = 0, wz = 1; // the wind blows toward +z
  ok('behind a shrub, low down, most of the wind is kept off', P.shelter(0, 0.5, 2.5, wx, wz) > 0.5, r2(P.shelter(0, 0.5, 2.5, wx, wz)));
  ok('upwind of it, none', P.shelter(0, 0.5, -3, wx, wz) === 0);
  ok('above it, none', P.shelter(0, 3, 2.5, wx, wz) === 0);
  ok('the lee fades with distance and is gone ten metres on', P.shelter(0, 0.5, 6, wx, wz) < P.shelter(0, 0.5, 2.5, wx, wz) && P.shelter(0, 0.5, 12, wx, wz) === 0);
  ok('off to one side of it, none', P.shelter(4, 0.5, 2.5, wx, wz) === 0);
  ok('under a tree\'s crown it is shaded; out from under it, not', P.shade(31, 1, 0) > 0.6 && P.shade(40, 1, 0) === 0, r2(P.shade(31, 1, 0)));
  const air = new Air({ ground: () => 1, wind: () => ({ x: 0, z: 5 }), sun: () => 1, thermals: [], shelter: (x, y, z, a, b) => P.shelter(x, y, z, a, b), shade: (x, y, z) => P.shade(x, y, z) }, { gustScaleM: 2.2, slopeScaleM: 1.5, seed: 1 });
  air.realism = 1;
  const open = air.sample(8, 1.5, 0, 0, { ...out }), lee = air.sample(0, 1.5, 2.5, 0, { ...out });
  ok('the air sample has less wind in the lee, and says how much is kept off', lee.shelter > 0.5 && Math.hypot(lee.x, lee.z) < 0.75 * Math.hypot(open.x, open.z), { lee: r2(Math.hypot(lee.x, lee.z)), open: r2(Math.hypot(open.x, open.z)) });
  ok('and full sun in the open, less under the tree', open.sun === 1 && air.sample(31, 2, 0, 0, { ...out }).sun < 0.4);
}

done();
