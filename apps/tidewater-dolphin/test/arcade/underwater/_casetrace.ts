// Scratch (not collected): one case of the oblique sweep (_glance.ts), traced through its way out.
//   npx tsx test/arcade/underwater/_casetrace.ts <face> <dir> <angle> <speed> <hand> <assist> [every s] [from s after the press]
// e.g. A-north 1 60 fast none full 0.1
import { makeStage } from './_play';
import { runCase, wallOf, row, type Case } from './_glance';
const st = await makeStage();
const [face, dir, angle, speed, hand, assist] = process.argv.slice(2);
const every = Number(process.argv[8] || 0.1);
const wl = wallOf(st);
let last = -1, h0 = 0, b0 = 0;
const c: Case = {
  face: face as Case['face'], dir: Number(dir) as 1 | -1, angle: Number(angle), speed: speed as Case['speed'], hand: hand as Case['hand'], assist: assist as Case['assist'],
  watch: (sim, t, phase, roll) => {
    if (phase !== 'away' || t - last < every - 1e-9) return;
    last = t;
    const s = sim.state, d = sim.deep!, [mx, mz] = wl.M(s.x, s.z);
    console.log(`  t ${t.toFixed(2)} wall frame (${mx.toFixed(2)}, ${mz.toFixed(2)}) y ${s.y.toFixed(2)} over the bed ${(s.y - st.w.bareGround(s.x, s.z)).toFixed(2)} v ${s.speed.toFixed(2)} yaw ${s.yaw.toFixed(2)} pitch ${s.pitch.toFixed(2)} bank ${s.roll.toFixed(2)} order ${roll.toFixed(2)} · stone ${Math.min(9, d.solidClearM).toFixed(3)} bed ${d.groundClearM.toFixed(3)} touching ${d.touching ? 1 : 0} · steps not made +${d.holds - h0} backing +${d.backOffs - b0} began ${d.wedgeBacks} eased ${d.easedOut} backing now ${d.backing ? 1 : 0}`);
    h0 = d.holds; b0 = d.backOffs;
  },
};
const r = runCase(st, c);
console.log(`# ${st.w.name}; rule ${JSON.stringify((globalThis as unknown as { __backX?: unknown }).__backX ?? 'as built')}`);
console.log(row(r));
console.log(`escaped ${r.escaped} in ${r.escapeS.toFixed(2)} s; steps not made ${r.holds}; began to back off ${r.wedgeBacks}×; tried the other way ${r.triedOtherWay}×; still ${r.stillS.toFixed(2)} s; least water ${r.minSphereM.toFixed(3)} m, bed ${r.minBedM.toFixed(3)} m`);
