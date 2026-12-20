// Simple shapes as triangles, and a small world for the simulation (Tidewater 19 tests).
import { SolidSet, buildSolidNow, type TriSource } from '../../../src/arcade/underwater/solids';
import { SwimSim, SIM, NEUTRAL_INTENT, type SwimIntent, type AssistMode, type DeepWorld } from '../../../src/dolphin/sim';

/** an axis-aligned box as 12 triangles; `open` leaves faces out: 'bottom' | 'top' */
export function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, open: string[] = []): TriSource {
  const p = [x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1];
  const f: Record<string, number[]> = { front: [0, 1, 2, 0, 2, 3], back: [4, 6, 5, 4, 7, 6], bottom: [0, 5, 1, 0, 4, 5], top: [3, 2, 6, 3, 6, 7], left: [0, 3, 7, 0, 7, 4], right: [1, 5, 6, 1, 6, 2] };
  const idx: number[] = [];
  for (const k in f) if (!open.includes(k)) idx.push(...f[k]!);
  return { pos: new Float32Array(p), idx: new Uint16Array(idx) };
}
export const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** rotation about y by `a` then a translation, as a column-major matrix */
export function yawAt(a: number, x: number, y: number, z: number): number[] {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, y, z, 1];
}

/** a set of solids from boxes, on a bed that is `bed(x, z)` (default: flat at `floor`) */
export function setOf(parts: { src: TriSource[]; m?: number[]; id?: string; group?: number }[], bed: (x: number, z: number) => number): SolidSet {
  const set = new SolidSet();
  parts.forEach((p, i) => set.add(buildSolidNow(p.src, p.m ?? IDENT, { id: p.id ?? `part${i}`, group: p.group ?? 0, groundAt: bed })));
  return set;
}

export interface Rig {
  sim: SwimSim;
  world: DeepWorld | null;
  /** run for `seconds`, the intent from a function of (state, t); returns per-step minima and the samples asked for */
  run(seconds: number, intent: (s: SwimSim['state'], t: number) => Partial<SwimIntent>, every?: number): { minStone: number; minBodyBed: number; rows: { t: number; x: number; y: number; z: number; pitch: number; yaw: number; speed: number; moved: number }[] };
}
/** the simulation over open water `depth` m deep (the page's own sampler shape), with or without the world with depth */
export function rig(o: { depth?: number; bed?: (x: number, z: number) => number; set?: SolidSet | null; deep?: boolean; assist?: AssistMode; verb?: boolean; at: [number, number, number]; yaw?: number; speed?: number }): Rig {
  const bed = o.bed ?? (() => -(o.depth ?? 20));
  const sampler = { inWater: () => true, shoreDistance: () => 500, depthAt: (x: number, z: number) => Math.max(0, -bed(x, z)), containmentBand: 12, terrainHeight: bed };
  const sim = new SwimSim(sampler as never);
  sim.assist = o.assist ?? 'full';
  if (o.verb !== false) { sim.setVerb(true); sim.verb!.float = sim.assist !== 'expert'; }
  const set = o.set ?? null;
  const out = { x: 0, y: 0, z: 0 };
  const world: DeepWorld | null = o.deep === false ? null : { groundAt: bed, solid: (x, y, z, n) => (set ? set.sample(x, y, z, n) : 1e6) };
  if (world) sim.setDeep(world);
  const s = sim.state;
  s.x = o.at[0]; s.y = o.at[1]; s.z = o.at[2]; s.yaw = o.yaw ?? 0; s.pitch = 0; s.roll = 0; s.speed = o.speed ?? 5;
  s.wvx = Math.sin(s.yaw) * s.speed; s.wvz = Math.cos(s.yaw) * s.speed; s.wvy = 0;
  void out;
  let t = 0;
  return {
    sim, world,
    run(seconds, intent, every = 0.1) {
      const steps = Math.round(seconds / SIM.DT), ev = Math.max(1, Math.round(every / SIM.DT));
      let minStone = Infinity, minBodyBed = Infinity;
      const rows = [];
      for (let k = 1; k <= steps; k++) {
        t += SIM.DT;
        sim.step({ ...NEUTRAL_INTENT, ...intent(s, t) });
        if (sim.deep) { minStone = Math.min(minStone, sim.deep.solidClearM); minBodyBed = Math.min(minBodyBed, sim.deep.groundClearM); }
        if (k % ev === 0) rows.push({ t, x: s.x, y: s.y, z: s.z, pitch: s.pitch, yaw: s.yaw, speed: s.speed, moved: sim.contactState().dispSpeed });
      }
      return { minStone, minBodyBed, rows };
    },
  };
}
/** the least signed clearance of the body's own spheres against a set, measured from outside the simulation */
export function bodyClear(sim: SwimSim, set: SolidSet): number {
  let m = Infinity;
  for (const b of sim.bodySpheres()) m = Math.min(m, set.sample(b.x, b.y, b.z) - b.r);
  return m;
}
