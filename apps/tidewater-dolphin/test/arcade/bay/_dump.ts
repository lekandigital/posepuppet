// Print chosen placement records of the scenery additions (Tidewater 08), with no page.
//   npx tsx test/arcade/bay/_dump.ts <category> [model ...]
(globalThis as unknown as { GPUBufferUsage: unknown }).GPUBufferUsage = { STORAGE: 1, COPY_DST: 2, COPY_SRC: 4, VERTEX: 8, INDEX: 16, INDIRECT: 32, UNIFORM: 64 };
import { bayWorld } from './_world';
const [cat = 'drownedTemple', ...ids] = process.argv.slice(2);
const w = await bayWorld();
const P = w.additions.placed[cat];
if (!P) { console.log('no such category; have', Object.keys(w.additions.placed)); process.exit(1); }
const r2 = (v: number): number => Math.round(v * 100) / 100;
for (const id in P.models || {}) {
  if (ids.length && !ids.includes(id)) continue;
  for (const r of P.models![id]!) console.log(id, JSON.stringify({ x: r2(r.x), y: r2(r.y), z: r2(r.z), g: r2(w.terrain.heightAt(r.x, r.z)), yaw: r2(r.yaw ?? 0), pitch: r2(r.pitch ?? 0), roll: r2(r.roll ?? 0), s: r.s }));
}
const extra: Record<string, unknown> = {};
for (const k of Object.keys(P)) if (!['models', 'scan', 'swimmers', 'fish'].includes(k)) extra[k] = (P as Record<string, unknown>)[k];
console.log(JSON.stringify(extra));
