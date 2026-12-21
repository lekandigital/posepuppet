// Every placed instance of the named categories with its world matrix, as JSON (Tidewater 08): what
// the preview and the geometry checks are made from.
//   npx tsx test/arcade/bay/_instances.ts <out.json> [query] [category ...]
import { writeFileSync } from 'node:fs';
import { bayWorld } from './_world';
const [out = '/dev/stdout', query = '', ...cats] = process.argv.slice(2);
const w = await bayWorld(query === '-' ? '' : query);
const { recordMatrix } = await import('../../../src/additions/GLBScenery.js');
const list: unknown[] = [];
const sites: Record<string, unknown> = {};
for (const cid of Object.keys(w.additions.placed)) {
  if (cats.length && !cats.includes(cid)) continue;
  const P = w.additions.placed[cid]!;
  for (const id in P.models || {}) for (const r of P.models![id]!) {
    const m = (recordMatrix(r) as unknown as { elements: number[] }).elements;
    list.push({ cat: cid, id, m: Array.from(m), x: r.x, y: r.y, z: r.z, g: w.terrain.heightAt(r.x, r.z) });
  }
  const extra: Record<string, unknown> = {};
  for (const k of Object.keys(P)) if (!['models', 'scan', 'swimmers', 'fish'].includes(k)) extra[k] = (P as Record<string, unknown>)[k];
  sites[cid] = extra;
}
writeFileSync(out, JSON.stringify({ instances: list, sites }));
console.error(`${list.length} instances → ${out}`);
