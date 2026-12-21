// Flight: the skim (18 Flight, 2026-12-21), for flight acceptance (09 Playtest Lab).
// "Too fast to alight, a gentle touch of the water is no longer an arrival": brush the sea at 200 and at
// 280 km/h in the M.33 with Mouse Aim and the ground assistance on, and fly on.
//
// Every step is 18's own script (`policies/wt-trace.mjs … skim`, a frame clock of its own: the same hand on
// any machine, and nothing here a speed or a frame rate), flown unchanged by `policies/lab-skim.mjs`, which
// reads 18's record by the limits 18 proposed (REQUESTS.md, 2026-12-21 16:49 EST) and says what each check
// is. 18's `ok` (nothing threw, nothing damaged) is never taken for the verdict: a flight that missed the
// water is a FAILURE of a skim, and a dive that is meant to end in the sea is not a failure of the dive.
//
//   skim, skim-red   the skim itself, in the build's own M.33 and in the red one where the tree has it (filmed)
//   dive             the assistance off and a ten-degree dive: still a mishap
//   wide             the same brush at other frame rates, in the other preset, in the two racers
//   without, without-dive   CONTROLS: the same build with ?flyWithout=skim (the layer as it was): she is held
//                    off the water, and the dive is a mishap either way. Counted as neither pass nor failure
//
// On a tree without 18's skim every step says "not in this build".
// The ordinary flights (take-off, reversals, free look, views, a landing the game did not judge hard) are
// `focus-flight`: play both on a build that is to be accepted.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const RED = existsSync(here('../../../apps/tidewater-dolphin/public/models/arcade/m33-porco-rosso.glb'));
const TRACE = existsSync(here('../policies/wt-trace.mjs'));
const none = TRACE ? {} : { skip: "18 Flight's script (tools/playtest/policies/wt-trace.mjs) is not in this tree" };
const fly = (which, ...more) => ({ script: 'policies/lab-skim.mjs', args: ({ dir, url }) => [which, dir, url, ...more], ...none });
const pass = (name) => (run) => { const p = ((run && run.passes) || []).find((x) => x.name === name); return p ? `${p.contacts ?? '—'} · ${p.lowM} · ${p.peakG}` : '—'; };
export default {
  name: 'focus-skim', title: 'Flight: the skim: a gentle touch of the sea at speed is flown through, not an arrival',
  asks: 'At 200 and at 280 km/h on the Calm sea, with Mouse Aim and the ground assistance on: does she touch the water and fly on (still flying at every moment, no arrival, take-off or mishap on the bus, 04\'s counts unmoved, no damage, never over 2.6 g)? Is a steep dive with the assistance off still a mishap? Does the same hold at other frame rates, in the other preset and in the racers? And is the build with the skim switched off what it was?',
  steps: [
    { id: 'skim', ...fly('skim'), says: 'the build\'s own M.33' },
    { id: 'skim-red', ...fly('skim', '--red', '--film'), says: 'the red M.33, filmed', ...(RED ? {} : { skip: 'the red M.33 (models/arcade/m33-porco-rosso.glb, branch asset/m33-porco-rosso) is not in this tree' }) },
    { id: 'dive', ...fly('dive'), says: 'assistance off, a ten-degree dive' },
    { id: 'wide', ...fly('wide'), says: 'other frame rates, the other preset, the racers' },
    { id: 'without', ...fly('without'), says: '?flyWithout=skim', control: { expect: 'pass', says: 'the layer as it was: held off the water, no contact' } },
    { id: 'without-dive', ...fly('without-dive'), says: '?flyWithout=skim, the dive', control: { expect: 'pass', says: 'the layer as it was: the dive is a mishap' } },
  ],
  columns: [
    { title: 'Checks', value: (run) => (run && run.checks ? `${run.checks.filter((c) => c.judged && c.ok).length} of ${run.checks.filter((c) => c.judged).length}` : '—') },
    { title: '200 km/h: contacts · keel lowest m · most g', value: pass('pass200') },
    { title: '280 km/h: contacts · keel lowest m · most g', value: pass('pass280') },
    { title: 'Other passes (how each ended, contacts)', value: (run) => ((run && run.passes) || []).filter((p) => !/^pass(200|280)$/.test(p.name)).map((p) => `${p.name}: ${p.endMode}, ${p.contacts ?? 0}`).join('; ') || '—' },
    { title: "18's own ok", value: (run) => (run && run.script ? String(run.script.ok) : '—') },
    { title: 'Game seconds', value: (run) => (run && run.script ? run.script.gameSeconds : '—') },
  ],
  notes: [
    'Each step\'s checks, one by one, are in its folder\'s `result.json` (`checks`: judged ones say yes or NO; notes are reported and not judged); 18\'s own record, stills and films are in its `flight/`.',
    'The limits are 18\'s proposals, taken as they were given: 2.6 g, a keel never under 1.5 m with the skim off, at least one contact with it on. A contact is the game\'s own count (`state().flight.skim.contacts`).',
    'Flown on a frame clock of the script\'s own (the page loaded with ?bench), begun in the air by the flight harness (`__FLIGHT.place`): not a take-off, not a landing, and nothing here is a speed or a frame rate. Direct controls and the rougher seas are flown and reported in `wide`, not judged.',
    'What a touch looks like (the spray, the wake she leaves) and how it feels are for a person: look at `skim-red/flight/film-chase200.mp4`, `film-chase280.mp4` and the stills.',
  ],
};
