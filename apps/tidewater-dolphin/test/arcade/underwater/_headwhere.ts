import { makeStage } from './_play';
const st = await makeStage();
const r = st.w.additions.placed.drownedTemple!.models!.statue_head![0]! as unknown as Record<string, number>;
console.log(st.w.name, JSON.stringify({ x: r.x, y: r.y, z: r.z, yaw: r.yaw, pitch: r.pitch, roll: r.roll, s: r.s }), 'bed', st.w.bareGround(r.x!, r.z!).toFixed(2));
