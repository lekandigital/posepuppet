// The interface's flags (07 Glass). Pure data: see ../kernel/flags.ts.
import type { FlagDef } from '../kernel/flags';

const flags: FlagDef[] = [
  { name: 'glass', kind: 'value', values: 'original | astra | enhanced', owner: '07-glass', describe: 'The glass style for this visit (Settings, Appearance, Glass Style keeps the player\'s own choice; this flag never writes it): original is Tidewater\'s own CSS glass, astra the ported Astra material, enhanced Astra with interaction optics.' },
  { name: 'theme', kind: 'value', values: 'light | dark', owner: '07-glass', describe: 'Light or dark for this visit, whatever the player chose and whatever the hour in the bay (looking, screenshots).' },
  { name: 'today', kind: 'value', values: '1 | 0', owner: '07-glass', describe: 'today=1 opens the Today screen at the start even in an automated run (which otherwise goes straight to the bay); today=0 never opens it by itself.' },
  { name: 'notice', kind: 'value', values: '1', owner: '07-glass', describe: 'notice=1 shows the card read once before moving, whether or not it has been read (looking).' },
  { name: 'twUI', kind: 'switch', owner: '07-glass', describe: 'Keep Tidewater\'s own interface on screen as well (its rail of tools, frame-rate meter, depth gauge, boat gauges and prompt pill): development.' },
  { name: 'uiOff', kind: 'switch', owner: '07-glass', describe: 'Draw none of the arcade layer\'s interface (clean frames of the bay for backdrops and comparisons). The slots still hold their data.' },
  { name: 'glassDebug', kind: 'switch', owner: '07-glass', describe: 'Outline the glass regions the compositor draws and print its pass count and timings (development).' },
];

export default flags;
