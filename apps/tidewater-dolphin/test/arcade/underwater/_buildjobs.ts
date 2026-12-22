// each solid instance: its category, where, how far from the start, how many slices its volume costs
import { buildWorld } from './_world';
import { buildSolid } from '../../../src/arcade/underwater/solids';
import { makeStage } from './_play';
const w = await buildWorld();
const st = await makeStage();
const s0 = (st as unknown as { sim: { state: { x: number; y: number; z: number } } }).sim?.state;
console.log('# start', JSON.stringify(s0 ? { x: s0.x, y: s0.y, z: s0.z } : null));
const sx = s0 ? s0.x : 0, sz = s0 ? s0.z : 66;
const rows: { id: string; cat: string; x: number; z: number; d: number; slices: number; ms: number; w: number }[] = [];
for (const c of w.additions.categories.values()) for (const mi of c.models) { if (!w.solidIds.has(mi.model.id)) continue; mi.instances.forEach((r, ri) => {
  const e = (r.matrix as unknown as { elements: number[] }).elements;
  const t = performance.now(); let n = 0; const it = buildSolid(mi.model.triangles(0), e, { id: 'x', group: 0, groundAt: w.bareGround, slice: 400 }); let g; for (;;) { const q = it.next(); n++; if (q.done) { g = q.value; break; } }
  const x0 = g.ox, x1 = g.ox + (g.nx - 1) * g.cell, z0 = g.oz, z1 = g.oz + (g.nz - 1) * g.cell;
  const dx = Math.max(x0 - sx, 0, sx - x1), dz = Math.max(z0 - sz, 0, sz - z1);
  rows.push({ id: `${mi.model.id}#${ri}`, cat: c.def.id, x: Math.round(e[12]!), z: Math.round(e[14]!), d: Math.round(Math.hypot(dx, dz)), slices: n, ms: Math.round(performance.now() - t), w: Math.round(Math.max(x1 - x0, z1 - z0)) });
}); }
rows.sort((a, b) => a.d - b.d);
for (const r of rows) console.log(`${r.d} m  ${r.cat}/${r.id}  at (${r.x}, ${r.z})  ${r.slices} slices  ${r.ms} ms  ${r.w} m wide`);
const by: Record<string, number> = {}; for (const r of rows) by[r.cat] = (by[r.cat] ?? 0) + r.slices; console.log(JSON.stringify(by));
