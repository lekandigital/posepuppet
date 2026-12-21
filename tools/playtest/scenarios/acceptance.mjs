// A short acceptance set for an INTEGRATION build (10 First Light), 09 Playtest Lab, 2026-12-21.
// Fifteen short runs, one at a time, each a check the lab has already proved on its owner's own
// branch, each required to be borne out by the game's own bus and state. It is meant to be given early
// and often:
//
//   /Users/lekan/Dev/tidewater-game/09-lab/tools/playtest/box.sh scenario acceptance --from=<the integration worktree> --name=<a new name>
//   … --only=alive,glass,sound      a part of it        … --dry      what a half-played table holds
//
// The served build is checked byte for byte against <the integration worktree> before the first step;
// the exit status is 0 only if every step passed, 1 if one failed, 4 if nothing failed but something
// is unsettled. A step whose feature or policy is not in the build says "not in this tree / not in
// this build" and leaves the table unsettled: IT IS NEVER COUNTED AS A PASS, and neither is a SKIP or
// a process that merely ended cleanly.
// What it does NOT do: time anything (the box's card is shared: every figure is unjudged; uncontended
// performance runs are the integration session's), look at anything (open the stills and videos), or
// say how anything feels.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { score } from './_lib.mjs';
const TRACE = existsSync(fileURLToPath(new URL('../policies/wt-trace.mjs', import.meta.url)));
const safe = ['no-penetration', 'camera-clear', 'above-bed'];
export default {
  name: 'acceptance', title: 'Acceptance set for an integration build',
  asks: 'Is the integrated game alive by body, and does each feature that was accepted on its own branch still pass its lab check here: the four glass styles and their saved choice, the sound running, muting and held by a pause, a whole flight with a soft arrival, the skim, the dive to the ruins and back with stone holding, a flying animal chosen freely with nothing asked?',
  steps: [
    { id: 'alive', policy: 'tw-tour', persona: 'regular', seconds: 300 },
    { id: 'glass', policy: 'lab-glass', stills: 2 },
    { id: 'glass-restore', policy: 'lab-glass-restore' },
    { id: 'sound', policy: 'lab-sound' },
    { id: 'mute', policy: 'lab-mute', options: ['--audio'] },
    { id: 'pause', policy: 'lab-pause', options: ['--audio'] },
    { id: 'naturalist', policy: 'lab-naturalist' },
    { id: 'flight', policy: 'lab-flight' },
    // 18's skim (after 72ab1f9): 18's own script, flown unchanged and read by the lab (policies/lab-skim.mjs says how)
    { id: 'skim', script: 'policies/lab-skim.mjs', args: ({ dir, url }) => ['skim', dir, url], ...(TRACE ? {} : { skip: "18 Flight's script (tools/playtest/policies/wt-trace.mjs) is not in this tree" }) },
    { id: 'swim-tour', policy: 'deep-tour-keys', requires: ['deep-reached:12', ...safe, 'surfaced'] },
    { id: 'swim-wall', policy: 'deep-block-wall-fast', requires: ['touched-stone', 'fast-impact:7', ...safe] },
    { id: 'swim-control', policy: 'deep-tour-keys', flags: 'deep=off', control: { expect: 'fail', says: 'the parent build\'s behaviour (the tour with the underwater layer off)' } },
    { id: 'animal-choose', policy: 'bird-choose', requires: ['no-outing-aloft', 'no-passage-clock'] },
    { id: 'animal-free', policy: 'bird-free-pteranodon', requires: ['bird-took-off', 'no-outing-aloft', 'no-passage-clock'] },
    { id: 'animal-route', policy: 'bird-route-body', requires: ['bird-took-off:lighthouse', 'bird-landed:flower', 'bird-relaunched', 'bird-flown-by:body', 'no-outing-aloft', 'no-passage-clock'] },
  ],
  columns: [{ title: 'What the policy said', value: (run) => String(score(run, 'verdict') ?? run.verdict ?? '').slice(0, 80) }],
  checks: ({ byId }) => [{ ok: byId.alive.run ? byId.alive.passed === true : null, text: 'the integrated game loads, takes the standing start and is swum by body' }],
  notes: ['Both worlds: this set plays the world the build loads by default. For the other, give it again with --flags=world=legacy (or the flag the integration build uses) and a new --name.',
    'Each step\'s own file in tools/playtest/policies/ says exactly what it checks and what it cannot. The limits that are the lab\'s own proposals are named there.'],
};
