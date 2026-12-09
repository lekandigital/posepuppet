// The flying animals' events: flags (05 Bird). Pure data: see ../../kernel/flags.ts.
import type { FlagDef } from '../../kernel/flags';

const flags: FlagDef[] = [
  { name: 'birdEvent', kind: 'value', values: 'warm-air | flower-round', owner: '05-bird', describe: 'Begin this event as soon as its animal is in hand, running on its own clock (development; in the game 02\'s director offers it at a gate that can be flown past).' },
];

export default flags;
