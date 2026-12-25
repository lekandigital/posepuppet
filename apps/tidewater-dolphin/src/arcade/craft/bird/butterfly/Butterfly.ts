// The butterfly: what is its own. The flying is the shared core's (core/flight.ts) on the
// definition in species.ts: a body of half a gram that its own wingbeats carry, in air a pterosaur
// would not notice. Here is the rest of being one: sitting on a flower, lifting off it, coming down
// on what it aims at, closing its wings, opening them to the sun, and how warm it is.
//
//   perched   on a flower, a leaf or the ground. Wings closed over the back (resting; on a flower,
//             feeding), or open to the sun (basking: arms held wide, or Shift). A lift of the arms
//             (or Space) and it is away.
//   takeoff   the legs push, the first downstroke.
//   air       the shared core. The player sets the rhythm and strength of BURSTS; the wings beat
//             9.8 times a second whatever the arms do. Arms wide: a glide. Lean: a new heading.
//   landing   arms down (or Q) beside a flower, over one, or flying at one from under three metres
//             (flowers.ts inAim), or low over the ground: it goes to it, feet first, and settles. With nothing
//             near, closed wings are just a fall, until they open again.
//
// It cannot settle on water: it touches and lifts away (a gentle rule; a real one would be lost).
// Warmth: the thorax warms in the sun (fast when basking) and with flying, cools in shade. A warm
// butterfly beats harder. In this bay by day the difference is small, and that is the truth of it;
// the rates are quicker than life so that it can be felt at all (the species record says so).

import type { CraftContext, CraftHelp } from '../../../kernel/craft';
import { flightStep } from '../core/flight';
import { clamp, smooth, wrapPi, type Flight, type Intent } from '../core/types';
import type { CamSpec } from '../shared/camera';
import type { CourseKind, CourseLaw } from '../shared/course';
import type { RestState } from '../shared/events';
import { FlyingAnimal, type AnimalHost, type Home, type Model } from '../shared/FlyingAnimal';
import { keyFor } from '../shared/settings';
import type { Perch, Perches } from './flowers';
import { guide, type Guide } from './guide';
import { insideWalls, towerShadow, type Placed } from './lighthouse';
import { manner } from './manner';
import { bankLee, nearGround } from './nearAir';
import type { Plants } from './plants';
import { MONARCH } from './species';

/** which model stands for the butterfly, and what its clips are called: another butterfly is another entry */
export interface ButterflyModel {
  id: string;
  file: string;
  /** metres of world to a metre of file */
  scale: number;
  clips: { beat: string; glide: string; takeoff: string; land: string; rest: string; idle: string; spread: string };
  /** the joint the model is held by (the thorax) */
  body: string;
  credit: string;
}

export const MODELS: Record<string, ButterflyModel> = {
  monarch: {
    id: 'monarch', file: 'models/arcade/bird/butterfly/monarch.glb', scale: 1,
    clips: { beat: 'flutter', glide: 'glide', takeoff: 'takeoff', land: 'land', rest: 'rest', idle: 'perched', spread: 'spread' },
    body: 'thorax_56',
    credit: 'Monarch Butterfly (Danaus plexippus) - Animated, by Animal Animator',
  },
};

export { REACH, AIM, OVER, DROP } from './flowers';

/** by keys, wings beating, no nose key: the nose that holds a monarch level, and how hard it leans against a climb or a sink */
const LEVEL_NOSE = -0.29, LEVEL_GAIN = 0.5;
/** the nose asked for to hold height, from its smoothed rate of climb (m/s) */
export const steadyNose = (climb: number): number => clamp(LEVEL_NOSE - LEVEL_GAIN * climb, -0.8, 0.4);

/** its first moment in the air: nothing is settled on, and a body's dropped arms do not close the wings, s */
export const LIFT_OFF_S = 1.2;

/** A touch of the ground with the wings working: it is put back on the surface, what it had of speed INTO the slope
 *  is gone (so it goes along a bank it has flown at, not up it for nothing and not into it), and it is off again at
 *  a third of a metre a second. On level ground: exactly the touch it always had. */
export function touchGround(s: Flight, ground: (x: number, z: number) => number, footY: number): void {
  const e = 0.4, g = Math.max(ground(s.x, s.z), 0);
  const gx = (Math.max(ground(s.x + e, s.z), 0) - Math.max(ground(s.x - e, s.z), 0)) / (2 * e), gz = (Math.max(ground(s.x, s.z + e), 0) - Math.max(ground(s.x, s.z - e), 0)) / (2 * e);
  const n = 1 / Math.hypot(gx, 1, gz), nx = -gx * n, ny = n, nz = -gz * n, vn = s.vx * nx + s.vy * ny + s.vz * nz;
  if (vn < 0) { s.vx -= vn * nx; s.vy -= vn * ny; s.vz -= vn * nz; }
  s.y = g + footY + 0.006;
  if (s.vy < 0.35) s.vy = 0.35;
}
/** a settling can be taken back until this share of it is done (after that its feet are as good as down) */
export const ABORT_UNTIL = 0.8;
/** Has the player changed their mind about a settling that is `u` (0..1) done? A new beat, with the wings no longer asked in. */
export function settleAborted(u: number, fold: boolean, newBeat: boolean): boolean {
  return newBeat && !fold && u < ABORT_UNTIL;
}
/** how far from the perch it left before that perch is somewhere to settle again, m */
export const CLEAR_M = 1.6;
/** for how long after a wall last stopped it a monarch under Mouse Aim corrects for no wind, s */
export const WALL_HOLD_S = 0.3;
/** The wind a monarch corrects for under Mouse Aim, a frame on (`d`, changed in place): the air's own movement over
 *  the last half second (it does not chase every lump). At rest it is carried nowhere and corrects for nothing: off
 *  a perch it finds its drift as it goes, over its first second in the air, so a lift-off under Mouse Aim does not
 *  begin with a swing into the wind. And held by a wall it is carried nowhere either (2026-12-25): stopped there its
 *  speed through the air is only the wind's, so the aim's law (core/aim.ts crabFor) asked for all sixty degrees into
 *  any wind across the aim over 1.3 m/s, which in the lee of a building is into the building. A monarch whose aim
 *  lay across the corner of the keeper's house stayed at that corner for 45 s in a page (t25g-haze-mouse-legacy; the
 *  "dither at the tower's foot" of 2026-12-22 was the same place). Held by a wall it heads where the aim points and
 *  goes along the wall; free of it, it finds its drift again as it does off a perch. `sinceWallS`: seconds since a
 *  wall last took speed from it. */
export function driftStep(d: { x: number; z: number }, air: { x: number; z: number }, dt: number, flying: boolean, sinceWallS: number): void {
  if (!flying || sinceWallS < WALL_HOLD_S) { d.x = 0; d.z = 0; return; }
  const k = 1 - Math.exp(-dt / 0.5);
  d.x += (air.x - d.x) * k; d.z += (air.z - d.z) * k;
}
/** the view's change from rest to flight and back (its height over the animal, how far ahead it looks: 22 degrees of
 *  tilt on the lighthouse's rail) is made as a spring of this period: about two seconds, from still to still, never faster than 35 degrees a second */
export const POSE_EASE_S = 0.4;
export { STRONG_BREEZE } from './guide';
/** how much of the full nose-up the W key gives the butterfly */
export const KEY_NOSE_UP = 0.55;
/** How it flies a course held for the player (shared/course.ts). CLIMB is its W key and its beat key held: it climbs
 *  as it flies. DESCEND is its S key held: the stoop (manner.ts: the beats stop, the wings half in, about four metres
 *  a second down through its air and still steered: what brings it down through the air that rises over the headland
 *  on a sunny afternoon, which eased wings alone hardly do). At 1.2 m over the ground or the sea (where its own
 *  stoop gives way to working wings) it has arrived: its wings open, it is a metre up at its lowest, and it stays,
 *  level on working wings as its held beat key flies it (`steadyNose`), about a metre and a half up, for what is left
 *  of its fourteen seconds: a skim, low down where a breeze is slack. */
export const COURSE: { climb: CourseLaw; descend: CourseLaw } = {
  climb: { nose: KEY_NOSE_UP, beat: true, seconds: 8 },
  descend: { nose: -1, beat: true, seconds: 14, floorM: 1.2, stay: true },
};
/** how far above and below where its camera takes it to be the monarch may get before the camera is drawn after it,
 *  as shares of the camera's distance: what keeps it in its own picture. (Without them it was out of the picture for
 *  43 % of a flight by keys and 65 % of one by body, 2026-12-20: the view from 0.36 m shows 0.2 m above and below, and
 *  a dive takes it further than that from a height smoothed over seconds.) Its wingbeat (3 mm), the rise of a burst
 *  (34 mm) and a gust's shiver (14 mm) are inside both and stay on the insect. (Below: 0.15 until 2026-12-22, set for a
 *  dive of 2.5 m/s; the stoop comes down at 3.9 and sat a hair under the bottom edge for 0.4 s in a page. 0.12 is 43 mm.
 *  Above: 0.4 until the afternoon of 2026-12-22. At lift-off, rising a metre a second and more in the air off the
 *  headland, the monarch went to the very top of its picture with its wings cut by the edge: 0.90 of the way up on the
 *  calm day and 1.07, over the edge, on the breezy afternoon (nine traced flights replayed through the camera). At 0.3,
 *  108 mm, it is 0.55 to 0.74 of the way up at its highest in the same flights) */
export const FRAME_UP = 0.3, FRAME_DOWN = 0.12;
/** …and how far to either side (the same share): a breeze that throws it sideways does not throw it out of the picture.
 *  (0.6 until the afternoon of 2026-12-22: swept off the rail at seven metres a second it rode the side edge of the
 *  picture with a wing out of it, 0.80 of the way across; at 0.45 it is 0.68. In the calm it gets about this far to
 *  one side in a hard turn, and no further) */
export const FRAME_SIDE = 0.45;
/** …and how far back toward the camera (the same share): turning hard while hardly moving over the ground, it does not
 *  come back under the camera and out of the bottom of the picture */
export const FRAME_BACK = 0.2;
/** in a long descent flown by keys or by body its view tips down by up to this, radians (18 degrees), from a smoothed
 *  sink of `FRAME_DIVE_FROM` m/s, whole at `FRAME_DIVE_FULL`: what it is coming down to is in the picture. (Until the
 *  afternoon of 2026-12-22 the view stayed level: coming down to the flowers at two to three and a half metres a second
 *  the monarch sat two thirds of the way down a picture of the far shore, and the bed it was landing in was under the
 *  bottom edge, which looks 35 degrees below level. Its glide sinks 0.74 m/s and a tapped S dips it for a quarter of
 *  a second: neither tips the view. Mouse Aim looks where the hand aims, as before. 0 turns it off) */
export const FRAME_DIVE = 0.32, FRAME_DIVE_FROM = 0.9, FRAME_DIVE_FULL = 2.6;
/** flown by a body: arms that came down with the beat that launched it, and have not moved since, are not a decision
 *  to draw the wings in for this long (then they are: arms down is "fold", as everywhere) */
export const BODY_OPEN_S = 3.0;

/** A body's launch. The beat that lifts the monarch off ends with the arms down, and arms down is "wings drawn in":
 *  taken at its word the monarch would fall off its perch. So for LIFT_OFF_S the wings stay open whatever the arms do,
 *  and after that for as long as the arms simply stay where the launching beat left them, up to BODY_OPEN_S: a player
 *  who lifts their arms once and watches sees it glide away, not sag (in a page on 2026-12-20 it was 0.3 to 0.7 m
 *  under the rail two seconds after one beat, and falling). The first time the arms leave the sides (a beat, arms out)
 *  the hold is over, and the next arms-down is the player's fold: a hop to the next flower is not made to wait. */
export function bodyLaunch(aloftT: number, fold: boolean, moved: boolean): { open: boolean; moved: boolean } {
  if (aloftT < LIFT_OFF_S) return { open: true, moved: false };
  if (moved || !fold || aloftT >= BODY_OPEN_S) return { open: false, moved: true };
  return { open: true, moved: false };
}

export class ButterflyCraft extends FlyingAnimal {
  boardText = 'Fly as the butterfly';
  leaveText = 'Leave the butterfly';
  /** thorax temperature, °C */
  warmth = 30;
  private wingsOpen = 0;
  private perch: Perch | null = null;
  private perchT = 0;
  private takeT = 0;
  private landT = 0;
  private landDur = 1;
  private landFrom = { x: 0, y: 0, z: 0, psi: 0, vx: 0, vy: 0, vz: 0 };
  private target: Perch | null = null;
  private wingAct = 0;
  private wetCool = 0;
  private readonly footY: number;
  private readonly C: ButterflyModel['clips'];

  /**
   * `findHome`: where it lives NOW, asked every time it goes home (a fresh choice of it, R, being let go): the
   * lighthouse's rail while the lighthouse stands, else the flower it would have lived on. A change of the starting
   * place alone would send it back to the village's flowers at the first reset: this is the one answer for all of them.
   */
  constructor(id: string, model: Model, host: AnimalHost, home: Home, readonly perches: Perches, readonly plants: Plants, readonly look: ButterflyModel, findHome: () => { home: Home; perch: Perch | null; lighthouse: Placed | null }) {
    super(id, 'Butterfly', MONARCH, model, host, home, 0xb07f1e);
    this.C = look.clips;
    this.homeRadius = 6;
    // the model is held by its thorax: that is where "the butterfly" is, whatever the wings and legs do
    model.anchor = model.node(look.body);
    // how high the thorax sits above the feet (from the resting clip's first frame)
    model.layer(this.C.rest).weight = 1;
    model.tick(0);
    this.footY = Math.max(0, (model.nodeLocal(model.anchor)[1] - model.bounds(1).min[1]) * model.scale);
    for (const n of Object.values(this.C)) model.layer(n).weight = 0;
    model.layer(this.C.rest).weight = 1;
    this.findHome = findHome;
    this.toHome();
  }

  private homePerch: Perch | null = null;
  private findHome: (() => { home: Home; perch: Perch | null; lighthouse: Placed | null }) | null = null;
  /** the lighthouse, while it stands (its walls are kept out of the flight path and the camera) */
  lighthouse: Placed | null = null;
  /** the perch it has just left, and how long it has been in the air since */
  private leftPerch: Perch | null = null;
  private aloftT = 0;
  /** since lift-off, have the arms left the sides? (bodyLaunch) */
  private armsMoved = false;
  private homeLookT = 0;

  toHome(): void {
    if (this.findHome) {
      const h = this.findHome();
      this.home = h.home; this.homePerch = h.perch; this.lighthouse = h.lighthouse;
    }
    super.toHome();
  }

  /** what keeps the wind off it: the lee of a single plant, the canopy it is flying in, the lee of a bank or a knoll
   *  close upwind, and the lighthouse's own wind shadow (all together; the last two are butterfly/nearAir.ts and
   *  lighthouse.ts: 2026-12-22) */
  protected shelterAt(x: number, y: number, z: number, wx: number, wz: number): number {
    if (!this.plants) return 0;
    const lee = this.plants.shelter(x, y, z, wx, wz), can = this.plants.canopy(x, z, y - Math.max(this.ground(x, z), 0));
    const bank = bankLee(this.groundAt, x, y, z, -wx, -wz);
    const tower = this.lighthouse ? towerShadow(this.lighthouse, x, y, z, wx, wz) : 0;
    return 1 - (1 - lee) * (1 - can) * (1 - bank) * (1 - tower);
  }
  private readonly groundAt = (x: number, z: number): number => this.ground(x, z);

  /** the shared air made what an insect near the ground meets (nearAir.ts), and the breeze it holds its track against */
  protected shapeAir(dt: number): void {
    const s = this.s, a = this.airNow;
    nearGround(a, this.groundAt, s.x, s.y, s.z, this.wind, this.species.slopeScaleM);
    // (the wind it corrects for: driftStep, above. None at rest, and none while a wall holds it)
    this.wallS += dt;
    driftStep(this.driftS, a, dt, this.mode === 'air' || this.mode === 'takeoff', this.wallS);
  }
  private readonly driftS = { x: 0, z: 0 };
  /** seconds since a wall of the lighthouse or the keeper's house last took speed from it */
  private wallS = 9;
  protected drift(): { x: number; z: number } | null { return this.driftS; }
  protected shadeAt(x: number, y: number, z: number): number { return this.plants ? this.plants.shade(x, y, z) : 0; }

  protected atHome(): void {
    if (!this.model || !this.C) return;
    this.mode = this.aboard ? 'perched' : 'home';
    this.perch = this.homePerch ?? { x: this.home.x, y: this.home.y, z: this.home.z, psi: this.home.psi, tilt: 0, on: this.home.on as Perch['on'], plant: (this.home.plant as Perch['plant']) ?? 'ground', plantIndex: -1 };
    this.perchT = 0; this.wingsOpen = 0; this.wingAct = 0; this.target = null; this.leftPerch = null; this.aloftT = 0;
    this.sit(this.perch);
  }

  private sit(p: Perch): void {
    const s = this.s;
    s.x = p.x; s.y = p.y + (this.footY || 0.008); s.z = p.z; s.psi = p.psi;
    s.vx = s.vy = s.vz = 0; s.bank = 0; s.theta = 0; s.beatsLeft = 0; s.phase = 0;
    this.on = p.on; this.plant = p.plant;
  }

  enter(ctx: CraftContext): void {
    super.enter(ctx);
    if (this.mode === 'home') this.mode = 'perched';
  }

  grounded(): boolean { return this.mode === 'perched' || this.mode === 'home'; }
  protected keyBeatHz(): number { return 2.2; }
  protected courseLaw(kind: CourseKind): CourseLaw { return kind === 'climb' ? COURSE.climb : COURSE.descend; }
  protected levelNose(): number | null { return steadyNose(this.vyS); }

  protected restState(): RestState | null {
    if (this.mode !== 'perched' && this.mode !== 'home') return null;
    if (this.wingsOpen > 0.6 && this.airNow.sun > 0.25) return 'basking';
    return this.on === 'flower' ? 'feeding' : 'resting';
  }

  /** the air's own temperature where it is, °C: warmer under a high sun, cooler in shade (a tropical bay) */
  private airTemp(): number { return 24 + 5 * Math.pow(this.sunNow(), 0.6) - 1.5 * (1 - this.airNow.sun / Math.max(this.sunNow(), 0.05)) * (this.sunNow() > 0.05 ? 1 : 0); }

  private warm(dt: number): void {
    const sun = this.airNow.sun, flying = this.mode === 'air' || this.mode === 'takeoff';
    const basking = !flying && this.wingsOpen > 0.6;
    // what the thorax would settle at: the air, plus the sun on open wings, plus the heat of working muscle
    const want = this.airTemp() + (basking ? 8 * sun : flying ? 4 + 3 * sun : 2 * sun);
    const tau = basking ? 12 : flying ? 25 : 45;
    this.warmth += (want - this.warmth) * (1 - Math.exp(-dt / tau));
    this.s.vigor = 0.55 + 0.45 * smooth(22, 31, this.warmth);
  }

  /** asked every couple of seconds, aboard or not: have the plants changed? (the module answers; true = they have) */
  lookAgain: (() => boolean) | null = null;
  private lookT = 0;
  /** the perches were made again: a flower it is sitting on that is gone is no perch (it flutters up); a home that moved is gone to */
  private plantsChanged(): void {
    if (this.mode !== 'perched' && this.mode !== 'home') return;
    const p = this.perch;
    if (!p || p.on === 'ground' || this.perches.has(p)) return;
    if (this.mode === 'home' || !this.aboard) { this.toHome(); return; }
    this.takeoff({ ...this.intent, strength: 0.8 });
  }

  protected idle(dt: number): void {
    // (where it lives can change while nobody is it: the scenery is placed after the craft are made, and the
    // headland can be switched off. Looked at every couple of seconds; a change sends it to its new home)
    this.homeLookT -= dt;
    if (this.homeLookT <= 0 && this.findHome) { this.homeLookT = 2; if (this.lookAgain && this.lookAgain()) this.plantsChanged(); if (this.findHome().perch !== this.homePerch) this.toHome(); }
    this.air.sample(this.s.x, this.s.y, this.s.z, this.t, this.airNow);
    this.shapeAir(dt);
    this.warm(dt);
    // nobody aboard: it opens its wings to the sun now and then
    const open = this.airNow.sun > 0.3 && Math.sin(this.t * 0.21 + 1.3) > 0.25 ? 1 : 0;
    this.wingsOpen += (open - this.wingsOpen) * (1 - Math.exp(-dt / 0.6));
  }

  // ------------------------------------------------------------------ one frame aboard

  protected step(dt: number, _ctx: CraftContext, it: Intent): void {
    const s = this.s, sp = this.species;
    this.warm(dt);
    this.wetCool -= dt;
    this.lookT -= dt;
    if (this.lookT <= 0) { this.lookT = 2; if (this.lookAgain && this.lookAgain()) this.plantsChanged(); }
    switch (this.mode) {
      case 'home':
      case 'perched': {
        this.perchT += dt;
        // wings: open to the sun while the arms are held wide (or Shift), closed over the back otherwise
        const open = it.source === 'body' ? (it.spread > 0.55 && !it.fold ? 1 : 0) : it.flare > 0.3 ? 1 : 0;
        this.wingsOpen += (open - this.wingsOpen) * (1 - Math.exp(-dt / 0.35));
        // it turns on its perch a little
        if (this.perch && this.perch.on === 'ground') s.psi = wrapPi(s.psi - it.turn * 1.2 * dt);
        // away: a lift of the arms, a push, or Space
        if (this.perchT > 0.4 && (it.beats > 0 || it.vault > 0)) this.takeoff(it);
        break;
      }
      case 'takeoff': {
        this.takeT += dt; this.aloftT += dt;
        flightStep(sp, s, this.launching(it), this.airNow, dt, this.rand);
        this.keepOutOfTower();
        if (this.takeT > 0.3) this.mode = 'air';
        break;
      }
      case 'air': {
        this.aloftT += dt;
        it = manner(this.steady(this.launching(it), dt), s, s.y - this.surface(s.x, s.z).h);
        flightStep(sp, s, it, this.airNow, dt, this.rand);
        this.keepOutOfTower();
        const surf = this.surface(s.x, s.z), h = s.y - surf.h;
        // ---- coming down: wings drawn in near something to sit on. Not in its first moment in the air (a body's
        // arms come down at the end of the beat that launched it: that is not "settle"), and not on the perch it
        // has just left until it has gone a wing's reach from it: it left, it did not bounce
        if (it.fold && this.aloftT > LIFT_OFF_S) {
          const fx = Math.sin(s.psi), fz = Math.cos(s.psi);
          const left = this.leftPerch;
          if (left && (this.aloftT > 4 || Math.hypot(left.x - s.x, left.y - s.y, left.z - s.z) > CLEAR_M)) this.leftPerch = null;
          const near = this.perches.aimed(s.x, s.y, s.z, fx, fz, this.leftPerch);
          if (near) this.land(near.perch);
          else if (!surf.water && h < 0.55) this.land(this.groundPerch(s.x + fx * 0.06, s.z + fz * 0.06));
        }
        if (this.mode !== 'air') break;
        // ---- the surface itself
        if (surf.water) {
          if (h < 0.025 && this.wetCool <= 0) {
            // it cannot settle on water: a touch, and away
            this.wetCool = 1; s.y = surf.h + 0.03; s.vy = Math.max(s.vy, 0.5) + 0.3;
            s.beatsLeft = Math.max(s.beatsLeft, 4); s.beatStrength = Math.max(s.beatStrength, 0.9);
            this.emit('bird:dip', { species: sp.id, craft: this.id, speed: Math.round(s.airspeed * 10) / 10 });
          }
        } else if (h <= this.footY + 0.004 && (s.vy <= 0.05 || h < 0)) {
          // the ground: with its wings still working it only touches and is off again; gliding, it comes down on it.
          // (Rising ground flown INTO counts, whatever its own climb: until 2026-12-22 only a fall onto the ground
          // did, and a monarch climbing at a slope steeper than its climb went on into the hill)
          if (s.beatsLeft > 0 && !it.fold) touchGround(s, this.groundAt, this.footY);
          else this.land(this.groundPerch(s.x, s.z), 0.35);
        }
        break;
      }
      case 'landing': {
        // to the perch, feet first, in the time the landing clip takes
        this.landT += dt;
        // Changed its mind: a NEW beat (the beat key pressed again, or a body's arms lifted) before the feet are down,
        // with the wings no longer asked in, and it is away again from where it is, not committed to a perch it no
        // longer wants. (A beat key simply still held from the flight is not a change of mind. Until 2026-12-25 a
        // settling begun could not be taken back: up to 2.2 s of gliding in, then 0.4 s on the perch.)
        if (settleAborted(this.landT / this.landDur, it.fold, it.source === 'body' ? it.beats > 0 : this.keys.action('beat', true))) { this.abortLanding(it); break; }
        const p = this.target as Perch, u = Math.min(this.landT / this.landDur, 1), k = smooth(0, 1, u), f = this.landFrom;
        // from where it was, at the speed it had, to rest on the perch (a cubic that begins with its own velocity and
        // ends still: it does not stop dead in the air and start again)
        const h00 = 2 * u * u * u - 3 * u * u + 1, h10 = u * u * u - 2 * u * u + u, h01 = 1 - h00, T = this.landDur;
        s.x = h00 * f.x + h10 * T * f.vx + h01 * p.x; s.z = h00 * f.z + h10 * T * f.vz + h01 * p.z;
        // (it comes down onto it: the last of the way is from just above)
        const over = Math.sin(Math.PI * Math.min(k, 1)) * 0.03;
        s.y = h00 * f.y + h10 * T * f.vy + h01 * (p.y + this.footY) + over;
        s.psi = wrapPi(f.psi + wrapPi(p.psi - f.psi) * smooth(0.1, 0.9, k));
        s.vx = s.vy = s.vz = 0; s.bank = 0; s.theta = 0;
        if (this.landT >= this.landDur) {
          this.mode = 'perched'; this.perch = p; this.perchT = 0; this.wingsOpen = 0; this.sit(p);
          this.emit('bird:land', { species: sp.id, craft: this.id, on: p.on, clean: true, speed: 0, ...(p.on === 'flower' || p.on === 'lighthouse' ? { plant: p.plant } : {}) });
        }
        break;
      }
      default: this.mode = 'perched';
    }
  }

  /** its first moments in the air, flown by a body: the wings stay open whatever the arms are doing (bodyLaunch below) */
  private launching(it: Intent): Intent {
    if (it.source !== 'body') return it;
    const h = bodyLaunch(this.aloftT, it.fold, this.armsMoved);
    this.armsMoved = h.moved;
    return h.open && it.fold ? { ...it, fold: false, spread: Math.max(it.spread, 0.85) } : it;
  }

  /**
   * By KEYS, with Space held and neither nose key: it keeps the height it has. Steady wingbeats at full strength lift a
   * monarch about two thirds of a metre a second, so level flight by keys meant a jab at S twice a second: the first
   * traced flight (2026-12-20) had 69 mm of up-and-down from that hand alone, against 3 mm of the animal's own bob.
   * Now W climbs, S dips, and neither is needed to go level. A lean and the aim are not all-or-nothing and are left alone.
   */
  private steady(it: Intent, dt: number): Intent {
    const s = this.s;
    this.vyS += (s.vy - this.vyS) * (1 - Math.exp(-dt / 0.3));
    if (it.source !== 'keyboard' || it.asked || this.aim.on || it.hold <= 0 || it.fold || this.keys.action('noseUp') || this.keys.action('noseDown')) return it;
    return { ...it, pitch: steadyNose(this.vyS) };
  }
  private vyS = 0;

  /** the lighthouse's stonework and lantern, and the keeper's house: it does not fly through them (nothing else in the
   *  game is changed: the lighthouse stays non-solid for everything but the animal that lives on it). Put outside the
   *  wall, what it had of speed into the wall is gone: it goes along it */
  private keepOutOfTower(): void {
    const L = this.lighthouse, s = this.s, n = this.wayOut;
    if (!L) return;
    const inside = insideWalls(L, s.x, s.y, s.z, n);
    if (inside <= 0) return;
    s.x += n.x * inside; s.y += n.y * inside; s.z += n.z * inside;
    const vn = s.vx * n.x + s.vy * n.y + s.vz * n.z;
    if (vn < 0) { s.vx -= vn * n.x; s.vy -= vn * n.y; s.vz -= vn * n.z; this.wallS = 0; }
  }
  private readonly wayOut = { x: 0, y: 0, z: 0 };

  protected clearCamera(): void {
    const L = this.lighthouse, c = this.cam, n = this.wayOut;
    if (!L) return;
    const inside = insideWalls(L, c.x, c.y, c.z, n);
    if (inside <= 0) return;
    c.x += n.x * (inside + 0.02); c.y += n.y * (inside + 0.02); c.z += n.z * (inside + 0.02);
  }

  private groundPerch(x: number, z: number): Perch {
    return { x, y: this.ground(x, z), z, psi: this.s.psi, tilt: 0, on: 'ground', plant: 'ground', plantIndex: -1 };
  }

  private takeoff(it: Intent): void {
    const s = this.s, sp = this.species;
    this.mode = 'takeoff'; this.takeT = 0;
    // the legs push it up and a little ahead (a few body weights for a few hundredths of a second), then the wings
    const fx = Math.sin(s.psi), fz = Math.cos(s.psi);
    s.vx = fx * 0.5; s.vz = fz * 0.5; s.vy = 1.1;
    s.open = 1; s.theta = 0.3;
    s.beatsLeft = sp.beat.perGesture + 2; s.beatStrength = Math.max(0.8, it.strength); s.phase = 0;
    this.model.restart(this.C.takeoff);
    this.emit('bird:takeoff', { species: sp.id, craft: this.id, from: this.on, ...((this.on === 'flower' || this.on === 'lighthouse') && this.plant ? { plant: this.plant } : {}) });
    this.beatMade({ ...it, strength: Math.max(0.8, it.strength) }, 1);
    this.leftPerch = this.perch; this.aloftT = 0;
    this.on = 'air'; this.plant = undefined; this.perch = null;
  }

  /** away again from a settling it has not finished: wings working, up and a little ahead, the perch it was going to
   *  left alone until it has gone a wing's reach from it (as a perch it has just left is) */
  private abortLanding(it: Intent): void {
    const s = this.s, sp = this.species, fx = Math.sin(s.psi), fz = Math.cos(s.psi);
    this.mode = 'air';
    s.vx = fx * 0.8; s.vz = fz * 0.8; s.vy = 0.9; s.open = 1; s.theta = 0.25;
    s.beatsLeft = sp.beat.perGesture; s.beatStrength = Math.max(0.8, it.strength); s.phase = 0;
    this.leftPerch = this.target; this.target = null;
    // (counted as the first moment of a flight again: nothing is settled on for LIFT_OFF_S, so the same key press does not settle it straight back)
    this.aloftT = 0; this.armsMoved = true;
    this.on = 'air'; this.plant = undefined; this.perch = null;
    this.beatMade({ ...it, strength: Math.max(0.8, it.strength) }, 1);
  }

  private land(p: Perch, quick = 0): void {
    const s = this.s;
    this.mode = 'landing'; this.target = p; this.landT = 0;
    const d = Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z);
    this.landDur = quick > 0 ? quick : clamp(0.45 + d / 1.6, 0.45, 2.2);
    // the speed it comes in with, no more than would carry it twice the way in the time (it must not swing wide)
    const v = Math.hypot(s.vx, s.vy, s.vz), cap = quick > 0 ? 0 : (2 * d) / this.landDur, kv = v > cap ? cap / Math.max(v, 1e-6) : 1;
    this.landFrom = { x: s.x, y: s.y, z: s.z, psi: s.psi, vx: s.vx * kv, vy: s.vy * kv, vz: s.vz * kv };
    const l = this.model.restart(this.C.land);
    l.speed = this.model.clipDuration(this.C.land) / this.landDur;
    s.beatsLeft = 0;
  }

  // ------------------------------------------------------------------ drawing

  protected animate(dt: number): void {
    const m = this.model, s = this.s, d = this.draw, C = this.C;
    const want: Record<string, number> = {};
    let tau = 0.12;
    d.x = s.x; d.y = s.y; d.z = s.z; d.psi = s.psi; d.theta = 0; d.bank = 0;
    if (this.mode === 'home' || this.mode === 'perched') {
      // closed over the back, or spread to the sun; it sits to the slope of what it is on
      // (the resting clip opens its wings by itself part of the way through: held at its start, where they are closed)
      const rl = m.layer(C.rest); rl.auto = false; rl.time = 0;
      want[C.spread] = this.wingsOpen; want[C.rest] = 1 - this.wingsOpen;
      d.theta = this.perch ? -this.perch.tilt : 0;
      tau = 0.2;
    } else if (this.mode === 'landing') {
      m.layer(C.land).auto = true; want[C.land] = 1; tau = 0.08;
      d.theta = (this.target ? -this.target.tilt : 0) * smooth(0.4, 1, this.landT / this.landDur);
    } else {
      // in the air: the beat clip is driven by the core's own beat phase, so the wing drawn is the wing at work
      const beating = s.beatsLeft > 0;
      this.wingAct += ((beating ? 1 : 0) - this.wingAct) * (1 - Math.exp(-dt / (beating ? 0.03 : 0.09)));
      const b = m.layer(C.beat);
      b.auto = false; b.time = (s.phase % 1) * b.clip.duration;
      let take = 0;
      if (this.mode === 'takeoff') { m.layer(C.takeoff).auto = true; take = 1 - smooth(0.12, 0.3, this.takeT); }
      // wings drawn in mid-air: the resting clip (closed), by how far they are closed
      const closed = 1 - smooth(0.15, 0.7, s.open);
      const rl = m.layer(C.rest); rl.auto = false; rl.time = 0;
      want[C.takeoff] = take;
      want[C.rest] = (1 - take) * closed;
      want[C.beat] = (1 - take) * (1 - closed) * this.wingAct;
      want[C.glide] = (1 - take) * (1 - closed) * (1 - this.wingAct);
      // the body pitches with every beat (measured on monarchs: it rocks about a fifth of a beat behind the wings)
      d.theta = s.theta + (beating ? 0.16 * Math.sin(2 * Math.PI * (s.phase - 0.25)) * s.beatStrength : 0);
      d.bank = s.bank;
      tau = 0.04;
    }
    m.blend(want, dt, tau);
  }

  camSpec(): CamSpec {
    const far = this.settings.view === 1;
    if (this.mode === 'air' || this.mode === 'takeoff') {
      // In flight the view keeps its own height and lets the animal move in the picture: the bob of a beat, the lift of
      // a burst and the throw of a gust are up and down, and are left on the insect (bobLag, pathLag: long). Across and
      // along the ground it stays close behind (sideLag: short), so a turn does not leave the camera beside it. The
      // view's heading follows a real turn and not the wander of the heading (yawLag, yawQuick). Figures from replaying
      // the traced flight of 2026-12-20 through this camera (docs/arcade/05-bird.md, "The camera").
      const dist = far ? 0.7 : 0.36;
      return { dist, height: 0.3 * dist, lookAhead: 1.6 * dist, lookUp: 0.01, yawLag: 0.6, yawQuick: 1, posLag: 0.3, poseEase: POSE_EASE_S, bobLag: 0.8, pathLag: 1.8, sideLag: 0.12, sidePathLag: 0.3, leash: 0.9, leashUp: FRAME_UP, leashDown: FRAME_DOWN, leashSide: FRAME_SIDE, leashBack: FRAME_BACK, diveLook: FRAME_DIVE, diveFrom: FRAME_DIVE_FROM, diveFull: FRAME_DIVE_FULL, beatS: 1 / this.species.beat.hz, clear: 0.035, clearSea: 0.05, fov: 58, near: 0.012 };
    }
    // at rest: a little above it, looking at it (on the lighthouse's rail higher still: from the walkway behind it the
    // rail's own inner edge hid its feet). (diveLook: it is not sinking, so the view is level; given so that a view
    // tipped down by the descent that ended here comes level as slowly as it tipped)
    const dist = far ? 0.6 : 0.32;
    return { dist, height: (this.on === 'lighthouse' ? 0.66 : 0.42) * dist, lookAhead: 0.05, lookUp: 0.01, yawLag: 0.6, posLag: 0.3, poseEase: POSE_EASE_S, bobLag: 0.2, diveLook: FRAME_DIVE, diveFrom: FRAME_DIVE_FROM, diveFull: FRAME_DIVE_FULL, clear: 0.035, clearSea: 0.05, fov: 58, near: 0.012 };
  }

  /** its turn and nose keys come on over an eighth of a second: a tap is a small correction, not a lurch */
  /** …and W, held, is a little over half of all the nose-up there is: it climbs as it flies (3.3 m/s ahead, 1.3 up),
   *  where all of it stands it on its tail at walking pace and any breeze takes it (2026-12-22) */
  protected keyRamp(): { keyRampOn: number; keyRampOff: number; keyNoseUp: number } { return { keyRampOn: 8, keyRampOff: 12, keyNoseUp: KEY_NOSE_UP }; }

  // ------------------------------------------------------------------ words

  help(): CraftHelp {
    return { title: 'Your body, as a butterfly', lines: [
      { move: 'Lift your arms and let them fall', does: 'A burst of wingbeats. The wings beat ten times a second on their own: you set when, and how hard.' },
      { move: 'Arms held wide', does: 'A glide between bursts.' },
      { move: 'Lean sideways (or tilt your arms)', does: 'A new heading, at once.' },
      { move: 'Lean back / forward', does: 'Climb / dip.' },
      { move: 'Arms down, flying at a flower, over one, or low over the ground', does: 'It settles there and closes its wings.' },
      { move: 'Arms wide while it sits', does: 'Open the wings to the sun. A warm butterfly flies better.' },
      { move: 'Both arms straight up, held, at rest', does: 'Leave it.' },
      { move: 'Mouse (click the picture)', does: 'Mouse Aim: point where to go. The view follows your hand and it turns to it as fast as a butterfly can. The left button beats. Esc lets the pointer go.' },
      { move: 'Keys', does: 'Space burst of beats / lift off (held: it flies level) · A D turn · W climb · S down: a tap dips, held it stoops with its wings half in · Q settle, close the wings · Shift open the wings at rest · V view · hold C to look round · hold X to look back · R home · Backspace leave' },
    ] };
  }

  status(): string {
    switch (this.mode) {
      case 'home': case 'perched': return this.wingsOpen > 0.6 ? 'basking' : this.on === 'flower' ? `on a ${this.plant ?? 'flower'}` : this.on === 'lighthouse' ? 'on the lighthouse rail' : 'resting';
      case 'takeoff': return 'lifting off';
      case 'landing': return 'settling';
      default: return this.s.beatsLeft > 0 ? 'fluttering' : this.s.open < 0.3 ? 'wings closed' : 'gliding';
    }
  }

  hint(): { key: string; text: string } | null {
    if (this.mode === 'perched') return { key: '␣', text: this.intent.source === 'body' ? 'Lift your arms and let them fall to fly' : 'Space to fly' };
    // in the air: how to settle on what it is flying at, and, only in a breeze stronger than it is, where the wind is
    // from and what to do about it (guide.ts). Never over the fleet's own line when the player has asked to leave it
    if (this.mode === 'air' && !this.leaving) return this.guideNow().hint;
    return null;
  }

  /** the way home when it has to be found: the tower's sheltered side on a breezy day, then the rail; the lighthouse
   *  when it is far off (guide.ts). The kernel draws it as the craft's home label, kept at the picture's edge */
  homeMark(): { x: number; y: number; z: number; label: string } | null {
    return this.aboard && (this.mode === 'air' || this.mode === 'takeoff') ? this.guideNow().mark : null;
  }

  /** what its player is told about the wind and what is within reach, worked out once a frame */
  guideNow(): Guide {
    if (this.guideT === this.t && this.guided) return this.guided;
    const s = this.s, surf = this.surface(s.x, s.z), h = s.y - surf.h, flying = this.mode === 'air';
    const aim = flying ? this.perches.aimed(s.x, s.y, s.z, Math.sin(s.psi), Math.cos(s.psi), this.leftPerch) : null;
    // (low over the ground with nothing nearer, drawn-in wings settle on the ground: step())
    const reach = aim ? { on: aim.perch.on, plant: aim.perch.plant as string, dist: aim.dist } : flying && !surf.water && h < 0.55 ? { on: 'ground' as const, plant: 'ground', dist: h } : null;
    this.guided = guide({
      flying, x: s.x, y: s.y, z: s.z, viewYaw: this.cam.ready ? this.cam.yaw : s.psi, agl: h,
      air: this.airNow, wind: this.wind, lighthouse: this.lighthouse, rail: this.perches.extras, home: this.home, ground: this.groundAt,
      reach: this.aloftT > LIFT_OFF_S ? reach : null,
      settleKey: this.intent.source === 'body' ? null : keyFor(this.settings, 'tuck') || 'Q',
    });
    this.guideT = this.t;
    return this.guided;
  }
  private guided: Guide | null = null;
  private guideT = -1;

  readout(): string[][] {
    const s = this.s;
    const rows: string[][] = [['Warmth', `${Math.round(this.warmth)} °C`]];
    if (this.mode === 'air') {
      rows.unshift(['Height', `${this.agl() < 10 ? this.agl().toFixed(1) : Math.round(this.agl())} m`], ['Airspeed', `${s.airspeed.toFixed(1)} m/s`]);
      // (information, not a task: a breeze over its own speed carries it, where it is from, and where to find slack
      // air. 2026-12-22: a pilot who reads this row gets to the flowers and home in a breeze that defeats one who does
      // not: test/arcade/bird/bay.ts. The words are guide.ts's, which also says them where no read-out is drawn)
      rows.push(['Breeze', this.guideNow().breeze]);
      // what it is flying at, when it is near enough to settle on, and how (information: nothing is asked. Until
      // 2026-12-22 the row named the flower and not the way onto it, which was only in the help sheet)
      const aim = this.perches.aimed(s.x, s.y, s.z, Math.sin(s.psi), Math.cos(s.psi));
      if (aim) rows.push([aim.perch.on === 'lighthouse' ? 'Rail' : 'Flower', `${aim.perch.on === 'lighthouse' ? 'within reach' : aim.perch.plant}, ${aim.dist.toFixed(1)} m · ${this.intent.source === 'body' ? 'arms down to settle' : `${keyFor(this.settings, 'tuck') || 'Q'} to settle`}`]);
    }
    return rows;
  }

  telemetry(): Record<string, unknown> {
    const fx = Math.sin(this.s.psi), fz = Math.cos(this.s.psi);
    const aim = this.mode === 'air' ? this.perches.aimed(this.s.x, this.s.y, this.s.z, fx, fz) : null;
    const near = aim ?? (this.mode === 'air' ? this.perches.nearest(this.s.x, this.s.y, this.s.z, 30, fx, fz) : null);
    return {
      ...this.state(), warmth: Math.round(this.warmth * 10) / 10, wingsOpen: Math.round(this.wingsOpen * 100) / 100,
      // the flower it would settle on if the wings were drawn in now (`aim: true`), else the nearest one
      flower: near ? { x: Math.round(near.perch.x * 100) / 100, y: Math.round(near.perch.y * 100) / 100, z: Math.round(near.perch.z * 100) / 100, d: Math.round(near.dist * 100) / 100, plant: near.perch.plant, aim: !!aim } : null,
    };
  }
}
