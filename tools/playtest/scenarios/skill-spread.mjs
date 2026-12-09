// Skill spread (GAMEPLAY_VALIDATION.md): Lazy, Regular and Chaser on each event.
// "The number rises with form; Lazy cannot earn spring tide; Chaser can."
import { score, bestMark, num, MARK } from './_lib.mjs';
const THREE = [['lazy', 'lazy:always'], ['regular', 'regular'], ['chaser', 'chaser']];
/** the number a run is judged by: the event's own number from the bus, else the best leap, else what the policy says */
const number = (run, lab) => {
  if (!run) return null;
  const ev = lab && lab.earned.rows.filter((x) => x.what.startsWith('event ') && num(x.number) !== null);
  if (ev && ev.length) return Math.max(...ev.map((x) => x.number));
  const rounds = score(run, 'jump heights (m)'); if (typeof rounds === 'string' && rounds) return Math.max(...rounds.split(',').map(Number).filter(Number.isFinite), 0);
  const best = score(run, 'best leap (m)'); if (num(best) !== null) return best;
  return lab && lab.earned.bestLeapM !== null ? lab.earned.bestLeapM : null;
};
export default {
  name: 'skill-spread', title: 'Skill spread',
  asks: 'Lazy, Regular and Chaser on each event: the number rises with form; Lazy cannot earn spring tide; Chaser can.',
  steps: [
    // the Keel tag's own event: the Breach side game, one policy, three bodies
    ...THREE.map(([id, persona]) => ({ id: `breach-${id}`, group: 'Breach (Keel)', policy: 'tw-breach', persona, seconds: 170 })),
    // 01 The Verb: its reference policy under the lab's three bodies, then its own three personas as it wrote them
    ...THREE.map(([id, persona]) => ({ id: `verb-${id}`, group: 'the verb, lab bodies', policy: 'verb-regular', persona, seconds: 220 })),
    { id: 'verb-own-lazy', group: 'the verb, 01\'s own personas', policy: 'verb-lazy', seconds: 220, says: '01\'s lazy' },
    { id: 'verb-own-regular', group: 'the verb, 01\'s own personas', policy: 'verb-regular', seconds: 220, says: '01\'s regular' },
    { id: 'verb-own-chaser', group: 'the verb, 01\'s own personas', policy: 'verb-chaser', seconds: 220, says: '01\'s chaser' },
    // 01's three events, as their owner plays them, and under the lazy body
    ...['verb-breach-line', 'verb-deep-hold', 'verb-sprint'].flatMap((p) => [{ id: `${p}-lazy`, group: p, policy: p, persona: 'lazy:always', seconds: 240 }, { id: p, group: p, policy: p, seconds: 240, says: 'as 01 plays it' }]),
    // 03 Oars: the crossing and the power ten, half strokes against whole
    { id: 'row-crossing-lazy', group: 'rowing: the crossing', policy: 'row-crossing-lazy', seconds: 330, says: '03\'s lazy' },
    { id: 'row-crossing', group: 'rowing: the crossing', policy: 'row-crossing', seconds: 330, says: '03\'s regular' },
    { id: 'row-powerten', group: 'rowing: the power ten', policy: 'row-powerten', seconds: 330, says: '03\'s regular' },
    { id: 'row-powerten-whole', group: 'rowing: the power ten', policy: 'row-powerten-whole', seconds: 330, says: '03\'s whole stroke' },
  ],
  columns: [
    { title: 'On', value: (run, lab, x) => x.step.group },
    { title: 'Number', value: (run, lab) => number(run, lab) },
    { title: 'Best mark', value: (run, lab) => (bestMark(lab) === null ? null : MARK[bestMark(lab)]) },
    { title: 'Top tier', value: (run) => score(run, 'top tier reached') },
    { title: 'Body travel m', value: (run) => (run.player ? run.player.travelM : null) },
  ],
  checks: ({ byId, runs }) => {
    const out = [];
    const N = (id) => (byId[id] && byId[id].run ? number(byId[id].run, byId[id].lab) : null);
    for (const [name, ids] of [['Breach at the Keel tag', ['breach-lazy', 'breach-regular', 'breach-chaser']], ['the verb under the lab\'s bodies', ['verb-lazy', 'verb-regular', 'verb-chaser']], ['the verb as 01\'s own personas', ['verb-own-lazy', 'verb-own-regular', 'verb-own-chaser']]]) {
      const v = ids.map(N);
      if (v.some((x) => x === null)) { out.push({ ok: null, text: `${name}: not all three were played here` }); continue; }
      out.push({ ok: v[0] < v[1] && v[1] <= v[2] * 1.02 && v[0] < v[2], text: `${name}: the number rises with form (lazy ${v[0]}, regular ${v[1]}, chaser ${v[2]})` });
    }
    const T = (id) => (byId[id] && byId[id].run && byId[id].run.player ? byId[id].run.player.travelM : null);
    if (T('breach-lazy') !== null && T('breach-regular') !== null) out.push({ ok: T('breach-lazy') < T('breach-regular') * 0.75, text: `the Lazy body really moved less than the Regular on the same policy (${T('breach-lazy')} m of joint travel against ${T('breach-regular')})` });
    const marked = runs.filter((x) => x.lab && bestMark(x.lab) !== null);
    if (!marked.length) out.push({ ok: null, text: 'spring tide: this tree gives no marks (they come with 02 The Current)' });
    else {
      const lazy = marked.filter((x) => /lazy/.test(x.id)), chaser = marked.filter((x) => /chaser|breach-line$|deep-hold$|sprint$/.test(x.id));
      out.push({ ok: lazy.length ? lazy.every((x) => bestMark(x.lab) < 3) : null, text: `Lazy cannot earn spring tide (${lazy.map((x) => `${x.id}: ${MARK[bestMark(x.lab)]}`).join(', ') || 'no lazy run was marked'})` });
      out.push({ ok: chaser.length ? chaser.some((x) => bestMark(x.lab) === 3) : null, text: `Chaser can (${chaser.map((x) => `${x.id}: ${MARK[bestMark(x.lab)]}`).join(', ') || 'no chaser run was marked'})` });
    }
    return out;
  },
};
