// The bay as numbers, with no page (Tidewater 08): Tidewater's own terrain, reef and the scenery
// additions' deterministic placement, sampled on a grid and written as JSON for a map.
//   npx tsx test/arcade/bay/_survey.ts <out.json> [x0 x1 z0 z1 step]
(globalThis as unknown as { GPUBufferUsage: unknown }).GPUBufferUsage = { STORAGE: 1, COPY_DST: 2, COPY_SRC: 4, VERTEX: 8, INDEX: 16, INDIRECT: 32, UNIFORM: 64 };
import { writeFileSync } from 'node:fs';

const [out = '/dev/stdout', x0s = '-300', x1s = '420', z0s = '-80', z1s = '460', steps = '2'] = process.argv.slice(2);
const x0 = +x0s, x1 = +x1s, z0 = +z0s, z1 = +z1s, step = +steps;
const { WORLD } = await import('../../../vendor/tidewater/src/world/WorldLayout.js');
const { Reef } = await import('../../../vendor/tidewater/src/world/Reef.js');
const { mulberry32, Noise2D } = await import('../../../vendor/tidewater/src/util/Noise.js');
const { TerrainData } = await import('../../../vendor/tidewater/src/world/TerrainData.js');
const { SceneryAdditions } = await import('../../../src/additions/SceneryAdditions.js');
const T = new TerrainData() as { size: number; origin: number; heightAt(x: number, z: number): number };
const reef = Object.create(Reef.prototype);
reef.terrain = T; reef.center = WORLD.reef.center.clone(); reef.radius = WORLD.reef.radius;
reef.rng = mulberry32(20260923); reef.noise = new Noise2D(4242); reef.noise2 = new Noise2D(977); reef.timings = {};
reef.buildKinds(); reef.initFields(); reef.items = { hard: [], soft: [] }; reef.placeLayers();
const app = { scene: { add() {} }, qs: new URLSearchParams(''), terrainData: T, reef, colliders: null, debris: null, terrainGPU: null, shoreField: null };
const additions = new SceneryAdditions(app) as unknown as { placed: Record<string, { models?: Record<string, { x: number; y: number; z: number; s: number | number[]; yaw?: number }[]>; [k: string]: unknown }> };
const nx = Math.floor((x1 - x0) / step) + 1, nz = Math.floor((z1 - z0) / step) + 1;
const h: number[] = [], r: number[] = [];
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
  const x = x0 + i * step, z = z0 + j * step;
  const g = T.heightAt(x, z);
  h.push(Math.round(g * 100) / 100);
  const s = reef.structureAt(x, z);
  r.push(Number.isFinite(s) && s > g + 0.02 ? Math.round((s - g) * 100) / 100 : 0);
}
const placed: Record<string, unknown> = {};
for (const cid in additions.placed) {
  const P = additions.placed[cid]!;
  const m: Record<string, number[][]> = {};
  for (const id in P.models || {}) m[id] = P.models![id]!.map((q) => [Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10, Math.round(q.z * 10) / 10, Array.isArray(q.s) ? Math.max(...q.s) : q.s]);
  const extra: Record<string, unknown> = {};
  for (const k of Object.keys(P)) if (k !== 'models' && k !== 'scan' && k !== 'swimmers' && k !== 'fish') extra[k] = P[k];
  placed[cid] = { models: m, ...extra };
}
const W = WORLD as unknown as Record<string, unknown>;
const lay: Record<string, unknown> = {};
for (const k of Object.keys(W)) { try { lay[k] = JSON.parse(JSON.stringify(W[k])); } catch { /* not plain */ } }
writeFileSync(out, JSON.stringify({ x0, x1, z0, z1, step, nx, nz, h, reef: r, placed, layout: lay, terrain: { size: T.size, origin: T.origin } }));
console.error(`survey ${nx} x ${nz} written to ${out}`);
