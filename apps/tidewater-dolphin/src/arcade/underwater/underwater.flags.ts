// Flags read by the underwater layer (Tidewater 19). Pure data: see kernel/flags.ts.
import type { FlagDef } from '../kernel/flags';

const flags: FlagDef[] = [
  { name: 'deep', kind: 'value', values: 'off', owner: '19-underwater', describe: 'deep=off leaves the underwater layer out: the ruins are met through the max-height field and a dive floats back up, exactly as at game/01-verb (to compare).' },
  { name: 'deepBuild', kind: 'value', values: 'now', owner: '19-underwater', describe: 'deepBuild=now builds the ruins\' solid volumes in one go behind the loading screen instead of a few milliseconds a frame (automation that starts at the ruins).' },
  { name: 'deepDebug', kind: 'switch', owner: '19-underwater', describe: 'Show the underwater numbers (depth, water under the body, water to stone, the camera boom) in a toast every second (development).' },
];

export default flags;
