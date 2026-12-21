// The places and the first route of this tree's world as JSON for the map (Tidewater 08): .local/map/render.py reads it.
//   npx tsx test/arcade/bay/_mapData.ts <out.json>       (a trial tree gives its own world through the stage; this branch alone gives the original island)
import { writeFileSync } from 'node:fs';
import { bayWorld } from './_world';
import { bayStage } from './_stage';
import { surveyBay } from '../../../src/arcade/world/bay/sites';
import { layRoute } from '../../../src/arcade/world/bay/route';
import { tidewaterPlaces } from '../../../src/arcade/play/Places';
const out = process.argv[2] ?? '/dev/stdout';
const S = await bayStage();
let places, route, sites, lamp, world = 'legacy';
if (S) { places = S.places; route = S.route; sites = S.sites; lamp = S.lamp; world = S.worldName; }
else {
  const w = await bayWorld('');
  const A = w.additions as unknown as { loaded(id: string): boolean; categories: Map<string, unknown> };
  A.loaded = () => true;
  for (const id of Object.keys(w.additions.placed)) if (!A.categories.has(id)) A.categories.set(id, { def: { id, rationale: '' }, models: [], swimmers: [], fish: [], scan: null, field: null, instances: [], group: { visible: true } });
  const W = w.WORLD as { pier: { x: number; zEnd: number; zStart: number }; boatDock: { position: { x: number; y: number; z: number } }; start: { position: { x: number; y: number; z: number } } };
  const s = surveyBay({ additions: A as never, terrain: w.terrain, pier: W.pier, dock: W.boatDock.position });
  sites = s.sites; lamp = s.lamp;
  route = layRoute(sites, lamp, (x, z) => -w.terrain.heightAt(x, z));
  // the humpback is a place that moves (number 8 in the game's list): a stand-in keeps her number on the map
  places = tidewaterPlaces({ additions: A as never, whale: { brain: { position: null } } as never, world: { boatDock: W.boatDock.position, pier: W.pier, start: W.start.position }, sites });
}
const points: Record<string, [number, number]> = {};
places.forEach((p, i) => { if (p.id !== 'whale') points[`${i + 1} ${p.name.replace(/^The /, '')}`] = [p.x, p.z]; });
const sh = (sites as { shoal?: { x: number; z: number } }).shoal;
if (sh) points['(shoal)'] = [sh.x, sh.z];
const lines: Record<string, [number, number][]> = {};
if (route) lines.route = [[route.start.x, route.start.z], ...route.legs.map((l) => [l.x, l.z] as [number, number])];
writeFileSync(out, JSON.stringify({ world, points, lines, lamp, sites, places: places.map((p) => ({ id: p.id, name: p.name, moves: !!p.follow, x: Math.round(p.x), y: Math.round(p.y * 10) / 10, z: Math.round(p.z), r: p.radius, chapter: p.chapter ?? null, text: p.text, silhouette: p.silhouette, reason: p.reason, finish: p.finish ?? null })), route }, null, 1));
console.error(`map data for ${world}: ${places.length} places${route ? ', route ' + route.length + ' m' : ''}`);
