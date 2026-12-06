// Flags read by the verb (prompt 01). Pure data (no imports beyond the type): see kernel/flags.ts.
// `assist` and `framing` were declared by Keel for this prompt and are read here too.
import type { FlagDef } from '../kernel/flags';

const flags: FlagDef[] = [
  { name: 'verb', kind: 'value', values: 'off', owner: '01-verb', describe: 'verb=off leaves the verb out: swimming and Breach exactly as they were at game-keel-v1 (to compare).' },
  { name: 'trial', kind: 'value', values: 'skip | force', owner: '01-verb', describe: 'The sea trial (calibration inside play): skip it and use the stored or the generic calibration, or force it even if one is stored.' },
  { name: 'breachCam', kind: 'value', values: 'off', owner: '01-verb', describe: 'breachCam=off keeps the chase camera through a leap (no cut to the waterline view).' },
  { name: 'event', kind: 'value', values: 'breach-line | deep-hold | porpoise-sprint', owner: '01-verb', describe: 'Start one of the verb\'s events as soon as the player is calibrated (development, until 02 The Current schedules them).' },
  { name: 'verbDebug', kind: 'switch', owner: '01-verb', describe: 'Show the verb\'s numbers (surge, coil, squat depth, last leap) in the cue line (development).' },
];

export default flags;
