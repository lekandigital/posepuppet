import { box, setOf, rig, bodyClear } from './_shapes';
const flat = (y: number) => () => y;
const corner = setOf([{ src: [box(-4, -16, 20, 4, -10, 20.5), box(3.5, -16, 14, 4, -10, 20.5)] }], flat(-16));
const b = rig({ depth: 16, set: corner, assist: 'expert', at: [1.5, -13, 12], yaw: 0.5 });
const d = b.run(8, () => ({ swim: 1 }), 0.25);
for (const r of d.rows) console.log(`t ${r.t.toFixed(2)} x ${r.x.toFixed(2)} y ${r.y.toFixed(2)} z ${r.z.toFixed(2)} yaw ${r.yaw.toFixed(2)} pitch ${r.pitch.toFixed(2)} moved ${r.moved.toFixed(2)}`);
console.log('min', d.minStone, bodyClear(b.sim, corner), b.sim.deep!.touches, b.sim.deep!.pushes, JSON.stringify(b.sim.deep!.last));
