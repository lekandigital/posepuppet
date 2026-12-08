// Every number of the verb, named, in one place (prompt 01 The Verb). Prompt 11 retunes these
// against real recordings: change them here, nowhere else. Three more tables hold the numbers that
// have to live beside the code they drive, and each is reached from here:
//
//   LEGS      the legs detector's thresholds (packages/body-input/src/legs.ts defaultLegs()); the
//             overrides below are merged on top of it through the body profile
//   VERB_SIM  the launch, the air, the entry and the skip (src/dolphin/sim.ts)
//   BREACH_CAM the breach camera (src/dolphin/cameraRig.ts)
//
// Depths are fractions of the player's own calibrated squat, rates multiples of their own standing
// speed, kick quality a fraction of their own kick: nothing here is in absolute body units.
// No imports: this file is pure data and is read by the unit tests.

export type AssistMode = 'full' | 'standard' | 'expert';
export type Framing = 'full' | 'waist' | 'seated';

export const VERB = {
  // ------------------------------------------------------------------ the surge (rhythm)
  /** S runs 0..3; a tier is reached at 1 (ripple), 2 (swell), 3 (surge) */
  SURGE_MAX: 3,
  /** gain per kick × its quality, below tier 1, between 1 and 2, between 2 and 3 */
  GAIN: [0.18, 0.13, 0.10],
  /** a kick below this quality is a weak kick: it adds its little and does not keep the rhythm alive */
  WEAK_Q: 0.3,
  /** when the rhythm stops S holds this long, then falls this much a second */
  HOLD_S: 1.5,
  DECAY_PER_S: 0.5,
  /** a tier is lost only when S has fallen this far below it (no flicker at the boundary) */
  TIER_HYST: 0.12,
  /** cruising speed by tier, m/s (the swim simulation's own cruise and burst limits are 5 and 9) */
  CRUISE: [5, 6.5, 8, 9],
  /** what a leap costs: tiers' worth of S on a clean entry; a flat one takes it all */
  SPEND_CLEAN: 1,

  // ------------------------------------------------------------------ the dive and the coil
  /** the squat-begins cue: depth past CUE_DEPTH, or past CUE_EARLY_DEPTH while sinking at CUE_EARLY_RATE */
  CUE_DEPTH: 0.14,
  CUE_EARLY_DEPTH: 0.08,
  CUE_EARLY_RATE: 0.22,
  /** the cue and the dive thresholds are never closer than this multiple of how far the player's own
   *  kick moves the squat measure (a body-wave kick is a small fold; knee-dip kicks are small squats),
   *  and a hop is never shallower than HOP_CLEAR times it */
  KICK_CLEAR: 1.6,
  HOP_CLEAR: 1.35,
  /** a squat past this pitches the dolphin down and sinks it; the sink is full at DIVE_FULL */
  DIVE_DEPTH: 0.35,
  DIVE_FULL: 0.7,
  /** the coil fills 0 → 1 in this long at full depth, at COIL_SLOW of that speed at the dive threshold */
  COIL_S: 1.2,
  COIL_SLOW: 0.55,
  /** a squat at COIL_FULL_DEPTH or deeper can fill the coil; at the dive threshold it stops at COIL_CAP_SHALLOW */
  COIL_FULL_DEPTH: 0.7,
  COIL_CAP_SHALLOW: 0.5,
  /** the coil is remembered this long after the squat ends (the burst arrives as the player stands) */
  COIL_KEEP_S: 0.6,
  /** below this much water under the dolphin the cue says the water is too shallow */
  SHALLOW_M: 4,

  // ------------------------------------------------------------------ the burst and the launch
  /** vertical speed leaving the water at the top tier with a full coil and a stand at the player's own speed.
   *  9.0 m/s under the simulation's gravity (7.5) is 5.0 m above the water */
  V_MAX: 9.0,
  /** share of V_MAX by tier 0..3. Heights go with the square: about 0.8, 2.0, 3.5 and 5.0 m */
  TIER_FACTOR: [0.47, 0.67, 0.85, 1.0],
  /** both arms thrown up at the burst add this much */
  REACH_BONUS: 0.1,
  REACH_ON: 0.5,
  /** the arms may arrive this long after the burst (they go up through the stand; 0.35 s missed a
   *  synthetic body's arms every time) */
  REACH_WINDOW_S: 0.6,
  /** leaving the water on a rising swell adds up to this much speed, which is about a tenth more height (mastery; never taught) */
  SWELL_BONUS: 0.05,
  SWELL_RISE_MPS: 0.45,

  // ------------------------------------------------------------------ the air and the entry
  /** form is whole when the player is no deeper than FORM_DEPTH and leaning less than FORM_LEAN */
  FORM_DEPTH: 0.25,
  FORM_LEAN: 0.5,
  /** a lean past this spins the dolphin in the air */
  SPIN_LEAN: 0.6,
  /** a leap lower than this is not scored and does not make or break a chain */
  LEAP_MIN_M: 0.3,

  // ------------------------------------------------------------------ chains and flow
  /** a breach begun within this long of a clean entry continues the chain */
  CHAIN_WINDOW_S: 8,
  /** air scored in a chain is multiplied by 1 + FLOW_STEP per link after the first */
  FLOW_STEP: 0.25,
  /** a spin multiplies the air score by 1 + SPIN_STEP */
  SPIN_STEP: 0.1,
  /** a chain of this many is a run */
  RUN: 3,
  /** a clean leap lower than this is not a link: it neither extends the chain nor ends it (the window
   *  runs on). Without it a chain could be kept alive with 0.7 m hops, by anyone (measured offline
   *  2026-12-08: a chain of eight, the last three 0.74 m). 1.2 m is a ripple leap stood up smartly */
  CHAIN_MIN_M: 1.2,

  // ------------------------------------------------------------------ porpoising
  /** skips need this tier or better, and the dolphin near the surface */
  HOP_MIN_TIER: 1,
  /** each clean skip adds this much speed (the simulation caps the total above cruise) */
  HOP_BOOST: 0.7,
  /** skips closer together than this continue the run of skips */
  HOP_RUN_S: 2.2,

  // ------------------------------------------------------------------ signals
  /** a body signal older than this is not acted on (the dolphin glides) */
  STALE_MS: 350,
} as const;

/** What an assist level changes. Assists never hide the top tier. */
export const ASSIST: Record<AssistMode, {
  /** flat entries are forgiven unless the player is leaning hard */
  softEntry: boolean;
  chainWindowS: number;
  holdS: number;
  /** multiplies the speed at which the coil fills */
  coilRate: number;
  /** widens the kick's steadiness and cadence windows (multiplies steadyWithin and bandWithin) */
  kickWindow: number;
  /** a standing player's dolphin floats back to cruising depth */
  float: boolean;
}> = {
  full: { softEntry: true, chainWindowS: 10, holdS: 2.2, coilRate: 1.25, kickWindow: 1.5, float: true },
  standard: { softEntry: false, chainWindowS: VERB.CHAIN_WINDOW_S, holdS: VERB.HOLD_S, coilRate: 1, kickWindow: 1, float: true },
  expert: { softEntry: false, chainWindowS: 6.5, holdS: 1.2, coilRate: 1, kickWindow: 0.8, float: false },
};

/** Finding the framing: signals (about 30 a second) voted on after upright is captured; then how many
 *  in a row must disagree before it changes mid-play (sitting down is believed sooner than a change
 *  in what the camera can see, which a deep squat can cause for a moment). */
export const FRAMING_WATCH = { votes: 24, seatedSwitch: 30, viewSwitch: 90 } as const;

/** How each framing is read (the legs detector's source and release). */
export const FRAMING: Record<Framing, { source: 'legs' | 'crouch' | 'fold'; release: 'stand' | 'reach' | 'either' }> = {
  full: { source: 'legs', release: 'stand' },
  waist: { source: 'fold', release: 'either' },
  seated: { source: 'fold', release: 'either' },
};

/** Overrides of the legs detector's own defaults (empty: its defaults are the tuned values). */
export const LEGS: Record<string, unknown> = {};

/** The sea trial: what is asked, for how long, and the floors a calibration can never go below. */
export const TRIAL = {
  /** seconds: each lean, the swim, each squat's hold, the wait for a move before the step is skipped */
  LEAN_S: 3.2,
  SWIM_S: 13,
  SQUAT_HOLD_S: 1.3,
  STEP_TIMEOUT_S: 9,
  ARMS_S: 4,
  /** kicks needed before the swim step can end early */
  MIN_KICKS: 8,
  /** a calibration is never smaller than this (a tiny "calibrated" range would make everything easy) */
  FLOOR: {
    full: { squat: 0.3, stand: 1.2 },
    waist: { squat: 0.3, stand: 0.45 },
    seated: { squat: 0.25, stand: 0.4 },
    kickDepth: 0.4, cadenceMin: 0.7, cadenceMax: 2.0, lean: 0.45, reach: 0.5, raise: 1.2,
  },
  /** in raw mode (the trial's measuring squat) the legs block carries the rate in units of this many
   *  raw units a second, so a fast stand does not hit the signal's limit of 4 */
  RAW_RATE_UNIT: 2,
  /** until the swim step has measured the player's own kick there is nothing to judge a kick against:
   *  every counted kick is worth at least this. (Judged against the generic body, a newcomer's 13 s
   *  of kicking earned no tier and their first breach was 0.45 m: measured offline 2026-12-08) */
  KICK_FLOOR_Q: 0.75,
  /** a lean at least this big was a lean (a smaller one keeps the starting range; a real but small
   *  one is taken, at the floor if need be) */
  LEAN_SEEN: 0.25,
  /** the calibrated squat is this share of the deepest reached (a comfortable squat, not the limit) */
  SQUAT_SHARE: 0.95,
  /** re-estimation from play: step per sample, the percentile aimed for, the most one outing may move a value */
  ADAPT: { step: 0.025, percentile: 0.8, at: 0.95, maxMove: 0.12 },
} as const;
