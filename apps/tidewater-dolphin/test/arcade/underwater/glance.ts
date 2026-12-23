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
import { allCases, runCase, digest } from './_glance';
import { playOffline } from '../verb/_loop';
import { SwimSim, SIM, DEEP_SIM, NEUTRAL_INTENT, type AssistMode } from '../../../src/dolphin/sim';
// @ts-expect-error plain JS shared with the playtest harness
import { diverFor, verdict, BODIES, FAST_MIN } from '../../../../../tools/playtest/policies/deep-personas.mjs';

const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 99);
const st = await makeStage();
console.log(`# world: ${st.w.name}`);

// ================================================================ 1. the sweep
for (const assist of ['full', 'standard', 'expert'] as AssistMode[]) {
  const rs = allCases(assist).map((c) => runCase(st, c)), run = rs.filter((r) => !r.skipped), met = run.filter((r) => r.met), D = digest(rs) as Record<string, number>;
  const who = assist.toUpperCase();
  ok(`${who} ASSIST: every line with clear water to come in by met stone (a line that misses tests nothing)`, run.length >= 60 && met.length === run.length, { linesWithClearWater: run.length, of: rs.length, met: met.length, metTheLegAimedAtFirst: D.metTheLeg });
  ok('…no part of the body was ever inside stone or the bed, on any step (the skin is 5 cm of water over stone and 10 over the bed; 2 cm is the least that may ever be left of either)', D.leastSphereM! >= 0.02 && D.leastBedM! >= 0.02, { leastWaterToStoneM: D.leastSphereM, leastWaterToBedM: D.leastBedM, deepestOverlapBeforeACorrectionM: D.worstPenM });
  ok('…the reference point never came out on the far side of a leg through its stone (through leg A\'s doorway, or over a top, is through water)', D.through === 0, { throughStone: D.through, throughTheDoorway: D.throughTheDoorway, overATop: D.over });
  // movement along the stone is kept: meetings 40 degrees or more off the normal, the heading held or no turn
  const glancing = met.filter((r) => r.metTheLeg && (r.incidenceDeg ?? 0) >= 40 && r.c.hand !== 'steer');
  const kept = glancing.map((r) => r.speedAfter / Math.max(0.1, r.speedBefore)).sort((a, b) => a - b);
  ok('…a glancing meeting (40° or more off the normal) keeps most of its speed along the stone: a quarter of a second on, the median is over half the speed it came in at', glancing.length >= 8 && kept[Math.floor(kept.length / 2)]! > 0.5, { meetings: glancing.length, medianShareKept: r2(kept[Math.floor(kept.length / 2)]!), least: r2(kept[0]!) });
  // movement into the stone is refused: square-on meetings (30 degrees or less), the heading held: it does not go on at its speed
  const square = met.filter((r) => r.metTheLeg && (r.incidenceDeg ?? 90) <= 30 && r.c.hand === 'hold' && !r.crossed);
  const slowed = square.map((r) => r.pressSpeedMean / Math.max(0.1, r.speedBefore)).sort((a, b) => a - b);
  // (where this world's bed leaves such lines: the Moanara bed does not)
  ok('…a meeting nearer square-on (30° or less) is stopped or turned along: its mean pace while pressed is under two thirds of the speed it came in at', square.length < 4 || slowed[Math.floor(slowed.length / 2)]! < 0.67, square.length < 4 ? { meetingsOfThatKindInThisWorld: square.length } : { meetings: square.length, medianShareOfSpeedWhilePressed: r2(slowed[Math.floor(slowed.length / 2)]!) });
  ok('…EVERY one got away when turned for open water (not touching, nothing within 0.3 m, three metres from the last touch), within eight seconds', D.notAway === 0 && D.slowestAwayS! <= 8, { notAway: D.notAway, slowestS: D.slowestAwayS, turnedTheOtherWayFirst: D.turnedTheOtherWay });
  ok('…and none was ever still for three seconds while turning away', D.mostStillS! < 3, { longestStillS: D.mostStillS, timesBackedOutOfAGapAlongItsPath: D.timesBackedOutAlongThePath, casesThatDid: D.casesThatDid });
  ok('…no jump: with stone touching or pushing, no step carried the body more than 0.2 m further than its speed does (a step at 9 m/s is 0.075 m), none set it back out of stone, and none turned it more than 3° (the fastest turn of its own is 1.2° a step; backing off, 1.4°)', D.largestStepOverM! <= 0.2 && D.backOuts === 0 && D.largestYawStepDeg! <= 3, { largestM: D.largestStepOverM, setBackOutOfStoneInOneStep: D.backOuts, largestTurnInAStepDeg: D.largestYawStepDeg });
  // (away from the stone, on the burst: the bed alone. Where Tidewater's reef has an upright step the body crossing it
  // is lifted the step's height in one step, as on 2026-12-20's build. Said, and bounded by the steps there are.)
  ok('…and the bed alone (no stone within 0.2 m) never lifted it more than half a metre in a step: the height of the reef\'s own steps', D.largestBedLiftM! <= 0.5, { largestBedLiftInAStepM: D.largestBedLiftM });
  // (a slide up a leaning face is a share of the dolphin's own speed; a throw is faster than it can swim. The parent
  // build lifted it over a column at 14.7 m/s. The cap: the burst's 9 m/s on the burst, the cruise otherwise.)
  const thrown = met.filter((r) => r.maxUpMs > (r.c.speed === 'fast' ? 0.7 * 9 : 0.9 * 5.4));
  ok('…not thrown upward: touching stone, it never rose faster than a slide along a leaning face can carry it (under 6.3 m/s on the burst, under 4.9 otherwise)', thrown.length === 0, { fastestUpMs: D.fastestUpMs, mostLiftedWhileTouchingM: D.mostLiftM, over: thrown.map((r) => r.label + ' ' + r2(r.maxUpMs)) });
}

// ================================================================ 2. the wedge in the doorway
{
  // Leg A's doorway is 1.25 m wide; a body is 0.9. Driven at it 45 degrees off straight with no turn, the nose goes
  // through and meets leg B beyond, the chest is on one jamb, the flukes on the other, the fin under the lintel.
  // Then the swim is held with the turn held the way that is SHUT (into leg B) for six seconds, which is what a
  // player who wants to go that way does; and then the turn the way that is open. Until 2026-12-21 the first of
  // those left the body where it was for as long as it was held, and the bank it had taken kept the second from
  // ever beginning. (On 2026-12-21 the answer was a way back along its path whatever the player was doing; since
  // 2026-12-22 nothing moves the body back but the player's own steering: hook.ts.)
  const sampler = { inWater: () => true, shoreDistance: () => 500, depthAt: (x: number, z: number) => Math.max(0, -st.w.bareGround(x, z)), containmentBand: 12, terrainHeight: st.w.bareGround };
  const rows: { assist: string; stillS: number; backs: number; least: number; bed: number; jump: number; outS: number }[] = [];
  for (const assist of ['full', 'standard', 'expert'] as AssistMode[]) {
    const lead = runCase(st, { face: 'A-south', dir: 1, angle: 45, speed: 'cruise', hand: 'none', assist, pressS: 2 });
    const sim = new SwimSim(sampler as never); sim.assist = assist; sim.setVerb(true); sim.verb!.float = assist !== 'expert'; sim.setDeep(st.deep);
    const p0 = lead.path[0]!, s = sim.state, d = sim.deep!;
    s.x = p0.x; s.y = p0.y; s.z = p0.z; s.yaw = p0.yaw; s.speed = 5; s.wvx = Math.sin(s.yaw) * 5; s.wvz = Math.cos(s.yaw) * 5; d.on = true; d.relax = 1;
    for (let t = 0; t < 4; t += SIM.DT) sim.step({ ...NEUTRAL_INTENT, swim: 1 });
    // the shut way, held
    let still = 0, stillMax = 0, least = Infinity, bed = Infinity, jump = 0;
    const one = (roll: number): void => {
      const x = s.x, y = s.y, z = s.z, v = Math.max(s.speed, Math.hypot(s.wvx, s.wvy, s.wvz));
      sim.step({ ...NEUTRAL_INTENT, swim: 1, roll });
      const step = Math.hypot(s.x - x, s.y - y, s.z - z);
      still = step < 0.0005 ? still + SIM.DT : 0; stillMax = Math.max(stillMax, still);
      least = Math.min(least, d.solidClearM); bed = Math.min(bed, d.groundClearM); jump = Math.max(jump, step - Math.max(v, s.speed) * SIM.DT);
    };
    for (let t = 0; t < 6; t += SIM.DT) one(-1);
    const backs = d.wedgeBacks, x1 = s.x, z1 = s.z;
    let outS = -1;
    for (let t = 0; t < 6; t += SIM.DT) { one(1); if (outS < 0 && Math.hypot(s.x - x1, s.z - z1) > 3 && !d.touching) outS = t; }
    rows.push({ assist, stillS: r2(stillMax), backs, least: r2(least), bed: r2(bed), jump: r2(jump), outS: r2(outS) });
  }
  console.log(`# the doorway wedge, the shut turn held six seconds then the open one: ${JSON.stringify(rows)}`);
  ok('wedged in the doorway with the swim and the SHUT turn held for six seconds: the body is never left still for two seconds', rows.every((r) => r.stillS < 2), Object.fromEntries(rows.map((r) => [r.assist, r.stillS])));
  ok('…where it wedges, the turn the player holds backs it off the way it came in (a dolphin has no reverse to order), slowly: under 2 m/s', rows.some((r) => r.backs >= 1) && DEEP_SIM.BACK_EASE_M * 120 < 2, { timesItBeganToBackOff: Object.fromEntries(rows.map((r) => [r.assist, r.backs])), mPerS: r2(DEEP_SIM.BACK_EASE_M * 120) });
  ok('…never inside stone or the bed through all of it, and no jump', rows.every((r) => r.least >= 0.02 && r.bed >= 0.02 && r.jump <= 0.2), { leastWaterToStoneM: Math.min(...rows.map((r) => r.least)), leastWaterToBedM: Math.min(...rows.map((r) => r.bed)), largestStepBeyondSpeedM: Math.max(...rows.map((r) => r.jump)) });
  ok('…and the turn the open way then takes it out: three metres off and touching nothing within six seconds', rows.every((r) => r.outS >= 0), Object.fromEntries(rows.map((r) => [r.assist, r.outS])));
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
  ['WAIST-UP BODY, into the inside corner (deep-glance-corner-point)', 'point', 'full', NB],
  ['KEYBOARD, Expert assist, into the inside corner (deep-glance-corner)', 'keys', 'expert', NB],
];
let passes = 0, skips = 0, doors = 0, through = 0;
const okMems: Record<string, unknown>[] = [];
for (const [name, body, assist, goal] of plays) {
  const world = st.world({});
  const r = playOffline({ name: 'deep-glance', seconds: 150, flags: `assist=${assist}`, performer: BODIES[body].performer, policy: diverFor(body, { route: 'glance', seconds: 4, ...goal }) } as never, { world });
  const m = r.mem as { g: { met: { speed: number; speedIn: number; speedAt: number; incidence: number; face: string; depth: number } | null; slid: number; after?: number; minStone: number; minBed: number; minEye: number; minBoom: number; rise: number; sink: number; jump: number; away: { s: number } | null } | null; doorPasses?: number; throughStone?: unknown; pinch?: { holds: number; wedgeBacks: number; backOuts: number }; stuckS: number; blocked: unknown[] };
  const v = verdict(r.mem, 'glance', body) as string, g = m.g;
  console.log(`# ${name}: ${v}`);
  if (v.startsWith('PASS')) passes++; else if (v.startsWith('SKIP')) skips++;
  doors += m.doorPasses ?? 0; if (m.throughStone) through++;
  // (a SKIP: the meeting was not at an angle this time, a keyboard's taps being what they are: it is said and not judged)
  // (…or its line missed the wall altogether, round the free end of leg A half a metre from the point aimed at: said, and nothing judged)
  ok(`${name}: the wall is met and the route finished; at an angle by the game's own contact normal, or said not to have been, or to have missed (never a failure)`, (v.startsWith('PASS') || v.startsWith('SKIP')) && ((!!g && !!g.met) || /^SKIP: the line missed the wall/.test(v)), g && g.met ? { result: v.slice(0, 4), met: g.met.face, speedMs: g.met.speed, degreesOffTheNormal: g.met.incidence, depthM: g.met.depth } : { verdict: v.slice(0, 160) });
  if (!g || !g.met) continue;
  if (goal.pace === 'fast') {
    // (2026-12-22, 09's finding: on 12-21 a meeting at 6.55 m/s was passed as deep-glance-fast)
    // (passed as a fast contact only at FAST_MIN or more; below it, or with the meeting not at an angle, it is said and not passed)
    const fastPass = v.startsWith('PASS');
    ok(`…a FAST-contact result only if first contact was at ${FAST_MIN} m/s or more (the dolphin's own speed at the last look before the touch): never passed as one below that`, !fastPass || g.met.speedIn >= FAST_MIN, { firstContactMs: g.met.speedIn, atTheLookThatSawIt: g.met.speedAt, mostInTheThirdOfASecondBefore: g.met.speed, result: v.slice(0, 4), ...(fastPass ? {} : { said: v.slice(0, 90) }) });
  }
  if (v.startsWith('PASS')) okMems.push(r.mem as Record<string, unknown>);
  ok('…it moved along the stone while pressed, was never inside it or the bed, and did not jump', g.slid >= 0.5 && g.minStone >= 0 && g.minBed >= 0.03 && g.jump <= 0.4 && !m.throughStone, { slidM: r2(g.slid), speedHalfASecondOn: g.after ?? null, leastWaterToStoneM: r2(g.minStone), leastWaterToBedM: r2(g.minBed), roseM: r2(g.rise), sankM: r2(g.sink), largestJumpInALookM: r2(Math.max(0, g.jump)) });
  ok('…it got away after the press, within eight seconds', !!g.away && g.away.s <= 8, { awayS: g.away ? g.away.s : null, heldInAPinchSteps: m.pinch?.holds ?? null, backedOutAlongItsPath: m.pinch?.wedgeBacks ?? null, throughTheDoorway: m.doorPasses ?? 0 });
  ok('…the camera\'s eye was never in stone or in the sand (every frame, against the stone and the bed themselves)', world.cam.eyeInStone === 0 && world.cam.minEyeStone > 0.3 && world.cam.minEyeBed > 0.6, { leastEyeToStoneM: r2(world.cam.minEyeStone), leastEyeToBedM: r2(world.cam.minEyeBed), shortestBoom: r2(world.cam.minBoom), frames: world.cam.frames });
}
ok(`of the ${plays.length} plays of the route in this world, at least half met the wall at an angle (the rest say they did not)`, passes >= plays.length / 2 && passes + skips === plays.length, { atAnAngle: passes, notAtAnAngle: skips });
ok('a heading held at the wall beside its doorway takes the dolphin THROUGH the doorway (1.25 m wide): an open passage beside the stone stays one; and never through the stone', doors >= 1 && through === 0, { timesThroughTheDoorway: doors, throughStone: through });
{
  // the rule itself, on a real play of the fast route with its first-contact speed set either side of the line, and
  // with nothing else touched: 6.55 m/s (what was passed on 12-21) is not a fast contact; 7 is
  // (a play of the route that passed in this world, whatever its pace, taken as the fast route's)
  const base = okMems[0];
  const at = (speedIn: number): string => { const c = JSON.parse(JSON.stringify(base)) as { wantFast: boolean; g: { met: { speedIn: number; speed: number } } }; c.wantFast = true; c.g.met.speedIn = speedIn; c.g.met.speed = 8.9; return verdict(c, 'glance', 'keys') as string; };
  ok('the fast-contact rule: the same play with first contact at 6.55 m/s is a SKIP that says it is not a fast-contact result (though the most in the third of a second before was 8.9); at 6.99 the same; at 7.00 and at 8.5 a PASS', !!base && /^SKIP: first contact was at 6.55 m\/s .*not a fast-contact result/.test(at(6.55)) && at(6.99).startsWith('SKIP') && at(7).startsWith('PASS') && at(8.5).startsWith('PASS'), base ? { at655: at(6.55).slice(0, 96), at700: at(7).slice(0, 60) } : { noFastPlayToTry: true });
  // WHERE it met: a first touch of the ruin's other stone is not a meeting with the corner's face (2026-12-22: in the
  // page a low block inside the corner was met first three times, and once passed as "leg A, its south face")
  const elsewhere = (q: number[]): string => { const c = JSON.parse(JSON.stringify(base)) as { g: { met: { inWallFrame: number[]; toLegs?: number } } }; c.g.met.inWallFrame = q; delete c.g.met.toLegs; return verdict(c, 'glance', 'keys') as string; };
  ok('the oblique route is a result only at the corner\'s own faces: the same play with its first stone at the low block inside the corner (3.6 m from the two legs) is a SKIP that says so; 1.4 m from a leg it is judged as it was', !!base && /^SKIP: the first stone met was not a face of the wall's corner: 3\.63 m/.test(elsewhere([0.84, -2.63])) && elsewhere([1.38, -0.07]).slice(0, 4) === (verdict(base, 'glance', 'keys') as string).slice(0, 4), base ? { atTheBlock: elsewhere([0.84, -2.63]).slice(0, 100) } : { noPlayToTry: true });
  // …and a play of the route at the cadence of a loaded box (thirty looks a second: the keys are coarser, the burst comes later)
  const slow = playOffline({ name: 'deep-glance', seconds: 150, flags: 'assist=standard', performer: BODIES.keys.performer, policy: diverFor('keys', { route: 'glance', seconds: 4, pace: 'fast' }) } as never, { world: st.world({}), fps: 30 });
  const vs = verdict(slow.mem, 'glance', 'keys') as string, gm = (slow.mem as { g?: { met?: { speedIn: number } } }).g?.met;
  ok('the fast route played at thirty looks a second: whatever speed it met the wall at, it is passed as a fast contact only at 7 m/s or more', !!gm && (vs.startsWith('PASS') ? gm.speedIn >= FAST_MIN : true) && !(vs.startsWith('PASS') && gm.speedIn < FAST_MIN), { firstContactMs: gm?.speedIn ?? null, verdict: vs.slice(0, 120) });
}
{
  const play = (): string => playOffline({ name: 'deep-glance', seconds: 150, flags: 'assist=full', performer: BODIES.keys.performer, policy: diverFor('keys', { route: 'glance', seconds: 4 }) } as never, { world: st.world({}) }).digest;
  ok('the same keys twice: the same run, byte for byte', play() === play());
}
done();
