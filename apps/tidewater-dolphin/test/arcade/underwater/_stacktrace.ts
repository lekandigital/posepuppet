// (19, 2026-12-25, a diagnosis: not a check.) The bay's `stack` negative, frame by frame: where the body is, how
// fast, in the water or in the air, and how far each of its spheres is from stone, by which piece of stone.
//   npx tsx test/arcade/underwater/_stacktrace.ts [fast|slow] [every] [fromT] [toT]
// (Only in a tree that also holds 08 The Bay: a candidate or a trial merge. It imports 08's stage and swimmer.)
import { bayStage } from '../bay/_stage';
import { DEEP_SIM } from '../../../src/dolphin/sim';
// @ts-expect-error plain JS shared with the playtest harness
import { swimmerFor, verdict, BODIES, STARTS } from '../../../../../tools/playtest/policies/bay-personas.mjs';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const S: Any = await bayStage();
const fast = (process.argv[2] ?? 'fast') === 'fast';
const every = Number(process.argv[3] ?? 6), fromT = Number(process.argv[4] ?? 0), toT = Number(process.argv[5] ?? 1e9);
const St = S.sites.stack;
console.log(`# world ${S.worldName}; stack at x ${St.x} z ${St.z} bed ${St.bed} top ${St.top}; start ${JSON.stringify(S.starts.stack)}`);
const P = S.w.additions.placed.seaStack;
for (const id in P.models) for (const r of P.models[id]) console.log(`#   ${id} at x ${r.x.toFixed(2)} y ${r.y.toFixed(2)} z ${r.z.toFixed(2)} s ${JSON.stringify(r.s)} yaw ${r.yaw} bedThere ${S.w.terrain.heightAt(r.x, r.z).toFixed(2)}`);
console.log(`#   colliders ${JSON.stringify(P.colliders)}`);
const grids: Any[] = S.set.grids.filter((g: Any) => String(g.id).startsWith('seaStack'));
for (const g of grids) console.log(`#   grid ${g.id}: x ${g.ox.toFixed(2)}..${(g.ox + (g.nx - 1) * g.cell).toFixed(2)} y ${g.oy.toFixed(2)}..${(g.oy + (g.ny - 1) * g.cell).toFixed(2)} z ${g.oz.toFixed(2)}..${(g.oz + (g.nz - 1) * g.cell).toFixed(2)} tris ${g.tris} inside ${g.inside} of ${g.nx * g.ny * g.nz}`);

const n = { x: 0, y: 0, z: 0 };
const one = (g: Any, x: number, y: number, z: number): number => {
  const fx = (x - g.ox) / g.cell, fy = (y - g.oy) / g.cell, fz = (z - g.oz) / g.cell;
  if (fx < 0 || fy < 0 || fz < 0 || fx > g.nx - 1 || fy > g.ny - 1 || fz > g.nz - 1) return 99;
  const i = Math.min(g.nx - 2, Math.floor(fx)), j = Math.min(g.ny - 2, Math.floor(fy)), k = Math.min(g.nz - 2, Math.floor(fz));
  const tx = fx - i, ty = fy - j, tz = fz - k, a = (k * g.ny + j) * g.nx + i, s = g.nx * g.ny, D = g.d;
  const c00 = D[a] * (1 - tx) + D[a + 1] * tx, c10 = D[a + g.nx] * (1 - tx) + D[a + g.nx + 1] * tx;
  const c01 = D[a + s] * (1 - tx) + D[a + s + 1] * tx, c11 = D[a + s + g.nx] * (1 - tx) + D[a + s + g.nx + 1] * tx;
  return (c00 * (1 - ty) + c10 * ty) * (1 - tz) + (c01 * (1 - ty) + c11 * ty) * tz;
};
const world = S.world({ start: (STARTS as Any).stack });
const inner = world.onFrame;
let f = 0, lastPhase = '', worst = 99, worstAt: Any = null, firstIn: Any = null;
const B = DEEP_SIM.BODY;
world.onFrame = (cam: Any, s: Any, t: number, view: Any) => {
  inner(cam, s, t, view);
  f++;
  const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw), sp = Math.sin(s.pitch), cp = Math.cos(s.pitch);
  const fx = sy * cp, fy = -sp, fz = cy * cp, cr = Math.cos(s.roll), sr = Math.sin(s.roll);
  const ux = sy * sp * cr + cy * sr, uy = cp * cr, uz = cy * sp * cr - sy * sr;
  let least = 99, li = -1, lg = '', ln = '';
  for (let i = 0; i < B.length; i++) {
    const b = B[i]!;
    const x = s.x + fx * b[0] + ux * b[1], y = s.y + fy * b[0] + uy * b[1], z = s.z + fz * b[0] + uz * b[1];
    const d = S.set.sample(x, y, z, n) - b[2];
    if (d < least) {
      least = d; li = i; ln = `${n.x.toFixed(2)},${n.y.toFixed(2)},${n.z.toFixed(2)}`;
      let bg = '', bv = 99; for (const g of grids) { const v = one(g, x, y, z); if (v < bv) { bv = v; bg = g.id; } } lg = bg.replace('seaStack/', '');
    }
  }
  if (least < worst) { worst = least; worstAt = { t: +t.toFixed(3), x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), phase: s.phase, speed: +s.speed.toFixed(2), sphere: li, grid: lg }; }
  if (least < 0 && !firstIn) firstIn = { t: +t.toFixed(3), x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), phase: s.phase, speed: +s.speed.toFixed(2), sphere: li, grid: lg };
  const edge = s.phase !== lastPhase; lastPhase = s.phase;
  if (t >= fromT && t <= toT && (edge || f % every === 0 || least < 0.02))
    console.log(`${t.toFixed(3)} ${s.phase} x ${s.x.toFixed(2)} y ${s.y.toFixed(2)} z ${s.z.toFixed(2)} yaw ${s.yaw.toFixed(2)} pitch ${s.pitch.toFixed(2)} v ${s.speed.toFixed(2)} wv ${Math.hypot(s.wvx, s.wvy, s.wvz).toFixed(2)} vy ${(s.vy ?? s.wvy ?? 0).toFixed(2)} dStack ${Math.hypot(s.x - St.x, s.z - St.z).toFixed(2)} least ${least.toFixed(2)} sph ${li} ${lg} n ${ln}`);
};
const inner2 = S.withArrivals(swimmerFor('keys', { route: 'stack', seconds: 6, fast }));
let pinch: Any = null, refused = 0;
const r = S.playOffline({ name: 'bay-stack-keys-trace', seconds: 160, flags: 'assist=full', performer: BODIES.keys.performer, policy: (s: Any, t: number, mem: Any) => { if (s.arcade.deep) { pinch = s.arcade.deep.pinch; refused = s.arcade.deep.arcRefused ?? -1; } return inner2(s, t, mem); } }, { world });
console.log(`# pinch (steps not made, eased, backed off, set back …): ${JSON.stringify(pinch)}; flights not begun: ${refused}`);
const m = r.mem as Any;
console.log(`# ${verdict(m, 'stack', 'keys')}`);
console.log(`# minStone ${m.minStone} touches ${m.touches} pushes ${m.pushes} worstPen ${m.worstPen} leapt ${m.leapt} legs ${JSON.stringify(m.legs)}`);
console.log(`# first frame inside stone: ${JSON.stringify(firstIn)}`);
console.log(`# worst frame: ${JSON.stringify(worstAt)} least ${worst.toFixed(2)}`);
