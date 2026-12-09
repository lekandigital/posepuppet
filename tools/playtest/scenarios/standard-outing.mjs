// Standard outing (GAMEPLAY_VALIDATION.md): a Regular through a 10-minute current on three daily seeds.
import { score, outing, DOLPHIN, DATES } from './_lib.mjs';
const pct = (x) => (x === null || x === undefined ? null : `${Math.round(x * 100)} %`);
export default {
  name: 'standard-outing', title: 'Standard outing',
  asks: 'A Regular through a ten-minute current on three daily seeds: segment timings against the template, each rest at least as long as its event, the peak at 60 to 80 %, the finish reached, the ending card shown, active minutes reported.',
  steps: DATES.map((date, i) => ({ id: `swim-${date.slice(5)}`, policy: 'cur-outing', persona: 'regular', seconds: 900, flags: `length=swim&${DOLPHIN}${i === 1 ? '&allout' : ''}`, date })),
  columns: [
    { title: 'Planned', value: (run, lab) => outing(lab) && outing(lab).plannedS },
    { title: 'Played', value: (run, lab) => outing(lab) && outing(lab).playedS },
    { title: 'Events done', value: (run, lab) => outing(lab) && `${outing(lab).events.filter((e) => e.outcome === 'done').length} of ${outing(lab).events.length}` },
    { title: 'Peak at', value: (run, lab) => outing(lab) && pct(outing(lab).peakAt) },
    { title: 'Short rests', value: (run, lab) => outing(lab) && outing(lab).shortRests.length },
    { title: 'Finished', value: (run, lab) => outing(lab) && (outing(lab).finished ? 'yes' : 'NO') },
    { title: 'Closed by', value: (run) => score(run, 'closed by') },
    { title: 'Active min', value: (run) => { const e = run.lab && run.lab.bus.types.includes('outing:end'); return e ? 'reported' : null; } },
  ],
  checks: ({ runs }) => {
    const got = runs.filter((x) => x.lab && x.lab.outings.length);
    if (!got.length) return [{ ok: null, text: 'no outing was played in this tree (02 The Current\'s policy and director are not here)' }];
    const O = got.map((x) => x.lab.outings[0]);
    return [
      { ok: O.every((o) => o.finished), text: `every outing reached its finish (${O.filter((o) => o.finished).length} of ${O.length})` },
      { ok: O.every((o) => o.shortRests.length === 0), text: 'each rest was at least as long as the event before it' },
      { ok: O.every((o) => o.peakAt === null || (o.peakAt >= 0.6 && o.peakAt <= 0.8)), text: `the peak fell at 60 to 80 % (${O.map((o) => pct(o.peakAt) ?? 'no peak').join(', ')})` },
      { ok: O.every((o) => o.hardPairs.length === 0), text: 'no two hard events in a row' },
      { ok: O.every((o) => o.ratio === null || (o.ratio >= 0.8 && o.ratio <= 1.25)), text: `played time within 80 to 125 % of the plan (${O.map((o) => pct(o.ratio)).join(', ')})` },
      { ok: new Set(O.flatMap((o) => o.events.map((e) => e.event))).size >= 4, text: `variety: ${new Set(O.flatMap((o) => o.events.map((e) => e.event))).size} different events across the three days` },
    ];
  },
};
