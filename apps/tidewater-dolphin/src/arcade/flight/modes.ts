// Simulation presets (18 Flight): Arcade and Realistic, as data. Pure; tested in test/arcade/flight/.
//
// A preset says how the AIR treats the aircraft and how much the Instructor may ask of her. It is
// not a control method: Mouse Aim, direct controls, a mouse joystick, a gamepad and the body all
// fly in either preset (War Thunder keeps the two apart, and so does its mission editor's
// difficulty block: `stallsAndSpins`, `flutter`, `noArcadeBoost`, `aircraftHelpers` are properties
// of the difficulty, never of the control scheme).
//
// What is known and what is not (the research, DR-WT-01 and the follow-up report):
//   known     Arcade: boost on, stalls and spins off, flutter off, helpers on, structure cannot be
//             broken by a manoeuvre. Realistic: boost off, stalls and spins on, flutter on.
//   not known any multiplier. Gaijin publishes none. The only figures are the game's own stat
//             cards for six aircraft: Arcade over Realistic is 1.07 to 1.20 in top speed, 1.3 to
//             3.3 in rate of climb, and 1.07 to 1.18 quicker round a turn.
// So every number below is this project's [E], chosen inside those ranges and then checked by
// test/arcade/flight/modes.ts against the ratios it produces; none is a War Thunder constant.
//
// The figures were set in Phase 2 by measurement: test/arcade/flight/modes.ts flies each aircraft
// in both presets and prints the table (it is in docs/arcade/18-flight.md).

import type { Tune } from './model6';
import type { InstructorRules } from './instructor';

export type PresetId = 'arcade' | 'realistic';

export interface Preset {
  id: PresetId;
  name: string;
  tune: Tune;
  /** the Instructor's rules (its load limits are filled per aircraft from `gShare` and her structure: flyer.ts) */
  rules: InstructorRules;
  /** rough air: the share of the wind's own gustiness she feels (flyer.ts) */
  rough: number;
  /** Arcade's help with the engine, per aircraft: how much more thrust when slow (climbing, turning) and at her top
   *  speed. Not one multiplier: War Thunder's own stat cards show the two modes differ by aircraft and by regime
   *  (a floatplane gains 7 per cent in speed and a third in climb; a fast fighter 17 per cent and far more) */
  boost?: Record<string, { slow: number; fast: number }>;
  /** the share of what her structure is given for (damage.ts) that the Instructor will ask of her. Realistic: it
   *  keeps her inside it, as War Thunder's "slows the increase in G" near the limit. Arcade: a manoeuvre cannot
   *  break her, so it may ask for more */
  gShare: number;
}

export const PRESETS: Record<PresetId, Preset> = {
  // Realistic: the aircraft as 04's figures make her. The wing lets go at its stalling angle and
  // can drop; the engine's torque is felt (and met by the Instructor under Mouse Aim, as War
  // Thunder's meets it); the Instructor keeps a margin from the stall.
  realistic: {
    id: 'realistic', name: 'Realistic',
    tune: { thrust: 1, drag: 1, induced: 1, control: 1, stallDrop: 1, departure: 1, torque: 1, thrustPitch: 1 },
    rules: { alpha: 0.9, gMax: 6.5, gMin: -2.5, pushG: -0.8, spinGuard: true, groundAssist: true, eager: 2.2 },
    gShare: 0.9, rough: 1,
  },
  // Arcade: the same aircraft with more engine and quicker controls; her wing still saturates (it
  // is not infinite lift) but does not let go or drop, so she cannot spin; no torque.
  arcade: {
    id: 'arcade', name: 'Arcade',
    tune: { thrust: 1, drag: 1, induced: 1, control: 1.2, stallDrop: 0, departure: 0, torque: 0, thrustPitch: 0.3 },
    rules: { alpha: 0.95, gMax: 9, gMin: -3.5, pushG: -1.2, spinGuard: true, groundAssist: true, eager: 2.8 },
    gShare: 1.2, rough: 0.5,
    // The M.33 is put in the class the research suggests for her, War Thunder's He 51 floatplane (Arcade over
    // Realistic: 1.07 in speed, 1.3 in climb, 1.07 round a turn). Nothing in War Thunder is a float racer; the two
    // racers get a floatplane's modest gain in speed and the same help when slow.
    boost: { m33: { slow: 1.32, fast: 1.21 }, s6b: { slow: 1.32, fast: 1.26 }, mc72: { slow: 1.32, fast: 1.26 } },
  },
};

export const presetOf = (id: string | null | undefined): Preset => (id === 'realistic' ? PRESETS.realistic : PRESETS.arcade);
