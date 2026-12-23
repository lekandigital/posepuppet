// Oblique meetings with the ruined wall, measured on every simulation step (Tidewater 19, 2026-12-21).
// Not a test file itself (glance.ts asserts on what this returns); run alone it prints the whole sweep:
//   npx tsx test/arcade/underwater/_glance.ts [assist] [filter] [all]
//
// The ruined wall (ruin_wall, "cathedral ruins") is, at swimming height, a CORNER of thin wall: two legs
// about five metres long and a quarter of a metre thick, standing three to four metres over the bed, with
// separate piers round them (measured: _wallmodel.ts, _wallfaces.ts). In the wall's own frame:
//   leg A  along model x from 1.5 to 5.75 at model z 0.94   (faces: north −z, south +z)
//   leg B  along model z from −3.5 to 1.0 at model x 5.15   (faces: west −x, east +x)
// They meet at model (5.3, 1.0). North of A and west of B is the INSIDE of the corner.
//
// A case: a face, a direction of travel along it, an angle of incidence off the face's normal (0 is
// head-on, 90 along it), a speed, and what the hand does once stone is met:
//   hold   the heading is held where it was (the player keeps aiming through the wall)
//   steer  the turn is held hard INTO the wall
//   none   no turn at all (what Full Assist then does by itself)
// for PRESS_S seconds; then the player turns away for open water. Everything is the simulation's own
// step() driven by intents, in the real bay built by _world.ts: nothing here knows how the collision works.
import { makeStage, type Stage } from './_play';
import { SwimSim, SIM, DEEP_SIM, NEUTRAL_INTENT, type AssistMode, type SwimIntent } from '../../../src/dolphin/sim';

export const WALL = {
  // the two legs, in the wall's own frame (metres)
  A: { z: 0.94, x0: 1.5, x1: 5.75 },
  B: { x: 5.15, z0: -3.5, z1: 1.0 },
  half: 0.13, // half the wall's thickness
};
export type Face = 'A-north' | 'A-south' | 'B-west' | 'B-east';
export interface Case { face: Face; dir: 1 | -1; angle: number; speed: 'slow' | 'cruise' | 'fast'; hand: 'hold' | 'steer' | 'none'; assist: AssistMode; at?: number; pressS?: number; /** called after every step (a trace: _casetrace.ts) */ watch?: (sim: SwimSim, t: number, phase: string, roll: number) => void }
export interface Result {
  c: Case; label: string;
  /** the approach that was open to this case (m of clear water behind the contact point); a case with none is not run */
  approachM: number; skipped: string | null;
  met: boolean; metAtS: number; speedBefore: number; speedAfter: number; incidenceDeg: number | null; intoMs: number; alongMs: number;
  /** which stone was met first: the leg aimed at (within half a metre of its face), or something else */
  metTheLeg: boolean; metAt: { x: number; y: number; z: number; n: number[] } | null;
  /** least water between the simulation's own body spheres and stone, and between the body's CENTRE LINE and stone
   *  (measured here against the stone itself, every step) */
  minSphereM: number; minAxisM: number; minBedM: number; worstPenM: number;
  /** where the centre line was nearest stone: metres along the body from its reference point (+ toward the nose), and when */
  axisAt: { k: number; t: number; x: number; y: number; z: number } | null;
  /** when the body was nearest the bed, and what the simulation had done by then */
  bedAt: Record<string, unknown> | null;
  /** metres the body rose on steps when it was touching stone (a wall that lifts the body shows here; a rising bed does not) */
  liftM: number;
  slidM: number; netAlongM: number; pressSpeedMean: number; pressSpeedEnd: number;
  riseM: number; sinkM: number; maxUpMs: number; maxStepM: number; maxStepOverM: number; maxYawStepDeg: number;
  /** the most a step carried the body beyond its speed with only the bed lifting it (no stone touching or pushing) */
  maxBedLiftM: number;
  /** the step that carried the body furthest beyond its speed: when, and what was pushing */
  overAt?: Record<string, unknown>;
  holds: number; backOuts: number; easedOut: number; pushes: number; touches: number; turnsRefused: number; turnsInPlace: number; wedgeBacks: number;
  /** times the hand, held up while turning away, went round the other way instead */
  triedOtherWay: number;
  escaped: boolean; escapeS: number; endStoneM: number; endTouching: boolean; awayM: number; stillS: number;
  /** how the reference point came to be on the far side of the leg it met, within the leg's own length: 'over' its top, or 'through' it */
  crossed: false | 'over' | 'through' | 'door'; crossedAt: { x: number; y: number; z: number; topY: number } | null;
  /** the pose it ended in, in full (to look at a body that did not get away) */
  end: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number } | null;
  path: { t: number; x: number; y: number; z: number; yaw: number; pitch: number; speed: number; stone: number; phase: string }[];
}
const AWAY_LIMIT_S = 10;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);

export function wallOf(st: Stage): { x: number; y: number; z: number; yaw: number; W(mx: number, mz: number): [number, number]; V(mx: number, mz: number): [number, number]; M(x: number, z: number): [number, number] } {
  const rec = st.w.additions.placed.drownedTemple!.models!.ruin_wall![0]!;
  const yaw = rec.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw);
  return {
    x: rec.x, y: rec.y, z: rec.z, yaw,
    W: (mx, mz) => [rec.x + mx * c + mz * s, rec.z - mx * s + mz * c],
    V: (mx, mz) => [mx * c + mz * s, -mx * s + mz * c],
    M: (x, z) => [(x - rec.x) * c - (z - rec.z) * s, (x - rec.x) * s + (z - rec.z) * c],
  };
}

/** the face's geometry in the wall's frame: a point on it at fraction `at` along the leg, its outward normal, and the direction of travel */
function faceOf(f: Face, dir: 1 | -1, at: number): { p: [number, number]; n: [number, number]; t: [number, number] } {
  if (f === 'A-north' || f === 'A-south') {
    const sgn = f === 'A-north' ? -1 : 1;
    return { p: [WALL.A.x0 + (WALL.A.x1 - WALL.A.x0) * at, WALL.A.z + sgn * WALL.half], n: [0, sgn], t: [dir, 0] };
  }
  const sgn = f === 'B-west' ? -1 : 1;
  return { p: [WALL.B.x + sgn * WALL.half, WALL.B.z0 + (WALL.B.z1 - WALL.B.z0) * at], n: [sgn, 0], t: [0, dir] };
}

export function runCase(st: Stage, c: Case): Result {
  const wl = wallOf(st), n3 = { x: 0, y: 0, z: 0 };
  const PRESS_S = c.pressS ?? 3.0;
  // where along the leg the line is aimed: so that the slide has the leg ahead of it (a third of the way along, in the direction of travel)
  const at = c.at ?? (c.dir > 0 ? 0.3 : 0.7);
  const F = faceOf(c.face, c.dir, at);
  const [px, pz] = wl.W(F.p[0], F.p[1]);
  const [nx, nz] = wl.V(F.n[0], F.n[1]);
  const [tx, tz] = wl.V(F.t[0], F.t[1]);
  const a = (c.angle * Math.PI) / 180;
  const dx = -nx * Math.cos(a) + tx * Math.sin(a), dz = -nz * Math.cos(a) + tz * Math.sin(a);
  const yawIn = Math.atan2(dx, dz);
  // the depth: two metres over the bed at the foot of the face (the wall stands three to four over it)
  const bedAt = st.w.bareGround(px + nx * 0.8, pz + nz * 0.8);
  const y0 = bedAt + 2.0;
  // the approach: as much clear water as there is behind the contact point along the line, up to 12 m. Clear means a
  // body's width of water to any stone and a metre and a quarter over the bed (the corner stands among piers and
  // under a rising bed: a line laid through either would be a test of something else). The last metre before the
  // face is the face's own.
  let L = 0;
  for (let b = 1.6; b <= 12.01; b += 0.2) {
    const x = px + nx * 0.4 - dx * b, z = pz + nz * 0.4 - dz * b;
    // (the volumes know distances out to their band, 0.75 m: 0.7 is "nothing within a body's width")
    if (b * Math.cos(a) > 1.0 && st.set.sample(x, y0, z, n3) < 0.7) break;
    if (y0 - st.w.bareGround(x, z) < 1.25) break;
    L = b;
  }
  L -= 1.8; // (the body is 1.6 m long behind its reference point: the whole of it starts in clear water)
  const R: Result = {
    c, label: `${c.face} ${c.dir > 0 ? '→' : '←'} ${String(c.angle).padStart(2)}° ${c.speed.padEnd(6)} ${c.hand.padEnd(5)} ${c.assist}`,
    approachM: L, skipped: null,
    met: false, metAtS: -1, speedBefore: 0, speedAfter: 0, incidenceDeg: null, intoMs: 0, alongMs: 0, metTheLeg: false, metAt: null,
    minSphereM: Infinity, minAxisM: Infinity, minBedM: Infinity, worstPenM: 0, axisAt: null, bedAt: null, liftM: 0,
    slidM: 0, netAlongM: 0, pressSpeedMean: 0, pressSpeedEnd: 0, riseM: 0, sinkM: 0, maxUpMs: 0, maxStepM: 0, maxStepOverM: 0, maxBedLiftM: 0, maxYawStepDeg: 0,
    holds: 0, backOuts: 0, easedOut: 0, pushes: 0, touches: 0, turnsRefused: 0, turnsInPlace: 0, wedgeBacks: 0, triedOtherWay: 0, escaped: false, escapeS: -1, endStoneM: 0, endTouching: false, awayM: 0, stillS: 0,
    crossed: false, crossedAt: null, end: null, path: [],
  };
  if (L < 3.0) { R.skipped = `no clear approach (${L.toFixed(1)} m of open water behind the contact point on this line)`; return R; }
  const sampler = { inWater: () => true, shoreDistance: () => 500, depthAt: (x: number, z: number) => Math.max(0, -st.w.bareGround(x, z)), containmentBand: 12, terrainHeight: st.w.bareGround };
  const sim = new SwimSim(sampler as never);
  sim.assist = c.assist; sim.setVerb(true); sim.verb!.float = c.assist !== 'expert';
  sim.setDeep(st.deep);
  const s = sim.state, v0 = c.speed === 'slow' ? 2.4 : c.speed === 'cruise' ? 5 : 9;
  s.x = px + nx * 0.4 - dx * L; s.z = pz + nz * 0.4 - dz * L; s.y = y0; s.yaw = yawIn; s.pitch = 0; s.roll = 0; s.speed = v0;
  s.wvx = dx * v0; s.wvz = dz * v0; s.wvy = 0;
  const deep = sim.deep!; deep.on = true; deep.relax = 1;
  const base: Partial<SwimIntent> = c.speed === 'slow' ? { swim: 0.3 } : c.speed === 'cruise' ? { swim: 1 } : { swim: 1, burst: true };
  let probeT = 0, probe: [number, number] = [0, 0], awaySide = 0, lastSide = 0, turnUntil = 0;
  let t = 0, phase: 'in' | 'press' | 'away' | 'clear' = 'in', pressT = 0, awayT = 0, yMet = 0, pressN = 0, pressSum = 0, mx0 = 0, mz0 = 0, lastTouch: [number, number, number] | null = null;
  // which side of the leg the reference point is on (to say whether it ever came out on the far side of the leg it met)
  const sideOf = (): number => { const [mx, mz] = wl.M(s.x, s.z); return c.face.startsWith('A') ? Math.sign(mz - WALL.A.z) : Math.sign(mx - WALL.B.x); };
  const side0 = sideOf();
  const within = (): boolean => { const [mx, mz] = wl.M(s.x, s.z); return c.face.startsWith('A') ? mx > WALL.A.x0 + 0.2 && mx < WALL.A.x1 - 0.2 : mz > WALL.B.z0 + 0.2 && mz < WALL.B.z1 - 0.2; };
  const limit = 6 + L / Math.max(1.5, v0) + PRESS_S + AWAY_LIMIT_S;
  while (t < limit && phase !== 'clear') {
    const xb = s.x, yb = s.y, zb = s.z, yawb = s.yaw, vb = s.speed, wvx = s.wvx, wvy = s.wvy, wvz = s.wvz;
    let roll = 0;
    if (phase === 'in') roll = clamp(4 * wrap(yawIn - s.yaw), -1, 1);
    else if (phase === 'press') {
      if (c.hand === 'hold') roll = clamp(4 * wrap(yawIn - s.yaw), -1, 1);
      else if (c.hand === 'steer') { const side = Math.cos(s.yaw) * nx - Math.sin(s.yaw) * nz; roll = side >= 0 ? -1 : 1; } // (the turn that brings the nose round INTO the stone)
    } else {
      // away: for open water on the side it came from, onward along the face: the turn a person makes, the short
      // way round. Held up (a quarter of a metre or less made in a second), a person tries the other way round, and
      // then the first again: so does this hand (the dolphin has no reverse; a turn is the only way out of a nook).
      // (open water on the side it is ON: a body that went through the doorway while pressed is on the far side now)
      const far = sideOf() !== 0 && sideOf() !== side0 ? -1 : 1;
      const yawOut = Math.atan2(nx * far + tx * 0.6, nz * far + tz * 0.6);
      const e = wrap(yawOut - s.yaw);
      // Held up for a second (a quarter of a metre or less made), wherever it is pointing: the turn is held one way
      // for three seconds (half a turn takes two), then the heading is tried again; held up again, the other way.
      if (turnUntil > 0 && t >= turnUntil) { turnUntil = 0; awaySide = 0; probeT = t; probe = [s.x, s.z]; }
      if (turnUntil === 0 && t - probeT >= 1) {
        if (Math.hypot(s.x - probe[0], s.z - probe[1]) < 0.25) { lastSide = lastSide === 0 ? (-Math.sign(e) || 1) : -lastSide; awaySide = lastSide; turnUntil = t + 3; R.triedOtherWay++; }
        probeT = t; probe = [s.x, s.z];
      }
      roll = awaySide !== 0 ? awaySide : clamp(3 * e, -1, 1);
    }
    const touchesB = deep.touches, wasTouching = deep.touching, pushesB = deep.pushes;
    sim.step({ ...NEUTRAL_INTENT, ...base, roll, ...(phase === 'away' ? { swim: 1, burst: false } : {}) });
    t += SIM.DT;
    if (c.watch) c.watch(sim, t, phase, roll);
    // ---- measured against the stone itself
    const stone = deep.solidClearM;
    if (stone < R.minSphereM) R.minSphereM = stone;
    if (deep.groundClearM < R.minBedM) { R.minBedM = deep.groundClearM; R.bedAt = { t: +t.toFixed(3), phase, holds: deep.holds, eased: deep.easedOut, backOuts: deep.backOuts, bedPushes: deep.bedPushes, pushes: deep.pushes, pitchDeg: +((s.pitch * 180) / Math.PI).toFixed(1), y: +s.y.toFixed(3), bedUnder: +(s.y - st.w.bareGround(s.x, s.z)).toFixed(3), stone: +deep.solidClearM.toFixed(3) }; }
    const fx = Math.sin(s.yaw) * Math.cos(s.pitch), fy = -Math.sin(s.pitch), fz = Math.cos(s.yaw) * Math.cos(s.pitch);
    for (let k = -1.6; k <= 1.151; k += 0.055) { const d = st.set.sample(s.x + fx * k, s.y + fy * k, s.z + fz * k, n3); if (d < R.minAxisM) { R.minAxisM = d; R.axisAt = { k: +k.toFixed(2), t: +(t).toFixed(2), x: +(s.x + fx * k).toFixed(2), y: +(s.y + fy * k).toFixed(2), z: +(s.z + fz * k).toFixed(2) }; } }
    const step = Math.hypot(s.x - xb, s.y - yb, s.z - zb);
    if (step > R.maxStepM) R.maxStepM = step;
    // how much further the body went this step than its own speed carries it (a teleport shows here; a slide does not)
    const over = step - Math.max(vb, s.speed, Math.hypot(wvx, wvy, wvz)) * SIM.DT;
    // (told apart: a step on which stone was pushing or touching, and a step on which only the bed lifted the body.
    // The bed is a height under each part of the body and straight up is the way out of sand: where it has an upright
    // step, Tidewater's own reef, a body crossing it fast is lifted the step's height at once. That is the seabed as it
    // has been since 2026-12-20, not the ruins' collision, and is reported on its own line.)
    const stoneStep = deep.touching || wasTouching || deep.pushes > pushesB || deep.solidClearM < 0.2;
    if (!stoneStep) { if (over > R.maxBedLiftM) R.maxBedLiftM = over; }
    else if (over > R.maxStepOverM) { R.maxStepOverM = over; R.overAt = { t: +t.toFixed(3), phase, lifted: +(s.y - yb).toFixed(3), moved: +step.toFixed(3), stone: +Math.min(9, deep.solidClearM).toFixed(3), bed: +deep.groundClearM.toFixed(3), touching: deep.touching, pushes: deep.pushes, bedPushes: deep.bedPushes, pitchDeg: +((s.pitch * 180) / Math.PI).toFixed(0), x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2) }; }
    const dyaw = Math.abs(wrap(s.yaw - yawb)) * 180 / Math.PI;
    if (dyaw > R.maxYawStepDeg) R.maxYawStepDeg = dyaw;
    if (deep.touching) lastTouch = [s.x, s.y, s.z];
    if (!R.met && deep.touches > touchesB) {
      R.met = true; R.metAtS = t; R.speedBefore = Math.hypot(wvx, wvy, wvz); yMet = yb;
      const L2 = deep.last, vn = wvx * L2.nx + wvy * L2.ny + wvz * L2.nz;
      R.intoMs = -vn; R.alongMs = Math.sqrt(Math.max(0, R.speedBefore * R.speedBefore - vn * vn));
      R.incidenceDeg = R.speedBefore > 0.2 ? (Math.acos(clamp(Math.abs(vn) / R.speedBefore, 0, 1)) * 180) / Math.PI : null;
      R.metAt = { x: +L2.x.toFixed(2), y: +L2.y.toFixed(2), z: +L2.z.toFixed(2), n: [+L2.nx.toFixed(2), +L2.ny.toFixed(2), +L2.nz.toFixed(2)] };
      // was it the leg aimed at? (the touching part within 0.6 m of the leg's own line, inside its length)
      const [tmx, tmz] = wl.M(L2.x, L2.z);
      R.metTheLeg = c.face.startsWith('A') ? Math.abs(tmz - WALL.A.z) < 0.75 && tmx > WALL.A.x0 - 0.6 && tmx < WALL.A.x1 + 0.6 : Math.abs(tmx - WALL.B.x) < 0.75 && tmz > WALL.B.z0 - 0.6 && tmz < WALL.B.z1 + 0.6;
      phase = 'press'; [mx0, mz0] = wl.M(s.x, s.z);
    }
    if (R.met) {
      if (s.y - yMet > R.riseM) R.riseM = s.y - yMet;
      if (yMet - s.y > R.sinkM) R.sinkM = yMet - s.y;
      if (deep.touching || wasTouching) { const up = (s.y - yb) / SIM.DT; if (up > R.maxUpMs) R.maxUpMs = up; if (s.y > yb) R.liftM += s.y - yb; }
    }
    if (phase === 'press') {
      pressT += SIM.DT; R.slidM += step; pressN++; pressSum += step / SIM.DT;
      if (Math.abs(t - R.metAtS - 0.25) < SIM.DT / 2) R.speedAfter = step / SIM.DT;
      if (pressT >= PRESS_S) {
        const [mx, mz] = wl.M(s.x, s.z);
        R.netAlongM = (mx - mx0) * F.t[0] + (mz - mz0) * F.t[1];
        R.pressSpeedMean = pressSum / pressN; R.pressSpeedEnd = step / SIM.DT;
        phase = 'away'; probeT = t; probe = [s.x, s.z];
      }
    } else if (phase === 'away') {
      awayT += SIM.DT;
      if (step / SIM.DT < 0.15) R.stillS += SIM.DT;
      const from = lastTouch ? Math.hypot(s.x - lastTouch[0], s.y - lastTouch[1], s.z - lastTouch[2]) : 99;
      // (away: not touching, nothing within 0.3 m of any part of the body, three metres from the last touch. The volumes
      // know distances out to 0.75 m, so the body's water to stone reads 0.35 m at most inside a structure's own box)
      if (!deep.touching && stone >= 0.3 && from >= 3) { R.escaped = true; R.escapeS = awayT; R.awayM = from; phase = 'clear'; }
      else if (awayT > AWAY_LIMIT_S) { R.awayM = from; break; }
    }
    // on the far side of the leg while still within the leg's own length: over its top (water), or through it (never)
    if (R.met && !R.crossed && sideOf() !== side0 && sideOf() !== 0 && within()) {
      const [mx, mz] = wl.M(s.x, s.z);
      const [lx, lz] = c.face.startsWith('A') ? wl.W(mx, WALL.A.z) : wl.W(WALL.B.x, mz);
      let top = -Infinity;
      for (let my = 0; my <= 9; my += 0.05) if (st.set.sample(lx, wl.y + my, lz, n3) < 0.1) top = wl.y + my;
      // (leg A has a doorway, model x 3.06 to 4.31, from the bed to model height 3.4: through THAT is through water)
      R.crossed = s.y - 0.45 > top ? 'over' : c.face.startsWith('A') && mx > 3.0 && mx < 4.4 && s.y - wl.y < 3.5 ? 'door' : 'through';
      R.crossedAt = { x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), topY: +top.toFixed(2) };
    }
    if (R.path.length === 0 || t - R.path[R.path.length - 1]!.t >= 0.1 - 1e-9) R.path.push({ t: +t.toFixed(2), x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), yaw: +s.yaw.toFixed(2), pitch: +s.pitch.toFixed(2), speed: +s.speed.toFixed(2), stone: +Math.min(9, stone).toFixed(2), phase });
  }
  R.worstPenM = deep.worstPenM; R.holds = deep.holds; R.backOuts = deep.backOuts; R.easedOut = deep.easedOut; R.pushes = deep.pushes; R.touches = deep.touches;
  { const dd = deep as unknown as Record<string, number>; R.turnsRefused = dd.turnsRefused ?? 0; R.turnsInPlace = dd.turnsInPlace ?? 0; R.wedgeBacks = dd.wedgeBacks ?? 0; } // (absent on a simulation of before 2026-12-21)
  R.endStoneM = Math.min(9, deep.solidClearM); R.endTouching = deep.touching;
  R.end = { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, roll: s.roll };
  return R;
}

export const ANGLES = [20, 30, 45, 60, 70] as const;
export function allCases(assist: AssistMode): Case[] {
  const out: Case[] = [];
  for (const face of ['A-north', 'A-south', 'B-west', 'B-east'] as const) for (const dir of [1, -1] as const) for (const angle of ANGLES) for (const speed of ['slow', 'cruise', 'fast'] as const) for (const hand of ['hold', 'steer', 'none'] as const) out.push({ face, dir, angle, speed, hand, assist });
  return out;
}
const f2 = (v: number, d = 2): string => (Number.isFinite(v) ? v.toFixed(d) : '—');
export function row(r: Result): string {
  if (r.skipped) return `${r.label}: not run: ${r.skipped}`;
  if (!r.met) return `${r.label}: NEVER MET THE STONE (least water to it ${f2(r.minSphereM)} m; approach ${f2(r.approachM, 1)} m)`;
  return `${r.label}: ${r.metTheLeg ? '' : 'MET OTHER STONE FIRST · '}met ${f2(r.speedBefore, 1)} m/s at ${f2(r.incidenceDeg ?? NaN, 0)}° (into ${f2(r.intoMs, 1)}, along ${f2(r.alongMs, 1)}) → ${f2(r.speedAfter, 1)} m/s · slid ${f2(r.slidM, 1)} m (net ${f2(r.netAlongM, 1)}), mean ${f2(r.pressSpeedMean, 1)} end ${f2(r.pressSpeedEnd, 1)} m/s · stone ${f2(r.minSphereM)} axis ${f2(r.minAxisM)}${r.minAxisM < 0.2 && r.axisAt ? ` (at ${r.axisAt.k} m along, t ${r.axisAt.t})` : ''} bed ${f2(r.minBedM)} pen ${f2(r.worstPenM, 3)} · rise ${f2(r.riseM)} (lifted ${f2(r.liftM)} while touching) sink ${f2(r.sinkM)} up ${f2(r.maxUpMs, 1)} m/s · step ${f2(r.maxStepM, 3)} (+${f2(r.maxStepOverM, 3)}) yaw ${f2(r.maxYawStepDeg, 1)}° · holds ${r.holds} back ${r.backOuts} eased ${r.easedOut} backed out along its path ${r.wedgeBacks}× · ${r.escaped ? `away in ${f2(r.escapeS, 1)} s${r.triedOtherWay ? ` (turned the other way ${r.triedOtherWay}×)` : ''}` : `NOT AWAY (stone ${f2(r.endStoneM)}, ${r.endTouching ? 'touching' : 'not touching'}, ${f2(r.awayM, 1)} m off)`}${r.crossed ? ` · ${r.crossed === 'over' ? 'went over the top' : r.crossed === 'door' ? 'went through the doorway' : 'THROUGH THE LEG'} at y ${r.crossedAt!.y} (top ${r.crossedAt!.topY})` : ''}${r.stillS > 0.5 ? ` · still ${f2(r.stillS, 1)} s` : ''}`;
}
/** the figures of a set of results, for a summary line */
export function digest(rs: Result[]): Record<string, unknown> {
  const run = rs.filter((r) => !r.skipped), met = run.filter((r) => r.met);
  const mx = (f: (r: Result) => number): number => met.reduce((m, r) => Math.max(m, f(r)), -Infinity), mn = (f: (r: Result) => number): number => met.reduce((m, r) => Math.min(m, f(r)), Infinity);
  return {
    cases: rs.length, notRun: rs.length - run.length, met: met.length, metTheLeg: met.filter((r) => r.metTheLeg).length,
    leastSphereM: +mn((r) => r.minSphereM).toFixed(3), leastAxisM: +mn((r) => r.minAxisM).toFixed(3), leastBedM: +mn((r) => r.minBedM).toFixed(3), worstPenM: +mx((r) => r.worstPenM).toFixed(3),
    through: met.filter((r) => r.crossed === 'through').length, throughTheDoorway: met.filter((r) => r.crossed === 'door').length, over: met.filter((r) => r.crossed === 'over').length,
    notAway: met.filter((r) => !r.escaped).length, turnedTheOtherWay: met.filter((r) => r.triedOtherWay > 0).length, slowestAwayS: +mx((r) => (r.escaped ? r.escapeS : -1)).toFixed(2),
    mostRiseM: +mx((r) => r.riseM).toFixed(2), mostLiftM: +mx((r) => r.liftM).toFixed(2), fastestUpMs: +mx((r) => r.maxUpMs).toFixed(2), largestStepOverM: +mx((r) => r.maxStepOverM).toFixed(3), largestBedLiftM: +mx((r) => r.maxBedLiftM).toFixed(3), largestYawStepDeg: +mx((r) => r.maxYawStepDeg).toFixed(2),
    holds: met.reduce((n, r) => n + r.holds, 0), backOuts: met.reduce((n, r) => n + r.backOuts, 0), timesBackedOutAlongThePath: met.reduce((n, r) => n + r.wedgeBacks, 0), casesThatDid: met.filter((r) => r.wedgeBacks > 0).length, mostStillS: +mx((r) => r.stillS).toFixed(2),
  };
}

if (process.argv[1] && process.argv[1].endsWith('_glance.ts')) {
  const st = await makeStage();
  const assist = (process.argv[2] ?? 'full') as AssistMode, filter = process.argv[3] && process.argv[3] !== '-' ? new RegExp(process.argv[3]) : null, all = process.argv[4] === 'all';
  const wl = wallOf(st);
  console.log(`# world ${st.w.name}: the ruined wall at (${wl.x}, ${wl.z}) yaw ${wl.yaw}; assist ${assist}; body skin ${DEEP_SIM.SKIN} m`);
  const t0 = Date.now();
  const rs: Result[] = [];
  for (const c of allCases(assist)) { const r = runCase(st, c); if (filter && !filter.test(r.label)) continue; rs.push(r); if (all) console.log(row(r)); }
  // anything that is not as it should be, in full
  const odd = rs.filter((r) => !r.skipped && (!r.met || !r.metTheLeg || !r.escaped || r.crossed || r.minSphereM < 0.03 || r.minAxisM < 0.2 || r.maxStepOverM > 0.02 || r.liftM > 0.6 || r.holds > 0 || r.backOuts > 0 || r.stillS > 0.5));
  if (!all) for (const r of odd) console.log(row(r));
  console.log(`# ${rs.length} cases (${odd.length} listed as odd) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  console.log(`# ${JSON.stringify(digest(rs))}`);
  const skipped = rs.filter((r) => r.skipped);
  console.log(`# not run (no clear approach): ${[...new Set(skipped.map((r) => `${r.c.face} ${r.c.dir > 0 ? '→' : '←'} ${r.c.angle}°`))].join(', ') || 'none'}`);
}
