// Flags read by the bay layer (Tidewater 08). Pure data: see kernel/flags.ts.
import type { FlagDef } from '../../kernel/flags';

const flags: FlagDef[] = [
  { name: 'bayStart', kind: 'value', values: 'lighthouse | bridge | colonnade | stack | garden | bowl | <x>,<z>[,<heading in degrees>]', owner: '08-bay', describe: 'Start the dolphin somewhere else in the bay: bayStart=lighthouse is the water below the lighthouse, where the first exploration route begins; the other names are open water squarely off that place (demonstrations and route tests).' },
  { name: 'bayMood', kind: 'value', values: 'noon | evening | haze | overcast | moonlit', owner: '08-bay', describe: 'Show the bay in one of its moods whatever the day is: the hour, cloud, haze, sea and light under water that go with it (pictures and tests; without it the day is 02\'s, and without 02 the world is as Tidewater has it).' },
  { name: 'bayTune', kind: 'value', values: '<figure>:<number>,…', owner: '08-bay', describe: 'Replace figures of the mood for one visit, e.g. bayTune=exposure:1.3,moon:4,clouds:0.9 (setting a look by eye without a new build).' },
  { name: 'bayLights', kind: 'value', values: 'lamp | harbour | off', owner: '08-bay', describe: 'Show the week\'s lights whatever the week has earned: lamp = the lighthouse\'s lamp, harbour = the lamp and the harbour\'s lanterns, off = neither (pictures and tests).' },
  { name: 'bayWhale', kind: 'value', values: 'inshore | offshore', owner: '08-bay', describe: 'Put the humpback on her loop through the bay (inshore: her day) or on the one off its mouth (offshore) whatever the calendar says (tests).' },
];

export default flags;
