// Scratch (not collected): candidate run-in lines to the ruined wall, in the wall's own frame: the bed under each and the
// water round a body swum along it 2 m over the bed (the least over a body's width, 0.5 m either side).
//   npx tsx test/arcade/underwater/_lines.ts 'fromX,fromZ,aimX,aimZ' …
import { makeStage } from './_play';
import { wallOf } from './_glance';
const st = await makeStage(); const wl = wallOf(st); const n = { x: 0, y: 0, z: 0 };
console.log(`# ${st.w.name}`);
for (const arg of process.argv.slice(2)) {
  const [fx, fz, ax, az] = arg.split(',').map(Number) as [number, number, number, number];
  const L = Math.hypot(ax - fx, az - fz), d = [(ax - fx) / L, (az - fz) / L];
  let row = '', worst = 9, bedMin = 9, bedMax = -99;
  for (let k = L; k >= 0.6; k -= 0.5) {
    const mx = ax - d[0]! * k, mz = az - d[1]! * k; const [x, z] = wl.W(mx, mz); const bed = st.w.bareGround(x, z); const y = bed + 2.0;
    let least = 9; for (const o of [-0.5, 0, 0.5]) { const [x2, z2] = wl.W(mx - d[1]! * o, mz + d[0]! * o); least = Math.min(least, st.set.sample(x2, y, z2, n)); }
    if (k > 1.2) worst = Math.min(worst, least); bedMin = Math.min(bedMin, bed); bedMax = Math.max(bedMax, bed);
    row += least < 0.3 ? '#' : least < 0.7 ? '+' : '.';
  }
  const [wx, wz] = wl.W(fx, fz);
  console.log(`${arg.padEnd(22)} ${L.toFixed(1)} m, heading in the wall's frame ${(Math.atan2(d[0]!, d[1]!) * 180 / Math.PI).toFixed(0)}°, off B's normal ${(Math.atan2(Math.abs(d[1]!), Math.abs(d[0]!)) * 180 / Math.PI).toFixed(0)}°, off A's ${(Math.atan2(Math.abs(d[0]!), Math.abs(d[1]!)) * 180 / Math.PI).toFixed(0)}°; from world (${wx.toFixed(1)}, ${wz.toFixed(1)}); bed ${bedMax.toFixed(1)} … ${bedMin.toFixed(1)}; least water before the last metre ${worst >= 0.7 ? 'clear' : worst.toFixed(2)}  ${row}`);
}
