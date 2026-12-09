// Free flight asks nothing (package v3, 2026-12-08: the flying animals are "freely selectable
// without mandatory fitness objectives or progression requirements").
//
// On a profile whose log is at chapter one (?journey), with a stand-in for 05's animals (a craft
// registered with chapter 0: ?standin=flyer), the player:
//   1. chooses the flyer before the standing start is over, the way a menu will, and flies for two
//      and a half minutes: out over the bay, across the shore and back, beating for the first
//      minute and gliding after;
//   2. comes down into the water, where today's current starts, and follows it;
//   3. takes wing again in the middle of the first rest, for 75 seconds;
//   4. comes down where the water was left, and plays the outing to its ending.
// Checked: the body was open and was never said to be "for a later page"; in the air nothing was
// asked (no cue, number, gate, target, card or ending), today's current did not start and, once
// started, its clock did not move; Luma bided where the water was left; wing beats counted as
// active time and gliding did not; and the outing still reached its ending by body afterwards.
import base from './cur-outing.mjs';

export default {
  ...base,
  name: 'cur-freeflight',
  describe: 'Choose a body that asks nothing (chapter 0) before setting off and again mid-outing: nothing is locked, nothing is asked in the air, the current waits, Luma bides, and the outing still ends by body.',
  seconds: 900,
  flags: 'journey&standin=flyer&length=dip&events=pod-run,narrows',
  // (the interface is read on demand inside the policy: sampled thirty times a second it made a quarter of an hour's samples too big for the page to hand back)
  goal: { ...base.goal, freeflight: { craft: 'flyer', first: 150, second: 75 } },
  score(o) {
    const out = base.score(o);
    const F = o.mem.ff || {}, a = F.air1 || {}, b = F.air2 || {}, r1 = F.after1 || {}, r2 = F.after2 || {};
    const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);
    out['the log'] = `chapter ${F.chapter}, open bay ${F.openBay}`;
    out['chose the flyer before setting off'] = F.boarded ? 'yes' : 'NO: it could not be boarded';
    out['first flight'] = a.seconds ? `${a.seconds} s, ${Math.round(a.far)} m off, ${Math.round(a.overLand)} s over land, ${a.beats} wing beats; asked: ${a.asked.length ? a.asked.join(' | ') : 'nothing'}; the current stayed ${Object.keys(a.phases).join('/')} and its clock moved ${a.clockMoved.toFixed(1)} s` : 'not flown';
    out['first flight: active time'] = a.seconds ? `${a.activeFlap.toFixed(1)} s while beating (${Math.round(a.seconds * 0.4)} s of it), ${a.activeGlide.toFixed(1)} s more while gliding; kicks counted ${a.kicks}` : '';
    out['first flight: Luma'] = a.n3 ? `bided ${pct(a.bide, a.n3)} % of the time, never more than ${Math.round(a.lumaFarthest)} m from where the water was left` : '';
    out['in the water'] = `today's current ${r1.started ? 'started' : 'did NOT start'}; Luma left her place after ${r1.lumaCame} s`;
    out['second flight'] = b.seconds ? `${b.seconds} s from the middle of a ${b.phase0 === 'easy' ? 'rest' : b.phase0}; asked: ${b.asked.length ? b.asked.join(' | ') : 'nothing'}; set aside ${pct(b.aside, b.steps)} % of the time; the outing's clock moved ${b.clockMoved.toFixed(1)} s (${b.clock0} to ${b.clockEnd})` : 'not flown';
    out['second flight: Luma'] = b.n3 ? `bided ${pct(b.bide, b.n3)} % of the time, never more than ${Math.round(b.lumaFarthest)} m from there` : '';
    out['in the water again'] = `the outing ${r2.resumed ? 'was taken up again' : 'was NOT taken up'}; Luma left her place after ${r2.lumaCame} s`;
    out['the "later page" line for the flyer'] = `${(a.chapterLine || 0) + (b.chapterLine || 0)} frames`;
    const fails = [];
    if (F.chapter !== 1 || F.openBay !== false) fails.push(`the log was not at chapter one with the chapters in force (chapter ${F.chapter}, open bay ${F.openBay})`);
    if (!F.boarded) fails.push('the flyer could not be chosen');
    if (!a.seconds) fails.push('the first flight was not flown');
    else {
      if (a.asked.length) fails.push(`asked in the first flight: ${a.asked.join(' | ')}`);
      if (Object.keys(a.phases).join() !== 'offered' || a.clockMoved > 0) fails.push('today\'s current started while the player was in the air');
      if (pct(a.free, a.steps) < 99) fails.push('the flyer was not seen as a body that asks nothing');
      if (pct(a.bide, a.n3) < 90 || a.lumaFarthest > 14) fails.push(`Luma did not bide (bided ${pct(a.bide, a.n3)} %, ${Math.round(a.lumaFarthest)} m off)`);
      if (a.beats < 20 || a.activeFlap < a.seconds * 0.4 * 0.6) fails.push(`wing beats were not counted as active time (${a.beats} beats, ${a.activeFlap.toFixed(1)} s)`);
      if (a.activeGlide > 2.5) fails.push(`gliding counted as active time (${a.activeGlide.toFixed(1)} s)`);
      if (a.kicks > 0) fails.push(`${a.kicks} kicks counted in the air`);
      if (a.overLand < 3) fails.push('the flight never crossed the shore');
    }
    if (!r1.started) fails.push('today\'s current did not start once the player was in the water');
    if (!b.seconds) fails.push('the second flight was not flown');
    else {
      if (b.asked.length) fails.push(`asked in the second flight: ${b.asked.join(' | ')}`);
      if (b.clockMoved > 0.3) fails.push(`the outing's clock ran ${b.clockMoved.toFixed(1)} s while it was aside`);
      if (pct(b.aside, b.steps) < 97) fails.push(`the outing was aside only ${pct(b.aside, b.steps)} % of the flight`);
      if (b.phaseEnd !== b.phase0) fails.push(`the outing moved on while aside (${b.phase0} to ${b.phaseEnd})`);
      if (pct(b.bide, b.n3) < 90 || b.lumaFarthest > 14) fails.push(`Luma did not bide in the second flight (${pct(b.bide, b.n3)} %, ${Math.round(b.lumaFarthest)} m)`);
    }
    if (b.seconds && !r2.resumed) fails.push('the outing was not taken up again');
    if ((a.chapterLine || 0) + (b.chapterLine || 0) > 0) fails.push('the "later page of the log" line was shown for the flyer');
    const outs = o.mem.outings || [];
    if (!outs.length || !(outs[0].ending || {}).title) fails.push('the outing did not reach its ending afterwards');
    else if (!(outs[0].last || {}).finished) fails.push('the outing ended unfinished');
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : 'PASS: the body was open at chapter one, nothing was asked in the air, the current waited and Luma bided, wing beats were active time and gliding was not, and the outing reached its ending by body';
    return out;
  },
};
