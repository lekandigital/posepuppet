// Flags read by the bay layer (Tidewater 08). Pure data: see kernel/flags.ts.
import type { FlagDef } from '../../kernel/flags';

const flags: FlagDef[] = [
  { name: 'bayStart', kind: 'value', values: 'lighthouse | <x>,<z>[,<heading in degrees>]', owner: '08-bay', describe: 'Start the dolphin somewhere else in the bay: bayStart=lighthouse is the water below the lighthouse, where the first exploration route begins (demonstrations and route tests).' },
];

export default flags;
