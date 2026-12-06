// Rowing's flags (03 Oars). Pure data (no imports): see ../../kernel/flags.ts.
import type { FlagDef } from '../../kernel/flags';

const flags: FlagDef[] = [
  { name: 'rowStance', kind: 'value', values: 'facing | side', owner: '03-oars', describe: 'How the rowing stroke is read: facing the camera (the default: lean to steer), or side-on to it (the reach is across the picture; the boat holds her own course toward the next mark and a lean nudges it).' },
  { name: 'rowEvent', kind: 'value', values: 'crossing | powerten | regatta | landing', owner: '03-oars', describe: 'Begin this rowing event a few seconds after boarding a rowing boat (tests and demonstrations; in play events are offered).' },
  { name: 'rowReach', kind: 'value', values: 'arm lengths, e.g. 0.9', owner: '03-oars', describe: 'Set the player\'s calibrated rowing reach instead of learning it from their strokes (tests).' },
];

export default flags;
