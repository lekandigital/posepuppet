// URL flags of the seaplanes' events (04 Seaplanes). Data only: see kernel/flags.ts.
import type { FlagDef } from '../../kernel/flags';

const flags: FlagDef[] = [
  { name: 'flyEvent', kind: 'value', values: 'pylon-lap | touch-and-go | scenic-return', owner: '04-seaplanes', describe: 'Begin one of the seaplane event cards as soon as a seaplane is boarded (development: the director that offers events is 02\'s).' },
];
export default flags;
