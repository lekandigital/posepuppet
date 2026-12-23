// The chase camera at the ruins, measured (Tidewater 19, 2026-12-23): one offline play on the real CameraRig over the
// real collision and the stone the game uses, as it is ("default") or with the opt-in swing ("swing": ?deepCam=swing).
// The swim does not depend on the camera, so the same play can be measured both ways (its digest is returned).
// Every frame:
//   close framing   the eye nearer the dolphin's middle than 1.6 m (its own length): seconds, spells, the longest
//   the boom        the boom the collision allowed at the rig's chase question, under 1.6 m: seconds, spells
//   rotation        how fast the picture turns (degrees a second between frames): the most, the 99th percentile
//   visibility      frames with stone on the line from the eye to the dolphin; frames with the dolphin off the picture
//   clearance       least water round the eye itself and round the lens's near plane (its middle and four corners)
//   recovery        after a close spell, how long until the eye is 3 m or more from the dolphin again
//   the path        a digest of every eye position: the same digest is the same camera, frame for frame
// Used by _swing.ts (the command) and swing.ts (the suite's checks).
import { createHash } from 'node:crypto';
import { makeStage } from './_play';
import { playOffline } from '../verb/_loop';
// @ts-expect-error plain JS shared with the playtest harness
import { diverFor, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';

export const CLOSE_M = 1.6, BACK_M = 3.0;
export interface CameraRunOpts { route: string; body?: string; mode?: 'default' | 'swing'; view?: '0' | '1' | 'late'; fps?: number; assist?: string; rows?: boolean; /** false: the collision is never told a frame has passed (as before 2026-12-23) */ tick?: boolean }
export type CameraRun = Awaited<ReturnType<typeof cameraRun>>;

export async function cameraRun(o: CameraRunOpts) {
  const routeArg = o.route, body = o.body ?? 'keys', mode = o.mode ?? 'default', viewArg = o.view ?? '0', fps = o.fps ?? 60, rows = !!o.rows;
  const route = routeArg === 'corner' ? 'glance' : routeArg;
  const assist = o.assist || (routeArg === 'corner' ? 'expert' : 'full');
  const goal = routeArg === 'head' ? { again: 2 } : routeArg === 'corner' ? { from: [-6.4, -12.4], aim: [5.02, -1.2] } : {};
  const drag = (t: number): [number, number] | null => (viewArg === '1' || (viewArg === 'late' && t >= 20 && t < 45) ? [(2 * Math.PI / 5) / fps, 0.9 * Math.cos((2 * Math.PI * t) / 3) / fps] : null);
  const st = await makeStage();
  const world = st.world({});
  type Cam = { setSwing?(on: boolean): void; swingStats?: Record<string, number>; lens?: { eye: number; near: number }; lastBoomM?: number };
  const cam = world.camera as unknown as Cam;
  if (mode === 'swing') { if (!cam.setSwing) throw new Error('this tree has no swing'); cam.setSwing(true); }
  const R = st.ruins as { temple?: { x: number; z: number }; head?: { x: number; y: number; z: number } | null; ruin?: { x: number; z: number } | null } | null;
  const n = { x: 0, y: 0, z: 0 };
  const hash = createHash('sha1');
  const buf = new Float64Array(3);
  type View = { camera: { position: { x: number; y: number; z: number }; quaternion: { x: number; y: number; z: number; w: number }; fov: number; near: number; aspect?: number } };
  const M = {
    frames: 0, deepFrames: 0, close: 0, spells: 0, longest: 0, spell: 0, nearest: Infinity, nearestAt: '',
    closeBy: { roof: 0, head: 0, wall: 0, elsewhere: 0 } as Record<string, number>,
    eye: Infinity, nearPlane: Infinity, eyeUnder45: 0, nearIn: 0,
    rates: [] as number[], maxRate: 0, maxRateAt: '', over120: 0, over240: 0,
    sight: 0, offPicture: 0, offBehindMax: 0, offBehindOver30: 0,
    recov: [] as number[], waiting: -1,
    boomShort: 0, boomSpells: 0, boomSpell: 0, boomLongest: 0, boomLeast: Infinity,
    swingWhileDragged: 0, swingDegWhileDragged: 0,
    // what the layer itself publishes (the `deep` block's cam: eye, near, cut), and how far its eye is from this measure
    pubEye: Infinity, pubNear: Infinity, pubCut: Infinity, pubEyeOff: 0,
  };
  // the boom the collision allowed at the rig's first question of each frame (the chase boom), whatever the camera then does
  let asked = -1;
  const ask = (world.camera as unknown as { resolve(from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }): { pos: { x: number; y: number; z: number }; obstructed: boolean } });
  const resolve0 = ask.resolve.bind(ask);
  ask.resolve = (from, to) => {
    const r = resolve0(from, to);
    if (asked === M.frames) return r;
    asked = M.frames;
    if (Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) < 2) return r;
    const got = Math.hypot(r.pos.x - from.x, r.pos.y - from.y, r.pos.z - from.z);
    if (got < CLOSE_M) { M.boomShort++; M.boomSpell++; if (got < M.boomLeast) M.boomLeast = got; }
    else { if (M.boomSpell > 0) { M.boomSpells++; M.boomLongest = Math.max(M.boomLongest, M.boomSpell / fps); } M.boomSpell = 0; }
    return r;
  };
  let prevF: [number, number, number] | null = null;
  const rot = (q: { x: number; y: number; z: number; w: number }, v: [number, number, number]): [number, number, number] => {
    const [x, y, z] = v, ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z;
    return [ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y, iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z, iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x];
  };
  const where = (s: { x: number; z: number }): string => (R && R.temple && Math.hypot(s.x - R.temple.x, s.z - R.temple.z) < 7.5 ? 'roof' : R && R.head && Math.hypot(s.x - R.head.x, s.z - R.head.z) < 6 ? 'head' : R && R.ruin && Math.hypot(s.x - R.ruin.x, s.z - R.ruin.z) < 9 ? 'wall' : 'elsewhere');
  const out: string[] = [];
  const inner = world.onFrame!;
  world.onFrame = ((c: { x: number; y: number; z: number }, s: { x: number; y: number; z: number; yaw: number; phase: string }, t: number, view?: View) => {
    (inner as (...a: unknown[]) => void)(c, s, t, o.tick === false ? undefined : view);
    M.frames++;
    // (with the pointer on the view the swing adds nothing: any frame in which it does is counted, and how far it had the eye)
    { const sws = (cam as unknown as { swingState?(): { on: boolean; roundDeg: number; upDeg: number } }).swingState?.(); if (sws && sws.on && drag(t)) { M.swingWhileDragged++; M.swingDegWhileDragged = Math.max(M.swingDegWhileDragged, Math.abs(sws.roundDeg), sws.upDeg); } }
    buf[0] = c.x; buf[1] = c.y; buf[2] = c.z; hash.update(Buffer.from(buf.buffer));
    const far = Math.hypot(c.x - s.x, c.y - s.y, c.z - s.z);
    const d = st.set.sample(c.x, c.y, c.z, n);
    if (d < M.eye) M.eye = d;
    { const pub = (world.deepExtra as (() => { cam?: { eye: number; near: number; cut: number } }) | undefined)?.().cam;
      if (pub && view && o.tick !== false) { if (pub.eye < M.pubEye) M.pubEye = pub.eye; if (pub.near < M.pubNear) M.pubNear = pub.near; if (pub.cut < M.pubCut) M.pubCut = pub.cut; M.pubEyeOff = Math.max(M.pubEyeOff, Math.abs(pub.eye - d)); } }
    if (d < 0.445) M.eyeUnder45++;
    if (s.phase !== 'swim') { prevF = null; return; }
    M.deepFrames++;
    // close framing
    if (far < CLOSE_M) {
      M.close++; M.spell++; M.closeBy[where(s)]!++;
      if (far < M.nearest) { M.nearest = far; M.nearestAt = `t ${t.toFixed(2)} s at the ${where(s)}`; }
      M.waiting = -1;
    } else {
      if (M.spell > 0) { M.spells++; M.longest = Math.max(M.longest, M.spell / fps); M.waiting = 0; }
      M.spell = 0;
      if (M.waiting >= 0) { if (far >= BACK_M) { M.recov.push(M.waiting / fps); M.waiting = -1; } else M.waiting++; }
    }
    // the line from the eye to the dolphin (stone on it; the last 0.6 m is the dolphin's own)
    const steps = Math.max(1, Math.ceil(far / 0.2));
    for (let i = 1; i < steps; i++) { const k = i / steps; if ((1 - k) * far < 0.6) break; if (st.set.sample(c.x + (s.x - c.x) * k, c.y + (s.y - c.y) * k, c.z + (s.z - c.z) * k, n) < 0.08) { M.sight++; break; } }
    // straight behind the dolphin is yaw + 180 degrees: how far round from there the eye is
    let off = Math.atan2(c.x - s.x, c.z - s.z) - (s.yaw + Math.PI); off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) * 180 / Math.PI;
    if (viewArg === '0') { if (off > M.offBehindMax) M.offBehindMax = off; if (off > 30) M.offBehindOver30++; }
    if (view && view.camera) {
      const q = view.camera.quaternion, f = rot(q, [0, 0, -1]), r = rot(q, [1, 0, 0]), u = rot(q, [0, 1, 0]);
      if (prevF) {
        const rate = Math.acos(Math.max(-1, Math.min(1, f[0] * prevF[0] + f[1] * prevF[1] + f[2] * prevF[2]))) * 180 / Math.PI * fps;
        M.rates.push(rate);
        if (rate > M.maxRate) { M.maxRate = rate; M.maxRateAt = `t ${t.toFixed(2)} s at the ${where(s)}`; }
        if (rate > 120) M.over120++; if (rate > 240) M.over240++;
      }
      prevF = f;
      // is the dolphin's middle on the picture?
      const to: [number, number, number] = [s.x - c.x, s.y - c.y, s.z - c.z], z = to[0] * f[0] + to[1] * f[1] + to[2] * f[2];
      const th = Math.tan((view.camera.fov * Math.PI) / 360), tw = th * (view.camera.aspect || 16 / 9);
      if (!(z > 0 && Math.abs((to[0] * r[0] + to[1] * r[1] + to[2] * r[2]) / z) <= tw && Math.abs((to[0] * u[0] + to[1] * u[1] + to[2] * u[2]) / z) <= th)) M.offPicture++;
      // the lens's near plane: its middle and four corners
      const nr = view.camera.near, hh = th * nr, hw = tw * nr;
      let dn = st.set.sample(c.x + f[0] * nr, c.y + f[1] * nr, c.z + f[2] * nr, n);
      for (const a of [-1, 1]) for (const b of [-1, 1]) dn = Math.min(dn, st.set.sample(c.x + f[0] * nr + r[0] * hw * a + u[0] * hh * b, c.y + f[1] * nr + r[1] * hw * a + u[1] * hh * b, c.z + f[2] * nr + r[2] * hw * a + u[2] * hh * b, n));
      if (dn < M.nearPlane) M.nearPlane = dn;
      if (dn < 0) M.nearIn++;
    }
    if (rows && (far < CLOSE_M || (cam.swingStats && (cam as unknown as { sw?: { on: boolean } }).sw?.on)) && M.frames % 6 === 0) out.push(`  t ${t.toFixed(2)} ${where(s)}: eye ${far.toFixed(2)} m from the dolphin, ${d.toFixed(2)} m from stone, ${off.toFixed(0)}° round from behind${cam.lastBoomM !== undefined ? `, boom ${Math.min(99, cam.lastBoomM).toFixed(2)} m` : ''}`);
  }) as never;

  const r = playOffline({ name: `deep-${route}`, seconds: 170, flags: `assist=${assist}`, performer: BODIES[body].performer, policy: diverFor(body, { route, seconds: route === 'glance' ? 4 : 6, ...goal }) } as never, { world, fps, look: drag as never });
  if (M.spell > 0) { M.spells++; M.longest = Math.max(M.longest, M.spell / fps); }
  if (M.boomSpell > 0) { M.boomSpells++; M.boomLongest = Math.max(M.boomLongest, M.boomSpell / fps); }
  M.rates.sort((a, b) => a - b);
  const p = (q: number): number => (M.rates.length ? M.rates[Math.min(M.rates.length - 1, Math.floor(M.rates.length * q))]! : NaN);
  const f2 = (v: number): string => (Number.isFinite(v) ? v.toFixed(2) : '—');
  const sec = (frames: number): string => (frames / fps).toFixed(2);
  const res = {
    world: st.w.name, route: routeArg, body, assist, fps, view: viewArg, mode, play: createHash('sha1').update(String(r.digest)).digest('hex').slice(0, 12), path: hash.digest('hex').slice(0, 16), frames: M.frames,
    boomShortS: +sec(M.boomShort), boomSpells: M.boomSpells, boomLongestS: +M.boomLongest.toFixed(2), boomLeastM: Number.isFinite(M.boomLeast) ? +M.boomLeast.toFixed(2) : null,
    closeS: +sec(M.close), spells: M.spells, longestS: +M.longest.toFixed(2), nearestM: Number.isFinite(M.nearest) ? +M.nearest.toFixed(2) : null,
    closeAt: Object.fromEntries(Object.entries(M.closeBy).map(([k, v]) => [k, +sec(v)])),
    eyeStoneM: +M.eye.toFixed(3), framesEyeUnder45: M.eyeUnder45, nearPlaneM: Number.isFinite(M.nearPlane) ? +M.nearPlane.toFixed(3) : null, framesNearInStone: M.nearIn,
    turnMaxDegS: +M.maxRate.toFixed(0), turnP99DegS: +p(0.99).toFixed(0), turnP999DegS: +p(0.999).toFixed(0), framesOver120: M.over120, framesOver240: M.over240,
    sightBlockedS: +sec(M.sight), offPictureS: +sec(M.offPicture), roundFromBehindMaxDeg: +M.offBehindMax.toFixed(0), roundOver30S: +sec(M.offBehindOver30),
    recoverMeanS: M.recov.length ? +(M.recov.reduce((a, b) => a + b, 0) / M.recov.length).toFixed(2) : null, recoverMaxS: M.recov.length ? +Math.max(...M.recov).toFixed(2) : null,
    published: { eyeM: +M.pubEye.toFixed(3), nearM: +M.pubNear.toFixed(3), cutM: +M.pubCut.toFixed(3), eyeOffFromTheCameraItselfM: M.pubEyeOff },
    swing: cam.swingStats ? { ...cam.swingStats } : null, swingFramesWhileDragged: M.swingWhileDragged, swingMostDegWhileDragged: +M.swingDegWhileDragged.toFixed(1), verdict: String(r.verdict).slice(0, 90),
  };
  return { ...res, nearestAt: M.nearestAt, maxRateAt: M.maxRateAt, rowsOut: out };
}
