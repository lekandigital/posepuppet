// The impatient player: walks into view already leaning and kicking, never stands still, and only
// straightens up after six seconds. With the arcade layer's standing start the game must NOT take
// the lean as "upright": nothing should reach the dolphin until the player has actually stood
// tall, and a lean afterwards must turn the dolphin. (Without the layer, body-input's own rule
// captures whatever posture is held at 4.2 s, and the lean is cancelled for the session.)
export default {
  name: 'tw-eager',
  describe: 'Lean hard right and kick from the first frame for 6 s, then stand tall, then lean right and kick again.',
  seconds: 22,
  policy: function (s, t, mem) {
    if (mem.log === undefined) { mem.log = { calibratedAt: null, yawWhileEager: 0, yawAfter: 0, y0: s.yaw, kicksEager: s.kicks }; }
    const kick = { hz: 1.2, amp: 0.25 };
    const cal = s.body ? s.body.calibrated : null;
    if (cal && mem.log.calibratedAt === null) { mem.log.calibratedAt = +t.toFixed(2); mem.log.yawAtCal = s.yaw; }
    if (t < 6) { mem.log.yawWhileEager = s.yaw - mem.log.y0; mem.log.kicksWhileEager = s.kicks - mem.log.kicksEager; return { tag: 'leaning and kicking, never upright', pose: { leanX: 12 }, kick }; }
    if (t < 12) { mem.log.yawStand = s.yaw; return { tag: 'standing tall' }; }
    if (t < 18) { mem.log.yawAfter = s.yaw - mem.log.yawStand; return { tag: 'lean right and kick', pose: { leanX: 12 }, kick }; }
    return { tag: 'done', done: true };
  },
  score({ mem }) {
    const L = mem.log; const deg = (r) => `${(r * 180 / Math.PI).toFixed(0)} degrees`;
    return {
      'game took "upright" at': L.calibratedAt === null ? 'never (no body layer in the page, or not calibrated)' : `${L.calibratedAt} s`,
      'dolphin turned while the player leaned before standing tall': deg(L.yawWhileEager),
      'kicks that reached the dolphin before standing tall': L.kicksWhileEager,
      // a turn toward the right of the SCREEN is a decrease of the simulation's yaw
      'dolphin turned toward screen-right on the right lean after standing tall': deg(-L.yawAfter),
      verdict: L.calibratedAt !== null && L.calibratedAt >= 6 && Math.abs(L.yawWhileEager) < 0.1 && -L.yawAfter > 1 ? 'PASS: the lean was not taken as upright, and a right lean then turns right on screen' : 'FAIL',
    };
  },
};
