// Fixture policy: kick steadily for twenty seconds. PASS when the dot travelled. On a fixture whose
// dot is stuck, the report must say the player was working and going nowhere.
export default {
  name: 'lab-fx-kick', seconds: 26,
  describe: 'Fixture: kick steadily for twenty seconds.',
  policy: function (s, t, mem) {
    if (mem.z0 === undefined) mem.z0 = s.z;
    mem.dz = s.z - mem.z0;
    if (t > 20) return { tag: 'done', done: true, note: `swam ${mem.dz.toFixed(0)} m` };
    return { tag: 'swimming', kick: { hz: 1.2, amp: 0.25 } };
  },
  score({ mem }) { return { 'metres swum': Math.round(mem.dz ?? 0), verdict: (mem.dz ?? 0) > 15 ? 'PASS: swam' : 'FAIL: went nowhere' }; },
};
