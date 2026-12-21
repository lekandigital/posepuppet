// The vegetation's own plant records with no page (Tidewater 08): Tidewater's scatter run over its
// terrain and village, as Vegetation's constructor runs it. Prints the flowering plants.
//   npx tsx test/arcade/bay/_veg.ts [out.json]
(globalThis as unknown as { GPUBufferUsage: unknown }).GPUBufferUsage = { STORAGE: 1, COPY_DST: 2, COPY_SRC: 4, VERTEX: 8, INDEX: 16, INDIRECT: 32, UNIFORM: 64 };
import { writeFileSync } from 'node:fs';
/* eslint-disable @typescript-eslint/no-explicit-any */
// (the scatter reads the terrain's detail texture on the CPU; making it also asks the card for a texture:
// a stand-in device that hands back nothing is enough, nothing is drawn here)
const { GPU }: any = await import('../../../vendor/tidewater/src/engine/gpu/GPU.js' as string);
const nothing: any = new Proxy(function () { /* any call */ }, { get: (_t, k) => (k === 'then' ? undefined : nothing), apply: () => nothing });
if (!GPU.device) GPU.device = nothing;
const { TerrainData }: any = await import('../../../vendor/tidewater/src/world/TerrainData.js' as string);
const T = new TerrainData();
let village: any = null, how = 'with the village';
try {
  const { Village }: any = await import('../../../vendor/tidewater/src/world/Village.js' as string);
  const { Colliders }: any = await import('../../../vendor/tidewater/src/world/Colliders.js' as string);
  village = new Village({ scene: { add() {} }, terrain: T, colliders: new Colliders() });
} catch (e) { how = 'WITHOUT the village (it does not build without a page): ' + String(e).slice(0, 120); }
const S: any = await import('../../../vendor/tidewater/src/world/vegetation/Scatter.js' as string);
// (Vegetation.js keeps this to itself: building footprints and boardwalk lines from a Village)
const villageObstacles = (v: any): any => {
  if (!v) return {};
  const footprints = typeof v.getFootprints === 'function' ? v.getFootprints() : [];
  const paths: any[] = [];
  for (const p of [v.path, ...(v.sidePaths || [])]) {
    if (!p || !p.samples) continue;
    const pts: number[][] = [];
    for (let i = 0; i < p.samples.length; i += 5) pts.push([p.samples[i].p.x, p.samples[i].p.z]);
    const last = p.samples[p.samples.length - 1];
    pts.push([last.p.x, last.p.z]);
    paths.push({ points: pts, width: p.width ?? 1.8 });
  }
  return { footprints, paths: paths.length ? paths : null };
};
const site = new S.VegSite(T, villageObstacles(village));
const recs = S.scatterVegetation(site);
console.error(how, Object.fromEntries(Object.entries(recs).map(([k, v]) => [k, Array.isArray(v) ? v.length : v])));
const out = { how, heliconias: recs.heliconias, strelitzias: recs.strelitzias, counts: Object.fromEntries(Object.entries(recs).map(([k, v]) => [k, Array.isArray(v) ? (v as unknown[]).length : v])) };
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(out));
const lh = { x: 226, z: 136 };
const near = [...recs.heliconias.map((r: any) => ({ ...r, k: 'heliconia' })), ...recs.strelitzias.map((r: any) => ({ ...r, k: 'strelitzia' }))].map((r: any) => ({ k: r.k, x: +r.x.toFixed(1), y: +r.y.toFixed(1), z: +r.z.toFixed(1), s: +r.s.toFixed(2), d: +Math.hypot(r.x - lh.x, r.z - lh.z).toFixed(0) })).sort((a: any, b: any) => a.d - b.d);
console.log('nearest the lighthouse:', JSON.stringify(near.slice(0, 14)));
