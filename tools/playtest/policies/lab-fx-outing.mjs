// Fixture policy: swims through the fixture's short scripted outing (use with --flags=outing=ok or outing=short-rest).
export default {
  name: 'lab-fx-outing', seconds: 36,
  describe: 'Fixture: swim steadily through a scripted outing of two events.',
  policy: function (s, t, mem) {
    const o = s.arcade && s.arcade.outing;
    if (o && o.last && o.last.finished) { mem.finished = true; return { tag: 'done', done: true, note: 'the outing ended' }; }
    return { tag: 'swimming', kick: { hz: 1.1, amp: 0.25 } };
  },
  score({ mem }) { return { verdict: mem.finished ? 'PASS: the outing was played to its end' : 'FAIL: the outing did not end' }; },
};
