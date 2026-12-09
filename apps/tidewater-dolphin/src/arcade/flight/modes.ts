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
// PHASE 1 NOTE: these are the provisional values the controls and camera were built on. Phase 2
// (Arcade and Realistic flight) owns their calibration; see docs/arcade/18-flight.md.

import type { Tune } from './model6';
import type { InstructorRules } from './instructor';

export type PresetId = 'arcade' | 'realistic';

export interface Preset {
  id: PresetId;
  name: string;
  tune: Tune;
  rules: InstructorRules;
}

export const PRESETS: Record<PresetId, Preset> = {
  // Realistic: the aircraft as 04's figures make her. The wing lets go at its stalling angle and
  // can drop; the engine's torque is felt (and met by the Instructor under Mouse Aim, as War
  // Thunder's meets it); the Instructor keeps a margin from the stall.
  realistic: {
    id: 'realistic', name: 'Realistic',
    tune: { thrust: 1, drag: 1, induced: 1, control: 1, stallDrop: 1, departure: 1, torque: 1, thrustPitch: 1 },
    rules: { alpha: 0.9, gMax: 6.5, gMin: -2.5, pushG: -0.8, spinGuard: true, groundAssist: true, eager: 2.2 },
  },
  // Arcade: the same aircraft with more engine and quicker controls; her wing still saturates (it
  // is not infinite lift) but does not let go or drop, so she cannot spin; no torque.
  arcade: {
    id: 'arcade', name: 'Arcade',
    tune: { thrust: 1.15, drag: 1, induced: 0.9, control: 1.2, stallDrop: 0, departure: 0, torque: 0, thrustPitch: 0.3 },
    rules: { alpha: 0.98, gMax: 9, gMin: -3.5, pushG: -1.2, spinGuard: true, groundAssist: true, eager: 2.8 },
  },
};

export const presetOf = (id: string | null | undefined): Preset => (id === 'realistic' ? PRESETS.realistic : PRESETS.arcade);
