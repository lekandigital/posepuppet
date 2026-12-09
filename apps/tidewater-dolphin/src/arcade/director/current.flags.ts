// Flags of the director and the progress layer (02 The Current). Pure data: see kernel/flags.ts.
// (`open`, `mood` and `length` are declared in kernel/keel.flags.ts and read here.)
import type { FlagDef } from '../kernel/flags';

const flags: FlagDef[] = [
  { name: 'noCurrent', kind: 'switch', owner: '02-current', describe: 'No director: no current, no Luma, no events. Free swim as at game-keel-v1 (the ending still has its four beats).' },
  { name: 'journey', kind: 'switch', owner: '02-current', describe: 'Keep the log\'s chapters in force in a run that saves nothing (a ?noSave run is otherwise open bay).' },
  { name: 'chapter', kind: 'value', values: '1 to 6', owner: '02-current', describe: 'Pretend the log has reached this chapter (for looking at later chapters).' },
  { name: 'allout', kind: 'switch', owner: '02-current', describe: 'Allow all-out events in a new player\'s first two weeks.' },
  { name: 'nth', kind: 'value', values: 'a number', owner: '02-current', describe: 'Start with the day\'s nth outing (0 is the first): the second and later outings of a date are different.' },
  { name: 'events', kind: 'value', values: 'ids, comma separated', owner: '02-current', describe: 'Offer only these events today, e.g. events=narrows,escort (tests and looking at one event).' },
  { name: 'first', kind: 'switch', owner: '02-current', describe: 'Treat this visit as the very first current (a run that saves nothing is otherwise never "first", so that whole outings can be tested).' },
  { name: 'ribbon', kind: 'value', values: 'off', owner: '02-current', describe: 'ribbon=off hides the current\'s light (to compare a frame with and without it).' },
  { name: 'standin', kind: 'value', values: 'flyer', owner: '02-current', describe: 'standin=flyer adds a plain glider with no model, registered with chapter 0, to test that a body open from the start asks nothing (until 05\'s flying animals exist).' },
  { name: 'welcome', kind: 'switch', owner: '02-current', describe: 'Treat this visit as a return after a gap: the welcome back (tests).' },
];

export default flags;
