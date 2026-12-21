// Scratch (not collected): the two legs of the ruined wall's corner in ELEVATION (looking at each face):
// where there is stone on the leg's own line, and where there is none (an opening). A plan slice at
// one height says nothing about an arch.   # stone on the line   . water   ~ under the bed
import { makeStage } from './_play';
import { wallOf, WALL } from './_glance';
const st = await makeStage();
const wl = wallOf(st), n = { x: 0, y: 0, z: 0 };
const stone = (mx: number, my: number, mz: number): boolean => { const [x, z] = wl.W(mx, mz); return st.set.sample(x, wl.y + my, z, n) < 0.1; };
const under = (mx: number, my: number, mz: number): boolean => { const [x, z] = wl.W(mx, mz); return wl.y + my < st.w.bareGround(x, z); };
console.log(`# world ${st.w.name}; the wall's base is at y ${wl.y.toFixed(2)}`);
console.log('# leg A, looking at it from the north (model x left to right, 0 … 7; model height up)');
for (let my = 8; my >= 0.5; my -= 0.25) {
  let row = '';
  for (let mx = 0; mx <= 7.001; mx += 0.125) { let any = false; for (let mz = WALL.A.z - 0.2; mz <= WALL.A.z + 0.21; mz += 0.1) any = any || stone(mx, my, mz); row += under(mx, my, WALL.A.z - 0.6) && under(mx, my, WALL.A.z + 0.6) ? '~' : any ? '#' : '.'; }
  console.log(`${my.toFixed(2).padStart(5)} (y ${(wl.y + my).toFixed(2)})  ${row}`);
}
console.log('                   0       1       2       3       4       5       6       7');
console.log('# leg B, looking at it from the west (model z left to right, -5 … 2; model height up)');
for (let my = 8; my >= 0.5; my -= 0.25) {
  let row = '';
  for (let mz = -5; mz <= 2.001; mz += 0.125) { let any = false; for (let mx = WALL.B.x - 0.2; mx <= WALL.B.x + 0.21; mx += 0.1) any = any || stone(mx, my, mz); row += under(WALL.B.x - 0.6, my, mz) && under(WALL.B.x + 0.6, my, mz) ? '~' : any ? '#' : '.'; }
  console.log(`${my.toFixed(2).padStart(5)} (y ${(wl.y + my).toFixed(2)})  ${row}`);
}
console.log('                   -5      -4      -3      -2      -1      0       1       2');
