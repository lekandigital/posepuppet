// Where the animals live is found in the world, not written down (src/arcade/craft/bird/shared/home.ts).
// Held here against the original island's own terrain (it runs in Node).
//   npx tsx test/arcade/bird/home.ts
import { ok, done } from '../_t';
// @ts-expect-error vendored plain JS, read only
import { TerrainData } from '../../../vendor/tidewater/src/world/TerrainData.js';
// @ts-expect-error vendored plain JS, read only
import { WORLD } from '../../../vendor/tidewater/src/world/WorldLayout.js';
import { findLedge } from '../../../src/arcade/craft/bird/shared/home';
import { r2 } from './_fly';

const T = new TerrainData() as { heightAt(x: number, z: number): number };
const g = (x: number, z: number) => T.heightAt(x, z);
const v = WORLD.village.center as { x: number; z: number };
const L = findLedge(g, { x: 30, z: 60 }, { avoid: [{ x: v.x, z: v.z, r: 130 }] });
ok('the original island has a ledge for the pterosaur', !!L, L && { x: L.x, y: r2(L.y), z: L.z, drop: r2(L.dropM), sea: L.seaM });
if (L) {
  ok('it is high ground: 10 to 48 m', L.y >= 10 && L.y <= 48, r2(L.y));
  ok('with somewhere to stand (level to a metre and a half over three metres each way)', Math.max(...[[3, 0], [-3, 0], [0, 3], [0, -3]].map(([dx, dz]) => Math.abs(g(L.x + dx, L.z + dz) - L.y))) <= 1.6);
  const fx = Math.sin(L.psi), fz = Math.cos(L.psi);
  ok('the sea is within 70 m the way it faces, and nothing rises in front of it', (() => { for (let r = 6; r <= 70; r += 6) { const h = g(L.x + fx * r, L.z + fz * r); if (h > L.y + 1.5) return false; if (h < -1.5) return true; } return false; })());
  ok('it falls away within two wing lengths: at 14 m the ground is well below', g(L.x + fx * 14, L.z + fz * 14) < 0.65 * L.y, r2(g(L.x + fx * 14, L.z + fz * 14)));
  ok('it is not in the village, and within 700 m of the float', Math.hypot(L.x - v.x, L.z - v.z) > 130 && Math.hypot(L.x - 30, L.z - 60) <= 700, r2(Math.hypot(L.x - 30, L.z - 60)));
  ok('found the same way twice', JSON.stringify(findLedge(g, { x: 30, z: 60 }, { avoid: [{ x: v.x, z: v.z, r: 130 }] })) === JSON.stringify(L));
}
ok('a world with no high ground by the sea has none (the craft then stands at the top of the beach)', findLedge(() => 3, { x: 0, z: 0 }) === null);

done();
