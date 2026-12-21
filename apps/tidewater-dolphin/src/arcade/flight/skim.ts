// A skim (18 Flight, 2026-12-20): her hull or a float brushing the water while she is still flying.
// Pure numbers (no engine, no DOM); flown whole under Node in test/arcade/flight/skim.ts.
//
// Why it exists. Until now any meeting with the sea was a landing: flyer.ts handed the step to 04's airborne model
// the moment her reference point reached the water, and 04's rule (FlightPhysics.ts, "the surface") called it a
// touchdown, a hard one above 1.7 times her stalling speed (she kept 55 % of her speed), a crash above 2.4. And the
// Instructor held her 3.5 m off the water while she was faster than 1.5 times her stalling speed, so that rule was
// never met at speed. Lekan asked (2026-12-20) to carry speed low over the bay, ease the nose down a fraction, brush
// the water with the hull, leave a thin wake and pull away; to touch crests with dry gaps between; and to fly just
// above them without disturbing the water.
//
// What this does, at the flight model's own step (1/120 s), while she is too fast to alight (04's ALIGHT_MAX):
//   · where the water is: asked of a `Sea` at each of a few points along her keel or her float keels (HULLS, measured
//     on the models), each carried to where her attitude puts it. Not the one height the fleet keeps under her
//     reference point, and not the height the read-out shows (which stops at nought)
//   · a point under the surface is pushed up in proportion to how far under it is, and less as it comes out (a
//     spring and a damper on her own vertical speed there, never pulling down); the water drags it back by a share
//     of that push, more the deeper it is. She stays in the air: the rigid body takes the force like any other
//   · steep, nose-first, banked or deep is not a skim: 04's own limits for a firm arrival decide that, and then the
//     step is 04's, as before, with every consequence 04 gives it
//   · slower than ALIGHT_MAX nothing here acts: an alighting is 04's, exactly as it was
// Nothing here knows about the screen: what the page draws of it (spray, the wake) it reads from `trails`.
//
// Every figure is this project's [E] unless it says whose it is. None is measured against a real hull.

import { aero, type Airframe } from '../craft/seaplane/FlightPhysics';
import type { AirState } from './model6';
import { NOSE_DATUM } from './instructor';
import { clamp, sstep, DEG } from './vec';

/** the sea at a point: its height, and how it slopes (rise per metre toward +x and toward +z) */
export interface SeaPoint { h: number; sx: number; sz: number }
export interface Sea { at(x: number, z: number, out: SeaPoint): SeaPoint }

/** a point of her bottom, in the craft's frame as Seaplane.js draws her (+x port, +z bow, y up from her waterline at
 *  rest: her keel is `draft` below it) */
export interface HullPoint {
  x: number; y: number; z: number;
  /** its share of the stiffness of the whole bottom (the keel points of an aircraft sum to 1; a tip float is extra) */
  share: number;
  /** which trail it leaves on the water: one for a hull, one for each float */
  trail: number;
}

// Measured on the model files (the lowest vertex in half-metre bins along each hull or float; the script and its
// output are in the run folder of 2026-12-20). The blue and the red M.33 are the same mesh.
//   M.33   one hull: deepest from the step (z 0.5) forward to z 2.5, rising to the bow; the afterbody rises aft of the
//          step. Her wing-tip floats are 2.92 m out and 0.44 m above the keel: a bank of 8.6 degrees wets one.
//   S.6B   two floats 1.2 m out, step at z 0.6      M.C.72   two floats 1.37 m out, step at z 1.0
const hull = (x: number, trail: number, pts: [number, number, number][]): HullPoint[] => pts.map(([z, y, share]) => ({ x, y, z, share, trail }));
export const HULLS: Record<string, { points: HullPoint[]; trails: number; names: string[] }> = {
  m33: {
    points: [...hull(0, 0, [[3.0, -0.38, 0.1], [1.8, -0.45, 0.3], [0.6, -0.45, 0.45], [-1.5, -0.06, 0.15]]),
      { x: 2.92, y: -0.01, z: 0.6, share: 0.2, trail: 1 }, { x: -2.92, y: -0.01, z: 0.6, share: 0.2, trail: 2 }],
    trails: 3, names: ['hull', 'port tip float', 'starboard tip float'],
  },
  s6b: {
    points: [...hull(1.2, 0, [[3.5, -0.46, 0.05], [2.5, -0.5, 0.15], [0.6, -0.47, 0.225], [-1.0, -0.15, 0.075]]),
      ...hull(-1.2, 1, [[3.5, -0.46, 0.05], [2.5, -0.5, 0.15], [0.6, -0.47, 0.225], [-1.0, -0.15, 0.075]])],
    trails: 2, names: ['port float', 'starboard float'],
  },
  mc72: {
    points: [...hull(1.37, 0, [[3.5, -0.32, 0.05], [2.5, -0.49, 0.15], [1.0, -0.52, 0.225], [-0.5, -0.22, 0.075]]),
      ...hull(-1.37, 1, [[3.5, -0.32, 0.05], [2.5, -0.49, 0.15], [1.0, -0.52, 0.225], [-0.5, -0.22, 0.075]])],
    trails: 2, names: ['port float', 'starboard float'],
  },
};

export const SKIM = {
  /** with the whole of her bottom this far under, the water alone would carry her weight, m. Soft on purpose: the sea
   *  under her is known to a few centimetres at best, and a brush is meant to be a small, continuous push */
  carry: 0.22,
  /** the damper on her own vertical speed at a wet point, as a share of critical; it comes in over the first `onset` m
   *  (so the force grows from nothing at the surface) and can take the push to nought but never below it */
  zeta: 0.7, onset: 0.1,
  /** the most the water may push, in weights */
  cap: 1.2,
  /** drag: the airframe's planing resistance (04's `planeRatio`) plus this, as a share of the push; and as much as
   *  `dig` more as a point goes from `digFrom` to `digTo` m under (she is no longer brushing it: she is ploughing) */
  mu: 0.02, dig: 0.5, digFrom: 0.12, digTo: 0.45,
  /** a keel slides forward more easily than sideways: the push times this, per unit of sideways slip, at most `sideMost` */
  side: 1.2, sideMost: 0.4,
  /** the share of the water's turning moment that is felt (the rest is taken as given: her real centre of gravity is
   *  above the point the model turns her about) */
  torque: 0.5,
  // 04's own limits for an arrival it calls hard (FlightPhysics.ts, "the surface"): past any of them a contact is not
  // a skim, and 04's step judges it. test/arcade/flight/skim.ts checks they are still 04's
  sinkHard: 2.6, noseHard: -1.5 * DEG, bankHard: 12 * DEG,
  /** after her last wet step she still counts as touching for this long, s (so a frame that holds one wet step shows it) */
  latch: 0.1,
};

export interface TrailHit {
  /** wet in some step since the page last drained this */
  on: boolean;
  /** where on the water it first and last touched since then, and the sea's height there */
  x0: number; z0: number; x1: number; z1: number; y: number;
  /** the most the water pushed on this trail's points, in weights; the deepest any was under, m; wet steps */
  load: number; depth: number; steps: number;
}

const _sea: SeaPoint = { h: 0, sx: 0, sz: 0 };

/** One aircraft's skimming: the force of this step, and what has happened since she last flew dry. */
export class Skim {
  readonly hull: (typeof HULLS)[string];
  /** this step: the water's force in the world, N, and its moment in her own axes (as model6 takes moments) */
  readonly f = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 };
  /** a point of her is under the water this step */
  wet = false;
  /** why this contact is not a skim ('' while it is): 'steep', 'nose', 'bank' or 'deep' */
  unsafe: '' | 'steep' | 'nose' | 'bank' | 'deep' = '';
  /** this step: the push in weights; the lowest point's height over the water under it (below nought: under), m; the
   *  speed at which the wettest point is closing with the surface under it, along the surface's own normal, m/s (so a
   *  wave's face counts); and how far under the deepest point is */
  load = 0; clearance = 99; closing = 0; depth = 0;
  /** this step: the highest the sea stands under any point of her bottom, and the height of her lowest point, m (for the
   *  level of the crests, and how far under it she is: flyer.ts) */
  seaTop = -99; lowY = 99;
  /** seconds of the present contact (0 dry); seconds since she was last wet; contacts begun since reset() */
  wetT = 0; dryT = 99; contacts = 0;
  /** what the water's drag has taken from her speed in the present contact (or the last one), m/s; the longest contact so far, and the last one, s */
  speedLost = 0; longest = 0; lastT = 0;
  private deepSteps = 0;
  /** for the page: one per trail, drained once a frame */
  readonly trails: TrailHit[];

  constructor(readonly id: string) {
    this.hull = HULLS[id] ?? HULLS.s6b;
    this.trails = Array.from({ length: this.hull.trails }, () => ({ on: false, x0: 0, z0: 0, x1: 0, z1: 0, y: 0, load: 0, depth: 0, steps: 0 }));
  }

  reset(): void {
    this.wet = false; this.unsafe = ''; this.load = 0; this.clearance = 99; this.closing = 0; this.depth = 0;
    this.wetT = 0; this.dryT = 99; this.contacts = 0; this.speedLost = 0; this.longest = 0; this.lastT = 0; this.deepSteps = 0;
    const f = this.f; f.x = f.y = f.z = f.tx = f.ty = f.tz = 0;
    for (const t of this.trails) { t.on = false; t.load = t.depth = 0; t.steps = 0; }
  }

  /** the page has read the trails for this frame */
  drain(): void { for (const t of this.trails) { t.on = false; t.load = t.depth = 0; t.steps = 0; } }

  /** she touched within the last `latch` seconds */
  get touching(): boolean { return this.wet || this.dryT < SKIM.latch; }

  /**
   * One step: where her bottom is against the sea, and what the water does about it. Reads the rigid body as it is at
   * the start of the step and writes `f` (for airStep), the read-outs and the trails. Changes nothing of her.
   * The damper works on her OWN sink, not on how fast a wave's face comes up at her (at 200 km/h that is metres a second
   * on any chop): a crest is felt through the spring alone, which is what keeps it a tap and not a blow. (It was tried on
   * her sink against the sea's smoothed rise: the smoothing ran behind, and every swell's crest hit like its face.)
   */
  step(a: Airframe, s: AirState, sea: Sea, h: number): void {
    const A = aero(a), W = A.W, m = a.massKg, K = SKIM, f = this.f;
    f.x = f.y = f.z = f.tx = f.ty = f.tz = 0;
    // her axes in the world (X port, Y up, Z along the zero-lift line), and the fuselage's, NOSE_DATUM below it
    const q = s.q, xx = q.x * q.x, yy = q.y * q.y, zz = q.z * q.z, xy = q.x * q.y, xz = q.x * q.z, yz = q.y * q.z, wx = q.w * q.x, wy = q.w * q.y, wz = q.w * q.z;
    const Xx = 1 - 2 * (yy + zz), Xy = 2 * (xy + wz), Xz = 2 * (xz - wy);
    const Yx = 2 * (xy - wz), Yy = 1 - 2 * (xx + zz), Yz = 2 * (yz + wx);
    const Zx = 2 * (xz + wy), Zy = 2 * (yz - wx), Zz = 1 - 2 * (xx + yy);
    const cD = Math.cos(NOSE_DATUM), sD = Math.sin(NOSE_DATUM);
    const Fx = Zx * cD - Yx * sD, Fy = Zy * cD - Yy * sD, Fz = Zz * cD - Yz * sD;   // the fuselage's nose
    const Ux = Zx * sD + Yx * cD, Uy = Zy * sD + Yy * cD, Uz = Zz * sD + Yz * cD;   // its up
    // her turning, in the world
    const ox = Xx * s.w.x + Yx * s.w.y + Zx * s.w.z, oy = Xy * s.w.x + Yy * s.w.y + Zy * s.w.z, oz = Xz * s.w.x + Yz * s.w.y + Zz * s.w.z;
    const vh = Math.hypot(s.v.x, s.v.z), ihx = vh > 1 ? s.v.x / vh : Fx, ihz = vh > 1 ? s.v.z / vh : Fz;
    const kAll = W / K.carry;
    let wet = false, N = 0, lowest = 99, closing = 0, deepest = 0, drag = 0, keelWet = false, seen = 0, top = -99, lowY = 99;
    let tx = 0, ty = 0, tz = 0;
    for (const p of this.hull.points) {
      const rx = Xx * p.x + Ux * p.y + Fx * p.z, ry = Xy * p.x + Uy * p.y + Fy * p.z, rz = Xz * p.x + Uz * p.y + Fz * p.z;
      const px = s.p.x + rx, py = s.p.y + ry, pz = s.p.z + rz;
      sea.at(px, pz, _sea);
      const c = py - _sea.h;
      if (c < lowest) lowest = c;
      if (_sea.h > top) top = _sea.h;
      if (py < lowY) lowY = py;
      if (c >= 0) continue;
      const d = Math.min(-c, 1.2);
      // the point's own velocity: hers, and her turning about her reference point
      const vx = s.v.x + oy * rz - oz * ry, vy = s.v.y + oz * rx - ox * rz, vz = s.v.z + ox * ry - oy * rx;
      const un = (-vy + vx * _sea.sx + vz * _sea.sz) / Math.sqrt(1 + _sea.sx * _sea.sx + _sea.sz * _sea.sz);
      const k = kAll * p.share, cd = 2 * K.zeta * Math.sqrt(k * m * p.share);
      let n = Math.max(0, k * d + cd * -vy * Math.min(1, d / K.onset));
      n = Math.min(n, K.cap * W * Math.min(1, p.share * 2.5));
      if (n <= 0 && d < 0.002) continue;
      wet = true;
      if (p.trail === 0 || this.hull.trails === 2) keelWet = true;
      if (d > deepest) { deepest = d; closing = un; }
      // drag along her way over the water, more the deeper the point; and against her sliding sideways
      const mu = a.planeRatio + K.mu + K.dig * sstep(K.digFrom, K.digTo, d);
      const along = vx * ihx + vz * ihz, lat = vx * -ihz + vz * ihx;
      const dAlong = mu * n * (along > 0 ? 1 : -1), dSide = n * clamp((K.side * lat) / Math.max(vh, 20), -K.sideMost, K.sideMost);
      const gx = -dAlong * ihx - dSide * -ihz, gz = -dAlong * ihz - dSide * ihx;
      f.x += gx; f.y += n; f.z += gz;
      tx += ry * gz - rz * n; ty += rz * gx - rx * gz; tz += rx * n - ry * gx;
      N += n; drag += dAlong;
      const t = this.trails[p.trail];
      if (!t.on) { t.on = true; t.x0 = px; t.z0 = pz; t.steps = 0; t.load = 0; t.depth = 0; }
      t.x1 = px; t.z1 = pz; t.y = _sea.h;
      if (!(seen & (1 << p.trail))) { seen |= 1 << p.trail; t.steps++; }
      if (n / W > t.load) t.load = n / W;
      if (d > t.depth) t.depth = d;
    }
    // (the moment in her own axes; only a share of it is felt)
    // (all told the water pushes no more than `cap` weights: past that the whole of its force and moment is scaled down)
    if (N > K.cap * W) { const k = (K.cap * W) / N; f.x *= k; f.y *= k; f.z *= k; tx *= k; ty *= k; tz *= k; drag *= k; N = K.cap * W; }
    f.tx = (tx * Xx + ty * Xy + tz * Xz) * K.torque; f.ty = (tx * Yx + ty * Yy + tz * Yz) * K.torque; f.tz = (tx * Zx + ty * Zy + tz * Zz) * K.torque;
    this.seaTop = top; this.lowY = lowY;
    this.wet = wet; this.load = N / W; this.clearance = lowest; this.depth = deepest; this.closing = wet ? closing : 0;
    // ---- is it a skim? 04's limits for a firm arrival, on her own sink, her attitude and her bank; and not deep
    this.unsafe = '';
    if (wet) {
      const draft = -Math.min(...this.hull.points.map((p) => p.y));
      if (-s.v.y > K.sinkHard) this.unsafe = 'steep';
      else if (keelWet && s.theta < K.noseHard) this.unsafe = 'nose';
      else if (Math.abs(s.phi) > K.bankHard) this.unsafe = 'bank';
      // (under by more than her draught for four steps running: one reading of the sea a frame old is not a plunge)
      else if (deepest > draft) { if (++this.deepSteps >= 4) this.unsafe = 'deep'; } else this.deepSteps = 0;
    } else this.deepSteps = 0;
    // ---- the contact's own account
    if (wet) {
      if (this.wetT <= 0 && this.dryT >= K.latch) { this.contacts++; this.speedLost = 0; }
      this.wetT += h; this.dryT = 0;
      this.speedLost += (drag / m) * h;
      if (this.wetT > this.longest) this.longest = this.wetT;
    } else { if (this.dryT >= K.latch && this.wetT > 0) { this.lastT = this.wetT; this.wetT = 0; } this.dryT += h; }
  }
}

/** the sea as one level surface (the tests' own, and the page's when it has nothing better) */
export class FlatSea implements Sea {
  h = 0;
  at(_x: number, _z: number, out: SeaPoint): SeaPoint { out.h = this.h; out.sx = 0; out.sz = 0; return out; }
}

/**
 * The sea near her, from the heights the engine reads back for points the page asked about a frame or three ago.
 * Each reading is a height and a slope at a place; the sea at another place nearby is the heights read near it, weighted
 * by nearness (the slopes are kept for the record of how fast she closes with a wave's face, and for nothing else).
 * With nothing near, it is `base`: the one height the fleet keeps under her. Readings are dropped when they are `maxAge` old (a wave moves on).
 */
export class SeaPatch implements Sea {
  readonly base = { x: 0, z: 0, h: 0, sx: 0, sz: 0 };
  /** how far a reading reaches, m; how long it is kept, s; the steepest slope believed */
  reach = 3; maxAge = 0.22; steepest = 0.5;
  private readonly cap: number;
  private readonly X: Float64Array; private readonly Z: Float64Array; private readonly H: Float64Array;
  private readonly SX: Float64Array; private readonly SZ: Float64Array; private readonly T: Float64Array;
  private n = 0; private head = 0;
  /** readings used by the last at() (0: the base plane answered) */
  used = 0;

  constructor(cap = 64) {
    this.cap = cap;
    this.X = new Float64Array(cap); this.Z = new Float64Array(cap); this.H = new Float64Array(cap);
    this.SX = new Float64Array(cap); this.SZ = new Float64Array(cap); this.T = new Float64Array(cap).fill(-1e9);
  }

  get count(): number { return this.n; }
  clear(): void { this.n = 0; this.head = 0; this.T.fill(-1e9); }

  add(x: number, z: number, h: number, sx: number, sz: number, t: number): void {
    if (!Number.isFinite(h)) return;
    const i = this.head; this.head = (this.head + 1) % this.cap; if (this.n < this.cap) this.n++;
    const L = this.steepest;
    this.X[i] = x; this.Z[i] = z; this.H[i] = h; this.SX[i] = clamp(Number.isFinite(sx) ? sx : 0, -L, L); this.SZ[i] = clamp(Number.isFinite(sz) ? sz : 0, -L, L); this.T[i] = t;
  }

  /** forget readings older than maxAge */
  prune(now: number): void { for (let i = 0; i < this.cap; i++) if (now - this.T[i] > this.maxAge) this.T[i] = -1e9; }

  /** is there a reading within reach of this place? */
  known(x: number, z: number): boolean {
    const R2 = this.reach * this.reach;
    for (let i = 0; i < this.cap; i++) { if (this.T[i] < -1e8) continue; const dx = x - this.X[i], dz = z - this.Z[i]; if (dx * dx + dz * dz <= R2) return true; }
    return false;
  }

  at(x: number, z: number, out: SeaPoint): SeaPoint {
    const R2 = this.reach * this.reach;
    let w = 0, h = 0, sx = 0, sz = 0, used = 0;
    for (let i = 0; i < this.cap; i++) {
      if (this.T[i] < -1e8) continue;
      const dx = x - this.X[i], dz = z - this.Z[i], r2 = dx * dx + dz * dz;
      if (r2 > R2) continue;
      const k = (1 - r2 / R2) ** 2 / (r2 + 0.05);
      // (the height as it was read, not carried here along the reading's slope: that slope is taken over a third of a
      // metre, a ripple's, and three metres along it is a metre wrong. Flown in the page so, she was "under" by 60 to 90
      // cm where she was not, and 04 was handed arrivals that never were)
      w += k; h += k * this.H[i]; sx += k * this.SX[i]; sz += k * this.SZ[i]; used++;
    }
    this.used = used;
    if (w > 1e-6) { out.h = h / w; out.sx = sx / w; out.sz = sz / w; return out; }
    const b = this.base;
    out.h = b.h; out.sx = b.sx; out.sz = b.sz;
    return out;
  }
}
