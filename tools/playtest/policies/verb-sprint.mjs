// The porpoise sprint event (?event=porpoise-sprint): skip along the surface. One number: metres.
//   [VERB_PERSONA=lazy|regular|chaser] node tools/playtest/play.mjs tidewater --policy=verb-sprint --inject [--capture]
import { PERSONAS, policyFor } from './verb-personas.mjs';
const who = process.env.VERB_PERSONA ?? 'regular';
export default {
  name: `verb-sprint${who === 'regular' ? '' : '-' + who}`,
  describe: `The porpoise-sprint event played by ${who} (calibration skipped): metres covered, and the mark.`,
  seconds: 80,
  flags: `assist=standard&trial=skip&event=porpoise-sprint&persona=${who}`,
  state: ['verb', 'bus', 'verbEvent'],
  performer: PERSONAS[who].performer,
  policy: policyFor(who, { mode: 'skip', seconds: 60, tier: 1, hz: who === 'chaser' ? 1.15 : 1.0, depth: who === 'chaser' ? 0.44 : 0.4, event: true }),
  score({ mem }) {
    const e = mem.eventEnd;
    return { persona: who, 'the number': e ? `${e.number} ${e.unit}` : 'the event did not end', mark: e ? e.mark : null, skips: mem.hops ?? 0, 'top speed (m/s)': +(mem.speedMax ?? 0).toFixed(1), verdict: e ? `PASS: ${who} covered ${e.number} m (mark ${e.mark}), ${mem.hops ?? 0} skips` : 'FAIL: the event did not end' };
  },
};
