// The engine sound model: from a seaplane's telemetry to what every layer should be doing this
// frame. Pure arithmetic (no Web Audio, no DOM), so that the claim "the sound follows engine speed,
// throttle and load continuously" is a tested property, not a hope.
//
// An aircraft's engine is not one loop that gets louder. It is four families of loops, each made
// at several speeds (./make/engines.py), all running all the time and all turning at exactly the
// telemetry's speed:
//
//   pull    the engine firing under load: exhaust, valve gear, the hard edge of an open throttle
//   coast   the engine on a closed throttle: ticking over, or being turned by its propeller
//   motor   the engine turning without firing: the starter's cranking, the run-down after the switch
//   prop    the propeller alone, at the blade rate that `rpm` and the blade count give
//   charge  the supercharger (S.6B, M.C.72), geared to the crankshaft
//
// Every loop of a family was made at a known fraction of full speed (its `rev`) and begins at
// crank angle zero. Played at rate (speed now ÷ speed made at), its firing line and its blade line
// sit exactly where the telemetry puts them, and because every loop's rate is the same multiple of
// its own speed they never drift against each other: the two loops either side of the present
// speed are crossfaded with equal power and their lines coincide. The pitch of a loop is never
// moved by more than the gap to its neighbour (about one part in three).
//
// What it reads is prompt 04's `telemetry()` (as 18-flight keeps it in the air) and nothing else:
// `rev`, `engineRpm`, `rpm`, `power`, `load`, `engine`, `starting`, `mode`, `view`. It never looks
// at a model's nodes or clips.

import { clamp, dB, equalPower, follow, smoothstep } from '../acoustics';

/** an engine's full-speed figures: prompt 04's ENGINES, as recorded in the manifest when the loops were made */
export interface EngineFigures { cylinders: number; engineRpm: number; propRpm: number; blades: number }

/** what the model reads from telemetry each frame */
export interface EngineInput {
  /** the engine is running (firing) */
  engine: boolean;
  /** the starter is turning it */
  starting: boolean;
  /** the propeller's speed as a fraction of its full speed (can pass 1 in a dive) */
  rev: number;
  /** 0..1: what the engine is giving, lagging the lever by about a second */
  power: number;
  /** 0..1: thrust now over static thrust at full power (about 1 on the take-off run, 0.5 flat out, 0 gliding) */
  load: number;
  /** where the listener is: the cockpit, or outside */
  cockpit: boolean;
  /** how rough she is running, 0..1 (18-flight's engine damage); 0 when there is none */
  rough: number;
  /** she is in the air. The ear's easing is for steady flight: never on the take-off run, where the engine is the event */
  airborne?: boolean;
}

/** a family of loops: the fraction of full speed each was made at, ascending */
export type Revs = readonly number[];

export interface FamilyMix {
  /** linear gain of each loop (before the family's own level) */
  gain: number[];
  /** playback rate of each loop: the same crank speed for all of them */
  rate: number[];
}

/**
 * Which loops of a family sound at `rev`, and how fast each plays. Below the slowest loop and
 * above the fastest, the end loop carries on alone (its pitch then moves further than a third;
 * the families are made to cover the range the aircraft can reach).
 */
export function familyMix(revs: Revs, rev: number, out?: FamilyMix): FamilyMix {
  const n = revs.length;
  const m = out ?? { gain: new Array<number>(n).fill(0), rate: new Array<number>(n).fill(1) };
  const r = Math.max(rev, 1e-3);
  for (let i = 0; i < n; i++) { m.gain[i] = 0; m.rate[i] = r / revs[i]; }
  if (n === 0) return m;
  if (r <= revs[0]) { m.gain[0] = 1; return m; }
  if (r >= revs[n - 1]) { m.gain[n - 1] = 1; return m; }
  let i = 0;
  while (i < n - 2 && r >= revs[i + 1]) i++;
  const x = Math.log(r / revs[i]) / Math.log(revs[i + 1] / revs[i]);
  const [a, b] = equalPower(x);
  m.gain[i] = a; m.gain[i + 1] = b;
  return m;
}

/** the furthest any sounding loop's pitch is moved at `rev`, as a ratio above 1 */
export function worstStretch(revs: Revs, rev: number): number {
  const m = familyMix(revs, rev);
  let w = 1;
  for (let i = 0; i < revs.length; i++) if (m.gain[i] > 0.05) w = Math.max(w, m.rate[i] > 1 ? m.rate[i] : 1 / m.rate[i]);
  return w;
}

/** what the model keeps between frames */
export interface EngineState {
  /** 0..1 the engine is firing (rises as she catches, falls when the switch is cut) */
  fire: number;
  /** 0..1 how much of the firing is "open throttle" (pull) against "closed" (coast) */
  open: number;
  /** the speed the sound is turning at (the telemetry's, lightly smoothed) */
  rev: number;
  /** 0..1 the ear has got used to a steady engine */
  eased: number;
  /** the power the easing last measured against */
  easedAt: number;
  /** 0..1 the cockpit mix (1) against the outside mix (0) */
  cockpit: number;
  /** seconds since she stopped turning (for the ticking of cooling metal) */
  stoppedFor: number;
  /** true once she has run this visit (so that a moored, cold aircraft does not tick) */
  hasRun: boolean;
  /** the load the sound is at (the telemetry's, lightly smoothed) */
  load: number;
}

export const newEngineState = (): EngineState => ({ fire: 0, open: 0, rev: 0, eased: 0, easedAt: 0, cockpit: 0, stoppedFor: 999, hasRun: false, load: 0 });

/** the levels the engine's graph is set to each frame (all linear gains unless named Db or Hz) */
export interface EngineOut {
  rev: number;
  pull: number;
  coast: number;
  motor: number;
  prop: number;
  charge: number;
  /** the low-pass on the exhaust (Hz): opens with load and speed, eases when the power is steady */
  exhaustHz: number;
  /** how wide the two banks sit between the ears, 0 (one point) to 1 (a bank in each ear) */
  width: number;
  /** the airframe carrying the engine's vibration (cockpit only): gain of the low band fed back in */
  rumble: number;
  /** the whole engine's trim for the ear's easing, linear */
  ease: number;
  /** how unevenly she fires, 0..1 (a slow wander of level: a tired or hurt engine) */
  rough: number;
}

/** tunings: one place, so the liveability tests and the record quote the same numbers */
export const ENGINE_TUNE = {
  /** seconds for the firing to come in as she catches, and to go when the switch is cut */
  CATCH_S: 0.35, CUT_S: 0.10,
  /** power at which the open-throttle loops begin to be heard, and are all that is heard */
  OPEN_FROM: 0.05, OPEN_FULL: 0.5,
  /** how far the level of a firing engine falls from full speed to tick-over, dB */
  SPEED_RANGE_DB: 15,
  /** how much quieter she is giving nothing than pulling her hardest, at the same speed, dB */
  LOAD_RANGE_DB: 7,
  /** a propeller's noise against its speed: dB per doubling of speed (tip speed to about the fifth power) */
  PROP_DB_PER_OCTAVE: 15,
  /** the same for a supercharger's whine */
  CHARGE_DB_PER_OCTAVE: 12,
  /** the ear's easing: after EASE_AFTER_S of steady power the level falls EASE_DB over EASE_OVER_S, and the top closes a little */
  EASE_AFTER_S: 10, EASE_OVER_S: 30, EASE_DB: 3, EASE_TOP: 0.8,
  /** a change of power of this much counts as "not steady" and brings the thrill back */
  EASE_BREAK: 0.12,
  /** seconds for the reference the power is measured against to follow it */
  EASE_REF_S: 3,
  /** seconds for the cockpit and outside mixes to cross */
  VIEW_S: 0.3,
  /** how quickly the sound's speed follows the telemetry's (the propeller's own lag is prompt 04's) */
  REV_TAU: 0.06,
} as const;

/** component trims, dB: [cockpit, outside]. From the cockpit of an open racer the exhausts are
 *  beside the pilot and the airframe carries the vibration; from outside she is a propeller and an
 *  exhaust note in the air. */
export interface EngineTrims {
  exhaust: [number, number];
  prop: [number, number];
  charge: [number, number];
  motor: [number, number];
  /** cockpit only: the structure-borne low band */
  rumble: number;
}

export const DEFAULT_TRIMS: EngineTrims = { exhaust: [0, -3], prop: [-5, 0], charge: [-3, -7], motor: [-2, -6], rumble: 0.5 };

/**
 * One frame of the model. `dt` in seconds. Mutates and uses `s`; returns the levels.
 */
export function engineStep(s: EngineState, i: EngineInput, dt: number, trims: EngineTrims = DEFAULT_TRIMS, hasCharger = false): EngineOut {
  const T = ENGINE_TUNE;
  // ---- how fast she is turning, and whether she is firing
  s.rev = follow(s.rev, Math.max(0, i.rev), dt, T.REV_TAU);
  const firing = i.engine && !i.starting;
  s.fire = follow(s.fire, firing ? 1 : 0, dt, (firing ? T.CATCH_S : T.CUT_S) / 3);
  if (firing) s.hasRun = true;
  const turning = smoothstep(0.015, 0.06, s.rev);
  s.stoppedFor = s.rev > 0.02 ? 0 : s.stoppedFor + dt;

  // ---- open throttle against closed: from the power she is giving, not from the lever
  s.open = follow(s.open, smoothstep(T.OPEN_FROM, T.OPEN_FULL, i.power), dt, 0.08);

  // ---- the ear's easing: a steady engine becomes part of the place; a change brings it back.
  // "Steady" is measured against where the power has lately been (a slow follower): after a real
  // change the follower takes a few seconds to arrive, the easing empties meanwhile, and the
  // count toward easing begins again from there.
  s.easedAt = follow(s.easedAt, i.power, dt, T.EASE_REF_S);
  if (firing && i.airborne !== false && Math.abs(i.power - s.easedAt) <= T.EASE_BREAK) s.eased = clamp(s.eased + dt / (T.EASE_AFTER_S + T.EASE_OVER_S), 0, 1);
  else s.eased = follow(s.eased, 0, dt, 0.5);
  const easeAmt = smoothstep(T.EASE_AFTER_S / (T.EASE_AFTER_S + T.EASE_OVER_S), 1, s.eased) * smoothstep(0.3, 0.7, i.power);
  const ease = dB(-T.EASE_DB * easeAmt);

  // ---- the view
  s.cockpit = follow(s.cockpit, i.cockpit ? 1 : 0, dt, T.VIEW_S / 3);
  const view = (pair: [number, number]): number => dB(pair[0] * s.cockpit + pair[1] * (1 - s.cockpit));

  // ---- levels. A firing engine: quieter the slower she turns and the less she is asked for.
  // load is followed too: the water letting go of her at unstick is sudden, and must not be a step in level
  s.load = follow(s.load, clamp(i.load, 0, 1), dt, 0.12);
  const load = s.load, rev = Math.max(s.rev, 1e-3);
  const speedDb = -T.SPEED_RANGE_DB * (1 - clamp(Math.pow(clamp(rev, 0, 1.15), 0.8), 0, 1.1));
  const loadDb = -T.LOAD_RANGE_DB * (1 - Math.pow(load, 0.6));
  const [co, op] = equalPower(s.open);
  const fire = s.fire * turning;
  const pull = fire * op * dB(speedDb + loadDb) * view(trims.exhaust) * ease;
  // closed throttle: no load term (there is no load), a little under the open engine at the same speed
  const coast = fire * co * dB(speedDb - 4) * view(trims.exhaust) * ease;
  // turning without firing: the starter's cranking, the run-down
  const motor = (1 - s.fire) * turning * dB(-6 - 10 * (1 - clamp(rev / 0.3, 0, 1))) * view(trims.motor);
  // the propeller: its noise goes with the fifth power of its speed or so, and a loaded blade is louder
  const propDb = T.PROP_DB_PER_OCTAVE * Math.log2(clamp(rev, 0.02, 1.4)) + 3 * (load - 0.5);
  const prop = turning * dB(Math.max(propDb, -50)) * view(trims.prop) * dB(-0.6 * T.EASE_DB * easeAmt);
  const chargeDb = T.CHARGE_DB_PER_OCTAVE * Math.log2(clamp(rev, 0.02, 1.4)) - 5 * (1 - load);
  const charge = hasCharger ? fire * dB(Math.max(chargeDb, -50)) * view(trims.charge) * ease : 0;

  // ---- colour: the exhaust's top opens with load and speed, and closes a little as the ear eases
  const openHz = 1800 + 9500 * Math.pow(clamp(rev, 0, 1.1), 1.2) * (0.35 + 0.65 * load);
  const exhaustHz = clamp(openHz * (1 - (1 - T.EASE_TOP) * easeAmt), 900, 16000);
  return {
    rev: s.rev, pull, coast, motor, prop, charge, exhaustHz,
    width: 0.2 + 0.8 * s.cockpit,
    rumble: trims.rumble * s.cockpit * fire * dB(speedDb * 0.5),
    ease,
    rough: clamp(i.rough, 0, 1),
  };
}

/** read 04's telemetry into the model's input, deriving what an older telemetry lacks (and saying so in `derived`) */
export function inputFromTelemetry(t: Record<string, unknown>, fig: EngineFigures, rough = 0): { input: EngineInput; derived: string[] } {
  const num = (k: string, d: number): number => (typeof t[k] === 'number' && Number.isFinite(t[k] as number) ? (t[k] as number) : d);
  const derived: string[] = [];
  const engine = !!t.engine, starting = !!t.starting;
  const power = clamp(num('power', 0), 0, 1.2);
  let rev = num('rev', NaN);
  if (!Number.isFinite(rev)) {
    // before 04's entry of 2026-12-09: `rpm` only (and at the Keel tag `rpm` was the power)
    const rpm = num('rpm', NaN);
    rev = Number.isFinite(rpm) && rpm > 3 ? rpm / fig.propRpm : engine ? 0.15 + 0.85 * power : starting ? 0.11 : 0;
    derived.push('rev');
  }
  let load = num('load', NaN);
  if (!Number.isFinite(load)) {
    // thrust falls as the propeller's advance rises: with no figure for it, power against speed
    load = clamp(power * (1.15 - 0.6 * clamp(rev, 0, 1)), 0, 1);
    derived.push('load');
  }
  return { input: { engine, starting, rev, power, load, cockpit: t.view === 'cockpit', rough, airborne: t.mode === undefined ? undefined : t.mode === 'air' }, derived };
}

/** the frequencies the mechanics put the lines at, for a speed: what the spectrogram test looks for */
export function lines(fig: EngineFigures, rev: number): { firingHz: number; bankHz: number; crankHz: number; bladeHz: number } {
  const crankHz = (fig.engineRpm * rev) / 60;
  const banks = fig.cylinders >= 24 ? 4 : 2;
  return {
    crankHz,
    // each half of the M.C.72's engine is a V-12 of its own: its firing line is a twelve's
    firingHz: crankHz * ((fig.cylinders >= 24 ? fig.cylinders / 2 : fig.cylinders) / 2),
    bankHz: crankHz * (fig.cylinders / banks / 2),
    // each of the M.C.72's two propellers has half the blades the figures count
    bladeHz: ((fig.propRpm * rev) / 60) * (fig.cylinders >= 24 ? fig.blades / 2 : fig.blades),
  };
}
