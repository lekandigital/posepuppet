// Simple damage (18 Flight, Phase 2). Pure numbers; tested in test/arcade/flight/damage.ts.
//
// Lekan asked for much less than the research proposes (DR-WT-08 describes a graph of components):
// collision, a hard arrival, overspeed, overstress, an engine that gives less when hurt, controls
// that do less when she is badly hurt, a failure that can be recovered from, and Arcade kinder
// than Realistic. No part comes off, nothing is deformed, nothing leaks: two numbers and two
// short-lived ones.
//
//   airframe  0 sound .. 1 broken   what collisions, hard arrivals and flutter leave behind.
//                                   Controls do less, she drags more, and her structure takes less
//   engine    0 sound .. 1 dead     what a hard arrival or over-revving in a dive leaves behind.
//                                   It gives less power
//   stress    0 .. 1                load above the limit, WHILE it lasts. It builds faster the further
//                                   over she is, and goes away within a second or two of easing off.
//                                   At 1 the structure fails. This is War Thunder's published rule
//                                   (update 2.37, July 2024): a wing fails only after time above the
//                                   limit, and the overload "does not accumulate during the flight and
//                                   is reset when normal overloads are reached"
//   flutter   0 .. 1                the same for speed above the limit
//
// What a preset changes is published too (War Thunder's difficulty block): in Arcade a manoeuvre
// cannot break the structure and there is no flutter; in Realistic both are on. Everything else here
// (the limits themselves, the rates, how much a hard arrival costs) is this project's [E]: the
// research found no structural limit, never-exceed speed or impact tolerance for any of the three
// racers and says they "must remain unknown". The limits are chosen from what the aircraft were
// built to do (pylon turns at about six g; a dive margin over a top speed they reached level).
//
// When she fails she is not reset: 04's own mishap is raised (she lies where she is, then the launch
// has her back on her mooring), which is the recovery the game already has. Damage is mended at the
// mooring and nowhere else.

import { aero, type Airframe } from '../craft/seaplane/FlightPhysics';
import { clamp } from './vec';

const RHO = 1.225;

/** what her structure is given for [E] */
export interface Structure {
  /** the load, g, she may hold for as long as she likes: positive and negative */
  gLimit: number; gNeg: number;
  /** the speed she must not exceed, as a multiple of the top speed she reached level */
  vneOverTop: number;
}

// The racers turned pylons at about six g and were built for one race; the M.33 was a 1925 wooden
// flying boat whose wing gave trouble at speed (04's record: she was "eased for her engine and her wing").
export const STRUCTURE: Record<string, Structure> = {
  m33: { gLimit: 5.5, gNeg: -2.5, vneOverTop: 1.22 },
  s6b: { gLimit: 7.5, gNeg: -3, vneOverTop: 1.18 },
  mc72: { gLimit: 7.5, gNeg: -3, vneOverTop: 1.16 },
};

/** what a simulation preset makes of damage */
export interface DamageRules {
  /** a manoeuvre can break her; speed can (War Thunder: both off in Arcade, on in Realistic) */
  overstress: boolean; flutter: boolean;
  /** how much of a collision or a hard arrival she keeps (the research's range for Arcade: 0.35 to 0.75 of Realistic) */
  impact: number;
  /** over-revving the engine in a dive hurts it */
  overRev: boolean;
}
export const DAMAGE_RULES: Record<'arcade' | 'realistic', DamageRules> = {
  arcade: { overstress: false, flutter: false, impact: 0.5, overRev: false },
  realistic: { overstress: true, flutter: true, impact: 1, overRev: true },
};

export interface DamageState {
  airframe: number; engine: number;
  stress: number; flutter: number;
  /** she has broken up (the sortie's mishap is raised once) */
  failed: boolean;
  /** why, in the game's words */
  why: string;
  /** read-outs: the load and the speed as shares of their limits */
  gShare: number; speedShare: number;
  /** told once each: straining, fluttering */
  warnedStress: boolean; warnedFlutter: boolean;
}
export function damageState(): DamageState {
  return { airframe: 0, engine: 0, stress: 0, flutter: 0, failed: false, why: '', gShare: 0, speedShare: 0, warnedStress: false, warnedFlutter: false };
}

/** the build-up: the further over the limit, the faster (the research's form, exponent 1.5 to 4), reaching 1 in about
 *  three seconds at 15 % over and in under one at 35 % over; and the half-life with which it goes when she eases off (0.1 to 2 s) */
export const STRESS = { k: 6, p: 2, halfLife: 0.6, warn: 0.35 };
export const FLUTTER = { k: 4, p: 2, halfLife: 0.8, warn: 0.3 };

export type DamageEvent =
  | { what: 'strain' | 'flutter'; on: boolean }
  | { what: 'damage'; part: 'airframe' | 'engine'; level: number; cause: string }
  | { what: 'failure'; cause: string; say: string };

/** the never-exceed speed, m/s */
export const vne = (a: Airframe, S: Structure): number => (a.record.topKmh / 3.6) * S.vneOverTop;

/** what is left of her: these scale the airborne model and the throttle that is asked of 04's on the water */
export interface Capability { power: number; control: number; drag: number; gLimit: number }
export function capability(d: DamageState, S: Structure, out: Capability): Capability {
  out.power = 1 - 0.65 * clamp(d.engine, 0, 1);
  // (hurt a little she is merely sloppy; badly hurt she answers with a third of her controls)
  out.control = 1 - 0.65 * clamp(d.airframe, 0, 1) ** 1.5;
  out.drag = 1 + 0.6 * clamp(d.airframe, 0, 1);
  out.gLimit = S.gLimit * (1 - 0.3 * clamp(d.airframe, 0, 1));
  return out;
}

function hurt(d: DamageState, part: 'airframe' | 'engine', by: number, cause: string, events: DamageEvent[]): void {
  if (by <= 0) return;
  d[part] = clamp(d[part] + by, 0, 1);
  events.push({ what: 'damage', part, level: Math.round(d[part] * 100) / 100, cause });
}

/**
 * One step in the air. `n` is the load along her own up axis (g), `V` her speed through the air,
 * `rev` her propeller's speed as a share of its full speed (over 1 = over-revving).
 */
export function damageAir(a: Airframe, S: Structure, R: DamageRules, d: DamageState, n: number, V: number, rev: number, dt: number, events: DamageEvent[]): void {
  if (d.failed) return;
  const lim = S.gLimit * (1 - 0.3 * d.airframe), limNeg = S.gNeg * (1 - 0.3 * d.airframe);
  const rn = n >= 0 ? n / lim : n / limNeg;
  const q = 0.5 * RHO * V * V, vmax = vne(a, S), rq = q / (0.5 * RHO * vmax * vmax);
  d.gShare = rn; d.speedShare = Math.sqrt(rq);
  // ---- load above the limit, while it lasts
  if (R.overstress && rn > 1) d.stress += STRESS.k * (rn - 1) ** STRESS.p * dt;
  else d.stress *= Math.pow(0.5, dt / STRESS.halfLife);
  if (R.overstress) {
    if (!d.warnedStress && d.stress > STRESS.warn) { d.warnedStress = true; events.push({ what: 'strain', on: true }); }
    else if (d.warnedStress && d.stress < STRESS.warn * 0.4) { d.warnedStress = false; events.push({ what: 'strain', on: false }); }
    // (it leaves no mark: War Thunder's rule is that the overload "does not accumulate during the flight and is
    // reset when normal overloads are reached". Held, it breaks her)
    if (d.stress >= 1) return fail(d, 'overstress', 'She broke up under the load', events);
  }
  // ---- speed above the limit, while it lasts: flutter, which leaves its mark sooner than load does
  if (R.flutter && rq > 1) d.flutter += FLUTTER.k * (rq - 1) ** FLUTTER.p * dt + 0.25 * (rq - 1) * dt;
  else d.flutter *= Math.pow(0.5, dt / FLUTTER.halfLife);
  if (R.flutter) {
    if (!d.warnedFlutter && d.flutter > FLUTTER.warn) { d.warnedFlutter = true; events.push({ what: 'flutter', on: true }); }
    else if (d.warnedFlutter && d.flutter < FLUTTER.warn * 0.4) { d.warnedFlutter = false; events.push({ what: 'flutter', on: false }); }
    if (d.flutter > 0.6) hurt(d, 'airframe', 0.35 * dt, 'flutter', events);
    if (d.flutter >= 1 || d.airframe >= 1) return fail(d, 'flutter', 'She shook herself apart: too fast', events);
  }
  // ---- a fixed-pitch propeller driven round by a dive: past a tenth over its full speed the engine suffers
  if (R.overRev && rev > 1.1) hurt(d, 'engine', 0.12 * (rev - 1.1) * 10 * dt, 'over-revving', events);
}

function fail(d: DamageState, cause: string, say: string, events: DamageEvent[]): void {
  d.failed = true; d.why = say; d.airframe = 1;
  events.push({ what: 'failure', cause, say });
}

/** a firm arrival on the water (04's `touchdown-hard`): floats, bracing and engine bearers take it */
export function damageHardArrival(R: DamageRules, d: DamageState, events: DamageEvent[]): void {
  hurt(d, 'airframe', 0.3 * R.impact, 'hard arrival', events);
  hurt(d, 'engine', 0.15 * R.impact, 'hard arrival', events);
  if (d.airframe >= 1) fail(d, 'hard arrival', 'She broke up on the water', events);
}

/** the water's push on her hull or floats while she is flying (skim.ts), in her own weights: over `from` of them her
 *  planing bottom, floats and bracing are hurt, by `rate` of herself a second for each weight over, for as long as it lasts */
export function damageWater(R: DamageRules, d: DamageState, load: number, from: number, rate: number, dt: number, events: DamageEvent[]): void {
  if (d.failed || load <= from) return;
  hurt(d, 'airframe', rate * R.impact * (load - from) * dt, 'water', events);
  if (d.airframe >= 1) fail(d, 'water', 'She broke up on the water', events);
}

/** meeting the water while flying (skim.ts): `speed` is how fast she met it along its own normal, m/s; over `hard`
 *  she is hurt, by `most` of herself at `crash` and less below it (as the square of how far over) */
export function damageWaterHit(R: DamageRules, d: DamageState, speed: number, hard: number, crash: number, most: number, events: DamageEvent[], already = 0): void {
  if (d.failed || speed <= hard) return;
  // (`already`: the speed of a meeting this same contact has been charged for, m/s. Only what this one is over it is charged)
  const k = clamp((speed - hard) / Math.max(crash - hard, 0.1), 0, 1), k0 = clamp((already - hard) / Math.max(crash - hard, 0.1), 0, 1);
  const share = k * k - k0 * k0;
  if (share <= 0) return;
  hurt(d, 'airframe', most * R.impact * share, 'water', events);
  hurt(d, 'engine', 0.3 * most * R.impact * share, 'water', events);
  if (d.airframe >= 1) fail(d, 'water', 'She broke up on the water', events);
}

/** a bump against something solid on the water at a speed, m/s (04 stops or slides her; faster than 14 it is already a mishap) */
export function damageBump(R: DamageRules, d: DamageState, speed: number, events: DamageEvent[]): void {
  if (speed < 3) return;
  hurt(d, 'airframe', 0.25 * R.impact * clamp((speed - 3) / 11, 0, 1), 'collision', events);
}

/** mended at the mooring (a reset, a tow, stepping off and coming back) */
export function mend(d: DamageState): void {
  d.airframe = d.engine = d.stress = d.flutter = 0; d.failed = false; d.why = ''; d.gShare = d.speedShare = 0; d.warnedStress = d.warnedFlutter = false;
}

/** her propeller's speed as a share of its full speed, with what the air does to a fixed-pitch propeller: it turns
 *  slower than the engine would like when she is slow, and is driven round faster than the engine in a dive [E].
 *  1 at full power and top speed; about 0.62 at full power standing still; over 1 past her top speed. */
export function revInAir(a: Airframe, power: number, V: number): number {
  const top = a.record.topKmh / 3.6;
  return Math.cbrt(clamp(power, 0, 1)) * 0.62 + 0.38 * clamp(V / top, 0, 1.6) * (0.35 + 0.65 * Math.cbrt(clamp(power, 0, 1)));
}
export { aero };
