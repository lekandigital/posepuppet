// Fixture policy: breaks. The harness must say that the policy threw, not that the game failed.
export default {
  name: 'lab-fx-throws', seconds: 6,
  describe: 'Fixture: a policy that throws on every step after the second second.',
  policy: function (s, t) { if (t > 2) throw new Error('planted: the policy broke'); return { tag: 'swimming', kick: { hz: 1.2, amp: 0.25 } }; },
  score: () => ({ verdict: 'FAIL: nothing was reached' }),
};
