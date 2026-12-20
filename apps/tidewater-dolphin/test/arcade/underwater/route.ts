// The routes, played (Tidewater 19): real inputs through the game's own controls, simulation, verb and
// camera rig, at the real site, with a clock that is a counter. Keyboard keys are real key events; a
// body is the playtest harness's own synthetic performer through the game's body layer.
//   surface → colonnade → basin floor → a level pass and a pause → under the temple roof → a slow turn →
//   the ruined wall → open water;  and the negatives: a column, a pillar, the roof, the bed.
import { ok, done } from '../_t';
import { makeStage } from './_play';
import { playOffline, type RunResult } from '../verb/_loop';
// @ts-expect-error plain JS shared with the playtest harness
import { diverFor, summary, verdict, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';

const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 99);
const st = await makeStage();
console.log(`# world: ${st.w.name}; the ruins: ${JSON.stringify(st.ruins)}`);
type Cam = ReturnType<typeof st.world>['cam'];
function play(body: string, route: string, o: { deep?: boolean; assist?: string; fast?: boolean; seconds?: number } = {}): { r: RunResult; cam: Cam; v: string; sum: Record<string, unknown> } {
  const world = st.world({ deep: o.deep });
  const r = playOffline({ name: `deep-${route}-${body}`, seconds: o.seconds ?? 260, flags: `assist=${o.assist ?? 'full'}`, performer: BODIES[body].performer, policy: diverFor(body, { route, seconds: 6, fast: !!o.fast }) } as never, { world });
  return { r, cam: world.cam, v: verdict(r.mem, route, body) as string, sum: summary(r.mem) as Record<string, unknown> };
}
const show = (name: string, p: ReturnType<typeof play>): void => { console.log(`# ${name}: ${p.v}`); };
const floorDepth = -(st.ruins!.temple as { floor: number }).floor;

// ================================================================ the tour
const tours: Record<string, ReturnType<typeof play>> = {};
for (const [body, assist] of [['keys', 'full'], ['keys', 'standard'], ['keys', 'expert'], ['lean', 'full'], ['lean', 'standard'], ['point', 'full'], ['point', 'standard']] as const) {
  const p = play(body, 'tour', { assist });
  tours[`${body}/${assist}`] = p;
  show(`tour by ${body}, ${assist} assist`, p);
  const m = p.r.mem as { maxDepth: number; minBodyBed: number; minStone: number; blocked: unknown[]; through: boolean; leapt?: number; stuckS: number; legs: { tag: string; s: number }[] };
  const who = body === 'keys' ? 'KEYBOARD' : body === 'lean' ? 'STANDING BODY' : 'WAIST-UP BODY';
  ok(`${who}, ${assist} assist: the whole tour, every leg reached, under the temple roof`, p.v.startsWith('PASS') && m.blocked.length === 0 && m.through, { seconds: r2(m.legs.reduce((a, l) => a + l.s, 0)), legs: m.legs.length });
  ok(`…to the basin floor (${r2(floorDepth)} m): within a metre and a half of it by the reference point`, m.maxDepth > floorDepth - 1.5, { deepestM: r2(m.maxDepth) });
  ok('…no part of the body ever in stone or in the sand (every step)', m.minStone > 0.03 && m.minBodyBed > 0.08, { leastToStoneM: r2(m.minStone), leastToBedM: r2(m.minBodyBed), touches: (p.r.mem as { touches: number }).touches, corrections: (p.r.mem as { pushes: number }).pushes });
  ok('…the camera\'s eye never in stone and never in the sand (every frame, measured against the stone and the bed themselves)', p.cam.eyeInStone === 0 && p.cam.minEyeStone > 0.3 && p.cam.minEyeBed > 0.6, { leastEyeToStoneM: r2(p.cam.minEyeStone), leastEyeToBedM: r2(p.cam.minEyeBed), shortestBoom: r2(p.cam.minBoom), frames: p.cam.frames });
  ok(`…no leap that was not asked for${body === 'keys' ? '' : ' (a body\'s sea trial has one in it)'}, never stuck`, (m.leapt ?? 0) <= (body === 'keys' ? 0 : 2) && m.stuckS < 3, { leaps: m.leapt ?? 0, stuckS: r2(m.stuckS) });
}
// a pause is a pause: on the basin floor leg the dolphin stayed down and nearly still
{
  const k = tours['keys/full']!.r;
  const pause = k.samples.filter((s) => { const d = (s.s as unknown as { arcade: { deep: { depth: number; bed: number } } }).arcade.deep; return d.depth > 12 && d.bed < 3 && s.s.speed < 0.8; });
  ok('the pause on the basin floor (keyboard: the brake): more than two seconds nearly still within 3 m of the bed, in the deep', pause.length > 60 * 2, { framesNearlyStill: pause.length });
}
// the same keys twice: the same run
{
  const again = play('keys', 'tour');
  ok('the keyboard tour replays byte for byte', again.r.digest === tours['keys/full']!.r.digest);
}

// ================================================================ the same route on the parent build's behaviour
{
  const p = play('keys', 'tour', { deep: false });
  show('PARENT (no layer), tour by keys, full assist', p);
  const m = p.r.mem as { maxDepth: number; blocked: { leg: string }[]; through: boolean; inTempleMin?: number };
  ok('PARENT build, the same keys: the basin floor is NOT reached (Full Assist holds it at three quarters of the depth)', m.maxDepth < floorDepth - 2.5, { deepestM: r2(m.maxDepth), basinFloorM: r2(floorDepth) });
  ok('PARENT build: the temple cannot be entered (the leg under the roof is given up, or the dolphin is carried over the roof)', !m.through && (m.blocked.some((b) => /roof|temple/.test(b.leg)) || (m.inTempleMin ?? 99) > 4.7), { givenUp: m.blocked.map((b) => b.leg), lowestOverTheFloorInsideItsPlanM: m.inTempleMin === undefined ? 'never inside' : r2(m.inTempleMin), roofUndersideM: 4.75 });
  // what its camera did there: measured against the real stone
  ok('PARENT build: (for the record) the chase camera\'s eye against the real stone on that route', true, { leastEyeToStoneM: r2(p.cam.minEyeStone), framesWithTheEyeInStone: p.cam.eyeInStone, of: p.cam.frames });
}

// ================================================================ the negatives: solid things hold
for (const [route, fast, what] of [['column', false, 'a standing column'], ['wall', true, 'the ruined wall, at the burst\'s 9 m/s'], ['pillar', false, 'a pillar of the temple']] as const) {
  const p = play('keys', route, { fast });
  show(`held against ${what}`, p);
  const m = p.r.mem as { minStone: number; touches: number; pushes: number; worstPen: number };
  ok(`KEYBOARD held straight at ${what} for six seconds: it is met, and no part of the body is ever inside it`, p.v.startsWith('PASS') && m.touches >= 1 && m.minStone > 0.03, { leastToStoneM: r2(m.minStone), touches: m.touches, corrections: m.pushes, deepestOverlapBeforeOneM: r2(m.worstPen) });
}
{
  const p = play('keys', 'roof');
  show('the climb held under the temple roof', p);
  const m = p.r.mem as { inTempleMax: number; inTempleMin: number; minStone: number };
  ok('KEYBOARD, the climb (S) held under the temple roof: inside the temple\'s plan the dolphin never rises past the roof\'s underside', p.v.startsWith('PASS') && m.inTempleMax < 4.6 && m.minStone > 0.03, { highestOverFloorInsideM: r2(m.inTempleMax), roofUndersideM: 4.75, leastToStoneM: r2(m.minStone) });
}
{
  const p = play('keys', 'bed');
  show('the dive held to the bed and on', p);
  const m = p.r.mem as { minBodyBed: number; minBed: number; maxDepth: number };
  ok('KEYBOARD, the dive (W) held from the surface to the bed and for six seconds more: the bed holds, no part of the body in the sand', p.v.startsWith('PASS') && m.minBodyBed > 0.08, { deepestM: r2(m.maxDepth), leastUnderBodyM: r2(m.minBodyBed), leastUnderReferenceM: r2(m.minBed) });
}
// the same negatives on the parent build: what "solid" did there
{
  const p = play('keys', 'roof', { deep: false });
  const m = p.r.mem as { inTempleMax?: number; blocked: unknown[] };
  ok('PARENT build, the same roof route: the dolphin is never under the roof at all (it is carried over, or kept out)', m.inTempleMax === undefined || m.inTempleMax > 4.7, { highestOverFloorInsideM: m.inTempleMax === undefined ? 'never inside' : r2(m.inTempleMax), roofTopM: 6.3 });
}
done();
