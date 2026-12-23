// Flags read by the underwater layer (Tidewater 19). Pure data: see kernel/flags.ts.
import type { FlagDef } from '../kernel/flags';

const flags: FlagDef[] = [
  { name: 'deep', kind: 'value', values: 'off', owner: '19-underwater', describe: 'deep=off leaves the underwater layer out: the ruins are met through the max-height field and a dive floats back up, exactly as at game/01-verb (to compare).' },
  { name: 'deepBuild', kind: 'value', values: 'now', owner: '19-underwater', describe: 'deepBuild=now builds the ruins\' solid volumes in one go behind the loading screen instead of a few milliseconds a frame (automation that starts at the ruins).' },
  { name: 'deepTestPlace', kind: 'switch', owner: '19-underwater', describe: 'A test hook, off unless named: lets a playtest policy put the dolphin at a pose recorded from an earlier run (window.__deepTestPlace), so that a meeting with stone can be made again from the frame before it. Never used in play.' },
  { name: 'deepCam', kind: 'value', values: 'swing', owner: '19-underwater', describe: 'An experiment, off unless named. deepCam=swing: where stone would cut the chase camera\'s boom shorter than 1.6 m (the eye in against the dolphin), the eye is taken round the dolphin, above it or (under a ceiling) below it to the nearest direction that has room, and back behind when the straight boom has room again. Without it the camera is exactly as it was.' },
  { name: 'deepDebug', kind: 'switch', owner: '19-underwater', describe: 'Show the underwater numbers (depth, water under the body, water to stone, the camera boom, eye and lens) in a toast every second (development).' },
];

export default flags;
