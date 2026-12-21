// Scratch (not collected): the bed and the tallest stone along a transit (world x,z pairs), for laying a route's way in.
//   npx tsx test/arcade/underwater/_transit.ts 'x,z' 'x,z' …
import { makeStage } from './_play';
const st = await makeStage(); const n = { x: 0, y: 0, z: 0 };
const pts = process.argv.slice(2).map((a) => a.split(',').map(Number) as [number, number]);
console.log(`# ${st.w.name}`);
for (let i = 1; i < pts.length; i++) {
  const [x0, z0] = pts[i - 1]!, [x1, z1] = pts[i]!, L = Math.hypot(x1 - x0, z1 - z0);
  let bedHi = -99, bedLo = 99, stoneTop = -99;
  for (let k = 0; k <= L; k += 0.5) {
    const x = x0 + ((x1 - x0) * k) / L, z = z0 + ((z1 - z0) * k) / L, bed = st.w.bareGround(x, z);
    bedHi = Math.max(bedHi, bed); bedLo = Math.min(bedLo, bed);
    for (const o of [-1, 0, 1]) { const xx = x + ((z1 - z0) / L) * o, zz = z - ((x1 - x0) / L) * o; for (let y = bed; y < -3; y += 0.25) if (st.set.sample(xx, y, zz, n) < 0.3) stoneTop = Math.max(stoneTop, y); }
  }
  console.log(`(${x0}, ${z0}) → (${x1}, ${z1}): ${L.toFixed(0)} m; bed ${bedHi.toFixed(1)} … ${bedLo.toFixed(1)}; tallest stone within a metre of the line: ${stoneTop === -99 ? 'none' : 'y ' + stoneTop.toFixed(1)}`);
}
