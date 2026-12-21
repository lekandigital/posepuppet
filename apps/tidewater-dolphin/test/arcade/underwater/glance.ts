// Oblique meetings with the ruined wall (Tidewater 19, 2026-12-21): the dolphin comes at an actual
// submerged wall at an angle and at speed, the pressure is kept on while it slides, and it is steered
// away. At the real site, in whichever world this tree holds.
//   1. the sweep (_glance.ts): the simulation's own step() driven by intents, every combination of face,
//      direction, angle (20 to 70 degrees off the face's normal), speed (2.4, 5 and 9 m/s) and hand (the
//      heading held, the turn held into the stone, no turn at all) that has clear water to come in by, in each
//      assist; measured on every one of the 120 steps a second;
//   2. the wedge the sweep found on 2026-12-21 (a body driven into the wall's doorway at an angle stayed there
//      for good), as a regression;
//   3. the route the browser plays (tools/playtest/policies/deep-glance*.mjs), by real keys and by a body,
//      through the game's own controls and camera.
import { ok, done } from '../_t';
import { makeStage } from './_play';
import { allCases, runCase, digest, type Result } from './_glance';
import { playOffline } from '../verb/_loop';
import { DEEP_SIM, type AssistMode } from '../../../src/dolphin/sim';
// @ts-expect-error plain JS shared with the playtest harness
import { diverFor, verdict, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';

const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 99);
const st = await makeStage();
console.log(`# world: ${st.w.name}`);

// ================================================================ 1. the sweep
for (const assist of ['full', 'standard', 'expert'] as AssistMode[]) {
  const rs = allCases(assist).map((c) => runCase(st, c)), run = rs.filter((r) => !r.skipped), met = run.filter((r) => r.met), D = digest(rs) as Record<string, number>;
  const who = assist.toUpperCase();
  ok(`${who} ASSIST: every line with clear water to come in by met stone (a line that misses tests nothing)`, run.length >= 90 && met.length === run.length, { linesWithClearWater: run.length, of: rs.length, met: met.length, metTheLegAimedAtFirst: D.metTheLeg });
  ok('…no part of the body was ever inside stone or the bed, on any step (the skin is 5 cm of water; 2 cm of it is the least ever left)', D.leastSphereM! >= 0.02 && D.leastBedM! >= 0.08, { leastWaterToStoneM: D.leastSphereM, leastWaterToBedM: D.leastBedM, deepestOverlapBeforeACorrectionM: D.worstPenM });
  ok('…the reference point never came out on the far side of a leg through its stone (through leg A\'s doorway, or over a top, is through water)', D.through === 0, { throughStone: D.through, throughTheDoorway: D.throughTheDoorway, overATop: D.over });
  // movement along the stone is kept: meetings 40 degrees or more off the normal, the heading held or no turn
  const glancing = met.filter((r) => r.metTheLeg && (r.incidenceDeg ?? 0) >= 40 && r.c.hand !== 'steer');
  const kept = glancing.map((r) => r.speedAfter / Math.max(0.1, r.speedBefore)).sort((a, b) => a - b);
  ok('…a glancing meeting (40° or more off the normal) keeps most of its speed along the stone: a quarter of a second on, the median is over half the speed it came in at', glancing.length >= 8 && kept[Math.floor(kept.length / 2)]! > 0.5, { meetings: glancing.length, medianShareKept: r2(kept[Math.floor(kept.length / 2)]!), least: r2(kept[0]!) });
  // movement into the stone is refused: square-on meetings (30 degrees or less), the heading held: it does not go on at its speed
  const square = met.filter((r) => r.metTheLeg && (r.incidenceDeg ?? 90) <= 30 && r.c.hand === 'hold' && !r.crossed);
  const slowed = square.map((r) => r.pressSpeedMean / Math.max(0.1, r.speedBefore)).sort((a, b) => a - b);
  ok('…a meeting nearer square-on (30° or less) is stopped or turned along: its mean pace while pressed is under two thirds of the speed it came in at', square.length >= 4 && slowed[Math.floor(slowed.length / 2)]! < 0.67, { meetings: square.length, medianShareOfSpeedWhilePressed: r2(slowed[Math.floor(slowed.length / 2)]!) });
  ok('…EVERY one got away when turned for open water (not touching, nothing within 0.3 m, three metres from the last touch), within eight seconds', D.notAway === 0 && D.slowestAwayS! <= 8, { notAway: D.notAway, slowestS: D.slowestAwayS, turnedTheOtherWayFirst: D.turnedTheOtherWay });
  ok('…and none was ever still for three seconds while turning away', D.mostStillS! < 3, { longestStillS: D.mostStillS, timesBackedOutOfAGapAlongItsPath: D.timesBackedOutAlongThePath, casesThatDid: D.casesThatDid });
  ok('…no jump: no step carried the body more than 0.2 m further than its speed does (a step at 9 m/s is 0.075 m)', D.largestStepOverM! <= 0.2 && D.backOuts === 0, { largestM: D.largestStepOverM, setBackOutOfStoneInOneStep: D.backOuts, largestTurnInAStepDeg: D.largestYawStepDeg });
  ok('…not thrown upward: touching stone, the fastest it ever rose was under 5 m/s (the parent build lifted it over a column at 14.7)', D.fastestUpMs! < 5, { fastestUpMs: D.fastestUpMs, mostLiftedWhileTouchingM: D.mostLiftM });
}

// ================================================================ 2. the wedge in the doorway
{
  // leg A's doorway is 1.25 m wide; a body is 0.9. Driven at it 45 degrees off straight, the nose goes through and
  // meets leg B beyond, the chest is on one jamb and the flukes on the other. Until 2026-12-21 that was for good.
  const worst: Result[] = [];
  for (const assist of ['full', 'standard', 'expert'] as AssistMode[]) for (const speed of ['slow', 'cruise', 'fast'] as const) for (const hand of ['hold', 'none'] as const) worst.push(runCase(st, { face: 'A-south', dir: 1, angle: 45, speed, hand, assist }));
  const backed = worst.filter((r) => r.wedgeBacks > 0);
  ok('driven into the doorway 45° off straight (three assists, three speeds, the heading held or no turn): every one is out and away again', worst.every((r) => r.met && r.escaped), { cases: worst.length, away: worst.filter((r) => r.escaped).length, slowestS: r2(Math.max(...worst.map((r) => r.escapeS))) });
  ok('…some of them by backing out of the gap along the path they swam in (the dolphin has no reverse to order)', backed.length >= 3, { casesThatBackedOut: backed.length, mostTimes: Math.max(...worst.map((r) => r.wedgeBacks)) });
  ok('…never still for three seconds, never inside stone, no jump', worst.every((r) => r.stillS < 3 && r.minSphereM >= 0.02 && r.maxStepOverM <= 0.2), { longestStillS: r2(Math.max(...worst.map((r) => r.stillS))), leastWaterToStoneM: r2(Math.min(...worst.map((r) => r.minSphereM))), largestStepBeyondSpeedM: r2(Math.max(...worst.map((r) => r.maxStepOverM))) });
  ok('the way back is slow enough to be seen: 1.4 m/s, 0.9 m of it', DEEP_SIM.WEDGE_BACK_M * 120 < 1.6 && DEEP_SIM.WEDGE_BACK_TOTAL_M <= 1, { mPerS: r2(DEEP_SIM.WEDGE_BACK_M * 120), m: DEEP_SIM.WEDGE_BACK_TOTAL_M });
}

// ================================================================ 3. the route the browser plays
const NA = {}, NB = { from: [-6.4, -12.4], aim: [5.02, -1.2] };
const plays: [string, string, string, Record<string, unknown>][] = [
  ['KEYBOARD, the cruising pace, the heading held (deep-glance)', 'keys', 'full', NA],
  ['KEYBOARD, slowly (deep-glance-slow)', 'keys', 'full', { ...NA, pace: 'slow' }],
  ['KEYBOARD, on the burst (deep-glance-fast)', 'keys', 'full', { ...NA, pace: 'fast' }],
  ['KEYBOARD, the turn held into the wall (deep-glance-steer)', 'keys', 'full', { ...NA, hand: 'steer' }],
  ['KEYBOARD, Standard assist', 'keys', 'standard', NA],
  ['KEYBOARD, Expert assist, on the burst', 'keys', 'expert', { ...NA, pace: 'fast' }],
  ['STANDING BODY (deep-glance-lean)', 'lean', 'full', NA],
  ['STANDING BODY, into the inside corner of the two legs (deep-glance-corner-lean)', 'lean', 'full', NB],
  ['WAIST-UP BODY, into the inside corner', 'point', 'full', NB],
  ['KEYBOARD, Expert assist, into the inside corner (deep-glance-corner)', 'keys', 'expert', NB],
];
for (const [name, body, assist, goal] of plays) {
  const world = st.world({});
  const r = playOffline({ name: 'deep-glance', seconds: 150, flags: `assist=${assist}`, performer: BODIES[body].performer, policy: diverFor(body, { route: 'glance', seconds: 4, ...goal }) } as never, { world });
  const m = r.mem as { g: { met: { speed: number; incidence: number; face: string; depth: number } | null; slid: number; after?: number; minStone: number; minBed: number; minEye: number; minBoom: number; rise: number; sink: number; jump: number; away: { s: number } | null } | null; doorPasses?: number; throughStone?: unknown; pinch?: { holds: number; wedgeBacks: number; backOuts: number }; stuckS: number; blocked: unknown[] };
  const v = verdict(r.mem, 'glance', body) as string, g = m.g;
  console.log(`# ${name}: ${v}`);
  ok(`${name}: the wall is met at an angle, by the game's own contact normal, and the route is finished`, v.startsWith('PASS') && !!g && !!g.met, g && g.met ? { met: g.met.face, speedMs: g.met.speed, degreesOffTheNormal: g.met.incidence, depthM: g.met.depth } : { verdict: v.slice(0, 120) });
  if (!g || !g.met) continue;
  ok('…it moved along the stone while pressed, was never inside it or the bed, and did not jump', g.slid >= 0.5 && g.minStone >= 0 && g.minBed >= 0.03 && g.jump <= 0.4 && !m.throughStone, { slidM: r2(g.slid), speedHalfASecondOn: g.after ?? null, leastWaterToStoneM: r2(g.minStone), leastWaterToBedM: r2(g.minBed), roseM: r2(g.rise), sankM: r2(g.sink), largestJumpInALookM: r2(Math.max(0, g.jump)) });
  ok('…it got away after the press, within eight seconds', !!g.away && g.away.s <= 8, { awayS: g.away ? g.away.s : null, heldInAPinchSteps: m.pinch?.holds ?? null, backedOutAlongItsPath: m.pinch?.wedgeBacks ?? null, throughTheDoorway: m.doorPasses ?? 0 });
  ok('…the camera\'s eye was never in stone or in the sand (every frame, against the stone and the bed themselves)', world.cam.eyeInStone === 0 && world.cam.minEyeStone > 0.3 && world.cam.minEyeBed > 0.6, { leastEyeToStoneM: r2(world.cam.minEyeStone), leastEyeToBedM: r2(world.cam.minEyeBed), shortestBoom: r2(world.cam.minBoom), frames: world.cam.frames });
}
// a heading held at leg A beside its doorway takes the dolphin through the doorway: an open passage beside the stone stays one
{
  const world = st.world({});
  const r = playOffline({ name: 'deep-glance', seconds: 150, flags: 'assist=full', performer: BODIES.keys.performer, policy: diverFor('keys', { route: 'glance', seconds: 4 }) } as never, { world });
  const m = r.mem as { doorPasses?: number; doorPassed?: { mx: number; overBed: number; stone: number }; throughStone?: unknown };
  ok('KEYBOARD, the heading held at the wall beside its doorway: the dolphin slides to the doorway and goes through it (1.25 m wide, 2.1 m high), not through the stone', (m.doorPasses ?? 0) >= 1 && !m.throughStone, m.doorPassed ? { times: m.doorPasses, acrossItsWidthAt: m.doorPassed.mx, of: '3.06 to 4.31', overBedM: m.doorPassed.overBed } : {});
  const again = playOffline({ name: 'deep-glance', seconds: 150, flags: 'assist=full', performer: BODIES.keys.performer, policy: diverFor('keys', { route: 'glance', seconds: 4 }) } as never, { world: st.world({}) });
  ok('the same keys twice: the same run, byte for byte', again.digest === r.digest);
}
done();
