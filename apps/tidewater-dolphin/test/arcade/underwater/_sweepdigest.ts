// Scratch (not collected): the oblique sweep's digest for the three assists, and every case that held, backed off or turned sharply.
import { makeStage } from './_play';
import { allCases, runCase, digest, row } from './_glance';
const st = await makeStage();
console.log(`# ${st.w.name}`);
for (const assist of ['full', 'standard', 'expert'] as const) {
  const rs = allCases(assist).map((c) => runCase(st, c));
  const D = digest(rs) as Record<string, unknown>;
  console.log(`${assist}: ${JSON.stringify(D)}`);
  for (const r of rs) if (!r.skipped && (r.backOuts > 0 || r.maxYawStepDeg > 4 || r.maxStepOverM > 0.1 || r.wedgeBacks > 1 || r.holds > 60)) console.log(`   · holds ${r.holds} episodes ${r.wedgeBacks} backOuts ${r.backOuts} yawStep ${r.maxYawStepDeg.toFixed(1)}° over ${r.maxStepOverM.toFixed(3)} still ${r.stillS.toFixed(2)} · ${row(r).slice(0, 150)}`);
}
