import { makeStage } from './_play';
const st = await makeStage();
const rec = st.w.additions.placed.drownedTemple!.models!.statue_head![0]!;
for (const dz of [0.4, 1.0, 1.6]) { const x = rec.x - 5.5, z = rec.z + dz, bed = st.w.bareGround(x, z); console.log(`start (${x.toFixed(1)}, ${z.toFixed(1)}): bed ${bed.toFixed(2)}; the h 1.8 start is at y ${(rec.y + 1.8).toFixed(2)}: the reference point ${(rec.y + 1.8 - bed).toFixed(2)} m over the bed (the chest reaches 0.42 m below it, and 0.10 m of water is kept)`); }
