// The baseline: everything that can be played at the Keel tag (the dolphin, Breach, the boats, the
// aircraft), by the personas that apply. What every later build is compared against.
import { score } from './_lib.mjs';
export default {
  name: 'baseline', title: 'Baseline (the game as it stands in this tree)',
  asks: 'Everything playable at the Keel tag, by body: the tour, the Breach game, both rowing boats, the three aircraft, the kernel\'s seams, an impatient start; the same tour as each persona; and a newcomer\'s first minutes.',
  steps: [
    { id: 'tour', policy: 'tw-tour', persona: 'regular', seconds: 300 },
    { id: 'eager', policy: 'tw-eager', seconds: 30 },
    { id: 'seams', policy: 'tw-keel-seams', seconds: 40 },
    { id: 'breach', policy: 'tw-breach', persona: 'regular', seconds: 170 },
    { id: 'row-scull', policy: 'tw-row', persona: 'regular', seconds: 200 },
    { id: 'row-rowboat', policy: 'tw-row-boat', persona: 'regular', seconds: 200 },
    { id: 'fly-m33', policy: 'tw-fly', persona: 'regular', seconds: 420 },
    { id: 'fly-s6b', policy: 'tw-fly-s6b', persona: 'regular', seconds: 420 },
    { id: 'fly-mc72', policy: 'tw-fly-mc72', persona: 'regular', seconds: 420 },
    { id: 'first-newcomer', policy: 'tw-first', persona: 'newcomer', seconds: 300 },
    { id: 'first-regular', policy: 'tw-first', persona: 'regular', seconds: 300 },
    // the tour as every other persona
    ...['newcomer', 'chaser', 'lazy', 'lazy:always', 'seated', 'seated:chair', 'tired:45', 'erratic', 'keyboard'].map((p) => ({ id: `tour-${p.replace(':', '-')}`, policy: 'tw-tour', persona: p, inject: p !== 'keyboard', seconds: 300 })),
    { id: 'breach-chaser', policy: 'tw-breach', persona: 'chaser', seconds: 170 },
    { id: 'breach-lazy', policy: 'tw-breach', persona: 'lazy:always', seconds: 170 },
  ],
  columns: [
    { title: 'What the policy counted', value: (run) => score(run, 'goals reached') ?? score(run, 'jump heights (m)') ?? score(run, 'rounds played') ?? null },
    { title: 'Body travel m', value: (run) => (run.player ? run.player.travelM : null) },
    { title: 'Kick → counted ms', value: (run, lab) => { const r = lab && lab.responses.rows.find((x) => x.move === 'kick'); return r ? r.medianMs : null; } },
    { title: 'Best leap m', value: (run, lab) => (lab ? lab.earned.bestLeapM : null) },
    { title: 'Nothing to do, longest s', value: (run, lab) => (lab ? lab.dead.longestS : null) },
    { title: 'Stuck', value: (run, lab) => (lab ? lab.stuck.length : null) },
  ],
  checks: ({ byId }) => {
    const p = (id) => (byId[id] && byId[id].run ? byId[id].passed === true : null);
    return [
      { ok: p('tour'), text: 'the tour is swum by body (the wreck, the temple, a breach, the dock)' },
      { ok: p('breach'), text: 'three rounds of Breach are played by body' },
      { ok: p('row-scull') && p('row-rowboat'), text: 'both rowing boats are boarded by raising both arms, and rowed' },
      { ok: p('fly-m33'), text: 'the M.33 flies a circuit by body, board to moor' },
      { ok: p('fly-s6b') === null || p('fly-mc72') === null ? null : p('fly-s6b') && p('fly-mc72'), text: 'the S.6B and the M.C.72 do too (not at the Keel tag: Keel recorded tw-fly as failing there, and 04 Seaplanes mended all three)' },
      { ok: p('first-newcomer'), text: 'a Newcomer reaches a first breach within 90 s using only what is on screen (the Keel tag has no verb, no cue and no current: 01 and 02 are what answer this)' },
      { ok: p('seams') && p('eager'), text: 'the kernel\'s seams read from outside; a lean is not taken as upright' },
    ];
  },
};
