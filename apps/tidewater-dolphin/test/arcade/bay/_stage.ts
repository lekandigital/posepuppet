// The bay with stone in it, for the offline player (Tidewater 08). ONLY in a tree that also holds 19
// Underwater's layer (a trial merge of game/08-bay with game/19-underwater): there this builds the
// real bay as 19's own _world.ts does, adds 08's categories to it exactly as SceneryAdditions.load()
// would (their solid instances, their max-height fields, the cut-off of a category that stands out of
// the water), and makes 19's signed-distance volumes of every solid instance. In a tree without 19's
// layer bayStage() answers null and the tests that need it say so and pass nothing off as tested.
//
// (The files of 19's that are read are reached through paths held in variables, so that this tree's
// own type check does not look for files only a trial tree has.)
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { surveyBay } from '../../../src/arcade/world/bay/sites';
import { layRoute, namedStarts, type BayRoute } from '../../../src/arcade/world/bay/route';
import { tidewaterPlaces, type BayPlace, type BaySites } from '../../../src/arcade/play/Places';
import { Places } from '../../../src/arcade/kernel/places';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, '..', '..', '..');
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export interface BayStage {
  worldName: string;
  w: Any;
  set: Any;
  sites: BaySites;
  lamp: { x: number; y: number; z: number } | null;
  route: BayRoute | null;
  places: BayPlace[];
  map: Record<string, unknown>;
  /** an offline world for 19's playOffline; `deep: false` is the build without 19's layer (max-height fields only) */
  world(o?: { deep?: boolean; start?: string | { x: number; y: number; z: number; yaw: number } }): Any;
  starts: Record<string, { x: number; z: number; psi: number }>;
  /** wrap a policy function so that the kernel's own arrival detector speaks on its bus, as the page's does */
  withArrivals(policy: (s: Any, t: number, mem: Any) => Any): (s: Any, t: number, mem: Any) => Any;
  playOffline: (pol: Any, o: Any) => Any;
}

let stage: BayStage | null | undefined;

export async function bayStage(): Promise<BayStage | null> {
  if (stage !== undefined) return stage;
  const solidsFile = resolve(APP, 'src', 'arcade', 'underwater', 'solids.ts');
  const worldFile = resolve(APP, 'test', 'arcade', 'underwater', '_world.ts');
  const loopFile = resolve(APP, 'test', 'arcade', 'verb', '_loop.ts');
  if (!existsSync(solidsFile) || !existsSync(worldFile) || !existsSync(loopFile)) { stage = null; return null; }
  const W: Any = await import(worldFile);
  const loop: Any = await import(loopFile);
  const cam: Any = await import(resolve(APP, 'src', 'arcade', 'underwater', 'camera.ts'));
  const tw: Any = await import(resolve(APP, 'src', 'dolphin', 'tidewaterWorld.ts'));
  const rig: Any = await import(resolve(APP, 'src', 'dolphin', 'cameraRig.ts'));
  // the body's own spheres ([along the nose, up, radius]), for measuring it against stone from OUTSIDE the simulation
  const simMod: Any = await import(resolve(APP, 'src', 'dolphin', 'sim.ts'));
  const BODY: number[][] = (simMod.DEEP_SIM && simMod.DEEP_SIM.BODY) || [];
  const { BAY_CATEGORIES, TOP_LIMIT }: Any = await import('../../../src/additions/BayScenery.js');
  const { MODELS }: Any = await import('../../../src/additions/SceneryAdditions.js');
  const { StructureField, recordMatrix }: Any = await import('../../../src/additions/GLBScenery.js');
  const { Vector3 }: Any = await import('../../../vendor/tidewater/src/engine/index.js');
  const { WORLD }: Any = await import('../../../vendor/tidewater/src/world/WorldLayout.js');
  const w: Any = await W.buildWorld();
  // ---- 08's categories, as SceneryAdditions.load() makes them once the models are in
  const c3 = new Vector3();
  for (const c of BAY_CATEGORIES) {
    const P = w.additions.placed[c.id];
    if (!P || w.additions.categories.has(c.id)) continue;
    const cat: Any = { def: c, field: null, models: [], swimmers: [], scan: null };
    w.additions.categories.set(c.id, cat);
    w.categoryIds.push(c.id);
    for (const id in P.models || {}) {
      if (!MODELS[id].solid) continue;
      w.solidIds.add(id);
      if (!w.models.has(id)) w.models.set(id, W.loadModelCPU(id));
      const M = w.models.get(id);
      const instances = P.models[id];
      for (const r of instances) {
        r.matrix = recordMatrix(r);
        const s = Array.isArray(r.s) ? Math.max(...r.s) : (r.s ?? 1);
        r.radius = M.radius * s;
        r.center = c3.copy(M.center).applyMatrix4(r.matrix).clone();
      }
      cat.models.push({ model: M, instances });
    }
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const mi of cat.models) for (const r of mi.instances) { x0 = Math.min(x0, r.center.x - r.radius); z0 = Math.min(z0, r.center.z - r.radius); x1 = Math.max(x1, r.center.x + r.radius); z1 = Math.max(z1, r.center.z + r.radius); }
    if (!cat.models.length || !Number.isFinite(x0)) continue;
    const field = new StructureField(x0 - 1, z0 - 1, x1 + 1, z1 + 1, 0.25);
    for (const mi of cat.models) for (const r of mi.instances) field.stamp(mi.model, r.matrix, 1);
    if (c.capField) { const d = field.data; for (let k = 0; k < d.length; k++) if (d[k] > TOP_LIMIT) d[k] = TOP_LIMIT; if (field.top > TOP_LIMIT) field.top = TOP_LIMIT; }
    cat.field = field;
  }
  // (every category counts as in the page here)
  w.additions.loaded = (id: string): boolean => w.additions.categories.has(id);
  const sampler = W.samplerFor(w);
  const { set } = W.solidsFor(w);
  const deep = { groundAt: w.bareGround, solid: (x: number, y: number, z: number, out: Any) => set.sample(x, y, z, out) };
  const { sites, lamp } = surveyBay({ additions: w.additions, terrain: w.terrain, pier: WORLD.pier, dock: WORLD.boatDock.position });
  const route = layRoute(sites, lamp, (x, z) => -w.terrain.heightAt(x, z));
  const places = tidewaterPlaces({ additions: w.additions, whale: null, world: { boatDock: WORLD.boatDock.position, pier: WORLD.pier, start: WORLD.start.position }, sites });
  const r1 = (v: number): number => Math.round(v * 10) / 10;
  const starts = namedStarts(sites, route, (x, z) => -w.terrain.heightAt(x, z));
  const map = {
    places: places.map((p) => ({ id: p.id, name: p.name, chapter: p.chapter ?? null, r: p.radius, x: r1(p.x), y: r1(p.y), z: r1(p.z), moves: !!p.follow })),
    sites, lamp, route, starts,
    finishes: places.filter((p) => p.finish).map((p) => ({ id: p.id, name: p.name, x: r1(p.x), z: r1(p.z), face: p.finish!.face, hours: p.finish!.hours, line: p.finish!.line })),
  };
  const n = { x: 0, y: 0, z: 0 };
  stage = {
    worldName: w.name, w, set, sites, lamp, route, places, map, starts,
    playOffline: loop.playOffline,
    world(o = {}) {
      const on = o.deep !== false;
      const bed = new tw.TidewaterCameraCollision(on ? { terrain: w.terrain, terrainHeight: w.bareGround } : sampler, w.colliders, rig.RIG.COLLISION_RADIUS, 5);
      const deepCam = on ? new cam.DeepCameraCollision(bed, deep.solid) : null;
      const c: Any = { minEyeStone: Infinity, minEyeBed: Infinity, minBoom: 1, frames: 0, eyeInStone: 0, minBodyStone: Infinity, bodyInStone: 0, airFrames: 0, airInStone: 0, airMinBodyStone: Infinity };
      const named = typeof o.start === 'string' ? starts[o.start] : null;
      const st = named ?? (route ? route.start : { x: 0, z: 66, psi: Math.PI });
      return {
        sampler, deep: on ? deep : undefined, obstacles: W.obstaclesFor(w),
        start: o.start && typeof o.start !== 'string' ? o.start : { x: st.x, y: -1.5, z: st.z, yaw: st.psi },
        state: () => ({ bayMap: map, bay: { sites: Object.keys(sites).length } }),
        camera: deepCam ?? bed,
        deepExtra: () => (deepCam ? { cam: { boom: deepCam.lastBoom, eye: deepCam.lastEyeClearM, booms: deepCam.stats.boom, eyes: deepCam.stats.eye, sights: deepCam.stats.sight } } : {}),
        onFrame: (p: { x: number; y: number; z: number }, sim?: Any) => {
          c.frames++;
          // The body against the stone itself, every frame, in the water AND in the air (the simulation's own figure,
          // deep.stone, is not kept in a flight: on 2026-12-25 a leap flew through the sea stack and only the landing
          // showed in it). Each sphere as the simulation places it: forward by the heading and the nose, up by the bank.
          if (sim && BODY.length) {
            const sy = Math.sin(sim.yaw), cy = Math.cos(sim.yaw), sp = Math.sin(sim.pitch), cp = Math.cos(sim.pitch);
            const fx = sy * cp, fy = -sp, fz = cy * cp, cr = Math.cos(sim.roll), sr = Math.sin(sim.roll);
            const ux = sy * sp * cr + cy * sr, uy = cp * cr, uz = cy * sp * cr - sy * sr;
            let least = Infinity;
            for (const b of BODY) { const dd = set.sample(sim.x + fx * b[0]! + ux * b[1]!, sim.y + fy * b[0]! + uy * b[1]!, sim.z + fz * b[0]! + uz * b[1]!, n) - b[2]!; if (dd < least) least = dd; }
            if (least < c.minBodyStone) c.minBodyStone = least;
            if (least < 0) c.bodyInStone++;
            if (sim.phase === 'air') { c.airFrames++; if (least < c.airMinBodyStone) c.airMinBodyStone = least; if (least < 0) c.airInStone++; }
          }
          const d = set.sample(p.x, p.y, p.z, n);
          if (d < c.minEyeStone) c.minEyeStone = d;
          if (d < 0.1) c.eyeInStone++;
          const b = p.y - w.bareGround(p.x, p.z);
          if (b < c.minEyeBed) c.minEyeBed = b;
          if (deepCam && deepCam.lastBoom < c.minBoom) c.minBoom = deepCam.lastBoom;
        },
        cam: c,
      };
    },
    withArrivals(policy) {
      const det = new Places(places);
      let primed = false;
      const mine: Any[] = [];
      return (s, t, mem) => {
        const at = { x: s.x, y: s.y, z: s.z };
        if (!primed) { det.resync(at); primed = true; }
        for (const p of det.update(at).arrived) mine.push({ seq: 0, type: 'place:arrive', t, ms: 0, data: { place: p.id, name: p.name, first: true } });
        // (every look carries the last dozen, as the page's bus does for a while; the swimmer counts an arrival once by its place)
        const bus = [...(s.arcade.bus || []), ...mine.slice(-12)];
        return policy({ ...s, arcade: { ...s.arcade, bus } }, t, mem);
      };
    },
  };
  return stage;
}
