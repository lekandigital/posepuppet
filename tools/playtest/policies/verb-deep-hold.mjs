// The deep hold event (?event=deep-hold): dive and stay down. One number: the longest hold, in
// seconds. The player holds twice, for the persona's own length (lazy lets go early).
//   [VERB_PERSONA=lazy|regular|chaser|seated] node tools/playtest/play.mjs tidewater --policy=verb-deep-hold --inject [--capture]
import { PERSONAS, policyFor } from './verb-personas.mjs';
const who = process.env.VERB_PERSONA ?? 'regular';
const hold = { lazy: 4, regular: 10, chaser: 22, seated: 10, newcomer: 6 }[who] ?? 10;
export default {
  name: `verb-deep-hold${who === 'regular' ? '' : '-' + who}`,
  describe: `The deep-hold event played by ${who} (calibration skipped), holding about ${hold} s: the longest hold, and the mark.`,
  seconds: 90,
  flags: `assist=standard&trial=skip&event=deep-hold&persona=${who}`,
  state: ['verb', 'bus', 'verbEvent'],
  performer: PERSONAS[who].performer,
  policy: policyFor(who, { mode: 'hold', seconds: hold, event: true }),
  score({ mem }) {
    const e = mem.eventEnd;
    const ok = e && Math.abs(e.number - Math.min(hold, 20)) < 2.5;
    return { persona: who, 'held for about (s)': hold, 'the number': e ? `${e.number} ${e.unit}` : 'the event did not end', mark: e ? e.mark : null, verdict: ok ? `PASS: ${who} held ${e.number} s (mark ${e.mark})` : `FAIL: ${e ? e.number + ' s for a hold of ' + hold : 'the event did not end'}` };
  },
};
