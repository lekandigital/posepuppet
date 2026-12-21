// Scratch (not collected by test/arcade.ts): what the ruined wall IS in this world, for laying an oblique
// route against it. Prints its placement record, its model's size, and plan slices of the solid volume
// (the same signed distances the dolphin's body is tested against) at several heights over the bed.
//   npx tsx test/arcade/underwater/_wallmap.ts [half-width m] [cell m] [heights, comma separated] [centre x,z]
import { makeStage } from './_play';

const st = await makeStage();
const P = st.w.additions.placed.drownedTemple!;
const half = Number(process.argv[2] ?? 12), cell = Number(process.argv[3] ?? 0.25);
const heights = (process.argv[4] ?? '1.5,3,4.5').split(',').map(Number);
console.log(`# world: ${st.w.name}`);
console.log(`# ruins block: ${JSON.stringify(st.ruins)}`);
for (const id in P.models ?? {}) {
  const M = st.w.models.get(id);
  if (!M) continue; // (the plants: not solid, never loaded here)
  for (const r of P.models![id]!) console.log(`# ${id}: x ${r.x.toFixed(2)} y ${r.y.toFixed(2)} z ${r.z.toFixed(2)} yaw ${(r.yaw ?? 0).toFixed(3)} pitch ${(r.pitch ?? 0).toFixed(2)} s ${JSON.stringify(r.s)} · model min ${M.bounds.min.map((v) => v.toFixed(2))} max ${M.bounds.max.map((v) => v.toFixed(2))} · bed ${st.w.bareGround(r.x, r.z).toFixed(2)}`);
}
const R = P.ruin;
if (!R) { console.log('# no ruined wall in this world'); process.exit(0); }
const [cx, cz] = process.argv[5] ? process.argv[5].split(',').map(Number) as [number, number] : [R.x, R.z];
const n = { x: 0, y: 0, z: 0 };
const bed0 = st.w.bareGround(R.x, R.z);
console.log(`# the ruined wall at (${R.x.toFixed(2)}, ${R.z.toFixed(2)}), bed there ${bed0.toFixed(2)} m; plan slices ${2 * half} m square about (${cx}, ${cz}), ${cell} m a cell; north (−z) is up, east (+x) right`);
console.log('#   # inside stone (d < 0)   = at a stone surface (within 0.13 m)   + within 0.4 m   . open water   ~ below the bed');
for (const h of heights) {
  const y = bed0 + h;
  console.log(`\n# ---- ${h} m over the bed at the wall (y ${y.toFixed(2)})`);
  for (let z = cz - half; z <= cz + half + 1e-9; z += cell) {
    let row = '';
    for (let x = cx - half; x <= cx + half + 1e-9; x += cell) {
      const d = st.set.sample(x, y, z, n);
      row += y < st.w.bareGround(x, z) ? '~' : d < 0 ? '#' : d < 0.13 ? '=' : d < 0.4 ? '+' : '.';
    }
    console.log(`${row}  z ${z.toFixed(2)}`);
  }
  console.log(`x ${(cx - half).toFixed(1)} … ${(cx + half).toFixed(1)}`);
}
