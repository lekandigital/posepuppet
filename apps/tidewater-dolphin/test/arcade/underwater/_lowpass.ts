// (19, 2026-12-25, K055: a diagnosis, not a check.) Low passes over the bed of the world this tree builds (TW_WORLD=legacy
// for the original island): the dolphin is swum level and low (the dive held: it skims at its clearance) in straight
// lines across the ruins and the reef round them, at the cruise and on the burst, with the real bed and the real stone.
// Every simulation step: how far the body was moved UP beyond what its own swim moved it (a lift by the bed or by stone).
// Says the largest lifts, where, over what step of the bed, and prints the profile of the worst one (the bed under the
// nose, the chest and the flukes, and the belly line, step by step) so that it can be drawn.
//   npx tsx test/arcade/underwater/_lowpass.ts [assist] [--profile]
import { makeStage } from './_play';
import { SwimSim, SIM, DEEP_SIM, NEUTRAL_INTENT, type AssistMode } from '../../../src/dolphin/sim';
const st = await makeStage();
const assist = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'full') as AssistMode;
const PROFILE = process.argv.includes('--profile');
const w = st.w;
const sampler = { inWater: () => true, shoreDistance: () => 500, depthAt: (x: number, z: number) => Math.max(0, -w.bareGround(x, z)), containmentBand: 12, terrainHeight: w.bareGround };
const r2 = (v: number): number => Math.round(v * 100) / 100;
interface Ev { lift: number; x: number; y: number; z: number; speed: number; bedBefore: number; bedAfter: number; stone: number; line: string; t: number }
const P = w.additions.placed.drownedTemple!;
const T = P.temple!;
// lines: across the ruins' field both ways, 8 m apart, 120 m long, centred on the temple
const lines: { x: number; z: number; yaw: number; name: string }[] = [];
for (let o = -48; o <= 48; o += 8) { lines.push({ x: T.x + o, z: T.z - 70, yaw: 0, name: `south to north at x ${T.x + o}` }); lines.push({ x: T.x - 60, z: T.z - 20 + o, yaw: Math.PI / 2, name: `west to east at z ${T.z - 20 + o}` }); }
const out: Record<string, unknown> = { world: w.name, assist };
for (const pace of ['cruise', 'burst'] as const) {
  const evs: Ev[] = [];
  let steps = 0, metres = 0, over5 = 0, over10 = 0, over20 = 0, minBed = 9, minStone = 9, worstFrame = 0, minBedAt = '', minStoneAt = '', holds = 0;
  let worst: { ev: Ev; rows: string[] } | null = null;
  for (const L of lines) {
    if (-w.bareGround(L.x, L.z) < 6) continue; // (a line that begins in the shallows is not a low pass)
    const sim = new SwimSim(sampler as never); sim.assist = assist; sim.setVerb(true); sim.verb!.float = assist !== 'expert'; sim.setDeep(st.deep);
    const s = sim.state, d = sim.deep!;
    s.x = L.x; s.z = L.z; s.y = w.bareGround(L.x, L.z) + 1.2; s.yaw = L.yaw; s.pitch = 0; s.roll = 0; s.speed = pace === 'burst' ? 9 : 5;
    s.wvx = Math.sin(s.yaw) * s.speed; s.wvz = Math.cos(s.yaw) * s.speed; s.wvy = 0; d.on = true; d.relax = 1;
    const rows: string[] = [];
    let frameUp = 0, k = 0;
    const holds0 = d.holds;
    for (let t = 0; t < 120 / (pace === 'burst' ? 9 : 5); t += SIM.DT) {
      if (!sampler.depthAt(s.x, s.z) || -w.bareGround(s.x, s.z) < 3) break;
      const x0 = s.x, y0 = s.y, z0 = s.z, bed0 = w.bareGround(x0 + Math.sin(s.yaw) * 0.8, z0 + Math.cos(s.yaw) * 0.8);
      // the dive held while there is more than the skimming clearance and a little under it, level otherwise: a low pass
      const over = s.y - w.bareGround(s.x, s.z);
      sim.step({ ...NEUTRAL_INTENT, swim: 1, burst: pace === 'burst', pitch: over > 1.0 ? 1 : 0 });
      steps++;
      const moved = Math.hypot(s.x - x0, s.y - y0, s.z - z0), own = s.speed * SIM.DT;
      metres += Math.hypot(s.x - x0, s.z - z0);
      const up = s.y - y0, lift = up > 0 ? Math.max(0, moved - own) : 0;
      frameUp = k % 2 === 0 ? up : frameUp + up; if (t >= 0.2 && k % 2 === 1 && frameUp > worstFrame) worstFrame = frameUp; k++;
      // (the first fifth of a second of a line is the survey setting the body down, not a pass)
      if (t < 0.2) { rows.length = 0; continue; }
      if (lift > 0.05) over5++; if (lift > 0.1) over10++; if (lift > 0.2) over20++;
      if (d.groundClearM < minBed) { minBed = d.groundClearM; minBedAt = `${L.name} at x ${s.x.toFixed(1)} z ${s.z.toFixed(1)} y ${s.y.toFixed(1)} (stone ${Math.min(9, d.solidClearM).toFixed(2)}, holds ${d.holds})`; }
      if (d.solidClearM < minStone) { minStone = d.solidClearM; minStoneAt = `${L.name} at x ${s.x.toFixed(1)} z ${s.z.toFixed(1)} y ${s.y.toFixed(1)} (bed ${d.groundClearM.toFixed(2)}, holds ${d.holds})`; }
      const bed1 = w.bareGround(s.x + Math.sin(s.yaw) * 0.8, s.z + Math.cos(s.yaw) * 0.8);
      const row = `${t.toFixed(3)} x ${s.x.toFixed(2)} z ${s.z.toFixed(2)} y ${s.y.toFixed(3)} up ${up.toFixed(3)} pitch ${s.pitch.toFixed(2)} v ${s.speed.toFixed(1)} bedNose ${bed1.toFixed(2)} bedChest ${w.bareGround(s.x, s.z).toFixed(2)} bedFlukes ${w.bareGround(s.x - Math.sin(s.yaw) * 1.25, s.z - Math.cos(s.yaw) * 1.25).toFixed(2)} bodyBed ${d.groundClearM.toFixed(2)} stone ${Math.min(9, d.solidClearM).toFixed(2)}`;
      rows.push(row); if (rows.length > 90) rows.shift();
      if (lift > 0.05) {
        const ev = { lift: r2(lift), x: r2(s.x), y: r2(s.y), z: r2(s.z), speed: r2(s.speed), bedBefore: r2(bed0), bedAfter: r2(bed1), stone: r2(Math.min(9, d.solidClearM)), line: L.name, t: r2(t) };
        evs.push(ev);
        if (!worst || ev.lift > worst.ev.lift) worst = { ev, rows: rows.slice(-40) };
      }
    }
    holds += d.holds - holds0;
  }
  evs.sort((a, b) => b.lift - a.lift);
  out[pace] = { lines: lines.length, kmSwum: r2(metres / 1000), steps, stepsLiftedOver5cm: over5, over10cm: over10, over20cm: over20, largestLiftInOneStepM: evs[0]?.lift ?? 0, largestRiseInOneFrameOfTwoStepsM: r2(worstFrame), leastWaterUnderBodyM: r2(minBed), leastUnderBodyAt: minBedAt, leastToStoneM: r2(minStone), leastToStoneAt: minStoneAt, stepsNotMade: holds, worstFive: evs.slice(0, 5) };
  if (PROFILE && worst) { console.log(`# profile of the worst lift (${pace}): ${JSON.stringify(worst.ev)}`); for (const r of worst.rows) console.log(r); }
}
console.log(JSON.stringify(out, null, 1));
void DEEP_SIM;
