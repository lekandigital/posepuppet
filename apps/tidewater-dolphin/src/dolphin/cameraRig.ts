// CameraRig (Checkpoint 02): the Track E chase-camera rig replacing the
// ported cp01 baseline camera — critically damped spring position with
// asymmetric damping, smoothed-velocity look-ahead, speed-based follow
// distance, a camera state machine with parameter cross-fades, analytic
// pool-wall collision and R recenter.
// All initial values from Implementation Master §7.5 / cp02 §6.
//
// The three virtues of the deleted cp01 camera carry over:
//  - spring chase        → the SmoothDamp position/aim springs below;
//  - breach air-lift     → Airborne lifts the eye above the surface
//                          (+ BREACH_PULLBACK on the follow distance);
//  - bank-coupled roll   → ROLL_COUPLE = 0.10 × dolphin roll (≤ 10 %,
//                          the comfort cap — cp02 §13).
//
// Damping form (cp02 §6, documented conversion): springs are SmoothDamp-
// style critically damped (Game Programming Gems 4; ω = 2 / smoothTime).
// The spec pins t90 values (time to close 90 % of a step). The unit step
// response of the critically damped spring is y(t) = 1 − (1 + ωt)·e^(−ωt),
// which reaches 0.9 at ωt ≈ 3.8897 (root of (1+u)e^(−u) = 0.1). Hence
//   smoothTime = 2·t90 / 3.8897  ≈  t90 / 1.9449.
// The look-ahead velocity low-pass is first-order, y(t) = 1 − e^(−t/τ),
// reaching 0.9 at t = τ·ln 10, hence τ = t90 / ln 10 ≈ t90 / 2.3026.
//
// The rig is presentation-only: it reads sim state and never writes it
// (replay digests are camera-independent by construction).
//
// CP10 (Tidewater host): ported verbatim from apps/shared-world/src/game/
// cameraRig.ts with exactly two changes — (1) `three` is replaced by the
// Tidewater engine's three-compatible CPU math (Vector3 / MathUtils; identical
// API, no renderer involved), and (2) the rig no longer constructs its own
// THREE.PerspectiveCamera: it drives the HOST camera it is given (Tidewater's
// engine camera), writing position / quaternion / fov so Tidewater's own
// reversed-Z projection, waterline compositing, temporal state and post chain
// render through the chase pose. `near` stays 0.1 (RIG.NEAR == Tidewater's
// lens plane); `far` is left to Tidewater (60 000 m: island + sky + clouds).
//
// CP10 continuation (user directive, "Fix the split-waterline problem"): the
// waterline anti-shimmer hold inherited from the old BodyArcade renderer is
// REMOVED for the Tidewater host — the ±0.75 m SURFACE_BAND, the 0.35 m
// SHIMMER_MIN_Y exclusion, the per-crossing SHIMMER_HOLD_S hold, the swim /
// air clamps on the desired point and the matching clamp in the
// TerrainCompressed probe. The eye now goes wherever the chase geometry
// puts it, including onto and through the sea surface, so Tidewater's own
// near-plane waterline renderer (vendor post/Underwater.js: LENS_REACH,
// per-pixel medium, meniscus) decides what the lens sees — waves crossing a
// stationary lens produce the same split above / below view as the pristine
// game. Airborne framing is still the BREACH_PULLBACK on the follow distance
// (an ordinary framing effect), no longer a rendering constraint. The surface-
// crossing detector that drives SurfaceTransition is measured against the
// local waterline (the dolphin crossing the actual sea surface), not y = 0:
// with the swell ride lifting the rendered dolphin by the wave height, the
// flat check fired on every passing wave and held the state machine in
// SurfaceTransition while hovering (the 41/42 play-test miss).
//
// CP10 follow-up (gameplay waterline): HEIGHT 1.1 m above a dolphin that
// cruises at SURFACE_Y −0.4 put the eye ~0.7 m above mean sea, and the rig
// followed the swell-ridden presentation Y, so waves carried the lens instead
// of crossing it. The default Follow camera now (1) positions against the
// sim body Y, not the presentation swell, and (2) blends HEIGHT down toward
// HEIGHT_SURFACE as the dolphin approaches mean water, parking the eye near
// the mean so Tidewater's waves can pass through the lens during ordinary
// shallow cruising. Remote and Scenic styles change follow tightness / skim
// preference only — never the water shaders.
//
// CP10 controls pass: (1) chaseHeight() passed its smoothstep arguments in GLSL
// order (edge0, edge1, x); the engine's MathUtils.smoothstep is (x, min, max),
// so the skim never engaged and the eye sat 0.7 m in the air over a surfaced
// dolphin — fixed, with the Follow eye now ≈ 0.10 m UNDER the mean at the
// dolphin's surface ceiling (waves cross the lens both ways; the pristine
// swimmer's eye in Surface style sits ≈ 0.10 m above). (2) The mouse / right-
// stick orbit returns behind the dolphin by itself once the look input stops
// and the dolphin is swimming (faster while the player steers), so a look never
// leaves character-relative steering pointing sideways; a hovering dolphin keeps
// the look where the player put it.

//
// Prompt 01 The Verb (Tidewater game, 2026-12-06) — OPT-IN additions; nothing below runs until the
// arcade layer calls them, and the chase camera above is unchanged:
//  - the breach shot (beginBreachShot / endBreachShot): on a burst the view cuts to a still camera
//    low on the water to one side of the leap, so the dolphin rises out of the sea and crosses the
//    frame with the island behind it; it holds through the entry and cuts back to the chase view.
//    The horizon stays level (no roll). The lens sits at the waterline on purpose: Tidewater's
//    split waterline is the most beautiful thing in the engine. The chase rig keeps running
//    underneath, so the cut back lands on a settled chase pose.
//  - diveClose: the squat draws the chase camera in a little.
//  - skimLift: while the dolphin is skipping (porpoising) the chase eye holds a steady height above
//    the water instead of following the dolphin's bob through the waterline once a second.
//  - levelInAir: the chase camera does not roll with a spinning dolphin.
// Constants in BREACH_CAM.
//
// Prompt 01, 2026-12-25 (Lekan's decision of that day: "an ending lifts the camera above the water,
// for the ending beat only") — one more OPT-IN addition, inert until the arcade layer calls it:
//  - the ending lift (beginEndingLift / endEndingLift / stepEndingLift): at an outing's ending the eye
//    rises from the chase pose to a little above the water behind the dolphin and looks level along
//    the finishing place's view, holds there, and comes back down to the chase pose it left. It is
//    laid OVER the chase pose each frame (the chase rig keeps running underneath and is not written),
//    so the three styles, the follow motion and the waterline shot are exactly as they were; with no
//    lift begun not one line of it runs. A breach shot takes the lens over it. Constants in ENDING_CAM.

import { Vector3, MathUtils } from '../../vendor/tidewater/src/engine/index.js';
import type { SimState } from './sim';
import { CameraCollision, type CameraCollisionLike } from './cameraCollision';

/** The host camera surface the rig writes (Tidewater's PerspectiveCamera). */
export interface HostCamera {
  position: Vector3;
  up: Vector3;
  quaternion: { x: number; y: number; z: number; w: number };
  fov: number;
  near: number;
  far: number;
  lookAt(target: Vector3): unknown;
  rotateZ(angle: number): unknown;
  updateProjectionMatrix(): void;
}

export type CameraStyle = 'follow' | 'remote' | 'scenic';

export const CAMERA_STYLES: CameraStyle[] = ['follow', 'remote', 'scenic'];

export type CameraStateName =
  | 'NormalFollow'
  | 'SlowHover'
  | 'FastTravel'
  | 'TerrainCompressed' // live at cp05 in the region (opt-in; pool keeps the cp02 stub)
  | 'Obstructed'
  | 'SurfaceTransition'
  | 'Airborne'
  | 'ReEntryRecovery'
  | 'EmergencyRecenter';

/**
 * All rig constants in one table (Master §7.5; metres/seconds/radians).
 *
 * DISTANCE-FAMILY RETUNE (measured deviation from Master §7.5, cp02 §12 —
 * "coverage governs; FOV is subordinate", Track D §13): at the §7.5 initial
 * distances (follow 8.75→13.75, height 2.0, look-ahead 6.25) the projected
 * dolphin measures ≈ 4–6 % of frame width — below the Track D 8–18 % band
 * (target 10–15 %) — and the desired camera point sits outside the 15 m
 * pool over most of its area (permanent Obstructed). Every LENGTH in the
 * chase geometry is therefore scaled by 0.55 (the pool-scale retune the
 * checkpoint header calls for); scaling all lengths together preserves the
 * angular composition (pitch-down, look-ahead ratio, height band) while
 * landing measured cruise coverage ≈ 11 % (inside the 10–15 % target).
 * TIME constants, the speed→distance lerp shape, the collision radius, and
 * the comfort caps are untouched. Master §7.5 values in trailing comments.
 */
export const RIG = {
  FOLLOW_DIST: 4.8,         // m behind at rest/cruise floor   [§7.5: 8.75 × 0.55]
  FOLLOW_DIST_BURST: 7.55,  // m behind at burst (lerp 0→9)    [§7.5: 13.75 × 0.55]
  HOVER_DIST: 3.3,          // m in SlowHover [DERIVED, flagged; §7.5: 6.0 × 0.55]
  HEIGHT: 1.1,              // m above the dolphin, deep water [§7.5: 2.0 × 0.55]
  HEIGHT_SURFACE: 0.30,     // m above the sim body near mean water (eye ≈ −0.10 at SURFACE_Y: just under the mean, waves cross the lens)
  HEIGHT_SCENIC: 0.50,      // Surface style: eye ≈ +0.10 above the mean — the swimmer's-eye view, waves wash over the lens
  SKIM_DEEP_Y: -3.6,        // below this, full HEIGHT
  SKIM_NEAR_Y: -0.55,       // at/above this, full surface skim
  LOOK_AHEAD: 3.44,         // m along the smoothed velocity   [§7.5: 6.25 × 0.55]
  T90_VEL_LP: 0.25,         // s — velocity low-pass for the look-ahead
  T90_CATCH: 0.18,          // s — position catch-up (target receding)
  T90_SETTLE: 0.45,         // s — position settle (target approaching)
  T90_AIM: 0.25,            // s — aim spring
  T90_DIST: 0.6,            // s — follow-distance spring
  RECENTER_S: 0.5,          // s — R eases the camera behind facing
  T90_OBSTRUCT: 0.15,       // s — obstruction dolly-in
  COLLISION_RADIUS: 0.75,   // m keep-out from pool walls (physical, unscaled)
  SURFACE_BLEND_S: 0.3,     // s — SurfaceTransition parameter blend
  BREACH_PULLBACK: 2.05,    // m extra distance while Airborne [§7.5: 3.75 × 0.55]
  REENTRY_S: 0.6,           // s — ReEntryRecovery window
  ROLL_COUPLE: 0.10,        // camera roll = 0.10 × dolphin roll (≤ 10 % cap)
  FOV: 55,                  // ° vertical [R6: midpoint of Track D 50–60]
  NEAR: 0.1,
  FAR: 900,                 // pool far plane
  HOVER_SPEED: 0.75,        // m/s — SlowHover below (Track E min-control)
  FAST_SPEED: 5,            // m/s — FastTravel above
  // --- look orbit (mouse drag / right stick) — CP10 controls pass ---
  ORBIT_HOLD_S: 0.7,        // s after the last look input before the orbit starts returning behind
  ORBIT_RELAX_TAU: 1.4,     // s — the orbit eases back behind the dolphin while it swims
  ORBIT_RELAX_STEER_TAU: 0.6, // s — faster while the player is steering
  ORBIT_RELAX_MIN_SPEED: 1.0, // m/s — a hovering dolphin keeps the look where the player put it
  ORBIT_PITCH_MIN: -0.65,   // rad — look from below
  ORBIT_PITCH_MAX: 0.5,     // rad — look from above
  // (cp02's SURFACE_BAND / SHIMMER_MIN_Y / SHIMMER_HOLD_S anti-shimmer hold is
  // deliberately absent in the Tidewater rig — see the header; a regression
  // test asserts it stays absent)
  EMERGENCY_LOS_S: 0.3,     // s — LOS blocked longer than this → emergency
  EMERGENCY_DIST_FACTOR: 3, // distance error > 3× target → emergency
  T90_EMERGENCY: 0.15,      // s — emergency fast recenter
  STATE_XFADE_T90: 0.3,     // s — state parameter cross-fade (0.2–0.5 band)
  // [DERIVED continuity bound]: "fast recenter, never a teleport" — the eye
  // never moves faster than this, so the camera path stays continuous
  // (< 1.2 m frame-to-frame at 50 fps) even through emergency recenters.
  MAX_CAM_SPEED: 55,        // m/s
  // --- TerrainCompressed (cp05 §6; opt-in — region only, pool untouched) ---
  COMPRESS_RATIO: 0.6,      // engage when resolved/target distance < 60 %…
  COMPRESS_SUSTAIN_S: 0.5,  // …sustained longer than 0.5 s
  COMPRESS_FACTOR: 0.6,     // distance/height parameter set reduced 40 %
  COMPRESS_RELEASE_RATIO: 0.8, // [DERIVED hysteresis, flagged] release above 80 %…
  COMPRESS_RELEASE_S: 0.5,     // …sustained 0.5 s [DERIVED, flagged]
} as const;

/** The breach shot (opt-in). Metres, seconds, degrees where named. */
export const BREACH_CAM = {
  /** the lens above the water it is measured to be floating in: low enough that chop laps it */
  EYE_ABOVE: 0.22,
  /** the eye follows the water under it closely, like a float (a slow follow put the lens under a
   *  passing swell for a second and a half at the top of a leap: measured 2026-12-06) */
  EYE_TAU: 0.07,
  /** after the cut the measured water height is still the old camera's for a few frames: take it as it comes */
  EYE_SNAP_S: 0.12,
  FOV: 50,
  /** distance to the side of the leap: enough for the arc's height and its length, within these bounds */
  DIST_MIN: 7,
  DIST_MAX: 13.5,
  DIST_PER_M: 1.25,          // per metre of expected height …
  DIST_HEIGHT_PAD: 2.4,      // … plus this
  DIST_PER_LEN: 0.62,        // per metre of expected length
  DIST_LEN_PAD: 5.5,
  /** the aim rises with the dolphin by this share of its height (the dolphin climbs the frame) */
  AIM_RISE: 0.42,
  AIM_UNDER: -0.6,           // lowest aim height, m (the dolphin is still coming up)
  AIM_TAU: 0.28,
  /** how far along the leap the aim sits: 0 = where it leaves the water, 1 = where it lands */
  AIM_ALONG: 0.5,
  /** the shot is held this long after the entry, then the view cuts back */
  HOLD_S: 0.75,
  /** a leap expected to be lower than this is not worth a cut */
  MIN_APEX_M: 0.9,
  /** if the dolphin is this far outside the frame for this long, give the view back */
  LOST_DEG: 34,
  LOST_S: 0.5,
  MAX_S: 7,
  /** gravity and launch angle used only to predict the arc for framing */
  GRAVITY: 7.5,
  HANG_STRETCH: 1.15,
  /** the squat draws the chase camera in by up to this share of its distance */
  DIVE_CLOSE: 0.22,
  /** while skipping, the chase eye sits this far above the water behind the dolphin (looked at 2026-12-08: readable) … */
  SKIM_HEIGHT: 1.15,
  /** … swung this far round to one side (rad). 0 = straight behind, which is what was looked at. About 0.5 would
   *  show each low arc partly in profile; it could not be looked at (the disk was under the run limit), so it is off */
  SKIM_YAW: 0,
  /** … and at this share of the follow distance (1 = unchanged; 0.8 would bring the dolphin closer: not looked at) */
  SKIM_DIST: 1,
} as const;

/** The ending lift (opt-in). Metres, seconds, radians. Looked at 2026-12-25 in both worlds; nobody has judged it. */
export const ENDING_CAM = {
  /** the eye above the water it is measured to be over (02's reference stills of the views were taken from 2.2 m) */
  EYE_ABOVE: 2.0,
  /** the eye follows that water slowly: a deck that rides the swell, not a float that bobs on the chop */
  EYE_TAU: 1.6,
  /** the rise, and the way back down to the chase pose */
  RISE_S: 1.8,
  FALL_S: 1.3,
  /** behind the dolphin along the view, at least this far (the chase distance where that is further) */
  DIST: 6.8,
  /** the aim is this far beyond the dolphin along the view … */
  AIM_AHEAD: 36,
  /** … and the lens looks this many degrees above level unless the place says otherwise: the horizon a little below the
   *  middle of the picture (a degree below level, half the picture was water: looked at 2026-12-25). A finishing place
   *  may ask for its own eye height and tilt (08's `finish.look.eyeM`, `upDeg`: the sea stack stands 17 m over the
   *  water 16 m from its place and asks for 20 degrees up), within the bounds below */
  UP_DEG: 1.9,
  UP_MIN: -8,
  UP_MAX: 28,
  EYE_MIN: 1.2,
  EYE_MAX: 4,
  /** a view further round than this from where the camera already is is not turned to: the eye rises where it is */
  MAX_TURN: 1.3,
  /** a dolphin deeper than this is not at the surface: no lift (the eye would leave it behind) */
  MAX_DEPTH: 3.2,
  /** the eye is never left nearer the water than this, however the swell runs */
  MIN_CLEAR: 0.9,
} as const;

export interface EndingLiftPlan {
  /** the heading of the view to face (the finishing place's `finish.face`: the heading a swimmer
   *  arrives on, sim yaw, radians), or null to keep the heading the camera has */
  face: number | null;
  /** no turn toward the view and a slower rise (the player asked for less motion) */
  gentle?: boolean;
  /** the view's own eye height over the water, m, and tilt above level, degrees (the place's author's; else ENDING_CAM's) */
  eyeM?: number | null;
  upDeg?: number | null;
}

export interface EndingLiftState {
  active: boolean;
  /** 0 = the chase pose, 1 = fully lifted */
  w: number;
  /** rising or held (true), or on the way back down (false) */
  up: boolean;
  /** seconds since it began */
  t: number;
  /** the eye as the camera was last given it, and its height over the water it is measured over */
  eye: { x: number; y: number; z: number };
  aboveWaterM: number;
  /** the view it faces (null: the camera's own heading), and how far round it turned to face it, degrees */
  face: number | null;
  turnedDeg: number;
  /** the eye height over the water and the tilt above level it is going to, m and degrees */
  eyeM: number;
  upDeg: number;
  /** why the last one ended or was not begun: 'done' | 'cancel' | 'refused:shot' | 'refused:air' | 'refused:deep' | '' */
  ended: string;
  lifts: number;
}

export interface BreachShotPlan {
  /** where the dolphin is now (the burst), its heading, and how deep it is */
  x: number;
  z: number;
  yaw: number;
  depthM: number;
  /** vertical speed it will leave the water with, and the launch angle above the horizon */
  vy: number;
  angle: number;
  /** look toward this point if there is a choice of side (the island) */
  toward: { x: number; z: number } | null;
}

export interface BreachShotState {
  active: boolean;
  t: number;
  /** +1: the camera is to the right of the dolphin's heading; -1: to the left */
  side: number;
  dist: number;
  eye: { x: number; y: number; z: number };
  /** the dolphin's angle off the lens axis, degrees */
  offAxisDeg: number;
  /** why the last shot ended: 'entry' | 'lost' | 'timeout' | 'cancel' | 'refused' | '' */
  ended: string;
  shots: number;
}

/** Vertical chase offset: deep water keeps HEIGHT 1.1; near the mean the eye drops toward the surface. */
export function chaseHeight(bodyY: number, air: boolean, style: CameraStyle = 'follow'): number {
  if (air) return RIG.HEIGHT;
  const w = MathUtils.smoothstep(bodyY, RIG.SKIM_DEEP_Y, RIG.SKIM_NEAR_Y); // engine order: (x, min, max)
  const hSurf = style === 'scenic' ? RIG.HEIGHT_SCENIC : RIG.HEIGHT_SURFACE;
  return MathUtils.lerp(RIG.HEIGHT, hSurf, w);
}

const T90_TO_SMOOTH = 2 / 3.8897; // see damping-form note above
const LN10 = Math.log(10);

/** In-place vector SmoothDamp (critically damped; GPG4 form). */
function smoothDampV3(
  current: Vector3,
  target: Vector3,
  velocity: Vector3,
  smoothTime: number,
  dt: number,
): void {
  const omega = 2 / Math.max(1e-4, smoothTime);
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  for (const axis of ['x', 'y', 'z'] as const) {
    const change = current[axis] - target[axis];
    const temp = (velocity[axis] + omega * change) * dt;
    velocity[axis] = (velocity[axis] - omega * temp) * decay;
    current[axis] = target[axis] + (change + temp) * decay;
  }
}

/** Scalar SmoothDamp; returns next value, updates vel via the ref object. */
function smoothDamp1(
  current: number,
  target: number,
  vel: { v: number },
  smoothTime: number,
  dt: number,
): number {
  const omega = 2 / Math.max(1e-4, smoothTime);
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (vel.v + omega * change) * dt;
  vel.v = (vel.v - omega * temp) * decay;
  return target + (change + temp) * decay;
}

export interface CameraEvalState {
  state: CameraStateName;
  stateTimeS: number;
  x: number;
  y: number;
  z: number;
  fov: number;
  /** actual eye→dolphin distance, m */
  followDistM: number;
  /** current smoothed follow-distance target, m */
  desiredDistM: number;
  /** angle between camera forward and the live desired aim direction, rad */
  aimErrorRad: number;
  /** |camera azimuth about the dolphin − directly-behind-facing|, rad */
  azimuthErrorRad: number;
  rollRad: number;
  /** seconds remaining in the R-recenter ease window (0 = inactive) */
  recenterActiveS: number;
  /** times the EYE crossed the local waterline (the lens went through the surface) */
  surfaceCrossings: number;
  /** eye height relative to the local waterline, m (|value| < ~0.1 → the lens straddles the surface) */
  eyeAboveWaterM: number;
  /** eye height relative to mean sea level (y = 0), m */
  eyeAboveMeanM: number;
  /** Follow / Remote / Scenic */
  style: CameraStyle;
  /** current vertical chase offset, m */
  chaseHeightM: number;
  /** sim-body Y used for positioning (not the swell-ridden presentation Y) */
  bodyY: number;
  /** current look-orbit offsets (mouse drag / right stick), rad */
  orbitYawRad: number;
  orbitPitchRad: number;
  losBlockedS: number;
  emergencyCount: number;
  /** rolling mean rig CPU cost per update, µs (measured by the caller) */
  updateUsAvg: number;
  /** cp05: resolved/desired chase-distance ratio (1 = uncompressed) */
  compressionRatio: number;
  /** cp05: cross-faded TerrainCompressed parameter factor (1 → 0.6) */
  compressFactor: number;
  /** cp05: TerrainCompressed engagement count */
  terrainCompressedCount: number;
  /** cp05: BVH clearance at the resolved camera point, m (region only) */
  bvhClearanceM: number;
}

export class CameraRig {
  readonly camera: HostCamera;
  readonly collision: CameraCollisionLike;

  private state: CameraStateName = 'NormalFollow';
  private stateTime = 0;

  private readonly camPos = new Vector3();
  private readonly camVel = new Vector3();
  private readonly aimPos = new Vector3();
  private readonly aimVel = new Vector3();
  private readonly velSmooth = new Vector3();
  private readonly prevDesired = new Vector3();

  private dist: number = RIG.FOLLOW_DIST;
  private readonly distVel = { v: 0 };
  /** cross-faded state parameter: follow-distance goal (pre-spring) */
  private distGoal: number = RIG.FOLLOW_DIST;
  /** cross-faded state parameter: position smoothTime */
  private posSmooth = RIG.T90_SETTLE * T90_TO_SMOOTH;

  private recenterT = 0;
  private reentryT = 0;
  private surfaceT = 0;
  /** dolphin height relative to the local waterline last update (surface-crossing detector) */
  private prevDolphinRel = -2.5;
  /** eye height relative to the local waterline last update (crossing counter) */
  private prevEyeRel: number | null = null;
  private prevWasAir = false;
  private emergency = false;
  private emergencyCount = 0;
  private losBlockedS = 0;
  private crossings = 0;
  private aimErrorRad = 0;
  private azimuthErrorRad = 0;
  private rollRad = 0;
  private initialized = false;
  private snapGraceS = 0;

  // --- cp05C visual waterline (null = constant y 0, the pool behavior) ---
  private readonly waterlineAt: ((x: number, z: number) => number) | null = null;
  private readonly interiorFollowScale: ((x: number, y: number, z: number) => number) | null = null;
  /** waterline sampled once per update at the dolphin column */
  private wl = 0;

  // --- TerrainCompressed (cp05; inert unless terrainCompression is on) ---
  private readonly terrainCompression: boolean;
  private compressT = 0;
  private releaseT = 0;
  private compressed = false;
  private compressFactor = 1;
  private compressedCount = 0;
  private compressionRatio = 1;

  /** rolling rig CPU cost, written by the caller (game loop) */
  updateUsAvg = 0;

  /** Ecco-inspired camera style (Follow is the default). */
  private style: CameraStyle = 'follow';
  private followYaw = 0;
  private orbitYaw = 0;
  private orbitPitch = 0;
  private lastHeight: number = RIG.HEIGHT;
  private lastBodyY = 0;
  /** seconds since the last look input (orbit relax timer) */
  private lookIdleS = Infinity;
  /** 0.7–1.4 follow-distance multiplier from the menu */
  distScale = 1;

  // --- prompt 01 The Verb (opt-in; inert until the arcade layer sets them) ---
  /** 0..1: the squat draws the chase camera in */
  diveClose = 0;
  /** the chase camera stays level while the dolphin is in the air (it may be spinning) */
  levelInAir = false;
  /** 0..1: the dolphin is skipping; the chase eye holds SKIM_HEIGHT above the water */
  skimLift = 0;
  private shot: {
    eye: Vector3; aim: Vector3; aimGoal: Vector3; flank: number; dist: number; t: number;
    exit: Vector3; land: Vector3; ending: number; lostS: number; fovBefore: number; waterY: number; airborne: boolean;
  } | null = null;
  private shotWater: number | null = null;
  private shotEnded = '';
  private shotCount = 0;
  private shotOffAxis = 0;

  // --- the ending lift (opt-in; null until beginEndingLift) ---
  private ending: {
    u: number; up: boolean; t: number; gentle: boolean; waterY: number;
    /** the view to face, whether it is near enough round to be turned to, and how far the turn has come (0..1) */
    face: number | null; useFace: boolean; faceU: number;
    /** the eye's height over the water and the tilt above level: from what they were to the view's own, over the same turn */
    eye0: number; eye1: number; up0: number; up1: number;
    eye: Vector3; aim: Vector3; turned: number;
  } | null = null;
  private endingEnded = '';
  private endingCount = 0;
  /** the rig itself applied the lift this frame (stepEndingLift then has nothing to do) */
  private endingFresh = false;
  /** the dolphin as the rig last saw it (the lift goes on when the rig is not being updated) */
  private readonly endDolphin = new Vector3();
  private endAir = false;

  // temporaries (no per-frame allocation)
  private readonly tmpDesired = new Vector3();
  private readonly tmpDolphin = new Vector3();
  private readonly tmpAimTarget = new Vector3();
  private readonly tmpV = new Vector3();
  private readonly tmpErr = new Vector3();

  constructor(
    // CP10: the HOST camera (Tidewater's). The rig used to construct its own
    // THREE.PerspectiveCamera(RIG.FOV, aspect, RIG.NEAR, far); here it takes
    // ownership of the lens state of the camera it is handed instead: fov =
    // RIG.FOV, near = RIG.NEAR (== Tidewater's 0.1 lens plane), far untouched.
    camera: HostCamera,
    collision: CameraCollisionLike = new CameraCollision(7.5, 7.5, RIG.COLLISION_RADIUS),
    // cp05: TerrainCompressed is region-only; the pool rig stays exactly
    // the approved cp02 behavior (the state remains a stub there)
    // cp05C: optional visual-waterline callback — with a wavy sea the
    // dolphin's surface-crossing detector (SurfaceTransition) and the eye
    // crossing counter are measured against the local surface. Absent (pool
    // view), the waterline is the constant y = 0.
    opts: {
      terrainCompression?: boolean;
      waterlineAt?: (x: number, z: number) => number;
      /** cp09: < 1 shortens the chase inside a cave bore so the eye stays in the void */
      interiorFollowScale?: (x: number, y: number, z: number) => number;
    } = {},
  ) {
    this.camera = camera;
    this.camera.fov = RIG.FOV;
    this.camera.near = RIG.NEAR;
    this.camera.updateProjectionMatrix();
    this.collision = collision;
    this.terrainCompression = opts.terrainCompression ?? false;
    this.waterlineAt = opts.waterlineAt ?? null;
    this.interiorFollowScale = opts.interiorFollowScale ?? null;
  }

  /** R key: ease the camera directly behind facing over RECENTER_S. */
  recenter(): void {
    this.recenterT = RIG.RECENTER_S;
    this.orbitYaw = 0;
    this.orbitPitch = 0;
  }

  getStyle(): CameraStyle {
    return this.style;
  }

  setStyle(style: CameraStyle): void {
    if (CAMERA_STYLES.includes(style)) this.style = style;
  }

  cycleStyle(): CameraStyle {
    const i = CAMERA_STYLES.indexOf(this.style);
    this.style = CAMERA_STYLES[(i + 1) % CAMERA_STYLES.length]!;
    return this.style;
  }

  /** Mouse / right-stick look: yaw around the dolphin, pitch of the chase point. */
  addLook(yawDelta: number, pitchDelta: number): void {
    this.orbitYaw = wrapAngle(this.orbitYaw + yawDelta);
    this.orbitPitch = MathUtils.clamp(this.orbitPitch + pitchDelta, RIG.ORBIT_PITCH_MIN, RIG.ORBIT_PITCH_MAX);
    this.lookIdleS = 0;
  }

  /**
   * Next update copies the resolved chase point onto the eye (teleport /
   * scripted-swim catch-up). The continuity cap still applies after that
   * frame; this does not punch through walls on the live chase.
   */
    snap(): void {
    this.initialized = false;
    this.emergency = false;
    this.emergencyCount = 0;
    this.losBlockedS = 0;
    this.snapGraceS = 1.2;
    this.camVel.set(0, 0, 0);
    this.aimVel.set(0, 0, 0);
    this.followYaw = 0;
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    this.prevEyeRel = null; // a teleport is not a surface crossing
  }

  /**
   * @param view.bodyY  sim-body height used for chase positioning. The presented
   *                    dolphin (s.y) may include swell-ride; passing the physical
   *                    Y stops the lens from riding every wave. Defaults to s.y.
   * @param view.steer  0..1 magnitude of the player's steering input this frame
   *                    (the look orbit returns behind faster while steering).
   */
  update(s: SimState, dt: number, view?: { bodyY?: number; steer?: number }): void {
    if (dt <= 0) return;
    const bodyY = view?.bodyY ?? s.y;
    this.lastBodyY = bodyY;
    const d = this.tmpDolphin.set(s.x, s.y, s.z);
    this.endDolphin.copy(d);
    this.endAir = s.phase === 'air';
    const air = s.phase === 'air';
    const style = this.style;

    // cp05C: sample the visual waterline once per update at the dolphin
    // column (constant 0 without the callback — pool behavior unchanged)
    this.wl = this.waterlineAt ? this.waterlineAt(d.x, d.z) : 0;

    // --- smoothed velocity (first-order low-pass, t90 0.25 s) ---
    const vx = air ? s.vx : s.wvx;
    const vy = air ? s.vy : s.wvy;
    const vz = air ? s.vz : s.wvz;
    const kv = 1 - Math.exp((-dt * LN10) / RIG.T90_VEL_LP);
    this.velSmooth.x += (vx - this.velSmooth.x) * kv;
    this.velSmooth.y += (vy - this.velSmooth.y) * kv;
    this.velSmooth.z += (vz - this.velSmooth.z) * kv;
    const speed = Math.hypot(vx, vy, vz);

    // --- timers ---
    if (this.recenterT > 0) this.recenterT = Math.max(0, this.recenterT - dt);
    if (this.reentryT > 0) this.reentryT = Math.max(0, this.reentryT - dt);
    if (this.surfaceT > 0) this.surfaceT = Math.max(0, this.surfaceT - dt);
    if (!air && this.prevWasAir) this.reentryT = RIG.REENTRY_S;
    // the dolphin crossed the SEA SURFACE (local waterline; y 0 in the pool) — a breach or a
    // re-entry, not a passing wave lifting the rendered dolphin at the surface
    const dolphinRel = bodyY - this.wl;
    if (Math.sign(dolphinRel) !== Math.sign(this.prevDolphinRel) && Math.abs(dolphinRel - this.prevDolphinRel) < 2) {
      this.surfaceT = RIG.SURFACE_BLEND_S;
    }
    this.prevDolphinRel = dolphinRel;
    this.prevWasAir = air;

    // --- look orbit relax: once the player stops looking and the dolphin swims, the camera
    // eases back behind it (character-relative steering stays readable); hovering holds the look
    this.lookIdleS += dt;
    if (this.lookIdleS > RIG.ORBIT_HOLD_S && speed > RIG.ORBIT_RELAX_MIN_SPEED && (this.orbitYaw !== 0 || this.orbitPitch !== 0)) {
      const tau = (view?.steer ?? 0) > 0.3 ? RIG.ORBIT_RELAX_STEER_TAU : RIG.ORBIT_RELAX_TAU;
      const kr = 1 - Math.exp(-dt / tau);
      this.orbitYaw -= this.orbitYaw * kr;
      this.orbitPitch -= this.orbitPitch * kr;
      if (Math.abs(this.orbitYaw) < 1e-3) this.orbitYaw = 0;
      if (Math.abs(this.orbitPitch) < 1e-3) this.orbitPitch = 0;
    }

    // --- state parameter targets ---
    const speedDist = MathUtils.lerp(
      RIG.FOLLOW_DIST,
      RIG.FOLLOW_DIST_BURST,
      MathUtils.clamp(speed / 9, 0, 1),
    );
    let distTarget = speedDist;
    if (air) distTarget = speedDist + RIG.BREACH_PULLBACK;
    else if (speed < RIG.HOVER_SPEED) distTarget = RIG.HOVER_DIST;
    if (style === 'remote') distTarget *= 1.18;
    else if (style === 'scenic') distTarget *= 1.08;
    distTarget *= this.distScale;
    if (this.diveClose > 0 && !air) distTarget *= 1 - BREACH_CAM.DIVE_CLOSE * Math.min(1, this.diveClose);
    if (this.skimLift > 0) distTarget *= 1 - (1 - BREACH_CAM.SKIM_DIST) * Math.min(1, this.skimLift);
    if (this.interiorFollowScale) {
      distTarget *= this.interiorFollowScale(d.x, d.y, d.z);
    }

    // state parameter cross-fade (t90 0.3 s, inside the 0.2–0.5 band)
    const kx = 1 - Math.exp((-dt * LN10) / RIG.STATE_XFADE_T90);

    // cp05 TerrainCompressed: the distance/height parameter set blends down
    // 40 % while engaged (cross-faded — no parameter pops); inert (factor 1)
    // unless the region enabled the state.
    const compressTarget = this.compressed ? RIG.COMPRESS_FACTOR : 1;
    this.compressFactor += (compressTarget - this.compressFactor) * kx;
    distTarget *= this.compressFactor;

    this.distGoal += (distTarget - this.distGoal) * kx;

    // follow-distance spring (t90 0.6 s)
    this.dist = smoothDamp1(
      this.dist,
      this.distGoal,
      this.distVel,
      RIG.T90_DIST * T90_TO_SMOOTH,
      dt,
    );

    // --- desired position: behind (lagged in Remote), height from sim body ---
    // Follow yaw tracks facing tightly; Remote lets the dolphin turn in front of
    // the viewer. Orbit from mouse / right stick is added on top.
    if (!this.initialized) this.followYaw = s.yaw;
    const yawTau = style === 'remote' ? 0.85 : style === 'scenic' ? 0.22 : 0.12;
    const yawK = 1 - Math.exp(-dt / yawTau);
    this.followYaw += angleDelta(this.followYaw, s.yaw) * yawK;
    if (this.recenterT > 0) this.followYaw += angleDelta(this.followYaw, s.yaw) * Math.min(1, dt / 0.12);
    const chaseYaw = this.followYaw + this.orbitYaw + (this.skimLift > 0 ? BREACH_CAM.SKIM_YAW * Math.min(1, this.skimLift) : 0);
    const fx = Math.sin(chaseYaw);
    const fz = Math.cos(chaseYaw);
    const height = chaseHeight(bodyY, air, style) * this.compressFactor;
    this.lastHeight = height;
    const distXZ = this.dist * Math.cos(this.orbitPitch);
    const pitchLift = this.dist * Math.sin(this.orbitPitch);
    const desired = this.tmpDesired.set(
      d.x - fx * distXZ,
      bodyY + height + pitchLift,
      d.z - fz * distXZ,
    );
    // (opt-in) skipping: a steady eye above the water, not one that bobs through it with the dolphin
    if (this.skimLift > 0) desired.y += (this.wl + BREACH_CAM.SKIM_HEIGHT + pitchLift - desired.y) * Math.min(1, this.skimLift);
    // Positioning uses the sim body, not the swell-ridden presentation Y, so
    // waves pass through the lens. Aim still looks at the presented dolphin.

    // --- collision on the desired point (pool walls / region BVH
    // sphere-cast; dolly-in on block) ---
    const desiredLenPre = desired.distanceTo(d);
    const resolved = this.collision.resolve(d, desired);
    const obstructed = resolved.obstructed;
    desired.copy(resolved.pos);

    // --- cp05 TerrainCompressed engage/release (region only) ---
    // The ratio is always measured against the UNCOMPRESSED chase geometry
    // (a second probe cast while engaged), so the metric is stable across
    // the engage/release boundary and cannot self-release in a corridor.
    if (this.terrainCompression) {
      if (this.compressFactor > 0.999) {
        this.compressionRatio =
          desiredLenPre > 1e-4 ? desired.distanceTo(d) / desiredLenPre : 1;
      } else {
        const distU = this.dist / this.compressFactor;
        const probe = this.tmpV.set(
          d.x - fx * distU,
          bodyY + RIG.HEIGHT,
          d.z - fz * distU,
        );
        const probeLen = probe.distanceTo(d);
        const probeResolved = this.collision.resolve(d, probe);
        this.compressionRatio =
          probeLen > 1e-4 ? probeResolved.pos.distanceTo(d) / probeLen : 1;
      }
      if (!this.compressed) {
        if (this.compressionRatio < RIG.COMPRESS_RATIO) {
          this.compressT += dt;
          if (this.compressT > RIG.COMPRESS_SUSTAIN_S) {
            this.compressed = true;
            this.compressedCount++;
            this.releaseT = 0;
          }
        } else {
          this.compressT = 0;
        }
      } else if (this.compressionRatio > RIG.COMPRESS_RELEASE_RATIO) {
        this.releaseT += dt;
        if (this.releaseT > RIG.COMPRESS_RELEASE_S) {
          this.compressed = false;
          this.compressT = 0;
        }
      } else {
        this.releaseT = 0;
      }
    }

    // --- LOS timer (convex pool: constant-clear; consumed for real at cp05) ---
    this.losBlockedS = this.collision.losClear(this.camPos, d) ? 0 : this.losBlockedS + dt;

    if (!this.initialized) {
      this.camPos.copy(desired);
      this.prevDesired.copy(desired);
      this.aimPos.copy(d);
      this.initialized = true;
    }

    // --- emergency detection: distance error > 3× target, or LOS > 0.3 s ---
    if (this.snapGraceS > 0) {
      this.snapGraceS = Math.max(0, this.snapGraceS - dt);
      this.emergency = false;
      this.losBlockedS = 0;
    }
    const followDist = this.camPos.distanceTo(d);
    const targetDist = Math.hypot(this.dist, height);
    if (
      !this.emergency &&
      (this.losBlockedS > RIG.EMERGENCY_LOS_S ||
        followDist > RIG.EMERGENCY_DIST_FACTOR * targetDist)
    ) {
      this.emergency = true;
      this.emergencyCount++;
    } else if (this.emergency && followDist < 1.3 * targetDist) {
      this.emergency = false;
    }

    // --- asymmetric position damping ---
    // receding = the desired point is pulling away from the camera along the
    // error direction, or the camera sits far off the behind-facing azimuth
    // (a hard turn IS the dolphin pulling away) → catch-up; else settle.
    const err = this.tmpErr.copy(desired).sub(this.camPos);
    const errLen = err.length();
    const desiredVel = this.tmpV.copy(desired).sub(this.prevDesired).divideScalar(dt);
    this.prevDesired.copy(desired);
    const recede = errLen > 1e-4 ? desiredVel.dot(err) / errLen : 0;
    const camAz = Math.atan2(this.camPos.x - d.x, this.camPos.z - d.z);
    const behindAz = Math.atan2(-fx, -fz);
    this.azimuthErrorRad = Math.abs(angleDelta(camAz, behindAz));
    const catchAz = style === 'remote' ? 1.35 : 0.4;
    const settleT90 = style === 'remote' ? 0.72 : RIG.T90_SETTLE;
    const catchT90 = style === 'remote' ? 0.42 : RIG.T90_CATCH;
    let posT90: number =
      recede > 0.15 || this.azimuthErrorRad > catchAz ? catchT90 : settleT90;
    if (obstructed) posT90 = Math.min(posT90, RIG.T90_OBSTRUCT);
    if (this.recenterT > 0) posT90 = Math.min(posT90, RIG.T90_CATCH);
    if (this.emergency) posT90 = RIG.T90_EMERGENCY;
    // cross-fade the damping parameter itself (no jerk on state edges)
    const targetSmooth = posT90 * T90_TO_SMOOTH;
    this.posSmooth += (targetSmooth - this.posSmooth) * kx;

    // --- position spring + continuity cap ---
    const before = this.tmpV.copy(this.camPos);
    smoothDampV3(this.camPos, desired, this.camVel, this.posSmooth, dt);
    const step = this.camPos.distanceTo(before);
    const maxStep = RIG.MAX_CAM_SPEED * dt;
    if (step > maxStep) {
      this.camPos.sub(before).multiplyScalar(maxStep / step).add(before);
      this.camVel.multiplyScalar(maxStep / step);
    }

    // --- wall guarantee (solid geometry only; the sea surface is not a wall) ---
    this.collision.clampPoint(this.camPos);
    // eye / waterline crossings: a metric for the waterline tests, never a clamp
    const eyeRel = this.camPos.y - this.wl;
    if (this.prevEyeRel !== null && Math.sign(eyeRel) !== Math.sign(this.prevEyeRel)) this.crossings++;
    this.prevEyeRel = eyeRel;

    // --- aim: look-ahead along smoothed velocity (facing during recenter) ---
    const vs = this.velSmooth.length();
    const lead = RIG.LOOK_AHEAD * MathUtils.clamp(vs / RIG.FAST_SPEED, 0, 1);
    const aimTarget = this.tmpAimTarget.copy(d);
    if (this.recenterT > 0) {
      aimTarget.x += fx * lead;
      aimTarget.z += fz * lead;
    } else if (vs > 1e-3) {
      aimTarget.addScaledVector(this.velSmooth, lead / vs);
    }
    const aimT90 = this.emergency ? RIG.T90_EMERGENCY : RIG.T90_AIM;
    smoothDampV3(this.aimPos, aimTarget, this.aimVel, aimT90 * T90_TO_SMOOTH, dt);

    // --- apply ---
    this.camera.position.copy(this.camPos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.aimPos);
    this.rollRad = this.levelInAir && air ? 0 : -s.roll * RIG.ROLL_COUPLE;
    this.camera.rotateZ(this.rollRad);

    // aim error: camera forward vs live desired aim direction
    const fwd = this.tmpV.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const toAim = aimTarget.sub(this.camPos).normalize(); // aimTarget is a temp — consumed here
    this.aimErrorRad = Math.acos(MathUtils.clamp(fwd.dot(toAim), -1, 1));

    // --- state reporting (priority order; TerrainCompressed live at cp05) ---
    const next: CameraStateName = this.emergency
      ? 'EmergencyRecenter'
      : this.surfaceT > 0
        ? 'SurfaceTransition'
        : air
          ? 'Airborne'
          : this.reentryT > 0
            ? 'ReEntryRecovery'
            : this.compressed
              ? 'TerrainCompressed'
              : obstructed
                ? 'Obstructed'
                : speed < RIG.HOVER_SPEED
                  ? 'SlowHover'
                  : speed > RIG.FAST_SPEED
                    ? 'FastTravel'
                    : 'NormalFollow';
    if (next !== this.state) {
      this.state = next;
      this.stateTime = 0;
    } else {
      this.stateTime += dt;
    }

    // --- prompt 01 (2026-12-25): the ending lift is laid over the chase pose (which is not written)
    if (this.ending) { this.applyEndingLift(dt); this.endingFresh = true; }

    // --- prompt 01: the breach shot takes the lens while it runs (the chase rig above keeps going)
    if (this.shot) this.updateShot(s, dt);
  }

  // ------------------------------------------------------------------ the breach shot (opt-in)

  /** the camera's own measured water height (App.cameraWaterHeight), handed in every frame while a shot may run */
  setShotWater(y: number): void {
    this.shotWater = Number.isFinite(y) ? y : null;
  }

  /**
   * Cut to a still camera low on the water beside the leap that is about to happen. False (and
   * the chase view stays) when the leap is too small to be worth it or no clear place can be found.
   */
  beginBreachShot(p: BreachShotPlan): boolean {
    const B = BREACH_CAM;
    const apex = (p.vy * p.vy) / (2 * B.GRAVITY) - 0.4;
    if (apex < B.MIN_APEX_M) { this.shotEnded = 'refused'; return false; }
    const hx = Math.sin(p.yaw), hz = Math.cos(p.yaw);
    // where it will leave the water (the climb carries it forward a little) and where it will land
    const climb = Math.max(0.6, p.depthM / Math.tan(p.angle) + 0.5);
    const airS = ((2 * p.vy) / B.GRAVITY) * B.HANG_STRETCH;
    const len = (p.vy / Math.tan(p.angle)) * airS;
    const ex = p.x + hx * climb, ez = p.z + hz * climb;
    const lx = ex + hx * len, lz = ez + hz * len;
    const mx = ex + (lx - ex) * B.AIM_ALONG, mz = ez + (lz - ez) * B.AIM_ALONG;
    const dist = MathUtils.clamp(Math.max(apex * B.DIST_PER_M + B.DIST_HEIGHT_PAD, len * B.DIST_PER_LEN + B.DIST_LEN_PAD), B.DIST_MIN, B.DIST_MAX);
    // to one side, square to the leap; prefer the side that looks toward the island
    const rx = hz, rz = -hx; // right of heading
    let first = 1;
    if (p.toward) {
      const tx = p.toward.x - mx, tz = p.toward.z - mz;
      // looking from the right side means looking toward −right: choose the side whose view points at the island
      first = -(rx * tx + rz * tz) >= 0 ? 1 : -1;
    }
    const wy = this.shotWater ?? this.wl;
    const target = this.tmpV.set(mx, wy + 0.5, mz);
    let chosen: { x: number; z: number; flank: number; d: number } | null = null;
    for (const side of [first, -first]) {
      const cand = this.tmpDesired.set(mx + rx * side * dist, wy + B.EYE_ABOVE, mz + rz * side * dist);
      const res = this.collision.resolve(target, cand);
      const d = Math.hypot(res.pos.x - mx, res.pos.z - mz);
      if (d >= B.DIST_MIN * 0.8 && (!chosen || d > chosen.d + 0.5)) chosen = { x: res.pos.x, z: res.pos.z, flank: side, d };
      if (chosen && chosen.flank === first && d >= dist * 0.95) break;
    }
    if (!chosen) { this.shotEnded = 'refused'; return false; }
    this.shot = {
      eye: new Vector3(chosen.x, wy + B.EYE_ABOVE, chosen.z),
      aim: new Vector3(mx, wy + B.AIM_UNDER, mz),
      aimGoal: new Vector3(mx, wy + B.AIM_UNDER, mz),
      flank: chosen.flank, dist: chosen.d, t: 0,
      exit: new Vector3(ex, 0, ez), land: new Vector3(lx, 0, lz),
      ending: -1, lostS: 0, fovBefore: this.camera.fov, waterY: wy, airborne: false,
    };
    this.shotCount++;
    this.shotEnded = '';
    return true;
  }

  /** the dolphin is back in the water: hold a moment (the splash), then give the view back */
  endBreachShot(holdS: number = BREACH_CAM.HOLD_S): void {
    if (this.shot && this.shot.ending < 0) this.shot.ending = holdS;
  }

  cancelBreachShot(why = 'cancel'): void {
    if (!this.shot) return;
    this.camera.fov = this.shot.fovBefore;
    this.camera.updateProjectionMatrix();
    this.shot = null;
    this.shotEnded = why;
  }

  breachShot(): BreachShotState {
    const sh = this.shot;
    return {
      active: !!sh, t: sh ? sh.t : 0, side: sh ? sh.flank : 0, dist: sh ? sh.dist : 0,
      eye: sh ? { x: sh.eye.x, y: sh.eye.y, z: sh.eye.z } : { x: 0, y: 0, z: 0 },
      offAxisDeg: this.shotOffAxis, ended: this.shotEnded, shots: this.shotCount,
    };
  }

  private updateShot(s: SimState, dt: number): void {
    const sh = this.shot!, B = BREACH_CAM;
    sh.t += dt;
    const air = s.phase === 'air';
    // the lens floats: it follows the water it is measured to be in, slowly
    if (this.shotWater !== null) sh.waterY += (this.shotWater - sh.waterY) * (sh.t <= B.EYE_SNAP_S ? 1 : 1 - Math.exp(-dt / B.EYE_TAU));
    sh.eye.y = sh.waterY + B.EYE_ABOVE;
    if (air && !sh.airborne) {
      // it has left the water: the real arc is known now, so centre the frame on it
      sh.airborne = true;
      const tAir = ((2 * Math.max(0, s.vy)) / B.GRAVITY) * B.HANG_STRETCH;
      sh.exit.set(s.x, 0, s.z);
      sh.land.set(s.x + s.vx * tAir, 0, s.z + s.vz * tAir);
    }
    // aim: fixed along the leap (so the dolphin crosses the frame), rising with it by a share of its height
    const ax = sh.exit.x + (sh.land.x - sh.exit.x) * B.AIM_ALONG;
    const az = sh.exit.z + (sh.land.z - sh.exit.z) * B.AIM_ALONG;
    const rel = s.y - sh.waterY;
    sh.aimGoal.set(ax, sh.waterY + Math.max(B.AIM_UNDER, rel * B.AIM_RISE), az);
    const k = 1 - Math.exp(-dt / B.AIM_TAU);
    sh.aim.x += (sh.aimGoal.x - sh.aim.x) * k;
    sh.aim.y += (sh.aimGoal.y - sh.aim.y) * k;
    sh.aim.z += (sh.aimGoal.z - sh.aim.z) * k;

    this.camera.position.copy(sh.eye);
    this.camera.up.set(0, 1, 0);
    if (this.camera.fov !== B.FOV) { this.camera.fov = B.FOV; this.camera.updateProjectionMatrix(); }
    this.camera.lookAt(sh.aim); // level horizon: no roll is ever applied

    // is the dolphin in the frame?
    const fwd = this.tmpV.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const to = this.tmpErr.set(s.x - sh.eye.x, s.y - sh.eye.y, s.z - sh.eye.z).normalize();
    this.shotOffAxis = (Math.acos(MathUtils.clamp(fwd.dot(to), -1, 1)) * 180) / Math.PI;
    // (only once it is in the air: during the climb it is under the frame on purpose. From an 11 m
    // dive it was "lost" before it surfaced and the leap was seen from behind: looked at 2026-12-08)
    sh.lostS = sh.airborne && this.shotOffAxis > B.LOST_DEG ? sh.lostS + dt : 0;

    if (sh.ending >= 0) {
      sh.ending -= dt;
      if (sh.ending <= 0) this.cancelBreachShot('entry');
    } else if (sh.lostS > B.LOST_S) this.cancelBreachShot('lost');
    else if (sh.t > B.MAX_S) this.cancelBreachShot('timeout');
  }

  // ------------------------------------------------------------------ the ending lift (opt-in)

  /**
   * An outing is ending: raise the eye above the water behind the dolphin and look along the view.
   * False (and the chase view stays) while a breach shot has the lens, in the air, or with the
   * dolphin too deep for the surface to be its place.
   */
  beginEndingLift(p: EndingLiftPlan): boolean {
    // (one already up: it stays up, and is given the view to face if it had none. The eye may have
    // risen on the way in, still following the dolphin; the view is turned to when the outing ends)
    if (this.ending) {
      const e = this.ending;
      e.up = true;
      if (p.face !== null && e.face === null) this.setEndingView(p);
      return true;
    }
    if (this.shot) { this.endingEnded = 'refused:shot'; return false; }
    if (this.endAir) { this.endingEnded = 'refused:air'; return false; }
    if (this.wl - this.lastBodyY > ENDING_CAM.MAX_DEPTH) { this.endingEnded = 'refused:deep'; return false; }
    this.ending = {
      u: 0, up: true, t: 0, gentle: !!p.gentle, waterY: this.shotWater ?? this.wl,
      face: null, useFace: false, faceU: 1,
      eye0: ENDING_CAM.EYE_ABOVE, eye1: ENDING_CAM.EYE_ABOVE, up0: ENDING_CAM.UP_DEG, up1: ENDING_CAM.UP_DEG,
      eye: new Vector3().copy(this.camPos), aim: new Vector3().copy(this.aimPos), turned: 0,
    };
    if (p.face !== null) this.setEndingView(p);
    this.endingCount++;
    this.endingEnded = '';
    return true;
  }

  /** The view to face: turned to only if it is no further round than MAX_TURN from where the eye is (decided once).
   *  Its own eye height and tilt are gone to over the same time as the turn, from whatever they are now. */
  private setEndingView(p: EndingLiftPlan): void {
    const e = this.ending!, E = ENDING_CAM;
    const azC = Math.atan2(this.camPos.x - this.endDolphin.x, this.camPos.z - this.endDolphin.z);
    const s = smoother(e.faceU);
    e.eye0 += (e.eye1 - e.eye0) * s; e.up0 += (e.up1 - e.up0) * s;
    e.eye1 = typeof p.eyeM === 'number' && Number.isFinite(p.eyeM) ? MathUtils.clamp(p.eyeM, E.EYE_MIN, E.EYE_MAX) : E.EYE_ABOVE;
    e.up1 = typeof p.upDeg === 'number' && Number.isFinite(p.upDeg) ? MathUtils.clamp(p.upDeg, E.UP_MIN, E.UP_MAX) : E.UP_DEG;
    e.face = p.face;
    e.useFace = p.face !== null && !e.gentle && Math.abs(angleDelta(azC, p.face + Math.PI)) <= E.MAX_TURN;
    e.faceU = 0;
  }

  /** seconds until a lift that is up has finished rising and going to its view (0: it is settled, or there is none).
   *  A turn of under three degrees, a tilt of under three and a third of a metre of height are not waited for: the
   *  view is as good as there already */
  endingSettleS(): number {
    const e = this.ending;
    if (!e || !e.up) return 0;
    const rise = e.gentle ? ENDING_CAM.RISE_S * 1.5 : ENDING_CAM.RISE_S;
    let viewS = 0;
    if (e.faceU < 1) {
      const left = 1 - smoother(e.faceU);
      let turn = 0;
      if (e.useFace && e.face !== null) {
        const azC = Math.atan2(this.camPos.x - this.endDolphin.x, this.camPos.z - this.endDolphin.z);
        turn = Math.abs(angleDelta(azC, e.face + Math.PI));
      }
      if (turn * left > 0.05 || Math.abs(e.up1 - e.up0) * left > 3 || Math.abs(e.eye1 - e.eye0) * left > 0.33) viewS = (1 - e.faceU) * ENDING_CAM.RISE_S;
    }
    return Math.max((1 - e.u) * rise, viewS);
  }

  /** the beat is over: back down to the chase pose (which has been kept running), then gone */
  endEndingLift(): void {
    if (this.ending) this.ending.up = false;
  }

  /** at once, with no way back down (the dolphin is no longer the player, a leap has begun) */
  cancelEndingLift(why = 'cancel'): void {
    if (!this.ending) return;
    this.ending = null;
    this.endingEnded = why;
  }

  endingLift(): EndingLiftState {
    const e = this.ending;
    const w = e ? smoother(e.u) : 0;
    return {
      active: !!e, w, up: !!e && e.up, t: e ? e.t : 0,
      eye: e ? { x: e.eye.x, y: e.eye.y, z: e.eye.z } : { x: 0, y: 0, z: 0 },
      aboveWaterM: e ? e.eye.y - e.waterY : 0,
      face: e ? e.face : null, turnedDeg: e ? (e.turned * 180) / Math.PI : 0,
      eyeM: e ? e.eye1 : ENDING_CAM.EYE_ABOVE, upDeg: e ? e.up1 : ENDING_CAM.UP_DEG,
      ended: this.endingEnded, lifts: this.endingCount,
    };
  }

  /**
   * For whoever holds the bay: while a card stops the dolphin the host does not update the rig, and
   * the lift still has to rise and hold over the held scene. Call once a frame, after the dolphin's
   * own update; when the rig was updated this frame it has already been applied and this does nothing.
   */
  stepEndingLift(dt: number): void {
    if (this.endingFresh) { this.endingFresh = false; return; }
    if (this.ending && !this.shot && dt > 0) this.applyEndingLift(dt);
  }

  private applyEndingLift(dt: number): void {
    const e = this.ending!, E = ENDING_CAM;
    e.t += dt;
    const rise = e.gentle ? E.RISE_S * 1.5 : E.RISE_S;
    e.u = e.up ? Math.min(1, e.u + dt / rise) : Math.max(0, e.u - dt / E.FALL_S);
    if (!e.up && e.u <= 0) { this.ending = null; this.endingEnded = 'done'; return; }
    const w = smoother(e.u);
    // the water under the eye, followed slowly
    const wy = this.shotWater ?? this.wl;
    e.waterY += (wy - e.waterY) * (1 - Math.exp(-dt / E.EYE_TAU));
    const d = this.endDolphin, c = this.camPos;
    // round the dolphin from where the chase eye is to straight behind it along the view
    const azC = Math.atan2(c.x - d.x, c.z - d.z);
    if (e.up) e.faceU = Math.min(1, e.faceU + dt / E.RISE_S);
    const v = smoother(e.faceU);
    e.turned = e.useFace && e.face !== null ? angleDelta(azC, e.face + Math.PI) * v * w : 0;
    const az = azC + e.turned;
    const rC = Math.hypot(c.x - d.x, c.z - d.z);
    const r = rC + (Math.max(rC, E.DIST) - rC) * w;
    const eyeY = Math.max(e.waterY + e.eye0 + (e.eye1 - e.eye0) * v, wy + E.MIN_CLEAR);
    const eye = this.tmpDesired.set(d.x + Math.sin(az) * r, c.y + (eyeY - c.y) * w, d.z + Math.cos(az) * r);
    // never through the land, a pier or stone: drawn in toward the dolphin as the chase eye is
    const from = this.tmpV.set(d.x, Math.max(d.y, e.waterY + 0.3), d.z);
    const res = this.collision.resolve(from, eye);
    e.eye.copy(res.pos);
    // the aim: from the chase aim to a look beyond the dolphin along the view, tilted as the view asks
    const a = this.aimPos;
    const up = ((e.up0 + (e.up1 - e.up0) * v) * Math.PI) / 180;
    const lx = d.x - Math.sin(az) * E.AIM_AHEAD, lz = d.z - Math.cos(az) * E.AIM_AHEAD, ly = eyeY + Math.tan(up) * (r + E.AIM_AHEAD);
    e.aim.set(a.x + (lx - a.x) * w, a.y + (ly - a.y) * w, a.z + (lz - a.z) * w);
    this.camera.position.copy(e.eye);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(e.aim);
    this.camera.rotateZ(this.rollRad * (1 - w)); // the horizon comes level as the eye comes up
  }

  evalState(dolphin?: { x: number; y: number; z: number }): CameraEvalState {
    const followDistM = dolphin
      ? this.camPos.distanceTo(this.tmpV.set(dolphin.x, dolphin.y, dolphin.z))
      : 0;
    return {
      state: this.state,
      stateTimeS: this.stateTime,
      x: this.camPos.x,
      y: this.camPos.y,
      z: this.camPos.z,
      fov: this.camera.fov,
      followDistM,
      desiredDistM: this.dist,
      aimErrorRad: this.aimErrorRad,
      azimuthErrorRad: this.azimuthErrorRad,
      rollRad: this.rollRad,
      recenterActiveS: this.recenterT,
      surfaceCrossings: this.crossings,
      eyeAboveWaterM: this.camPos.y - this.wl,
      eyeAboveMeanM: this.camPos.y,
      style: this.style,
      chaseHeightM: this.lastHeight,
      bodyY: this.lastBodyY,
      orbitYawRad: this.orbitYaw,
      orbitPitchRad: this.orbitPitch,
      losBlockedS: this.losBlockedS,
      emergencyCount: this.emergencyCount,
      updateUsAvg: this.updateUsAvg,
      compressionRatio: this.compressionRatio,
      compressFactor: this.compressFactor,
      terrainCompressedCount: this.compressedCount,
      bvhClearanceM:
        (this.collision as { lastClearanceM?: number }).lastClearanceM ?? Infinity,
    };
  }
}

/** 0..1 eased at both ends (zero slope and zero curvature at 0 and 1) */
function smoother(u: number): number {
  const x = u < 0 ? 0 : u > 1 ? 1 : u;
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** shortest signed angular difference a→b in radians */
function angleDelta(a: number, b: number): number {
  let x = (b - a) % (2 * Math.PI);
  if (x > Math.PI) x -= 2 * Math.PI;
  if (x < -Math.PI) x += 2 * Math.PI;
  return x;
}

/** wrap to (−π, π] so the orbit always returns the short way */
function wrapAngle(a: number): number {
  let x = a % (2 * Math.PI);
  if (x > Math.PI) x -= 2 * Math.PI;
  if (x <= -Math.PI) x += 2 * Math.PI;
  return x;
}
