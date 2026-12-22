// Where a butterfly can settle on Tidewater's own plants. The bay's flowers are heliconias and
// birds of paradise (vendor world/vegetation/PlantGeometry.js: one mesh of each, instanced from the
// scatter's records). This file works out, in the plant's own frame, where the flowers of that one
// mesh are, by walking the same seeded sequence the vendored builder walks (nothing in vendor/ is
// edited or called: the sequence is repeated here, and a test holds it to the builder's output),
// and then places them by each record: world = base + turn about y by `yaw` of (local × scale).
//
// A perch is a point to stand on, the way the butterfly faces there (toward the flower's throat),
// and how the surface tilts under it. Pure numbers.

import { seeded } from '../core/types';

export interface PerchLocal { x: number; y: number; z: number; /** it faces this way on the perch (unit, level) */ fx: number; fz: number; /** the surface rises this much toward the way it faces, rad */ tilt: number }

export interface Perch {
  x: number; y: number; z: number;
  /** heading on the perch */
  psi: number;
  tilt: number;
  on: 'flower' | 'leaf' | 'ground' | 'lighthouse';
  /** what it is, for the log and for sound */
  plant: 'heliconia' | 'bird of paradise' | 'ground' | 'lighthouse rail';
  /** the record it belongs to (index into the list it was built from; the side of the lighthouse's rail), −1 for the ground */
  plantIndex: number;
}

export interface PlantRecord { x: number; y: number; z: number; s: number; yaw: number }

const TAU = Math.PI * 2;

/** the upright flower spikes of the heliconia mesh (seed 47): one perch on an upper bract of each */
export function heliconiaPerches(seed = 47): PerchLocal[] {
  const rand = seeded(seed);
  const out: PerchLocal[] = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 2.39996 + rand() * 0.6;
    const r0 = 0.05 + rand() * 0.22;
    const bx = Math.cos(a) * r0, bz = Math.sin(a) * r0;
    const h = 1.1 + rand() * 1.0;
    const lean = 0.08 + rand() * 0.1;
    const tx = bx + Math.cos(a) * lean * h, ty = h, tz = bz + Math.sin(a) * lean * h;
    rand(); rand(); // ph, sd
    const plane = rand() * Math.PI;
    const nl = 3 + Math.floor(rand() * 2);
    for (let k = 0; k < nl; k++) {
      rand(); // az
      const age = k === 0 && rand() < 0.5 ? 0.95 : 0.2 + rand() * 0.4;
      rand(); // Lp
      rand(); // L
      if (!(age > 0.9)) { rand(); rand(); } // pitch, bend
      rand(); rand(); // roll, seed
    }
    if (rand() < 0.6) {
      const nb = 6 + Math.floor(rand() * 3);
      const Lax = 0.45 + rand() * 0.15;
      const baz = plane + Math.PI * 0.5;
      for (let k = 0; k < nb; k++) rand(); // each bract's seed
      // the perch: the last but two bract, six tenths of the way along it (it rises at 0.5 rad, curling a little)
      const k = nb - 3, f = k / (nb - 1);
      const az = baz + (k % 2 ? 0 : Math.PI);
      const L = 0.22 * (1 - 0.45 * f), d = 0.6 * L;
      const ax = tx, ay = ty + Lax * f * 0.9 + 0.04, az0 = tz;
      out.push({ x: ax + Math.cos(az) * Math.cos(0.55) * d, y: ay + Math.sin(0.55) * d + 0.004, z: az0 + Math.sin(az) * Math.cos(0.55) * d, fx: -Math.cos(az), fz: -Math.sin(az), tilt: -0.5 });
    }
  }
  return out;
}

/** the flowers of the bird of paradise mesh (seed 53): one perch on each flower's level beak */
export function strelitziaPerches(seed = 53): PerchLocal[] {
  const rand = seeded(seed);
  const out: PerchLocal[] = [];
  for (let i = 0; i < 11; i++) {
    rand(); // az
    const age = i === 9 ? 0.95 : 0.2 + rand() * 0.5;
    rand(); rand(); rand(); // Lp, origin x, origin z
    rand(); // the petiole's last elevation
    rand(); rand(); rand(); // L, ph, the tube's seed
    if (!(age > 0.9)) rand(); // pitch
    rand(); rand(); rand(); // bend, roll, seed
  }
  const flowers = 2 + Math.floor(rand() * 2);
  for (let i = 0; i < flowers; i++) {
    const az = rand() * TAU;
    const dx = Math.cos(az), dz = Math.sin(az);
    const bx = (rand() - 0.5) * 0.15, bz = (rand() - 0.5) * 0.15;
    const tx = bx + dx * 0.08, ty = 0.02 + 0.85 + rand() * 0.3, tz = bz + dz * 0.08;
    rand(); rand(); rand(); // ph, the stalk's seed, the beak's seed
    for (let k = 0; k < 3; k++) { rand(); rand(); rand(); } // sepals: pitch, L, seed
    rand(); // the tongue's seed
    // on the beak, beyond the sepals, facing back toward them (the beak is held level, rising 0.12 rad)
    const d = 0.125;
    out.push({ x: tx + dx * d, y: ty + Math.sin(0.12) * d + 0.006, z: tz + dz * d, fx: -dx, fz: -dz, tilt: -0.1 });
  }
  return out;
}

/** a plant's perches in the world: the instance transform the vegetation uses (turn about y by yaw, uniform scale) */
export function placePerches(local: PerchLocal[], rec: PlantRecord, plant: Perch['plant'], plantIndex: number, out: Perch[] = []): Perch[] {
  const c = Math.cos(rec.yaw), s = Math.sin(rec.yaw);
  for (const p of local) {
    // three's rotation about +y: (x, z) -> (x cos + z sin, −x sin + z cos)
    const x = (p.x * c + p.z * s) * rec.s, z = (-p.x * s + p.z * c) * rec.s;
    const fx = p.fx * c + p.fz * s, fz = -p.fx * s + p.fz * c;
    out.push({ x: rec.x + x, y: rec.y + p.y * rec.s, z: rec.z + z, psi: Math.atan2(fx, fz), tilt: p.tilt, on: 'flower', plant, plantIndex });
  }
  return out;
}

/**
 * How near a flower must be for drawn-in wings to mean "settle on it". It lands on what it aims at:
 *   - anything within REACH metres all round (it is beside it);
 *   - a flower under it: within OVER metres across and no more than DROP metres below (it drops onto it);
 *   - a flower within AIM metres and no more than 35 degrees off the way it is heading (it is flying at it).
 * The last of the way is the animal's own doing, as it is a real one's. It was needed: a butterfly
 * coasting at three metres a second turns in a circle wider than REACH and cannot slow without
 * rising, and a player steering at a flower by hand went round it and over it for ninety seconds
 * and never onto it (the page's first five keyboard flights and three body flights).
 * [invention: a rule for play]
 */
export const REACH = 1.1, AIM = 3.0, AIM_COS = Math.cos((35 * Math.PI) / 180), OVER = 0.8, DROP = 2.0;

/** is a flower at (dx, dy, dz) from the butterfly within its aim? fx, fz: its heading (unit, level) */
export function inAim(dx: number, dy: number, dz: number, fx: number, fz: number): boolean {
  const d = Math.hypot(dx, dy, dz);
  if (d <= REACH) return true;
  if (dy < 0 && dy >= -DROP && Math.hypot(dx, dz) <= OVER) return true;
  if (d > AIM) return false;
  return (dx * fx + dz * fz) / d >= AIM_COS;
}

/** every flower perch of the given records, and a grid over them for finding the near ones */
export class Perches {
  readonly all: Perch[] = [];
  private readonly cell = 4;
  private readonly grid = new Map<string, number[]>();

  constructor(heliconias: PlantRecord[], strelitzias: PlantRecord[]) { this.rebuild(heliconias, strelitzias); }

  /** how many plants it was last made from */
  plants = 0;

  /**
   * Made again from the plants that are there now (the same array is kept: what holds `all` sees the new perches).
   * A plant that has gone takes its perches with it; one that has come has its own.
   */
  rebuild(heliconias: PlantRecord[], strelitzias: PlantRecord[]): void {
    const H = heliconiaPerches(), S = strelitziaPerches();
    this.all.length = 0; this.grid.clear();
    heliconias.forEach((r, i) => placePerches(H, r, 'heliconia', i, this.all));
    strelitzias.forEach((r, i) => placePerches(S, r, 'bird of paradise', i, this.all));
    this.all.forEach((p, i) => {
      const k = `${Math.floor(p.x / this.cell)},${Math.floor(p.z / this.cell)}`;
      const a = this.grid.get(k); if (a) a.push(i); else this.grid.set(k, [i]);
    });
    this.plants = heliconias.length + strelitzias.length;
  }

  /** is there a perch (a flower's or one of the extras) where this one is? (a perch held from before the plants changed) */
  has(p: { x: number; y: number; z: number }): boolean {
    const near = (q: Perch) => Math.abs(q.x - p.x) < 0.02 && Math.abs(q.y - p.y) < 0.02 && Math.abs(q.z - p.z) < 0.02;
    if (this.extras.some(near)) return true;
    const a = this.grid.get(`${Math.floor(p.x / this.cell)},${Math.floor(p.z / this.cell)}`);
    return !!a && a.some((k) => near(this.all[k]));
  }

  /**
   * The flower it would settle on if it drew its wings in now: the best of those within its aim (inAim), the one most
   * nearly ahead preferred. fx, fz: the way it is heading (unit).
   */
  aimed(x: number, y: number, z: number, fx: number, fz: number, skip: Perch | null = null): { perch: Perch; index: number; dist: number } | null {
    let best = -1, bestScore = Infinity, bestD = 0;
    // (places that are not plants: the lighthouse's rail. A handful, so they are simply all looked at)
    let extra: Perch | null = null;
    for (const p of this.extras) {
      if (p === skip) continue;
      const dx = p.x - x, dy = p.y - y, dz = p.z - z;
      if (!inAim(dx, dy, dz, fx, fz)) continue;
      const d = Math.hypot(dx, dy, dz), ahead = d > 1e-3 ? (dx * fx + dz * fz) / d : 0, score = d * (1.25 - 0.5 * ahead);
      if (score < bestScore) { bestScore = score; extra = p; bestD = d; }
    }
    const r = Math.ceil(AIM / this.cell);
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const a = this.grid.get(`${cx + i},${cz + j}`);
      if (!a) continue;
      for (const k of a) {
        const p = this.all[k], dx = p.x - x, dy = p.y - y, dz = p.z - z;
        if (p === skip || !inAim(dx, dy, dz, fx, fz)) continue;
        const d = Math.hypot(dx, dy, dz), ahead = d > 1e-3 ? (dx * fx + dz * fz) / d : 0;
        const score = d * (1.25 - 0.5 * ahead);
        if (score < bestScore) { bestScore = score; best = k; bestD = d; extra = null; }
      }
    }
    if (extra) return { perch: extra, index: -1, dist: bestD };
    return best < 0 ? null : { perch: this.all[best], index: best, dist: bestD };
  }

  /** places to settle that are not flowers (the lighthouse's rail): set, or cleared with an empty list */
  setExtras(list: Perch[]): void { this.extras = list; }
  extras: Perch[] = [];

  /** the perch nearest a point within `reach` metres, weighted toward what lies ahead (fx, fz = the way it is going) */
  nearest(x: number, y: number, z: number, reach: number, fx = 0, fz = 0): { perch: Perch; index: number; dist: number } | null {
    let best = -1, bestScore = Infinity, bestD = 0;
    const r = Math.ceil(reach / this.cell);
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const a = this.grid.get(`${cx + i},${cz + j}`);
      if (!a) continue;
      for (const k of a) {
        const p = this.all[k], dx = p.x - x, dy = p.y - y, dz = p.z - z, d = Math.hypot(dx, dy, dz);
        if (d > reach) continue;
        const ahead = d > 1e-3 ? (dx * fx + dz * fz) / d : 0; // −1 behind … 1 dead ahead
        const score = d * (1.25 - 0.5 * ahead);
        if (score < bestScore) { bestScore = score; best = k; bestD = d; }
      }
    }
    return best < 0 ? null : { perch: this.all[best], index: best, dist: bestD };
  }
}
