// lab-deep-getaway — held against stone, can the dolphin then get away cleanly? (09 Playtest Lab, 2026-12-21)
// Lekan's swimming list of that day: "the body … can get away cleanly". 19's blocking routes end with the
// dolphin still held against the stone, so none of them shows the leaving.
//
// The player is 19's own diver (policies/deep-personas.mjs, read at load and not changed): the keyboard
// route "column" (line up, swim straight at a standing column, hold the keys there for six seconds).
// When that route ends this policy goes on for nine seconds as a person would: turn away (D with
// Space) for a little over two seconds, then swim on.
// Required of the run, from the game's own `deep` state (lib/facts.mjs): the column was really met, the
// body never in stone, never in the bed, the camera's eye never in stone, and AFTER THE LAST CONTACT
// the dolphin got three metres or more away and ended not touching, with half a metre or more of water
// to stone (got-away). On a tree without 19's diver the verdict is SKIP.
let lib = null;
try { lib = await import('./deep-personas.mjs'); } catch { lib = null; }

const skip = { name: 'lab-deep-getaway', describe: 'Held against a column, then away (needs 19 Underwater\'s diver).', seconds: 6, persona: 'keyboard', policy: function () { return { tag: 'not in this tree', done: true }; },
  score: () => ({ verdict: 'SKIP: 19 Underwater\'s diver (tools/playtest/policies/deep-personas.mjs) is not in this tree' }) };

function build() {
  const inner = lib.diverFor('keys', { route: 'column', seconds: 6 });
  const base = lib.deepPolicy('lab-deep-getaway', 'keys', 'column', {});
  const src = `function (s, t, mem) {
    const inner = (${inner.toString()});
    if (!mem.away) {
      const out = inner(s, t, mem);
      if (!out || !out.done) return out;
      mem.away = { t: t, x: s.x, y: s.y, z: s.z };
      return { tag: 'the hold is over', keys: [], noBody: true, note: 'held against the column; now turning away to leave' };
    }
    const el = t - mem.away.t, D = s.arcade && s.arcade.deep;
    mem.awayM = Math.hypot(s.x - mem.away.x, s.y - mem.away.y, s.z - mem.away.z);
    if (D && typeof D.stone === 'number') { mem.awayStone = D.stone; mem.awayTouching = !!D.touching; }
    if (el > 9) return { tag: 'away', keys: [], noBody: true, done: true, note: 'nine seconds on: ' + mem.awayM.toFixed(1) + ' m from where it was held' };
    return { tag: el < 2.2 ? 'turning away' : 'swimming away', keys: el < 2.2 ? ['KeyD', 'Space'] : ['Space'], noBody: true };
  }`;
  return { ...base, name: 'lab-deep-getaway', seconds: 200,
    describe: 'By keyboard: 19\'s own route straight at a standing column, held there six seconds; then turn away and swim off for nine. Target: the column is met, the body never in stone or in the bed, and the dolphin gets clear of it afterwards.',
    requires: ['touched-stone', 'no-penetration', 'camera-clear', 'above-bed', 'got-away'],
    policy: new Function(`return (${src})`)(),
    score({ mem }) {
      const own = lib.verdict(mem, 'column', 'keys');
      if (/^SKIP/.test(own)) return { ...lib.summary(mem), verdict: own };
      const left = mem.away ? `left: ${Number(mem.awayM ?? 0).toFixed(1)} m from where it was held, ${mem.awayTouching ? 'STILL touching' : 'not touching'}, ${mem.awayStone} m of water to stone` : 'the hold never ended';
      return { ...lib.summary(mem), 'held (19\'s own verdict of the hold)': own, 'then': left, verdict: /^PASS/.test(own) && mem.away && (mem.awayM ?? 0) >= 3 ? `PASS: held against the column, then ${left}` : `FAIL: ${/^PASS/.test(own) ? left : own}` };
    } };
}
export default lib ? build() : skip;
