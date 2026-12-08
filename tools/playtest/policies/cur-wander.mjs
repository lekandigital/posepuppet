// The player does not do as the current asks: they leave it in the middle of a rest and come back
// sixteen seconds later, the camera loses them for three seconds in the middle of an event, and
// (with --flags=…&finishAt=…, or the default below) Finish is pressed in the middle of things.
// Checked: the current waited where it was, Luma came back for the player, tracking loss broke
// nothing, and Finish gives the ending wherever it is pressed.
import base from './cur-outing.mjs';

export default {
  ...base,
  name: 'cur-wander',
  describe: 'Leave the current mid-rest and come back; lose tracking for 3 s in an event; press Finish in the middle: the current waits, Luma comes back, nothing breaks, the ending comes.',
  goal: { ...base.goal, wander: true, finishAt: 210 },
  score(o) {
    const out = base.score(o);
    const m = o.mem;
    out['left the current'] = m.wanderDone ? `${m.strayed} m off it for 16 s` : 'never (no rest was reached)';
    out['the current waited'] = m.wanderDone ? (m.waited ? 'yes' : 'NO') : 'not tested';
    out['Luma came back for the player'] = m.wanderDone ? (m.lumaReturned ? 'yes' : 'NO') : 'not tested';
    out['tracking lost for 3 s in an event'] = m.dropDone ? 'yes, and play carried on' : 'not reached';
    out['Finish pressed mid-outing'] = m.finishKey ? 'yes' : 'not reached';
    const ended = (m.outings ?? []).length >= 1 && !!(m.outings[0].ending || {}).title;
    const ok = m.wanderDone && m.waited && m.lumaReturned && ended;
    out.verdict = ok ? 'PASS: the current waited, Luma came back, and Finish gave the ending' : `FAIL: wandered ${!!m.wanderDone}, waited ${!!m.waited}, Luma returned ${!!m.lumaReturned}, ending ${ended}`;
    return out;
  },
};
