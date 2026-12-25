// (19, 2026-12-25) where 08's stone and the ruins are in the world this tree builds, and how far from the spawn.
// (Only in a tree that also holds 08 The Bay: a candidate or a trial merge. It imports 08's stage.)
import { bayStage } from '../bay/_stage';
/* eslint-disable @typescript-eslint/no-explicit-any */
const S: any = await bayStage();
const { WORLD }: any = await import('../../../vendor/tidewater/src/world/WorldLayout.js');
const st = WORLD.start.position;
const r1 = (v: number): number => Math.round(v * 10) / 10;
const out: any = { world: S.worldName, spawn: { x: r1(st.x), z: r1(st.z) }, starts: S.starts, sites: {} };
for (const [k, v] of Object.entries(S.sites as Record<string, any>)) out.sites[k] = { ...Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'number').map(([a, b]) => [a, r1(b as number)])), fromSpawnM: r1(Math.hypot(v.x - st.x, v.z - st.z)) };
const P = S.w.additions.placed.drownedTemple;
out.ruins = { temple: P.temple && { x: r1(P.temple.x), z: r1(P.temple.z) }, head: P.statueHead && { x: r1(P.statueHead.x), z: r1(P.statueHead.z) }, ruin: P.ruin && { x: r1(P.ruin.x), z: r1(P.ruin.z), yaw: P.ruin.yaw } };
out.route = S.route ? { length: S.route.length, start: S.route.start, legs: S.route.legs.map((l: any) => ({ name: l.name, x: r1(l.x), z: r1(l.z), depth: r1(l.depth), within: l.within, thread: !!l.thread, place: l.place })) } : null;
console.log(JSON.stringify(out, null, 1));
