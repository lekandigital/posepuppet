// Scratch (not collected): what the build at the parent commit does at the ruins. The dolphin's own
// simulation, sampler and obstacle correction over the real site; nothing of prompt 19 is switched on.
import { buildWorld, samplerFor, obstaclesFor } from './_world';
import { SwimSim, SIM, NEUTRAL_INTENT, type SwimIntent, type AssistMode } from '../../../src/dolphin/sim';

const w = await buildWorld();
const t0 = performance.now();
const sampler = samplerFor(w);
console.log('sampler mask', (performance.now() - t0).toFixed(0), 'ms');

interface Row { t: number; x: number; y: number; z: number; pitch: number; speed: number; ground: number; field: number; bare: number }
function run(o: { name: string; assist: AssistMode; verb: boolean; start: [number, number, number]; yaw: number; speed?: number; seconds: number; intent: (s: SwimSim['state'], t: number) => Partial<SwimIntent>; every?: number }): Row[] {
  const sim = new SwimSim(sampler);
  sim.assist = o.assist;
  if (o.verb) sim.setVerb(true);
  const s = sim.state;
  s.x = o.start[0]; s.y = o.start[1]; s.z = o.start[2]; s.yaw = o.yaw; s.pitch = 0; s.roll = 0; s.speed = o.speed ?? 5;
  s.wvx = Math.sin(s.yaw) * s.speed; s.wvz = Math.cos(s.yaw) * s.speed; s.wvy = 0;
  const obstacles = obstaclesFor(w);
  const rows: Row[] = [];
  const steps = Math.round(o.seconds / SIM.DT), every = Math.round((o.every ?? 0.1) / SIM.DT);
  for (let k = 0; k <= steps; k++) {
    if (k > 0) { const px = s.x, py = s.y, pz = s.z; sim.step({ ...NEUTRAL_INTENT, ...o.intent(s, k * SIM.DT) }); obstacles.correct(px, py, pz, s); }
    if (k % every === 0) rows.push({ t: k * SIM.DT, x: s.x, y: s.y, z: s.z, pitch: s.pitch, speed: s.speed, ground: w.terrain.heightAt(s.x, s.z), field: w.additions.structureAt(s.x, s.z), bare: w.bareGround(s.x, s.z) });
  }
  return rows;
}
const show = (name: string, rows: Row[], pick = 1): void => {
  console.log(`\n== ${name}`);
  rows.forEach((r, i) => { if (i % pick === 0) console.log(`t ${r.t.toFixed(2).padStart(5)}  x ${r.x.toFixed(2).padStart(7)} y ${r.y.toFixed(2).padStart(7)} z ${r.z.toFixed(2).padStart(7)}  pitch ${r.pitch.toFixed(2).padStart(5)} v ${r.speed.toFixed(1)}  sand ${r.ground.toFixed(2)}  struct ${Number.isFinite(r.field) ? r.field.toFixed(2) : '   -  '}  above sand ${(r.y - r.ground).toFixed(2)}`); });
};

// A. straight at a standing column, at half its height (expert: no float, no assist floor, so only collision acts)
const col = w.additions.placed.drownedTemple!.columns![0]!; // (-0.5, 124), base -13.1, top -7.54
show('A. expert, level, straight at the standing column at (-0.5, 124) from 12 m north, 3 m above the sand', run({ name: 'A', assist: 'expert', verb: true, start: [col[0]!, -10.3, col[1]! - 12], yaw: 0, seconds: 4.2, intent: () => ({ swim: 1 }) }), 2);
// B. into the temple between two pillars, 2 m above the sand
const T = w.additions.placed.drownedTemple!.temple!;
show('B. expert, level, into the temple at (4.5, 156) from 14 m north, 2 m above its floor', run({ name: 'B', assist: 'expert', verb: true, start: [T.x, w.terrain.heightAt(T.x, T.z) + 2, T.z - 14], yaw: 0, seconds: 5.5, intent: () => ({ swim: 1 }) }), 3);
// C. the same water with nothing there: 30 m west of the temple
show('C. expert, level, the same line 40 m west of the ruins (open basin)', run({ name: 'C', assist: 'expert', verb: true, start: [T.x - 40, w.terrain.heightAt(T.x - 40, T.z) + 2, T.z - 14], yaw: 0, seconds: 5.5, intent: () => ({ swim: 1 }) }), 6);
// D. the controller: Full Assist (the default), W held (nose down) from the surface over the basin
show('D. full assist (default), W held from the surface over the open basin 40 m west: how deep does it go', run({ name: 'D', assist: 'full', verb: true, start: [T.x - 40, -1.3, T.z - 30], yaw: 0, seconds: 9, intent: () => ({ swim: 1, pitch: 1 }) }), 6);
// E. then W released at depth: what the dolphin does with no input
{
  const rows = run({ name: 'E', assist: 'full', verb: true, start: [T.x - 40, -1.3, T.z - 30], yaw: 0, seconds: 16, intent: (_s, t) => (t < 5 ? { swim: 1, pitch: 1 } : { swim: 1 }) });
  show('E. full assist, W held 5 s then released (Space still held): depth over time', rows, 8);
}
// F. C held (the squat) for 8 s: the coil dive's floor
show('F. full assist, C held 8 s over the basin (the squat: depthTrim 1)', run({ name: 'F', assist: 'full', verb: true, start: [T.x - 40, -1.3, T.z - 30], yaw: 0, seconds: 8, intent: () => ({ swim: 1, depthTrim: 1 }) }), 8);
