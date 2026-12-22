import { makeStage } from './_play';
import { allCases, runCase, row } from './_glance';
const st = await makeStage();
const assist = (process.argv[2] || 'full') as never, lim = Number(process.argv[3] || 0.12);
console.log(`# ${st.w.name} ${assist}`);
for (const c of allCases(assist)) { const r = runCase(st, c); if (r.skipped) continue; if (r.maxStepOverM > lim) console.log(`stepOver ${r.maxStepOverM.toFixed(3)} holds ${r.holds} · ${JSON.stringify(c)} · ${JSON.stringify(r.overAt)}`); }
