// _moanara-grid.mjs — the Moanara Isles' terrain as a small grid, for the screenless sortie and
// course tests (the game reads the real terrain; this is only so that those tests can be run on the
// new geography before the world branch is merged). (04 Seaplanes, 2026-12-09.)
//
//   node test/arcade/seaplane/_moanara-grid.mjs <archipelago checkout>/apps/tidewater-dolphin <out.json>
//
// It builds the world's own heightfield in Node from that checkout (branch
// bodyarcade-tidewater-archipelago; nothing is written there) and samples it: every 40 m over the
// whole 8192 m domain, and every 10 m over the home cove, where the cast-off and the alighting
// need the shore's real shape.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const app = resolve(process.argv[2] ?? '');
const out = resolve(process.argv[3] ?? 'moanara-heights.json');
const at = (p) => pathToFileURL(join(app, p)).href;
const { WORLD } = await import(at('vendor/tidewater/src/world/WorldLayout.js'));
const { applyMoanaraLayout } = await import(at('src/archipelago/layout.js'));
const { ArchipelagoTerrainData } = await import(at('src/archipelago/ArchipelagoTerrainData.js'));
const pkg = JSON.parse(readFileSync(join(app, 'public/world/moanara/coast.json'), 'utf8'));
applyMoanaraLayout(WORLD, pkg);
const T = new ArchipelagoTerrainData(pkg);
let commit = 'unknown';
try { commit = execFileSync('git', ['-C', app, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { /* not a checkout */ }

const r1 = (v) => Math.round(v * 10) / 10;
const grid = (minX, minZ, step, nx, nz) => {
  const h = [];
  for (let j = 0; j < nz; j++) { const row = []; for (let i = 0; i < nx; i++) row.push(r1(T.heightAt(minX + i * step, minZ + j * step))); h.push(row); }
  return { minX, minZ, step, nx, nz, h };
};
const half = T.size / 2;
const wide = grid(-half, -half, 40, Math.floor(T.size / 40) + 1, Math.floor(T.size / 40) + 1);
const cove = grid(-400, -200, 10, 101, 111);   // x -400..600, z -200..900
let top = -1e9, topAt = null;
for (let j = 0; j < wide.nz; j++) for (let i = 0; i < wide.nx; i++) if (wide.h[j][i] > top) { top = wide.h[j][i]; topAt = [wide.minX + i * 40, wide.minZ + j * 40]; }
writeFileSync(out, JSON.stringify({
  note: `The Moanara Isles' terrain (ArchipelagoTerrainData.heightAt, branch bodyarcade-tidewater-archipelago at ${commit}), sampled by test/arcade/seaplane/_moanara-grid.mjs on ${new Date().toISOString().slice(0, 10)}: h[row][col], row = z from minZ, col = x from minX, metres above sea level (negative = sea floor). 'wide' is every 40 m over the whole domain; 'cove' every 10 m over the home cove. For the screenless sortie and course tests only; the game reads the real terrain.`,
  world: 'moanara', commit, size: T.size, landBounds: T.landBounds ?? null, highest: { m: top, at: topAt }, wide, cove,
}));
console.log(`wrote ${out}: ${wide.nx} x ${wide.nz} at 40 m, cove ${cove.nx} x ${cove.nz} at 10 m, highest ${top} m at ${topAt}, land bounds ${JSON.stringify(T.landBounds)}`);
