// (19, 2026-12-25, a diagnosis: not a check.) A leap made at the sea stack on purpose, in whichever world the tree
// builds (TW_WORLD=legacy for the original island): the dolphin is set down at the surface a few metres from the
// stack's main rock, heading at it at the burst's pace, and the climb key (S) is held, as a keyboard player leaps.
// Says how many frames of the flight any part of the body was inside stone, and how deep.
//   npx tsx test/arcade/underwater/_stackleap.ts [metres from the stack's middle] [bearing deg] [keys: S|none]
// (Only in a tree that also holds 08 The Bay: a candidate or a trial merge. It imports 08's stage.)
import { bayStage } from '../bay/_stage';
import { DEEP_SIM } from '../../../src/dolphin/sim';
// @ts-expect-error plain JS shared with the playtest harness
import { BODIES } from '../../../../../tools/playtest/policies/bay-personas.mjs';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const S: Any = await bayStage();
const from = Number(process.argv[2] ?? 14), bearing = Number(process.argv[3] ?? 270) * Math.PI / 180, climb = (process.argv[4] ?? 'S') === 'S';
const St = S.sites.stack;
const n = { x: 0, y: 0, z: 0 };
const B = DEEP_SIM.BODY;
// the start: `from` metres from the stack's middle on the bearing (270: due west of it), heading at its middle
const sx = St.x + Math.sin(bearing) * from, sz = St.z + Math.cos(bearing) * from;
const yaw = Math.atan2(St.x - sx, St.z - sz);
const world = S.world({ start: { x: sx, y: -0.9, z: sz, yaw } });
const inner = world.onFrame;
let airFrames = 0, airIn = 0, swimIn = 0, worst = 99, worstAt: Any = null, flights = 0, last = 'swim', frames = 0;
world.onFrame = (cam: Any, s: Any, t: number, view: Any) => {
  inner(cam, s, t, view);
  frames++;
  const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw), sp = Math.sin(s.pitch), cp = Math.cos(s.pitch);
  const fx = sy * cp, fy = -sp, fz = cy * cp, cr = Math.cos(s.roll), sr = Math.sin(s.roll);
  const ux = sy * sp * cr + cy * sr, uy = cp * cr, uz = cy * sp * cr - sy * sr;
  let least = 99;
  for (let i = 0; i < B.length; i++) { const b = B[i]!; const d = S.set.sample(s.x + fx * b[0] + ux * b[1], s.y + fy * b[0] + uy * b[1], s.z + fz * b[0] + uz * b[1], n) - b[2]; if (d < least) least = d; }
  if (s.phase === 'air') { airFrames++; if (last !== 'air') flights++; if (least < 0) airIn++; } else if (least < 0) swimIn++;
  last = s.phase;
  if (least < worst) { worst = least; worstAt = { t: +t.toFixed(2), phase: s.phase, x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), fromMiddle: +Math.hypot(s.x - St.x, s.z - St.z).toFixed(2) }; }
};
let placed = false;
const policy = (s: Any, t: number): Any => {
  if (!placed) { placed = true; (globalThis as Any).__deepTestPlace({ x: sx, y: -0.9, z: sz, yaw, pitch: 0, speed: 8.99 }); }
  const k = ['Space', 'ShiftLeft'];
  if (climb && t < 2.5) k.push('KeyS');
  return { tag: 'leap at the stack', keys: k, noBody: true, done: t > 6 };
};
const r = S.playOffline({ name: 'stack-leap', seconds: 8, flags: 'assist=full', performer: BODIES.keys.performer, policy }, { world });
console.log(JSON.stringify({ world: S.worldName, stack: { x: St.x, z: St.z, top: +St.top.toFixed(1) }, start: { x: +sx.toFixed(1), z: +sz.toFixed(1), metresFromMiddle: from }, climbKeyHeld: climb, frames, flights, airFrames, airFramesWithBodyInStone: airIn, swimFramesWithBodyInStone: swimIn, leastWaterToStoneM: +worst.toFixed(2), worstAt, digest: r.digest }));
