// From the scenery additions to solid volumes (Tidewater 19): which instances, in what order, a few
// milliseconds a frame, and the ground that goes with them. Pure (no engine, no page): the additions
// are read through the handful of members listed in AdditionsLike and never written.
//
// Cold start (2026-12-22). A structure's volume takes a few slices of work to build (2 to 50 slices of 400
// triangles; the whole bay about 500: 0.9 s of work in node on the Mac, 2.4 to 3.8 s in the page on the box under
// load). Until its volume is there, the category's max-height field answers for it, as ground: solid, and never
// passed through, but a block (no doorway, nothing to swim under). So what matters is that a structure is whole
// before the dolphin is at it:
//   - each structure's volume takes over the moment it is built (not when its whole category is), and the field
//     goes on answering only where a structure that is not built yet stands;
//   - the structure nearest the swimmer is built first;
//   - the pace follows the clock (a share of the frame), is higher before the player has the dolphin and higher
//     again while unbuilt stone is near.

import { SolidSet, buildSolid, type SolidGrid, type TriSource } from './solids';

export interface AdditionsLike {
  categories: Map<string, {
    def: { id: string };
    field: { at(x: number, z: number): number } | null;
    models: { model: { id: string; ready: boolean; triangles(lod?: number): TriSource[] }; instances: { matrix?: { elements: ArrayLike<number> } }[] }[];
  }>;
  enabled: Record<string, boolean>;
}
export interface GroundLike { heightAt(x: number, z: number): number }
export interface ReefLike { structureAt(x: number, z: number): number }

/** a structure to build; x0…z1 is where its category's field can be its doing: its plan box and FOOT_M around it */
interface Job { id: string; category: string; group: number; sources: TriSource[]; matrix: ArrayLike<number>; x0: number; z0: number; x1: number; z1: number; started?: boolean; built?: boolean }
interface Cat { id: string; group: number; field: { at(x: number, z: number): number } | null; pending: Job[]; jobs: number }

/**
 * Metres around a structure's plan box within which its category's field may be its doing. The field's cells are
 * 0.25 m; a vertex marks the cell it rounds to (0.125), a triangle the cells its box touches (0.25), and a
 * question is answered with the highest of the four cells around it (0.25): 0.5 m at the most. The rest is to spare.
 */
export const FOOT_M = 0.75;
/** the plan box of an instance: every vertex of the level of detail its volume is built from and of the one the field was */
function footprint(model: { triangles(lod?: number): TriSource[] }, e: ArrayLike<number>): { x0: number; z0: number; x1: number; z1: number } {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const lod of [0, 1]) for (const s of model.triangles(lod)) {
    const p = s.pos;
    for (let i = 0; i + 2 < p.length; i += 3) {
      const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!;
      const wx = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, wz = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
      if (wx < x0) x0 = wx; if (wx > x1) x1 = wx; if (wz < z0) z0 = wz; if (wz > z1) z1 = wz;
    }
  }
  return { x0: x0 - FOOT_M, z0: z0 - FOOT_M, x1: x1 + FOOT_M, z1: z1 + FOOT_M };
}
const footDist = (j: Job, x: number, z: number): number => Math.hypot(Math.max(j.x0 - x, 0, x - j.x1), Math.max(j.z0 - z, 0, z - j.z1));

/** The building's share of a frame (Tidewater 19, 2026-12-22). Milliseconds, metres. */
export const BUILD = {
  MS: 3,            // a frame's building at the least
  SHARE: 0.2,       // …and this share of the frame's own length where that is more: a page that draws thirty frames a
                    // second then builds as fast BY THE CLOCK as one that draws sixty (at 3 ms a frame it took twice as
                    // long, and the dolphin swims as fast either way)
  IDLE_MS: 8,       // before the player has the dolphin (the start screen, the standing start): nothing is being played
  URGENT_M: 30,     // stone with no volume yet this near the dolphin…
  URGENT_MS: 12,    // …is built at this a frame: a few slow frames, not a column met as a block
} as const;
/** how long to build this frame: `frameMs` the frame's length, `controlled` the player has the dolphin, `nearM` the nearest solid thing with no volume yet */
export function buildBudgetMs(o: { frameMs: number; controlled: boolean; nearM: number }): number {
  if (!o.controlled) return BUILD.IDLE_MS;
  if (o.nearM < BUILD.URGENT_M) return BUILD.URGENT_MS;
  return Math.max(BUILD.MS, o.frameMs * BUILD.SHARE);
}

/**
 * Builds every solid instance's grid and puts each in use the moment it is built. A category's own max-height
 * field goes on answering as ground (ground()) wherever a structure of it that is NOT built yet stands, and
 * nowhere else: so a structure is never unmet (its field or its volume is always there), and what is built is
 * met as what it is (its doorway open, its roof to swim under) without waiting for the rest of its category.
 * Where a built structure and an unbuilt one overlap in plan the field still answers (it is the higher of the
 * two there): the body is kept out by the field, which is never lower than the stone under it.
 *
 * Which next: the structure nearest the swimmer (focus()), so that wherever a run starts, what it will meet first
 * is whole first. With no swimmer told: the temple's and the wreck's, then the additions' own order.
 * (Until 2026-12-22 a category was handed over only when all of it was built, in that fixed order at 3 ms a frame:
 * 8 to 17 s in the page on the box, 25 s with 08's stone on the Mac, during which the temple's doorways were shut
 * and a run started beside stone built late met it as a block.)
 */
export class SolidBuilder {
  readonly set = new SolidSet();
  /** categories all of whose solids are in the set (their height fields no longer count as ground anywhere) */
  readonly done = new Set<string>();
  private readonly cats: Cat[] = [];
  private readonly queue: Job[] = [];
  private running: { job: Job; it: Generator<number, SolidGrid, void> } | null = null;
  private fx = NaN; private fz = NaN;
  readonly total: number;
  built = 0;
  /** milliseconds spent building, and the longest single visit (a frame's building) */
  ms = 0; worstSliceMs = 0;
  /** slices of work done so far (a slice is 400 triangles of one instance, or its closing pass): the work's own clock */
  slices = 0;

  constructor(
    private readonly additions: AdditionsLike,
    private readonly terrain: GroundLike,
    private readonly reef: ReefLike | null,
    isSolid: (modelId: string) => boolean,
    /** categories to build first, in order (the rest follow in the additions' own order) */
    first: string[] = ['drownedTemple', 'wreck'],
    private readonly now: () => number = () => performance.now(),
  ) {
    let gi = 0;
    const ids: string[] = [];
    for (const c of additions.categories.values()) { this.cats.push({ id: c.def.id, group: gi++, field: c.field, pending: [], jobs: 0 }); ids.push(c.def.id); }
    const order = [...first.filter((f) => ids.includes(f)), ...ids.filter((i) => !first.includes(i))];
    for (const cid of order) {
      const c = additions.categories.get(cid)!;
      const cat = this.cats.find((k) => k.id === cid)!;
      for (const mi of c.models) {
        if (!mi.model.ready || !isSolid(mi.model.id)) continue;
        const sources = mi.model.triangles(0); // the level of detail that is drawn up close
        mi.instances.forEach((r, ri) => {
          if (!r.matrix) return;
          const job: Job = { id: `${cid}/${mi.model.id}#${ri}`, category: cid, group: cat.group, sources, matrix: r.matrix.elements, ...footprint(mi.model, r.matrix.elements) };
          this.queue.push(job); cat.pending.push(job); cat.jobs++;
        });
      }
    }
    this.total = this.queue.length;
    this.ground = this.ground.bind(this);
  }

  get ready(): boolean { return this.built === this.total; }

  /**
   * The bed under x, z: the seabed, Tidewater's own reef, and the height field of an enabled category where a
   * structure of it with no volume yet stands (a category whose models gave no structure to build keeps its field everywhere).
   */
  ground(x: number, z: number): number {
    let g = this.terrain.heightAt(x, z);
    if (this.reef) { const s = this.reef.structureAt(x, z); if (s > g) g = s; }
    const cats = this.cats;
    for (let i = 0; i < cats.length; i++) {
      const c = cats[i]!;
      if (!c.field || this.done.has(c.id) || !this.additions.enabled[c.id]) continue;
      const v = c.field.at(x, z);
      if (!(v > g)) continue;
      if (c.jobs > 0) {
        // whose doing is the field here? If every structure that reaches this spot is built, their volumes answer
        const p = c.pending;
        let mine = false;
        for (let k = 0; k < p.length; k++) { const j = p[k]!; if (x >= j.x0 && x <= j.x1 && z >= j.z0 && z <= j.z1) { mine = true; break; } }
        if (!mine) continue;
      }
      g = v;
    }
    return g;
  }

  /** the bed without any structure at all (the seal under an open-bottomed scan) */
  private bare = (x: number, z: number): number => {
    const g = this.terrain.heightAt(x, z);
    const s = this.reef ? this.reef.structureAt(x, z) : -Infinity;
    return s > g ? s : g;
  };

  /** where the swimmer is: what is nearest it is built first */
  focus(x: number, z: number): void { this.fx = x; this.fz = z; }

  /** metres (in plan) from x, z to the nearest structure that has no volume yet (0 where its field may be answering); Infinity when all are built */
  nearestUnbuiltM(x: number, z: number): number {
    let best = Infinity;
    for (let i = 0; i < this.queue.length; i++) { const j = this.queue[i]!; if (j.built) continue; const d = footDist(j, x, z); if (d < best) best = d; }
    return best;
  }
  /** is the stone at x, z still answered for by its category's field (a structure there has no volume yet)? */
  pendingAt(x: number, z: number): boolean { return this.nearestUnbuiltM(x, z) === 0; }

  /** the next job: the structure nearest the swimmer; with no swimmer told, the next in the fixed order */
  private next(): Job {
    let job: Job | null = null;
    if (this.fx === this.fx) { let b = Infinity; for (const j of this.queue) { if (j.started) continue; const d = footDist(j, this.fx, this.fz); if (d < b) { b = d; job = j; } } }
    if (!job) job = this.queue.find((j) => !j.started)!;
    job.started = true;
    return job;
  }

  /** Build for up to `budgetMs` (Infinity: to the end). True when everything is built. */
  step(budgetMs: number): boolean {
    const t0 = this.now();
    while (this.built < this.total) {
      if (!this.running) {
        const job = this.next();
        this.running = { job, it: buildSolid(job.sources, job.matrix, { id: job.id, group: job.group, groundAt: this.bare, slice: 400 }) };
      }
      const r = this.running.it.next();
      this.slices++;
      if (r.done) {
        const job = this.running.job;
        this.running = null;
        this.built++;
        job.built = true;
        // in use at once: its volume answers from here on, and the field no longer does on its account
        this.set.add(r.value);
        const cat = this.cats.find((c) => c.id === job.category)!;
        cat.pending.splice(cat.pending.indexOf(job), 1);
        if (cat.pending.length === 0) this.done.add(job.category);
      }
      if (this.now() - t0 >= budgetMs) break;
    }
    const dt = this.now() - t0;
    this.ms += dt;
    if (dt > this.worstSliceMs) this.worstSliceMs = dt;
    return this.ready;
  }

  /** follow the additions' own switches (a category hidden in the Play tab is not there to be hit) */
  syncEnabled(): void {
    for (let i = 0; i < this.cats.length; i++) this.set.setGroup(this.cats[i]!.group, !!this.additions.enabled[this.cats[i]!.id]);
  }
}
