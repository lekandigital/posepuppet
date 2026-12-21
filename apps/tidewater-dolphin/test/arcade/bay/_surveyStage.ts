// The bay of whichever world this tree builds, as numbers (Tidewater 08; a trial tree with 19's world builder):
// heights on a grid and the sites found, as JSON for .local/map/render.py; and a depth table.
//   npx tsx test/arcade/bay/_surveyStage.ts <out.json> [x0 x1 z0 z1 step]
import { writeFileSync } from 'node:fs';
import { bayStage } from './_stage';
const [out = '/dev/null', x0s = '-300', x1s = '460', z0s = '-80', z1s = '800', steps = '2'] = process.argv.slice(2);
const x0 = +x0s, x1 = +x1s, z0 = +z0s, z1 = +z1s, step = +steps;
const S = await bayStage();
if (!S) { console.log('no stage in this tree (it needs 19\'s world builder)'); process.exit(0); }
const T = S.w.terrain, reef = S.w.reef;
const nx = Math.floor((x1 - x0) / step) + 1, nz = Math.floor((z1 - z0) / step) + 1;
const h: number[] = [], r: number[] = [];
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
  const x = x0 + i * step, z = z0 + j * step, g = T.heightAt(x, z), s = reef.structureAt(x, z);
  h.push(Math.round(g * 100) / 100); r.push(Number.isFinite(s) && s > g + 0.02 ? Math.round((s - g) * 100) / 100 : 0);
}
const placed: Record<string, unknown> = {};
for (const cid in S.w.additions.placed) {
  const P = S.w.additions.placed[cid];
  const m: Record<string, number[][]> = {};
  for (const id in P.models || {}) m[id] = P.models[id].map((q: { x: number; y: number; z: number; s: number | number[] }) => [Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10, Math.round(q.z * 10) / 10, Array.isArray(q.s) ? Math.max(...q.s) : q.s]);
  placed[cid] = { models: m };
}
writeFileSync(out, JSON.stringify({ x0, x1, z0, z1, step, nx, nz, h, reef: r, placed, layout: {}, terrain: { size: T.size, origin: T.origin } }));
console.log(`world ${S.worldName}; sites ${JSON.stringify(S.sites, (k, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)).slice(0, 900)}`);
console.log('lamp', S.lamp, 'route', S.route ? S.route.length : null);
console.log('depth (m; ^ = land height) every 10 m');
const xs: number[] = []; for (let x = -140; x <= 300; x += 10) xs.push(x);
console.log('z\\x ' + xs.map((x) => String(x).padStart(4)).join(' '));
for (let z = -40; z <= 420; z += 10) console.log(String(z).padStart(4) + ' ' + xs.map((x) => { const v = T.heightAt(x, z); return (v > 0 ? '^' + Math.round(v) : String(Math.round(-v))).padStart(4); }).join(' '));
