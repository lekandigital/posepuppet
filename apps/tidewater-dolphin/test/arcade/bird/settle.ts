// F032: a monarch's settling can be taken back (src/arcade/craft/bird/butterfly/Butterfly.ts settleAborted). Until
// 2026-12-25 a settling once begun ran its whole course: up to 2.2 s of gliding in to a flower the player no longer
// wanted, then four tenths of a second on it before it could lift off.
//   npx tsx test/arcade/bird/settle.ts
import { ok, done } from '../_t';
import { ABORT_UNTIL, LIFT_OFF_S, bodyLaunch, settleAborted } from '../../../src/arcade/craft/bird/butterfly/Butterfly';
import { AIM, DROP, OVER, REACH, inAim } from '../../../src/arcade/craft/bird/butterfly/flowers';

ok('a NEW beat while it is settling takes the settling back: by the beat key pressed again, or a body\'s arms lifted', settleAborted(0.1, false, true) && settleAborted(0.79, false, true));
ok('  not a beat key that is simply still held from the flight (no new press), and not while the wings are still asked in (Q held, arms down)', !settleAborted(0.3, false, false) && !settleAborted(0.3, true, true));
ok(`  and not once its feet are as good as down (the last fifth of the way: from ${ABORT_UNTIL})`, !settleAborted(ABORT_UNTIL, false, true) && !settleAborted(0.95, false, true));
// the abort begins a flight: for its first moment nothing is settled on, so the press that took it back does not put it back
ok(`taken back, it is in its first moment of flight again: nothing is settled on for ${LIFT_OFF_S} s, and a body's arms coming down after that beat are not "wings in"`, bodyLaunch(0, true, false).open && bodyLaunch(LIFT_OFF_S - 0.01, true, true).open && !bodyLaunch(LIFT_OFF_S + 2, true, true).open);
// touchdown is forgiving, as it was: what is within its aim (kept here so that a change to these is seen beside the abort)
ok(`what it will settle on with the wings drawn in, as it was: anything within ${REACH} m; a flower under it within ${OVER} m across and ${DROP} m down; one within ${AIM} m and 35 degrees of the way it is heading`, inAim(1.0, 0.2, 0.3, 0, 1) && inAim(0.5, -1.9, 0.5, 0, 1) && !inAim(0.5, -2.1, 0.7, 0, 1) && inAim(0, 0, 2.9, 0, 1) && !inAim(2.9, 0, 0, 0, 1) && !inAim(0, 0, 3.1, 0, 1));
done();
