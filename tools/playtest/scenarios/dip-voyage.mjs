// Dip and voyage (GAMEPLAY_VALIDATION.md): the 4 and 18 minute shapes.
import { outing, DOLPHIN } from './_lib.mjs';
const pct = (x) => (x === null || x === undefined ? null : `${Math.round(x * 100)} %`);
export default {
  name: 'dip-voyage', title: 'Dip and voyage',
  asks: 'A Regular through the 4-minute and the 18-minute shapes of the outing.',
  steps: [
    { id: 'dip', policy: 'cur-outing', persona: 'regular', seconds: 420, flags: `length=dip&${DOLPHIN}`, date: '2026-12-21' },
    { id: 'voyage', policy: 'cur-outing', persona: 'regular', seconds: 1500, flags: `length=voyage&${DOLPHIN}&allout`, date: '2026-12-22' },
  ],
  columns: [
    { title: 'Planned', value: (run, lab) => outing(lab) && outing(lab).plannedS }, { title: 'Played', value: (run, lab) => outing(lab) && outing(lab).playedS },
    { title: 'Events done', value: (run, lab) => outing(lab) && `${outing(lab).events.filter((e) => e.outcome === 'done').length} of ${outing(lab).events.length}` },
    { title: 'Peak at', value: (run, lab) => outing(lab) && pct(outing(lab).peakAt) }, { title: 'Finished', value: (run, lab) => outing(lab) && (outing(lab).finished ? 'yes' : 'NO') },
  ],
  checks: ({ byId }) => ['dip', 'voyage'].map((id) => { const o = byId[id].lab && byId[id].lab.outings[0]; return { ok: o ? o.finished && o.shortRests.length === 0 : null, text: `the ${id} is played to its ending with every rest as long as its event${o ? ` (played ${o.playedS} of ${o.plannedS} s)` : ''}` }; }),
};
