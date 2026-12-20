// Fixture policy (tests/lab-pipeline.mjs; plays the lab's stand-in game, never Tidewater): swim for a
// while, then squat and stand for a leap, twice. PASS when the dot travelled and a leap was counted.
export default {
  name: 'lab-fx-swim',
  describe: 'Fixture: kick for six seconds, squat for a second and a half, stand (a leap), swim on, and again.',
  seconds: 24,
  policy: function (s, t, mem) {
    if (mem.z0 === undefined) { mem.z0 = s.z; mem.b0 = s.breaches; mem.plan = [[0, 6, 'swim'], [6, 7.6, 'squat'], [7.6, 9.4, 'stand'], [9.4, 13, 'swim'], [13, 14.6, 'squat'], [14.6, 16.4, 'stand'], [16.4, 99, 'swim']]; }
    mem.dz = s.z - mem.z0; mem.leaps = s.breaches - mem.b0; mem.build = s.marker;
    if (t > 19) return { tag: 'done', done: true, note: `swam ${mem.dz.toFixed(0)} m and leapt ${mem.leaps} times` };
    const now = mem.plan.find((p) => t >= p[0] && t < p[1])[2];
    if (now === 'squat') return { tag: 'squatting', pose: { crouch: 0.8 } };
    if (now === 'stand') return { tag: 'standing' };
    return { tag: 'swimming', kick: { hz: 1.2, amp: 0.25 } };
  },
  score({ mem }) { const ok = (mem.dz ?? 0) > 15 && (mem.leaps ?? 0) >= 1; return { 'metres swum': Math.round(mem.dz ?? 0), leaps: mem.leaps ?? 0, build: mem.build ?? null, verdict: ok ? 'PASS: swam and leapt' : 'FAIL: did not swim 15 m and leap' }; },
};
