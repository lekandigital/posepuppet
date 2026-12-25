// The swim model, ported from apps/dolphin (Implementation Master §3.2–3.3):
// a pure, fixed-timestep, RNG-free state machine — every run over the same
// intent sequence is byte-identical (the replay spec asserts it).
// Impulse-and-glide propulsion (each kick banks a surge applied with a
// short attack; drag is PROPORTIONAL to speed so every cadence settles at
// its own speed and stillness is a long glide), pitch dive/surface with
// auto-level, banked turns, soft containment against the injected
// WorldSampler (walls are water that pushes back, not geometry), and the
// breach: speed + sustained pitch-up near the surface goes ballistic.
//
// Checkpoint-01 changes from the dolphin original (Master §7.3–§7.4):
//  - WorldSampler seam replaces the SF-Bay boundary import (WORLD_SCALE,
//    toGame/toBoundary, DEPTH_* deleted).
//  - Governed speed family: cruise 5 / burst 9 m/s.
//  - Velocity chases facing (VEL_FOLLOW_TAU) — arcs and visible slip.
//  - Speed-shaped turn authority (TURN_AUTHORITY_LOW/CRUISE) replaces
//    TURN_COUPLE × speedFactor: agile slow, wide fast.
//  - Auto-bank toward BANK_AUTO_MAX merged with manual roll (Track E).
//  - Near-vertical pitch authority (PITCH_MAX 85°).
//  - Keyboard brake (X): cruise→~0 in 0.6 s, exits to hover.
//
// CP10 controls pass (Tidewater host) — propulsion law changes, all deterministic:
//  - hold-to-swim is a smooth thrust toward a held TARGET speed (analog on a
//    trigger: SWIM_MIN_FRAC..1 × cruise) that fades out over SWIM_TAPER, so
//    arrival at cruise is a curve; the per-press tail stroke stays an impulse.
//  - the sustained caps (cruise 5 / burst 9) govern THRUST; speed found above a
//    cap (charge released, breach re-entry, a tap-lunge) bleeds back with
//    OVERSPEED_TAU instead of stepping down 9→5 in one 8 ms step.
//  - a tail-stroke tap may lunge TAP_OVERSHOOT above the cap, never further.
//  - BRAKE_TAU 0.15 → 0.35 s (cruise → hover in ~0.8 s instead of 0.33 s).

//
// Prompt 01 The Verb (Tidewater game, 2026-12-06) — OPT-IN additions, in the manner of the kick
// model: setVerb(). Until it is called nothing below runs, `step()` takes exactly the path it took,
// and the replay digest is unchanged (test/arcade/verb/sim.ts asserts it). With it on:
//  - launch(): on a burst the dolphin turns upward and climbs to the surface fast enough to break
//    it about a second after the player stood, leaving the water with a set vertical speed;
//  - hop(): a low skip out of the water that keeps and adds speed (porpoising). The phase stays
//    'swim' through it (the host throws a breach-sized splash on every change to 'air', which hid
//    the dolphin in its own spray once a second: looked at 2026-12-08);
//  - a squat's sink eases out by DIVE_MAX_M: a held squat parks the dolphin about six metres down
//    instead of taking it to the sea bed (11 m in open water, which cost the leap its camera);
//  - in the air: a breath of slow time at the top of a high leap, a spin about the long axis from
//    a lean, and a nose that follows the arc only as far as the player's form allows, so an entry
//    is clean or flat;
//  - the cruising speed rises with the surge tier; a dolphin left deep by a standing player floats
//    back up toward cruising depth.
// Every constant is in VERB_SIM. All of it is deterministic: no clock, no randomness.

//
// Tidewater 19, underwater exploration (2026-12-20) — OPT-IN additions: setDeep(). Until it is called
// nothing below runs and `step()` takes exactly the path it took (the digest in
// test/arcade/verb/sim.ts and the page's default replay still hold). With it on:
//  - the ground is asked for at the body's own depth: the seabed and reef are a floor (DeepWorld.groundAt)
//    and the ruins are solid volumes with sides and undersides (DeepWorld.solid), met by the visible
//    body (DEEP_SIM.BODY: five spheres, nose to flukes), not by one point;
//  - a body that has been steered down below the squat's own depth stays down: no float back to the
//    surface there, and Full Assist's depth share gives way to a clearance over the bed;
//  - near the bed the nose comes level as the water runs out, so a held dive ends in a skim along the
//    sand instead of a dolphin standing on its nose in it.
// Every constant is in DEEP_SIM. Deterministic: no clock, no randomness.

import type { WorldSampler } from './worldSampler';

export type AssistMode = 'full' | 'standard' | 'expert';
export type Phase = 'swim' | 'air';

export interface SwimIntent {
  /** -1..1, + = dive (nose down) */
  pitch: number;
  /** -1..1, + = roll/turn toward the user's right */
  roll: number;
  /** kick impulses completed since the previous step (count delta) */
  kicks: number;
  /** 0..1 amplitude of the last kick */
  kickAmp: number;
  /** current kick rate, Hz (drives the body undulation visual) */
  kickRate: number;
  burst: boolean;
  /** active brake (keyboard X): strong decel toward hover */
  brake: boolean;
  /**
   * 0..1 analog swim hold (Ecco-inspired). Holding thrusts toward a held target
   * speed (SWIM_MIN_FRAC..1 × cruise) and counters glide drag; 0 is a pure glide.
   * Optional so older scripts that only set kicks / burst keep their shape.
   */
  swim?: number;
  /** -1..1, + = descend (crouch), − = ascend (stretch tall) */
  depthTrim: number;
  /** tracking lost — glide straight, level out, never snap */
  autopilot: boolean;
}

export const NEUTRAL_INTENT: SwimIntent = {
  pitch: 0, roll: 0, kicks: 0, kickAmp: 0, kickRate: 0,
  burst: false, brake: false, swim: 0, depthTrim: 0, autopilot: false,
};

/** All feel constants in one table (the Gate-approval unit) — Master §7.4. */
export const SIM = {
  DT: 1 / 120,
  // propulsion — governed 5/9 family
  KICK_IMPULSE: 1.3,        // m/s banked per kick at amp 1 [DERIVED 5/16 × 4.2]
  KICK_AMP_FLOOR: 0.55,     // impulse floor so weak kicks still move
  SURGE_ATTACK_TAU: 0.30,   // s — the visible per-kick lunge
  GLIDE_TAU: 6.0,           // s — proportional drag; long dolphin glide
                            // (Track E candidate ≈2.9 s on offer at review)
  MAX_SPEED: 5,             // [GOVERNED] cruise
  SWIM_ACCEL: 5.0,          // m/s² at rest with Swim fully held (rest → cruise ≈ 1.4 s) [CP10 controls pass; was 3.6 + cadence kicks]
  SWIM_MIN_FRAC: 0.4,       // analog hold: the lightest trigger holds 40 % of cruise, full = cruise
  SWIM_TAPER: 1.2,          // m/s below the hold target over which the thrust fades out
  OVERSPEED_TAU: 0.7,       // s — above the sustained cap the speed bleeds toward it (charge release, re-entry)
  TAP_OVERSHOOT: 1.0,       // m/s a tail-stroke tap may carry above the cap before bleeding back
  BURST_ACCEL: 6,           // m/s² while burst held [DERIVED ~0.67 s to cap]
  BURST_MAX_SPEED: 9,       // [GOVERNED] burst
  // attitude
  PITCH_RATE: 1.5,          // rad/s at full deflection
  PITCH_MAX: 1.48,          // rad (~85°) near-vertical authority [Track E]
  ROLL_RATE: 2.2,           // rad/s slew limit on bank changes
  ROLL_MAX: 0.9,            // rad bank clamp (manual + auto merged)
  BANK_AUTO_MAX: 0.61,      // rad (35°) auto-bank at full yaw input [Track E]
  BANK_TAU: 0.3,            // s bank spring (Track E "roll response 0.3 s")
  TURN_AUTHORITY_LOW: 2.71,    // 1/s per rad bank at ≤1 m/s (140°/s full bank)
  TURN_AUTHORITY_CRUISE: 1.74, // 1/s per rad bank at ≥5 m/s (90°/s full bank)
  // velocity-chases-facing (Track E principle 4)
  VEL_FOLLOW_TAU_FLOOR: 0.25,  // s below 2 m/s
  VEL_FOLLOW_TAU_CRUISE: 0.35, // s at cruise 5
  VEL_FOLLOW_TAU_BURST: 0.55,  // s at burst 9 (longer fast = wider arcs)
  MIN_CONTROL_SPEED: 0.75,     // m/s hover threshold [Track E 0.3 E-BL/s]
  BRAKE_TAU: 0.35,          // s exponential decel: 5 m/s → <0.5 in 0.8 s [CP10 controls pass; was 0.15]
  AUTOLEVEL: { full: 2.2, standard: 1.1, expert: 0 } as Record<AssistMode, number>,
  // depth
  TRIM_SPEED: 3.5,          // m/s vertical from crouch/stretch
  SURFACE_Y: -0.4,          // resting ceiling below the surface plane
  SEABED_CLEAR: 1.2,
  CEIL_CLEAR: 0.6,          // cp09: clearance held below a cave ceiling [DERIVED, flagged]
  ASSIST_DEPTH_FRAC: 0.75,  // Full Assist keeps y above −frac·localDepth
  // containment current (band clamped by sampler.containmentBand — the
  // 55 m value is region-scale, review item at cp04B)
  SHORE_BAND: 55,
  SHORE_PUSH: 10.5,         // peak inward acceleration m/s²
  SHORE_YAW_ASSIST: 0.9,    // Full Assist heading bias away from shore
  // assists
  DRIFT_SPEED: 0.5,         // Full Assist: stillness never strands [DERIVED 10 % of cruise]
  DRIFT_TAU: 3.0,
  // autopilot (tracking loss). Old value 0.8: with PITCH_MAX raised to
  // 1.48 rad the governed dropout-smoothness bound (max pitch step
  // < 0.12 rad/100 ms) is arithmetically unsatisfiable at 0.8
  // (1.48·(1−e^(−0.125)) ≈ 0.174). τ ≥ 1.18 satisfies it; 1.4 adds
  // margin. [DERIVED — reported as a cp01 deviation]
  AUTOPILOT_LEVEL_TAU: 1.4,
  // breach
  BREACH_MIN_SPEED: 3.75,   // [DERIVED Track E 0.75 × cruise]
  BREACH_MIN_VY: 3.2,       // apex physics, not speed-family
  BREACH_GRAVITY: 7.5,      // dreamy, slightly sub-earth
  BREACH_REENTRY_KEEP: 0.85,
  BREACH_COOLDOWN_S: 1.0,
  // cp05 terrain contact (region only — activates when the sampler
  // provides terrainHeight; the pool sampler does not, so pool behavior
  // and its committed replay digests are byte-identical)
  CONTACT_PROBE: 1.2,        // m probe along the surface normal [cp05 §6]
  CONTACT_EXIT_FACTOR: 1.15, // probe hysteresis on exit [DERIVED anti-flutter, flagged]
  CONTACT_KEEP: 0.85,        // tangential retention at contact entry [cp05 §6]
  CONTACT_ENTRY_MIN: 0.2,    // m/s into-surface speed that counts as an impact [DERIVED, flagged]
  CONTACT_PITCH_RATE: 0.5,   // rad/s pitch-away cap [cp05 §6]
  CONTACT_NORMAL_EPS: 1.0,   // m central-difference offset for the analytic normal [DERIVED, flagged]
  // cp05 anti-wedge (low-speed multi-contact escape)
  WEDGE_SPEED: 0.75,         // m/s actual-displacement threshold [cp05 §6]
  WEDGE_MIN_ANGLE_COS: 0.5,  // ≥ 2 contact normals > 60° apart [cp05 §6]
  WEDGE_TIME_S: 1.0,         // sustained longer than 1 s [cp05 §6]
  WEDGE_NUDGE: 0.5,          // m/s escape along the mean open direction [cp05 §6]
  WEDGE_PROBE_OFFSET: 1.2,   // m fore/aft/lateral probe offsets [DERIVED ≈ body half-length, flagged]
} as const;

/** The verb's feel constants (opt-in path only). Speeds m/s, angles rad, times s. */
export const VERB_SIM = {
  // launch
  LAUNCH_ANGLE: 1.19,        // nose above the horizon at the surface (68°): high, and still crossing the frame
  LAUNCH_PITCH_RATE: 7.5,    // rad/s — the turn upward
  LAUNCH_ACCEL: 45,          // m/s² toward the climb speed
  LAUNCH_RISE_S: 0.85,       // from depth d the climb takes about this long whatever the tier: the surface breaks
                             // about a second after the stand (measured from the stand by the synthetic player, whose
                             // burst fires 0.1 s after it starts to stand: 0.55 gave 0.72 s, 0.7 gave 0.85 to 0.95 s)
  LAUNCH_RISE_MIN: 3.5,      // the climb is never slower than this …
  LAUNCH_RISE_MAX: 10,       // … or faster than this
  LAUNCH_BLEND_M: 1.2,       // over the last metres the climb becomes the exit speed (the final drive)
  LAUNCH_MIN_AIR_VY: 1.6,    // slower than this at the surface is a surfacing, not a leap
  LAUNCH_TURN_FLOOR: 0.55,   // a launch too shallow to finish its turn keeps this share of its speed
  LAUNCH_FULL_DEPTH: 2.0,    // m of water above the dolphin for a full launch; with none it has LAUNCH_SHALLOW of its speed
  LAUNCH_SHALLOW: 0.5,
  LAUNCH_MAX_S: 2.4,         // a launch that has not surfaced by now is abandoned
  EXIT_VY_MAX: 9.8,          // m/s upward at the surface = 6.0 m of air: about the best a real bottlenose does
  // air
  HANG: 0.42,                // at the top of a high leap time runs this much slower …
  HANG_VY: 1.7,              // … while the vertical speed is within about this of zero
  HANG_MIN_VY0: 5.0,         // only leaps that left the water at least this fast get the breath
  FORM_TAU: 0.2,             // s — the nose follows the player's form with this lag
  FLAT_PITCH: 0.06,          // rad — where the nose sits when the form is gone: belly down
  SPIN_RATE: 7.0,            // rad/s about the long axis at a full lean
  SPIN_ON: 0.5,              // lean beyond this spins; below it the roll finishes its turn
  // entry
  CLEAN_NOSE: 0.44,          // rad (25°) — nose within this of the line of fall …
  CLEAN_ROLL: 0.6,           // … and within this of a whole number of turns: a clean entry
  ENTRY_LEVEL_S: 1.2,        // after a clean entry the nose comes level quickly for this long …
  ENTRY_LEVEL_K: 3.5,        // … at this rate (1/s), in every assist: the dolphin carves a shallow arc and glides near the
                             // surface. Without it a clean entry at speed plunged about 9 m (measured offline 2026-12-08)
  CLEAN_KEEP: 0.9,           // speed kept through a clean entry
  FLAT_KEEP: 0.35,           // … and through a flat one
  // porpoising
  // the dive
  DIVE_MAX_M: 6.0,           // a squat's own sink stops here, m below the resting ceiling (a lean can still go deeper)
  DIVE_EASE_M: 1.5,          // … easing out over the last metres
  HOP_VY: 3.6,               // m/s upward
  HOP_GRAVITY: 10,           // a skip is quicker than a leap
  HOP_MAX_DEPTH: 1.6,        // m below the resting ceiling: deeper than this there is no skip
  HOP_OVER: 2.5,             // m/s a run of skips may carry above the cruising speed …
  HOP_MAX_SPEED: 10.5,       // … but never beyond this (about the fastest a bottlenose dolphin goes; 11.5 was measured without it)
  HOP_HOLD_S: 1.3,           // the speed above cruise is held this long after a skip lands
  // swimming
  FLOAT_DEPTH: 0.9,          // m — the cruising depth a standing player's dolphin returns to
  FLOAT_UP: 1.5,             // m/s at most
  FLOAT_BAND: 1.5,           // m over which the float eases in
  CRUISE_MAX: 9,             // the surge never raises cruise beyond the old burst cap
} as const;

/**
 * What the arcade dolphin asks of a world that has depth (Tidewater 19). Both answers are pure
 * functions of the committed world, so a run replays.
 */
export interface DeepWorld {
  /** the seabed or the top of Tidewater's own reef under x, z: the ground WITHOUT the structures `solid` answers for */
  groundAt(x: number, z: number): number;
  /** signed distance to the nearest solid structure, m: positive in the water, negative in stone, large where
   *  there is none. When the answer is small the unit way out is written to `out`. */
  solid(x: number, y: number, z: number, out: { x: number; y: number; z: number }): number;
}

/** The underwater feel constants (opt-in path only). Metres, seconds, radians. */
export const DEEP_SIM = {
  // the deep layer: below it a body stays down. The squat's own sink parks 5.8 to 6.9 m below the
  // resting ceiling (measured), so nothing a breach does reaches it
  LAYER_ON_M: 8.0,
  LAYER_OFF_M: 7.0,
  // the reference point's clearance over the bed while skimming. The belly is 0.39 m below the
  // reference point (the pectoral fins; measured on the model), so this is 0.36 m of water under it
  SKIM_CLEAR: 0.75,
  // the nose ordered down for this long, with no squat, is a deliberate descent
  DELIBERATE_S: 0.35,
  // after a deliberate descent ends in shallow water, Full Assist's depth share comes back over this long
  RELAX_S: 1.5,
  // the flare: within this height of the skimming line the nose may point down only in proportion
  FLARE_M: 3.0,
  // … looking this many seconds ahead along the heading for rising ground (and never less than FLARE_AHEAD_MIN m)
  FLARE_AHEAD_S: 0.5,
  FLARE_AHEAD_MIN: 2.0,
  FLARE_UP_MAX: 0.6,         // rad: at the skimming line the nose is brought up this far to follow rising ground
  FLARE_RATE: 4.0,           // rad/s at most: the nose is turned, not snapped
  // tracking lost this long in the deep layer: the dolphin comes up by itself (never left down there)
  LOST_RISE_S: 3.0,
  LOST_RISE: 1.5,            // m/s
  // the visible body about the reference point: [ along the nose, up, radius ]. Measured on the model
  // at rest (SwimForward, frame 0): nose +1.19, flukes −1.67, belly −0.39, dorsal fin +0.63,
  // half-width 0.33 (flukes 0.42)
  BODY: [
    [0.80, -0.04, 0.40],     // nose and melon: AS WIDE AS THE CHEST, its tip where the model's is (+1.20). (Until
                             // 2026-12-22: [0.92, -0.08, 0.28], the melon's own width. The nose then went into
                             // openings the chest could not follow it through, 0.66 to 0.90 m wide, and was held there
                             // by its own shoulders: the carved head's shell has one, 0.67 m. Where the front goes
                             // the chest now follows; nothing a body could swim through is any narrower for it.)
    [0.28, -0.02, 0.40],     // chest and pectoral fins
    [-0.40, 0.10, 0.36],     // back
    [-0.25, 0.42, 0.22],     // dorsal fin
    [-1.25, 0.0, 0.32],      // peduncle and flukes
  ] as readonly (readonly [number, number, number])[],
  SKIN: 0.05,                // water kept between the body and stone
  TOUCH: 0.04,               // a sphere this close beyond its skin is touching (velocity into the stone is removed)
  GROUND_SKIN: 0.10,         // water kept between any part of the body and the bed
  GROUND_PINCH: 0.03,        // … less than this left after the push-outs: the body is pinched onto the bed
  PUSH_ITERS: 8,
  EASE_OUT_M: 0.012,         // a held body is eased out of a pinch this far a step (1.4 m/s)
  BACK_OUT_M: 0.4,           // a body PUT in a pinch narrower than itself is backed out tail first, this far at most
  BACK_STEP_M: 0.03,         // … and in play this far a step (3.6 m/s: it is seen to slide out; the whole way in ONE step was a jump of up to 0.4 m)
  // (a dolphin has no reverse for the player to order: steering in a pinch backs it off the way it came in)
  STEER_MIN: 0.15,           // a turn or a pitch ordered at least this hard is steering
  PUSH_MAX_M: 0.15,          // the push-outs may move the body this far in a step and no further (its own travel at the burst is 0.075, the skin 0.05)
  BACK_EASE_M: 0.015,        // m a step a pinched body backs off, the way it came in, while the player steers (1.8 m/s: it is seen to back off)
  BACK_CLEAR_M: 0.15,        // … and until every part of it has this much water round it (it is out of the gap, touching nothing)
  BACK_FREE_TURN: 1.0,       // rad … or, sooner, until it is out of the pinch and the turn the player orders can be made from where it
                             // is: this much of it, with the swim that goes with it (0.9 m), pushed from one side at the most
                             // (0.7 to 1.4 rad measured alike; under 0.7 it is let go a little early at the ruined wall's corner)
  BACK_FREE_PARTS: 12,       // … tried in this many parts (a twelfth of that turn moves no part of the body 0.2 m; 6 to 24 measured alike)
  BACK_FREE_FACING: -0.3,    // … two ways out of stone whose dot product is under this face each other: the body is between two things
  BACK_MORE_M: 0.5,          // a body let go so and pinched again before it was clear of stone is backed this much further the next time
  BACK_OFF_SPEED: 2.0,       // m/s: the swim it is left with while it backs off (it does not lunge back in)
  BACK_TURN: 3.0,            // rad/s at most: backing off, the body is turned toward the way it pointed on the way in
                             // where the way it points now does not fit the way back. Turned, never snapped round
  PATH_BREAK_M: 0.5,         // a remembered pose further than this from the body is not a path to where it is
  PATH_EVERY_M: 0.1,         // the path remembered: a pose every this far swum…
  PATH_POSES: 64,            // …this many of them (6.4 m: twice the body's length), kept only from steps that ended clear of any pinch
  KEEP: 0.85,                // tangential speed kept at the first touch (as SIM.CONTACT_KEEP)
  ENTRY_MIN: 0.2,            // m/s into the stone that counts as an impact
  PITCH_RATE: 0.5,           // rad/s the nose eases away from stone above or below it
  PITCH_OVER: 1.0,           // … and this much faster than the player's own full order turns it in
  NOSE_FLARE_M: 0.7,         // the nose within this of stone below or above it: the flare (the solid volumes know distances this far)
  YAW_ASSIST: 0.9,           // rad/s Full Assist turns the nose along a wall it is pressed against (no turn input held)
  ROOF_REACH_M: 30,          // a leap is refused under stone this close above
  // (2026-12-25) a flight (a breach, the verb's leap, a hop) is not begun where its arc would pass through stone
  ARC_CLEAR_M: 0.3,          // the air a flight needs round every part of the body (the dorsal fin swings 0.24 m wider in a spin)…
  ARC_GROW_S: 0.3,           // …asked for from none where it leaves the water (it may be touching stone there) to all of it this long after
  ARC_STEP_S: 1 / 30,        // the arc is walked this often (0.3 m at the burst's pace: no stone is thinner than what is asked round the body)
  ARC_MAX_S: 6,              // no flight is longer (the highest leap there is, with its breath at the top, is under four seconds)
  // (2026-12-25) stone that slopes up out of the water (the sea stack's flank), met at the surface
  SURFACE_WALL_M: 0.5,       // within this of its resting ceiling the body has no water above to rise into: the nose is not eased UP
                             // along stone under it there (it is a wall: Full Assist turns the nose along it instead)
  UNASKED_S: 0.5,            // a surface breach within this long of touching stone is the player's to ask for (the climb ordered)
} as const;

/** What the opt-in path keeps (sim.deep; null until setDeep). */
export interface DeepState {
  world: DeepWorld;
  /** in the deep layer: the body stays down */
  on: boolean;
  /** 1 while a descent is deliberate or the body is in the layer; falls to 0 over RELAX_S afterwards */
  relax: number;
  /** seconds of lost tracking while in the layer */
  lostS: number;
  /** seconds the nose has been ordered down without a squat (a deliberate descent after DELIBERATE_S) */
  downS: number;
  /** a body sphere is touching stone this step */
  touching: boolean;
  // ---- instrumentation (never read back into the motion)
  /** touches begun; steps on which the body had to be moved out of stone, and off the bed; the deepest overlap with
   *  stone ever found before the body was moved (how much the position correction, not the slide, had to do) */
  touches: number; pushes: number; bedPushes: number; worstPenM: number;
  /** times the body was backed out of a pinch tail first, and steps on which it was held as it was (no way to move or turn that was not into stone) */
  backOuts: number; holds: number; easedOut: number;
  /** seconds in a pinch without getting anywhere (0: not wedged); metres still to back out along the path; times it has backed out */
  /** steps on which a pinched body backed off (the way it came in) because the player was steering; the times it began to; whether the last step was one */
  backOffs: number; wedgeBacks: number; backing: boolean;
  /** a back-off was ended where the turn the player ordered could be made (not waiting for clear water), and the body has not
   *  been clear of stone since: the next one has to go further back before it is ended that way; how often one was */
  freed: boolean; freedBacks: number;
  /** metres backed in this back-off; metres it has to back before it may be let go that way; metres backed in the last one that was */
  backedM: number; needM: number; lastBackedM: number;
  /** the path swum lately, clear of any pinch: x, y, z, yaw, pitch, roll per pose, oldest first; how many are held */
  path: Float64Array; pathN: number;
  /** leaps that came down in water too shallow to swim in and were brought back to the last water they flew over */
  landedBack: number;
  /** the last touch: where, the way out, which sphere */
  last: { x: number; y: number; z: number; nx: number; ny: number; nz: number; sphere: number; t: number };
  /** least water between the body's spheres and stone, and between them and the bed, as the last step left
   *  them (m; a large number: nothing near) */
  solidClearM: number; groundClearM: number;
  /** leaps refused under a roof */
  roofRefused: number;
  /** flights not begun because their arc would have passed through stone (a breach, the verb's leap, a hop); a breach
   *  that goes on being asked for and refused step after step is one. When the last was refused (the simulation's time) */
  arcRefused: number; arcRefusedAt: number;
}

export interface VerbLaunch {
  /** vertical speed the dolphin is to leave the water with */
  vy: number;
  /** nose above the horizon at the surface */
  angle: number;
  /** climb speed (along the nose) while deep */
  rise: number;
  /** pitch when the launch began (the turn is measured from here) */
  pitch0: number;
  t: number;
}

export interface VerbAir {
  on: boolean;
  /** a skip (porpoising), not a leap */
  hop: boolean;
  t: number;
  /** vertical speed leaving the water */
  vy0: number;
  /** highest point so far (world y) */
  apexY: number;
  apexed: boolean;
  /** total rotation about the long axis, rad (signed) */
  spin: number;
  /** 0..1: how well the nose is following the arc (the player's form, lagged) */
  form: number;
}

export interface VerbEntry {
  /** counts up by one on every entry */
  seq: number;
  clean: boolean;
  hop: boolean;
  /** angle between the nose and the line of fall, rad */
  nose: number;
  /** roll away from a whole number of turns, rad */
  rollOff: number;
  /** highest point of the leap above y = 0, m */
  apexM: number;
  /** whole turns completed */
  spins: number;
  airS: number;
  /** speed carried into the water, m/s */
  speed: number;
}

/** What the game sets and reads on the opt-in path (sim.verb; null until setVerb(true)). */
export interface VerbState {
  /** cruising speed for the surge tier (MAX_SPEED..CRUISE_MAX) */
  cruise: number;
  /** 0..1 the player's form right now (tall and still = 1); read in the air */
  formIn: number;
  /** -1..1 lean that spins the dolphin in the air */
  spinIn: number;
  /** flat entries are forgiven (full assist): any entry not mid-spin is clean */
  soft: boolean;
  /** a standing player's dolphin floats back to cruising depth */
  float: boolean;
  launch: VerbLaunch | null;
  /** a skip is in the air (the phase stays 'swim': see the header) */
  hopping: boolean;
  air: VerbAir;
  /** counts up when the dolphin leaves the water, and at the top of the arc */
  airSeq: number;
  apexSeq: number;
  entry: VerbEntry;
  /** seconds of speed-above-cruise still held after a skip */
  hopHold: number;
  /** seconds of quick levelling left after a clean entry */
  entryLevel: number;
  launches: number;
  hops: number;
}

export interface SimState {
  phase: Phase;
  x: number; y: number; z: number;
  yaw: number; pitch: number; roll: number;
  speed: number;
  surge: number;
  /** world velocity (chases facing — the slip vector) */
  wvx: number; wvy: number; wvz: number;
  /** airborne ballistic velocity (breach) */
  vx: number; vy: number; vz: number;
  kickCount: number;
  breachCount: number;
  /** set for one step when re-entry happens (splash hook) */
  splashed: boolean;
  breachCooldown: number;
  time: number;
}

export interface ContactInfo {
  nx: number;
  ny: number;
  nz: number;
  /** clearance along the normal, m (can be negative when penetrated) */
  d: number;
}

export class SwimSim {
  state: SimState;
  assist: AssistMode = 'full';
  private readonly band: number;
  /** cp05: analytic terrain height — null in the pool (no contact model) */
  private readonly th: ((x: number, z: number) => number) | null;
  /** cp09: analytic water ceiling — null everywhere but the cave-aware
   *  region sampler (pool + digests unchanged by construction) */
  private readonly ceilAt: ((x: number, z: number) => number) | null;

  // cp05 contact/anti-wedge state (deterministic; reset with the sim)
  private inContact = false;
  private wedgeT = 0;
  private lastDispSpeed = 0;

  /** Prompt 01 The Verb: null (the default) = every path below is the one it always was. */
  verb: VerbState | null = null;

  /** Tidewater 19 (underwater): null (the default) = every path below is the one it always was. */
  deep: DeepState | null = null;
  private readonly bodyP = new Float64Array(DEEP_SIM.BODY.length * 3);
  /** the ways out of every sphere that is touching stone this step (x, y, z each), for the anti-wedge */
  private readonly touchN = new Float64Array(DEEP_SIM.BODY.length * 3);
  private readonly fitW = new Float64Array(16 * 3);  // (turnFits: the ways the body was pushed)
  private readonly pushRes = { solidLeast: 0, groundLeast: 0, stone: false, bed: false, worst: 0 };
  private touchCount = 0;
  private readonly tmpN = { x: 0, y: 0, z: 0 };

  constructor(readonly sampler: WorldSampler) {
    this.band = Math.min(SIM.SHORE_BAND, sampler.containmentBand ?? SIM.SHORE_BAND);
    this.th = sampler.terrainHeight ? sampler.terrainHeight.bind(sampler) : null;
    this.ceilAt = sampler.ceilingAt ? sampler.ceilingAt.bind(sampler) : null;
    this.state = this.spawnState();
  }

  /** cp05 instrumentation: contact/wedge internals (not part of digests). */
  contactState(): { inContact: boolean; wedgeT: number; dispSpeed: number } {
    return { inContact: this.inContact, wedgeT: this.wedgeT, dispSpeed: this.lastDispSpeed };
  }

  /** Spawn: pool/region-neutral — centre, cruising depth, heading +X
   *  (Checkpoint 01 §6.1 [DERIVED]). */
  private spawnState(): SimState {
    return {
      phase: 'swim', x: 0, y: -2.5, z: 0,
      yaw: Math.PI / 2, pitch: 0, roll: 0, speed: 2, surge: 0,
      wvx: 2, wvy: 0, wvz: 0,
      vx: 0, vy: 0, vz: 0,
      kickCount: 0, breachCount: 0, splashed: false, breachCooldown: 0, time: 0,
    };
  }

  shoreDistance(x: number, z: number): number {
    return this.sampler.shoreDistance(x, z);
  }

  inWater(x: number, z: number): boolean {
    return this.sampler.inWater(x, z);
  }

  depthAt(x: number, z: number): number {
    return this.sampler.depthAt(x, z);
  }

  reset(): void {
    this.state = this.spawnState();
    this.inContact = false;
    this.wedgeT = 0;
    this.lastDispSpeed = 0;
    if (this.verb) this.verb = SwimSim.freshVerb();
    if (this.deep) this.deep = SwimSim.freshDeep(this.deep.world);
  }

  // ------------------------------------------------------------------ underwater (opt-in)

  private static freshDeep(world: DeepWorld): DeepState {
    return {
      world, on: false, relax: 0, lostS: 0, downS: 0, touching: false,
      touches: 0, pushes: 0, bedPushes: 0, worstPenM: 0, backOuts: 0, holds: 0, easedOut: 0, landedBack: 0,
      backOffs: 0, wedgeBacks: 0, backing: false, freed: false, freedBacks: 0, backedM: 0, needM: 0, lastBackedM: 0, path: new Float64Array(DEEP_SIM.PATH_POSES * 6), pathN: 0,
      last: { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, sphere: -1, t: -1 },
      solidClearM: Infinity, groundClearM: Infinity, roofRefused: 0, arcRefused: 0, arcRefusedAt: -Infinity,
    };
  }

  /** Give the simulation a world with depth, or take it away (null: the simulation exactly as it was). */
  setDeep(world: DeepWorld | null): void {
    if (!world) this.deep = null;
    else if (!this.deep) this.deep = SwimSim.freshDeep(world);
    else this.deep.world = world;
  }

  /** the body's spheres in the world, for the state as it stands (x, y, z per sphere, into bodyP) */
  private placeBody(): Float64Array {
    const s = this.state, P = this.bodyP, B = DEEP_SIM.BODY;
    const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw), sp = Math.sin(s.pitch), cp = Math.cos(s.pitch);
    // forward (the nose), and up in the body's own frame, banked by the roll
    const fx = sy * cp, fy = -sp, fz = cy * cp;
    const cr = Math.cos(s.roll), sr = Math.sin(s.roll);
    const ux = sy * sp * cr + cy * sr, uy = cp * cr, uz = cy * sp * cr - sy * sr;
    for (let i = 0; i < B.length; i++) {
      const b = B[i]!;
      P[i * 3] = s.x + fx * b[0] + ux * b[1];
      P[i * 3 + 1] = s.y + fy * b[0] + uy * b[1];
      P[i * 3 + 2] = s.z + fz * b[0] + uz * b[1];
    }
    return P;
  }

  /** where the body's spheres are now (a copy; for tests and reports) */
  bodySpheres(): { x: number; y: number; z: number; r: number }[] {
    const P = this.placeBody();
    return DEEP_SIM.BODY.map((b, i) => ({ x: P[i * 3]!, y: P[i * 3 + 1]!, z: P[i * 3 + 2]!, r: b[2] }));
  }

  /**
   * Before the step moves the body: wherever a sphere is touching stone, the part of the velocity that
   * goes into the stone is removed (the slide law, as at the seabed), so pressing on a wall is a glide
   * along it and a head-on meeting is a stop. The first touch costs a little speed.
   */
  private touchSolids(intent: SwimIntent, dt: number, wx: number, wy: number, wz: number): void {
    const deep = this.deep!, s = this.state, D = DEEP_SIM, B = D.BODY, n = this.tmpN;
    const P = this.placeBody();
    let touching = false;
    let fnx = 0, fny = 0, fnz = 0, deepest = -Infinity, which = -1;
    let into = 0;
    this.touchCount = 0;
    // (wx, wy, wz) is where the body is trying to go this step (its heading at its speed, and any sink or float).
    // What the stone refuses of it is taken off, sphere by sphere, twice round (a corner is two refusals).
    let refused = false;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < B.length; i++) {
      const r = B[i]![2];
      const d = deep.world.solid(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!, n);
      if (pass === 0 && i === 0 && d < D.NOSE_FLARE_M) {
        // the flare over stone, as over the bed: as the water between the nose and stone below it (or above
        // it) runs out, the nose may point at it only in proportion, so a dive held onto a roof or a slab
        // ends level along it, and a climb held under a roof ends level under it
        const k = clamp((d - r - D.SKIN - D.TOUCH) / (D.NOSE_FLARE_M - r - D.SKIN - D.TOUCH), 0, 1);
        if (n.y > 0.5 && s.pitch > SIM.PITCH_MAX * k) s.pitch = Math.max(SIM.PITCH_MAX * k, s.pitch - D.FLARE_RATE * dt);
        else if (n.y < -0.5 && s.pitch < -SIM.PITCH_MAX * k) s.pitch = Math.min(-SIM.PITCH_MAX * k, s.pitch + D.FLARE_RATE * dt);
      }
      if (d >= r + D.SKIN + D.TOUCH) continue;
      const wDotN = wx * n.x + wy * n.y + wz * n.z;
      if (wDotN < 0) { wx -= n.x * wDotN; wy -= n.y * wDotN; wz -= n.z * wDotN; refused = true; }
      if (pass > 0) continue;
      touching = true;
      this.touchN[this.touchCount * 3] = n.x; this.touchN[this.touchCount * 3 + 1] = n.y; this.touchN[this.touchCount * 3 + 2] = n.z; this.touchCount++;
      const vDotN = s.wvx * n.x + s.wvy * n.y + s.wvz * n.z;
      if (vDotN < 0) { s.wvx -= n.x * vDotN; s.wvy -= n.y * vDotN; s.wvz -= n.z * vDotN; if (-vDotN > into) into = -vDotN; }
      const pen = r + D.SKIN - d;
      if (pen > deepest) { deepest = pen; fnx = n.x; fny = n.y; fnz = n.z; which = i; }
    }
    // Pressed into stone, the body moves as its heading runs ALONG the stone and no faster: square on it is
    // still, a corner is still, a glancing meeting is nearly the whole speed. (Left to itself the velocity's
    // chase of the heading restores the full speed along whatever direction is left over, so a dolphin
    // nose-on to a wall slid along it sideways at five metres a second: seen in the corner test, 2026-12-20.)
    if (refused) { s.wvx = wx; s.wvy = wy; s.wvz = wz; }
    if (touching) {
      if (!deep.touching) {
        deep.touches++;
        if (into > D.ENTRY_MIN) {
          // the meeting: a little of the speed along the stone is lost, and the speed the tail makes follows it down
          s.wvx *= D.KEEP; s.wvy *= D.KEEP; s.wvz *= D.KEEP;
          const mag = Math.hypot(s.wvx, s.wvy, s.wvz);
          s.speed = Math.min(s.speed, Math.max(mag, s.speed * D.KEEP));
        }
      }
      // (written in place: nothing is allocated on a step, touching or not)
      const L = deep.last;
      L.x = P[which * 3]!; L.y = P[which * 3 + 1]!; L.z = P[which * 3 + 2]!; L.nx = fnx; L.ny = fny; L.nz = fnz; L.sphere = which; L.t = s.time;
      // the nose eases away from stone it is pointed into. Above or below (a roof, a slab): by pitch.
      // Beside (a wall, a pillar): by yaw, in Full Assist only and only while the player is not turning.
      const cp = Math.cos(s.pitch);
      const fDotN = Math.sin(s.yaw) * cp * fnx - Math.sin(s.pitch) * fny + Math.cos(s.yaw) * cp * fnz;
      if (fDotN < 0) {
        // (2026-12-25: at the surface there is no water above to rise into. Stone that slopes up out of the water is a
        // wall there, not a floor: eased up along the sea stack's flank at the burst's pace the nose made the surface
        // breach rule true, and the dolphin leapt at the stack with nobody asking)
        const noRise = fny > 0.5 && SIM.SURFACE_Y - s.y < D.SURFACE_WALL_M;
        if (Math.abs(fny) > 0.5 && !noRise) {
          const at = (p: number): number => Math.sin(s.yaw) * Math.cos(p) * fnx - Math.sin(p) * fny + Math.cos(s.yaw) * Math.cos(p) * fnz;
          const dir = at(s.pitch + 1e-3) - at(s.pitch - 1e-3) > 0 ? 1 : -1;
          // (faster than the player's own order turns it in, so a dive held onto a roof ends level along
          // the roof, as it does along the bed, and a climb held under one ends level under it)
          s.pitch = clamp(s.pitch + dir * (D.PITCH_RATE + Math.abs(intent.pitch) * (SIM.PITCH_RATE + D.PITCH_OVER)) * dt, -SIM.PITCH_MAX, SIM.PITCH_MAX);
        } else if (this.assist === 'full' && Math.abs(intent.roll) < 0.1 && !intent.autopilot) {
          // turn toward whichever way along the wall is nearer the heading (dead on: the right hand)
          const side = Math.cos(s.yaw) * fnx - Math.sin(s.yaw) * fnz;
          s.yaw += (side >= 0 ? 1 : -1) * D.YAW_ASSIST * Math.min(1, -fDotN * 2) * dt;
        }
      }
    }
    deep.touching = touching;
  }

  /** least water between the body's spheres and stone, as the body stands */
  private leastSolid(): number {
    const deep = this.deep!, B = DEEP_SIM.BODY, n = this.tmpN;
    const P = this.placeBody();
    let least = Infinity;
    for (let i = 0; i < B.length; i++) { const d = deep.world.solid(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!, n) - B[i]![2]; if (d < least) least = d; }
    return least;
  }

  /**
   * The push-outs: the whole body is moved out of stone and off the bed along the way out of whichever
   * sphere is deepest, a few times over (a corner takes two). What it found is left in pushRes.
   */
  private pushOut(): void {
    const deep = this.deep!, s = this.state, D = DEEP_SIM, B = D.BODY, n = this.tmpN, R = this.pushRes;
    let stone = false, bed = false, worst = 0;
    let solidLeast = Infinity, groundLeast = Infinity;
    for (let it = 0; it <= D.PUSH_ITERS; it++) {
      const P = this.placeBody();
      let pen = 0, nx = 0, ny = 0, nz = 0, isBed = false;
      solidLeast = Infinity; groundLeast = Infinity;
      for (let i = 0; i < B.length; i++) {
        const r = B[i]![2];
        const x = P[i * 3]!, y = P[i * 3 + 1]!, z = P[i * 3 + 2]!;
        const d = deep.world.solid(x, y, z, n);
        if (d - r < solidLeast) solidLeast = d - r;
        const p = r + D.SKIN - d;
        if (p > pen) { pen = p; nx = n.x; ny = n.y; nz = n.z; isBed = false; }
        // the bed under this part of the body (straight up is the way out of sand)
        const g = y - deep.world.groundAt(x, z) - r;
        if (g < groundLeast) groundLeast = g;
        const pg = D.GROUND_SKIN - g;
        if (pg > pen) { pen = pg; nx = 0; ny = 1; nz = 0; isBed = true; }
      }
      if (pen <= 1e-4 || it === D.PUSH_ITERS) break;
      if (isBed) bed = true; else { stone = true; if (it === 0) worst = pen; }
      s.x += nx * pen; s.y += ny * pen; s.z += nz * pen;
      const vDotN = s.wvx * nx + s.wvy * ny + s.wvz * nz;
      if (vDotN < 0) { s.wvx -= nx * vDotN; s.wvy -= ny * vDotN; s.wvz -= nz * vDotN; }
    }
    R.solidLeast = solidLeast; R.groundLeast = groundLeast; R.stone = stone; R.bed = bed; R.worst = worst;
  }

  /** least water round the body as it stands: to stone, and to the bed on the same scale (the bed's skin is 10 cm where
   *  stone's is 5: a part 8 cm off the sand counts as a part 3 cm off stone) */
  private leastBoth(): number {
    const deep = this.deep!, D = DEEP_SIM, B = D.BODY, n = this.tmpN;
    const P = this.placeBody();
    let least = Infinity;
    for (let i = 0; i < B.length; i++) {
      const d = deep.world.solid(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!, n) - B[i]![2];
      if (d < least) least = d;
      const g = P[i * 3 + 1]! - deep.world.groundAt(P[i * 3]!, P[i * 3 + 2]!) - B[i]![2] - D.GROUND_SKIN + D.SKIN;
      if (g < least) least = g;
    }
    return least;
  }

  /**
   * Where the body is: of a turn from (yaw0, pitch0, roll0) to (yaw1, pitch1, roll1), each part that leaves every
   * part of the body at least `least` m from stone (and off the bed) is made: the bank first (the dolphin turns by
   * banking: the heading follows the bank), then the heading, then the nose's rise. Returns whether any of it was.
   */
  private turnWhereFree(yaw0: number, pitch0: number, roll0: number, yaw1: number, pitch1: number, roll1: number, least: number): boolean {
    const s = this.state;
    s.yaw = yaw0; s.pitch = pitch0; s.roll = roll0;
    let any = false;
    if (roll1 !== roll0) { s.roll = roll1; if (this.leastBoth() >= least) any = true; else s.roll = roll0; }
    if (yaw1 !== yaw0) { s.yaw = yaw1; if (this.leastBoth() >= least) any = true; else s.yaw = yaw0; }
    if (pitch1 !== pitch0) { s.pitch = pitch1; if (this.leastBoth() >= least) any = true; else s.pitch = pitch0; }
    return any;
  }

  /**
   * Whether the turn the player is ordering can be made from where the body is, AS A DOLPHIN MAKES IT: swimming on.
   * It is turned BACK_FREE_TURN further the way the order turns it (its heading by the roll ordered, with the bank
   * that order leads to; with no roll ordered, its nose by the pitch ordered) while it swims as far as that much turn
   * takes at the speed a back-off leaves it, in BACK_FREE_PARTS parts. After each part it is moved out of whatever
   * stone or sand that part put it into, as on any step. The turn FITS as long as everything that has to push it
   * pushes it from one side: a wall beside it, the bed under it, the two walls of a corner. Pushed from two sides
   * that face each other (the jambs of a door, a slot's walls, stone over the bed), or left nearer stone than a
   * pinch is, it is between two things and the turn does not fit there. The body is left as it was.
   *
   * (A pitch held WITH a turn is left out: a nose held down on the bed or up under a roof is against one thing.)
   *
   * Tried on 2026-12-23 and not kept, each measured at the ruined wall's inside corner in Moanara (8.07 s to get
   * away as it was), at a slot at the end of a wall the body had swum along (_pocket.ts: backed 5.6 m past the
   * slot's mouth as it was) and in the sweep:
   *   - turned where it is, touching NOTHING: beside the one wall it has just backed along it never fits (its tail
   *     swings into that wall), so the slot is as it was; and at the corner it turned on which pitch key was down
   *     at that instant (4.33 s with the nose ordered up, 10.13 s without);
   *   - turned where it is, one wall allowed to push it: it fits while the nose is still in the doorway (a turn in
   *     place meets one jamb only), it is let go, swims back into the jamb, and the long back-off follows: 7.0 to 7.9 s;
   *   - swimming on as here, but judged by whether the push-outs left it in a pinch, not by which sides pushed: the
   *     answer turned on how finely the turn was cut (8.07 s in three parts, 4.33 s in twenty-four, 6.73 s in
   *     thirty-two). By the sides that push, it is the same from six parts to twenty-four and from 0.7 to 1.4 rad.
   */
  private turnFits(orderRoll: number, orderPitch: number): boolean {
    const deep = this.deep!, s = this.state, D = DEEP_SIM, B = D.BODY, n = this.tmpN, N = D.BACK_FREE_PARTS, arc = D.BACK_FREE_TURN;
    const r = Math.abs(orderRoll) > D.STEER_MIN * 0.5 ? clamp(orderRoll, -1, 1) : 0;
    const p = Math.abs(orderPitch) > D.STEER_MIN * 0.5 ? Math.sign(orderPitch) : 0;
    if (r === 0 && p === 0) return false;
    const x = s.x, y = s.y, z = s.z, yaw = s.yaw, pitch = s.pitch, roll = s.roll;
    const bank = Math.sign(r) * (SIM.BANK_AUTO_MAX * Math.abs(r) + (SIM.ROLL_MAX - SIM.BANK_AUTO_MAX) * r * r);
    // how far it swims while it turns that much: by the heading at the rate its bank turns it, by the nose at the pitch's
    const v = D.BACK_OFF_SPEED;
    const authority = SIM.TURN_AUTHORITY_LOW + (SIM.TURN_AUTHORITY_CRUISE - SIM.TURN_AUTHORITY_LOW) * clamp(v / SIM.MAX_SPEED, 0, 1);
    const swum = v * arc / (r !== 0 ? Math.abs(bank) * authority : SIM.PITCH_RATE);
    const W = this.fitW; // the ways the body has been pushed so far
    let wn = 0, fits = true;
    for (let k = 1; k <= N && fits; k++) {
      if (r !== 0) { s.yaw = yaw + Math.sign(r) * arc * k / N; s.roll = roll + (bank - roll) * Math.min(1, 3 * k / N); }
      else s.pitch = clamp(pitch + p * arc * k / N, -SIM.PITCH_MAX, SIM.PITCH_MAX);
      const cp = Math.cos(s.pitch);
      s.x += Math.sin(s.yaw) * cp * swum / N; s.y = Math.min(s.y - Math.sin(s.pitch) * swum / N, SIM.SURFACE_Y); s.z += Math.cos(s.yaw) * cp * swum / N;
      for (let it = 0; it <= D.PUSH_ITERS && fits; it++) {
        const P = this.placeBody();
        let pen = 0, nx = 0, ny = 0, nz = 0, least = Infinity;
        for (let i = 0; i < B.length; i++) {
          const rad = B[i]![2], px = P[i * 3]!, py = P[i * 3 + 1]!, pz = P[i * 3 + 2]!;
          const d = deep.world.solid(px, py, pz, n);
          if (d - rad < least) least = d - rad;
          if (rad + D.SKIN - d > pen) { pen = rad + D.SKIN - d; nx = n.x; ny = n.y; nz = n.z; }
          const g = py - deep.world.groundAt(px, pz) - rad;
          if (g - D.GROUND_SKIN + D.SKIN < least) least = g - D.GROUND_SKIN + D.SKIN;
          if (D.GROUND_SKIN - g > pen) { pen = D.GROUND_SKIN - g; nx = 0; ny = 1; nz = 0; }
        }
        if (pen <= 1e-4) break;
        if (it === D.PUSH_ITERS) { if (least < D.SKIN - 0.02) fits = false; break; }
        // from a side that faces one it has been pushed from already: between two things
        for (let q = 0; q < wn && fits; q++) if (W[q * 3]! * nx + W[q * 3 + 1]! * ny + W[q * 3 + 2]! * nz < D.BACK_FREE_FACING) fits = false;
        if (wn < 16) { W[wn * 3] = nx; W[wn * 3 + 1] = ny; W[wn * 3 + 2] = nz; wn++; }
        s.x += nx * pen; s.y += ny * pen; s.z += nz * pen;
      }
    }
    s.x = x; s.y = y; s.z = z; s.yaw = yaw; s.pitch = pitch; s.roll = roll;
    return fits;
  }

  /**
   * After the step has moved the body: no sphere is left inside stone or the bed (pushOut).
   *
   * A PINCH is where the push-outs cannot do that: stone on two sides (or stone and the bed), the ways out
   * fighting; or where they threw the body further than it came. The step is then not made: the body goes
   * back to where and how it was at the start of the step (never into stone, never through). And then,
   * because a dolphin has no reverse for the player to order:
   *
   *   steering (a turn or a pitch ordered)   it BACKS OFF the way it came in, BACK_EASE_M a step (along the
   *                                          path it swam, remembered from steps that ended clear; else
   *                                          straight back along its own length), until it is out of the
   *                                          pinch and the turn ordered can be made from where it is
   *                                          (turnFits), or it is in clear water (BACK_CLEAR_M);
   *                                          and whatever of the turn can be made where it now is, is
   *                                          made (the bank first). So a player who turns away from a gap
   *                                          the body does not fit comes back out of it turning, and
   *                                          swims round;
   *   not steering (the swim held, or nothing) it stays where it is, as it does pressed against any stone.
   *
   * History, because each of these was tried and each failed in play:
   *   2026-12-20  a pinch was answered by backing the body out tail first by up to 0.4 m in ONE step (a jump),
   *               and then by holding it whole: position, heading and BANK. A body wedged while banked one way
   *               could never begin the turn the other way (the ruined wall's doorway: there for good).
   *   2026-12-21  held, and after half a second sent 0.9 m back along the path it had swum, whatever the player
   *               was doing, and put back as it had pointed on the way in. It came out facing the gap and swam
   *               in again: in the page a standing body went into and out of an opening of the carved head sixty
   *               times in two minutes (test/arcade/underwater/_headhook.ts makes that meeting again from the
   *               page's own frame). Nothing now moves the body back but the player's own steering.
   *   2026-12-22  backed off while the player steered UNTIL IT HAD 0.15 m OF WATER ALL ROUND. In a pocket that has none
   *               (the ruined wall's inside corner in Moanara) the back-off ran the whole of the remembered path,
   *               the swim thrown away on every step: 8.07 s to get away, 467 steps not made
   *               (test/arcade/underwater/_glancetrace2.ts). It now ends where the turn ordered can be made.
   */
  private clearSolids(x0 = NaN, y0 = NaN, z0 = NaN, yaw0 = 0, pitch0 = 0, roll0 = 0, steering = false, orderRoll = 0, orderPitch = 0): void {
    const deep = this.deep!, s = this.state, D = DEEP_SIM, R = this.pushRes;
    const PINCH = D.SKIN - 0.02;
    const started = x0 === x0; // (a call with no start: a landing, a launch: there is no step to take back)
    // where the step's own motion and turn left the body, before anything is moved out of stone
    const xa = s.x, ya = s.y, za = s.z, yawa = s.yaw, pitcha = s.pitch, rolla = s.roll;
    this.pushOut();
    const stone = R.stone, bed = R.bed, worst = R.worst;
    let solidLeast = R.solidLeast, groundLeast = R.groundLeast;
    // (the push-outs may put right what the step did: its own travel, and the skin. More than that is two pieces of
    // stone throwing the body between them: 0.48 m in one step against the carved head, 0.23 m off a door jamb)
    // A pinch is between two things: stone and stone, or stone and the bed. The bed ALONE is a slope: the body is
    // lifted up it as it always was, however steep (straight up is the way out of sand, so a steep rise lifts a fast
    // body far in a step, and that is not a shove). Until 2026-12-22 (in this day's first build) the bed alone
    // counted: on a steep rise of the Moanara bed, with no stone within metres, steps were refused for six seconds.
    const byStone = stone || solidLeast < D.SKIN + D.TOUCH;
    const shoved = started && byStone && Math.hypot(s.x - xa, s.y - ya, s.z - za) > D.PUSH_MAX_M;
    const pinchedStep = started && (solidLeast < PINCH || (groundLeast < D.GROUND_PINCH && byStone) || shoved);
    // (a back-off once begun goes on, step after step, while the player steers, until the turn ordered can be made
    // where the body is or it is in clear water (the end of this function): the swim held would otherwise put back each
    // step what the back-off took, and the body would shiver where it was)
    const going = started && deep.backing && steering;
    let backedOff = false, aligned = false, here = Infinity;
    if (pinchedStep || going) {
      const px = s.x, py = s.y, pz = s.z, pvx = s.wvx, pvy = s.wvy, pvz = s.wvz; // (as pushed: to come back to)
      s.x = x0; s.y = y0; s.z = z0; s.yaw = yaw0; s.pitch = pitch0; s.roll = roll0;
      const was = this.leastBoth();
      // If where and how it was at the start of this step was better, it goes back there. (A body that STARTED
      // worse, put inside stone or with a structure switched on round it, keeps what the pushes gained.)
      if (going || was > Math.min(solidLeast, groundLeast - D.GROUND_SKIN + D.SKIN) + 1e-4 || (shoved && was >= PINCH - 1e-4)) {
        s.wvx = 0; s.wvy = 0; s.wvz = 0; deep.holds++;
        here = was;
        const f0x = Math.sin(yaw0) * Math.cos(pitch0), f0y = -Math.sin(pitch0), f0z = Math.cos(yaw0) * Math.cos(pitch0);
        if (steering) {
          // ---- backing off: BACK_EASE_M a step, the way it came in. That is the path it swam, where one is
          // remembered that leads here (it may have come in turning: straight back along its length would then
          // clip the stone it came round); else straight back along its own length. Taken where the body is then
          // clear of a pinch, or at least no nearer stone and sand than it was. It keeps the way it points; only
          // where that does not fit the way back is it pointed as it was on the way in.
          const floor = Math.min(was, PINCH) - 1e-4;
          const N0 = deep.pathN, Q = deep.path;
          let o = (N0 - 1) * 6;
          if (N0 > 0 && Math.hypot(x0 - Q[o]!, y0 - Q[o + 1]!, z0 - Q[o + 2]!) <= D.PATH_BREAK_M) {
            let go: number = D.BACK_EASE_M, qyaw = yaw0, qpitch = pitch0, qroll = roll0;
            while (go > 0 && deep.pathN > 0) {
              o = (deep.pathN - 1) * 6;
              const dx = Q[o]! - s.x, dy = Q[o + 1]! - s.y, dz = Q[o + 2]! - s.z, dist = Math.hypot(dx, dy, dz);
              if (dist <= go) { s.x = Q[o]!; s.y = Q[o + 1]!; s.z = Q[o + 2]!; qyaw = Q[o + 3]!; qpitch = Q[o + 4]!; qroll = Q[o + 5]!; go -= dist; deep.pathN--; }
              else { const k = go / dist; s.x += dx * k; s.y += dy * k; s.z += dz * k; qyaw = qyaw + angleDelta(qyaw, Q[o + 3]!) * k; qpitch += (Q[o + 4]! - qpitch) * k; qroll += (Q[o + 5]! - qroll) * k; go = 0; }
            }
            let back = this.leastBoth();
            if (back < floor) {
              // The way it points does not fit the way back. It is turned toward how it pointed on the way in,
              // BACK_TURN a second at the most; and where even that does not fit yet, it turns where it is on this
              // step and backs on from the next. (Until 2026-12-22 it was pointed as it had been AT ONCE: fifteen
              // degrees in one step at a door jamb, after a metre backed along a curved path without turning.)
              const dyw = angleDelta(yaw0, qyaw), dpt = qpitch - pitch0, drl = qroll - roll0;
              const most = Math.max(Math.abs(dyw), Math.abs(dpt), Math.abs(drl)), lim = D.BACK_TURN * SIM.DT, k = most > lim ? lim / most : 1;
              s.yaw = yaw0 + dyw * k; s.pitch = pitch0 + dpt * k; s.roll = roll0 + drl * k;
              back = this.leastBoth();
              if (back < floor) {
                s.x = x0; s.y = y0; s.z = z0; deep.pathN = N0;
                back = this.leastBoth();
                // (and where it cannot turn that way where it is either, the path is not taken: straight back along
                // its own length, or eased, below. Pointing it as it was on the way in AT ONCE was the last resort
                // here until 2026-12-22, and at a rock in Moanara that was 102 degrees in one step.)
              }
              aligned = back >= floor;
            }
            if (back >= floor) { here = back; backedOff = true; }
            else { s.x = x0; s.y = y0; s.z = z0; s.yaw = yaw0; s.pitch = pitch0; s.roll = roll0; deep.pathN = N0; }
          }
          if (!backedOff) {
            s.x = x0 - f0x * D.BACK_EASE_M; s.y = Math.min(y0 - f0y * D.BACK_EASE_M, SIM.SURFACE_Y); s.z = z0 - f0z * D.BACK_EASE_M;
            const back = this.leastBoth();
            if (back >= floor) { here = back; backedOff = true; } else { s.x = x0; s.y = y0; s.z = z0; }
          }
          if (backedOff) { deep.backOffs++; if (!deep.backing) deep.wedgeBacks++; if (s.speed > D.BACK_OFF_SPEED) s.speed = D.BACK_OFF_SPEED; }
        }
        if (!backedOff) {
          // ---- eased: a centimetre a step whichever of three ways opens the most water round it: back along its
          // own length, straight up, or the way the stone it is touching points
          let mx = 0, my = 0, mz = 0;
          for (let i = 0; i < this.touchCount; i++) { mx += this.touchN[i * 3]!; my += this.touchN[i * 3 + 1]!; mz += this.touchN[i * 3 + 2]!; }
          const ml = Math.hypot(mx, my, mz);
          let bestX = x0, bestY = y0, bestZ = z0, best = was;
          for (let c = 0; c < 3; c++) {
            let cx = -f0x, cy = -f0y, cz = -f0z;
            if (c === 1) { cx = 0; cy = 1; cz = 0; } else if (c === 2) { if (ml < 0.2) continue; cx = mx / ml; cy = my / ml; cz = mz / ml; }
            s.x = x0 + cx * D.EASE_OUT_M; s.y = Math.min(y0 + cy * D.EASE_OUT_M, SIM.SURFACE_Y); s.z = z0 + cz * D.EASE_OUT_M;
            const least = this.leastBoth();
            if (least > best + 1e-5) { best = least; bestX = s.x; bestY = s.y; bestZ = s.z; }
          }
          s.x = bestX; s.y = bestY; s.z = bestZ;
          if (best > was) { here = best; deep.easedOut++; }
        }
        // ---- and of the turn this step made, the parts that can be made where the body now is
        // (not on a step on which it was turned toward the way it came in: the two would undo each other)
        if (!aligned && (yawa !== yaw0 || pitcha !== pitch0 || rolla !== roll0)) { const by = s.yaw, bp = s.pitch, br = s.roll; this.turnWhereFree(by, bp, br, by + angleDelta(yaw0, yawa), bp + (pitcha - pitch0), br + (rolla - roll0), Math.min(here, PINCH) - 1e-4); }
        solidLeast = this.leastSolid();
      } else { s.x = px; s.y = py; s.z = pz; s.yaw = yawa; s.pitch = pitcha; s.roll = rolla; s.wvx = pvx; s.wvy = pvy; s.wvz = pvz; }
    }
    if (solidLeast < PINCH && !backedOff) {
      // Still in a pinch, and going back to where it was is no better (or there is no step to go back on: a landing,
      // a launch): a body PUT in a pinch narrower than itself. The water it came through is behind it: it is backed
      // out along its own length until it is clear (never forward, never through). In play BACK_STEP_M a step.
      const fx = Math.sin(s.yaw) * Math.cos(s.pitch), fy = -Math.sin(s.pitch), fz = Math.cos(s.yaw) * Math.cos(s.pitch);
      const bx = s.x, by = s.y, bz = s.z;
      let freeAt = 0, freeLeast = 0;
      for (let b = 0.05; b <= D.BACK_OUT_M + 1e-9; b += 0.05) {
        s.x = bx - fx * b; s.y = by - fy * b; s.z = bz - fz * b;
        const least = this.leastSolid();
        if (least >= D.SKIN - 0.005) { freeAt = b; freeLeast = least; break; }
      }
      s.x = bx; s.y = by; s.z = bz;
      if (freeAt > 0) {
        let b = freeAt, least = freeLeast;
        if (started && freeAt > D.BACK_STEP_M) {
          // a short step back; not taken if it would leave the body deeper in stone than it is
          s.x = bx - fx * D.BACK_STEP_M; s.y = by - fy * D.BACK_STEP_M; s.z = bz - fz * D.BACK_STEP_M;
          const l2 = this.leastSolid();
          if (l2 >= solidLeast - 0.01) { b = D.BACK_STEP_M; least = l2; } else { b = 0; least = solidLeast; } // (in play nothing is moved the whole way at once)
        }
        if (b > 0) { s.x = bx - fx * b; s.y = by - fy * b; s.z = bz - fz * b; solidLeast = least; s.wvx = 0; s.wvy = 0; s.wvz = 0; deep.backOuts++; }
      }
    }
    if (started) {
      // ---- the path swum (the way back for a body that has to back off)
      const pinched = pinchedStep || solidLeast < PINCH || groundLeast < D.GROUND_PINCH;
      if (!pinched && !going && !backedOff) {
        // remembered: a pose every PATH_EVERY_M, from steps that ended clear
        let N = deep.pathN;
        const Q = deep.path, o = (N - 1) * 6;
        const gone = N === 0 ? 0 : Math.hypot(s.x - Q[o]!, s.y - Q[o + 1]!, s.z - Q[o + 2]!);
        if (gone > D.PATH_BREAK_M) { deep.pathN = 0; N = 0; } // (a leap, a reset, set down elsewhere: that path does not lead here)
        if (N === 0 || gone >= D.PATH_EVERY_M) {
          if (N === D.PATH_POSES) { Q.copyWithin(0, 6); deep.pathN = N - 1; }
          const w = deep.pathN * 6;
          Q[w] = s.x; Q[w + 1] = s.y; Q[w + 2] = s.z; Q[w + 3] = s.yaw; Q[w + 4] = s.pitch; Q[w + 5] = s.roll;
          deep.pathN++;
        }
      }
      // ---- whether the back-off goes on. Until the body is in clear water (BACK_CLEAR_M all round), as before; and,
      // since 2026-12-23, no longer than until it is out of the pinch AND the turn the player orders can be made from
      // where it now is (turnFits). (Waiting for clear water alone, a body pinched at the door of a pocket that has
      // none (the inside corner of the ruined wall in Moanara: leg, leg and a ridge) was backed along the whole of
      // its remembered path, which there hugs the wall it had been pressed against: 351 steps, 2.9 s, with its swim
      // thrown away on every one and its turn taken back toward the way it had come. 8.07 s to get away.)
      // A body let go that way and pinched again before it has been clear of stone could not in fact make its turn
      // from there: the back-off that follows goes BACK_MORE_M further than the last before it may be let go so
      // again, and the one after that further still. (Let go at the same place every time it hovers at the gap, let
      // go and pinched again 227 times in ten seconds: the sweep, Moanara, Full, leg A's north face at 60 degrees on
      // the burst, with a hand that changes its mind.)
      let keep = backedOff && here < D.BACK_CLEAR_M;
      if (backedOff) { if (!deep.backing) { deep.backedM = 0; deep.needM = deep.freed ? deep.lastBackedM + D.BACK_MORE_M : 0; } deep.backedM += D.BACK_EASE_M; }
      if (keep && deep.backedM >= deep.needM && here >= PINCH - 1e-4 && this.turnFits(orderRoll, orderPitch)) { keep = false; deep.freed = true; deep.freedBacks++; deep.lastBackedM = deep.backedM; }
      deep.backing = keep;
    }
    {
      // the water under the body is read for where it IS (after a hold, a back-off, an ease or the way back, the
      // push-outs' figure was of a pose that was given up)
      const B = D.BODY, P = this.placeBody();
      let g0 = Infinity;
      for (let i = 0; i < B.length; i++) { const g = P[i * 3 + 1]! - deep.world.groundAt(P[i * 3]!, P[i * 3 + 2]!) - B[i]![2]; if (g < g0) g0 = g; }
      groundLeast = g0;
    }
    if ((stone || bed) && s.y > SIM.SURFACE_Y) {
      s.y = SIM.SURFACE_Y;
      // (2026-12-25) lifted out of stone that slopes up out of the water and held down again by the surface, the body
      // was left in the slope (0.14 m of its nose inside the sea stack's flank for half a second at the burst's
      // pace, while the figure published said 0.05 m of water). The way out there is sideways.
      if (stone) solidLeast = this.pushOutLevel();
    }
    deep.solidClearM = solidLeast;
    deep.groundClearM = groundLeast;
    if (solidLeast >= D.BACK_CLEAR_M) { deep.freed = false; deep.lastBackedM = 0; }
    if (stone) { deep.pushes++; if (worst > deep.worstPenM) deep.worstPenM = worst; }
    if (bed) deep.bedPushes++;
  }

  /**
   * Held at the surface over stone that slopes up out of the water: the body is moved out of it SIDEWAYS (along the
   * level part of the way out of whichever sphere is deepest), PUSH_MAX_M a step at the most. Returns the least water
   * between the body and stone as it then stands. Stone that is level at the surface itself has no sideways way out
   * and is left to the next step.
   */
  private pushOutLevel(): number {
    const deep = this.deep!, s = this.state, D = DEEP_SIM, B = D.BODY, n = this.tmpN;
    let least = Infinity, left: number = D.PUSH_MAX_M;
    for (let it = 0; it <= D.PUSH_ITERS; it++) {
      const P = this.placeBody();
      let pen = 0, nx = 0, nz = 0;
      least = Infinity;
      for (let i = 0; i < B.length; i++) {
        const r = B[i]![2];
        const d = deep.world.solid(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!, n);
        if (d - r < least) least = d - r;
        const p = r + D.SKIN - d;
        if (p > pen) { pen = p; nx = n.x; nz = n.z; }
      }
      if (pen <= 1e-4 || it === D.PUSH_ITERS || left <= 1e-6) break;
      const hn = Math.hypot(nx, nz);
      if (hn < 0.15) break;
      const go = Math.min(pen / hn, left);
      s.x += (nx / hn) * go; s.z += (nz / hn) * go;
      left -= go;
      const vDotN = s.wvx * (nx / hn) + s.wvz * (nz / hn);
      if (vDotN < 0) { s.wvx -= (nx / hn) * vDotN; s.wvz -= (nz / hn) * vDotN; }
    }
    return least;
  }

  /** stone straight above the body within `reach` m (a roof): a leap from here would meet it */
  private roofAbove(reach: number): boolean {
    const deep = this.deep!, s = this.state, n = this.tmpN;
    const top = Math.min(SIM.SURFACE_Y, s.y + reach);
    for (let y = s.y + 0.5; y < top; y += 0.4) if (deep.world.solid(s.x, y, s.z, n) < 0.4) return true;
    return false;
  }

  /**
   * Tidewater 19 (opt-in path, 2026-12-25): would a flight that leaves the water at (x, y, z) with this velocity carry
   * any part of the body into stone before it is back in the water?
   *
   * A flight is ballistic and asked nothing of stone: until 08's sea stack there was no stone that stood out of the
   * water in the dolphin's own depth. At the stack's sloping flank at the burst's pace the stone's own push and
   * nose-ease satisfied the surface breach rule, the dolphin leapt, and flew through the stack's main rock for 1.3 s, a
   * metre above the water (candidate A, bay/swim.ts, 2026-12-25; the same leap made on purpose did it on the original
   * island too). So the arc is walked once, before the flight begins, with the body's own spheres set along it: the
   * nose on the arc going up; coming down both on the arc and laid flat (the player's form decides which, and it is
   * not known yet). The hang at the top of a high leap slows the clock, not the path, so the plain arc is the path.
   * The air asked for round the body grows from none where it leaves the water (it may be sliding along stone there,
   * and a leap AWAY from stone is still a leap) to ARC_CLEAR_M.
   */
  private arcMeetsStone(x: number, y: number, z: number, vx: number, vy: number, vz: number, gravity: number): boolean {
    const deep = this.deep!, D = DEEP_SIM, B = D.BODY, n = this.tmpN;
    const h = Math.hypot(vx, vz);
    if (h < 1e-6 && vy <= 0) return false;
    // (the body flies pointing the way it HEADS, which beside stone is not the way it is carried: a dolphin sliding
    // along a face with its nose toward it leaps almost straight up, and at the top its nose comes down INTO the face)
    const yaw = this.state.yaw, sy = Math.sin(yaw), cy = Math.cos(yaw), dt = D.ARC_STEP_S;
    let px = x, py = y, pz = z, v = vy;
    for (let t = 0; t <= D.ARC_MAX_S; t += dt) {
      const clear = D.ARC_CLEAR_M * Math.min(1, t / D.ARC_GROW_S);
      const tangent = clamp(-Math.atan2(v, h || 1e-6), -SIM.PITCH_MAX, SIM.PITCH_MAX);
      for (let k = 0; k < (v < 0 ? 2 : 1); k++) {
        const pitch = k === 0 ? tangent : VERB_SIM.FLAT_PITCH;
        const sp = Math.sin(pitch), cp = Math.cos(pitch);
        const fx = sy * cp, fy = -sp, fz = cy * cp, ux = sy * sp, uy = cp, uz = cy * sp;
        for (let i = 0; i < B.length; i++) {
          const b = B[i]!;
          if (deep.world.solid(px + fx * b[0] + ux * b[1], py + fy * b[0] + uy * b[1], pz + fz * b[0] + uz * b[1], n) < b[2] + clear) return true;
        }
      }
      if (py <= SIM.SURFACE_Y && v < 0) return false; // back in the water: from here the swim meets stone as it always does
      v -= gravity * dt; px += vx * dt; py += v * dt; pz += vz * dt;
    }
    return false;
  }

  /** a flight about to begin: refused (and counted) where its arc would pass through stone */
  private flightRefused(x: number, y: number, z: number, vx: number, vy: number, vz: number, gravity: number): boolean {
    if (!this.arcMeetsStone(x, y, z, vx, vy, vz, gravity)) return false;
    const deep = this.deep!, t = this.state.time;
    if (t - deep.arcRefusedAt > 0.25) deep.arcRefused++;
    deep.arcRefusedAt = t;
    return true;
  }

  // ------------------------------------------------------------------ the verb (opt-in)

  private static freshVerb(): VerbState {
    return {
      cruise: SIM.MAX_SPEED, formIn: 1, spinIn: 0, soft: false, float: true,
      launch: null,
      hopping: false,
      air: { on: false, hop: false, t: 0, vy0: 0, apexY: 0, apexed: false, spin: 0, form: 1 },
      airSeq: 0, apexSeq: 0,
      entry: { seq: 0, clean: true, hop: false, nose: 0, rollOff: 0, apexM: 0, spins: 0, airS: 0, speed: 0 },
      hopHold: 0, entryLevel: 0, launches: 0, hops: 0,
    };
  }

  /** Switch the verb's physics on or off. Off (the default) is the simulation exactly as it was. */
  setVerb(on: boolean): void {
    if (on && !this.verb) this.verb = SwimSim.freshVerb();
    else if (!on) this.verb = null;
  }

  /** The cruising speed for the player's surge tier (clamped to MAX_SPEED..CRUISE_MAX). */
  setVerbCruise(v: number): void {
    if (this.verb) this.verb.cruise = clamp(v, SIM.MAX_SPEED, VERB_SIM.CRUISE_MAX);
  }

  /**
   * A burst: turn upward and leave the water with vertical speed `vy` (clamped to what a real
   * dolphin does). False when it cannot happen (not swimming, already launching, under a roof).
   */
  launch(vy: number): boolean {
    const v = this.verb, s = this.state;
    if (!v || s.phase !== 'swim' || v.launch || v.hopping) return false;
    if (this.ceilAt && this.ceilAt(s.x, s.z) < 1e6) return false; // inside a cave: no leap
    if (this.deep && this.roofAbove(DEEP_SIM.ROOF_REACH_M)) { this.deep.roofRefused++; return false; } // under a roof: no leap
    const depth = Math.max(0, SIM.SURFACE_Y - s.y);
    const angle = VERB_SIM.LAUNCH_ANGLE;
    // a leap needs water to build in: from the surface it is a small one
    const room = VERB_SIM.LAUNCH_SHALLOW + (1 - VERB_SIM.LAUNCH_SHALLOW) * clamp(depth / VERB_SIM.LAUNCH_FULL_DEPTH, 0, 1);
    v.launch = {
      vy: clamp(vy * room, 0, VERB_SIM.EXIT_VY_MAX),
      angle,
      rise: clamp(depth / VERB_SIM.LAUNCH_RISE_S, VERB_SIM.LAUNCH_RISE_MIN, VERB_SIM.LAUNCH_RISE_MAX) / Math.sin(angle),
      pitch0: s.pitch,
      t: 0,
    };
    v.launches++;
    return true;
  }

  /** A skip (porpoising): out of the water in a low arc, keeping its speed and adding `boost`. */
  hop(boost: number): boolean {
    const v = this.verb, s = this.state;
    if (!v || s.phase !== 'swim' || v.launch || v.hopping) return false;
    if (SIM.SURFACE_Y - s.y > VERB_SIM.HOP_MAX_DEPTH) return false;
    if (this.ceilAt && this.ceilAt(s.x, s.z) < 1e6) return false;
    const hopSpeed = Math.min(s.speed + boost, Math.max(s.speed, Math.min(v.cruise + VERB_SIM.HOP_OVER, VERB_SIM.HOP_MAX_SPEED)));
    // (deep: not where the skip's arc would pass through stone)
    if (this.deep && this.flightRefused(s.x, Math.max(s.y, SIM.SURFACE_Y), s.z, Math.sin(s.yaw) * hopSpeed, VERB_SIM.HOP_VY, Math.cos(s.yaw) * hopSpeed, VERB_SIM.HOP_GRAVITY)) return false;
    s.speed = hopSpeed;
    v.hopping = true;
    s.vx = Math.sin(s.yaw) * s.speed;
    s.vz = Math.cos(s.yaw) * s.speed;
    s.vy = VERB_SIM.HOP_VY;
    s.y = Math.max(s.y, SIM.SURFACE_Y);
    this.beginAir(true);
    v.hops++;
    return true;
  }

  /** the low arc of a skip: ballistic, nose on the arc, landing with all of its speed */
  private stepHop(dt: number): void {
    const s = this.state, v = this.verb!, A = v.air, V = VERB_SIM;
    A.t += dt;
    s.vy -= V.HOP_GRAVITY * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    if (s.y > A.apexY) A.apexY = s.y;
    if (!A.apexed && s.vy <= 0) A.apexed = true;
    const h = Math.hypot(s.vx, s.vz) || 1e-6;
    s.pitch = clamp(-Math.atan2(s.vy, h), -SIM.PITCH_MAX, SIM.PITCH_MAX);
    s.roll -= s.roll * 2 * dt;
    s.wvx = s.vx; s.wvy = s.vy; s.wvz = s.vz;
    if (s.y <= SIM.SURFACE_Y && s.vy < 0) {
      v.entry = { seq: v.entry.seq + 1, clean: true, hop: true, nose: 0, rollOff: 0, apexM: A.apexY, spins: 0, airS: A.t, speed: h };
      s.y = SIM.SURFACE_Y;
      s.speed = h;
      s.pitch = 0;
      s.wvy = 0;
      v.hopHold = V.HOP_HOLD_S;
      v.hopping = false;
      A.on = false;
      if (!this.inWater(s.x, s.z)) { s.x -= s.vx * 0.2; s.z -= s.vz * 0.2; }
      if (this.deep) this.landInWater();
    }
  }

  /** Multiply the exit speed of the launch in progress (the reach, a rising swell), within the cap. */
  boostLaunch(f: number): void {
    const L = this.verb ? this.verb.launch : null;
    if (L) L.vy = Math.min(L.vy * f, VERB_SIM.EXIT_VY_MAX);
  }

  private beginAir(hop: boolean): void {
    const v = this.verb!, s = this.state;
    v.air = { on: true, hop, t: 0, vy0: s.vy, apexY: s.y, apexed: s.vy <= 0, spin: 0, form: 1 };
    v.airSeq++;
  }

  /** the climb of a launch: nose up, straight, fast; ballistic at the surface */
  private stepLaunch(dt: number): void {
    const s = this.state, v = this.verb!, L = v.launch!, V = VERB_SIM;
    L.t += dt;
    const target = -L.angle;
    s.pitch += clamp(target - s.pitch, -V.LAUNCH_PITCH_RATE * dt, V.LAUNCH_PITCH_RATE * dt);
    s.roll -= s.roll * Math.min(1, 6 * dt);
    const depth = SIM.SURFACE_Y - s.y;
    const exit = L.vy / Math.sin(L.angle);
    const want = exit + (L.rise - exit) * clamp(depth / V.LAUNCH_BLEND_M, 0, 1);
    s.speed += clamp(want - s.speed, -V.LAUNCH_ACCEL * dt, V.LAUNCH_ACCEL * dt);
    const cp = Math.cos(s.pitch);
    let vx = Math.sin(s.yaw) * cp * s.speed;
    let vz = Math.cos(s.yaw) * cp * s.speed;
    const vy = -Math.sin(s.pitch) * s.speed;
    let nx = s.x + vx * dt, nz = s.z + vz * dt;
    if (!this.inWater(nx, nz)) { nx = s.x; nz = s.z; vx = 0; vz = 0; } // against the shore the climb is straight up
    s.wvx = vx; s.wvy = vy; s.wvz = vz;
    const ny = s.y + vy * dt;
    if (ny > SIM.SURFACE_Y) {
      // the surface: a leap if it is going up fast enough, otherwise the dolphin has simply come up
      const span = Math.abs(target - L.pitch0);
      const turn = span > 1e-3 ? clamp(1 - Math.abs(target - s.pitch) / span, 0, 1) : 1;
      const outVy = L.vy * (V.LAUNCH_TURN_FLOOR + (1 - V.LAUNCH_TURN_FLOOR) * turn);
      v.launch = null;
      s.x = nx; s.z = nz;
      const h = outVy / Math.tan(L.angle);
      // (deep: a leap whose arc would pass through stone is not made: the dolphin has simply come up, beside the stone)
      if (outVy >= V.LAUNCH_MIN_AIR_VY && !(this.deep && this.flightRefused(nx, ny, nz, Math.sin(s.yaw) * h, outVy, Math.cos(s.yaw) * h, SIM.BREACH_GRAVITY))) {
        s.phase = 'air';
        s.vx = Math.sin(s.yaw) * h;
        s.vz = Math.cos(s.yaw) * h;
        s.vy = outVy;
        s.y = ny;
        s.breachCount += 1;
        this.beginAir(false);
      } else {
        s.y = SIM.SURFACE_Y;
        s.speed = Math.min(s.speed, v.cruise);
      }
      return;
    }
    const floor = (this.deep ? this.deep.world.groundAt(nx, nz) : -this.depthAt(nx, nz)) + SIM.SEABED_CLEAR;
    s.x = nx; s.z = nz;
    s.y = Math.max(ny, Math.min(floor, s.y));
    if (this.deep) this.clearSolids(); // the climb goes round stone, not through it
    if (L.t > V.LAUNCH_MAX_S) v.launch = null;
  }

  /** the air on the opt-in path: a breath at the top, a spin from a lean, a nose that follows the player's form */
  private stepAirVerb(dt: number): void {
    const s = this.state, v = this.verb!, V = VERB_SIM;
    if (!v.air.on) this.beginAir(false); // a leap begun the old way (speed and a steep climb)
    const A = v.air;
    A.t += dt;
    let d = dt;
    if (A.vy0 >= V.HANG_MIN_VY0) d = dt * (1 - V.HANG * Math.exp(-((s.vy / V.HANG_VY) ** 2)));
    s.vy -= SIM.BREACH_GRAVITY * d;
    s.x += s.vx * d;
    s.y += s.vy * d;
    s.z += s.vz * d;
    if (s.y > A.apexY) A.apexY = s.y;
    if (!A.apexed && s.vy <= 0) { A.apexed = true; v.apexSeq++; }

    // the nose: on the arc going up; coming down it follows the arc as far as the player's form allows
    const hSpeed = Math.hypot(s.vx, s.vz) || 1e-6;
    const tangent = clamp(-Math.atan2(s.vy, hSpeed), -SIM.PITCH_MAX, SIM.PITCH_MAX);
    const formIn = v.soft ? Math.max(v.formIn, Math.abs(v.spinIn) > 0.7 ? 0 : 1) : v.formIn;
    A.form += (clamp(formIn, 0, 1) - A.form) * (1 - Math.exp(-dt / V.FORM_TAU));
    s.pitch = s.vy > 0 ? tangent : V.FLAT_PITCH + (tangent - V.FLAT_PITCH) * A.form;

    // the spin: a lean turns the dolphin about its long axis; let go and it finishes the turn it is in
    {
      const TWO_PI = 2 * Math.PI;
      if (Math.abs(v.spinIn) > V.SPIN_ON) {
        const step = Math.sign(v.spinIn) * V.SPIN_RATE * dt;
        s.roll += step;
        A.spin += step;
      } else {
        const nearest = Math.round(s.roll / TWO_PI) * TWO_PI;
        const step = clamp(nearest - s.roll, -V.SPIN_RATE * dt, V.SPIN_RATE * dt);
        s.roll += step;
        A.spin += step;
      }
    }

    if (s.y <= SIM.SURFACE_Y && s.vy < 0) {
      const TWO_PI = 2 * Math.PI;
      const rollOff = Math.abs(s.roll - Math.round(s.roll / TWO_PI) * TWO_PI);
      const nose = Math.abs(tangent - s.pitch);
      const clean = nose <= V.CLEAN_NOSE && rollOff <= V.CLEAN_ROLL;
      const vIn = Math.hypot(s.vx, s.vy, s.vz);
      v.entry = {
        seq: v.entry.seq + 1, clean, hop: false, nose, rollOff, apexM: A.apexY,
        spins: Math.floor(Math.abs(A.spin) / TWO_PI + 0.12), airS: A.t, speed: vIn,
      };
      s.phase = 'swim';
      s.yaw = Math.atan2(s.vx, s.vz);
      s.splashed = true;
      const h = Math.hypot(s.vx, s.vz) || 1e-6;
      s.speed = vIn * (clean ? V.CLEAN_KEEP : V.FLAT_KEEP);
      if (clean) v.entryLevel = V.ENTRY_LEVEL_S;
      s.breachCooldown = SIM.BREACH_COOLDOWN_S;
      if (!clean) s.pitch = Math.min(s.pitch, 0.15);
      s.wvx = (s.vx / h) * s.speed;
      s.wvy = 0;
      s.wvz = (s.vz / h) * s.speed;
      s.roll = clamp(s.roll - Math.round(s.roll / TWO_PI) * TWO_PI, -SIM.ROLL_MAX, SIM.ROLL_MAX);
      A.on = false;
      if (!this.inWater(s.x, s.z)) {
        s.x -= s.vx * 0.2;
        s.z -= s.vz * 0.2;
      }
      if (this.deep) this.landInWater();
    }
  }

  /**
   * Tidewater 19 (opt-in path): a leap that comes down where the water is too shallow to swim in is brought
   * back along its own line to the last water it flew over. (Without this the dolphin is held where it fell
   * for good: every step from there is "out of the water" and is refused. Seen 2026-12-20 at the head of the
   * Moanara cove, where a swimmer's sea trial ends at the beach.)
   */
  private landInWater(): void {
    const s = this.state;
    if (this.inWater(s.x, s.z)) return;
    const h = Math.hypot(s.vx, s.vz);
    if (h < 1e-6) return;
    const ux = s.vx / h, uz = s.vz / h;
    for (let back = 0.25; back <= 40; back += 0.25) {
      if (this.inWater(s.x - ux * back, s.z - uz * back)) { s.x -= ux * back; s.z -= uz * back; this.deep!.landedBack++; return; }
    }
  }

  /**
   * cp05 analytic contact probe: heightfield normal by central differences
   * (fixed 1 m offset — deterministic) and the clearance along that normal
   * (planar-slope approximation (y − h)·n_y). Contact within CONTACT_PROBE
   * (× the exit hysteresis while already touching).
   */
  private contactAt(x: number, y: number, z: number, threshold: number, ground?: (x: number, z: number) => number): ContactInfo | null {
    const th = ground ?? this.th!;
    const e = SIM.CONTACT_NORMAL_EPS;
    const h = th(x, z);
    let nx = th(x - e, z) - th(x + e, z);
    let nz = th(x, z - e) - th(x, z + e);
    let ny = 2 * e;
    const len = Math.hypot(nx, ny, nz);
    nx /= len;
    ny /= len;
    nz /= len;
    const d = (y - h) * ny;
    return d < threshold ? { nx, ny, nz, d } : null;
  }

  step(intent: SwimIntent, dt = SIM.DT): void {
    const s = this.state;
    s.time += dt;
    s.splashed = false;
    if (s.breachCooldown > 0) s.breachCooldown = Math.max(0, s.breachCooldown - dt);

    if (s.phase === 'air') {
      if (this.verb) this.stepAirVerb(dt);
      else this.stepAir(dt);
      return;
    }
    const verb = this.verb;
    if (verb) {
      if (verb.hopHold > 0) verb.hopHold = Math.max(0, verb.hopHold - dt);
      if (verb.entryLevel > 0) {
        // a clean entry carves a shallow arc: the nose comes level quickly unless the player is steering it down
        verb.entryLevel = Math.max(0, verb.entryLevel - dt);
        if (intent.pitch < 0.15 && s.pitch > 0) s.pitch -= s.pitch * Math.min(1, VERB_SIM.ENTRY_LEVEL_K * dt);
      }
      if (verb.launch) { this.stepLaunch(dt); return; }
      if (verb.hopping) { this.stepHop(dt); return; }
    }

    // Tidewater 19 (opt-in): is the body in the deep layer, is the descent deliberate, and how close to
    // the bed may it go. With `deep` null, `clear` is SEABED_CLEAR and everything below is as it was.
    const deep = this.deep;
    let clear: number = SIM.SEABED_CLEAR;
    let groundAt: ((x: number, z: number) => number) | undefined;
    if (deep) {
      const below = SIM.SURFACE_Y - s.y;
      if (!deep.on && below > DEEP_SIM.LAYER_ON_M) deep.on = true;
      else if (deep.on && below < DEEP_SIM.LAYER_OFF_M) deep.on = false;
      // A descent is deliberate when the nose has been ordered down for a moment and the player is not squatting:
      // a squat (and for a waist-up player the fold that IS the squat) tips the trunk forward on its way down, and
      // that passing lean is no order to go to the bed.
      deep.downS = intent.pitch > 0.15 && intent.depthTrim <= 0 && !intent.autopilot ? deep.downS + dt : 0;
      const deliberate = deep.downS > DEEP_SIM.DELIBERATE_S;
      deep.relax = deep.on || deliberate ? 1 : Math.max(0, deep.relax - dt / DEEP_SIM.RELAX_S);
      deep.lostS = deep.on && intent.autopilot ? deep.lostS + dt : 0;
      clear = SIM.SEABED_CLEAR + (DEEP_SIM.SKIM_CLEAR - SIM.SEABED_CLEAR) * deep.relax;
      groundAt = deep.world.groundAt;
    }

    const yaw0 = s.yaw, pitch0 = s.pitch, roll0 = s.roll;
    // step-start position (cp05: actual-displacement speed for anti-wedge)
    const px0 = s.x;
    const py0 = s.y;
    const pz0 = s.z;

    // --- attitude ---
    const levelK = intent.autopilot
      ? 1 / SIM.AUTOPILOT_LEVEL_TAU
      : SIM.AUTOLEVEL[this.assist];
    s.pitch += intent.pitch * SIM.PITCH_RATE * dt;
    if (Math.abs(intent.pitch) < 0.15 || intent.autopilot) s.pitch -= s.pitch * levelK * dt;
    s.pitch = clamp(s.pitch, -SIM.PITCH_MAX, SIM.PITCH_MAX);
    // (Only while the descent is deliberate or the body is in the deep layer, and for RELAX_S after: with nothing
    // asked, the nose is never touched, so ordinary swimming over a shelving bed or up a beach is what it was.)
    if (deep && deep.relax > 0 && s.pitch > -DEEP_SIM.FLARE_UP_MAX) {
      // the flare: as the water under the body runs out the nose may point down only in proportion, so
      // a held dive ends level along the bed (and follows it down a slope) instead of nose first in the sand
      // At the skimming line itself the nose may point as far down as the bed ahead falls away (and must
      // come up as it rises), so the body follows a slope instead of hunting above it.
      const ahead = Math.max(DEEP_SIM.FLARE_AHEAD_MIN, s.speed * DEEP_SIM.FLARE_AHEAD_S);
      const g0 = groundAt!(s.x, s.z);
      const g1 = groundAt!(s.x + Math.sin(s.yaw) * ahead * 0.5, s.z + Math.cos(s.yaw) * ahead * 0.5);
      const g2 = groundAt!(s.x + Math.sin(s.yaw) * ahead, s.z + Math.cos(s.yaw) * ahead);
      const slope = Math.atan2(g0 - Math.max(g1, g2), ahead * (g1 > g2 ? 0.5 : 1)); // + = the bed falls away ahead
      const k = clamp((s.y - Math.max(g0, g1) - clear) / DEEP_SIM.FLARE_M, 0, 1);
      const maxDown = clamp(slope, -DEEP_SIM.FLARE_UP_MAX, SIM.PITCH_MAX) * (1 - k) + SIM.PITCH_MAX * k;
      if (s.pitch > maxDown) s.pitch = Math.max(maxDown, s.pitch - DEEP_SIM.FLARE_RATE * dt);
    }

    // bank: spring toward auto-bank + manual-roll target (Track E merge:
    // BANK_AUTO_MAX at any deflection, up to ROLL_MAX at full deflection),
    // slew-limited by ROLL_RATE. Autopilot levels to zero.
    const rIn = intent.autopilot ? 0 : clamp(intent.roll, -1, 1);
    const bankTarget =
      Math.sign(rIn) *
      (SIM.BANK_AUTO_MAX * Math.abs(rIn) + (SIM.ROLL_MAX - SIM.BANK_AUTO_MAX) * rIn * rIn);
    const bankK = 1 - Math.exp(-dt / SIM.BANK_TAU);
    let bankStep = (bankTarget - s.roll) * bankK;
    bankStep = clamp(bankStep, -SIM.ROLL_RATE * dt, SIM.ROLL_RATE * dt);
    s.roll = clamp(s.roll + bankStep, -SIM.ROLL_MAX, SIM.ROLL_MAX);

    // banking right (roll+) turns right; yaw authority is speed-shaped:
    // agile slow (140°/s full bank), wide fast (90°/s at cruise+)
    const authority =
      SIM.TURN_AUTHORITY_LOW +
      (SIM.TURN_AUTHORITY_CRUISE - SIM.TURN_AUTHORITY_LOW) * clamp(s.speed / SIM.MAX_SPEED, 0, 1);
    s.yaw += s.roll * authority * dt;

    // --- propulsion: impulse, hold thrust and glide (CP10 controls pass) ---
    // Sustained speed is governed (cruise 5 / burst 9). Everything that ARRIVES at a cap does
    // so on a curve, and everything that finds itself above a cap (charge released, breach
    // re-entry, a tail-stroke lunge) bleeds back down — the speed never steps.
    // (the verb: cruise rises with the surge tier, and a run of skips may hold speed above it)
    const cruise = verb ? verb.cruise : SIM.MAX_SPEED;
    const cap = Math.max(intent.burst ? SIM.BURST_MAX_SPEED : SIM.MAX_SPEED, cruise) + (verb && verb.hopHold > 0 ? Math.max(0, Math.min(VERB_SIM.HOP_OVER, VERB_SIM.HOP_MAX_SPEED - cruise)) : 0);
    if (intent.kicks > 0) {
      const amp = SIM.KICK_AMP_FLOOR + (1 - SIM.KICK_AMP_FLOOR) * clamp(intent.kickAmp, 0, 1);
      s.surge += intent.kicks * SIM.KICK_IMPULSE * amp;
      s.kickCount += intent.kicks;
    }
    const surgeOut = s.surge * (dt / SIM.SURGE_ATTACK_TAU);
    s.surge -= surgeOut;
    // a tail stroke may carry the dolphin a little past the sustained cap (the tap-lunge), never further
    s.speed = Math.min(s.speed + surgeOut, Math.max(s.speed, cap + SIM.TAP_OVERSHOOT));
    const swim = clamp(intent.swim ?? 0, 0, 1);
    if (swim > 0 && !intent.brake) {
      // hold-to-swim: thrust toward the held target (analog: SWIM_MIN_FRAC..1 × cruise), fading
      // over the last SWIM_TAPER m/s so arrival at the target is a curve, not a clamp
      const target = cruise * (SIM.SWIM_MIN_FRAC + (1 - SIM.SWIM_MIN_FRAC) * swim);
      const a = SIM.SWIM_ACCEL * (0.6 + 0.4 * swim);
      // the drag-balance term makes the equilibrium land ON the target (thrust = drag there)
      const headroom = clamp((target - s.speed) / SIM.SWIM_TAPER + target / (SIM.GLIDE_TAU * a), 0, 1);
      s.speed += a * headroom * dt;
    }
    if (intent.burst) s.speed = Math.min(s.speed + SIM.BURST_ACCEL * dt, Math.max(s.speed, SIM.BURST_MAX_SPEED));
    s.speed -= s.speed * (dt / SIM.GLIDE_TAU); // proportional drag — the glide
    if (s.speed > cap) s.speed += (cap - s.speed) * (1 - Math.exp(-dt / SIM.OVERSPEED_TAU)); // bleed, never step
    if (intent.brake) {
      // exponential decel: cruise → < 0.5 m/s in ~0.8 s; below MIN_CONTROL_SPEED
      // this is the hover state (full rotation authority remains)
      s.speed -= s.speed * Math.min(1, dt / SIM.BRAKE_TAU);
    } else if (this.assist === 'full' && !intent.autopilot && s.speed < SIM.DRIFT_SPEED) {
      s.speed += ((SIM.DRIFT_SPEED - s.speed) * dt) / SIM.DRIFT_TAU; // never strands
    }
    s.speed = clamp(s.speed, 0, verb ? Math.max(SIM.BURST_MAX_SPEED + SIM.TAP_OVERSHOOT, cap) : SIM.BURST_MAX_SPEED + SIM.TAP_OVERSHOOT);

    // --- velocity chases facing (Track E: body leads, velocity follows) ---
    const cp = Math.cos(s.pitch);
    const dx = Math.sin(s.yaw) * cp * s.speed;
    const dz = Math.cos(s.yaw) * cp * s.speed;
    let trimSink = intent.depthTrim * SIM.TRIM_SPEED;
    // the verb: a squat's sink eases out by DIVE_MAX_M (nothing is gained by holding it, and a leap from the sea bed is late)
    if (verb && intent.depthTrim > 0) trimSink *= clamp((VERB_SIM.DIVE_MAX_M - (SIM.SURFACE_Y - s.y)) / VERB_SIM.DIVE_EASE_M, 0, 1);
    let dy = -Math.sin(s.pitch) * s.speed - trimSink;
    if (verb && verb.float && intent.depthTrim <= 0 && Math.abs(intent.pitch) < 0.15 && !intent.autopilot && !(deep && deep.on)) {
      // the verb: a standing player's dolphin drifts back up to cruising depth (never stranded deep)
      const below = SIM.SURFACE_Y - VERB_SIM.FLOAT_DEPTH - s.y;
      if (below > 0) dy += VERB_SIM.FLOAT_UP * Math.min(1, below / VERB_SIM.FLOAT_BAND);
    }
    // (deep: nobody is steering and has not been for a while: the dolphin comes up out of the layer by itself)
    if (deep && deep.on && deep.lostS > DEEP_SIM.LOST_RISE_S) dy += DEEP_SIM.LOST_RISE;
    const dmag = Math.hypot(dx, dy, dz);
    const tau = velFollowTau(s.speed);
    const k = 1 - Math.exp(-dt / tau);
    if (dmag < 1e-9) {
      s.wvx = 0; s.wvy = 0; s.wvz = 0;
    } else {
      const dux = dx / dmag, duy = dy / dmag, duz = dz / dmag;
      const vlen = Math.hypot(s.wvx, s.wvy, s.wvz);
      let cux = dux, cuy = duy, cuz = duz;
      if (vlen > 1e-9) {
        cux = s.wvx / vlen; cuy = s.wvy / vlen; cuz = s.wvz / vlen;
      }
      // normalized lerp of direction (≈ slerp at chase angles), magnitude
      // authoritative from the speed model
      let mx = cux + (dux - cux) * k;
      let my = cuy + (duy - cuy) * k;
      let mz = cuz + (duz - cuz) * k;
      const mlen = Math.hypot(mx, my, mz);
      if (mlen < 1e-6) { mx = dux; my = duy; mz = duz; }
      else { mx /= mlen; my /= mlen; mz /= mlen; }
      s.wvx = mx * dmag; s.wvy = my * dmag; s.wvz = mz * dmag;
    }

    // --- cp05 terrain contact (region only; analytic heightfield — the
    // camera's BVH never enters the sim, §6 determinism law). Slide, not
    // stop: the into-surface component of the chase velocity is removed
    // every contact step (the chase re-aims at facing, so pressing into a
    // wall becomes a glide along it); the one-time entry impact scrubs
    // tangential speed to 85 %; a capped pitch nudge eases the nose away
    // while yaw stays fully under player control (Track E §14).
    let wedgeEscape: { x: number; y: number; z: number } | null = null;
    if (this.th) {
      // (deep: the bed is met at the skimming clearance, and it is the bed, not a roof above it)
      const probe = deep ? clear : SIM.CONTACT_PROBE;
      const threshold = this.inContact
        ? probe * SIM.CONTACT_EXIT_FACTOR
        : probe;
      const c = this.contactAt(s.x, s.y, s.z, threshold, groundAt);
      if (c) {
        const vDotN = s.wvx * c.nx + s.wvy * c.ny + s.wvz * c.nz;
        if (vDotN < 0) {
          const preMag = Math.hypot(s.wvx, s.wvy, s.wvz);
          s.wvx -= c.nx * vDotN;
          s.wvy -= c.ny * vDotN;
          s.wvz -= c.nz * vDotN;
          if (!this.inContact && -vDotN > SIM.CONTACT_ENTRY_MIN) {
            // entry impact: keep 85 % of the tangential component
            s.wvx *= SIM.CONTACT_KEEP;
            s.wvy *= SIM.CONTACT_KEEP;
            s.wvz *= SIM.CONTACT_KEEP;
            let mag = Math.hypot(s.wvx, s.wvy, s.wvz);
            if (mag < 1e-6 && preMag > 1e-6) {
              // near-perpendicular impact: deterministic tangential seed
              // (up, then facing, projected onto the surface tangent) so a
              // head-on hit deflects into a slide instead of a dead stop
              const seeds: [number, number, number][] = [
                [0, 1, 0],
                [Math.sin(s.yaw), 0, Math.cos(s.yaw)],
                [1, 0, 0],
              ];
              for (const [sx, sy, sz] of seeds) {
                const dot = sx * c.nx + sy * c.ny + sz * c.nz;
                const tx = sx - c.nx * dot;
                const ty = sy - c.ny * dot;
                const tz = sz - c.nz * dot;
                const tl = Math.hypot(tx, ty, tz);
                if (tl > 1e-6) {
                  mag = preMag * SIM.CONTACT_KEEP;
                  s.wvx = (tx / tl) * mag;
                  s.wvy = (ty / tl) * mag;
                  s.wvz = (tz / tl) * mag;
                  break;
                }
              }
            }
            // the scalar speed model follows the impact (deceleration is
            // real, and the chase never re-injects the lost energy)
            s.speed = Math.min(s.speed, Math.max(mag, s.speed * SIM.CONTACT_KEEP));
          }
          // pitch-away nudge (≤ CONTACT_PITCH_RATE), only while the nose
          // points into the surface; yaw untouched
          const fCos = Math.cos(s.pitch);
          const fDotN =
            Math.sin(s.yaw) * fCos * c.nx - Math.sin(s.pitch) * c.ny + Math.cos(s.yaw) * fCos * c.nz;
          if (fDotN < 0) {
            const eps = 1e-3;
            const at = (p: number) =>
              Math.sin(s.yaw) * Math.cos(p) * c.nx - Math.sin(p) * c.ny + Math.cos(s.yaw) * Math.cos(p) * c.nz;
            const grad = at(s.pitch + eps) - at(s.pitch - eps);
            const dir = grad > 0 ? 1 : -1;
            s.pitch = clamp(
              s.pitch + dir * SIM.CONTACT_PITCH_RATE * dt,
              -SIM.PITCH_MAX,
              SIM.PITCH_MAX,
            );
          }
        }
        this.inContact = true;
      } else {
        this.inContact = false;
      }

      // --- anti-wedge (cp05 §6): probes fore/aft/lateral collect local
      // contact normals; two normals > 60° apart at low actual speed for
      // > 1 s → a 0.5 m/s escape nudge along the mean open direction,
      // held until the multi-contact clears (never traps the player).
      if (this.lastDispSpeed < SIM.WEDGE_SPEED || this.wedgeT > 0) {
        const sy = Math.sin(s.yaw);
        const cy = Math.cos(s.yaw);
        const o = SIM.WEDGE_PROBE_OFFSET;
        const probePts: [number, number][] = [
          [s.x, s.z],
          [s.x + sy * o, s.z + cy * o],
          [s.x - sy * o, s.z - cy * o],
          [s.x + cy * o, s.z - sy * o],
          [s.x - cy * o, s.z + sy * o],
        ];
        const normals: ContactInfo[] = [];
        for (const [px, pz] of probePts) {
          const pc = this.contactAt(px, s.y, pz, probe, groundAt);
          if (pc) normals.push(pc);
        }
        // (deep: every piece of stone the body was touching on the last step is a wall of the wedge too)
        if (deep && deep.touching) for (let i = 0; i < this.touchCount; i++) normals.push({ nx: this.touchN[i * 3]!, ny: this.touchN[i * 3 + 1]!, nz: this.touchN[i * 3 + 2]!, d: 0 });
        let separated = false;
        for (let a = 0; a < normals.length && !separated; a++) {
          for (let b = a + 1; b < normals.length; b++) {
            const na = normals[a]!;
            const nb = normals[b]!;
            if (na.nx * nb.nx + na.ny * nb.ny + na.nz * nb.nz < SIM.WEDGE_MIN_ANGLE_COS) {
              separated = true;
              break;
            }
          }
        }
        if (separated && this.lastDispSpeed < SIM.WEDGE_SPEED) {
          this.wedgeT += dt;
        } else if (!separated) {
          this.wedgeT = 0;
        }
        if (this.wedgeT > SIM.WEDGE_TIME_S && normals.length > 0) {
          let mx2 = 0;
          let my2 = 0;
          let mz2 = 0;
          for (const nrm of normals) {
            mx2 += nrm.nx;
            my2 += nrm.ny;
            mz2 += nrm.nz;
          }
          const ml = Math.hypot(mx2, my2, mz2);
          if (ml > 1e-6) {
            wedgeEscape = {
              x: (mx2 / ml) * SIM.WEDGE_NUDGE,
              y: (my2 / ml) * SIM.WEDGE_NUDGE,
              z: (mz2 / ml) * SIM.WEDGE_NUDGE,
            };
          }
        }
      } else {
        this.wedgeT = 0;
      }
    }

    // Tidewater 19 (opt-in): the ruins. Velocity into stone a body sphere is touching is removed.
    if (deep) this.touchSolids(intent, dt, dx, dy, dz);

    // step velocity (containment modifies the step's copy, as the dolphin
    // original did with its per-step velocity)
    let vx = s.wvx;
    let vy = s.wvy;
    let vz = s.wvz;
    if (wedgeEscape) {
      vx += wedgeEscape.x;
      vy += wedgeEscape.y;
      vz += wedgeEscape.z;
    }

    // --- containment current: the water pushes back near the shore ---
    const sd = this.shoreDistance(s.x, s.z);
    if (sd < this.band) {
      const t = clamp(1 - sd / this.band, 0, 1);
      // inward gradient by central differences on the SDF
      const e = 2;
      const gx = this.shoreDistance(s.x + e, s.z) - this.shoreDistance(s.x - e, s.z);
      const gz = this.shoreDistance(s.x, s.z + e) - this.shoreDistance(s.x, s.z - e);
      const gl = Math.hypot(gx, gz) || 1;
      const nx = gx / gl;
      const nz = gz / gl;
      const push = SIM.SHORE_PUSH * t * t;
      vx += nx * push * dt * 60; // frame-rate-neutral: dt·60 ≈ per-frame push at 60 fps
      vz += nz * push * dt * 60;
      // damp the outward velocity component progressively (soft, no wall)
      const out = -(vx * nx + vz * nz);
      if (out > 0) {
        const damp = Math.min(1, t * t * 2.2 * dt * 10);
        vx += nx * out * damp;
        vz += nz * out * damp;
      }
      if (this.assist === 'full') {
        // gentle heading bias away from the shore
        const inwardYaw = Math.atan2(nx, nz);
        s.yaw += angleDelta(s.yaw, inwardYaw) * SIM.SHORE_YAW_ASSIST * t * t * dt;
      }
    }

    // --- breach eligibility: crossing the surface fast, nose up ---
    const nextY = s.y + vy * dt;
    if (
      nextY > SIM.SURFACE_Y &&
      s.pitch < -0.35 && // pitch− = nose up
      s.speed >= SIM.BREACH_MIN_SPEED &&
      vy >= SIM.BREACH_MIN_VY &&
      s.breachCooldown === 0 &&
      // (deep: against stone a breach is the player's to ask for: the stone's own push and nose-ease do not make one)
      !(deep && intent.pitch > -DEEP_SIM.STEER_MIN && (deep.touching || (deep.last.sphere >= 0 && s.time - deep.last.t < DEEP_SIM.UNASKED_S))) &&
      // (deep: and not where the flight would pass through stone: the body stays in the water, against it)
      !(deep && this.flightRefused(s.x + vx * dt, nextY, s.z + vz * dt, vx, vy, vz, SIM.BREACH_GRAVITY))
    ) {
      s.phase = 'air';
      s.vx = vx;
      s.vy = vy;
      s.vz = vz;
      s.breachCount += 1;
      s.x += vx * dt;
      s.y = nextY;
      s.z += vz * dt;
      return;
    }

    // --- integrate with soft vertical clamps ---
    let nx2 = s.x + vx * dt;
    let nz2 = s.z + vz * dt;
    let ny2 = nextY;
    // cp09: inside a cave the ceiling is the interior roof (CEIL_CLEAR held
    // below it, the seabed-clearance law mirrored upward); open water keeps
    // the cp01 surface ceiling exactly (ceilingAt is +Infinity there)
    let ceiling: number = SIM.SURFACE_Y;
    let caveCeiling = false;
    if (this.ceilAt) {
      const c = this.ceilAt(nx2, nz2) - SIM.CEIL_CLEAR;
      if (c < ceiling) {
        ceiling = c;
        caveCeiling = true;
      }
    }
    if (ny2 > ceiling) ny2 = s.y + (ceiling - s.y) * Math.min(1, dt * 8); // soft surface spring
    // (deep: the bed under the body, not the top of whatever stands over it; `clear` is SEABED_CLEAR unless relaxed)
    const bed = deep ? Math.min(0, groundAt!(nx2, nz2)) : -this.depthAt(nx2, nz2);
    const floor = bed + clear;
    if (ny2 < floor) ny2 = s.y + (floor - s.y) * Math.min(1, dt * 8);
    if (this.assist === 'full') {
      let assistFloor = bed * SIM.ASSIST_DEPTH_FRAC;
      // (deep: a deliberate descent, or a body already in the deep layer, is let down to the bed's own clearance)
      if (deep) assistFloor += (floor - assistFloor) * deep.relax;
      // cp09: under a cave ceiling the assist depth rule must never press
      // the dolphin into the roof — cap it below the ceiling clamp
      if (caveCeiling && assistFloor > ceiling - 0.8) assistFloor = ceiling - 0.8;
      if (ny2 < assistFloor) ny2 = s.y + (assistFloor - s.y) * Math.min(1, dt * 6);
    }

    // --- absolute guarantee: never leave the water (soft slide) ---
    if (!this.inWater(nx2, nz2)) {
      if (this.inWater(nx2, s.z)) {
        nz2 = s.z; // slide along x
      } else if (this.inWater(s.x, nz2)) {
        nx2 = s.x; // slide along z
      } else {
        nx2 = s.x;
        nz2 = s.z; // last resort: hold (one-frame displacement, band prevents jolts)
      }
      s.speed *= 1 - Math.min(0.5, dt * 4); // scrub a little energy, smoothly
    }
    s.x = nx2;
    s.y = ny2;
    s.z = nz2;
    // (steering: the player is ordering a turn or a pitch; a body that has lost its player is not. Once it is backing
    // off, half as much keeps it going: an order that hovers at the threshold does not start and stop it)
    if (deep) this.clearSolids(px0, py0, pz0, yaw0, pitch0, roll0, !intent.autopilot && Math.max(Math.abs(intent.roll), Math.abs(intent.pitch)) > DEEP_SIM.STEER_MIN * (deep.backing ? 0.5 : 1), intent.roll, intent.pitch); // no part of the body is left in stone or in the bed
    this.lastDispSpeed = Math.hypot(s.x - px0, s.y - py0, s.z - pz0) / dt;
  }

  private stepAir(dt: number): void {
    const s = this.state;
    s.vy -= SIM.BREACH_GRAVITY * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    // attitude follows the arc (nose traces the ballistic tangent)
    const hSpeed = Math.hypot(s.vx, s.vz) || 1e-6;
    s.pitch = clamp(-Math.atan2(s.vy, hSpeed), -SIM.PITCH_MAX, SIM.PITCH_MAX);
    s.roll -= s.roll * 2 * dt;
    if (s.y <= SIM.SURFACE_Y && s.vy < 0) {
      s.phase = 'swim';
      s.speed = Math.hypot(s.vx, s.vy, s.vz) * SIM.BREACH_REENTRY_KEEP;
      s.yaw = Math.atan2(s.vx, s.vz);
      s.splashed = true;
      s.breachCooldown = SIM.BREACH_COOLDOWN_S;
      // re-seed the chase velocity along the travel direction (no lag pop)
      const h = Math.hypot(s.vx, s.vz) || 1e-6;
      s.wvx = (s.vx / h) * s.speed;
      s.wvy = 0;
      s.wvz = (s.vz / h) * s.speed;
      // keep containment honest even on re-entry
      if (!this.inWater(s.x, s.z)) {
        // re-enter where we left the water: walk back along the arc
        s.x -= s.vx * 0.2;
        s.z -= s.vz * 0.2;
      }
    }
  }
}

/** VEL_FOLLOW_TAU(v): floor 0.25 s < 2 m/s, 0.35 s at cruise, 0.55 s at
 *  burst — shaping [DERIVED] within Track E's 0.2–0.7 range. */
function velFollowTau(speed: number): number {
  if (speed <= 2) return SIM.VEL_FOLLOW_TAU_FLOOR;
  if (speed <= SIM.MAX_SPEED) {
    const t = (speed - 2) / (SIM.MAX_SPEED - 2);
    return SIM.VEL_FOLLOW_TAU_FLOOR + (SIM.VEL_FOLLOW_TAU_CRUISE - SIM.VEL_FOLLOW_TAU_FLOOR) * t;
  }
  const t = clamp(
    (speed - SIM.MAX_SPEED) / (SIM.BURST_MAX_SPEED - SIM.MAX_SPEED), 0, 1,
  );
  return SIM.VEL_FOLLOW_TAU_CRUISE + (SIM.VEL_FOLLOW_TAU_BURST - SIM.VEL_FOLLOW_TAU_CRUISE) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), hi);
}

/** shortest signed angular difference a→b in radians */
function angleDelta(a: number, b: number): number {
  let d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
