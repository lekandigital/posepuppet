// Where a butterfly can settle (src/arcade/craft/bird/butterfly/flowers.ts): the perches are worked
// out by repeating the vendored plant builders' own seeded sequence. This holds them to what the
// builders actually make: every perch must lie on the mesh.
//   npx tsx test/arcade/bird/flowers.ts
import { ok, done } from '../_t';
// @ts-expect-error vendored plain JS, read only
import { buildHeliconia, buildStrelitzia } from '../../../vendor/tidewater/src/world/vegetation/PlantGeometry.js';
import { heliconiaPerches, strelitziaPerches, placePerches, Perches, inAim, REACH, AIM, OVER, DROP, type PerchLocal } from '../../../src/arcade/craft/bird/butterfly/flowers';
import { findPatch } from '../../../src/arcade/craft/bird/shared/home';
import { r3 } from './_fly';

function vertices(build: () => { geometry: { getAttribute(n: string): { array: Float32Array; itemSize: number; data?: { stride: number }; offset?: number } } }): Float32Array[] {
  const at = build().geometry.getAttribute('position'), N = at.data ? at.data.stride : at.itemSize, o = at.offset ?? 0;
  const out: Float32Array[] = [];
  for (let i = o; i + 2 < at.array.length; i += N) out.push(at.array.subarray(i, i + 3));
  return out;
}
const nearest = (V: Float32Array[], p: PerchLocal) => Math.min(...V.map((v) => Math.hypot(v[0] - p.x, v[1] - p.y, v[2] - p.z)));

{
  const V = vertices(buildHeliconia), P = heliconiaPerches();
  ok('heliconia: the mesh has flower spikes, and a perch on each', P.length >= 2 && P.length <= 5, P.length);
  const worst = Math.max(...P.map((p) => nearest(V, p)));
  ok('every heliconia perch is within 15 mm of the mesh the game draws', worst < 0.015, r3(worst));
  ok('they are up among the bracts (1.5 to 2.5 m at scale 1), not on the ground', P.every((p) => p.y > 1.5 && p.y < 2.6), P.map((p) => r3(p.y)));
}
{
  const V = vertices(buildStrelitzia), P = strelitziaPerches();
  ok('bird of paradise: two or three flowers, and a perch on each', P.length >= 2 && P.length <= 3, P.length);
  const worst = Math.max(...P.map((p) => nearest(V, p)));
  ok('every bird of paradise perch is within 15 mm of the mesh the game draws', worst < 0.015, r3(worst));
  ok('it faces back along the beak toward the flower', P.every((p) => Math.abs(Math.hypot(p.fx, p.fz) - 1) < 1e-6));
}
{
  // placing: the vegetation's own instance transform (turn about y by yaw, uniform scale, at the record's base)
  const L: PerchLocal[] = [{ x: 1, y: 2, z: 0, fx: 0, fz: 1, tilt: 0 }];
  const a = placePerches(L, { x: 10, y: 5, z: -3, s: 2, yaw: 0 }, 'heliconia', 0)[0];
  ok('at yaw 0 a perch is its place times the scale, at the base', Math.abs(a.x - 12) < 1e-9 && Math.abs(a.y - 9) < 1e-9 && Math.abs(a.z + 3) < 1e-9 && Math.abs(a.psi) < 1e-9);
  const b = placePerches(L, { x: 0, y: 0, z: 0, s: 1, yaw: Math.PI / 2 }, 'heliconia', 0)[0];
  ok('a quarter turn about y carries +x to −z (three.js\'s sense, which the engine uses)', Math.abs(b.x) < 1e-9 && Math.abs(b.z + 1) < 1e-9, { x: r3(b.x), z: r3(b.z) });
}
{
  // finding: the nearest perch, weighted toward what is ahead; the patch to live in
  const recs = [{ x: 0, y: 3, z: 0, s: 1, yaw: 0 }, { x: 3, y: 3, z: 0, s: 1, yaw: 1 }, { x: 60, y: 3, z: 0, s: 1, yaw: 2 }];
  const P = new Perches(recs, recs.map((r) => ({ ...r, z: r.z + 1.5 })));
  ok('every flower of every plant is a perch', P.all.length === 3 * (heliconiaPerches().length + strelitziaPerches().length), P.all.length);
  const p0 = P.all[0];
  const hit = P.nearest(p0.x + 0.1, p0.y + 0.1, p0.z, 0.5);
  ok('a point beside a perch finds that perch', !!hit && hit.perch === p0 && hit.dist < 0.15, hit && r3(hit.dist));
  ok('nothing within reach gives nothing', P.nearest(30, 3, 30, 0.9) === null);
  // two perches at equal distance: the one ahead is chosen
  const A = P.all[0], B = P.all.find((q) => q !== A && Math.hypot(q.x - A.x, q.y - A.y, q.z - A.z) < 3)!;
  const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, mz = (A.z + B.z) / 2, dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz);
  ok('of two the same distance off, the one ahead is chosen', P.nearest(mx, my, mz, 3, dx / l, dz / l)!.perch === B && P.nearest(mx, my, mz, 3, -dx / l, -dz / l)!.perch === A);
  const patch = findPatch(P.all, { x: 0, z: 0 }, { maxR: 100, patch: 8 });
  ok('the patch to live in is where the flowers are thickest, not the lone plant', !!patch && P.all[patch.index].x < 10 && patch.count >= 4, patch);
}

// ---- what it aims at: beside it all round, or ahead of it and near (butterfly/flowers.ts)
{
  const A = (deg: number, d: number, dy = 0) => inAim(Math.sin((deg * Math.PI) / 180) * d, dy, Math.cos((deg * Math.PI) / 180) * d, 0, 1);
  ok('a flower a metre off is within its aim wherever it is: ahead, abeam, behind, below', A(0, 1) && A(90, 1) && A(180, 1) && inAim(0, -1, 0.2, 0, 1));
  ok('ahead of it, one is within its aim out to three metres and no further', A(0, 2.9) && !A(0, 3.1) && REACH === 1.1 && AIM === 3);
  ok('no more than 35 degrees off the way it is heading', A(30, 2.5) && A(-30, 2.5) && !A(40, 2.5) && !A(180, 1.5) && !A(90, 1.3));
  ok('a flower ahead and a little below or above counts', A(0, 2.5, -1.5) && A(0, 2.5, 1.2));
  ok('over a flower (within 0.8 m across, no more than 2 m above it) it drops onto it, whichever way it is heading', inAim(0.5, -1.8, 0.5, 0, 1) && inAim(-0.5, -1.5, -0.4, 1, 0) && OVER === 0.8 && DROP === 2);
  ok('  not from higher, not from further across, and never up onto one above it', !inAim(0.3, -2.3, 0.3, 0, 1) && !inAim(1.0, -1.5, 0.6, 1, 0) && !inAim(0.3, 1.5, 0.3, 1, 0));
  // the index gives the one most nearly ahead of those within aim
  const P = new Perches([{ x: 0, y: 0, z: 0, s: 1, yaw: 0 }, { x: 4, y: 0, z: 0, s: 1, yaw: 1 }], []);
  const f = P.all[0], g = P.all.find((p) => p.plantIndex === 1)!;
  const hit = P.aimed(f.x, f.y + 0.3, f.z - 2, 0, 1);
  ok('flying at a flower from two metres: it is the one it would settle on', !!hit && hit.perch.plantIndex === 0 && hit.dist < 2.6, hit && r3(hit.dist));
  ok('flying away from every flower, three metres out: nothing', P.aimed(f.x, f.y, f.z - 3, 0, -1) === null);
  ok('heading for the second plant from beside the first, it is the second it gets when that is the one ahead', (() => { const dx = g.x - f.x, dz = g.z - f.z, d = Math.hypot(dx, dz), h = P.aimed(g.x - (dx / d) * 2.4, g.y, g.z - (dz / d) * 2.4, dx / d, dz / d); return !!h && h.perch.plantIndex === 1; })());
}

done();
