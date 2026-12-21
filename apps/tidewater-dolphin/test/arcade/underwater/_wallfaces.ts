// Scratch (not collected): the two legs of the ruined wall's corner, measured in the wall's own frame:
// where each face is, how high the stone stands along it, and the bed beside it. (What the 'glance'
// routes of deep-personas.mjs are laid from.)
import { makeStage } from './_play';
const st = await makeStage();
const rec = st.w.additions.placed.drownedTemple!.models!.ruin_wall![0]!;
const yaw = rec.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw);
const n = { x: 0, y: 0, z: 0 };
const W = (mx: number, mz: number): [number, number] => [rec.x + mx * c + mz * s, rec.z - mx * s + mz * c];
const d = (mx: number, my: number, mz: number): number => { const [x, z] = W(mx, mz); return st.set.sample(x, rec.y + my, z, n); };
console.log(`# world ${st.w.name}: ruin_wall at (${rec.x}, ${rec.y.toFixed(2)}, ${rec.z}) yaw ${yaw}`);
// leg A runs along model x at model z ~ 1.0; leg B along model z at model x ~ 5.3
const col = (mx: number, mz: number): string => { let lo = 99, hi = -99; for (let my = 0; my <= 8.5; my += 0.1) if (d(mx, my, mz) < 0.1) { lo = Math.min(lo, my); hi = Math.max(hi, my); } const [x, z] = W(mx, mz); const bed = st.w.bareGround(x, z) - rec.y; return `stone ${lo === 99 ? '—' : lo.toFixed(1) + '…' + hi.toFixed(1)}  bed ${bed.toFixed(2)}  (world ${x.toFixed(2)}, ${z.toFixed(2)}; bed y ${(bed + rec.y).toFixed(2)})`; };
console.log('# leg A (along model x, at model z = 1.0): stone from/to (model height), and the bed there (model height)');
for (let mx = 0; mx <= 6.5; mx += 0.5) console.log(`  mx ${mx.toFixed(1)}: ${col(mx, 1.0)}`);
console.log('# leg B (along model z, at model x = 5.3)');
for (let mz = -5; mz <= 2; mz += 0.5) console.log(`  mz ${mz.toFixed(1)}: ${col(5.3, mz)}`);
// where exactly the faces are, at three heights: the first stone met coming in along the face's normal
for (const my of [3.0, 3.5, 4.0, 4.5, 5.0]) {
  const scan = (f: (t: number) => [number, number], t0: number, t1: number): string => { const step = t1 > t0 ? 0.02 : -0.02; for (let t = t0; step > 0 ? t <= t1 : t >= t1; t += step) { const [mx, mz] = f(t); if (d(mx, my, mz) < 0.02) return t.toFixed(2); } return '—'; };
  console.log(`# model height ${my}: leg A north face (mz, coming from -z) at mx 2,3,4: ${[2, 3, 4].map((mx) => scan((t) => [mx, t], -1.5, 2)).join(', ')} · south face (from +z): ${[2, 3, 4].map((mx) => scan((t) => [mx, t], 3.5, 0)).join(', ')}`);
  console.log(`#                   leg B west face (mx, coming from -x) at mz -3,-2,-1: ${[-3, -2, -1].map((mz) => scan((t) => [t, mz], 2.5, 6.5)).join(', ')} · east face (from +x): ${[-3, -2, -1].map((mz) => scan((t) => [t, mz], 8, 4.5)).join(', ')}`);
}
// the water round the corner: how far the nearest other stone is from the inside of the corner (the room to turn in)
for (const [mx, mz] of [[3.5, -0.5], [3, -1.5], [2, -2], [0, -2], [-2, -2], [3.5, 3], [7.5, -1.5]] as const) { const [x, z] = W(mx, mz); let least = 99; for (let my = 3; my <= 5; my += 0.5) least = Math.min(least, d(mx, my, mz)); console.log(`# water at model (${mx}, ${mz}) = world (${x.toFixed(2)}, ${z.toFixed(2)}): nearest stone ${least.toFixed(2)} m (heights 3 to 5), bed ${(st.w.bareGround(x, z)).toFixed(2)}`); }
