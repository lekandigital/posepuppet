// Body hand-over (GAMEPLAY_VALIDATION.md): swim to the float, board the scull, row, return, board
// the seaplane, fly, land. "Boarding prompts are the right craft each time (the Dec 5 regression);
// no camera clipping through hulls."
import { score, DOLPHIN } from './_lib.mjs';
/** what the bus says was boarded, in order */
const boarded = (lab) => (lab ? lab.crafts.boarded : []);
export default {
  name: 'handover', title: 'Body hand-over',
  asks: 'A Regular swims to the float, boards the scull, rows, returns, boards a seaplane, flies and lands: the craft boarded is the craft wanted each time; no menu, no reload, no wrong prompt.',
  steps: [
    { id: 'scull', want: 'scull', policy: 'tw-row', persona: 'regular', seconds: 200 },
    { id: 'rowboat', want: 'rowboat', policy: 'tw-row-boat', persona: 'regular', seconds: 200 },
    { id: 'm33', want: 'm33', policy: 'tw-fly', persona: 'regular', seconds: 420 },
    { id: 's6b', want: 's6b', policy: 'tw-fly-s6b', persona: 'regular', seconds: 420 },
    { id: 'mc72', want: 'mc72', policy: 'tw-fly-mc72', persona: 'regular', seconds: 420 },
    // 02's hand-over inside an outing: to the float, both arms, the crossing, home, both arms, swimming again
    // (the events named were `crossing,narrows,pod-run` until 2026-12-25: since 2026-12-09 `crossing` is the scull's event
    // and the rowboat's is `crossing:rowboat`, and neither fitted that day's plan, so the step composed no boat at all. 02
    // found it and said what composes a hand-over for certain: REQUESTS.md, 02's entry of 2026-12-25 08:52.)
    { id: 'outing-with-a-row', want: 'rowboat', policy: 'cur-outing', persona: 'regular', seconds: 1100, flags: 'length=swim&events=crossing:rowboat,narrows', date: '2026-12-22' },
    // 03's whole rowing outing and 04's whole sortie, as their owners play them
    { id: 'row-outing', want: 'scull', policy: 'row-outing', seconds: 330, says: '03\'s regular' },
  ],
  columns: [
    { title: 'Wanted', value: (run, lab, x) => x.step.want },
    { title: 'Boarded (the bus)', value: (run, lab) => boarded(lab).join(', ') },
    { title: 'Arms up → aboard ms', value: (run, lab) => { const r = lab && lab.responses.rows.find((q) => q.move === 'arms up'); return r ? r.medianMs : null; } },
    { title: 'Mishaps', value: (run, lab) => (lab ? lab.crafts.mishaps : null) },
    { title: 'Stuck', value: (run, lab) => (lab ? lab.stuck.length : null) },
  ],
  checks: ({ runs }) => {
    const out = [];
    for (const x of runs.filter((r) => r.run)) {
      const b = boarded(x.lab), want = x.step.want;
      // the craft that was wanted is boarded, and nothing else is boarded before it (the Dec 5 regression: the wrong craft offered)
      out.push({ ok: b.length ? b[0] === want || (b.includes(want) && b.indexOf(want) === 0) : false, text: `${x.id}: wanted the ${want}; boarded ${b.join(', then ') || 'nothing'}` });
      out.push({ ok: x.passed === true, text: `${x.id}: ${x.verdict ?? 'no verdict'}` });
    }
    if (!out.length) out.push({ ok: null, text: 'nothing was played' });
    return out;
  },
  notes: ['Camera clipping through hulls cannot be judged from numbers: look at each step\'s contact sheet (play the scenario with --capture). Known at the Keel tag: the dolphin\'s chase camera passes through moored hulls (CONTRACT.md section 10).'],
};
