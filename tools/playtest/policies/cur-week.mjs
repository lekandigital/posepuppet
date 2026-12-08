// A simulated week, by body: seven days with a set clock, a dip each day it is played, then a gap of
// six days and one more. The game's clock is moved on between outings (window.__ARCADE.current
// .nextDay: the same thing as opening the page on that date); nothing else is touched, and the
// progress document lives in the page for the length of the run (a playtest never writes the
// player's own).
//
// Days played: 1, 2, 3 (the tide is kept on the second or third), 5, 8 (a new week: the log's second
// chapter is open), then 14 (six days away: the welcome back). Checked from the game's own report
// after each ending: the tide kept and then held across the week boundary, a chapter opened after a
// kept week, marks earned, and a short easy current with no word about absence after the gap.
//   run with --flags=journey so that the chapters are in force (a ?noSave run is otherwise open bay)
import base from './cur-outing.mjs';

export default {
  ...base,
  name: 'cur-week',
  describe: 'Seven dips over a simulated fortnight (days 1, 2, 3, 5, 8, then 14): the tide kept, a chapter opened, marks earned, the welcome back after six days away.',
  seconds: 2700,
  flags: 'journey&length=dip&date=2027-01-04',
  // days: how many outings; gaps[n]: days moved on before outing n (0-based; the first is today)
  goal: { ...base.goal, days: 6, gaps: [0, 1, 1, 2, 3, 6] },
  score(o) {
    const out = base.score(o);
    const outs = o.mem.outings ?? [];
    const row = (x) => `${x.day}: ${x.last.length}${x.last.finished ? '' : ' (not finished)'} · tide ${x.tide ? `${x.tide.weeks} wk ${x.tide.state}, ${Math.round(x.tide.weekSec / 60)} min this week, kept ${x.tide.keptTotal}` : '?'} · chapter ${x.log ? x.log.chapter : '?'} · marks ${x.marks ? x.marks.low + x.marks.high + x.marks.spring : '?'} · sea legs ${x.sealegs ? x.sealegs.level : '?'}${x.ending && x.ending.log && x.ending.log.chapterOpened ? ` · chapter ${x.ending.log.chapterOpened} opened` : ''}`;
    outs.forEach((x, n) => { out[`outing ${n + 1}`] = row(x); });
    const keptAt = outs.findIndex((x) => x.tide && x.tide.kept);
    const chapter2 = outs.findIndex((x) => x.log && x.log.chapter >= 2);
    const last = outs[outs.length - 1];
    const back = last && last.last && last.last.notes && last.last.notes.some((n) => /welcome back/.test(n));
    const words = outs.flatMap((x) => (x.ending && x.ending.lines) || []).join(' ').toLowerCase();
    const guilt = /miss|been away|absence|streak|broken|lost/.test(words);
    out['the tide was kept on outing'] = keptAt >= 0 ? keptAt + 1 : 'never';
    out['the second chapter was open by outing'] = chapter2 >= 0 ? chapter2 + 1 : 'never';
    out['after six days away'] = back ? `a welcome back: ${last.last.length}, ${(last.last.results || []).length} event(s)` : 'no welcome back';
    out['any word about absence or a streak in an ending'] = guilt ? 'YES' : 'none';
    const ok = outs.length >= 6 && keptAt >= 0 && chapter2 > keptAt && back && !guilt;
    out.verdict = ok ? 'PASS: the tide was kept, the second chapter opened the week after, and six days away brought a welcome back with no word about absence' : `FAIL: outings ${outs.length}, tide kept at ${keptAt + 1}, chapter 2 at ${chapter2 + 1}, welcome back ${!!back}, guilt words ${guilt}`;
    return out;
  },
};
