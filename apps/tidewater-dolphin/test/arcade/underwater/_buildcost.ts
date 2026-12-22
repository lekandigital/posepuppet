// what building the solid volumes costs here (real clock, this machine, node): jobs, slices, ms; the slowest slices
import { buildWorld } from './_world';
import { SolidBuilder, type AdditionsLike } from '../../../src/arcade/underwater/build';
const w = await buildWorld();
const isSolid = (id: string): boolean => w.solidIds.has(id);
for (let rep = 0; rep < 2; rep++) {
  const b = new SolidBuilder(w.additions as unknown as AdditionsLike, w.terrain, w.reef, isSolid);
  const per: number[] = [], cats: Record<string, number> = {};
  const T0 = performance.now();
  let lastDone = 0;
  while (!b.ready) { const t = performance.now(); b.step(0); per.push(performance.now() - t); if (b.done.size !== lastDone) { lastDone = b.done.size; cats[[...b.done][lastDone - 1]!] = Math.round(performance.now() - T0); } }
  per.sort((a, c) => a - c);
  const sum = per.reduce((a, c) => a + c, 0);
  console.log(JSON.stringify({ world: w.name, jobs: b.total, slices: b.slices, ms: Math.round(sum), meanMs: +(sum / per.length).toFixed(2), p50: +per[per.length >> 1]!.toFixed(2), p90: +per[Math.floor(per.length * 0.9)]!.toFixed(2), p99: +per[Math.floor(per.length * 0.99)]!.toFixed(2), max: +per[per.length - 1]!.toFixed(2), doneAtMs: cats }));
}
