// "It lands on what it aims at": the butterfly flown to a flower by the keys a player has, in the
// wind the bay has, without a page. The flying is the shared core's; the air is the shared air with
// the game's default breeze (7 m/s at ten metres), its lumps, and a garden's canopy keeping some of
// it off (butterfly/plants.ts's own canopy). The player (test/arcade/bird/_keys.ts) is a simple one:
// steer at the flower, come down to its height, hurry when far, keep low when the wind is against
// it, lean back on the wingbeats to slow when near, draw the wings in when within reach.
//   npx tsx test/arcade/bird/approach.ts
import { ok, done } from '../_t';
import { MONARCH } from '../../../src/arcade/craft/bird/butterfly/species';
import { canopyShelter } from '../../../src/arcade/craft/bird/butterfly/plants';
import { windProfile } from '../../../src/arcade/craft/bird/core/air';
import { approach, PERSON, type Garden } from './_keys';
import { r2 } from './_fly';

const sp = MONARCH;
const WIND = { x: 2.44, z: 6.56 }; // the game's default: 7 m/s at ten metres
const CALM = { x: 0, z: 0 };
const WAKE = { x: WIND.x * 0.3, z: WIND.z * 0.3 }; // behind the island (core/air.ts LEE_LEFT)
const GARDEN: Garden = { c: 0.8, h: 4 }, THIN: Garden = { c: 0.6, h: 4 }, LOW: Garden = { c: 0.7, h: 2.5 }, OPEN: Garden = { c: 0, h: 2 };
const targets: { x: number; y: number; z: number }[] = [];
for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, d = 3 + (k % 4) * 3; targets.push({ x: Math.sin(a) * d, y: 0.5 + 1.2 + (k % 3) * 0.5, z: Math.cos(a) * d }); }
const mid = (a: number[]): number => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 99;

// ---- the wind in and over plants: what the canopy leaves of it
{
  const at = (z: number, g: Garden) => 7 * windProfile(z, true) * (1 - canopyShelter(z, g.c, g.h));
  ok('over open ground the breeze at two metres is about five metres a second: as fast as a monarch flies', Math.abs(7 * windProfile(2, true) - 5) < 0.4, r2(7 * windProfile(2, true)));
  ok('in a garden it is a third of that at two metres, and under one metre a second near the ground', at(2, GARDEN) < 1.9 && at(0.3, GARDEN) < 1, { two: r2(at(2, GARDEN)), low: r2(at(0.3, GARDEN)) });
  ok('at the plants\' tops it is about a third of the ten-metre wind where the ground is all covered', Math.abs(at(4, { c: 1, h: 4 }) / 7 - 0.33) < 0.08, r2(at(4, { c: 1, h: 4 }) / 7));
  ok('thirty metres up it is the open wind again; ten metres up over a garden it is still a tenth to a quarter less', canopyShelter(30, 0.8, 4) === 0 && at(29, GARDEN) > 0.97 * 7 * windProfile(29, true) && at(10, GARDEN) < 0.9 * 7 && at(10, GARDEN) > 0.75 * 7, { ten: r2(at(10, GARDEN)), twentyNine: r2(at(29, GARDEN)) });
  // over a wood of seven-metre trees (the headland's): a monarch can make its way at the treetops, not ten metres over them
  const WOOD: Garden = { c: 1, h: 7 };
  ok('a metre over seven-metre trees the wind is under 4 m/s (a monarch cruises at 4.3 and can make way); eight metres over them it is over 6', at(8, WOOD) < 4 && at(8, WOOD) > 2.8 && at(15, WOOD) > 6, { one: r2(at(8, WOOD)), three: r2(at(10, WOOD)), eight: r2(at(15, WOOD)) });
  ok('it never grows going down, and no plants means no shelter', [0.2, 0.5, 1, 2, 3, 4, 5, 7].every((z, i, a) => i === 0 || at(z, GARDEN) >= at(a[i - 1], GARDEN)) && canopyShelter(1, 0, 3) === 0);
}
// ---- among plants and houses, where it lives
{
  const runs = targets.flatMap((P, i) => [1, 2].map((s) => approach(sp, 100 + i * 7 + s, P, WIND, GARDEN)));
  const got = runs.filter((r) => r.ok), times = got.map((r) => r.t);
  ok(`in a garden, in the game's default breeze: it reaches the flower it aims at (${got.length} of ${runs.length} flights; needs 23)`, got.length >= 23, { median: r2(mid(times)), slowest: r2(Math.max(...times)) });
  ok('  usually within ten seconds', mid(times) < 10);
  ok('  and never faster than a monarch flies (the last of the way is the animal\'s own: butterfly/flowers.ts inAim)', got.every((r) => r.v < 7), r2(Math.max(...got.map((r) => r.v))));
}
// ---- thinner plants, and low ones with the flower near their tops: slower, and it still arrives
{
  const thin = targets.flatMap((P, i) => [1, 2].map((s) => approach(sp, 100 + i * 7 + s, P, WIND, THIN)));
  const low = targets.flatMap((P, i) => [1, 2].map((s) => approach(sp, 100 + i * 7 + s, P, WIND, LOW)));
  ok(`among thinner plants it arrives (${thin.filter((r) => r.ok).length} of ${thin.length}; needs 22)`, thin.filter((r) => r.ok).length >= 22);
  ok(`among low plants, flowers at their tops (${low.filter((r) => r.ok).length} of ${low.length}; needs 20)`, low.filter((r) => r.ok).length >= 20);
}
// ---- from where a climb leaves it: ten metres up, above the plants, carried downwind
{
  const F = { x: 0, y: 0.5 + 2.1, z: 0 }, from = { x: 10, y: 10, z: 25, psi: 0.4 };
  const g = [1, 2, 3, 4, 5, 6].map((s) => approach(sp, 700 + s, F, WIND, GARDEN, from, 90)), l = [1, 2, 3, 4, 5, 6].map((s) => approach(sp, 700 + s, F, WIND, LOW, from, 90));
  ok('from ten metres up and thirty downwind it comes down, makes its way back and settles: within 45 s in a garden', g.every((r) => r.ok && r.t < 45), g.map((r) => r2(r.t)));
  ok('  and within 75 s among low plants', l.every((r) => r.ok && r.t < 75), l.map((r) => r2(r.t)));
  const over = [1, 2, 3, 4, 5, 6].map((s) => approach(sp, 800 + s, F, WIND, GARDEN, { x: 1, y: 6, z: -2, psi: 0.4 }, 60));
  ok('from four metres over the flower it comes down on it: within 15 s', over.every((r) => r.ok && r.t < 15), over.map((r) => r2(r.t)));
}
// ---- a person, not a quick hand: a decision every fifth of a second on what was there a quarter of a second ago
{
  const F = { x: 0, y: 0.5 + 2.1, z: 0 };
  const near = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => approach(sp, 900 + s, F, WIND, GARDEN, { x: 3, y: 2.5, z: -4, psi: 2 }, 60, PERSON));
  const high = [1, 2, 3, 4, 5, 6].map((s) => approach(sp, 700 + s, F, WIND, GARDEN, { x: 10, y: 10, z: 25, psi: 0.4 }, 90, PERSON));
  ok('a person\'s reactions are enough: from five metres off, every flight settles within 30 s, most within 10', near.every((r) => r.ok && r.t < 30) && mid(near.map((r) => r.t)) < 10, near.map((r) => r2(r.t)));
  ok('  and from ten metres up and downwind within 60 s', high.every((r) => r.ok && r.t < 60), high.map((r) => r2(r.t)));
  // slower still (a decision every 0.3 s on what is 0.4 s old), in the air the home garden really has (it lies in the
  // island's wake: a third of the wind; read from the page by bird-probe.mjs on 2026-12-09)
  const slow = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => approach(sp, 900 + s, F, WAKE, GARDEN, { x: 3, y: 2.5, z: -4, psi: 2 }, 90, { every: 0.3, lag: 0.4 }));
  ok(`  a slow hand usually gets there too, in the home garden's own air (${slow.filter((r) => r.ok).length} of 8; needs 5: this is slower than a person)`, slow.filter((r) => r.ok).length >= 5, slow.map((r) => (r.ok ? r2(r.t) : null)));
}
// ---- in a calm
{
  const runs = targets.map((P, i) => approach(sp, 300 + i, P, CALM, OPEN));
  ok(`in a calm: every flight reaches its flower (${runs.filter((r) => r.ok).length} of ${runs.length})`, runs.every((r) => r.ok), r2(Math.max(...runs.map((r) => r.t))));
}
// ---- in the open, in the same breeze: a breeze is a force to be reckoned with
{
  const up = { x: -WIND.x / 7 * 8, y: 2, z: -WIND.z / 7 * 8 };
  const calm = [1, 2, 3, 4].map((s) => approach(sp, 500 + s, up, CALM, OPEN)), open = [1, 2, 3, 4].map((s) => approach(sp, 500 + s, up, WIND, OPEN)), low = [1, 2, 3, 4].map((s) => approach(sp, 500 + s, { ...up, y: 0.5 + 0.2 }, WIND, OPEN, { x: 0, y: 0.3, z: 0, psi: Math.atan2(up.x, up.z) }));
  const tc = calm.filter((r) => r.ok).map((r) => r.t), tu = open.filter((r) => r.ok).map((r) => r.t);
  ok('in the open, to a flower two metres up and eight metres upwind in that breeze: not reached, or far slower than in a calm', tu.length < 4 || Math.min(...tu) > 2.5 * Math.max(...tc), { calm: tc.map(r2), breeze: tu.map(r2), reached: tu.length });
  ok('to one within a hand of the ground, where the wind is slack, it gets there', low.filter((r) => r.ok).length >= 3, low.filter((r) => r.ok).map((r) => r2(r.t)));
}

done();
