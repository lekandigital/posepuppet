// URL flags of the seaplanes' events (04 Seaplanes). Data only: see kernel/flags.ts.
import type { FlagDef } from '../../kernel/flags';

const flags: FlagDef[] = [
  { name: 'flyEvent', kind: 'value', values: 'pylon-lap | touch-and-go | scenic-return', owner: '04-seaplanes', describe: 'Begin one of the seaplane event cards as soon as a seaplane is boarded (development: the director that offers events is 02\'s).' },
  { name: 'm33Livery', kind: 'value', values: 'porco-rosso | blue', owner: '04-seaplanes', describe: 'The Macchi M.33\'s paint for the visit: porco-rosso (the red one; the default since 2026-12-25, so the address need not say it) or blue (the duck-egg blue finish of 2026-12-08, kept as her alternate). Anything else gives the default.' },
  { name: 'flyWetHull', kind: 'switch', owner: '04-seaplanes', describe: 'Leave out the volume that keeps the sea from being drawn inside the M.33\'s hull (development: to see the fault it cures).' },
];
export default flags;
