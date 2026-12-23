// The water under a flying aircraft (18 Flight, 2026-12-20; made the whole of the contact on 2026-12-22): her hull or
// a float meeting the sea while she is still flying, from a kiss to a crash.
// Pure numbers (no engine, no DOM); flown whole under Node in test/arcade/flight/skim.ts.
//
// Why it exists. Any meeting with the sea used to be a landing: flyer.ts handed the step to 04's airborne model the
// moment her reference point reached the water, and 04's rule (FlightPhysics.ts, "the surface") judges by speed
// alone as well as by sink and attitude: a hard arrival above 1.7 times her stalling speed, a crash above 2.4. And
// the Instructor kept her off the water while she was faster than 1.5 times her stalling speed, so that rule was
// never met at speed. The first skim (2026-12-20) let a gentle touch through a narrow door and gave everything else
// back to 04's rule. Lekan flew it and it still held her off; he asked (2026-12-22) for the water itself: fly her down
// until hull or floats touch; if the contact is survivable she skims, if it is violent she is hurt or thrown, and if
// it cannot be survived she crashes at that moment. So, at the flight model's own step (1/120 s), while she is too
// fast to alight (04's ALIGHT_MAX; slower, an alighting is 04's exactly as it was):
//   · where the water is: asked of a `Sea` at each of a few points along her keel or her float keels (HULLS, measured
//     on the models), each carried to where her attitude puts it. Not the one height the fleet keeps under her
//     reference point, and not the height the read-out shows (which stops at nought)
//   · what the water does to a wet point: a spring on how far under it is, and a damper on the speed at which her
//     BOTTOM is closing with the water along the bottom's own normal. That speed is her sink, plus her forward speed
//     times her keel's angle to the water (bow up, she planes on it; bow down there is nothing to plane on and she
//     buries), plus her forward speed times the slope of the wave's face under her hull. It drags her back by a share
//     of the push, more the deeper the point is, and a buried point is dragged whatever it carries
//   · how bad it is has two measures, and they are different things (SKIM, "how bad a contact is"):
//       - the MEETING: her own sink, at the point of her bottom that goes in, in the step it goes in (that point's
//         velocity: hers and her turning about her reference point). Over `hitHard` (2.6 m/s) she is hurt there and
//         then; at `hitCrash` (6 m/s) she does not survive it ('steep'). On flat water with no turning that sink is
//         her speed times the sine of her path's angle under the horizon: at 5 degrees it is 6 m/s at 247.8 km/h.
//         It is not a speed limit: at 205 km/h a sink of 0.3 m/s is a skim, and at 204 a sink of 7 is a wreck
//       - the PUSH while she is in it, in her own weights: under about four it is a touch or a bounce; over `hurtFrom`
//         (4) her structure is hurt for as long as it lasts; at `breakAt` (9) held for `steps` (4) steps of 1/120 s
//         it gives way ('broke'). (This line said "six and a half" until 2026-12-23: that was the figure before the
//         model was set against the real sea on 2026-12-22, and was never the code's since.)
//     and bow buried and nose-down, a wing in, or gone under: she crashes there and then (`crash`)
//   · nothing holds her to the water and nothing holds her off it. Lift the nose and she is away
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
  /** with the whole of her bottom this far under, the water's spring alone would carry her weight, m; and the spring
   *  stiffens with depth: its push is multiplied by one plus the square of (depth over `stiffen`). The top of a crest
   *  clipped a hand's breadth deep is a nudge; a wave's face taken thirty centimetres deep is several of her weights.
   *  (Flown in the page with a spring and damper that were stiff from the surface down, every crest of a calm sea was
   *  a blow of three to five weights at ten centimetres and threw her clear: 4 to 6 g, wet a twentieth of the time) */
  carry: 0.25, stiffen: 0.25,
  /** the damper, as a share of critical, on the speed at which a wet point of her bottom closes with the water along
   *  her bottom's own normal (see the head of this file); it comes in over the first `onset` m, so that the force grows
   *  from nothing at the surface, and it can take the push to nought but never below it: the water does not pull */
  zeta: 0.5, onset: 0.3,
  /** a ceiling on the water's whole push, in weights, for the arithmetic's sake (she has broken up long before it) */
  most: 12,
  /** drag: the airframe's planing resistance (04's `planeRatio`) plus this, as a share of the push; and as much as
   *  `dig` more as a point goes from `digFrom` to `digTo` m under (she is no longer brushing it: she is ploughing) */
  mu: 0.02, dig: 0.5, digFrom: 0.12, digTo: 0.45,
  /** ...and a buried point is dragged whatever it carries (a bow that is under and nose-down carries nothing): this
   *  share of her weight for the whole of her bottom at `ploughV` m/s, going with the square of her speed */
  plough: 1.2, ploughV: 55,
  /** a keel slides forward more easily than sideways: the push times this, per unit of sideways slip, at most `sideMost` */
  side: 1.2, sideMost: 0.4,
  /** the share of the water's turning moment that is felt (the rest is taken as given: her real centre of gravity is
   *  above the point the model turns her about) */
  torque: 0.5,
  /** the wave's face under her: the sea's slope along her way at the scale of her hull (a line through the heights
   *  under her bottom's points), followed over `faceS` seconds and believed no steeper than `faceMost` */
  faceS: 0.08, faceMost: 0.14,
  /** ...and the sea under any one point of her is believed to rise or fall no faster than that face does at her speed,
   *  plus `seaOwn` m/s for the wave's own motion. What she is told of the sea can be late (the page's readings are a
   *  frame or three old, and when none is near there is one height, older still, that moves in steps): flown on the
   *  box with the readings half a second late, that one height stepped up 49 cm in a frame under her keel, which made a
   *  kiss at 0.4 m/s into 8 of her weights and a crash. A step in what is known is not a wall of water */
  seaOwn: 1,
  // ---- how bad a contact is
  /** (set against the real sea, flown in the page: on the game's default sea at 200 km/h a swell's face comes up under
   *  her at four to five metres a second, and met gently she is thirty to forty-five centimetres into it a tenth of a
   *  second later with six of her weights on her. That is a violent bounce that costs her something, not a wreck; a
   *  storm's faces, or the same sea at 280 km/h, are more than she can take)
   *  the water's push, in her own weights: above `hurtFrom` her structure is hurt, by `hurtRate` of itself a second
   *  for each weight over (Arcade's share of that is its DAMAGE_RULES.impact); at `breakAt`, held for `steps` steps,
   *  it gives way and she crashes */
  hurtFrom: 4, hurtRate: 0.9, breakAt: 9,
  /** the speed she meets the water at: her OWN sink at the point that first goes in, m/s, by 04's own two figures for
   *  an arrival. Over `hitHard` she is hurt at the moment of it, by `hitHurt` of herself at `hitCrash` (less below,
   *  as the square of how far over); at `hitCrash` she does not survive. (A wave coming up at her is not counted
   *  here: a short steep one is clipped, not met, and a long one is felt as what it is, the water's push: `hurtFrom`.
   *  Counted, a quarter-metre chop at 200 km/h read as six metres a second and every touch was a wreck) */
  hitHard: 2.6, hitCrash: 6, hitHurt: 0.9,
  /** ...and in the damper, the wave's face coming up at her counts for this share of what it is (a planing bottom
   *  meets a face at a glance, and the short steep ones are half under her hull at a time) */
  faceShare: 0.5,
  /** nose first: her bow this far under while her keel is this much nose-down against the water, for `steps` steps */
  noseDeep: 0.5, noseDown: -5 * DEG,
  /** a wing in: banked past this with anything wet (04's own figure for a crash); or a float that is out from her
   *  centre line (a wing-tip float, or one of a pair) this far under, for `steps` steps: by then her wing is in with it */
  wingIn: 35 * DEG, floatIn: 0.6,
  /** gone under: her deepest point this far down, for `steps` steps running (one reading of the sea a frame old is not a plunge) */
  sunk: 0.8, steps: 4,
  /** after her last wet step she still counts as touching for this long, s (so a frame that holds one wet step shows
   *  it), and a wet step within it is the same contact for the page's spray, its wake and the count of contacts. It is
   *  NOT what decides whether a meeting is judged: every time she goes from dry to wet her sink there is judged
   *  (2026-12-23; see `again`). Counted in whole steps: dry for under 0.1 s (11 steps or fewer) is the same contact,
   *  0.1 s or more (12 steps) is a new one */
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

/** One aircraft against the water: the force of this step, how bad it is, and what has happened since she last flew dry. */
export class Skim {
  readonly hull: (typeof HULLS)[string];
  /** this step: the water's force in the world, N, and its moment in her own axes (as model6 takes moments) */
  readonly f = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 };
  /** a point of her is under the water this step */
  wet = false;
  /** she cannot survive this contact ('' while she can): her structure gave way ('broke'), her bow went under nose-down
   *  ('nose'), a wing went in ('wing'), she met it too fast ('steep'), or she is under ('deep'). The flyer ends the
   *  flight on it, at this step */
  crash: '' | 'steep' | 'broke' | 'nose' | 'wing' | 'deep' = '';
  /** this step: the push in weights; the lowest point's height over the water under it (below nought: under), m; the
   *  speed at which the deepest wet point of her bottom is closing with the water along her bottom's own normal, m/s
   *  (her sink, her keel's angle to the water at her speed, and the wave's face: see SKIM.zeta); how far under the
   *  deepest point is, m */
  load = 0; clearance = 99; closing = 0; depth = 0;
  /** this step: the highest the sea stands under any point of her bottom, and the height of her lowest point, m */
  seaTop = -99; lowY = 99;
  /** the wave's face under her hull: the sea's rise per metre along her way, as followed (SKIM.faceS) */
  face = 0;
  /** seconds of the present contact (0 dry); seconds since she was last wet; contacts begun since reset() */
  wetT = 0; dryT = 99; contacts = 0;
  /** what the water's drag has taken from her speed in the present contact (or the last one), m/s; the longest contact so far, and the last one, s */
  speedLost = 0; longest = 0; lastT = 0;
  /** the present contact (or the last one): the speed she met the water at, m/s (her own sink there: SKIM.hitHard),
   *  and the most the water has pushed in it, in weights; the hardest meeting and the most push of any contact since
   *  reset(); and true for the one step in which a contact begins (the flyer charges the meeting to her then) */
  hit = 0; peak = 0; worst = 0; hitMost = 0; began = false;
  /** true for the one step in which she goes back in, inside the same contact, HARDER than the meeting that contact
   *  has been charged for (`hitWas`, m/s; `hit` is then the new one). The flyer charges her the difference, so the same
   *  meeting is never charged twice, and a hard strike a tenth of a second after a kiss is not let off as part of the
   *  kiss. (Until 2026-12-23 a wet step up to 13 steps after the last one took the old contact's figure whatever it
   *  met the water at: forced, a kiss at 0.4 m/s and a strike at 7 m/s thirteen steps later was no crash, and fourteen
   *  steps later it was.) */
  again = false; hitWas = 0;
  private lastH = 1 / 120;
  private deepSteps = 0; private noseSteps = 0; private overSteps = 0; private sideSteps = 0; private faceKnown = false;
  private readonly bows: number[];
  // (each point this step: where it is from her reference point, its height, the sea under it, how far along her way)
  private readonly R: Float64Array;
  // (the sea as believed under each point at the last step; and whether there was a last step)
  private readonly H0: Float64Array; private seaKnown = false;
  /** for the page: one per trail, drained once a frame */
  readonly trails: TrailHit[];

  constructor(readonly id: string) {
    this.hull = HULLS[id] ?? HULLS.s6b;
    this.trails = Array.from({ length: this.hull.trails }, () => ({ on: false, x0: 0, z0: 0, x1: 0, z1: 0, y: 0, load: 0, depth: 0, steps: 0 }));
    const P = this.hull.points, zMost = Math.max(...P.map((p) => p.z));
    this.bows = P.map((p, i) => (p.z > zMost - 0.01 ? i : -1)).filter((i) => i >= 0);
    this.R = new Float64Array(P.length * 6); this.H0 = new Float64Array(P.length);
  }

  reset(): void {
    this.wet = false; this.crash = ''; this.load = 0; this.clearance = 99; this.closing = 0; this.depth = 0;
    this.wetT = 0; this.dryT = 99; this.contacts = 0; this.speedLost = 0; this.longest = 0; this.lastT = 0;
    this.hit = 0; this.peak = 0; this.worst = 0; this.hitMost = 0; this.began = false; this.again = false; this.hitWas = 0; this.face = 0; this.faceKnown = false; this.seaKnown = false;
    this.deepSteps = 0; this.noseSteps = 0; this.overSteps = 0; this.sideSteps = 0;
    const f = this.f; f.x = f.y = f.z = f.tx = f.ty = f.tz = 0;
    for (const t of this.trails) { t.on = false; t.load = t.depth = 0; t.steps = 0; }
  }

  /** the page has read the trails for this frame */
  drain(): void { for (const t of this.trails) { t.on = false; t.load = t.depth = 0; t.steps = 0; } }

  /** she touched within the last `latch` seconds */
  get touching(): boolean { return this.wet || this.dryT < SKIM.latch - 0.5 * this.lastH; }

  /**
   * One step: where her bottom is against the sea, what the water does about it, and whether she can survive it.
   * Reads the rigid body as it is at the start of the step and writes `f` (for airStep), the read-outs and the trails.
   * Changes nothing of her.
   */
  step(a: Airframe, s: AirState, sea: Sea, h: number): void {
    const A = aero(a), W = A.W, m = a.massKg, K = SKIM, f = this.f, P = this.hull.points, R = this.R;
    const wasWet = this.wet; this.lastH = h;
    f.x = f.y = f.z = f.tx = f.ty = f.tz = 0;
    // her axes in the world (X port, Y up, Z along the zero-lift line), and the fuselage's, NOSE_DATUM below it
    const q = s.q, xx = q.x * q.x, yy = q.y * q.y, zz = q.z * q.z, xy = q.x * q.y, xz = q.x * q.z, yz = q.y * q.z, wx = q.w * q.x, wy = q.w * q.y, wz = q.w * q.z;
    const Xx = 1 - 2 * (yy + zz), Xy = 2 * (xy + wz), Xz = 2 * (xz - wy);
    const Yx = 2 * (xy - wz), Yy = 1 - 2 * (xx + zz), Yz = 2 * (yz + wx);
    const Zx = 2 * (xz + wy), Zy = 2 * (yz - wx), Zz = 1 - 2 * (xx + yy);
    const cD = Math.cos(NOSE_DATUM), sD = Math.sin(NOSE_DATUM);
    const Fx = Zx * cD - Yx * sD, Fy = Zy * cD - Yy * sD, Fz = Zz * cD - Yz * sD;   // the fuselage's nose
    const Ux = Zx * sD + Yx * cD, Uy = Zy * sD + Yy * cD, Uz = Zz * sD + Yz * cD;   // its up: her bottom faces the other way
    // her turning, in the world
    const ox = Xx * s.w.x + Yx * s.w.y + Zx * s.w.z, oy = Xy * s.w.x + Yy * s.w.y + Zy * s.w.z, oz = Xz * s.w.x + Yz * s.w.y + Zz * s.w.z;
    const vh = Math.hypot(s.v.x, s.v.z), ihx = vh > 1 ? s.v.x / vh : Fx, ihz = vh > 1 ? s.v.z / vh : Fz;
    // ---- 1. where each point of her bottom is, and the sea under it
    let lowest = 99, top = -99, lowY = 99, sumA = 0, sumH = 0;
    const most = (vh * K.faceMost + K.seaOwn) * h;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], o = i * 6;
      const rx = Xx * p.x + Ux * p.y + Fx * p.z, ry = Xy * p.x + Uy * p.y + Fy * p.z, rz = Xz * p.x + Uz * p.y + Fz * p.z;
      const py = s.p.y + ry;
      sea.at(s.p.x + rx, s.p.z + rz, _sea);
      // (the sea here as believed: what is known of it now, reached no faster than a wave's face can come: SKIM.seaOwn)
      const seaH = this.seaKnown ? clamp(_sea.h, this.H0[i] - most, this.H0[i] + most) : _sea.h;
      this.H0[i] = seaH;
      const al = rx * ihx + rz * ihz;
      R[o] = rx; R[o + 1] = ry; R[o + 2] = rz; R[o + 3] = py; R[o + 4] = seaH; R[o + 5] = al;
      sumA += al; sumH += seaH;
      const c = py - seaH;
      if (c < lowest) lowest = c;
      if (seaH > top) top = seaH;
      if (py < lowY) lowY = py;
    }
    this.seaKnown = true;
    // ---- 2. the wave's face at the scale of her hull: the line through those heights, along her way
    {
      const mA = sumA / P.length, mH = sumH / P.length;
      let cov = 0, vr = 0;
      for (let i = 0; i < P.length; i++) { const dA = R[i * 6 + 5] - mA; cov += dA * (R[i * 6 + 4] - mH); vr += dA * dA; }
      const raw = vr > 0.5 ? clamp(cov / vr, -K.faceMost, K.faceMost) : 0;
      this.face = this.faceKnown ? this.face + (raw - this.face) * (1 - Math.exp(-h / K.faceS)) : raw;
      this.faceKnown = true;
    }
    // ---- 3. the water on each wet point
    const kAll = W / K.carry, cAll = 2 * K.zeta * Math.sqrt(kAll * m), q2 = Math.min(1.6, (vh / K.ploughV) ** 2);
    let wet = false, N = 0, closing = 0, deepest = 0, drag = 0, seen = 0, hitNow = 0, bowDeep = 0, sideDeep = 0;
    let tx = 0, ty = 0, tz = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], o = i * 6, c = R[o + 3] - R[o + 4];
      if (c >= -0.002) continue;
      const rx = R[o], ry = R[o + 1], rz = R[o + 2], d = Math.min(-c, 1.5);
      // the point's own velocity: hers, and her turning about her reference point
      const vx = s.v.x + oy * rz - oz * ry, vy = s.v.y + oz * rx - ox * rz, vz = s.v.z + ox * ry - oy * rx;
      const along = vx * ihx + vz * ihz, lat = vx * -ihz + vz * ihx;
      // how fast her bottom is closing with the water here, along her bottom's own normal
      const wn = -(vx * Ux + vy * Uy + vz * Uz) + K.faceShare * along * this.face * Uy;
      const n = Math.max(0, (kAll * d * (1 + (d / K.stiffen) ** 2) + cAll * wn * Math.min(1, d / K.onset)) * p.share);
      wet = true;
      if (d > deepest) { deepest = d; closing = wn; }
      // ...and her own sink here: what she met the water at
      if (-vy > hitNow) hitNow = -vy;
      if (this.bows.includes(i) && d > bowDeep) bowDeep = d;
      if (Math.abs(p.x) > 0.5 && d > sideDeep) sideDeep = d;
      // drag along her way over the water: a share of the push, more the deeper the point, and a buried point's own
      const dug = sstep(K.digFrom, K.digTo, d);
      const dAlong = ((a.planeRatio + K.mu + K.dig * dug) * n + K.plough * W * p.share * dug * q2) * (along > 0 ? 1 : -1);
      // ...and against her sliding sideways
      const dSide = n * clamp((K.side * lat) / Math.max(vh, 20), -K.sideMost, K.sideMost);
      const gx = -dAlong * ihx - dSide * -ihz, gz = -dAlong * ihz - dSide * ihx;
      f.x += gx; f.y += n; f.z += gz;
      tx += ry * gz - rz * n; ty += rz * gx - rx * gz; tz += rx * n - ry * gx;
      N += n; drag += dAlong;
      const t = this.trails[p.trail];
      if (!t.on) { t.on = true; t.x0 = s.p.x + rx; t.z0 = s.p.z + rz; t.steps = 0; t.load = 0; t.depth = 0; }
      t.x1 = s.p.x + rx; t.z1 = s.p.z + rz; t.y = R[o + 4];
      if (!(seen & (1 << p.trail))) { seen |= 1 << p.trail; t.steps++; }
      if (n / W > t.load) t.load = n / W;
      if (d > t.depth) t.depth = d;
    }
    if (N > K.most * W) { const k = (K.most * W) / N; f.x *= k; f.y *= k; f.z *= k; tx *= k; ty *= k; tz *= k; drag *= k; N = K.most * W; }
    // (the moment in her own axes; only a share of it is felt)
    f.tx = (tx * Xx + ty * Xy + tz * Xz) * K.torque; f.ty = (tx * Yx + ty * Yy + tz * Yz) * K.torque; f.tz = (tx * Zx + ty * Zy + tz * Zz) * K.torque;
    this.seaTop = top; this.lowY = lowY;
    this.wet = wet; this.load = N / W; this.clearance = lowest; this.depth = deepest; this.closing = wet ? closing : 0;
    // ---- 4. can she survive it?
    this.crash = '';
    if (wet) {
      // her keel against the water: bow up positive
      const trim = Math.asin(clamp(Fy, -1, 1)) - Math.atan(this.face);
      this.overSteps = N / W >= K.breakAt ? this.overSteps + 1 : 0;
      this.noseSteps = bowDeep > K.noseDeep && trim < K.noseDown ? this.noseSteps + 1 : 0;
      this.deepSteps = deepest > K.sunk ? this.deepSteps + 1 : 0;
      // (a float out from her centre line buried, and she is banked onto it: not both floats of a pair sitting deep together)
      this.sideSteps = sideDeep > K.floatIn && Math.abs(s.phi) > 6 * DEG ? this.sideSteps + 1 : 0;
      if (this.overSteps >= K.steps) this.crash = 'broke';
      else if (Math.abs(s.phi) > K.wingIn || this.sideSteps >= K.steps) this.crash = 'wing';
      else if (this.noseSteps >= K.steps) this.crash = 'nose';
      else if (this.deepSteps >= K.steps) this.crash = 'deep';
    } else { this.deepSteps = 0; this.noseSteps = 0; this.overSteps = 0; this.sideSteps = 0; }
    // ---- the contact's own account
    this.again = false;
    if (wet) {
      // (a new contact, for the count and the page: dry for the latch or longer. In whole steps: the times are sums of
      // steps, and "a tenth of a second" must not turn on the last bit of one)
      this.began = this.wetT <= 0 && this.dryT > K.latch - 0.5 * h;
      if (this.began) { this.contacts++; this.speedLost = 0; this.hit = hitNow; this.hitWas = 0; this.peak = 0; }
      // (back in within the same contact: judged too, for what it is over the meeting already charged)
      else if (!wasWet && hitNow > this.hit) { this.again = true; this.hitWas = this.hit; this.hit = hitNow; }
      if (this.began || this.again) { if (hitNow > this.hitMost) this.hitMost = hitNow; if (hitNow >= K.hitCrash) this.crash = 'steep'; }
      this.wetT += h; this.dryT = 0;
      this.speedLost += (drag / m) * h;
      if (this.load > this.peak) this.peak = this.load;
      if (this.load > this.worst) this.worst = this.load;
      if (this.wetT > this.longest) this.longest = this.wetT;
    } else { this.began = false; this.dryT += h; if (this.dryT > K.latch - 0.5 * h && this.wetT > 0) { this.lastT = this.wetT; this.wetT = 0; } }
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
  /** ...and with nothing within `reach`, readings up to this far off are used before the base, m */
  far = 18;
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
    // nothing within reach: the readings there are further off (a swell is tens of metres long, and they are fresher
    // than the one height under her), the nearer the more; and with none of those either, that one height
    const F2 = this.far * this.far;
    for (let i = 0; i < this.cap; i++) {
      if (this.T[i] < -1e8) continue;
      const dx = x - this.X[i], dz = z - this.Z[i], r2 = dx * dx + dz * dz;
      if (r2 > F2) continue;
      const k = 1 / (r2 * r2 + 1);
      w += k; h += k * this.H[i];
    }
    if (w > 1e-9) { out.h = h / w; out.sx = 0; out.sz = 0; return out; }
    const b = this.base;
    out.h = b.h; out.sx = b.sx; out.sz = b.sz;
    return out;
  }
}
