// Makes bay-depth-moanara-8m.json: the depths of the home water of the Moanara Isles (the two-island
// world built on branch bodyarcade-tidewater-archipelago, 2026-12-09), on the same 8 m grid as
// bay-depth-8m.json but reaching further east (to x = 480), so that the director's anchors, lines
// and routes can be tested against the new geography before that branch is merged.
//
// It is run in Node against a checkout of that branch, which it only reads:
//   node test/arcade/current/fixtures/_make-moanara-fixture.mjs /Users/lekan/Dev/posepuppet-archipelago-local
//
// Unlike bay-depth-8m.json (read from the running game's own sampler), this is the terrain alone:
// depth = −height, and "water" is where the seabed is at least MIN_SWIM_DEPTH (1.8 m) down. The
// reef's solid structures and the few circles the swim simulation keeps clear are not in it. The
// same reckoning made for the ORIGINAL island is compared with the recorded fixture, cell for cell,
// and the agreement is written into the file's note: that is how far this one can be trusted.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const repo = process.argv[2];
if (!repo) { console.error('give the path of a checkout of bodyarcade-tidewater-archipelago'); process.exit(2); }
const app = join(repo, 'apps/tidewater-dolphin');
const imp = (p) => import(pathToFileURL(join(app, p)).href);
const { WORLD } = await imp('vendor/tidewater/src/world/WorldLayout.js');
const { TerrainData } = await imp('vendor/tidewater/src/world/TerrainData.js');
const { applyMoanaraLayout } = await imp('src/archipelago/layout.js');
const { ArchipelagoTerrainData } = await imp('src/archipelago/ArchipelagoTerrainData.js');

const MIN_SWIM_DEPTH = 1.8;
const old = JSON.parse(readFileSync(join(HERE, 'bay-depth-8m.json'), 'utf8'));
const grid = { x0: -400, z0: -80, step: 8, nx: 111, nz: 76 };
const sample = (T, g) => {
  const depth = [], water = [];
  for (let j = 0; j < g.nz; j++) {
    const row = []; let w = '';
    for (let i = 0; i < g.nx; i++) { const h = T.heightAt(g.x0 + i * g.step, g.z0 + j * g.step); const d = Math.max(0, -h); row.push(Math.round(d * 10) / 10); w += h <= -MIN_SWIM_DEPTH ? '1' : '0'; }
    depth.push(row); water.push(w);
  }
  return { depth, water };
};
// the original island, reckoned the same way, against what the running game said
const legacy = sample(new TerrainData(), old);
let same = 0, cells = 0, wetOnlyHere = 0, wetOnlyGame = 0, dSum = 0, dN = 0, dMax = 0;
for (let j = 0; j < old.nz; j++) for (let i = 0; i < old.nx; i++) {
  cells++;
  const a = legacy.water[j][i], b = old.water[j][i];
  if (a === b) same++; else if (a === '1') wetOnlyHere++; else wetOnlyGame++;
  if (a === '1' && b === '1') { const e = Math.abs(legacy.depth[j][i] - old.depth[j][i]); dSum += e; dN++; dMax = Math.max(dMax, e); }
}
const agreement = { cells, sameWater: same, percent: +(100 * same / cells).toFixed(2), waterOnlyByTerrain: wetOnlyHere, waterOnlyInGame: wetOnlyGame, meanDepthDifferenceM: +(dSum / dN).toFixed(2), maxDepthDifferenceM: +dMax.toFixed(1) };
const pkg = JSON.parse(readFileSync(join(app, 'public/world/moanara/coast.json'), 'utf8'));
applyMoanaraLayout(WORLD, pkg);
const T = new ArchipelagoTerrainData(pkg);
const m = sample(T, grid);
const out = {
  note: `Depths of the home water of the Moanara Isles, from the terrain of branch bodyarcade-tidewater-archipelago (${process.argv[3] ?? 'commit not given'}) reckoned in Node on ${new Date().toISOString().slice(0, 10)}: depth = -height, water = seabed at least ${MIN_SWIM_DEPTH} m down. NOT read from the running game (reef structures and the swim simulation's kept-clear circles are not in it). The same reckoning for the original island agrees with bay-depth-8m.json as recorded in "agreement".`,
  agreement, ...grid, lighthouse: WORLD.lighthouse ? { x: WORLD.lighthouse.x, z: WORLD.lighthouse.z } : null, depth: m.depth, water: m.water,
};
writeFileSync(join(HERE, 'bay-depth-moanara-8m.json'), JSON.stringify(out));
console.log(JSON.stringify({ agreement, lighthouse: out.lighthouse, wetCells: m.water.join('').split('1').length - 1 }));
