// A cold start raced at 08's stone (Tidewater 19, 2026-12-25): coldstart.ts holds the hand-over, the order and the pace
// for the ruins; this RACES it, by real keys through the game's own controls, in a world whose solid volumes are being
// built WHILE the dolphin swims, with the page's own rule for how much is built a frame (build.ts) on a clock that is
// the work itself (a slice of 400 triangles costs what it was measured to cost: 1.74 ms in node on the Mac, 7.45 ms
// in the slowest page measured on the loaded box). The racer (tools/playtest/policies/deep-cold-personas.mjs) leaves
// at once on the burst from each of 08's named starts and never waits for the stone to be whole.
//   - the bridge's middle arch and the roof stone are swum THROUGH (the body inside the opening), at sixty, thirty
//     and twenty frames a second, at both costs;
//   - the body is never inside the TRUE stone (every volume, whether or not it was built yet) at any frame: a
//     structure whose volume is not built is met as its stand-in or not at all, and this is what would show it;
//   - the sea stack, whose stand-in is cut off 2.5 m under the water, is whole before the dolphin is at it;
//   - and from the spawn, where the dolphin starts facing away and the stone is eighty metres and more off.
// ONLY in a tree that also holds 08 The Bay (a candidate, a trial merge); on game/19-underwater alone it says so.
//   npx tsx test/arcade/underwater/coldbay.ts [route] [start] [fps] [ms a slice]      one race, printed
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ok, done } from '../_t';
import { DEEP_SIM } from '../../../src/dolphin/sim';
import { SolidBuilder, buildBudgetMs, type AdditionsLike } from '../../../src/arcade/underwater/build';
import { DeepCameraCollision } from '../../../src/arcade/underwater/camera';
import { TidewaterCameraCollision } from '../../../src/dolphin/tidewaterWorld';
import { RIG } from '../../../src/dolphin/cameraRig';
// @ts-expect-error plain JS shared with the playtest harness
import { racerFor, summary, verdict, KEYS } from '../../../../../tools/playtest/policies/deep-cold-personas.mjs';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const HERE = dirname(fileURLToPath(import.meta.url));
const stageFile = resolve(HERE, '..', 'bay', '_stage.ts');
if (!existsSync(stageFile)) {
  ok('SKIPPED: this tree has no bay layer (game/08-bay): the bridge, the roof stone and the stack are not here. coldstart.ts holds the cold start at the ruins', true);
  done();
}
const { bayStage }: Any = await import(stageFile);
const S: Any = await bayStage();
if (!S || !S.route) { ok('SKIPPED: this world has no first route (its places are not all there)', true); done(); }
const w = S.w;
console.log(`# world: ${S.worldName}; starts ${Object.keys(S.starts).join(', ')}`);
const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 99);
const n = { x: 0, y: 0, z: 0 };
const B = DEEP_SIM.BODY;
const isSolid = (id: string): boolean => w.solidIds.has(id);

interface Race { v: string; sum: Record<string, unknown>; mem: Any; inTrueStone: number; worstTrue: number; builtAtStart: number; of: number; readyS: number; slices: number; worstFrameMs: number }
function race(route: string, startName: string, fps: number, msPerSlice: number): Race {
  // ('spawn': the page's own start in the home cove, facing away from the ruins, as the offline player has it)
  const st = startName === 'spawn' ? { x: 0, z: 66, psi: Math.PI } : S.starts[startName];
  const base = S.world({ start: { x: st.x, y: -1.5, z: st.z, yaw: st.psi } });
  let b: SolidBuilder | null = null;
  b = new SolidBuilder(w.additions as AdditionsLike, w.terrain, w.reef, isSolid, undefined, () => (b ? b.slices : 0) * msPerSlice);
  const builder = b;
  builder.syncEnabled();
  const deep = { groundAt: builder.ground, solid: (x: number, y: number, z: number, out: Any) => builder.set.sample(x, y, z, out) };
  const bed = new TidewaterCameraCollision({ terrain: w.terrain, terrainHeight: builder.ground } as never, w.colliders, RIG.COLLISION_RADIUS, 5);
  const camera = new DeepCameraCollision(bed as never, deep.solid);
  let clock = 0, readyS = -1, nearUnbuilt = Infinity, inTrue = 0, worstTrue = 99, worstFrame = 0;
  const builtAtStart = builder.built;
  const world = {
    ...base, deep, camera,
    deepExtra: () => ({ ready: builder.ready, built: builder.built, of: builder.total, readyS: r2(readyS), nearUnbuilt: r2(nearUnbuilt), buildMs: Math.round(builder.ms), sliceMs: r2(builder.worstSliceMs) }),
    onFrame: (_cam: Any, s: Any) => {
      // the page's own frame (src/arcade/underwater/module.ts): nearest first, on its share of the frame
      if (!builder.ready) {
        builder.focus(s.x, s.z);
        nearUnbuilt = builder.nearestUnbuiltM(s.x, s.z);
        const s0 = builder.slices;
        builder.step(buildBudgetMs({ frameMs: 1000 / fps, controlled: true, nearM: nearUnbuilt }));
        worstFrame = Math.max(worstFrame, (builder.slices - s0) * msPerSlice);
        if (builder.ready) { nearUnbuilt = Infinity; readyS = clock; }
      }
      clock += 1 / fps;
      // the body against the TRUE stone: every volume, built yet or not
      const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw), sp = Math.sin(s.pitch), cp = Math.cos(s.pitch);
      const fx = sy * cp, fy = -sp, fz = cy * cp, cr = Math.cos(s.roll), sr = Math.sin(s.roll);
      const ux = sy * sp * cr + cy * sr, uy = cp * cr, uz = cy * sp * cr - sy * sr;
      let least = 99;
      for (let i = 0; i < B.length; i++) { const p = B[i]!; const d = S.set.sample(s.x + fx * p[0] + ux * p[1], s.y + fy * p[0] + uy * p[1], s.z + fz * p[0] + uz * p[1], n) - p[2]; if (d < least) least = d; }
      if (least < 0) inTrue++;
      if (least < worstTrue) worstTrue = least;
      if (TRACE && Math.round(clock * fps) % Math.max(1, Math.round(fps / 6)) === 0) console.log(`${clock.toFixed(2)} ${s.phase} x ${s.x.toFixed(1)} y ${s.y.toFixed(2)} z ${s.z.toFixed(1)} pitch ${s.pitch.toFixed(2)} v ${s.speed.toFixed(1)} built ${builder.built}/${builder.total} nearUnbuilt ${r2(nearUnbuilt)} ground ${builder.ground(s.x, s.z).toFixed(1)} bed ${w.bareGround(s.x, s.z).toFixed(1)} trueStone ${least.toFixed(2)}`);
    },
  };
  const r = S.playOffline({ name: `cold-${route}-${startName}`, seconds: 150, flags: 'assist=full', performer: KEYS, policy: racerFor({ route, seconds: 6, burnMs: 0 }) }, { world, fps });
  const mem = r.mem as Any;
  return { v: verdict(mem, route) as string, sum: summary(mem) as Record<string, unknown>, mem, inTrueStone: inTrue, worstTrue: r2(worstTrue), builtAtStart, of: builder.total, readyS: r2(readyS), slices: builder.slices, worstFrameMs: r2(worstFrame) };
}

const TRACE = process.argv.includes('--trace');
const one = process.argv.slice(2).filter((a) => a !== '--trace');
if (one.length) {
  const p = race(one[0]!, one[1] ?? 'bridge', Number(one[2] ?? 60), Number(one[3] ?? 7.45));
  console.log(`# ${p.v}`);
  for (const [k, v] of Object.entries(p.sum)) console.log(`#   ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
  console.log(`#   frames with a part of the body inside the TRUE stone: ${p.inTrueStone} (least ${p.worstTrue} m); every volume whole after ${p.readyS} s; the longest frame of building ${p.worstFrameMs} ms`);
  done();
}

const RACES: [string, string, string][] = [
  ['arch', 'bridge', 'the bridge\'s middle arch, from 08\'s start thirty metres off it'],
  ['slab', 'colonnade', 'the roof stone, from 08\'s start at the head of the colonnade'],
  ['stack', 'stack', 'the sea stack at the surface, from 08\'s start off it'],
  ['slab', 'spawn', 'the roof stone, from the spawn (eighty metres; the dolphin starts facing away)'],
  ['arch', 'spawn', 'the bridge\'s middle arch, from the spawn'],
];
for (const [route, start, what] of RACES) {
  if (start !== 'spawn' && !S.starts[start]) { ok(`SKIPPED: this world has no start '${start}'`, true); continue; }
  const rows: Record<string, string> = {};
  let pass = 0, failed = 0, played = 0, inTrue = 0, worst = 99, atBlock = 0, slowestWhole = 0, notCold = 0;
  for (const fps of [60, 30, 20]) for (const ms of [1.74, 7.45]) {
    const p = race(route, start, fps, ms);
    played++;
    if (p.v.startsWith('PASS')) pass++; else if (p.v.startsWith('FAIL')) failed++;
    inTrue += p.inTrueStone; worst = Math.min(worst, p.worstTrue); atBlock = Math.max(atBlock, p.mem.atBlockS || 0); slowestWhole = Math.max(slowestWhole, p.readyS);
    if (p.mem.first && p.mem.first.ready) notCold++;
    const K = p.mem.marks || {};
    const m = route === 'stack' ? K.stack : route === 'slab' ? K.roof : K.bridge;
    rows[`${fps} fps, ${ms} ms a slice`] = `${p.v.slice(0, 4)} · whole after ${p.readyS} s · ${m && m.m10 ? `10 m off at ${m.m10.t} s (${m.m10.built} of ${m.m10.of} built, nearest unbuilt ${m.m10.ready ? 'none' : m.m10.nearUnbuilt + ' m'}) at ${m.m10.speed} m/s` : 'never within 10 m'} · at a block ${r2(p.mem.atBlockS || 0)} s · in true stone ${p.inTrueStone} frames`;
    if (!p.v.startsWith('PASS')) console.log(`# ${route} from ${start} at ${fps} fps, ${ms} ms a slice: ${p.v}`);
  }
  ok(`RACED COLD, ${what}: at sixty, thirty and twenty frames a second, at the Mac's cost of building and the loaded box's (${played} races, none waits for the stone): ${route === 'stack' ? 'the stack is met and holds' : 'the opening is swum through'} in every race that reached it (a race whose own line missed the opening with its stone whole is a SKIP and proves nothing either way: at least four of the six must reach it), and none FAILS`, failed === 0 && pass >= 4 && notCold === 0, { passed: pass, skipped: played - pass - failed, failed, of: played, racesThatWereNotCold: notCold, ...rows });
  // ("at a block": seconds inside the plan box of a structure with no volume yet, where its category's field is the ground.
  // It is said, not judged: a rock pile beside the way is such a box, and the opening is judged by being swum through)
  ok('…and at no frame of any of them is a part of the body inside the TRUE stone (every volume, built yet or not)', inTrue === 0 && worst > 0, { framesInTrueStone: inTrue, leastToTrueStoneM: worst, longestInsideAnUnbuiltStructuresPlanBoxS: r2(atBlock), slowestEveryVolumeWholeS: slowestWhole });
}
done();
