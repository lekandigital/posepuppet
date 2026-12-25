// The sea stack and a leap (Tidewater 19, 2026-12-25): 08's stack is the one solid in the bay that stands out of the
// water in the dolphin's own depth. In candidate A a dolphin held at it at the burst's pace leapt and flew through
// its main rock (bay/swim.ts, Moanara; the same leap made on purpose did it on the original island too). air.ts holds
// the rule on made-up stone; this holds it at the real stack, in whichever world the tree builds (TW_WORLD=legacy for
// the original island), by real keys through the game's own controls.
// ONLY in a tree that also holds 08 The Bay (a candidate, a trial merge): on game/19-underwater alone there is no
// stack; it says so and checks nothing. (08's files are reached through paths held in variables, so that this
// branch's own type check does not look for files only a merged tree has.)
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ok, done } from '../_t';
import { DEEP_SIM } from '../../../src/dolphin/sim';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const HERE = dirname(fileURLToPath(import.meta.url));
const stageFile = resolve(HERE, '..', 'bay', '_stage.ts');
if (!existsSync(stageFile)) {
  ok('SKIPPED: this tree has no bay layer (game/08-bay): the sea stack is not here. The rule itself is held on made-up stone by air.ts', true);
  done();
}
const { bayStage }: Any = await import(stageFile);
const S: Any = await bayStage();
const St = S && S.sites ? S.sites.stack : null;
if (!S || !St) {
  ok('SKIPPED: this world has no sea stack (its site found no bed)', true);
  done();
}
console.log(`# world: ${S.worldName}; the stack at x ${St.x}, z ${St.z}, ${St.top.toFixed(1)} m out of the water`);
const n = { x: 0, y: 0, z: 0 };
const B = DEEP_SIM.BODY;
const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 99);
const KEYS = { seed: 1, rates: { leanX: 40, leanY: 40, crouch: 2, tall: 2, armsOut: 2.5, armsUp: 2.5, handsFwd: 2.5, yaw: 90, stepX: 0.8 } };

/** one play, measured from OUTSIDE the simulation at every frame: flights, frames in the air and in the water with a part of the body in stone */
function play(start: { x: number; y: number; z: number; yaw: number }, seconds: number, policy: (s: Any, t: number, mem: Any) => Any): { flights: number; airFrames: number; airIn: number; swimIn: number; least: number; refused: number; touches: number } {
  const world = S.world({ start });
  const inner = world.onFrame;
  const m = { flights: 0, airFrames: 0, airIn: 0, swimIn: 0, least: 99, refused: 0, touches: 0 };
  let last = 'swim';
  world.onFrame = (cam: Any, s: Any, t: number, view: Any) => {
    inner(cam, s, t, view);
    const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw), sp = Math.sin(s.pitch), cp = Math.cos(s.pitch);
    const fx = sy * cp, fy = -sp, fz = cy * cp, cr = Math.cos(s.roll), sr = Math.sin(s.roll);
    const ux = sy * sp * cr + cy * sr, uy = cp * cr, uz = cy * sp * cr - sy * sr;
    let least = 99;
    for (let i = 0; i < B.length; i++) { const b = B[i]!; const d = S.set.sample(s.x + fx * b[0] + ux * b[1], s.y + fy * b[0] + uy * b[1], s.z + fz * b[0] + uz * b[1], n) - b[2]; if (d < least) least = d; }
    if (s.phase === 'air') { m.airFrames++; if (last !== 'air') m.flights++; if (least < 0) m.airIn++; } else if (least < 0) m.swimIn++;
    last = s.phase;
    if (least < m.least) m.least = least;
  };
  const seen = (s: Any, t: number, mem: Any): Any => { const D = s.arcade.deep; if (D) { m.refused = D.arcRefused ?? 0; m.touches = D.touches ?? 0; } return policy(s, t, mem); };
  S.playOffline({ name: 'stack', seconds, flags: 'assist=full', performer: KEYS, policy: seen }, { world });
  m.least = r2(m.least);
  return m;
}

// ================================================================ the leap made on purpose, as a keyboard player makes it
{
  // set down at the surface `from` metres from the stack's middle on a bearing, heading at it, at the burst's pace, the climb (S) held
  let airIn = 0, swimIn = 0, flights = 0, refusedPlays = 0, least = 99, plays = 0;
  const rows: Record<string, string> = {};
  for (const bearing of [270, 0, 90, 180, 225]) for (const from of [12, 14, 16, 20]) {
    const a = (bearing * Math.PI) / 180;
    const sx = St.x + Math.sin(a) * from, sz = St.z + Math.cos(a) * from, yaw = Math.atan2(St.x - sx, St.z - sz);
    let placed = false;
    const p = play({ x: sx, y: -0.9, z: sz, yaw }, 8, (_s, t) => {
      if (!placed) { placed = true; (globalThis as Any).__deepTestPlace({ x: sx, y: -0.9, z: sz, yaw, pitch: 0, speed: 8.99 }); }
      const k = ['Space', 'ShiftLeft'];
      if (t < 2.5) k.push('KeyS');
      return { tag: 'leap at the stack', keys: k, noBody: true, done: t > 6 };
    });
    plays++; airIn += p.airIn; swimIn += p.swimIn; flights += p.flights; if (p.refused > 0) refusedPlays++; least = Math.min(least, p.least);
    rows[`${bearing}° ${from} m`] = `${p.flights} flight(s), ${p.refused} not begun, least ${p.least}`;
  }
  ok(`the climb held at the burst's pace toward the stack from 12, 14, 16 and 20 m on five bearings (${plays} plays): no frame of any flight, and no frame in the water, has a part of the body in the stone`, airIn === 0 && swimIn === 0 && least > 0, { framesInTheAirInStone: airIn, framesInTheWaterInStone: swimIn, leastWaterOrAirToStoneM: least, flightsMade: flights, playsWithALeapNotBegun: refusedPlays });
  ok('…some of those leaps were not begun (their arc was the stack\'s), and some were made (their arc cleared it): the rule refuses the one and not the other', refusedPlays >= 3 && flights >= 3, rows);
}

// ================================================================ held at it with nobody asking for a leap (08's negative, looked at until it is over)
for (const fast of [false, true]) {
  // from 45 m to the west-north-west, straight at the stack's middle at the surface, held for six seconds, and three more
  const sx = St.x - 42, sz = St.z + 16, yaw0 = Math.atan2(St.x - sx, St.z - sz);
  const p = play({ x: sx, y: -1.4, z: sz, yaw: yaw0 }, 40, (s, t, mem) => {
    const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
    const dist = Math.hypot(St.x - s.x, St.z - s.z);
    if (mem.t0 === undefined && dist < 10) mem.t0 = t;
    if (mem.t0 !== undefined && t - mem.t0 > 9) return { tag: 'done', done: true, keys: [], noBody: true };
    const turn = wrap(Math.atan2(St.x - s.x, St.z - s.z) - s.yaw) * (s.steer ?? 1);
    const k: string[] = [];
    if (Math.abs(turn) > 0.02) k.push(turn > 0 ? 'KeyD' : 'KeyA');
    // (the climb key is never pressed: whatever leap there is, nobody asked for it. The dive key only where the nose has come up at the surface)
    if (s.y > -1.0 && s.pitch < 0.05) k.push('KeyW');
    if (s.speed < (fast ? 99 : 5.4)) k.push('Space');
    if (fast) k.push('ShiftLeft');
    return { tag: 'straight at the stack', keys: k, noBody: true };
  });
  ok(`KEYBOARD held straight at the stack at the surface${fast ? ', at the burst\'s pace' : ''}, nine seconds from ten metres out: it is met, it does not leap (nobody asked), and no part of the body is in the stone at any frame`, p.touches >= 1 && p.flights === 0 && p.airIn === 0 && p.swimIn === 0 && p.least > 0.02, p);
}
done();
