// Fixture policy: plays and gives no verdict at all. The harness must call the run inconclusive.
import swim from './lab-fx-swim.mjs';
const { score, ...rest } = swim;
export default { ...rest, name: 'lab-fx-mute', seconds: 8, describe: 'Fixture: swims for six seconds and gives no verdict.', policy: function (s, t) { return t > 6 ? { tag: 'done', done: true } : { tag: 'swimming', kick: { hz: 1.2, amp: 0.25 } }; } };
