// The real bay with no page (Tidewater 08): Tidewater's own terrain and reef and the scenery
// additions' deterministic placement, for laying out scenery and for tests of it. The same
// construction test/unit.ts and the headless survey use. Nothing here needs a GPU.
(globalThis as unknown as { GPUBufferUsage: unknown }).GPUBufferUsage = { STORAGE: 1, COPY_DST: 2, COPY_SRC: 4, VERTEX: 8, INDEX: 16, INDIRECT: 32, UNIFORM: 64 };

export interface Rec { x: number; y: number; z: number; yaw?: number; pitch?: number; roll?: number; s: number | number[]; rnd?: number; noField?: boolean }
export interface Placed { models?: Record<string, Rec[]>; [k: string]: unknown }
export interface BayWorld {
  terrain: { size: number; origin: number; heightAt(x: number, z: number): number };
  reef: { structureAt(x: number, z: number): number; floorHeightAt(x: number, z: number): number };
  additions: { placed: Record<string, Placed>; enabled: Record<string, boolean>; categories: Map<string, unknown>; structureAt(x: number, z: number): number; [k: string]: unknown };
  WORLD: Record<string, unknown>;
  /** the seabed and Tidewater's own reef */
  bare(x: number, z: number): number;
}

const cache = new Map<string, BayWorld>();

/** `query`: the page's URL query, as the additions read it (noArcade, original, additions=…) */
export async function bayWorld(query = '', vegetation: { records: Record<string, unknown[]> } | null = null): Promise<BayWorld> {
  const hit = vegetation ? undefined : cache.get(query);
  if (hit) return hit;
  const { WORLD } = await import('../../../vendor/tidewater/src/world/WorldLayout.js');
  const { Reef } = await import('../../../vendor/tidewater/src/world/Reef.js');
  const { mulberry32, Noise2D } = await import('../../../vendor/tidewater/src/util/Noise.js');
  const { TerrainData } = await import('../../../vendor/tidewater/src/world/TerrainData.js');
  const { SceneryAdditions } = await import('../../../src/additions/SceneryAdditions.js');
  const first = cache.values().next().value as BayWorld | undefined;
  const T = first ? first.terrain : (new TerrainData() as BayWorld['terrain']);
  let reef = first ? first.reef : null;
  if (!reef) {
    const r = Object.create(Reef.prototype);
    r.terrain = T; r.center = WORLD.reef.center.clone(); r.radius = WORLD.reef.radius;
    r.rng = mulberry32(20260923); r.noise = new Noise2D(4242); r.noise2 = new Noise2D(977); r.timings = {};
    r.buildKinds(); r.initFields(); r.items = { hard: [], soft: [] }; r.placeLayers();
    reef = r as BayWorld['reef'];
  }
  const app = { scene: { add() {} }, qs: new URLSearchParams(query), terrainData: T, reef, colliders: null, debris: null, terrainGPU: null, shoreField: null, vegetation };
  const additions = new SceneryAdditions(app) as unknown as BayWorld['additions'];
  const w: BayWorld = { terrain: T, reef: reef!, additions, WORLD: WORLD as unknown as Record<string, unknown>, bare: (x, z) => Math.max(T.heightAt(x, z), reef!.structureAt(x, z)) };
  if (!vegetation) cache.set(query, w);
  return w;
}
