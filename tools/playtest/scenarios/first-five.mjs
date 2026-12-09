// First five minutes (GAMEPLAY_VALIDATION.md): a Newcomer from a fresh profile.
import { score, dead, DOLPHIN } from './_lib.mjs';
export default {
  name: 'first-five', title: 'First five minutes',
  asks: 'A Newcomer from a fresh profile: time to upright, to the first counted kick, to the first tier, to the first breach; no dead time over 10 s; no keyboard needed.',
  steps: [
    { id: 'newcomer', policy: 'tw-first', persona: 'newcomer', seconds: 300 },
    { id: 'newcomer-outing', policy: 'tw-first', persona: 'newcomer', seconds: 300, flags: `length=dip&${DOLPHIN}`, date: '2026-12-21', says: 'with the day\'s current' },
    { id: 'regular', policy: 'tw-first', persona: 'regular', seconds: 300 },
    // the owners' own first-minutes policies, as they wrote them
    { id: 'verb-first-breach', policy: 'verb-first-breach', seconds: 200, says: '01\'s newcomer' },
    { id: 'outing-newcomer-dip', policy: 'cur-outing', seconds: 480, flags: `length=dip&persona=newcomer&${DOLPHIN}`, date: '2026-12-22', says: '02\'s newcomer' },
  ],
  columns: [
    { title: 'Upright s', value: (run) => score(run, 'to "upright" (s)') },
    { title: 'First kick s', value: (run) => score(run, 'to the first counted kick (s)') },
    { title: 'First tier s', value: (run) => score(run, 'to the first surge tier (s)') },
    { title: 'First breach s', value: (run) => score(run, 'to the first breach (s)') ?? score(run, 'first breach after the standing start (s)') },
    { title: 'Nothing to do, longest s', value: (run, lab) => dead(lab) },
    { title: 'Keys', value: (run) => (run.player ? run.player.keyPresses : null) },
  ],
  checks: ({ byId }) => {
    const n = byId.newcomer, out = [];
    out.push({ ok: n.run ? n.passed === true : null, text: 'a Newcomer reaches a first breach within 90 s of the standing start, using only what is on screen' });
    out.push({ ok: n.lab ? n.lab.dead.longestS <= 10 : null, text: `no stretch over 10 s with nothing on screen to do or follow (longest: ${n.lab ? n.lab.dead.longestS : '?'} s)` });
    out.push({ ok: n.run && n.run.player ? n.run.player.keyPresses === 0 : null, text: 'no key was needed' });
    return out;
  },
  notes: ['At the Keel tag there is no current, no cue and no tier: the dead-time line there is a fact about that build, not a fault of the newcomer.'],
};
