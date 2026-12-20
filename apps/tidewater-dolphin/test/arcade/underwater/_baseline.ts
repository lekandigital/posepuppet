// Not collected by the runner: the PARENT build at the ruins, measured (Tidewater 19).
// The dolphin's own simulation, sampler and obstacle correction over the real site, nothing of prompt 19
// switched on. The solid volumes are used here only as a ruler: where is the body relative to the real
// stone, whatever the simulation believed.   npx tsx test/arcade/underwater/_baseline.ts
import { buildWorld, samplerFor, obstaclesFor, solidsFor } from './_world';
import { SwimSim, SIM, DEEP_SIM, NEUTRAL_INTENT, type SwimIntent, type AssistMode } from '../../../src/dolphin/sim';

const w = await buildWorld();
const sampler = samplerFor(w);
const { set } = solidsFor(w);
const n = { x: 0, y: 0, z: 0 };
console.log(`world: ${w.name}. Parent build = game/01-verb cd3e34e behaviour (the composite max-height field; no setDeep).`);

function run(name: string, o: { assist: AssistMode; start: [number, number, number]; yaw: number; seconds: number; intent: (s: SwimSim['state'], t: number) => Partial<SwimIntent>; pick?: number }): void {
  const sim = new SwimSim(sampler);
  sim.assist = o.assist; sim.setVerb(true); sim.verb!.float = o.assist !== 'expert';
  const s = sim.state;
  s.x = o.start[0]; s.y = o.start[1]; s.z = o.start[2]; s.yaw = o.yaw; s.pitch = 0; s.roll = 0; s.speed = 5;
  s.wvx = Math.sin(s.yaw) * 5; s.wvz = Math.cos(s.yaw) * 5; s.wvy = 0;
  const obstacles = obstaclesFor(w);
  const body = (): { least: number; at: { x: number; y: number; z: number }; nx: number; ny: number; nz: number; part: number } => {
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), cp = Math.cos(s.pitch), sp = Math.sin(s.pitch);
    let least = Infinity, at = { x: 0, y: 0, z: 0 }, nx = 0, ny = 0, nz = 0, part = -1;
    DEEP_SIM.BODY.forEach((b, i) => {
      const x = s.x + sy * cp * b[0] + sy * sp * b[1], y = s.y - sp * b[0] + cp * b[1], z = s.z + cy * cp * b[0] + cy * sp * b[1];
      const d = set.sample(x, y, z, n) - b[2];
      if (d < least) { least = d; at = { x, y, z }; nx = n.x; ny = n.y; nz = n.z; part = i; }
    });
    return { least, at, nx, ny, nz, part };
  };
  console.log(`\n== ${name}`);
  const y0 = s.y;
  let first: string | null = null, worst = Infinity, maxLift = 0, liftAt = '';
  let lastY = s.y, maxRate = 0;
  const steps = Math.round(o.seconds / SIM.DT);
  for (let k = 1; k <= steps; k++) {
    const px = s.x, py = s.y, pz = s.z;
    sim.step({ ...NEUTRAL_INTENT, ...o.intent(s, k * SIM.DT) });
    obstacles.correct(px, py, pz, s);
    const b = body();
    if (b.least < worst) worst = b.least;
    if (b.least < 0 && !first) first = `t ${(k * SIM.DT).toFixed(2)} s: the ${['nose', 'chest', 'back', 'dorsal fin', 'flukes'][b.part]} is ${(-b.least).toFixed(2)} m inside stone at (${b.at.x.toFixed(2)}, ${b.at.y.toFixed(2)}, ${b.at.z.toFixed(2)}), ${(-b.at.y).toFixed(1)} m down; the stone's way out there is (${b.nx.toFixed(2)}, ${b.ny.toFixed(2)}, ${b.nz.toFixed(2)}); the body's reference point (${s.x.toFixed(2)}, ${s.y.toFixed(2)}, ${s.z.toFixed(2)}); the field's top here ${w.additions.structureAt(s.x, s.z).toFixed(2)}, the sand ${w.bareGround(s.x, s.z).toFixed(2)}`;
    const rate = (s.y - lastY) / SIM.DT; lastY = s.y;
    if (rate > maxRate) maxRate = rate;
    if (s.y - y0 > maxLift) { maxLift = s.y - y0; liftAt = `(${s.x.toFixed(1)}, ${s.y.toFixed(1)}, ${s.z.toFixed(1)})`; }
    if (k % Math.round(0.25 / SIM.DT * (o.pick ?? 1)) === 0) console.log(`   t ${(k * SIM.DT).toFixed(2).padStart(5)}  (${s.x.toFixed(2)}, ${s.y.toFixed(2)}, ${s.z.toFixed(2)}) pitch ${s.pitch.toFixed(2)}  over the sand ${(s.y - w.bareGround(s.x, s.z)).toFixed(2)} m  field top ${Number.isFinite(w.additions.structureAt(s.x, s.z)) ? w.additions.structureAt(s.x, s.z).toFixed(2) : '-'}  body to stone ${b.least > 99 ? '-' : b.least.toFixed(2)}`);
  }
  console.log(`   FIRST PENETRATION: ${first ?? 'none'}`);
  console.log(`   least water between the body and the real stone ${worst > 99 ? '(never near)' : worst.toFixed(2) + ' m'}; lifted at most ${maxLift.toFixed(2)} m above where it started, to ${liftAt}; fastest lift ${maxRate.toFixed(1)} m/s`);
}
const P = w.additions.placed.drownedTemple!;
const col = P.columns![0]!, T = P.temple!, gT = w.bareGround(T.x, T.z), R = P.ruin!;
const gC = w.bareGround(col[0]!, col[1]!);
const swim = () => ({ swim: 1 });
run(`1. COLONNADE: expert assist (no float, no depth share: only collision acts), level, straight at the standing column at (${col[0]}, ${col[1]}) from 12 m north, 3 m over the sand (the column stands ${(w.additions.structureAt(col[0]!, col[1]!) - gC).toFixed(1)} m)`, { assist: 'expert', start: [col[0]!, gC + 3, col[1]! - 12], yaw: 0, seconds: 4, intent: swim });
run(`2. BASIN: expert, level, into the temple at (${T.x}, ${T.z}) by its north gap, 2 m over its floor (floor ${gT.toFixed(2)}, roof underside ${(gT + 4.75).toFixed(2)}, field top ${w.additions.structureAt(T.x, T.z).toFixed(2)})`, { assist: 'expert', start: [2.28 - 1.6, gT + 2, 148.83 - 5.3], yaw: 0.3, seconds: 5, intent: swim });
run(`3. WALL: expert, level, a close pass along the ruined wall's west face at (${R.x}, ${R.z}), 2.5 m over the sand`, { assist: 'expert', start: [R.x - 13, w.bareGround(R.x - 9, R.z) + 2.5, R.z - 14], yaw: 0.35, seconds: 6, intent: swim, pick: 2 });
run(`4. OUTSIDE THE RUINS: expert, the same level line 40 m west of the temple (open basin)`, { assist: 'expert', start: [T.x - 40, w.bareGround(T.x - 40, T.z - 14) + 2, T.z - 14], yaw: 0, seconds: 5, intent: swim, pick: 2 });
run(`5. CONTROLLER, full assist (the default): W held from the surface over the open basin 40 m west, 9 s`, { assist: 'full', start: [T.x - 40, -1.3, T.z - 30], yaw: 0, seconds: 9, intent: () => ({ swim: 1, pitch: 1 }), pick: 3 });
run(`6. CONTROLLER, full assist: W held 5 s, then let go (Space still held), 16 s`, { assist: 'full', start: [T.x - 40, -1.3, T.z - 30], yaw: 0, seconds: 16, intent: (_s, t) => (t < 5 ? { swim: 1, pitch: 1 } : { swim: 1 }), pick: 4 });
run(`7. CONTROLLER, full assist: C held (the squat) 8 s`, { assist: 'full', start: [T.x - 40, -1.3, T.z - 30], yaw: 0, seconds: 8, intent: () => ({ swim: 1, depthTrim: 1 }), pick: 4 });
run(`8. CONTROLLER, standard assist: W held 9 s (no depth share)`, { assist: 'standard', start: [T.x - 40, -1.3, T.z - 30], yaw: 0, seconds: 9, intent: () => ({ swim: 1, pitch: 1 }), pick: 4 });
