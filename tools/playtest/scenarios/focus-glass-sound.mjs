// HISTORICAL since 2026-12-24 for a build whose default interface is Astra's own frame: there, use
// scenarios/focus-frame.mjs (the real controls) and scenarios/acceptance.mjs. This set stays for a build whose
// interface is the earlier one (an owner's branch before 2026-12-23, or a visit with ?ui=port): `glass` looks for
// that interface's buttons, and `naturalist` can only SKIP in a build with one narrator.
// The interface and the sound, against Lekan's feedback of 2026-12-20 and his list of 2026-12-21 (09
// Playtest Lab): the lab's own policies (each file says what it checks and what it cannot).
//   glass             all four styles through the real menu (astra, enhanced, Astra Reference, original):
//                     each really drawn, pressed, saved; what keys do behind the open menu; Astra
//                     Reference holding the bay and letting it go (pause)
//   glass-restore     Astra Reference saved before the game loads: does it come back after a reload
//   glass-restore-enhanced   the same for Enhanced
//   sound             the probed engine running and on time; its mixer against the listener (the camera)
//                     through the surface, with the swimmer's and the camera's positions beside it
//   mute              the game's sound really on (--audio): M silences the arcade engine's master and
//                     gives it back
//   naturalist        only where the build names a complete Naturalist set and has 02's outing: narration
//                     on, the Naturalist chosen, each line read at its moment by the Naturalist alone
// A step whose feature is not in the tree says "not in this build": a feature that is not there, a
// SKIP, or a process that merely ended cleanly, is never reported as a pass. Real acceptance of sound
// and glass together is on the integration build (scenarios/acceptance.mjs); on an owner's own
// branch this is a rehearsal of the checks.
import { score } from './_lib.mjs';
export default {
  name: 'focus-glass-sound', title: 'Glass and sound: four styles through the real menu, the saved choice, keys behind the menu, the bay held; the engine running, its mixer against the camera, mute, pause',
  asks: 'Do all four glass styles really draw when chosen through the menu, is the choice saved and restored, is the game left alone behind Astra Reference\'s menu and held still; is the sound engine running and on time, does its underwater state follow the camera it listens from, and does mute silence it?',
  steps: [
    { id: 'glass', policy: 'lab-glass', stills: 2 },
    { id: 'glass-restore', policy: 'lab-glass-restore', stills: 4 },
    { id: 'glass-restore-enhanced', policy: 'lab-glass-restore-enhanced' },
    { id: 'sound', policy: 'lab-sound' },
    { id: 'mute', policy: 'lab-mute', options: ['--audio'] },
    { id: 'pause', policy: 'lab-pause', options: ['--audio'] },
    { id: 'naturalist', policy: 'lab-naturalist' },
  ],
  columns: [{ title: 'Styles drawn', value: (run) => (run.facts && run.facts.ui ? run.facts.ui.draws.join(' → ') : null) }, { title: 'Sound engine', value: (run) => (run.facts && run.facts.sound ? `${run.facts.sound.phase}, ${run.facts.sound.started} started` : null) },
    { title: 'Mixer after the listener, s (median / most)', value: (run) => { const u = score(run, 'under'); return u ? `${u.lagMedianS} / ${u.lagMaxS}` : null; } },
    { title: 'Listener under with the dolphin in the air, %', value: (run) => { const u = score(run, 'under'); return u ? u.listenerUnderInAirPct : null; } }, { title: 'Late ms', value: (run) => score(run, 'how late each was (ms)') }],
  notes: ['How the glass looks and how the game sounds are for a person: the stills of the glass step, and 06\'s listening page.',
    'Behind the menus of Original, Astra and Enhanced the keys\' effect on the game is reported, not judged: 07 says only Astra Reference holds the bay.',
    'The 0.4 s allowed between the listener and the mixer is the lab\'s proposal (the mixer\'s own time constant is 0.06 s).'],
};
