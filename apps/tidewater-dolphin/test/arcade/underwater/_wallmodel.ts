// Scratch (not collected): the ruined wall in ITS OWN frame (model x right, model z down the page), so that its
// faces can be written once and laid in any world from the wall's placement record (x, z, yaw).
//   world x = X + mx·cos(yaw) + mz·sin(yaw);  world z = Z − mx·sin(yaw) + mz·cos(yaw)
//   npx tsx test/arcade/underwater/_wallmodel.ts [model heights, comma separated] [cell m]
import { makeStage } from './_play';
const st = await makeStage();
const rec = st.w.additions.placed.drownedTemple!.models!.ruin_wall![0]!;
const yaw = rec.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw);
const heights = (process.argv[2] ?? '3.5,5.5').split(',').map(Number), cell = Number(process.argv[3] ?? 0.25);
const n = { x: 0, y: 0, z: 0 };
console.log(`# world ${st.w.name}: ruin_wall at (${rec.x}, ${rec.y.toFixed(2)}, ${rec.z}) yaw ${yaw}; bed at its centre ${st.w.bareGround(rec.x, rec.z).toFixed(2)}`);
console.log('#   # inside stone   = at a surface (within 0.13 m)   + within 0.4 m   . water   ~ below the bed');
for (const my of heights) {
  const y = rec.y + my;
  console.log(`\n# ---- model height ${my} m (world y ${y.toFixed(2)}; ${(y - st.w.bareGround(rec.x, rec.z)).toFixed(2)} m over the bed at its centre)`);
  let head = '        ';
  for (let mx = -6.5; mx <= 6.5 + 1e-9; mx += cell) head += Math.abs(mx - Math.round(mx)) < 1e-6 ? String(Math.abs(Math.round(mx)) % 10) : ' ';
  console.log(head + '   (model x, -6 … 6)');
  for (let mz = -9.5; mz <= 9.5 + 1e-9; mz += cell) {
    let row = '';
    for (let mx = -6.5; mx <= 6.5 + 1e-9; mx += cell) {
      const x = rec.x + mx * c + mz * s, z = rec.z - mx * s + mz * c;
      const d = st.set.sample(x, y, z, n);
      row += y < st.w.bareGround(x, z) ? '~' : d < 0 ? '#' : d < 0.13 ? '=' : d < 0.4 ? '+' : '.';
    }
    console.log(`${mz.toFixed(2).padStart(6)}  ${row}`);
  }
}
