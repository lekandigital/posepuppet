import { box, setOf, rig } from './_shapes';
const roof = setOf([{ src: [box(-4, -12, 16, 4, -11, 24)] }], () => -16);
const e = rig({ depth: 16, set: roof, at: [0, -6, 17] });
for (let k = 0; k < 16; k++) { e.run(0.2, () => ({ swim: 1, pitch: 1 })); const s = e.sim.state, d = e.sim.deep!; console.log(`t ${(0.2 * (k + 1)).toFixed(1)} y ${s.y.toFixed(2)} z ${s.z.toFixed(2)} pitch ${s.pitch.toFixed(2)} touching ${d.touching} n(${d.last.nx.toFixed(2)},${d.last.ny.toFixed(2)},${d.last.nz.toFixed(2)}) sph ${d.last.sphere} clear ${d.solidClearM.toFixed(3)}`); }
