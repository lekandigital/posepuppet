// The Virtual Instructor (18 Flight): the pilot War Thunder puts between the mouse and the aircraft.
// Pure numbers; tested in test/arcade/flight/.
//
// The player says where the aircraft should go (a direction in the world that stays where it was
// put); the Instructor moves the ailerons, the elevator and the rudder to take her there, and the
// aircraft answers as fast as her wing, her inertia and her controls allow. It never turns the
// aircraft itself: its only outputs are three surface positions (model6.ts does the rest), so a
// slow, heavy or damaged aircraft lags her aim more, and nothing here has to pretend that.
//
// What it does, in the order it gives way when they conflict (DR-WT-02, "Recovery and control
// saturation"; the first two are options a player can switch off):
//   1. keeps her out of the sea and the ground (ground-proximity assistance)
//   2. keeps the wing short of its stalling angle, and stops a spin that has begun
//   3. keeps the load inside what the structure is given for
//   4. brings the nose onto the aim: rolls the lift toward it, pulls, and rolls level as it arrives
//   5. keeps the ball in the middle (rudder against sideslip), and points with rudder for small corrections
//   6. levels the wings when there is nothing left to turn for
//
// How a turn comes out of it. The aim is taken into her own axes; the angle between nose and aim
// asks for a turn rate; that turn rate at this speed is an acceleration across her path; add what
// it takes to hold her up against gravity, and the result is the force her wing must make, in
// size and direction. She rolls until her lift points along it and pulls until it is that large.
// A small error needs a small sideways force beside a full g upward, so the bank is small; a big
// one swamps gravity, so she rolls nearly onto her side and pulls; and when the nose arrives the
// only force left to ask for is one g straight up: the wings level themselves. Nothing in it is
// taken from War Thunder's code: the behaviour is Gaijin's published description (the Instructor
// article, the "desired direction of flight" patent), the mathematics is ordinary.
//
// Every gain is a number of this project's choosing [E]. None is a War Thunder constant: the
// research found none published, and none was measured.

import { aero, swingRate, rudderAuthority, ROTATE_AT, ALIGHT_MAX, MAX_BANK, type Airframe, type FlightControls } from '../craft/seaplane/FlightPhysics';
import { type AirState, type Handling, type Surfaces, type Tune, NEG_STALL } from './model6';
import { type V3, v3, clamp, sstep, unrot, wrapPi, DEG } from './vec';

const G0 = 9.81;

/** what a simulation preset and the player's options allow the Instructor (modes.ts fills it) */
export interface InstructorRules {
  /** share of the stalling angle it will ask of the wing */
  alpha: number;
  /** the load it keeps her inside, g (positive and negative) */
  gMax: number; gMin: number;
  /** how hard it will push (negative g) for a small correction downward before it rolls over and pulls instead */
  pushG: number;
  /** stops a stall from becoming a spin, and recovers one */
  spinGuard: boolean;
  /** keeps her out of the sea and the ground; limits bank close to the surface */
  groundAssist: boolean;
  /** how eagerly the nose is brought onto the aim, 1/s (the turn rate asked for per radian of error) */
  eager: number;
  /** a correction downward smaller than this is pushed for, rad (absent: PUSH_UNDER, as it was on 2026-12-09) */
  pushUnder?: number;
  /** a turn that asks more than her wing can give is cut down to what it can give WHILE holding her up, before any of it
   *  is pulled for (absent or false: as it was on 2026-12-09, when the whole of her limit was pulled for at once) */
  holdUp?: boolean;
  /** a climb she cannot sustain: below this many times her stalling speed the ring is flown as if it were lower, so that
   *  she keeps flying speed and climbs steadily at the best she can (absent: as on 2026-12-09, her nose is held on the
   *  ring until her wing gives out, and she nods there) */
  keepSpeed?: number;
  /** a skim (2026-12-20): too fast to alight she is no longer held off the water when she is brought down to it under
   *  power, gently, with her wings near level, over clear water (absent or false: as before, she is held HOLD_OFF_M up) */
  skim?: boolean;
}

/** a key or an axis the player is holding on one channel takes that channel from the Instructor */
export interface Manual { roll: number | null; pitch: number | null; yaw: number | null }

export interface InstructorState {
  /** rolling over to pull was rejected in favour of pushing */
  pushing: boolean;
  /** 0 = the Instructor has the channel .. 1 = the player has it (it is handed back over a moment, without a jump) */
  mRoll: number; mPitch: number; mYaw: number;
  /** the last value the player held on each channel (the hand-back blends from it, not from zero) */
  hRoll: number; hPitch: number; hYaw: number;
  /** recovering from a spin */
  recovering: boolean;
  // ---- read-outs for the debug overlay and the tests
  /** angle between the nose and the aim, rad */
  err: number;
  /** load asked for, g; bank error, rad; ground-assist share 0..1 */
  nCmd: number; rollErr: number; ground: number;
  /** what is limiting her: '', 'alpha', 'g', 'ground', 'spin' */
  limiter: string;
  /** how far the hold-off has been let go for a skim, 0 (held off as ever) .. 1 (she may be flown onto the water) */
  open: number;
}

export function instructorState(): InstructorState {
  return { pushing: false, mRoll: 0, mPitch: 0, mYaw: 0, hRoll: 0, hPitch: 0, hYaw: 0, recovering: false, err: 0, nCmd: 1, rollErr: 0, ground: 0, limiter: '', open: 0 };
}

/**
 * The Instructor's own gains, in one place. Every one is this project's [E]: the research (DR-WT-02) found no
 * published War Thunder value for any of them and measured none, and gives starting ranges for only a few. They
 * were set by flying test/arcade/flight/mouseaim.ts until each manoeuvre came out clean in all three aircraft in
 * both presets. That test is their only standing: change one and run it. The two that a preset owns (how eagerly
 * the nose is brought onto the aim, and the share of the stalling angle asked of the wing) are in modes.ts.
 * The loops are written in the aircraft's own terms (a rate asked for, turned into a surface through her inertia
 * and the surface's power at this speed), so the same numbers serve all three aircraft at every speed.
 */
export const GAINS = {
  /** an error in angle of attack becomes a pitch rate: rad/s per rad */
  alpha: 5,
  /** an error in pitch rate becomes a pitch acceleration: rad/s2 per rad/s */
  pitchRate: 7,
  /** an error in bank becomes a roll rate: rad/s per rad (limited to 95 % of the rate she can hold) */
  bank: 4,
  /** an error in roll rate becomes a roll acceleration: rad/s2 per rad/s */
  rollRate: 6,
  /** sideslip met with rudder, as a share of the sideslip full rudder holds */
  slip: 1.3,
  /** an error in yaw rate (against the rate a balanced turn has) becomes a yaw acceleration: rad/s2 per rad/s */
  yawRate: 3,
  /** for a small error, this share of the turn asked for is pointed for with rudder; it fades out between the two angles */
  point: 0.6, pointUnder: [4 * DEG, 14 * DEG] as const,
  /** aileron fed to the rudder, against the yaw ailerons bring */
  ari: 0.15,
  /** for a small error only this share of a sideways correction is asked of the wing (the rest is the rudder's
   *  pointing); it is all asked of the wing from `bankFull` on */
  lateralSmall: 0.3, bankFrom: 4 * DEG, bankFull: 22 * DEG,
  /** nearly weightless there is no direction to roll toward: the roll asked for fades in between these loads, g */
  weightless: [0.08, 0.35] as const,
  /** the load kept, g, while she rolls toward a force that is beside or behind her lift */
  unload: 0.12,
  /** past the angle-of-attack limit the stick is moved forward by this much of the excess */
  guard: 4,
  /** rolling into a turn, this share of the pull beyond what holds her path level is made at once (the rest waits for
   *  the bank): 1 is the whole of it, as on 2026-12-09 (the nose starts round soonest, and she balloons); 0 is none of it
   *  (she holds the horizon exactly and the nose waits most of a second) */
  early: 0.5,
  /** a body's flying aid: 04's own gain from bank error to roll rate (FlightPhysics.ts, flightStep) */
  aidBank: 2.6,
};

/** seconds over which a channel goes back to the Instructor after the player lets go (DR-WT-02: "bumpless", 0.05 to 0.30 s) */
export const HAND_BACK_S = 0.18;
/** the sink, m/s, the ground assistance lets her meet the water with (04 calls an arrival firm above 2.6) */
export const SINK_KIND = 1.4;
/** too fast to alight, the ground assistance holds her this far off the surface, m (04's flying aid holds off at 3.5) */
export const HOLD_OFF_M = 3.5;
/** the flare: close to the surface her sink may be no more than her height over this many seconds (on top of SINK_KIND).
 *  Without it the last metres allowed a sink her path, a third of a second behind the stick, could not shed in time */
export const FLARE_S = 1.6;
/** seconds in which the ground assistance brings her sink back inside what it allows */
export const GROUND_S = 0.5;
/** the approach: low, sinking and with little power she is kept this many times her stalling speed, so that there is
 *  something to flare with (held at the edge of the stall with the throttle closed she arrives with nothing, and hard) */
export const APPROACH_V = 1.3;
/** a correction downward smaller than this is pushed for; a larger one is rolled over and pulled for (with a margin so it does not dither) */
export const PUSH_UNDER = 24 * DEG;
/** ...and since the follow-up of 2026-12-20, this: an ordinary dive is pushed into. (Traced: asked for a dive of 45
 *  degrees, she began to push, gave it up a third of a second later as the ring passed 34 degrees, rolled right round
 *  through 360 degrees pulling 3.6 g on the way, and wobbled level two seconds after arriving: six seconds and a barrel
 *  roll to put her nose down. Pushed at her preset's negative load she is there in three, with her wings level.) Beyond
 *  it, with the same margin, she still rolls over and pulls: a half roll and a pull through is the way down the far side */
export const PUSH_UNDER_WIDE = 55 * DEG;
/** ...and a dive that size is pushed for harder than a small correction is, by up to this much of her preset's push
 *  (a racer at 400 km/h pushed at 0.8 g negative takes six seconds over 45 degrees; her structure is given for far more) */
export const PUSH_DEEP = 1.6;

const _d = v3(), _g = v3(), _up = v3(0, 1, 0), _aim = v3();
/** the fuselage's axis lies this far below the wing's zero-lift line (04 draws her so: "the wing is set at about 2 degrees on the fuselage") */
export const NOSE_DATUM = 2 * DEG;
const COS_D = Math.cos(NOSE_DATUM), SIN_D = Math.sin(NOSE_DATUM);

/** The climb she cannot sustain (the follow-up of 2026-12-20). Held on a ring 45 degrees up at full power the M.33 kept
 *  her nose there while her speed fell to 0.81 of her stalling speed, then nodded between 36 and 47 degrees every 18
 *  seconds for as long as the ring was left (traced without a screen). A pilot asked for more climb than there is flies
 *  the best climb there is. So the ring is flown no higher than her nose can be held without losing speed: the path
 *  she can hold now (thrust less drag against her weight) plus her angle of attack, plus KEEP_SLACK radians for each
 *  whole multiple of the speed kept that she has in hand (at a third over it she is free by a whole radian: a zoom is
 *  untouched until it is nearly spent). Never below the horizon on that account while she has power (with none she is
 *  let glide), not while the hand is carrying the ring past KEEP_OVER (a loop is flown on speed she brought with
 *  her), and not while the hand has the stick. */
export const KEEP_SLACK = 3, KEEP_OVER = [62 * DEG, 80 * DEG] as const;

/** how high above the surface she is and how fast that is changing (for the ground assistance) */
export interface Surface {
  height: number; span: number;
  /** 1: open water under her and ahead, deep enough and with nothing solid in it; 0: not (absent: 1) */
  clear?: number;
  /** how far her lowest point is under the level of the crests, m (a skim; absent: 0) */
  under?: number;
}

/** What lets the hold-off go for a skim (each fades in between its two figures): power on (a closed throttle is an
 *  alighting, and is held off until she is slow, as ever: the figures are the engine's delivered power, and a racer at
 *  half her top speed is flying on an eighth of hers); the ring no more than a little under the horizon (held far
 *  under it she is being dived at the sea, and is pulled out and held off, as ever); wings near level; a sink she is
 *  already master of. It is let go over `openS` seconds and taken back over `shutS`: nothing snaps. */
/** the sink, m/s, at which the ground assistance lets her meet the water for a skim (an alighting's is SINK_KIND) */
export const SKIM_SINK = 0.4;
/** ...and with her lowest point more than SKIM_FREE under the level of the crests that allowance is taken back, at this
 *  many m/s for each metre further: a ring held down keeps her keel in the tops of the crests (to about 9 cm) and no deeper: a sea that is running holds
 *  her up only at its crests, and a crest met 20 cm deep is her whole weight for a moment (2 g: flown without a screen). More
 *  than SKIM_UNDER below that level (a swell's crest ahead stands that far over her keel) she is brought up, at SKIM_UP
 *  m/s for each metre more: chop is a few tenths of a metre and is ridden; a swell is a metre and more and is flown over */
export const SKIM_EASE = 6, SKIM_FREE = 0.03, SKIM_UNDER = 0.05, SKIM_UP = 8;
/** How deep into the crests is the hand's: with the ring held under where her nose sits in level flight, SKIM_FREE (and
 *  the depth at which she is brought up) grows by as much as SKIM_DEEPER m, all of it at SKIM_DEEPER_AT under. On the
 *  horizon-high ring of level flight she kisses the highest crests; a ring three degrees lower rides a hand's breadth
 *  into most of them. (On a sea that is running, how firmly she is pushed is how deep she meets the crests) */
export const SKIM_DEEPER = 0.2, SKIM_DEEPER_AT = 3 * DEG;
/** ...and on that account alone she is asked for no more than SKIM_PULL m/s2 of upward acceleration (about four tenths
 *  of a g): being brought over a crest is a nudge, never a snatch. The sea and the ground proper are not so limited */
export const SKIM_PULL = 4;
export const SKIM_OPEN = { power: [0.03, 0.08], aim: [-9 * DEG, -5 * DEG], bank: [8 * DEG, 14 * DEG], sink: [3, 6], openS: 0.6, shutS: 0.35, lowBank: 7 * DEG } as const;

/**
 * The Instructor in the air. `aim` is the unit direction the player has asked for, in the world.
 * Writes the three surfaces into `out`.
 */
export function instructorAir(a: Airframe, H: Handling, T: Tune, R: InstructorRules, st: InstructorState, s: AirState, aim: V3, manual: Manual, surf: Surface, power: number, dt: number, out: Surfaces, aimIdle = 9): Surfaces {
  const A = aero(a), m = a.massKg, S = a.wingArea, b = a.span, c = S / b;
  const V = Math.max(s.V, 8), qS = Math.max(s.qbar, 30) * S;
  const stiff = Math.min(1, ((H.stiffAt * A.stall) / V) ** 2);
  st.limiter = '';

  // ---- a climb she cannot sustain: the ring is flown no higher than she can hold with flying speed in hand (see KEEP_SLACK)
  let flown = aim;
  if (R.keepSpeed && aim.y > 0.02 && manual.pitch === null) {
    const keep = R.keepSpeed * A.stall, e = Math.asin(clamp(aim.y, -1, 1));
    // the path she can hold without losing speed, from what the air is doing to her now (thrust less drag against her
    // weight), and so the highest her nose can be held: that path plus her angle of attack, plus slack for speed in hand
    const holds = Math.asin(clamp((s.thr - s.drag) / A.W, -0.5, 0.95));
    // (a ring on its way over the top is not held back: only a hand that has stopped is)
    const over = sstep(KEEP_OVER[0], KEEP_OVER[1], e) * (1 - sstep(0.25, 0.9, aimIdle));
    const cap = holds + Math.max(s.alpha, 0) + KEEP_SLACK * (V / keep - 1) + 3 * over;
    if (cap < e) {
      // (with power on she is never flown below the horizon on this account; with next to none she cannot hold the
      // horizon either, and is let glide)
      const least = -12 * DEG * (1 - sstep(0.15, 0.3, power));
      const e2 = Math.max(least, cap), h = Math.hypot(aim.x, aim.z) || 1, c = Math.cos(e2);
      _aim.x = (aim.x / h) * c; _aim.y = Math.sin(e2); _aim.z = (aim.z / h) * c; flown = _aim;
      if (e - e2 > 2 * DEG) st.limiter = 'speed';
    }
  }
  // ---- the aim in her own axes (X left, Y up, Z nose). The nose that is brought onto the aim is the
  // fuselage's, the one that is drawn and marked on the screen: NOSE_DATUM below the zero-lift line
  unrot(_d, s.q, flown);
  { const y = _d.y * COS_D + _d.z * SIN_D, z = -_d.y * SIN_D + _d.z * COS_D; _d.y = y; _d.z = z; }
  const off = Math.hypot(_d.x, _d.y);
  const err = Math.atan2(off, _d.z);
  // (an aim dead astern has no shorter way round: she pulls up and over)
  const astern = _d.z < 0 && off < 0.03;
  const ux = astern || off < 1e-9 ? 0 : _d.x / off, uy = astern ? 1 : off < 1e-9 ? 0 : _d.y / off;
  st.err = err;
  // gravity's "up" in her own axes
  unrot(_g, s.q, _up);

  // ---- 4. the turn rate the error asks for, as an acceleration across her path, plus what holds her up.
  // A small correction sideways is mostly pointed for with rudder (below) and only partly banked for:
  // the share of the sideways acceleration that is asked of the wing grows with the error
  const want = R.eager * err;
  const lateral = GAINS.lateralSmall + (1 - GAINS.lateralSmall) * sstep(GAINS.bankFrom, GAINS.bankFull, err);
  let aUp = V * want * uy, aRight = V * want * -ux * lateral;

  // ---- 1. the sea and the ground. At every height there is a sink she can still be stopped from, using
  // under half of the pull she has: sqrt(2 * brake * room); and close to the surface she may sink no faster
  // than her height over FLARE_S, which is a flare. The aim's asking downward is trimmed as her sink
  // nears that, and past it she is pulled up, so a dive at the sea flattens into a run above it instead of a
  // fight between the aim and a late pull. Where it ends is 04's own rule for its flying aid: too fast to
  // alight (over ALIGHT_MAX times her stalling speed) she is held a few metres off; slower, she is let down
  // at a sink a float takes kindly. With the power on and the aim not below the horizon she is not let down at
  // all (the climb away after lift-off).
  let ground = 0, bankMax = Math.PI, flare = 0;
  if (R.groundAssist) {
    const sink = -s.v.y;
    // (too fast to alight she is held off; the change from one to the other is made over a tenth of her stalling speed)
    const fast = sstep(ALIGHT_MAX, ALIGHT_MAX + 0.1, V / A.stall);
    // (a skim: the hold-off is let go, smoothly, for a powered, shallow, level approach over clear water. She is not then
    // held at the surface either: the water is what she meets there)
    if (R.skim) {
      const O = SKIM_OPEN;
      const want = sstep(O.power[0], O.power[1], power) * sstep(O.aim[0], O.aim[1], Math.asin(clamp(aim.y, -1, 1))) * (1 - sstep(O.bank[0], O.bank[1], Math.abs(s.phi)))
        * (1 - sstep(O.sink[0], O.sink[1], sink)) * clamp(surf.clear ?? 1, 0, 1);
      st.open += (want - st.open) * (1 - Math.exp(-dt / (want > st.open ? O.openS : O.shutS)));
      // (taken back, it is gone: not a millionth of it left to make two flights differ in their last digit)
      if (want <= 0 && st.open < 1e-3) st.open = 0;
    } else st.open = 0;
    const floor = fast * HOLD_OFF_M * (1 - st.open);
    // (...and let go, she may meet the water at up to SKIM_SINK: without that she would be flared to a stop just above it
    // and held there, which is the hold-off again, lower)
    // (...less what is taken back with her lowest point under the level of the crests: never less than nothing, so it
    // stops her being let down further and never by itself hauls her up)
    const deeper = SKIM_DEEPER * clamp(((A.W / (qS * A.clAlpha) - NOSE_DATUM) - Math.asin(clamp(aim.y, -1, 1))) / SKIM_DEEPER_AT, 0, 1);
    const kind = (1 - fast) * (power > 0.35 && aim.y > -0.01 ? 0.3 : SINK_KIND) + fast * st.open * Math.max(SKIM_SINK - SKIM_EASE * Math.max((surf.under ?? 0) - SKIM_FREE - deeper, 0), 0);
    const nAero = (qS * A.clAlpha * R.alpha * A.alphaStall) / A.W;
    const have = Math.max(0.8 * (Math.min(R.gMax, nAero) - 1) * G0, 0.5), brake = 0.4 * have;
    // (her path answers the stick a third of a second late: that much of the room is already spent)
    const room = Math.max(surf.height - floor - 0.3 * Math.max(sink, 0), 0);
    const byBrake = Math.sqrt(2 * brake * room), byFlare = room / FLARE_S;
    // (under the hold-off height the allowance is a climb back up to it)
    const allowed0 = kind + Math.min(byBrake, byFlare) - 0.8 * Math.max(floor - surf.height, 0);
    const allowed = allowed0 - SKIM_UP * fast * st.open * Math.max((surf.under ?? 0) - SKIM_UNDER - deeper, 0);
    // the flare proper: her sink has come to within two metres a second of what her height over FLARE_S allows
    flare = sstep(-2, 0, sink - (kind + byFlare));
    // The least upward acceleration of her path that keeps her inside that: back to the allowed sink within
    // GROUND_S, plus what the allowance itself loses as she comes down. Far inside it this is a large negative
    // number and the aim is free; near it the aim's asking downward is trimmed smoothly; past it she is pulled up.
    // (It was once a blend that let the aim's whole push back in the moment she was inside the allowance: three
    // metres up and fast, that was a dive of six metres a second onto the water, and a hard arrival.)
    const slope = byBrake < byFlare ? brake / Math.max(byBrake, 0.5) : 1 / FLARE_S;
    const least0 = Math.min((sink - allowed0) / GROUND_S + Math.max(sink, 0) * slope, 1.5 * have);
    const least = Math.min((sink - allowed) / GROUND_S + Math.max(sink, 0) * slope, 1.5 * have, Math.max(least0, 0) + SKIM_PULL);
    const gh = Math.max(Math.hypot(_g.x, _g.y), 0.2), wu = _g.y / gh, wr = -_g.x / gh;
    const asked = aUp * wu + aRight * wr;
    if (asked < least) { aUp += (least - asked) * wu; aRight += (least - asked) * wr; }
    ground = sstep(-(1.5 + 0.3 * Math.max(allowed, 0)), 0, sink - allowed);
    if (asked < least && sink - allowed > -0.5) st.limiter = 'ground';
    // close to the surface the bank is limited (a wingtip is half a span away); a few spans up it is not
    const k = sstep(0.6 * surf.span, 5 * surf.span, surf.height);
    bankMax = k >= 1 ? Math.PI : (12 + 68 * k) * DEG;
    // (let down to the water for a skim, her wings are kept more nearly level still in the last metres: a wing-tip float
    // of the M.33 is in the water at under nine degrees)
    if (st.open > 0 && bankMax < Math.PI) bankMax -= (12 * DEG - SKIM_OPEN.lowBank) * st.open * fast * (1 - sstep(1, 3, surf.height));
    if (bankMax < 80 * DEG && Math.abs(s.theta) < 60 * DEG) {
      // ...and with it the turn that is asked for: no more sideways than a level turn at that bank gives. Without
      // this the pull meant for a steep turn is made with the wings nearly level, and she climbs away instead of turning
      const gh = Math.max(Math.hypot(_g.x, _g.y), 0.2), wu = _g.y / gh, wr = -_g.x / gh;
      const aV = aUp * wu + aRight * wr, aH = clamp(-aUp * wr + aRight * wu, -G0 * Math.tan(bankMax), G0 * Math.tan(bankMax));
      aUp = aV * wu - aH * wr; aRight = aV * wr + aH * wu;
    }
  }
  st.ground = ground;
  // ---- what her wing can give, and the turn cut down to it. The turn asked for is often far more than she can make
  // (a 25 degree error asks for eight g). Pulled for as it stood, the whole of her limit was hauled on at once along
  // whatever way her lift then pointed, which at the start of a turn is mostly UP: asked for a level turn of 25
  // degrees she ballooned twelve degrees nose-high, rolled past the vertical to 96 to get it down again, and dipped
  // (traced 2026-12-20). So the turn is cut down first, to what is left of her wing after holding her up; the pull then
  // grows as she rolls onto it, and a level turn at her limit is a bank of about 75 degrees with the nose on the horizon.
  if (R.holdUp) {
    const aLim0 = R.alpha * A.alphaStall, can = Math.max(Math.min(R.gMax, (qS * A.clAlpha * aLim0) / A.W), 1) * G0;
    const gx = G0 * -_g.x, gy = G0 * _g.y, aa = aRight * aRight + aUp * aUp;
    if (aa > 1e-6 && Math.hypot(aRight + gx, aUp + gy) > can) {
      const ag = aRight * gx + aUp * gy, gg = gx * gx + gy * gy;
      const disc = ag * ag - aa * (gg - can * can);
      const k = disc > 0 ? clamp((-ag + Math.sqrt(disc)) / aa, 0, 1) : 0;
      aRight *= k; aUp *= k;
    }
  }
  const fUp = aUp + G0 * _g.y, fRight = aRight + G0 * -_g.x;

  // ---- roll the lift onto that force; or, for a small correction downward, push instead of rolling over
  const fMag = Math.hypot(fUp, fRight);
  let rollErr = Math.atan2(fRight, fUp);
  // the force is wanted below her wings: for a small correction she pushes (as far as R.pushG) with the wings as they
  // are; for a large one she rolls over and pulls
  const pushUnder = R.pushUnder ?? PUSH_UNDER, pushOut = R.pushUnder ? 1.35 : 1.4;
  if (st.pushing) { if (Math.abs(rollErr) < 95 * DEG || err > pushUnder * pushOut || _g.y < 0.1) st.pushing = false; }
  else if (Math.abs(rollErr) > 120 * DEG && err < pushUnder && ground < 0.5 && _g.y > 0.25) st.pushing = true; // (only the right way up: on her back the answer is to roll level)
  if (st.pushing) rollErr = wrapPi(rollErr - Math.PI);
  // nearly weightless there is no direction to roll toward: leave the wings where they are
  rollErr *= sstep(GAINS.weightless[0] * G0, GAINS.weightless[1] * G0, fMag);
  // near the surface: no steeper than the limit
  if (bankMax < Math.PI && Math.abs(s.theta) < 60 * DEG) rollErr = clamp(s.phi + rollErr, -bankMax, bankMax) - s.phi;
  st.rollErr = rollErr;

  // ---- 3. and 2. the load: what her lift can give of that force as she is now, inside the wing and the structure
  const aLim = R.alpha * A.alphaStall;
  // the approach (ground assistance): low and with little power, the aim may not hold her at the edge of the
  // stall. Her angle of attack is kept to the one that flies APPROACH_V times her stalling speed, so she glides down
  // with speed in hand; all of it is given back as the flare begins, which is what the speed was kept for. (Only the
  // flare gives it back: sinking fast while still high and slow is a reason to keep the speed coming, not to pull.)
  // "Low" is by the height that speed costs her: v2 / 2g, a little over one and a half times it
  let aTop = aLim, approach = 0;
  if (R.groundAssist) {
    const hE = (A.stall * A.stall) / (2 * G0);
    approach = (1 - sstep(1.6 * hE, 2.4 * hE, surf.height)) * (1 - sstep(0.25, 0.5, power)) * (1 - flare);
    aTop = aLim - approach * Math.max(0, aLim - A.alphaStall / (APPROACH_V * APPROACH_V));
  }
  const nAeroMax = (qS * A.clAlpha * aTop) / A.W, nAeroMin = -(qS * A.clAlpha * aLim * NEG_STALL) / A.W;
  let n = fUp / G0;
  // ...and while she is still rolling onto that force, no more is pulled than holds her path's rise where the force
  // itself would have it: banked less than the turn needs, her lift still points mostly up, and the turn's whole pull
  // along it would be a climb. (Right way up, and not near knife-edge, where there is no "up" share of her lift to speak of.)
  if (R.holdUp && !st.pushing && _g.y > 0.25) {
    const rise = fRight * -_g.x + fUp * _g.y;
    if (rise > 0) { const level = rise / (G0 * _g.y); if (n > level) n = level + GAINS.early * (n - level); }
  }
  // while she is rolling toward a force that is beside or behind her lift, she waits unloaded
  if (!st.pushing) n = Math.max(n, GAINS.unload);
  // (the deeper push is for a dive, not for a correction: it comes in between 12 and 24 degrees of error)
  const pushG = R.pushUnder ? R.pushG * (1 + (PUSH_DEEP - 1) * sstep(0.5 * PUSH_UNDER, PUSH_UNDER, err)) : R.pushG;
  const nHi = Math.min(R.gMax, nAeroMax), nLo = Math.max(R.gMin, nAeroMin, st.pushing ? pushG : -99);
  if (n > nHi) { st.limiter = st.limiter || (R.gMax < nAeroMax ? 'g' : approach > 0.5 ? 'approach' : 'alpha'); n = nHi; }
  if (n < nLo) n = nLo;
  st.nCmd = n;
  const aCmd = clamp((n * A.W) / (qS * A.clAlpha), -aLim * NEG_STALL, aTop);

  // ---- pitch: the elevator that trims at that angle, plus the pitch rate the turn needs, plus damping
  const qPath = ((n - _g.y) * G0) / V;
  const qCmd = GAINS.alpha * (aCmd - s.alpha) + qPath;
  const Ipitch = m * H.kPitch * H.kPitch;
  let de = (aCmd - s.trim) / ((aCmd >= s.trim ? H.elevUp : H.elevDown) * stiff * T.control);
  de += (Ipitch * GAINS.pitchRate * (qCmd - s.qRate)) / (qS * c * -H.cmAlpha * H.elevUp * stiff * T.control);
  // the guard itself: past the limit the stick goes forward whatever else is asked
  if (s.alpha > aLim) { de -= (GAINS.guard * (s.alpha - aLim)) / H.elevUp; st.limiter = 'alpha'; }
  else if (s.alpha < -aLim * NEG_STALL) de += (GAINS.guard * (-aLim * NEG_STALL - s.alpha)) / H.elevDown;

  // ---- roll: the rate that closes the bank error, as the aileron that holds that rate, plus damping
  const helix = ((a.rollRate * b) / (2 * a.rollRef)) * Math.min(1, (1.15 * a.rollRef) / V) * T.control;
  const pFull = Math.max((helix * 2 * V) / b, 0.05);
  const pCmd = clamp(GAINS.bank * rollErr, -0.95 * pFull, 0.95 * pFull);
  const Iroll = m * H.kRoll * H.kRoll, clDa = -H.clp * helix;
  let da = pCmd / pFull + (Iroll * GAINS.rollRate * (pCmd - s.pRate)) / (qS * b * clDa);
  // the engine's torque, met for her (the Instructor "compensates propeller reaction torque")
  da += (a.torque * T.torque * 0.5 * clamp((power - 0.3) / 0.7, 0, 1) * clamp(1 - V / (1.6 * A.stall), 0, 1)) / pFull;
  da *= 1 - 0.7 * s.stall;

  // ---- 5. yaw: rudder against sideslip, toward the yaw rate a balanced turn has, and pointing for small corrections
  const Iyaw = m * H.kYaw * H.kYaw;
  const cnDr = H.cnBeta * H.rudderBeta * Math.min(1, ((1.4 * H.stiffAt * A.stall) / V) ** 2) * T.control;
  const small = 1 - sstep(GAINS.pointUnder[0], GAINS.pointUnder[1], err);
  const rCmd = (G0 * _g.x) / V + GAINS.point * small * want * -ux;
  let dr = (GAINS.slip * s.beta) / H.rudderBeta + (Iyaw * GAINS.yawRate * (rCmd - s.rRate)) / (qS * b * cnDr) + GAINS.ari * da;
  dr *= 1 - 0.6 * s.stall;

  // ---- 2. a spin that has begun: ailerons central, rudder against the turn, stick forward, until she flies again
  if (R.spinGuard) {
    if (!st.recovering && s.stalled && Math.abs(s.rRate) > 0.7 && Math.abs(s.alpha) > A.alphaStall * 1.15) st.recovering = true;
    else if (st.recovering && Math.abs(s.alpha) < 0.75 * A.alphaStall && Math.abs(s.rRate) < 0.35) st.recovering = false;
    if (st.recovering) { da = 0; dr = -Math.sign(s.rRate); de = s.alpha > 0 ? -0.6 : 0.4; st.limiter = 'spin'; }
  } else st.recovering = false;

  // ---- the player's own hand on a channel: it is theirs while held, and handed back over a moment
  const back = dt / HAND_BACK_S;
  st.mRoll = manual.roll !== null ? 1 : Math.max(0, st.mRoll - back);
  st.mPitch = manual.pitch !== null ? 1 : Math.max(0, st.mPitch - back);
  st.mYaw = manual.yaw !== null ? 1 : Math.max(0, st.mYaw - back);
  da = clamp(da, -1, 1); de = clamp(de, -1, 1); dr = clamp(dr, -1, 1);
  if (manual.roll !== null) st.hRoll = clamp(manual.roll, -1, 1);
  if (manual.pitch !== null) st.hPitch = clamp(manual.pitch, -1, 1);
  if (manual.yaw !== null) st.hYaw = clamp(manual.yaw, -1, 1);
  out.aileron = st.mRoll > 0 ? da + (st.hRoll - da) * st.mRoll : da;
  out.elevator = st.mPitch > 0 ? de + (st.hPitch - de) * st.mPitch : de;
  out.rudder = st.mYaw > 0 ? dr + (st.hYaw - dr) * st.mYaw : dr;
  // (even the player's own pull is kept short of the stall when the guard is on: War Thunder's Instructor "still constrains excessive angle of attack")
  if (R.spinGuard && st.mPitch > 0 && s.alpha > aLim) out.elevator = Math.min(out.elevator, de);
  return out;
}

/**
 * Direct controls with the Instructor only guarding the envelope (War Thunder's "Simplified": the
 * axes are the player's, the stall and spin protection stay). With `guard` false nothing is done to
 * the player's stick at all ("Realistic controls" as far as this game goes: the trim is still automatic).
 */
export function guardDirect(a: Airframe, H: Handling, R: InstructorRules, st: InstructorState, s: AirState, stick: { roll: number; pitch: number; yaw: number }, guard: boolean, out: Surfaces): Surfaces {
  const A = aero(a);
  let de = clamp(stick.pitch, -1, 1), da = clamp(stick.roll, -1, 1), dr = clamp(stick.yaw, -1, 1);
  st.limiter = '';
  if (guard) {
    const aLim = R.alpha * A.alphaStall;
    // the stick is the elevator, and the elevator is an angle of attack: no more back stick than the limit allows
    const room = (aLim - s.trim) / H.elevUp;
    if (de > room) { de = Math.max(room, de - 6 * Math.max(0, s.alpha - (aLim - 2 * DEG))); st.limiter = 'alpha'; }
    if (s.alpha > aLim) { de = Math.min(de, room - (GAINS.guard * (s.alpha - aLim)) / H.elevUp); st.limiter = 'alpha'; }
    if (R.spinGuard) {
      if (!st.recovering && s.stalled && Math.abs(s.rRate) > 0.7 && Math.abs(s.alpha) > A.alphaStall * 1.15) st.recovering = true;
      else if (st.recovering && Math.abs(s.alpha) < 0.75 * A.alphaStall && Math.abs(s.rRate) < 0.35) st.recovering = false;
      if (st.recovering) { da = 0; dr = -Math.sign(s.rRate); de = s.alpha > 0 ? -0.6 : 0.4; st.limiter = 'spin'; }
    }
  } else st.recovering = false;
  st.mRoll = st.mPitch = st.mYaw = 1;
  out.aileron = da; out.elevator = de; out.rudder = dr;
  return out;
}

/**
 * A body flying the rigid aircraft. 04's flying aid has already decided what is asked (assist()): a
 * bank, as a share of MAX_BANK, and a stick that adds or takes off angle of attack from one-g trim,
 * exactly as 04's point mass reads them. This flies the rigid body to that bank and that angle of
 * attack, with the rudder keeping the ball in the middle. Nothing of the aid is changed or repeated
 * here: its margins, its hold-off, its flare and its floor all still act through what it asks.
 */
export function followAid(a: Airframe, H: Handling, T: Tune, st: InstructorState, s: AirState, c: FlightControls, out: Surfaces): Surfaces {
  const A = aero(a), m = a.massKg, S = a.wingArea, b = a.span, cbar = S / b;
  const V = Math.max(s.V, 8), qS = Math.max(s.qbar, 30) * S;
  const stiff = Math.min(1, ((H.stiffAt * A.stall) / V) ** 2);
  unrot(_g, s.q, _up);
  // ---- what 04's airborne model would do with these controls (flightStep, "in the air"): the same two lines
  const clTrim = (A.W / qS) * Math.min(1 / Math.max(Math.cos(s.phi), 0.3), c.turnG ?? 1.6) * Math.cos(clamp(s.gamma, -1, 1));
  const aTrim = Math.min(clTrim / A.clAlpha, 0.93 * A.alphaStall);
  const aCmd = clamp(aTrim + c.pitch * (c.pitch > 0 ? 7 : 5) * DEG, -3 * DEG, A.alphaStall + 5 * DEG);
  const bankWant = clamp(c.roll, -1, 1) * MAX_BANK;
  // ---- pitch: the elevator that trims at that angle, the pitch rate that path needs, and damping
  const n = (aCmd * qS * A.clAlpha) / A.W;
  const qCmd = GAINS.alpha * (aCmd - s.alpha) + ((n - _g.y) * G0) / V;
  let de = (aCmd - s.trim) / ((aCmd >= s.trim ? H.elevUp : H.elevDown) * stiff * T.control);
  de += (m * H.kPitch * H.kPitch * GAINS.pitchRate * (qCmd - s.qRate)) / (qS * cbar * -H.cmAlpha * H.elevUp * stiff * T.control);
  // ---- roll: toward the bank asked for (04's gain), at no more than her own rate
  const helix = ((a.rollRate * b) / (2 * a.rollRef)) * Math.min(1, (1.15 * a.rollRef) / V) * T.control;
  const pFull = Math.max((helix * 2 * V) / b, 0.05);
  const pCmd = clamp(GAINS.aidBank * wrapPi(bankWant - s.phi), -0.95 * pFull, 0.95 * pFull);
  let da = pCmd / pFull + (m * H.kRoll * H.kRoll * GAINS.rollRate * (pCmd - s.pRate)) / (qS * b * -H.clp * helix);
  da *= 1 - 0.7 * s.stall;
  // ---- yaw: the ball in the middle
  const cnDr = H.cnBeta * H.rudderBeta * Math.min(1, ((1.4 * H.stiffAt * A.stall) / V) ** 2) * T.control;
  let dr = (GAINS.slip * s.beta) / H.rudderBeta + (m * H.kYaw * H.kYaw * GAINS.yawRate * ((G0 * _g.x) / V - s.rRate)) / (qS * b * cnDr) + GAINS.ari * da + clamp(c.yaw, -1, 1) * 0.5;
  dr *= 1 - 0.6 * s.stall;
  st.limiter = ''; st.err = 0; st.nCmd = n; st.rollErr = wrapPi(bankWant - s.phi); st.ground = 0; st.mRoll = st.mPitch = st.mYaw = 0;
  out.aileron = clamp(da, -1, 1); out.elevator = clamp(de, -1, 1); out.rudder = clamp(dr, -1, 1);
  return out;
}

/**
 * On the water the aircraft is 04's (flightStep's water branch, unchanged); this only decides what
 * is asked of it under Mouse Aim, in 04's own terms: rudder toward the aim, the swing of the take-off
 * run met (War Thunder's Instructor holds an aircraft straight on its run), a little back stick
 * through the hump, and the stick eased back to lift her off when she has flying speed and the aim
 * is above the horizon.
 */
export function instructorWater(a: Airframe, s: { chi: number; v: number; airspeed: number; power: number }, aim: V3, manual: Manual, throttle: number, out: FlightControls): FlightControls {
  const A = aero(a);
  const aimHeading = Math.atan2(aim.x, aim.z), elev = Math.asin(clamp(aim.y, -1, 1));
  const toRight = wrapPi(s.chi - aimHeading); // + = the aim is to the right of her bows
  const meet = swingRate(a, s.power, s.airspeed) / Math.max(rudderAuthority(s.v, s.airspeed), 0.05);
  // (when the aim is behind her she turns the shorter way round at full rudder)
  let yaw = clamp(1.8 * toRight + meet, -1, 1);
  let pitch = clamp(0.15 + (0.5 * elev) / (12 * DEG), -0.25, 0.5);
  if (s.power > 0.5 && s.airspeed > ROTATE_AT * A.stall && elev > 1.5 * DEG) pitch = 0.8;
  let roll = 0;
  if (manual.yaw !== null) yaw = clamp(manual.yaw, -1, 1);
  if (manual.pitch !== null) pitch = clamp(manual.pitch, -1, 1);
  if (manual.roll !== null) roll = clamp(manual.roll, -1, 1);
  out.yaw = yaw; out.pitch = pitch; out.roll = roll; out.throttle = clamp(throttle, 0, 1); out.turnG = 1.6;
  return out;
}
