// Scratch probe (not collected by the runner): the site, the build's cost, a few samples.
import { buildWorld, solidsFor } from './_world';

const w = await buildWorld();
console.log('world', w.name, 'ms', JSON.stringify(w.ms));
const P = w.additions.placed.drownedTemple!;
console.log('temple', JSON.stringify(P.temple), 'ruin', JSON.stringify(P.ruin), 'columns', JSON.stringify(P.columns));
for (const id in P.models) {
  if (!w.solidIds.has(id)) continue;
  for (const r of P.models[id]!) console.log(id.padEnd(16), `x ${r.x.toFixed(2)} y ${r.y.toFixed(2)} z ${r.z.toFixed(2)} yaw ${(r.yaw ?? 0).toFixed(2)} pitch ${(r.pitch ?? 0).toFixed(2)} roll ${(r.roll ?? 0).toFixed(2)} s ${JSON.stringify(r.s)}  ground ${w.terrain.heightAt(r.x, r.z).toFixed(2)}  fieldTop ${w.additions.structureAt(r.x, r.z).toFixed(2)}`);
}
const { set, grids, ms } = solidsFor(w);
let cells = 0, tris = 0;
for (const g of grids) { cells += g.d.length; tris += g.tris; }
console.log(`solids: ${grids.length} grids, ${tris} triangles, ${cells} cells, ${(set.bytes / 1e6).toFixed(2)} MB, built in ${ms.toFixed(0)} ms`);
const slow = [...grids].sort((a, b) => b.ms - a.ms).slice(0, 8);
for (const g of slow) console.log(`  ${g.id.padEnd(34)} ${String(g.tris).padStart(6)} tris  ${g.nx}x${g.ny}x${g.nz}  inside ${g.inside}  ${g.ms.toFixed(0)} ms`);
const t = P.temple!;
const gy = w.terrain.heightAt(t.x, t.z);
console.log('temple ground', gy.toFixed(2), 'field top', w.additions.structureAt(t.x, t.z).toFixed(2));
for (const dy of [0.3, 1.0, 1.5, 2.5, 4.0, 5.5, 6.5, 7.2, 8.5]) console.log(`  centre, ${dy} m above the sand: d = ${set.sample(t.x, gy + dy, t.z).toFixed(2)}`);
