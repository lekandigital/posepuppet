// The headland round the lighthouse as numbers (Tidewater 08): heights and slopes on a grid, for laying the flower bed.
import { bayWorld } from './_world';
const w = await bayWorld('');
const T = w.terrain;
const lh = (w.additions.placed.headland!.models as Record<string, { x: number; y: number; z: number; yaw?: number }[]>).lighthouse![0]!;
console.log('lighthouse', lh.x, lh.y.toFixed(1), lh.z, 'yaw', (((lh.yaw ?? 0) * 180) / Math.PI).toFixed(0));
console.log('height (m) on a 4 m grid, x 190..262 (cols), z 100..172 (rows); * = slope under 0.78');
let hdr = '     '; for (let x = 190; x <= 262; x += 4) hdr += String(x).padStart(6); console.log(hdr);
for (let z = 100; z <= 172; z += 4) {
  let row = String(z).padStart(4) + ' ';
  for (let x = 190; x <= 262; x += 4) {
    const h = T.heightAt(x, z), e = 0.8;
    const s = Math.hypot((T.heightAt(x + e, z) - T.heightAt(x - e, z)) / (2 * e), (T.heightAt(x, z + e) - T.heightAt(x, z - e)) / (2 * e));
    row += (h.toFixed(0) + (s < 0.78 ? '*' : ' ')).padStart(6);
  }
  console.log(row);
}
