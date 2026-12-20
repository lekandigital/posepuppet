// The real bay, built without a page (Tidewater 19): Tidewater's own terrain and reef, the scenery
// additions' deterministic placement, the imported models' real triangles read with the engine's own
// glTF reader, and the additions' own max-height structure fields rasterised from them exactly as
// SceneryAdditions.load() does in the page. On top of that: the dolphin's own world sampler, swim
// simulation and obstacle correction.
//
// So a route swum here meets the same ground, the same columns and the same contact surfaces as a
// route swum in the browser on the original island, to the last decimal, with a clock that is a
// counter. What is not here: the renderer, the camera's GPU waterline, Tidewater's static colliders
// (the pier and the village: none of them is within 70 m of the ruins).
//
// The Moanara world builds its terrain from classes on another branch; a trial tree that holds that
// branch runs this same file (terrainFor() picks the world the tree offers).

(globalThis as unknown as { GPUBufferUsage: unknown }).GPUBufferUsage = { STORAGE: 1, COPY_DST: 2, COPY_SRC: 4, VERTEX: 8, INDEX: 16, INDIRECT: 32, UNIFORM: 64 };

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseGLB } from '../../../vendor/tidewater/src/engine/loaders/GLTF.js';
import { Matrix4, Quaternion, Vector3 } from '../../../vendor/tidewater/src/engine/index.js';
import { TidewaterWorldSampler, TidewaterObstacles, type CollidersLike } from '../../../src/dolphin/tidewaterWorld';
import { SolidSet, buildSolidNow, type SolidGrid, type TriSource } from '../../../src/arcade/underwater/solids';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, '..', '..', '..');

export interface CpuModel {
  id: string;
  ready: true;
  lods: TriSource[][];
  bounds: { min: number[]; max: number[] };
  center: Vector3;
  radius: number;
  triangles(lod?: number): TriSource[];
}

/** a converted GLB's triangles per level of detail, as GLBScenery.SceneryModel.load() reads them (no materials, no GPU) */
export function loadModelCPU(id: string): CpuModel {
  const buf = readFileSync(resolve(APP, 'public', 'models', 'additions', id + '.glb'));
  const g = parseGLB(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)) as {
    roots: number[]; nodes: { name: string; t: number[]; r: number[]; s: number[]; mesh: number }[];
    meshes: { attributes: { POSITION?: { array: ArrayLike<number> } }; indices?: ArrayLike<number> }[][];
  };
  const roots = g.roots.map((i) => g.nodes[i]!).filter((n) => /^LOD\d+$/.test(n.name)).sort((a, b) => a.name.localeCompare(b.name));
  if (!roots.length) throw new Error(id + ': no LOD nodes');
  const m4 = new Matrix4(), q = new Quaternion(), tv = new Vector3(), sv = new Vector3();
  const lods: TriSource[][] = [];
  let min: number[] | null = null, max: number[] | null = null;
  for (const node of roots) {
    (m4 as unknown as { compose(t: unknown, r: unknown, s: unknown): void }).compose((tv as unknown as { set(...a: number[]): unknown }).set(...node.t), (q as unknown as { set(...a: number[]): unknown }).set(...node.r), (sv as unknown as { set(...a: number[]): unknown }).set(...node.s));
    const e = (m4 as unknown as { elements: number[] }).elements;
    const identity = e.every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-6);
    const prims: TriSource[] = [];
    for (const p of g.meshes[node.mesh] || []) {
      if (!p.attributes.POSITION) continue;
      const src = p.attributes.POSITION.array;
      const pos = new Float32Array(src.length);
      for (let i = 0; i < src.length; i += 3) {
        const x = src[i]!, y = src[i + 1]!, z = src[i + 2]!;
        if (identity) { pos[i] = x; pos[i + 1] = y; pos[i + 2] = z; } else {
          pos[i] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!; pos[i + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!; pos[i + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
        }
      }
      prims.push({ pos, idx: p.indices ?? null });
      if (node === roots[0]) for (let i = 0; i < pos.length; i += 3) {
        if (!min || !max) { min = [pos[i]!, pos[i + 1]!, pos[i + 2]!]; max = [pos[i]!, pos[i + 1]!, pos[i + 2]!]; continue; }
        for (let k = 0; k < 3; k++) { if (pos[i + k]! < min[k]!) min[k] = pos[i + k]!; if (pos[i + k]! > max[k]!) max[k] = pos[i + k]!; }
      }
    }
    lods.push(prims);
  }
  const mn = min!, mx = max!;
  return {
    id, ready: true, lods, bounds: { min: mn, max: mx },
    center: new Vector3((mn[0]! + mx[0]!) / 2, (mn[1]! + mx[1]!) / 2, (mn[2]! + mx[2]!) / 2),
    radius: Math.hypot(mx[0]! - mn[0]!, mx[1]! - mn[1]!, mx[2]! - mn[2]!) / 2,
    triangles(lod = 0) { return this.lods[Math.min(lod, this.lods.length - 1)]!; },
  };
}

export interface PlacedRecord { x: number; y: number; z: number; yaw?: number; pitch?: number; roll?: number; s: number | number[]; matrix: { elements: number[] }; center: Vector3; radius: number }
export interface World {
  name: string;
  terrain: { size: number; origin: number; heightAt(x: number, z: number): number };
  reef: { structureAt(x: number, z: number): number; floorHeightAt(x: number, z: number): number };
  additions: {
    placed: Record<string, { models?: Record<string, PlacedRecord[]>; columns?: number[][]; temple?: { x: number; z: number } | null; ruin?: { x: number; z: number } | null; hull?: { x: number; y: number; z: number } }>;
    enabled: Record<string, boolean>;
    categories: Map<string, { def: { id: string }; field: { at(x: number, z: number): number; top: number } | null; models: { model: CpuModel; instances: PlacedRecord[] }[] }>;
    ground: { structureAt(x: number, z: number): number };
    structureAt(x: number, z: number): number;
    setCategory(id: string, on: boolean): void;
  };
  categoryIds: string[];
  models: Map<string, CpuModel>;
  solidIds: Set<string>;
  /** the seabed and Tidewater's own reef: the ground without the additions' structures */
  bareGround(x: number, z: number): number;
  colliders: CollidersLike;
  dock: { x: number; z: number; heading: number };
  ms: { terrain: number; placement: number; fields: number };
}

let cached: World | null = null;

/** The original island (the world every game branch runs on unless it holds the Moanara branch). */
export async function buildWorld(): Promise<World> {
  if (cached) return cached;
  const t0 = performance.now();
  const { WORLD } = await import('../../../vendor/tidewater/src/world/WorldLayout.js');
  const { Reef } = await import('../../../vendor/tidewater/src/world/Reef.js');
  const { mulberry32, Noise2D } = await import('../../../vendor/tidewater/src/util/Noise.js');
  const { SceneryAdditions, MODELS, ADDITION_CATEGORIES } = await import('../../../src/additions/SceneryAdditions.js');
  const { StructureField, recordMatrix } = await import('../../../src/additions/GLBScenery.js');
  // the world this tree offers: the Moanara Isles where the archipelago branch is present (a trial tree), else
  // the original island. TW_WORLD=legacy asks for the original island in a tree that has both.
  let name = 'legacy';
  let T: World['terrain'];
  let ReefClass = Reef;
  const layoutFile = resolve(APP, 'src', 'archipelago', 'layout.js');
  if (existsSync(layoutFile) && process.env.TW_WORLD !== 'legacy') {
    // (paths in variables: this tree's own type check must not look for files only a trial tree has)
    const lay = await import(layoutFile) as { applyMoanaraLayout(W: unknown, pkg: unknown): void; COAST_URL?: string };
    const terr = await import(resolve(APP, 'src', 'archipelago', 'ArchipelagoTerrainData.js')) as { ArchipelagoTerrainData: new (pkg: unknown) => World['terrain'] };
    const rf = await import(resolve(APP, 'src', 'archipelago', 'ArchipelagoReef.js')) as { ArchipelagoReef: typeof Reef };
    const pkg = JSON.parse(readFileSync(resolve(APP, 'public', lay.COAST_URL ?? 'archipelago/coast.json'), 'utf8'));
    lay.applyMoanaraLayout(WORLD, pkg); // (moves the reef and widens the domain, as DolphinApp does before anything reads WORLD)
    T = new terr.ArchipelagoTerrainData(pkg);
    ReefClass = rf.ArchipelagoReef;
    name = 'moanara';
  } else {
    const { TerrainData } = await import('../../../vendor/tidewater/src/world/TerrainData.js');
    T = new TerrainData() as World['terrain'];
  }
  const tTerrain = performance.now() - t0;
  // the reef's solid structures, as the headless survey and test/unit.ts build them
  const reef = Object.create(ReefClass.prototype);
  reef.terrain = T; reef.center = WORLD.reef.center.clone(); reef.radius = WORLD.reef.radius;
  reef.rng = mulberry32(20260923); reef.noise = new Noise2D(4242); reef.noise2 = new Noise2D(977); reef.timings = {};
  reef.buildKinds(); reef.initFields(); reef.items = { hard: [], soft: [] }; reef.placeLayers();
  const t1 = performance.now();
  const app = { scene: { add() {} }, qs: new URLSearchParams(''), terrainData: T, reef, colliders: null, debris: null, terrainGPU: null, shoreField: null };
  const additions = new SceneryAdditions(app) as unknown as World['additions'];
  const tPlace = performance.now() - t1;
  // ---- the structure fields, as SceneryAdditions.load() makes them once the models are in
  const t2 = performance.now();
  const models = new Map<string, CpuModel>();
  const solidIds = new Set<string>();
  const model = (id: string): CpuModel => { if (!models.has(id)) models.set(id, loadModelCPU(id)); return models.get(id)!; };
  const c3 = new Vector3();
  for (const c of ADDITION_CATEGORIES as { id: string }[]) {
    const P = additions.placed[c.id]!;
    const cat = { def: c, field: null as null | { at(x: number, z: number): number; top: number; stamp(m: unknown, mat: unknown, lod: number): void }, models: [] as { model: CpuModel; instances: PlacedRecord[] }[] };
    additions.categories.set(c.id, cat);
    for (const id in P.models || {}) {
      const def = (MODELS as Record<string, { solid?: boolean }>)[id]!;
      if (!def.solid) continue; // (only the solid ones matter to contact; the plants are never loaded here)
      solidIds.add(id);
      const M = model(id);
      const instances = P.models![id]!;
      for (const r of instances) {
        r.matrix = recordMatrix(r) as unknown as PlacedRecord['matrix'];
        const s = Array.isArray(r.s) ? Math.max(...r.s) : (r.s ?? 1);
        r.radius = M.radius * s;
        r.center = (c3 as unknown as { copy(v: unknown): { applyMatrix4(m: unknown): { clone(): Vector3 } } }).copy(M.center).applyMatrix4(r.matrix).clone();
      }
      cat.models.push({ model: M, instances });
    }
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const mi of cat.models) for (const r of mi.instances) { x0 = Math.min(x0, r.center.x - r.radius); z0 = Math.min(z0, r.center.z - r.radius); x1 = Math.max(x1, r.center.x + r.radius); z1 = Math.max(z1, r.center.z + r.radius); }
    if (!cat.models.length || !Number.isFinite(x0)) continue;
    const field = new StructureField(x0 - 1, z0 - 1, x1 + 1, z1 + 1, 0.25);
    for (const mi of cat.models) for (const r of mi.instances) field.stamp(mi.model, r.matrix, 1);
    cat.field = field;
  }
  const tFields = performance.now() - t2;
  const colliders: CollidersLike = { boxes: [], cylinders: [], resolveCapsule: () => false, raycast: () => Infinity };
  cached = {
    name, terrain: T, reef, additions, categoryIds: (ADDITION_CATEGORIES as { id: string }[]).map((c) => c.id), models, solidIds,
    bareGround: (x, z) => Math.max(T.heightAt(x, z), reef.structureAt(x, z)),
    colliders,
    dock: { x: WORLD.boatDock.position.x, z: WORLD.boatDock.position.z, heading: WORLD.boatDock.heading },
    ms: { terrain: tTerrain, placement: tPlace, fields: tFields },
  };
  return cached;
}

/** the dolphin's own sampler over a world's composite ground (what the page builds in DolphinPlayer) */
export function samplerFor(w: World): TidewaterWorldSampler {
  return new TidewaterWorldSampler(w.terrain, w.additions.ground, [{ x: w.dock.x, z: w.dock.z, r: Math.hypot(4.6 + 1.5, 1.4 + 1.5) }]);
}
export function obstaclesFor(w: World): TidewaterObstacles {
  const o = new TidewaterObstacles(w.colliders);
  o.addBox(w.dock.x, w.dock.z, 1.4 + 1.5, 4.6 + 1.5, w.dock.heading, -3, 3, 'boatDock');
  return o;
}

/** every solid instance's grid, built from the triangles that are drawn up close */
export function solidsFor(w: World, o: { cell?: number; band?: number; lod?: number; only?: string[] } = {}): { set: SolidSet; grids: SolidGrid[]; ms: number } {
  const set = new SolidSet();
  const grids: SolidGrid[] = [];
  const t0 = performance.now();
  w.categoryIds.forEach((cid, gi) => {
    if (o.only && !o.only.includes(cid)) return;
    const cat = w.additions.categories.get(cid);
    if (!cat) return;
    for (const mi of cat.models) mi.instances.forEach((r, ri) => {
      const g = buildSolidNow(mi.model.triangles(o.lod ?? 0), r.matrix.elements, { id: `${cid}/${mi.model.id}#${ri}`, group: gi, cell: o.cell, band: o.band, groundAt: w.bareGround });
      set.add(g);
      grids.push(g);
    });
    set.setGroup(gi, !!w.additions.enabled[cid]);
  });
  return { set, grids, ms: performance.now() - t0 };
}
