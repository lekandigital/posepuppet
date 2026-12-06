// The flags that exist at game-keel-v1: the arcade layer's own, and the new ones the contract
// reserves for the prompts that will read them. Pure data (no imports): see ./flags.ts.
import type { FlagDef } from './flags';

const flags: FlagDef[] = [
  // ---- already read by the code at the tag
  { name: 'noArcade', kind: 'switch', owner: '00-keel', describe: 'Leave the arcade layer out entirely: the page is the Checkpoint 10 app exactly.' },
  { name: 'noCamera', kind: 'switch', owner: '00-keel', describe: 'Never offer the camera (every development and automated run).' },
  { name: 'noSave', kind: 'switch', owner: '00-keel', describe: 'Do not read or write the player\'s progress (test runs).' },
  { name: 'noAudio', kind: 'switch', owner: 'host', describe: 'No sound at all: Tidewater\'s soundscape is not created, and the sound seam stays silent.' },
  { name: 'kick', kind: 'value', values: 'legacy', owner: '00-keel', describe: 'kick=legacy keeps the original kick detector and effort mapping.' },
  { name: 'turn', kind: 'value', values: 'legacy', owner: '00-keel', describe: 'turn=legacy keeps the Checkpoint 10 steering sense (D and a right lean turn left on screen).' },
  { name: 'bodyVideo', kind: 'value', values: 'a same-origin URL', owner: '00-keel', describe: 'Play a recorded clip through the body layer as if it were the camera (end-to-end tests).' },
  { name: 'bodyWorker', kind: 'value', values: '1', owner: '00-keel', describe: 'bodyWorker=1 tries pose detection in a worker (it fails to start in this app; main thread is the default).' },
  { name: 'crafts', kind: 'value', values: 'ids, comma separated', owner: '00-keel', describe: 'Limit the fleet to these craft, e.g. crafts=scull,rowboat (tests).' },
  { name: 'hud', kind: 'value', values: '0', owner: '00-keel', describe: 'hud=0 hides the pose tracker\'s own small HUD.' },
  // ---- new at Keel
  { name: 'date', kind: 'value', values: 'YYYY-MM-DD', owner: '00-keel', describe: 'Set the game\'s date (the daily seed, the week, the calendar). Time runs on from noon of that day.' },
  { name: 'soundLog', kind: 'switch', owner: '00-keel', describe: 'Log every bus event the sound seam hears, with its lateness, to the console (development).' },
  { name: 'markers', kind: 'value', values: 'demo', owner: '00-keel', describe: 'markers=demo places one of each default marker off the float (to look at the plain default look).' },
  // ---- reserved by the contract; declared here so their owners only have to read them
  { name: 'open', kind: 'switch', owner: '02-current', describe: 'Open bay: every body, place and event available at once, whatever chapter the player has reached (demonstrations).' },
  { name: 'persona', kind: 'value', values: 'newcomer | regular | chaser | lazy | seated | tired | erratic', owner: '09-lab', describe: 'The synthetic player the harness is running as (recorded with the run; the game may show it in development).' },
  { name: 'assist', kind: 'value', values: 'full | standard | expert', owner: '01-verb', describe: 'The assist level for this visit.' },
  { name: 'framing', kind: 'value', values: 'full | waist | seated', owner: '01-verb', describe: 'Force the framing instead of detecting it.' },
  { name: 'mood', kind: 'value', values: 'calm | steady | lively', owner: '02-current', describe: 'The mood of the outing (event length and count).' },
  { name: 'length', kind: 'value', values: 'dip | swim | voyage', owner: '02-current', describe: 'The length of the outing: 4, 10 or 18 minutes.' },
];

export default flags;
