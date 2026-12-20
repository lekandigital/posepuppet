// Keel's whole flight by body (tw-fly.mjs: swim to the float, board, take off, circuit, alight, taxi
// back, step off) with ONE line changed, for one question (09 Playtest Lab, 2026-12-20):
//
//   On 2026-12-09 tw-fly passed three times as --persona=regular and failed twice with no persona
//   ("still beside the float after 50 s"). The records of 2026-12-20 show why. Leaving the float, the
//   policy steers for a heading of -0.3 rad and goes on to the take-off only when it is within 0.08 rad
//   of it. Its own steering stops turning her at about 0.092 rad off (the lean it asks for there, 2.5
//   degrees, is inside the game's dead zone), so the test is passed only if her heading happens to
//   swing through the window on the way. With the Regular body it does; with the plain one it sits at
//   -0.392 for fifty seconds, 0.012 rad outside, taxiing straight out to sea.
//
// The one line: the window is 0.12 rad instead of 0.08. Everything else is tw-fly, read from it at
// load (if the line is no longer there this file refuses to load, it does not guess).
// If the plain body then flies the whole circuit, the failure of 2026-12-09 was the policy's window,
// not the game and not the body. The pass must be borne out by the game's own bus: a takeoff, and an
// arrival it did not judge hard.
import m33 from './tw-fly.mjs';
const from = 'Math.abs(e) < 0.08 && c.z > berth.z + 12', to = 'Math.abs(e) < 0.12 && c.z > berth.z + 12';
const src = m33.policy.toString();
if (!src.includes(from)) throw new Error('lab-fly-taxi: tw-fly no longer has the line this file changes; read tw-fly.mjs and this file again');
export default { ...m33, name: 'lab-fly-taxi', describe: `${m33.describe} (tw-fly with the heading window on leaving the float widened from 0.08 to 0.12 rad; nothing else changed)`, policy: new Function(`return (${src.replace(from, to)})`)(), requires: ['takeoff', 'soft-arrival'] };
