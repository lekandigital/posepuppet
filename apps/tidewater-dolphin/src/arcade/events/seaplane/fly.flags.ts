// URL flags of the seaplanes' events (04 Seaplanes). Data only: see kernel/flags.ts.
import type { FlagDef } from '../../kernel/flags';

const flags: FlagDef[] = [
  { name: 'flyEvent', kind: 'value', values: 'pylon-lap | touch-and-go | scenic-return', owner: '04-seaplanes', describe: 'Begin one of the seaplane event cards as soon as a seaplane is boarded (development: the director that offers events is 02\'s).' },
  { name: 'flyWetHull', kind: 'switch', owner: '04-seaplanes', describe: 'Leave out the volume that keeps the sea from being drawn inside the M.33\'s hull (development: to see the fault it cures).' },
];
export default flags;
