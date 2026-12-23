// A body in an opening it does not fit, and the way out of it (Tidewater 19, 2026-12-22).
//
// On 2026-12-21 a standing body's tour ended at the carved stone head in the page, twice: the head is a hollow shell,
// and at one height it has an opening 0.67 m wide. The dolphin's nose (0.66 m with its skin) goes in; its chest (0.9 m)
// does not. Forward is shut, a turn is shut (the nose is inside), and a dolphin has no reverse. The build of that day
// held it there and sent it 0.9 m back along its path every half second, facing the opening: sixty times in two minutes.
// Since 2026-12-22:
//   - the front of the body is as wide as its chest (DEEP_SIM.BODY: the nose sphere 0.40 m, as the chest's): where the
//     front goes the chest follows, so an opening is either gone through or not gone into. The carved head's opening
//     is met as a dent in its surface, and the body slides round the head as round any stone;
//   - for the pinches that are left (a passage that ends, stone over a rising bed): a step that ends pinched is not
//     made, and a turn the player orders that cannot be made there backs the body off the way it came in until it is
//     in clear water, turning as it goes at 3 rad/s at the most (never pointed round at once); not steering, it stays.
//   1. the rule itself, on shapes whose numbers can be read off them: slits, doorways, a dead-end passage;
//   2. the carved head from the page's own frames (_headhook.ts), in each assist;
//   3. the route the browser plays (deep-head-*), by keys, a standing body and a waist-up body, at sixty frames a
//      second and at thirty (the cadence the page had when it failed).
import { ok, done } from '../_t';
import { makeStage } from './_play';
import { box, setOf, rig } from './_shapes';
import { hookRun, PAGE_FRAMES } from './_headhook';
import { tourAt } from './_tourfps';
import { floorSlot } from './_floorslot';
import { SIM, DEEP_SIM, type AssistMode } from '../../../src/dolphin/sim';

const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 99);
const flat = (y: number) => () => y;

// ================================================================ 1. the rule, on shapes
// a wall 0.3 m thick across the way at z 10 to 10.3, from the bed (-20) to -10, with a gap `w` wide in its middle
const wallWithGap = (w: number, thick = 0.3) => setOf([{ src: [box(-8, -20, 10, -w / 2, -10, 10 + thick)] }, { src: [box(w / 2, -20, 10, 8, -10, 10 + thick)] }], flat(-20));
interface Watch { minStone: number; jump: number; stillMax: number; still: number }
function drive(R: ReturnType<typeof rig>, seconds: number, intent: (s: { x: number; z: number; yaw: number }) => { swim?: number; roll?: number; pitch?: number }, W: Watch): void {
  const s = R.sim.state, d = R.sim.deep!;
  for (let k = 0; k < Math.round(seconds / SIM.DT); k++) {
    const x = s.x, y = s.y, z = s.z, v = Math.max(s.speed, Math.hypot(s.wvx, s.wvy, s.wvz));
    R.sim.step({ pitch: 0, roll: 0, kicks: 0, kickAmp: 0, kickRate: 0, burst: false, brake: false, swim: 0, depthTrim: 0, autopilot: false, ...intent(s) });
    const step = Math.hypot(s.x - x, s.y - y, s.z - z);
    W.minStone = Math.min(W.minStone, d.solidClearM); W.jump = Math.max(W.jump, step - Math.max(v, s.speed) * SIM.DT);
    W.still = step < 0.0005 ? W.still + SIM.DT : 0; W.stillMax = Math.max(W.stillMax, W.still);
  }
}
const fresh = (): Watch => ({ minStone: Infinity, jump: 0, stillMax: 0, still: 0 });
for (const assist of ['full', 'standard', 'expert'] as AssistMode[]) {
  const who = assist.toUpperCase();
  // ---- a slit 0.70 m wide: narrower than the body (0.90 m with its skin, at the chest and now at the front too; until
  // 2026-12-22 the nose, 0.66 m, went in). In a wall 0.3 m thick, and in a sheet 5 cm thick (the carved head is a shell)
  for (const thick of [0.3, 0.05]) {
    const R = rig({ set: wallWithGap(0.7, thick), at: [0, -15, 3], yaw: 0, speed: 3, assist });
    const s = R.sim.state, d = R.sim.deep!, W = fresh();
    drive(R, 6, () => ({ swim: 1 }), W);
    const noseIn = s.z + DEEP_SIM.BODY[0]![0]; // (the front sphere's middle)
    ok(`${who} ASSIST, a slit 0.70 m wide in ${thick === 0.3 ? 'a wall 0.3 m thick' : 'a sheet 5 cm thick'}, swum at straight, the swim held six seconds: the dolphin does not go into it (the middle of its front stays short of the wall's face: the front is as wide as the chest), and no part of it is inside the stone`, s.z < 10 && noseIn < 10 && W.minStone >= 0.02, { referencePointZ: r2(s.z), theWallIsAtZ: 10, frontMiddleAtZ: r2(noseIn), leastWaterM: r2(W.minStone) });
    ok('…not steering, nothing moves it back: it stays, as against any stone', d.backOffs === 0 && d.backOuts === 0 && W.jump <= 0.05, { stepsBackedOff: d.backOffs, stepsSetBack: d.backOuts, largestStepBeyondSpeedM: r2(W.jump) });
    // ---- the turn held: it backs off, turns and is away
    const W2 = fresh(), z0 = s.z, x0 = s.x;
    let awayS = -1;
    for (let t = 0; t < 8 && awayS < 0; t += 0.25) { drive(R, 0.25, () => ({ swim: 1, roll: 1 }), W2); if (!d.touching && Math.hypot(s.x - x0, s.z - z0) > 3) awayS = t + 0.25; }
    ok('…with a turn held it turns away from the slit as from any wall and is three metres away, touching nothing, within eight seconds: nothing had to back it off', awayS > 0 && d.backOffs === 0 && d.wedgeBacks === 0, { awayAfterS: awayS, stepsBackedOff: d.backOffs, timesItBeganToBackOff: d.wedgeBacks, stepsNotMadeInAPinch: d.holds });
    ok(`…slowly (${r2(DEEP_SIM.BACK_EASE_M * 120)} m/s at the most), never still for a second, never inside the stone, and no jump`, W2.stillMax < 1 && W2.minStone >= 0.02 && W2.jump <= 0.05 && DEEP_SIM.BACK_EASE_M * 120 <= 2, { longestStillS: r2(W2.stillMax), leastWaterM: r2(W2.minStone), largestStepBeyondSpeedM: r2(W2.jump) });
  }
  // ---- any opening narrower than the body is not gone into; any it fits is gone through (0.90 m is the body with its skin)
  {
    const res: Record<string, string> = {}; let good = true;
    for (const w of [0.5, 0.6, 0.8, 0.86, 0.98, 1.1]) {
      const R = rig({ set: wallWithGap(w), at: [0, -15, 3], yaw: 0, speed: 3, assist });
      const s = R.sim.state, d = R.sim.deep!, W = fresh();
      drive(R, 6, () => ({ swim: 1 }), W);
      const through = s.z > 11, frontIn = s.z + DEEP_SIM.BODY[0]![0] >= 10;
      let away = through ? 0 : -1; const x0 = s.x, z0 = s.z;
      for (let t = 0; t < 8 && away < 0; t += 0.25) { drive(R, 0.25, () => ({ swim: 1, roll: 1 }), W); if (!d.touching && Math.hypot(s.x - x0, s.z - z0) > 3) away = t + 0.25; }
      res[`${w} m`] = through ? 'through' : `not into it; away in ${away} s, backed off ${d.backOffs} steps`;
      if (w < 0.9 ? through || frontIn || away < 0 || d.backOffs > 0 : !through) good = false;
      if (W.minStone < 0.02 || W.jump > 0.05) good = false;
    }
    ok(`${who} ASSIST, openings 0.5 to 1.1 m wide swum at straight: one narrower than the body is not gone into (and is turned away from with nothing backing it off), one it fits is gone through; never inside the stone, no jump`, good, res);
  }
  // ---- again and again: five times at the slit, five times away
  {
    const R = rig({ set: wallWithGap(0.7), at: [0, -15, 3], yaw: 0, speed: 3, assist });
    const s = R.sim.state, d = R.sim.deep!, W = fresh();
    const times: number[] = [];
    for (let n = 0; n < 5; n++) {
      // at the slit (steering for its middle), four seconds; then the turn held until it is away; then round again
      drive(R, 4, (q) => ({ swim: 1, roll: Math.max(-1, Math.min(1, 3 * Math.atan2(Math.sin(Math.atan2(0 - q.x, 10.6 - q.z) - q.yaw), Math.cos(Math.atan2(0 - q.x, 10.6 - q.z) - q.yaw)))) }), W);
      const x0 = s.x, z0 = s.z; let a = -1;
      for (let t = 0; t < 10 && a < 0; t += 0.25) { drive(R, 0.25, () => ({ swim: 1, roll: n % 2 ? -1 : 1 }), W); if (!d.touching && Math.hypot(s.x - x0, s.z - z0) > 3) a = t + 0.25; }
      times.push(a);
      // back to in front of the slit, from wherever the turn took it
      for (let t = 0; t < 12 && Math.hypot(s.x, s.z - 5) > 1.5; t += 0.25) drive(R, 0.25, (q) => ({ swim: 1, roll: Math.max(-1, Math.min(1, 3 * Math.atan2(Math.sin(Math.atan2(0 - q.x, 5 - q.z) - q.yaw), Math.cos(Math.atan2(0 - q.x, 5 - q.z) - q.yaw)))) }), W);
    }
    ok(`${who} ASSIST, at the slit five times over (the turn held one way, then the other): away every time, never through, never inside the stone, no jump`, times.every((a) => a > 0) && s.z < 10 && W.minStone >= 0.02 && W.jump <= 0.05, { awayAfterS: times, leastWaterM: r2(W.minStone), largestStepBeyondSpeedM: r2(W.jump), longestStillS: r2(W.stillMax) });
  }
  // ---- a doorway 1.25 m wide (the ruined wall's): the dolphin goes through
  {
    const R = rig({ set: wallWithGap(1.25), at: [0, -15, 3], yaw: 0, speed: 3, assist });
    const W = fresh();
    drive(R, 5, () => ({ swim: 1 }), W);
    ok(`${who} ASSIST, a doorway 1.25 m wide swum at straight: the dolphin goes through it (an opening it fits stays one)`, R.sim.state.z > 12 && W.minStone >= 0.02 && R.sim.deep!.backOffs === 0, { referencePointZ: r2(R.sim.state.z), leastWaterM: r2(W.minStone) });
  }
  // ---- a dead-end passage 1.0 m wide and 3.5 m deep: in, and (no reverse) out again by turning
  {
    const set = setOf([{ src: [box(-8, -20, 10, -0.5, -10, 13.8)] }, { src: [box(0.5, -20, 10, 8, -10, 13.8)] }, { src: [box(-0.5, -20, 13.5, 0.5, -10, 13.8)] }], flat(-20));
    const R = rig({ set, at: [0, -15, 4], yaw: 0, speed: 3, assist });
    const s = R.sim.state, d = R.sim.deep!, W = fresh();
    drive(R, 6, () => ({ swim: 1 }), W);
    const inZ = s.z;
    let a = -1;
    for (let t = 0; t < 12 && a < 0; t += 0.25) { drive(R, 0.25, () => ({ swim: 1, roll: 1 }), W); if (!d.touching && s.z < 8 && Math.hypot(s.x, s.z - 10) > 3) a = t + 0.25; }
    ok(`${who} ASSIST, a dead-end passage a metre wide: the dolphin swims in to its end, cannot turn there, and with a turn held backs the whole way out the way it came and is away`, inZ > 11.5 && a > 0 && W.minStone >= 0.02 && W.jump <= 0.05, { deepestInZ: r2(inZ), thePassageRunsFromZ: '10 to 13.5', awayAfterS: a, stepsBackedOff: d.backOffs, leastWaterM: r2(W.minStone), longestStillS: r2(W.stillMax) });
  }
  // ---- the same passage over a STONE FLOOR a tenth of a metre under the belly, all the way in and all the way back: there
  // is never 0.15 m of water on every side of the body. Until 2026-12-23 a back-off waited for exactly that, so it ran on
  // past the passage's mouth along the whole of the remembered path (to z 6.7 to 7.0: 350 to 390 steps with the swim
  // thrown away). It ends where the body is out of the pinch and the turn the player holds can be made: at the mouth.
  // (The place this was found: the inside corner of the ruined wall in Moanara, 8.07 s to get away: glance.ts there.)
  for (const hand of [1, -1]) {
    const f = floorSlot(assist, hand);
    ok(`${who} ASSIST, a dead-end passage a metre wide over a stone floor (stone within 0.15 m of the body the whole way back), the turn held to the ${hand > 0 ? 'right' : 'left'}: it is backed out of the passage and LET GO THERE, where its turn can be made; it is not backed on along the floor`, f.awayS > 0 && f.backedToZ >= 8.6 && f.freed >= 1 && f.began === 1 && f.mostWaterToStoneOnTheWayBackM < DEEP_SIM.BACK_CLEAR_M && f.least >= 0.02 && f.jump <= 0.05, { deepestInZ: f.inZ, thePassageRunsFromZ: '10 to 13.5', backedOffFromZ: f.backedFromZ, letGoAtZ: f.backedToZ, beforeThisDayAtZ: '6.7 to 7.0', stepsNotMade: f.held, beforeThisDay: '351 to 394', mostWaterToStoneOnTheWayBackM: f.mostWaterToStoneOnTheWayBackM, awayAfterS: f.awayS, leastWaterM: f.least });
  }
}
// the push-outs' limit, said once
ok('the push-outs may move the body 0.15 m in a step and no further (its own travel at the burst is 0.075 m, the skin 0.05)', DEEP_SIM.PUSH_MAX_M <= 0.15);

// ================================================================ 2. the carved head, from the page's frames
const st = await makeStage();
console.log(`# world: ${st.w.name}`);
if (st.w.name === 'legacy') {
  for (const assist of ['full', 'standard', 'expert'] as AssistMode[]) {
    for (const from of ['L-tour-lean-c-191309 @59.43', 'L-tour-lean-175937 @88.34'] as (keyof typeof PAGE_FRAMES)[]) {
      const r = hookRun(st, from, assist, 'away');
      ok(`${assist.toUpperCase()} ASSIST, from the page's frame ${from}, swum on for the temple's gate and turned away when held up: PAST THE CARVED HEAD (on 2026-12-21: held there 1,364 steps of 4,800, never past it)`, r.outS > 0 && r.outS <= 15, { pastTheHeadAfterS: r.outS, firstHeldAt: r.heldAt || 'never held', stepsNotMade: r.holds, timesItBeganToBackOff: r.backs });
      ok('…never still for a second, never inside stone or the bed, no jump', r.longestStillS < 1 && r.least >= 0.02 && r.bed >= 0.02 && r.jump <= 0.05, { longestStillS: r.longestStillS, leastWaterM: r.least, leastToBedM: r.bed, largestStepBeyondSpeedM: r.jump });
    }
    // a hand that never turns away and keeps steering for the gate through the stone: it is not thrown about either
    const on = hookRun(st, 'L-tour-lean-c-191309 @59.43', assist, 'on');
    ok(`${assist.toUpperCase()} ASSIST, the same frame with a hand that keeps on for the gate THROUGH the stone and never turns away: not inside the stone, no jump (it is against stone, as it asks to be)`, on.least >= 0.02 && on.jump <= 0.05, { leastWaterM: on.least, largestStepBeyondSpeedM: on.jump, ended: on.end, pastTheHead: on.outS > 0 });
  }
} else console.log('# (the page\'s frames are of the original island: in this world the head stands on another bed and the frames are in open water)');

// ================================================================ 3. the route the browser plays
if (st.w.name === 'legacy') {
  for (const [body, who] of [['keys', 'KEYBOARD'], ['lean', 'STANDING BODY'], ['point', 'WAIST-UP OR SEATED BODY']] as const) for (const [assist, fps] of [['full', 60], ['full', 30], ['standard', 60], ['expert', 30]] as const) {
    const r = tourAt(st, body, assist, fps, 'head', { again: 2 });
    console.log(`# ${who}, ${assist} assist, ${fps} frames a second: ${r.verdict.slice(0, 200)}`);
    ok(`${who}, ${assist} assist, ${fps} frames a second: put at the carved head three times where the page had it, each time on to the temple's gate, under its roof and out`, r.verdict.startsWith('PASS') && r.blocked.length === 0, { verdict: r.verdict.slice(0, 6), heldUpS: r2(r.stuckS), pinch: r.pinch });
    ok('…never inside stone or the bed; the camera\'s eye never in stone', r.minStone >= 0 && r.minBed >= 0.03 && r.eyeInStone === 0 && r.minEye > 0.3, { leastWaterM: r2(r.minStone), leastToBedM: r2(r.minBed), leastEyeToStoneM: r2(r.minEye) });
  }
}
done();
