// The sound's URL flags (06 Sound). Pure data: see ../kernel/flags.ts.
import type { FlagDef } from '../kernel/flags';

const flags: FlagDef[] = [
  { name: 'soundProbe', kind: 'switch', owner: '06-sound', describe: 'Run the arcade sound and measure it (event to sound, rendered onset, voices, nodes) for automated play. With ?noAudio the whole sound engine still runs and nothing reaches the device.' },
  { name: 'soundTapeTo', kind: 'value', owner: '06-sound', describe: 'With ?soundProbe: a port on this machine (127.0.0.1) where make/tape-receiver.mjs is listening. The probe sends its tape and measurements there every five seconds, so that nothing large is put on the bus.' },
  { name: 'soundAuto', kind: 'switch', owner: '06-sound', describe: 'Do not wait for Tidewater\'s own sound to be unlocked by a click: open an audio context at once (automated play, where the browser allows it).' },
  { name: 'soundQuiet', kind: 'switch', owner: '06-sound', describe: 'The "Quieter" setting for this visit: engines, wind and music held down; the moves\' confirmations as they are.' },
  { name: 'soundVoice', kind: 'switch', owner: '06-sound', describe: 'Narration on for this visit (it is off unless the player turns it on).' },
  { name: 'soundNarrator', kind: 'value', owner: '06-sound', describe: 'Who reads the narration for this visit: george (the original) or naturalist. Anything else is george. It chooses the reader only: narration is still off unless it is turned on (?soundVoice, or the player\'s setting).' },
  { name: 'soundPteroVoice', kind: 'switch', owner: '06-sound', describe: 'The Pteranodon\'s speculative voice on for this visit (nobody knows what one sounded like; it is off unless the player turns it on).' },
];

export default flags;
