// Rowing's flags (03 Oars). Pure data (no imports): see ../../kernel/flags.ts.
import type { FlagDef } from '../../kernel/flags';

const flags: FlagDef[] = [
  { name: 'rowStance', kind: 'value', values: 'facing | side', owner: '03-oars', describe: 'How the rowing stroke is read: facing the camera (the default: lean to steer), or side-on to it (the reach is across the picture; the boat holds her own course toward the next mark and a lean nudges it).' },
  { name: 'rowEvent', kind: 'value', values: 'crossing | powerten | regatta', owner: '03-oars', describe: 'Which rowing event is "today\'s": the one the gate off the float begins when a boat is rowed through it (otherwise they take turns by the date).' },
  { name: 'rowBegin', kind: 'switch', owner: '03-oars', describe: 'Begin today\'s rowing event a few seconds after boarding a rowing boat, without rowing to the gate (tests and demonstrations).' },
  { name: 'rowReach', kind: 'value', values: 'arm lengths, e.g. 0.9', owner: '03-oars', describe: 'Set the player\'s calibrated rowing reach instead of learning it from their strokes (tests).' },
];

export default flags;
