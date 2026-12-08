// The current is declined: the player swims PAST every other gate it is offered (the first, the
// third …) and through the rest. Checked: a declined event costs nothing and says nothing, the
// current carries on to the next rest, and the outing still ends in its ending.
//   --flags=length=swim   (default)      persona, events and date as for cur-outing
import base from './cur-outing.mjs';

export default {
  ...base,
  name: 'cur-decline',
  describe: 'Swim past every other gate (decline the event) and through the rest: the current carries on, and the outing still ends well.',
  goal: { ...base.goal, decline: 'odd' },
  score(o) {
    const out = base.score(o);
    const last = (o.mem.outings ?? [])[0]?.last ?? {};
    const declined = last.declined ?? 0;
    const rows = (last.actual ?? []).filter((r) => r.kind === 'event');
    out['events declined by swimming past'] = `${declined} of ${rows.length} offered`;
    const ok = declined >= 1 && rows.some((r) => r.outcome === 'done') && String(out.verdict).startsWith('PASS');
    out.verdict = ok ? `PASS: ${declined} event(s) declined by swimming past, the rest taken, and the outing ended in its ending` : `FAIL: ${declined} declined; ${out.verdict}`;
    return out;
  },
};
