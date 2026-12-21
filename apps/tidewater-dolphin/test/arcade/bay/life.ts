// The animals that notice, as far as they can be checked with no page (Tidewater 08): the layer builds on the
// game's own bird, fish and whale objects without a GPU; what each then does is the vendored code's and is
// looked at in the page. Here: it is constructed against stand-ins of the right shape, the birds it adds are
// Tidewater's own kinds with lanes and circles where the sites are, the fish are handed the swimmer, the
// humpback's offshore loop is water she can swim, the pod is called and let go on the surge's tier.
(globalThis as unknown as { GPUBufferUsage: unknown }).GPUBufferUsage = { STORAGE: 1, COPY_DST: 2, COPY_SRC: 4, VERTEX: 8, INDEX: 16, INDIRECT: 32, UNIFORM: 64 };
import { ok, done } from '../_t';
import { bayWorld } from './_world';
import { Clock } from '../../../src/arcade/kernel/clock';

/* eslint-disable @typescript-eslint/no-explicit-any */
const { BayLife }: any = await import('../../../src/arcade/world/bay/BayLife.js' as string);
const { WhaleBrain }: any = await import('../../../vendor/tidewater/src/world/marine/WhaleBrain.js' as string);
const w = await bayWorld('');
const T = w.terrain;
const P = w.additions.placed as any;
const sites = { stack: P.seaStack.stack, shoal: P.shoal.shoal, buoy: { x: 142, z: 530 } };
const said: [string, number, number][] = [];
const fishSeen: any[] = [];
const brain = new WhaleBrain({ terrain: T });
const pod = [0, 1].map(() => ({ at: null as any, station(x: number, z: number, yaw: number, speed: number, depth: number) { this.at = { x, z, yaw, speed, depth }; }, release() { this.at = null; } }));
let podFree = true;
const app: any = {
  terrainData: T, scene: { add() {} },
  reef: { fish: { update(dt: number, at: any) { fishSeen.push(at); } } },
  wildlife: { birds: { agents: [{ kind: 'gull' }] } },
  additions: { models: new Map(), threat: null },
  whale: { brain },
  arcadeWorld: { crafts: [] },
  arcade: { current: { pod, podFree: () => podFree } },
};
let life: any = null, err = '';
try { life = new BayLife(app, { sites, clock: new Clock(() => new Date(2027, 0, 14, 12)), emit: (what: string, x: number, z: number) => said.push([what, x, z]) }); } catch (e) { err = String((e as Error).stack ?? e).slice(0, 500); }
ok('the layer builds on the game\'s own bird, fish and whale objects', !!life, err || null);
if (!life) done();
const birds = app.wildlife.birds.agents;
const terns = birds.filter((a: any) => a.bay && a.kind === 'tern');
ok('three of Tidewater\'s own terns are added, each patrolling a lane across the shoal at 8 to 13 m', terns.length === 3 && terns.every((a: any) => a.state === 'patrol' && a.lane.x0 < sites.shoal.x && a.lane.x1 > sites.shoal.x && Math.abs(a.lane.z - sites.shoal.z) < 10 && a.lane.y > 8 && a.lane.y < 13 && Math.abs(a.f.z - a.lane.z) < 1e-6), terns.map((a: any) => a.lane));
ok('the birds that were there are untouched', birds[0].kind === 'gull' && !birds[0].bay && birds.length === 4);
// ---- the fish: the swimmer while the dolphin is the player, the camera otherwise
const cam = { position: { x: 10, y: 2, z: 20 } };
life.update(1 / 60, cam, { x: 50, y: -4, z: 60, speed: 4, kind: 'swim', yaw: 0 }, true);
app.reef.fish.update(1 / 60, cam.position);
const a1 = fishSeen[fishSeen.length - 1];
life.update(1 / 60, cam, { x: 50, y: 1, z: 60, speed: 4, kind: 'boat', yaw: 0 }, false);
app.reef.fish.update(1 / 60, cam.position);
const a2 = fishSeen[fishSeen.length - 1];
ok('the reef\'s schools are handed the swimmer while the dolphin is the player, and the camera when it is not; the site fish the same', a1.x === 50 && a1.y === -4 && a1.z === 60 && a2 === cam.position && app.additions.threat === null, { swimmer: [a1.x, a1.y, a1.z] });
// ---- the humpback
const home = { length: brain.length, n: brain.rN };
life.setWhaleDay(false);
let shallow = 99, inBay = 0;
for (let i = 0; i <= brain.rN; i += 8) { const x = brain.rPos[i * 2], z = brain.rPos[i * 2 + 1]; shallow = Math.min(shallow, -T.heightAt(x, z)); if (z < 240) inBay++; }
ok('on a day that is not hers the humpback\'s loop is off the mouth of the bay: never inside it, never in under 8.8 m (the vendored loop\'s own least)', life.state().whale === 'offshore' && inBay === 0 && shallow >= 8.8 && brain.length > 300, { lengthM: Math.round(brain.length), leastDepthM: Math.round(shallow * 10) / 10, at: [Math.round(brain.position.x), Math.round(brain.position.z)] });
let stepped = true;
try { for (let i = 0; i < 600; i++) brain.update(1 / 30, { position: { x: 0, y: 0, z: 0 } }); } catch (e) { stepped = false; err = String(e).slice(0, 200); }
ok('…and she swims it: her own brain steps along it for twenty seconds and stays in that water', stepped && brain.position.z > 240 && Number.isFinite(brain.position.x), stepped ? { at: [Math.round(brain.position.x), Math.round(brain.position.z)] } : err);
life.setWhaleDay(true);
ok('on her day she is back on Tidewater\'s own loop through the bay, table for table', life.state().whale === 'inshore' && brain.length === home.length && brain.rN === home.n);
// ---- the pod
const swim = (tier: number, secs: number, dolphin = true): void => { life.setTier(tier); for (let i = 0; i < secs * 30; i++) life.update(1 / 30, cam, { x: 80, y: -2, z: 150, speed: 6, kind: 'swim', yaw: 1 }, dolphin); };
said.length = 0;
swim(1, 2);
const before = pod.map((p) => p.at);
swim(2, 1);
const joined = pod.map((p) => p.at);
swim(1, 3);
const held = pod.map((p) => p.at);
swim(1, 3);
const gone = pod.map((p) => p.at);
ok('the pod is called alongside when the surge reaches its second tier (one on each quarter, 3 to 6 m off, the swimmer\'s heading and pace), stays through a three-second dip, and is let go after four and a half', before.every((p) => p === null) && joined.every((p: any) => p && Math.hypot(p.x - 80, p.z - 150) > 3 && Math.hypot(p.x - 80, p.z - 150) < 6 && p.yaw === 1 && p.speed === 6) && joined[0].x !== joined[1].x && held.every((p) => p !== null) && gone.every((p) => p === null) && said.some((s) => s[0] === 'pod') && said.some((s) => s[0] === 'pod-leaves'), { said: said.map((s) => s[0]) });
podFree = false;
swim(3, 1);
ok('while an event of 02\'s has the pod it is not called away', pod.every((p) => p.at === null));
podFree = true;
swim(3, 1, false);
ok('nor when the player is not the dolphin', pod.every((p) => p.at === null));
// ---- a boat far out: on most days, the same on the same day, never in a lane
{
  let days = 0, n = 0;
  for (let d = 1; d <= 60; d++) {
    const A: any = { ...app, additions: { models: new Map([['wreck_boat', { ready: true, lods: [{ prims: [] }] }]]), threat: null }, wildlife: { birds: { agents: [] } }, reef: { fish: null } };
    const L = new BayLife(A, { sites, clock: new Clock(() => new Date(2027, 0, d, 12)), emit: () => {} });
    const L2 = new BayLife(A, { sites, clock: new Clock(() => new Date(2027, 0, d, 20)), emit: () => {} });
    n++;
    if (L.boat) { days++; if (!(L.boat.z > 700 && L2.boat && L2.boat.z === L.boat.z && L2.boat.x === L.boat.x)) days = -999; }
    else if (L2.boat) days = -999;
  }
  ok('a boat is out on most days and not on every day, far beyond the far buoy, and the same boat all that day', days > n * 0.55 && days < n * 0.9, { daysOutOfSixty: days });
}
// ---- a boat whose model is still loading when the layer is built (found in the page on 2026-12-21: `boat: null` in
// every build, because the layer asked once, at install)
{
  let boatDay = 0;
  for (let d = 1; d <= 60 && !boatDay; d++) {
    const A: any = { ...app, additions: { models: new Map([['wreck_boat', { ready: true, lods: [{ prims: [] }] }]]), threat: null }, wildlife: { birds: { agents: [] } }, reef: { fish: null } };
    if (new BayLife(A, { sites, clock: new Clock(() => new Date(2027, 0, d, 12)), emit: () => {} }).boat) boatDay = d;
  }
  const late: any = { ready: false, lods: [] };
  const A: any = { ...app, additions: { models: new Map([['wreck_boat', late]]), threat: null }, wildlife: { birds: { agents: [] } }, reef: { fish: null } };
  const L = new BayLife(A, { sites, clock: new Clock(() => new Date(2027, 0, boatDay, 12)), emit: () => {} });
  const before = L.boat, sBefore = L.state().boatDay;
  for (let i = 0; i < 90; i++) L.update(1 / 30, cam, null, false);
  const waiting = L.boat;
  late.ready = true; late.lods = [{ prims: [] }];
  for (let i = 0; i < 90; i++) L.update(1 / 30, cam, null, false);
  ok('a boat whose model is not in yet is not made, is waited for, and is made when it is in', boatDay > 0 && before === null && sBefore === null && waiting === null && !!L.boat && L.state().boatDay === true, { boatDay, boat: L.state().boat });
}
// ---- the sites the game itself finds (world/bay/sites.ts), not ones written here: the shoal must be among them,
// or no tern is ever added (found in the page on 2026-12-21: `terns: []`; this file had been handing the shoal in by hand)
{
  const { surveyBay }: any = await import('../../../src/arcade/world/bay/sites');
  const A: any = w.additions;
  A.loaded = () => true;
  for (const id of Object.keys(A.placed)) if (!A.categories.has(id)) A.categories.set(id, { def: { id, rationale: '' }, models: [], swimmers: [], fish: [], scan: null, field: null, instances: [], group: { visible: true } });
  const W: any = w.WORLD;
  const found = surveyBay({ additions: A, terrain: T, pier: W.pier, dock: W.boatDock.position }).sites;
  const B: any = { ...app, wildlife: { birds: { agents: [] } }, reef: { fish: null } };
  const L = new BayLife(B, { sites: found, clock: new Clock(() => new Date(2027, 0, 14, 12)), emit: () => {} });
  ok('the bay\'s own survey gives the shoal, and a layer built from it has its three terns', !!found.shoal && found.shoal.x === P.shoal.shoal.x && found.shoal.z === P.shoal.shoal.z && L.state().terns.length === 3, { shoal: found.shoal, terns: L.state().terns });
  A.loaded = (id: string) => id !== 'shoal';
  ok('and with the shoal switched off there is no shoal site and no tern', !surveyBay({ additions: A, terrain: T, pier: W.pier, dock: W.boatDock.position }).sites.shoal);
}
ok('with no shoal, no whale and no birds the layer still builds and does nothing', (() => { try { const L = new BayLife({ terrainData: T, scene: { add() {} } }, { sites: {}, clock: new Clock(), emit: () => {} }); L.update(0.016, cam, null, false); return L.state().terns.length === 0; } catch { return false; } })());
done();
