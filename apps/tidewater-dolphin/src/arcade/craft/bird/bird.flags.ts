// The flying animals' flags (05 Bird). Pure data: see ../../kernel/flags.ts.
import type { FlagDef } from '../../kernel/flags';

const flags: FlagDef[] = [
  { name: 'animal', kind: 'value', values: 'pteranodon | butterfly', owner: '05-bird', describe: 'Become this flying animal as soon as the game starts, without finding it (development; the menu will call the fleet\'s board(id) to do the same). Not ?fly=: that is Tidewater\'s own free camera.' },
  { name: 'birdRealism', kind: 'value', values: 'on | off', owner: '05-bird', describe: 'birdRealism=off is the generous setting for this visit: wings stay spread when the arms rest and the wind is gentled. The player\'s own choice is kept in progress.section(\'bird\').' },
  { name: 'birdAim', kind: 'value', values: 'on | off', owner: '05-bird', describe: 'Mouse Aim for the flying animals, for this visit: on (the default: click the picture and the mouse steers; Esc lets go) or off (the mouse steers nothing). The player\'s own choice is kept in progress.section(\'bird\').mouseAim.' },
  { name: 'birdAt', kind: 'value', values: 'x,y,z,heading°[,speed]', owner: '05-bird', describe: 'With ?animal=: begin in the air at this place (metres; heading in degrees, 0 = out to sea) (development and staged stills).' },
  { name: 'birdDebug', kind: 'switch', owner: '05-bird', describe: 'Expose window.__BIRD (the animals, their flight state, the air, the thermals and the perches) for staged stills and for measuring in the page (development).' },
];

export default flags;
