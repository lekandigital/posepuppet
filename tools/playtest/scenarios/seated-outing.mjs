// Seated outing (GAMEPLAY_VALIDATION.md): "completes with marks".
import { score, outing, bestMark, MARK, DOLPHIN } from './_lib.mjs';
export default {
  name: 'seated-outing', title: 'Seated outing',
  asks: 'A Seated player (waist-up landmarks only; and on a chair with the legs in view) plays the whole game and earns marks.',
  steps: [
    { id: 'tour-seated', policy: 'tw-tour', persona: 'seated', seconds: 300 },
    { id: 'tour-chair', policy: 'tw-tour', persona: 'seated:chair', seconds: 300 },
    { id: 'breach-seated', policy: 'tw-breach', persona: 'seated', seconds: 170 },
    { id: 'verb-seated', policy: 'verb-seated', seconds: 220, says: '01\'s seated' },
    { id: 'outing-seated', policy: 'cur-outing', persona: 'seated', seconds: 900, flags: `length=swim&${DOLPHIN}`, date: '2026-12-21' },
    { id: 'row-seated', policy: 'row-seated', seconds: 330, says: '03\'s seated' },
    { id: 'regatta-seated', policy: 'row-regatta-seated', seconds: 330, says: '03\'s seated' },
  ],
  columns: [
    { title: 'Framing the game saw', value: (run) => score(run, 'framing') ?? (run.player && run.player.bus && run.player.bus.byType['body:framing'] ? 'published' : null) },
    { title: 'Outing finished', value: (run, lab) => (outing(lab) ? (outing(lab).finished ? 'yes' : 'NO') : null) },
    { title: 'Best mark', value: (run, lab) => (bestMark(lab) === null ? null : MARK[bestMark(lab)]) },
    { title: 'Best leap m', value: (run, lab) => (lab ? lab.earned.bestLeapM : null) },
    { title: 'Kicks counted', value: (run) => (run.analysis.effort ? run.analysis.effort['kicks counted by body-input'] : null) },
  ],
  checks: ({ runs, byId }) => {
    const got = runs.filter((x) => x.run);
    const out = [{ ok: got.length ? got.every((x) => x.passed !== false) : null, text: `every seated run passed its own policy's verdict (${got.filter((x) => x.passed === true).length} of ${got.length})` }];
    const o = byId['outing-seated'];
    out.push({ ok: o && o.lab && o.lab.outings.length ? o.lab.outings[0].finished && bestMark(o.lab) !== null && bestMark(o.lab) >= 1 : null, text: 'a seated player completes an outing with marks' });
    return out;
  },
};
