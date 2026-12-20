// Scratch (not collected): the same lines as _baseline.ts with the deep world switched on.
import { buildWorld, samplerFor, obstaclesFor, solidsFor } from './_world';
import { SwimSim, SIM, NEUTRAL_INTENT, type SwimIntent, type AssistMode } from '../../../src/dolphin/sim';

const w = await buildWorld();
const sampler = samplerFor(w);
const { set } = solidsFor(w);
const world = { groundAt: w.bareGround, solid: (x: number, y: number, z: number, out: { x: number; y: number; z: number }) => set.sample(x, y, z, out) };

function run(o: { assist: AssistMode; start: [number, number, number]; yaw: number; speed?: number; seconds: number; intent: (s: SwimSim['state'], t: number) => Partial<SwimIntent>; every?: number; pick?: number; name: string }): void {
  const sim = new SwimSim(sampler);
  sim.assist = o.assist;
  sim.setVerb(true);
  sim.verb!.float = o.assist !== 'expert';
  sim.setDeep(world);
  const s = sim.state;
  s.x = o.start[0]; s.y = o.start[1]; s.z = o.start[2]; s.yaw = o.yaw; s.pitch = 0; s.roll = 0; s.speed = o.speed ?? 5;
  s.wvx = Math.sin(s.yaw) * s.speed; s.wvz = Math.cos(s.yaw) * s.speed; s.wvy = 0;
  const obstacles = obstaclesFor(w);
  const steps = Math.round(o.seconds / SIM.DT), every = Math.round((o.every ?? 0.1) / SIM.DT);
  console.log(`\n== ${o.name}`);
  let minSolid = Infinity, minGround = Infinity, n = 0;
  for (let k = 0; k <= steps; k++) {
    if (k > 0) { const px = s.x, py = s.y, pz = s.z; sim.step({ ...NEUTRAL_INTENT, ...o.intent(s, k * SIM.DT) }); obstacles.correct(px, py, pz, s); }
    const d = sim.deep!;
    if (k > 0) { minSolid = Math.min(minSolid, d.solidClearM); minGround = Math.min(minGround, d.groundClearM); }
    if (k % every === 0 && n++ % (o.pick ?? 1) === 0) {
      const g = w.terrain.heightAt(s.x, s.z);
      console.log(`t ${(k * SIM.DT).toFixed(2).padStart(5)}  x ${s.x.toFixed(2).padStart(7)} y ${s.y.toFixed(2).padStart(7)} z ${s.z.toFixed(2).padStart(7)}  yaw ${s.yaw.toFixed(2)} pitch ${s.pitch.toFixed(2).padStart(5)} v ${s.speed.toFixed(1)} moved ${(sim.contactState().dispSpeed).toFixed(1)}  above sand ${(s.y - g).toFixed(2)}  ${d.on ? 'DEEP' : '    '} ${d.touching ? `TOUCH n(${d.last.nx.toFixed(2)},${d.last.ny.toFixed(2)},${d.last.nz.toFixed(2)}) sph ${d.last.sphere}` : ''}`);
    }
  }
  const d = sim.deep!;
  console.log(`   least water to stone ${minSolid.toFixed(3)} m, to the bed ${minGround.toFixed(3)} m; touches ${d.touches}, pushes ${d.pushes}, bed pushes ${d.bedPushes}, worst overlap with stone before a push ${d.worstPenM.toFixed(3)} m`);
}
const col = w.additions.placed.drownedTemple!.columns![0]!;
const T = w.additions.placed.drownedTemple!.temple!;
const gT = w.terrain.heightAt(T.x, T.z);
run({ name: 'A. expert, level, straight at the standing column at (-0.5, 124), 3 m above the sand', assist: 'expert', start: [col[0]!, -10.3, col[1]! - 12], yaw: 0, seconds: 5, intent: () => ({ swim: 1 }), pick: 3 });
run({ name: 'A2. full assist, the same, dead on (Full Assist turns the nose along the stone)', assist: 'full', start: [col[0]!, -10.3, col[1]! - 12], yaw: 0, seconds: 6, intent: () => ({ swim: 1 }), pick: 3 });
run({ name: 'A3. expert, the same, 0.5 m off the column\'s axis (a glancing meeting)', assist: 'expert', start: [col[0]! + 0.5, -10.3, col[1]! - 12], yaw: 0, seconds: 5, intent: () => ({ swim: 1 }), pick: 3 });
run({ name: 'B. expert, level, through the temple at (4.5, 156) from 14 m north, 2 m above its floor', assist: 'expert', start: [T.x, gT + 2, T.z - 14], yaw: 0, seconds: 6, intent: () => ({ swim: 1 }), pick: 3 });
run({ name: 'D. full assist, W held from the surface over the open basin 40 m west', assist: 'full', start: [T.x - 40, -1.3, T.z - 30], yaw: 0, seconds: 9, intent: () => ({ swim: 1, pitch: 1 }), pick: 5 });
run({ name: 'E. full assist, W held 5 s then released (Space held)', assist: 'full', start: [T.x - 40, -1.3, T.z - 30], yaw: 0, seconds: 14, intent: (_s, t) => (t < 5 ? { swim: 1, pitch: 1 } : { swim: 1 }), pick: 8 });
run({ name: 'F. full assist, C held 8 s (the squat)', assist: 'full', start: [T.x - 40, -1.3, T.z - 30], yaw: 0, seconds: 8, intent: () => ({ swim: 1, depthTrim: 1 }), pick: 10 });
run({ name: 'G. full assist, W held 4 s, level 3 s, S held (climb)', assist: 'full', start: [T.x - 40, -1.3, T.z - 30], yaw: 0, seconds: 14, intent: (_s, t) => (t < 4 ? { swim: 1, pitch: 1 } : t < 7 ? { swim: 1 } : { swim: 1, pitch: -1 }), pick: 8 });
