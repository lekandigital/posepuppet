// From the scenery additions to solid volumes (Tidewater 19): which instances, in what order, a few
// milliseconds a frame, and the ground that goes with them. Pure (no engine, no page): the additions
// are read through the handful of members listed in AdditionsLike and never written.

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

interface Job { id: string; category: string; group: number; sources: TriSource[]; matrix: ArrayLike<number> }

/**
 * Builds every solid instance's grid, a category at a time, and hands a category over only when all
 * of it is ready: until then its own max-height field goes on answering for it (ground()), so there
 * is never a moment when a structure is met twice or not at all.
 */
export class SolidBuilder {
  readonly set = new SolidSet();
  /** categories whose solids are in the set (their height fields no longer count as ground) */
  readonly done = new Set<string>();
  private readonly cats: { id: string; group: number; field: { at(x: number, z: number): number } | null }[] = [];
  private readonly queue: Job[] = [];
  private readonly held = new Map<string, SolidGrid[]>();
  private readonly left = new Map<string, number>();
  private running: { job: Job; it: Generator<number, SolidGrid, void> } | null = null;
  readonly total: number;
  built = 0;
  /** milliseconds spent building, and the longest single slice */
  ms = 0; worstSliceMs = 0;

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
    for (const c of additions.categories.values()) { this.cats.push({ id: c.def.id, group: gi++, field: c.field }); ids.push(c.def.id); }
    const order = [...first.filter((f) => ids.includes(f)), ...ids.filter((i) => !first.includes(i))];
    for (const cid of order) {
      const c = additions.categories.get(cid)!;
      const group = this.cats.find((k) => k.id === cid)!.group;
      let n = 0;
      for (const mi of c.models) {
        if (!mi.model.ready || !isSolid(mi.model.id)) continue;
        const sources = mi.model.triangles(0); // the level of detail that is drawn up close
        mi.instances.forEach((r, ri) => { if (r.matrix) { this.queue.push({ id: `${cid}/${mi.model.id}#${ri}`, category: cid, group, sources, matrix: r.matrix.elements }); n++; } });
      }
      if (n > 0) { this.left.set(cid, n); this.held.set(cid, []); }
    }
    this.total = this.queue.length;
    this.ground = this.ground.bind(this);
  }

  get ready(): boolean { return this.built === this.total; }

  /** The bed under x, z: the seabed, Tidewater's own reef, and the height field of any enabled category that has no solids yet. */
  ground(x: number, z: number): number {
    let g = this.terrain.heightAt(x, z);
    if (this.reef) { const s = this.reef.structureAt(x, z); if (s > g) g = s; }
    const cats = this.cats;
    for (let i = 0; i < cats.length; i++) {
      const c = cats[i]!;
      if (!c.field || this.done.has(c.id) || !this.additions.enabled[c.id]) continue;
      const v = c.field.at(x, z);
      if (v > g) g = v;
    }
    return g;
  }

  /** the bed without any structure at all (the seal under an open-bottomed scan) */
  private bare = (x: number, z: number): number => {
    const g = this.terrain.heightAt(x, z);
    const s = this.reef ? this.reef.structureAt(x, z) : -Infinity;
    return s > g ? s : g;
  };

  /** Build for up to `budgetMs` (Infinity: to the end). True when everything is built. */
  step(budgetMs: number): boolean {
    const t0 = this.now();
    while (this.built < this.total) {
      if (!this.running) {
        const job = this.queue[this.built]!;
        this.running = { job, it: buildSolid(job.sources, job.matrix, { id: job.id, group: job.group, groundAt: this.bare, slice: 400 }) };
      }
      const r = this.running.it.next();
      if (r.done) {
        const job = this.running.job;
        this.running = null;
        this.built++;
        this.held.get(job.category)!.push(r.value);
        const left = this.left.get(job.category)! - 1;
        this.left.set(job.category, left);
        if (left === 0) {
          for (const g of this.held.get(job.category)!) this.set.add(g);
          this.held.delete(job.category);
          this.done.add(job.category);
        }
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
