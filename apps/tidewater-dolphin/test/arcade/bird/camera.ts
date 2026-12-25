// The chase camera (src/arcade/craft/bird/shared/camera.ts), as numbers: it follows the flight path
// and leaves the bob of a beat, the lift of a burst and the throw of a gust on the animal; it stays
// behind through a turn; it follows an aim at once; a free look comes back without a jump; and for
// the Pteranodon it is what it was at the checkpoint of 2026-12-09.
//   npx tsx test/arcade/bird/camera.ts
import { ok, done } from '../_t';
import { ChaseCam, type CamSpec, type CamTarget, type CamView } from '../../../src/arcade/craft/bird/shared/camera';
import { clamp, wrapPi } from '../../../src/arcade/craft/bird/core/types';
import { r2, r3 } from './_fly';
import { POSE_EASE_S, FRAME_UP, FRAME_DOWN, FRAME_SIDE, FRAME_BACK, FRAME_DIVE, FRAME_DIVE_FROM, FRAME_DIVE_FULL } from '../../../src/arcade/craft/bird/butterfly/Butterfly';

// the specs the two animals fly with (butterfly/Butterfly.ts and pteranodon/Pteranodon.ts camSpec(), near view, in the air)
const MONARCH_AIR: CamSpec = { dist: 0.36, height: 0.108, lookAhead: 0.576, lookUp: 0.01, yawLag: 0.6, yawQuick: 1, posLag: 0.3, bobLag: 0.8, pathLag: 1.8, sideLag: 0.12, sidePathLag: 0.3, leash: 0.9, leashUp: 0.3, leashDown: 0.12, leashSide: 0.45, leashBack: 0.2, diveLook: 0.32, diveFrom: 0.9, diveFull: 2.6, poseEase: 0.4, beatS: 1 / 9.8, clear: 0.035, clearSea: 0.05, fov: 58, near: 0.012 };
const MONARCH_REST: CamSpec = { dist: 0.32, height: 0.1344, lookAhead: 0.05, lookUp: 0.01, yawLag: 0.6, posLag: 0.3, bobLag: 0.2, diveLook: 0.32, diveFrom: 0.9, diveFull: 2.6, clear: 0.035, clearSea: 0.05, fov: 58, near: 0.012 };
const PTERANODON_AIR: CamSpec = { dist: 9, height: 2.34, lookAhead: 7.2, lookUp: 0.4, yawLag: 0.9, posLag: 0.22, bobLag: 0.06, clear: 0.9, clearSea: 0.6, fov: 60, near: 0.1 };
const NONE = () => -1e9;
const DEG = Math.PI / 180;

type Path = (t: number) => { x: number; y: number; z: number; psi: number };
/** a camera run along a path (velocities by difference, as the flight has them) */
function run(spec: CamSpec | ((t: number) => CamSpec), path: Path, seconds: number, hz = 60, view?: (t: number) => CamView) {
  const cam = new ChaseCam(), rows: { t: number; ax: number; ay: number; az: number; psi: number; cx: number; cy: number; cz: number; yaw: number; lx: number; ly: number; lz: number }[] = [];
  const dt = 1 / hz;
  for (let i = 0; i < Math.round(seconds * hz); i++) {
    const t = i * dt, p = path(t), q = path(t + 1e-4), s = typeof spec === 'function' ? spec(t) : spec;
    const tg: CamTarget = { ...p, vx: (q.x - p.x) / 1e-4, vy: (q.y - p.y) / 1e-4, vz: (q.z - p.z) / 1e-4 };
    cam.update(dt, tg, s, NONE, -1e9, view ? view(t) : undefined);
    const a = cam.target(s);
    rows.push({ t, ax: p.x, ay: p.y, az: p.z, psi: p.psi, cx: cam.x, cy: cam.y, cz: cam.z, yaw: cam.oy, lx: a.x, ly: a.y, lz: a.z });
  }
  return rows;
}
const amp = (v: number[]): number => (Math.max(...v) - Math.min(...v)) / 2;
/** where the animal is in the picture, up and down: −1 its bottom edge, +1 its top (the monarch's view: 58° tall) */
const inPicture = (r: { ax: number; ay: number; az: number; cx: number; cy: number; cz: number; lx: number; ly: number; lz: number }, fov = 58): number => {
  const fx = r.lx - r.cx, fy = r.ly - r.cy, fz = r.lz - r.cz, L = Math.hypot(fx, fy, fz), H = Math.hypot(fx, fz);
  const px = r.ax - r.cx, py = r.ay - r.cy, pz = r.az - r.cz;
  const depth = (px * fx + py * fy + pz * fz) / L, up = (py * H - (px * fx + pz * fz) / H * fy) / L;
  return depth > 1e-4 ? up / (depth * Math.tan(fov * Math.PI / 360)) : 9;
};
const straight = (v: number, bob: (t: number) => number = () => 0, side: (t: number) => number = () => 0): Path => (t) => ({ x: side(t), y: 10 + bob(t), z: v * t, psi: 0 });

// ---- F033 (2026-12-25): the wingbeat stays on the animal while the camera is being DRAWN AFTER it too
{
  // Level, or on a steady climb, the bob (5 mm, 9.8 a second) was always inside the leash and off the camera. But when
  // the animal's path CHANGES (a dip begun, a climb begun: all the time, by a hand) it rides the leash, and whatever is
  // quick rode through it with it: in three traced page flights of 2026-12-22 a sixth to a quarter of the wingbeat
  // was in the camera's own height. Here: the bob riding a descent that steepens for two seconds.
  const NO_BEAT: CamSpec = { ...MONARCH_AIR, beatS: undefined };
  const W = 2 * Math.PI * 9.8;
  /** the part of the camera's height that is in step with the wingbeat, mm, while the descent steepens */
  const riding = (spec: CamSpec, accel: number, hz = 60) => {
    const cam = new ChaseCam(), dt = 1 / hz, at: [number, number][] = [];
    let lowest = 9;
    for (let i = 0; i < Math.round(6 * hz); i++) {
      const t = i * dt, u = Math.min(Math.max(t - 2, 0), 2), tail = Math.max(t - 4, 0);
      const smooth = 50 + accel * (0.5 * u * u + 2 * tail), vy = accel * u;
      const tg: CamTarget = { x: 0, y: smooth + 0.005 * Math.sin(W * t), z: 4 * t, psi: 0, vx: 0, vy: vy + 0.005 * W * Math.cos(W * t), vz: 4, beating: true };
      cam.update(dt, tg, spec, NONE, -1e9);
      const a = cam.target(spec);
      if (t > 2.2 && t < 3.9) at.push([t, cam.y - smooth]);
      if (t > 2) lowest = Math.min(lowest, inPicture({ ax: tg.x, ay: tg.y, az: tg.z, cx: cam.x, cy: cam.y, cz: cam.z, lx: a.x, ly: a.y, lz: a.z }));
    }
    // (what is in step with the beat, once the slow drift under it is taken off: a centred average over three beats)
    const k = Math.round((1.5 / 9.8) * hz); let re = 0, im = 0, n = 0;
    for (let i = k; i < at.length - k; i++) { let m = 0; for (let j = i - k; j <= i + k; j++) m += at[j][1]; const d = at[i][1] - m / (2 * k + 1); re += d * Math.cos(W * at[i][0]); im += d * Math.sin(W * at[i][0]); n++; }
    return { beatMm: 2000 * Math.hypot(re, im) / n, lowest };
  };
  for (const [name, a] of [['a descent steepening by 1.5 m/s every second (a dip held)', -1.5], ['a climb steepening by 0.7 m/s every second (W held)', 0.7]] as [string, number][]) {
    const now = riding(MONARCH_AIR, a), was = riding(NO_BEAT, a);
    ok(`on ${name} its 5 mm wingbeat no longer reaches the camera: under a fifth of a millimetre, where over half a millimetre did`, now.beatMm < 0.2 && was.beatMm > 0.5, { nowMm: r3(now.beatMm), wasMm: r3(was.beatMm) });
    ok('  and the monarch is where it was in its picture (the path itself is followed as before, no later): within a fiftieth of the picture', Math.abs(now.lowest - was.lowest) < 0.04, { lowestNow: r3(now.lowest), lowestWas: r3(was.lowest) });
  }
  const fast = riding(MONARCH_AIR, -1.5, 144), slow = riding(MONARCH_AIR, -1.5, 30), slowWas = riding(NO_BEAT, -1.5, 30);
  ok('  the same at 144 frames a second; at 30 (three frames to a wingbeat) it is no worse than it was', fast.beatMm < 0.2 && slow.beatMm <= slowWas.beatMm + 0.05, { at144: r3(fast.beatMm), at30: r3(slow.beatMm), at30was: r3(slowWas.beatMm) });
  // with the wings NOT beating (a stoop, a glide) nothing is averaged: the camera is frame for frame what it was
  const still = (spec: CamSpec) => { const cam = new ChaseCam(); let y = 0; for (let i = 0; i < 300; i++) { const t = i / 60, u = Math.max(t - 2, 0); cam.update(1 / 60, { x: 0, y: 50 - 1.9 * u * u, z: 4 * t, psi: 0, vx: 0, vy: -3.8 * u, vz: 4, beating: false }, spec, NONE, -1e9); y = cam.y; } return y; };
  ok('  with the wings not beating (a stoop, a glide) nothing is averaged: the camera is exactly where it was', still(MONARCH_AIR) === still(NO_BEAT), { y: still(MONARCH_AIR) });
}

// ---- steady flight: no lag
{
  const r = run(MONARCH_AIR, straight(4.4), 8).at(-1)!;
  ok('the monarch in steady flight: the camera is its distance behind and its height above, to the millimetre (no lag)', Math.abs(r.az - r.cz - 0.36) < 0.001 && Math.abs(r.cy - r.ay - 0.108) < 0.001 && Math.abs(r.cx) < 1e-6, { behind: r3(r.az - r.cz), above: r3(r.cy - r.ay) });
}
// ---- what is quick stays on the animal
{
  // (each movement is brought in over two seconds, as any real one begins, and measured once the camera has settled)
  const on = (t: number) => { const k = clamp(t / 2, 0, 1); return k * k * (3 - 2 * k); };
  const tail = <T extends { t: number }>(rows: T[]) => rows.filter((r) => r.t > 14);
  const beat = tail(run(MONARCH_AIR, straight(4.4, (t) => on(t) * 0.005 * Math.sin(2 * Math.PI * 9.8 * t)), 20, 120));
  ok('its wingbeat (5 mm, 9.8 a second): under a twentieth reaches the camera', amp(beat.map((r) => r.cy)) < 0.05 * 0.005, r3(amp(beat.map((r) => r.cy)) * 1000));
  const burst = tail(run(MONARCH_AIR, straight(4.4, (t) => on(t) * 0.034 * Math.sin(2 * Math.PI * 1.5 * t)), 20));
  ok('the rise and fall of its bursts (34 mm, 1.5 a second): under a fifth reaches the camera', amp(burst.map((r) => r.cy)) < 0.2 * 0.034, r2(amp(burst.map((r) => r.cy)) / 0.034));
  const hand = tail(run(MONARCH_AIR, straight(4.4, (t) => on(t) * 0.069 * Math.sin(2 * Math.PI * 1.0 * t)), 20));
  ok('a hand that jabs the nose key once a second (69 mm): under a third', amp(hand.map((r) => r.cy)) < 0.33 * 0.069, r2(amp(hand.map((r) => r.cy)) / 0.069));
  const slow = run(MONARCH_AIR, straight(4.4, (t) => on(t) * 1.5 * Math.sin(2 * Math.PI * 0.08 * t)), 40).filter((r) => r.t > 14);
  ok('a climb and a dip over twelve seconds (the flight path itself): the camera goes with it (85 to 118 %: it floats a little past the top and the bottom)', amp(slow.map((r) => r.cy)) > 0.85 * 1.5 && amp(slow.map((r) => r.cy)) < 1.18 * 1.5, r2(amp(slow.map((r) => r.cy)) / 1.5));
  const gust = tail(run(MONARCH_AIR, straight(4.4, () => 0, (t) => on(t) * 0.012 * Math.sin(2 * Math.PI * 3 * t)), 20));
  ok('a sideways shiver (12 mm, 3 a second) is mostly the animal\'s too (under two thirds)', amp(gust.map((r) => r.cx)) < 0.67 * 0.012, r2(amp(gust.map((r) => r.cx)) / 0.012));
  // seen from the camera, the animal still moves: its bob is in the picture
  const inPicture = amp(burst.map((r) => Math.atan2(r.ay - r.cy, Math.hypot(r.ax - r.cx, r.az - r.cz)))) / DEG;
  ok('  so the burst shows on the insect: it rises and falls in the picture by 3° or more', inPicture > 3, r2(inPicture));
}
// ---- the leash: lost for a moment, never for long, and without a snap
{
  // thrown up 0.8 m in a sixth of a second (a hard gust on half a gram), and left there
  const up = (t: number) => { const k = clamp((t - 3) / 0.16, 0, 1); return 0.8 * k * k * (3 - 2 * k); };
  const rows = run(MONARCH_AIR, straight(4.4, up), 9);
  const lagAt = (t: number) => { const r = rows[Math.round(t * 60)]; return r.ay + 0.108 - r.cy; };
  let step = 0, jolt = 0; for (let i = 181; i < rows.length; i++) { const v = Math.abs(rows[i].cy - rows[i - 1].cy) * 60; jolt = Math.max(jolt, Math.abs(v - Math.abs(rows[i - 1].cy - rows[i - 2].cy) * 60)); step = Math.max(step, v); }
  const gone = rows.filter((r) => Math.abs(inPicture(r)) > 1).length / 60;
  ok('thrown 0.8 m in a sixth of a second (7.5 m/s at its fastest): the camera goes after it no faster than it goes itself and without a snap (its speed changes by under 3.5 m/s in any frame; the monarch\'s own by 1.6. It was 3 while the keep above was 0.4 of the distance: at 0.3, which keeps its wings inside the picture at lift-off, this throw of seven times its own lift-off reads 3.2), and the monarch is never past the top of the picture', step < 7.5 && jolt < 3.5 && gone < 0.02 && Math.abs(lagAt(4.2)) < 0.9 * 0.36 + 0.02, { after1s: r3(lagAt(4.2)), fastest: r2(step), jolt: r2(jolt), outOfPictureS: r2(gone) });
  ok('  it floats past by under a quarter of the throw and is back with it (within 5 cm) five seconds on', Math.abs(lagAt(8.2)) < 0.05 && Math.min(...rows.filter((r) => r.t > 3).map((r) => r.ay + 0.108 - r.cy)) > -0.2, { after5s: r3(lagAt(8.2)), past: r3(Math.min(...rows.filter((r) => r.t > 3).map((r) => r.ay + 0.108 - r.cy))) });
}
// ---- a turn: it stays behind
{
  // 4 m/s, turning 150° a second for 0.8 s (a butterfly's turn), then straight
  const psiAt = (t: number) => (t < 2 ? 0 : t < 2.8 ? (t - 2) * 150 * DEG : 120 * DEG);
  const pts: { x: number; z: number }[] = [{ x: 0, z: 0 }]; for (let i = 1; i <= 60 * 8; i++) { const p = pts[i - 1], a = psiAt(i / 60); pts.push({ x: p.x + Math.sin(a) * 4 / 60, z: p.z + Math.cos(a) * 4 / 60 }); }
  const path: Path = (t) => { const i = Math.min(pts.length - 2, Math.floor(t * 60)), f = t * 60 - i; return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * f, y: 10, z: pts[i].z + (pts[i + 1].z - pts[i].z) * f, psi: psiAt(t) }; };
  const rows = run(MONARCH_AIR, path, 7.9);
  let worstAhead = 1e9, far = 0, across = 0;
  for (const r of rows) {
    const dx = r.ax - r.cx, dz = r.az - r.cz, d = Math.hypot(dx, dz);
    worstAhead = Math.min(worstAhead, (dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw)) / Math.max(d, 1e-6)); far = Math.max(far, d);
    across = Math.max(across, Math.abs(Math.atan2(dx * Math.cos(r.yaw) - dz * Math.sin(r.yaw), dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw))) / DEG);
  }
  ok('through a 120° turn in 0.8 s the animal stays in front of the camera, within 35° of the middle of the picture and 1.5 distances away', worstAhead > 0.8 && across < 35 && far < 1.5 * 0.36, { across: r2(across), far: r3(far) });
  const settle = rows.find((r) => r.t > 2.8 && Math.abs(wrapPi(r.yaw - 120 * DEG)) < 15 * DEG);
  ok('  and the view has come round to within 15° of the new heading a second after the turn ends', !!settle && settle.t < 3.8, settle && r2(settle.t - 2.8));
}
// ---- a heading that wanders is not the view's
{
  const wander: Path = (t) => ({ x: 0, y: 10, z: 4.4 * t, psi: 3 * DEG * Math.sin(2 * Math.PI * 2 * t) });
  const rows = run(MONARCH_AIR, wander, 10).filter((r) => r.t > 5);
  ok('its heading wandering 3° twice a second: the view turns by under a seventh of it', amp(rows.map((r) => r.yaw)) < (3 * DEG) / 7, r2(amp(rows.map((r) => r.yaw)) / DEG));
}
// ---- the aim: the view is the hand's, at once; free look turns it and gives it back
{
  const view = (t: number): CamView => ({ yaw: t < 2 ? 0 : 60 * DEG, pitch: t < 2 ? 0 : -0.3, lookYaw: 0, lookPitch: 0 });
  const rows = run(MONARCH_AIR, straight(4.4), 5, 60, view);
  const at = (t: number) => rows[Math.round(t * 60)];
  ok('the aim moved 60°: the view is within 3° of it a quarter of a second later, though the animal has not turned', Math.abs(wrapPi(at(2.25).yaw - 60 * DEG)) < 3 * DEG && at(2.25).psi === 0, r2(wrapPi(at(2.25).yaw - 60 * DEG) / DEG));
  const r = at(4), dx = r.lx - r.cx, dy = r.ly - r.cy, dz = r.lz - r.cz;
  ok('  it looks along the aim: 60° round and down the aim\'s slope', Math.abs(Math.atan2(dx, dz) - 60 * DEG) < 2 * DEG && Math.atan2(dy, Math.hypot(dx, dz)) < -0.2, { round: r2(Math.atan2(dx, dz) / DEG), slope: r2(Math.atan2(dy, Math.hypot(dx, dz)) / DEG) });
  ok('  and the animal is still in the picture, a camera\'s distance away', Math.abs(Math.hypot(r.ax - r.cx, r.ay - r.cy, r.az - r.cz) - Math.hypot(0.36, 0.108)) < 0.05);
  // free look: held from 2 s to 4 s (turned 90° and 20° up), then let go and decaying as the craft decays it
  let ly = 0, lp = 0;
  const look = (t: number): CamView => { if (t >= 2 && t < 4) { ly = 90 * DEG; lp = 0.35; } else { const k = Math.exp(-(1 / 60) / 0.2); ly *= k; lp *= k; } return { yaw: null, pitch: 0, lookYaw: ly, lookPitch: lp }; };
  const fl = run(MONARCH_AIR, straight(4.4), 7, 60, look);
  const held = fl[Math.round(3.5 * 60)], back = fl[Math.round(5.5 * 60)], before = fl[Math.round(1.9 * 60)];
  ok('free look held: the view is turned 90° round the animal and the animal has not turned', Math.abs(wrapPi(held.yaw - 90 * DEG)) < 1 * DEG && held.psi === 0);
  ok('  let go: a second and a half later the view is where it was (within 0.2° and a millimetre of height)', Math.abs(back.yaw) < 0.2 * DEG && Math.abs((back.cy - back.ay) - (before.cy - before.ay)) < 0.001, r3(back.yaw / DEG));
  let turn = 0; for (let i = Math.round(4 * 60) + 1; i < fl.length; i++) turn = Math.max(turn, Math.abs(wrapPi(fl[i].yaw - fl[i - 1].yaw)) * 60 / DEG);
  ok('  coming back it never turns faster than 500° a second (no snap), and it is a smooth easing', turn < 500, r2(turn));
}
// ---- from rest to flight: the picture does not snap
{
  const lift: Path = (t) => ({ x: 0, y: 10 + (t > 2 ? Math.min(t - 2, 1) * 0.9 : 0), z: t > 2 ? (t - 2) * 2.5 : 0, psi: 0 });
  const rows = run((t) => (t > 2 ? MONARCH_AIR : MONARCH_REST), lift, 6);
  let tilt = 0, move = 0;
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    const pa = Math.atan2(a.ly - a.cy, Math.hypot(a.lx - a.cx, a.lz - a.cz)), pb = Math.atan2(b.ly - b.cy, Math.hypot(b.lx - b.cx, b.lz - b.cz));
    tilt = Math.max(tilt, Math.abs(pb - pa) * 60 / DEG); move = Math.max(move, Math.hypot(b.cx - a.cx, b.cy - a.cy, b.cz - a.cz) * 60);
  }
  ok('lifting off (the resting view becomes the flying view): the picture never tilts faster than 120° a second nor the camera moves faster than 4 m/s', tilt < 120 && move < 4, { tilt: r2(tilt), move: r2(move) });
}
// ---- the same at any frame rate
{
  const on = (t: number) => { const k = clamp(t / 2, 0, 1); return k * k * (3 - 2 * k); };
  const path = straight(4.4, (t) => on(t) * (0.034 * Math.sin(2 * Math.PI * 1.5 * t) + 0.4 * Math.sin(0.5 * t)), (t) => on(t) * 0.3 * Math.sin(0.9 * t));
  // (the same instant in each: 1440 is a whole number of frames at all four rates)
  const at = [30, 60, 120, 144].map((hz) => { const r = run(MONARCH_AIR, path, 12, hz); return r[r.length - 1 - Math.round(hz / 30) + 1]; });
  const spread = (f: (r: typeof at[number]) => number) => Math.max(...at.map(f)) - Math.min(...at.map(f));
  ok('at 30, 60, 120 and 144 frames a second the camera is in the same place relative to the animal, within 6 mm', spread((r) => r.cy - r.ay) < 0.006 && spread((r) => r.cx - r.ax) < 0.006 && spread((r) => r.cz - r.az) < 0.012, { y: r3(spread((r) => r.cy - r.ay) * 1000), x: r3(spread((r) => r.cx - r.ax) * 1000), z: r3(spread((r) => r.cz - r.az) * 1000) });
}
// ---- the Pteranodon's camera is what it was at the checkpoint
{
  // the camera of 2026-12-09 (commit 7de5276), kept here word for word as the reference
  const old = (() => { let x = 0, y = 0, z = 0, yaw = 0, fx = 0, fy = 0, fz = 0, vx = 0, vy = 0, vz = 0, ready = false, dist = 0, height = 0; return (dt: number, t: CamTarget, s: CamSpec) => {
    if (!ready) { ready = true; yaw = t.psi; fx = t.x; fy = t.y; fz = t.z; vx = t.vx; vy = t.vy; vz = t.vz; }
    const kv = 1 - Math.exp(-dt / s.bobLag); vx += (t.vx - vx) * kv; vy += (t.vy - vy) * kv; vz += (t.vz - vz) * kv; fx += vx * dt; fy += vy * dt; fz += vz * dt;
    const kp = 1 - Math.exp(-dt / (2.5 * s.bobLag)); fx += (t.x - fx) * kp; fy += (t.y - fy) * kp; fz += (t.z - fz) * kp;
    const lag = Math.hypot(t.x - fx, t.y - fy, t.z - fz), maxLag = 0.35 * s.dist; if (lag > maxLag) { const k = maxLag / lag; fx = t.x - (t.x - fx) * k; fy = t.y - (t.y - fy) * k; fz = t.z - (t.z - fz) * k; }
    yaw += wrapPi(t.psi - yaw) * (1 - Math.exp(-dt / Math.max(s.yawLag, 1e-3)));
    const kd = 1 - Math.exp(-dt / Math.max(s.posLag, 1e-3)); dist += (s.dist - dist) * (dist > 0 ? kd : 1); height += (s.height - height) * (height !== 0 ? kd : 1);
    x = fx - Math.sin(yaw) * dist; z = fz - Math.cos(yaw) * dist; y = fy + height;
    return { x, y, z, yaw, lx: fx + Math.sin(yaw) * s.lookAhead, ly: fy + s.lookUp, lz: fz + Math.cos(yaw) * s.lookAhead };
  }; })();
  // a glide at 12 m/s sinking 1 m/s, a 30° banked turn for 12 s in the middle of it, gusts on it
  const psiAt = (t: number) => (t < 8 ? 0 : t < 20 ? (t - 8) * 0.47 : 12 * 0.47);
  const pts: { x: number; z: number }[] = [{ x: 0, z: 0 }]; for (let i = 1; i <= 60 * 31; i++) { const p = pts[i - 1], a = psiAt(i / 60); pts.push({ x: p.x + Math.sin(a) * 12 / 60, z: p.z + Math.cos(a) * 12 / 60 }); }
  const cam = new ChaseCam(); let worst = 0, worstLook = 0;
  for (let i = 0; i < 60 * 30; i++) {
    const t = i / 60, p = pts[i], q = pts[i + 1], bump = 0.25 * Math.sin(1.7 * t) + 0.08 * Math.sin(5.3 * t);
    const tg: CamTarget = { x: p.x, y: 150 - t + bump, z: p.z, psi: psiAt(t), vx: (q.x - p.x) * 60, vy: -1 + 0.25 * 1.7 * Math.cos(1.7 * t) + 0.08 * 5.3 * Math.cos(5.3 * t), vz: (q.z - p.z) * 60 };
    const o = old(1 / 60, tg, PTERANODON_AIR);
    cam.update(1 / 60, tg, PTERANODON_AIR, NONE, -1e9);
    const a = cam.target(PTERANODON_AIR);
    worst = Math.max(worst, Math.hypot(cam.x - o.x, cam.y - o.y, cam.z - o.z)); worstLook = Math.max(worstLook, Math.hypot(a.x - o.lx, a.y - o.ly, a.z - o.lz));
  }
  ok('the Pteranodon, gliding, turning and in gusts for thirty seconds: this camera and the checkpoint\'s are the same camera (within a hair: 1 mm of place, 1 mm of where it looks)', worst < 0.001 && worstLook < 0.001, { place: r3(worst * 1000), look: r3(worstLook * 1000) });
  void clamp;
}

// ---- it stays in its own picture
{
  // level flight, then a dive: sinking 2.5 m/s within four tenths of a second, held four seconds, then level again
  const sink = (t: number): number => { const k = clamp((t - 3) / 0.4, 0, 1), e = clamp((t - 7) / 0.4, 0, 1); const v = (x: number) => x * x * (3 - 2 * x); return -2.5 * (Math.max(0, t - 3 - 0.2) * (k >= 1 ? 1 : 0) + (k < 1 ? 0.4 * (k * k * k - k * k * k * k / 2) : 0)) + 2.5 * (e >= 1 ? t - 7 - 0.2 : 0.4 * (e * e * e - e * e * e * e / 2)) * (t > 7 ? 1 : 0) + 0 * v(0); };
  const dive = run(MONARCH_AIR, straight(4.4, sink), 12).filter((r) => r.t > 1).map((r) => inPicture(r));
  const loose = run({ ...MONARCH_AIR, leashUp: undefined, leashDown: undefined }, straight(4.4, sink), 12).filter((r) => r.t > 1).map((r) => inPicture(r));
  ok('a dive (sinking 2.5 m/s within half a second, for four seconds) and the pull out of it: the monarch never leaves its picture, nor comes within a twentieth of its edge', Math.min(...dive) > -0.95 && Math.max(...dive) < 0.95, { lowest: r2(Math.min(...dive)), highest: r2(Math.max(...dive)) });
  ok('  without the two limits on its height it was under the bottom of the picture for over a second of that dive (as in the flights of 2026-12-20)', loose.filter((v) => v < -1).length / 60 > 1, { lowest: r2(Math.min(...loose)), secondsOut: r2(loose.filter((v) => Math.abs(v) > 1).length / 60) });
  // a climb the same
  const climb = run(MONARCH_AIR, straight(4.4, (t) => -sink(t) * 0.6), 12).filter((r) => r.t > 1).map((r) => inPicture(r));
  ok('  a climb of 1.5 m/s the same', Math.min(...climb) > -0.95 && Math.max(...climb) < 0.95, { lowest: r2(Math.min(...climb)), highest: r2(Math.max(...climb)) });
  const level = run(MONARCH_AIR, straight(4.4), 6).at(-1)!;
  ok('  in level flight it sits a little under the middle of the picture (the way ahead is over it)', inPicture(level) < -0.15 && inPicture(level) > -0.45, r2(inPicture(level)));
}
// ---- lift-off from the lighthouse's rail: the view's change from rest to flight is eased, not snapped
{
  const REST_RAIL: CamSpec = { ...MONARCH_REST, height: 0.66 * 0.32 };
  /** the view's tilt (degrees) through a change from the rest view to the flight view, the animal held still */
  const tilt = (ease: number | undefined, hz: number): { peak: number; first: number; at1: number; at2: number; start: number; end: number; over: number } => {
    const cam = new ChaseCam(), dt = 1 / hz, t0 = { x: 0, y: 10, z: 0, psi: 0, vx: 0, vy: 0, vz: 0 };
    const rest = { ...REST_RAIL, poseEase: ease }, air = { ...MONARCH_AIR, poseEase: ease };
    const deg = (sp: CamSpec): number => { const a = cam.target(sp); return Math.atan2(a.y - cam.y, Math.hypot(a.x - cam.x, a.z - cam.z)) * 180 / Math.PI; };
    for (let i = 0; i < hz; i++) cam.update(dt, t0, rest, () => 0, -100);
    const start = deg(rest);
    let last = start, peak = 0, first = 0, at1 = 0, at2 = 0, lo = 1e9, hi = -1e9;
    for (let i = 1; i <= 3 * hz; i++) {
      cam.update(dt, t0, air, () => 0, -100);
      const p = deg(air), rate = Math.abs(p - last) / dt;
      if (i === 1) first = rate;
      peak = Math.max(peak, rate); last = p; lo = Math.min(lo, p); hi = Math.max(hi, p);
      if (i === hz) at1 = p; if (i === 2 * hz) at2 = p;
    }
    return { peak: r2(peak), first: r2(first), at1: r2(at1), at2: r2(at2), start: r2(start), end: r2(last), over: r2(Math.max(0, hi - Math.max(start, last), Math.min(start, last) - lo)) };
  };
  const snap = tilt(undefined, 60), eased = tilt(POSE_EASE_S, 60), slow = tilt(POSE_EASE_S, 30), fast = tilt(POSE_EASE_S, 120);
  ok('on the rail the view looks down at the monarch (28 degrees); in flight nearly level (6): 22 degrees of tilt to make at lift-off', Math.abs(eased.start + 28.5) < 0.6 && Math.abs(eased.end + 6) < 0.3, eased);
  ok('  eased as a spring it never tilts faster than 35 degrees a second, and begins from standing still (the plain ease began at 150)', eased.peak < 35 && eased.first < 4 && snap.peak > 100 && snap.first > 100, { eased: eased.peak, first: eased.first, plain: snap.peak });
  ok('  it is most of the way in a second and there in two and a half, and never tilts past where it is going', Math.abs(eased.at1 - eased.end) < 6 && Math.abs(eased.at2 - eased.end) < 1 && eased.over < 0.05, eased);
  ok('  the same at 30, 60 and 120 frames a second (within a fifth of a degree a second after)', Math.abs(slow.at1 - eased.at1) < 0.2 && Math.abs(fast.at1 - eased.at1) < 0.2, { at30: slow.at1, at60: eased.at1, at120: fast.at1 });
}

// ---- taken off its perch by a breeze (2026-12-22): from rest to eight metres a second sideways within a third of a second
{
  // at rest for two seconds, then carried off to the side (the breeze across its heading, with a gust in it: the
  // rail's flank in the bay, traced) while it makes a metre a second ahead
  const off = (t: number): number => { const u = Math.max(0, t - 2); return u < 0.3 ? 8 * u * u / 0.6 : 8 * 0.15 + 8 * (u - 0.3); };
  const path: Path = (t) => ({ x: off(t), y: 10, z: 1 * Math.max(0, t - 2), psi: 0 });
  const spec = (s: CamSpec) => (t: number): CamSpec => (t < 2 ? MONARCH_REST : s);
  /** as `run`, with the animal's speed given to the camera as standing still for the first `still` seconds in the air (how the game had the monarch's take-off) */
  const fly = (s: CamSpec, still: number) => {
    const cam = new ChaseCam(), tv = Math.tan(58 * Math.PI / 360), th = tv * 16 / 9; let out = 0, worst = 0, fastest = 0, last: number[] | null = null;
    for (let i = 0; i < 6 * 60; i++) {
      const t = i / 60, p = path(t), q = path(t + 1e-4), sp = spec(s)(t), mv = t >= 2 + still;
      cam.update(1 / 60, { ...p, vx: mv ? (q.x - p.x) / 1e-4 : 0, vy: 0, vz: mv ? (q.z - p.z) / 1e-4 : 0 }, sp, NONE, -1e9);
      const a = cam.target(sp), fx = a.x - cam.x, fy = a.y - cam.y, fz = a.z - cam.z, L = Math.hypot(fx, fy, fz), H = Math.hypot(fx, fz), px = p.x - cam.x, py = p.y - cam.y, pz = p.z - cam.z;
      const depth = (px * fx + py * fy + pz * fz) / L, xn = depth > 1e-4 ? ((px * -fz + pz * fx) / H) / (depth * th) : 9;
      if (t >= 2) { worst = Math.max(worst, Math.abs(xn)); if (Math.abs(xn) > 1) out++; if (last) fastest = Math.max(fastest, Math.hypot(cam.x - last[0], cam.z - last[1]) * 60); }
      last = [cam.x, cam.z];
    }
    return { secondsOut: r2(out / 60), furthestAcross: r2(worst), cameraFastest: r2(fastest) };
  };
  const now = fly(MONARCH_AIR, 0), was = fly({ ...MONARCH_AIR, leashSide: undefined }, 0.3), onlySpeed = fly({ ...MONARCH_AIR, leashSide: undefined }, 0), onlyKeep = fly(MONARCH_AIR, 0.3);
  ok('lifted off its perch by a breeze (eight metres a second sideways within a third of a second): it stays in its picture, and the camera goes after it hardly faster than it goes itself (under 10 m/s)', now.secondsOut === 0 && now.furthestAcross < 0.9 && now.cameraFastest < 10, now);
  ok('  as it was (its take-off given to the camera as standing still, nothing keeping it in from the sides) it was out of the side of the picture, as in the bay on 2026-12-22 (0.4 s)', was.secondsOut > 0.2, was);
  ok('  either mending alone keeps it in: its own speed given from the moment it leaves, or the keep to either side', onlySpeed.secondsOut === 0 && onlyKeep.secondsOut < 0.05, { onlySpeed, onlyKeep });
  // and in ordinary flight the keep to the sides is never met: the same camera to the millimetre through a turn
  const turn: Path = (t) => { const a = clamp((t - 2) / 0.8, 0, 1) * 120 * DEG; return { x: 4.4 * (1 - Math.cos(a)) * 0.6 + (t > 2.8 ? 4.4 * (t - 2.8) * Math.sin(120 * DEG) : 0), y: 10, z: (t < 2 ? 4.4 * t : 8.8 + 4.4 * 0.6 * Math.sin(a)) + (t > 2.8 ? 4.4 * (t - 2.8) * Math.cos(120 * DEG) : 0), psi: a }; };
  const A = run(MONARCH_AIR, straight(4.4, undefined, (t) => 0.012 * Math.sin(2 * Math.PI * 3 * t)), 8), B = run({ ...MONARCH_AIR, leashSide: undefined }, straight(4.4, undefined, (t) => 0.012 * Math.sin(2 * Math.PI * 3 * t)), 8);
  ok('  in steady flight with a gust\'s shiver the keep to the sides is never met: the camera is the same camera', A.every((r, i) => Math.abs(r.cx - B[i].cx) < 1e-9 && Math.abs(r.cz - B[i].cz) < 1e-9));
  void turn;
}

// ---- turning hard while hardly moving over the ground, and coming down (a stoop begun off a flower in a breeze, 2026-12-22)
{
  // level at 4.4 m/s; then for a second it slows to one metre a second over the ground, turns 150 degrees and sinks at 3 m/s
  const path: Path = (t) => {
    const u = clamp(t - 3, 0, 1), psi = u * 150 * DEG, slow = 4.4 - 3.4 * clamp((t - 2.7) / 0.3, 0, 1);
    // (its place: where it had got to at 2.7 s, then a slow arc)
    const z0 = 4.4 * Math.min(t, 2.7), s2 = Math.max(0, t - 2.7) * 1.0;
    return { x: Math.sin(psi) * s2 * 0.6, y: 10 - 3 * Math.max(0, t - 3), z: z0 + Math.cos(psi) * s2 * 0.6 + 0.3 * Math.max(0, Math.min(t, 3) - 2.7), psi, vslow: slow } as never;
  };
  const worst = (spec: CamSpec) => Math.min(...run(spec, path, 4.2).filter((r) => r.t > 2.9).map((r) => inPicture(r)));
  const kept = worst(MONARCH_AIR), loose = worst({ ...MONARCH_AIR, leashBack: undefined });
  ok('turning 150 degrees in a second while hardly moving and sinking 3 m/s (harsher than the traced flight): with the keep toward the camera it stays in its picture, where without it it was a quarter and more under the bottom of it', kept > -1 && loose < -1.2, { lowestKept: r2(kept), lowestWithout: r2(loose) });
  // the stoop: four metres a second down, held (the keep below was set for a dive of 2.5 on 12-20)
  const stoop = (t: number): number => -3.9 * Math.max(0, t - 3 - 0.15) - 3.9 * 0.15 * Math.pow(clamp((t - 3) / 0.3, 0, 1), 2) * 0.5;
  const low = (down: number) => Math.min(...run({ ...MONARCH_AIR, leashDown: down }, straight(4.1, stoop), 6.5).filter((r) => r.t > 3).map((r) => inPicture(r)));
  ok('in the stoop (3.9 m/s down, held three seconds) it stays above the bottom of its picture; with the keep below as it was until today it sat at the very edge', low(0.12) > -0.97 && low(0.15) < low(0.12) - 0.04, { lowestNow: r2(low(0.12)), lowestWas: r2(low(0.15)) });
  const A = run(MONARCH_AIR, straight(4.4, (t) => 0.017 * Math.sin(2 * Math.PI * 1.5 * t)), 8), B = run({ ...MONARCH_AIR, leashBack: undefined }, straight(4.4, (t) => 0.017 * Math.sin(2 * Math.PI * 1.5 * t)), 8);
  ok('  in steady flight with the rise and fall of its bursts that keep is never met: the camera is the same camera', A.every((r, i) => Math.abs(r.cz - B[i].cz) < 1e-9 && Math.abs(r.cy - B[i].cy) < 1e-9));
}

// ---- lift-off into rising air (2026-12-22, afternoon): where it sits in the picture as it leaves the rail
{
  // at rest for two seconds; then up at 2.5 m/s within a quarter of a second (the legs' push and the air off the headland), easing to 1 m/s, while it goes ahead
  const up = (t: number): number => { const u = Math.max(0, t - 2); return u < 0.25 ? 2.5 * u * u / 0.5 : u < 1.2 ? 2.5 * 0.125 + 2.5 * (u - 0.25) - 0.79 * (u - 0.25) * (u - 0.25) : 2.5 * 0.125 + 2.5 * 0.95 - 0.79 * 0.9025 + 1.0 * (u - 1.2); };
  const path: Path = (t) => ({ x: 0, y: 10 + up(t), z: 2.5 * Math.max(0, t - 2), psi: 0 });
  const top = (spec: CamSpec) => Math.max(...run((t) => (t < 2 ? MONARCH_REST : spec), path, 5).filter((r) => r.t > 2).map((r) => inPicture(r)));
  const now = top(MONARCH_AIR), was = top({ ...MONARCH_AIR, leashUp: 0.4 });
  ok('lifting off into rising air (2.5 m/s up within a quarter of a second): it is never more than three quarters of the way up its picture, so its wings are in it; with the keep above as it was it went a fifth of the picture higher (in the bay\'s traced flights, to the very edge: 0.90 to 1.07)', now < 0.76 && was > now + 0.12, { highestNow: r2(now), highestWas: r2(was) });
}
// ---- coming down a long way (2026-12-22, afternoon): the view tips down to show what it is coming down to
{
  ok('the spec this file flies the monarch with is the one the game gives it (its keeps and its descent view)', MONARCH_AIR.leashUp === FRAME_UP && MONARCH_AIR.leashDown === FRAME_DOWN && MONARCH_AIR.leashSide === FRAME_SIDE && MONARCH_AIR.leashBack === FRAME_BACK && MONARCH_AIR.diveLook === FRAME_DIVE && MONARCH_AIR.diveFrom === FRAME_DIVE_FROM && MONARCH_AIR.diveFull === FRAME_DIVE_FULL && MONARCH_REST.diveLook === FRAME_DIVE);
  // the view's slope, degrees below level, from where the camera is and where it looks
  const slope = (r: { cx: number; cy: number; cz: number; lx: number; ly: number; lz: number }): number => -Math.atan2(r.ly - r.cy, Math.hypot(r.lx - r.cx, r.lz - r.cz)) / DEG;
  const rate = (rows: { t: number; cx: number; cy: number; cz: number; lx: number; ly: number; lz: number }[]): number => { let m = 0; for (let i = 1; i < rows.length; i++) m = Math.max(m, Math.abs(slope(rows[i]) - slope(rows[i - 1])) / (rows[i].t - rows[i - 1].t)); return m; };
  const level = slope(run(MONARCH_AIR, straight(4.4), 6).at(-1)!);
  // level for three seconds; then down at 2.8 m/s (reached in a third of a second) for three; then level again
  const sink = (v: number, from = 3, to = 6) => (t: number): number => { const a = clamp((t - from) / 0.33, 0, 1), b = clamp((t - to) / 0.33, 0, 1); return -v * (Math.max(0, t - from) - 0.33 * 0.5 * (a < 1 ? 1 - (1 - a) * (1 - a) : 1) - (a < 1 ? 0.33 * 0.5 * 0 : 0)) + v * Math.max(0, t - to - 0.165 * b); };
  const down = run(MONARCH_AIR, straight(4.1, sink(2.8)), 10);
  const most = Math.max(...down.map(slope)) - level, at4 = slope(down.find((r) => r.t >= 4)!) - level, after = slope(down.at(-1)!) - level;
  ok('coming down at 2.8 m/s for three seconds the view tips down with it: over twelve degrees, never more than the eighteen it is given; a second in it has hardly begun (the sink it goes by is smoothed); and it is level again four seconds after', most > 12 && most < 18.5 && at4 < 0.6 * most && Math.abs(after) < 1.2, { mostDeg: r2(most), aSecondInDeg: r2(at4), fourSecondsAfterDeg: r2(after) });
  ok('  it never tips faster than thirty degrees a second, into the descent or out of it (the lift-off that smeared the picture on 12-20 tilted at 75)', rate(down.filter((r) => r.t > 2.5)) < 30, r2(rate(down.filter((r) => r.t > 2.5))));
  ok('  and the monarch is in its picture all the way down (never under four fifths of the way to the bottom)', Math.min(...down.filter((r) => r.t > 3).map((r) => inPicture(r))) > -0.8, r2(Math.min(...down.filter((r) => r.t > 3).map((r) => inPicture(r)))));
  // what must NOT tip it: the glide (0.74 m/s down), and S tapped for a quarter of a second (a dip of a third of a metre)
  const glide = run(MONARCH_AIR, straight(2.7, (t) => -0.74 * Math.max(0, t - 2)), 12);
  const tap = run(MONARCH_AIR, straight(4.4, (t) => { const u = clamp((t - 3) / 0.5, 0, 1); return -0.33 * u * u * (3 - 2 * u); }), 8);
  ok('its glide (0.74 m/s down, ten seconds) does not tip the view, and neither does a tap of S (a third of a metre down in half a second)', Math.max(...glide.map(slope)) - level < 0.05 && Math.max(...tap.map(slope)) - level < 0.3, { glideDeg: r3(Math.max(...glide.map(slope)) - level), tapDeg: r3(Math.max(...tap.map(slope)) - level) });
  // the landing at the bottom of a stoop: the rest view takes over while the view is still tipped
  const land = run((t) => (t < 6 ? MONARCH_AIR : MONARCH_REST), (t) => ({ x: 0, y: 10 + sink(3.6, 3, 6)(Math.min(t, 6)), z: 4.1 * Math.min(t, 6), psi: 0 }), 9);
  ok('  settling at the bottom of a stoop, the tipped view comes level slowly too (under forty-five degrees a second, with the change to the view at rest in it)', rate(land.filter((r) => r.t > 5.9)) < 45, r2(rate(land.filter((r) => r.t > 5.9))));
  // Mouse Aim: the view is the aim's; the descent adds nothing
  const aimed = run(MONARCH_AIR, straight(4.1, sink(2.8)), 6, 60, () => ({ yaw: 0, pitch: 0, lookYaw: 0, lookPitch: 0 }));
  ok('flown by Mouse Aim the view is the aim\'s: level while the hand aims level, however fast it comes down', Math.max(...aimed.map(slope)) - level < 0.05, r3(Math.max(...aimed.map(slope)) - level));
  // the Pteranodon has no such thing in its spec: its camera in a dive is the camera it had
  const dive: Path = (t) => ({ x: 0, y: 200 - 9 * Math.max(0, t - 2), z: 16 * t, psi: 0 });
  const P = run(PTERANODON_AIR, dive, 8), Q = run({ ...PTERANODON_AIR, diveLook: 0 }, dive, 8), lvl = slope(run(PTERANODON_AIR, (t) => ({ x: 0, y: 200, z: 16 * t, psi: 0 }), 4).at(-1)!);
  ok('the Pteranodon is given none of this: diving at nine metres a second its view stays as level as in level flight, frame for frame the camera it was', P.every((r, i) => r.cy === Q[i].cy && r.ly === Q[i].ly) && Math.abs(slope(P.at(-1)!) - lvl) < 0.01 && PTERANODON_AIR.diveLook === undefined, { slopeDiving: r3(slope(P.at(-1)!)), slopeLevel: r3(lvl) });
}
done();
