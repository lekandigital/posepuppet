// Solid volumes for the ruins (Tidewater 19, underwater exploration).
//
// The scenery additions' own contact surface is a max-height field (GLBScenery.StructureField): one
// height per 0.25 m of plan. That is right for a boulder and wrong for anything with water under it:
// the temple is eight pillars and a roof, and its field is a solid block 10.8 m across and 7.9 m
// high (measured 2026-12-20: 360 m3 of swimmable water under the roof is closed). A height field
// also has no sides: the swim simulation meets a column as a floor that jumps six metres, and lifts
// the dolphin over it.
//
// Here each solid instance is a small grid of SIGNED DISTANCES to its real, transformed triangles
// (the level of detail that is drawn up close): positive in the water, negative inside stone. A body
// is a few spheres; a sphere touches when the distance at its centre is less than its radius, and the
// gradient of the field is the way out. A pillar stops a body from the side, a roof from below, and
// the water between them is open at its own depth.
//
// Pure: no engine, no page, no clock. A grid is a function of the triangles, the instance's matrix
// and the ground under it, all of them fixed by the committed assets and the deterministic placement,
// so the same world gives the same grids on every machine and a replay stays a replay.
//
// Cost. Building: once per instance, sliced (buildSolid is a generator). Asking: a lookup in a
// coarse plan index, then eight cells per instance in reach (usually none or one). Nothing is
// allocated per question.

export interface TriSource {
  /** local positions, xyz per vertex */
  pos: ArrayLike<number>;
  /** triangle indices into pos, or null for a plain list */
  idx: ArrayLike<number> | null;
}

export interface SolidGrid {
  /** which instance this is (model id and record index), for reports */
  id: string;
  /** the switch it obeys (the scenery category): SolidSet.setGroup */
  group: number;
  cell: number;
  /** world position of cell (0, 0, 0)'s centre */
  ox: number; oy: number; oz: number;
  nx: number; ny: number; nz: number;
  /** signed distance at each cell centre, m, clamped to ±band */
  d: Float32Array;
  band: number;
  /** triangles read, cells that are stone inside (sealed from the open water), the build's time */
  tris: number; inside: number; ms: number;
}

export interface BuildOptions {
  id: string;
  group: number;
  /** grid spacing, m */
  cell?: number;
  /** distances are exact out to this far from the surface, m; beyond it the field says "at least band" */
  band?: number;
  /** the ground under the instance (the seabed seals an open-bottomed scan that is sunk into it) */
  groundAt: (x: number, z: number) => number;
  /** triangles per slice of the generator */
  slice?: number;
}

export const SOLID = {
  CELL: 0.25,
  /** must exceed the largest radius asked about plus the margin it is asked with (the camera: 0.5 + 0.1) */
  BAND: 0.75,
  /** plan index bucket, m */
  BUCKET: 4,
  /** what sample() answers where no solid is in reach */
  FAR: 1e6,
} as const;

/** squared distance from p to triangle abc (Ericson, Real-Time Collision Detection 5.1.5) */
function distTri2(px: number, py: number, pz: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number): number {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    const qx = apx - abx * v, qy = apy - aby * v, qz = apz - abz * v;
    return qx * qx + qy * qy + qz * qz;
  }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    const qx = apx - acx * w, qy = apy - acy * w, qz = apz - acz * w;
    return qx * qx + qy * qy + qz * qz;
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    const qx = bpx - (cx - bx) * w, qy = bpy - (cy - by) * w, qz = bpz - (cz - bz) * w;
    return qx * qx + qy * qy + qz * qz;
  }
  // inside the face: distance to the plane
  const nx = aby * acz - abz * acy, ny = abz * acx - abx * acz, nz = abx * acy - aby * acx;
  const nn = nx * nx + ny * ny + nz * nz;
  if (nn < 1e-20) return apx * apx + apy * apy + apz * apz;
  const dn = apx * nx + apy * ny + apz * nz;
  return (dn * dn) / nn;
}

/**
 * Build one instance's grid. A generator, so the page can spread the work over frames
 * (`for (const _ of buildSolid(...)) {}` runs it in one go); its return value is the grid.
 * `matrix` is the instance's column-major 4 x 4 (Matrix4.elements).
 */
export function* buildSolid(sources: TriSource[], matrix: ArrayLike<number>, o: BuildOptions): Generator<number, SolidGrid, void> {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const cell = o.cell ?? SOLID.CELL, band = o.band ?? SOLID.BAND, slice = o.slice ?? 1500;
  const e = matrix;
  // ---- the triangles, in the world
  let n = 0;
  for (const s of sources) n += s.idx ? s.idx.length : s.pos.length / 3;
  const W = new Float32Array(n * 3);
  let k = 0;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const s of sources) {
    const cnt = s.idx ? s.idx.length : s.pos.length / 3;
    for (let t = 0; t < cnt; t++) {
      const i = (s.idx ? s.idx[t]! : t) * 3;
      const x = s.pos[i]!, y = s.pos[i + 1]!, z = s.pos[i + 2]!;
      const wx = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
      const wy = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
      const wz = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
      W[k++] = wx; W[k++] = wy; W[k++] = wz;
      if (wx < x0) x0 = wx; if (wx > x1) x1 = wx;
      if (wy < y0) y0 = wy; if (wy > y1) y1 = wy;
      if (wz < z0) z0 = wz; if (wz > z1) z1 = wz;
    }
  }
  const nTri = Math.floor(n / 3);
  // ---- the grid: the triangles' box and the band around it, on whole cells (so two builds agree)
  const pad = band + cell;
  const ox = Math.floor((x0 - pad) / cell) * cell, oy = Math.floor((y0 - pad) / cell) * cell, oz = Math.floor((z0 - pad) / cell) * cell;
  const nx = Math.max(2, Math.ceil((x1 + pad - ox) / cell) + 1), ny = Math.max(2, Math.ceil((y1 + pad - oy) / cell) + 1), nz = Math.max(2, Math.ceil((z1 + pad - oz) / cell) + 1);
  const N = nx * ny * nz;
  const band2 = band * band;
  const d2 = new Float32Array(N).fill(band2);
  const inv = 1 / cell;
  // ---- exact distance to the nearest triangle, for every cell within the band of one
  for (let t = 0; t < nTri; t++) {
    const p = t * 9;
    const ax = W[p]!, ay = W[p + 1]!, az = W[p + 2]!, bx = W[p + 3]!, by = W[p + 4]!, bz = W[p + 5]!, cx = W[p + 6]!, cy = W[p + 7]!, cz = W[p + 8]!;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - band - ox) * inv)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) + band - ox) * inv));
    const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - band - oy) * inv)), j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) + band - oy) * inv));
    const k0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - band - oz) * inv)), k1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) + band - oz) * inv));
    for (let kk = k0; kk <= k1; kk++) {
      const pz = oz + kk * cell;
      for (let jj = j0; jj <= j1; jj++) {
        const py = oy + jj * cell;
        let q = (kk * ny + jj) * nx + i0;
        for (let ii = i0; ii <= i1; ii++, q++) {
          const v = distTri2(ox + ii * cell, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz);
          if (v < d2[q]!) d2[q] = v;
        }
      }
    }
    if ((t + 1) % slice === 0) yield t / nTri;
  }
  // ---- inside or outside. A cell whose centre is within half a cell's diagonal of a triangle is
  // "shell": the surface passes through or beside it, and the shell is watertight wherever the mesh
  // is. Water floods in from the grid's faces through everything that is neither shell nor under the
  // ground; what it cannot reach is stone.
  const shell2 = (cell * 0.87) * (cell * 0.87);
  const state = new Uint8Array(N); // 0 unknown, 1 shell, 2 under the ground, 3 open water
  for (let kk = 0; kk < nz; kk++) for (let ii = 0; ii < nx; ii++) {
    const g = o.groundAt(ox + ii * cell, oz + kk * cell);
    for (let jj = 0; jj < ny; jj++) {
      const q = (kk * ny + jj) * nx + ii;
      if (oy + jj * cell < g) state[q] = 2;
      else if (d2[q]! <= shell2) state[q] = 1;
    }
  }
  yield 0.96;
  const stack = new Int32Array(N);
  let sp = 0;
  const seed = (q: number): void => { if (state[q] === 0) { state[q] = 3; stack[sp++] = q; } };
  for (let kk = 0; kk < nz; kk++) for (let jj = 0; jj < ny; jj++) { seed((kk * ny + jj) * nx); seed((kk * ny + jj) * nx + nx - 1); }
  for (let kk = 0; kk < nz; kk++) for (let ii = 0; ii < nx; ii++) { seed((kk * ny) * nx + ii); seed((kk * ny + ny - 1) * nx + ii); }
  for (let jj = 0; jj < ny; jj++) for (let ii = 0; ii < nx; ii++) { seed(jj * nx + ii); seed(((nz - 1) * ny + jj) * nx + ii); }
  const sxy = nx * ny;
  while (sp > 0) {
    const q = stack[--sp]!;
    const ii = q % nx, jj = Math.floor(q / nx) % ny, kk = Math.floor(q / sxy);
    if (ii > 0) seed(q - 1);
    if (ii < nx - 1) seed(q + 1);
    if (jj > 0) seed(q - nx);
    if (jj < ny - 1) seed(q + nx);
    if (kk > 0) seed(q - sxy);
    if (kk < nz - 1) seed(q + sxy);
  }
  // A shell cell with no open water beside it lies inside the stone (the inner face of a thick wall):
  // it is stone too, so the field falls steadily from the water into the wall and its gradient is
  // the way out wherever a body can be. A thin sheet's cells all touch water and stay positive on
  // both sides, which is what a sheet is.
  const d = new Float32Array(N);
  let inside = 0;
  for (let q = 0; q < N; q++) {
    const u = Math.sqrt(d2[q]!);
    let stone = state[q] === 0;
    if (state[q] === 1) {
      const ii = q % nx, jj = Math.floor(q / nx) % ny, kk = Math.floor(q / sxy);
      stone = !((ii > 0 && state[q - 1] === 3) || (ii < nx - 1 && state[q + 1] === 3) || (jj > 0 && state[q - nx] === 3) || (jj < ny - 1 && state[q + nx] === 3) || (kk > 0 && state[q - sxy] === 3) || (kk < nz - 1 && state[q + sxy] === 3));
    }
    if (stone) { d[q] = -u; inside++; } else d[q] = u;
  }
  const ms = typeof performance !== 'undefined' ? performance.now() - t0 : 0;
  return { id: o.id, group: o.group, cell, ox, oy, oz, nx, ny, nz, d, band, tris: nTri, inside, ms };
}

/** run a build to its end (tests, and a page that does not mind the pause) */
export function buildSolidNow(sources: TriSource[], matrix: ArrayLike<number>, o: BuildOptions): SolidGrid {
  const it = buildSolid(sources, matrix, o);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

export interface V3 { x: number; y: number; z: number }

/** Every solid grid of the world, with a plan index over them and a switch per group. */
export class SolidSet {
  readonly grids: SolidGrid[] = [];
  private readonly groupOn: boolean[] = [];
  // plan index (rebuilt by add): bucket → a run of grid numbers in `list`
  private bx0 = 0; private bz0 = 0; private bw = 0; private bh = 0;
  private start = new Int32Array(0);
  private list = new Int16Array(0);
  /** questions asked and how many of them found a grid in reach (cost instrumentation) */
  readonly stats = { asked: 0, near: 0 };

  add(g: SolidGrid): void {
    this.grids.push(g);
    if (this.groupOn[g.group] === undefined) this.groupOn[g.group] = true;
    this.index();
  }

  /** a scenery category switched on or off: its solids come and go with it, at once */
  setGroup(group: number, on: boolean): void { this.groupOn[group] = on; }
  groupEnabled(group: number): boolean { return this.groupOn[group] !== false; }

  private index(): void {
    const B = SOLID.BUCKET;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const g of this.grids) {
      x0 = Math.min(x0, g.ox); z0 = Math.min(z0, g.oz);
      x1 = Math.max(x1, g.ox + (g.nx - 1) * g.cell); z1 = Math.max(z1, g.oz + (g.nz - 1) * g.cell);
    }
    this.bx0 = Math.floor(x0 / B) * B; this.bz0 = Math.floor(z0 / B) * B;
    this.bw = Math.max(1, Math.ceil((x1 - this.bx0) / B)); this.bh = Math.max(1, Math.ceil((z1 - this.bz0) / B));
    const counts = new Int32Array(this.bw * this.bh + 1);
    const span = (g: SolidGrid): [number, number, number, number] => [
      Math.max(0, Math.floor((g.ox - this.bx0) / B)), Math.min(this.bw - 1, Math.floor((g.ox + (g.nx - 1) * g.cell - this.bx0) / B)),
      Math.max(0, Math.floor((g.oz - this.bz0) / B)), Math.min(this.bh - 1, Math.floor((g.oz + (g.nz - 1) * g.cell - this.bz0) / B)),
    ];
    for (const g of this.grids) { const [a, b, c, d] = span(g); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) counts[j * this.bw + i + 1]!++; }
    for (let q = 0; q < this.bw * this.bh; q++) counts[q + 1]! += counts[q]!;
    this.start = counts;
    this.list = new Int16Array(counts[this.bw * this.bh]!);
    const fill = new Int32Array(this.bw * this.bh);
    this.grids.forEach((g, gi) => { const [a, b, c, d] = span(g); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const q = j * this.bw + i; this.list[counts[q]! + fill[q]!++] = gi; } });
  }

  /**
   * Signed distance to the nearest enabled solid at a point: positive in the water, negative in
   * stone, SOLID.FAR where nothing is within a grid. Clamped at the band: a value at or above
   * `band` means "at least that far". With `out`, the unit way out (the field's gradient) is written
   * when the answer is below the band.
   */
  sample(x: number, y: number, z: number, out?: V3): number {
    this.stats.asked++;
    const B = SOLID.BUCKET;
    const bi = Math.floor((x - this.bx0) / B), bj = Math.floor((z - this.bz0) / B);
    if (bi < 0 || bj < 0 || bi >= this.bw || bj >= this.bh) return SOLID.FAR;
    const q = bj * this.bw + bi;
    let best: number = SOLID.FAR, bestG: SolidGrid | null = null, bfx = 0, bfy = 0, bfz = 0, bi0 = 0;
    for (let p = this.start[q]!; p < this.start[q + 1]!; p++) {
      const g = this.grids[this.list[p]!]!;
      if (this.groupOn[g.group] === false) continue;
      const fx = (x - g.ox) / g.cell, fy = (y - g.oy) / g.cell, fz = (z - g.oz) / g.cell;
      if (fx < 0 || fy < 0 || fz < 0 || fx > g.nx - 1 || fy > g.ny - 1 || fz > g.nz - 1) continue;
      const i = Math.min(g.nx - 2, Math.floor(fx)), j = Math.min(g.ny - 2, Math.floor(fy)), kk = Math.min(g.nz - 2, Math.floor(fz));
      const tx = fx - i, ty = fy - j, tz = fz - kk;
      const a = (kk * g.ny + j) * g.nx + i, s = g.nx * g.ny, D = g.d;
      const c00 = D[a]! * (1 - tx) + D[a + 1]! * tx, c10 = D[a + g.nx]! * (1 - tx) + D[a + g.nx + 1]! * tx;
      const c01 = D[a + s]! * (1 - tx) + D[a + s + 1]! * tx, c11 = D[a + s + g.nx]! * (1 - tx) + D[a + s + g.nx + 1]! * tx;
      const v = (c00 * (1 - ty) + c10 * ty) * (1 - tz) + (c01 * (1 - ty) + c11 * ty) * tz;
      if (v < best) { best = v; bestG = g; bfx = tx; bfy = ty; bfz = tz; bi0 = a; }
    }
    if (!bestG) return SOLID.FAR;
    this.stats.near++;
    if (out && best < bestG.band) {
      // the gradient of the same trilinear patch
      const g = bestG, D = g.d, a = bi0, s = g.nx * g.ny, tx = bfx, ty = bfy, tz = bfz;
      const v000 = D[a]!, v100 = D[a + 1]!, v010 = D[a + g.nx]!, v110 = D[a + g.nx + 1]!;
      const v001 = D[a + s]!, v101 = D[a + s + 1]!, v011 = D[a + s + g.nx]!, v111 = D[a + s + g.nx + 1]!;
      let gx = ((v100 - v000) * (1 - ty) + (v110 - v010) * ty) * (1 - tz) + ((v101 - v001) * (1 - ty) + (v111 - v011) * ty) * tz;
      let gy = ((v010 - v000) * (1 - tx) + (v110 - v100) * tx) * (1 - tz) + ((v011 - v001) * (1 - tx) + (v111 - v101) * tx) * tz;
      let gz = ((v001 - v000) * (1 - tx) + (v101 - v100) * tx) * (1 - ty) + ((v011 - v010) * (1 - tx) + (v111 - v110) * tx) * ty;
      const l = Math.hypot(gx, gy, gz);
      if (l > 1e-6) { gx /= l; gy /= l; gz /= l; } else { gx = 0; gy = 1; gz = 0; } // deep in stone the field is flat: up is the way out
      out.x = gx; out.y = gy; out.z = gz;
    }
    return best;
  }

  /** the lowest solid surface above a point in its own column, within `reach` m (Infinity: open water above) */
  ceilingAbove(x: number, y: number, z: number, reach: number, radius = 0.3): number {
    for (let h = 0.25; h <= reach; h += 0.25) if (this.sample(x, y + h, z) < radius) return y + h;
    return Infinity;
  }

  /** bytes held by every grid */
  get bytes(): number { let b = 0; for (const g of this.grids) b += g.d.byteLength; return b; }
}
