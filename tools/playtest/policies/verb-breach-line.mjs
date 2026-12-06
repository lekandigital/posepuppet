// The breach line (the Breach game as an event), run by the verb's own stand-in for the director
// (?event=breach-line). The player follows the game: rhythm, then dive and burst, chaining off
// clean entries. One number: metres of air in the best chain.
//   [VERB_PERSONA=lazy|regular|chaser] node tools/playtest/play.mjs tidewater --policy=verb-breach-line --inject [--capture]
import { PERSONAS, policyFor, summary } from './verb-personas.mjs';
const who = process.env.VERB_PERSONA ?? 'chaser';
export default {
  name: `verb-breach-line${who === 'chaser' ? '' : '-' + who}`,
  describe: `The breach-line event played by ${who} (calibration skipped): metres of air in the best chain, and the mark.`,
  seconds: 130,
  flags: `assist=standard&trial=skip&event=breach-line&persona=${who}`,
  state: ['verb', 'bus', 'verbEvent'],
  performer: PERSONAS[who].performer,
  policy: policyFor(who, { mode: 'leaps', leaps: 99, tier: who === 'lazy' ? undefined : 2, chain: true, chainKick: 3.8, gate: 'breach', event: true }),
  score({ mem }) {
    const r = summary(mem);
    const e = mem.eventEnd;
    return { persona: who, 'the number': e ? `${e.number} ${e.unit}` : 'the event did not end', mark: e ? e.mark : null, leaps: r.leaps, 'longest chain': r['longest chain'], verdict: e ? `PASS: ${who} made ${e.number} m of air in a chain (mark ${e.mark})` : 'FAIL: the event did not end' };
  },
};
