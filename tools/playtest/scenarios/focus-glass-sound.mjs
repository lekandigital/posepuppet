// The interface and the sound, against Lekan's feedback of 2026-12-20 (09 Playtest Lab): the lab's own
// policies (lab-glass, lab-glass-restore, lab-sound say what each checks and what it cannot).
// A step whose feature is not in the tree says "not in this build": a feature that is not there is
// never reported as passing.
import { score } from './_lib.mjs';
export default {
  name: 'focus-glass-sound', title: 'Glass and sound: the real menu, three styles, the saved choice, the engine running',
  asks: 'Do the three glass styles each really draw when chosen through the menu, is the choice saved and restored, is the sound engine running and on time, and does it follow the dolphin under water?',
  steps: [
    { id: 'glass', policy: 'lab-glass', stills: 2 },
    { id: 'glass-restore', policy: 'lab-glass-restore', stills: 4 },
    { id: 'sound', policy: 'lab-sound' },
  ],
  columns: [{ title: 'Styles drawn', value: (run) => (run.facts && run.facts.ui ? run.facts.ui.draws.join(' → ') : null) }, { title: 'Sound engine', value: (run) => (run.facts && run.facts.sound ? `${run.facts.sound.phase}, ${run.facts.sound.started} started` : null) }, { title: 'Late ms', value: (run) => score(run, 'how late each was (ms)') }],
  notes: ['Mute is not covered (lab-sound.mjs says why). How the glass looks and how the game sounds are for a person: the stills of the glass step, and 06\'s listening page.'],
};
