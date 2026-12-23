// A flight as the page runs one, without a screen (18 Flight's tests, 2026-12-23): the hand's mouse counts and held
// keys go to the real Controls, the aim it writes is flown by 04's Sortie with this layer's Flyer, she is drawn where
// DrawnPose puts her, the real FlightCamera is given that, and keepInFrame is called on its pose exactly as module.ts
// calls it. Every frame the picture is measured: where her outline falls on it, and how far the view turned.
//
// What it is not: no engine, no terrain but what a test gives, no waves (a test may give the camera a sea that rises),
// no float or pier to push the camera, and the counts are numbers, not a hand on a mouse. The same run in the page,
// with the picture itself, is tools/playtest/policies/wt-trace.mjs.
import { NO_KEYS } from '../../../src/arcade/craft/seaplane/Pilot';
import { aero } from '../../../src/arcade/craft/seaplane/FlightPhysics';
import { Controls } from '../../../src/arcade/flight/controls';
import { FlightCamera, keepInFrame, OUTLINE, CORE, CAMERA, type CamView, type CamPose } from '../../../src/arcade/flight/camera';
import { DrawnPose } from '../../../src/arcade/flight/draw';
import { NOSE_DATUM } from '../../../src/arcade/flight/instructor';
import type { PresetId } from '../../../src/arcade/flight/modes';
import { type V3, type Quat, v3, quat, qmul, qaxis, qFromHPB, rot, dot, clamp, sstep, DEG } from '../../../src/arcade/flight/vec';
import { rig, airborne, aim, fly, type Rig } from './_fly';

/** what the hand does in one frame: mouse counts (right +, DOWN +, as a browser gives them), keys held, the view asked for */
export interface Hand { dx?: number; dy?: number; held?: string[]; view?: CamView; throttle?: number }
export interface ChaseOpts {
  id?: string; preset?: PresetId;
  /** start: metres over flat water, km/h; or on the water at rest (`afloat`) */
  alt?: number; kmh?: number; afloat?: boolean; throttle?: number;
  /** frames a second, or each frame's length in turn */
  rate?: number | ((i: number) => number);
  aspect?: number; view?: CamView; dist?: number; sensitivity?: number; smoothing?: number; shake?: number;
  wind?: { x: number; z: number }; ground?: (x: number, z: number) => number;
  /** the sea's height as the camera is told it (the flight model's stays level): a swell under the camera */
  sea?: (t: number) => number;
  /** seconds flown hands-off before the count starts, then seconds measured */
  settle?: number; seconds: number;
  /** t: seconds since the settling ended */
  hand?: (t: number, i: number, dt: number) => Hand | void;
  /** called once a frame after the picture is measured */
  each?: (F: Frame) => void;
  /** leave keepInFrame out (to show what it does) */
  bare?: boolean;
}
export interface Frame {
  t: number; dt: number; pose: CamPose; turnDeg: number; stepDeg: number; lifted: number;
  /** her outline on the picture (-1..1 is the picture): lowest and highest, leftmost and rightmost; points of it off the picture; her core's points off it */
  y0: number; y1: number; x0: number; x1: number; off: number; coreOff: number; lost: boolean;
  rig: Rig; cam: FlightCamera; controls: Controls; drawnAt: V3; drawnQ: Quat;
}
export interface ChaseResult {
  frames: number;
  /** frames with none of her on the picture (`seen`), the longest run of them in ms, and the first; frames with every
   *  point of her outline off it (which a lens close to her can do with the picture full of her), and with every point
   *  under its bottom edge (the measure the playtest's probes used) */
  lost: number; lostMs: number; firstLost: { t: number; aimDeg: number; heightM: number } | null; pointsOff: number; below: number;
  /** frames with any point of her outline off the picture; with any point of her core off it; with all of her core off it */
  clipped: number; coreClipped: number; coreLost: number;
  /** the most the picture turned between two frames, degrees (the whole of it: where it looks and how it is rolled),
   *  when, and the same as a rate; the most the line it looks along turned (the playtest's probes' measure); the most
   *  keepInFrame turned it */
  stepDeg: number; stepAt: number; stepDegPerS: number; lookStepDeg: number; turnDeg: number;
  /** the most the camera itself moved between two frames beyond what she moved, m */
  camStepM: number;
  aimMoved: number; aimDegMost: number; lookDegMost: number; kmh: [number, number]; height: [number, number];
  wrecked: boolean; left: string;
}

const r4 = (x: number): number => +x.toFixed(4);
const _p = v3(), _w = v3(), _n = v3();

/** her trim power for level flight at a speed (found as the skim tests find it: fly, see which way the speed goes) */
const trims = new Map<string, number>();
export function trimFor(id: string, preset: PresetId, kmh: number): number {
  const key = id + preset + kmh; const had = trims.get(key); if (had !== undefined) return had;
  let throttle = 0.5;
  for (let i = 0; i < 10; i++) {
    const r = rig(id, preset), A = aero(r.sortie.a);
    airborne(r, { height: 60, fast: kmh / 3.6 / A.stall, throttle });
    const steer = (): void => { const V = r.flyer.air.V || kmh / 3.6; aim(r, 0, A.W / (0.5 * 1.225 * V * V * r.sortie.a.wingArea * A.clAlpha) - NOSE_DATUM); };
    fly(r, 1, steer); const v0 = r.flyer.air.V; fly(r, 3, steer);
    throttle = Math.max(0.05, Math.min(1, throttle - 0.02 * (r.flyer.air.V - v0)));
  }
  trims.set(key, throttle); return throttle;
}

/** where a set of her points (shares of her span, in her drawn frame) falls on the picture */
export function onPicture(o: CamPose, aspect: number, at: V3, q: Quat, span: number, pts: { x: number; y: number; z: number }[]): { x0: number; x1: number; y0: number; y1: number; off: number } {
  const t = Math.tan((o.fov * DEG) / 2); let x0 = 9, x1 = -9, y0 = 9, y1 = -9, off = 0;
  for (const p of pts) {
    _p.x = p.x * span; _p.y = p.y * span; _p.z = p.z * span; rot(_w, q, _p);
    _w.x += at.x - o.pos.x; _w.y += at.y - o.pos.y; _w.z += at.z - o.pos.z;
    const z = dot(_w, o.fwd);
    if (z <= 1e-6) { off++; continue; }
    const y = dot(_w, o.up) / z / t, x = dot(_w, o.right) / z / t / aspect;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (Math.abs(x) > 1 || Math.abs(y) > 1) off++;
  }
  return { x0, x1, y0, y1, off };
}

/** Is any of her on the picture? Her frame is four lines (nose to stern, tip to tip, keel to fin, across her tailplane):
 *  each is cut down to what lies inside the picture's four sides and in front of the lens. (A point count is not
 *  enough: with the lens close, every point of her outline can be off a picture that is full of her.) */
const LINES: [number, number][] = [[0, 1], [3, 4], [2, 5], [6, 7]];
const _c0 = v3(), _c1 = v3();
export function seen(o: CamPose, aspect: number, at: V3, q: Quat, span: number): boolean {
  const t = Math.tan((o.fov * DEG) / 2), ta = t * aspect;
  const cam = (i: number, out: V3): V3 => { const p = OUTLINE[i]; _p.x = p.x * span; _p.y = p.y * span; _p.z = p.z * span; rot(_w, q, _p); _w.x += at.x - o.pos.x; _w.y += at.y - o.pos.y; _w.z += at.z - o.pos.z; out.x = dot(_w, o.right); out.y = dot(_w, o.up); out.z = dot(_w, o.fwd); return out; };
  for (const [i, j] of LINES) {
    const a = cam(i, _c0), b = cam(j, _c1); let lo = 0, hi = 1;
    // each side is g(P) >= 0 with g linear: z - 0.05, ta z - x, ta z + x, t z - y, t z + y
    for (const g of [(P: V3) => P.z - 0.05, (P: V3) => ta * P.z - P.x, (P: V3) => ta * P.z + P.x, (P: V3) => t * P.z - P.y, (P: V3) => t * P.z + P.y]) {
      const ga = g(a), gb = g(b);
      if (ga < 0 && gb < 0) { lo = 2; break; }
      if (ga < 0) lo = Math.max(lo, ga / (ga - gb)); else if (gb < 0) hi = Math.min(hi, ga / (ga - gb));
    }
    if (lo <= hi) return true;
  }
  return false;
}

export function chase(O: ChaseOpts): ChaseResult {
  const id = O.id ?? 'm33', preset = O.preset ?? 'arcade', kmh = O.kmh ?? 200, aspect = O.aspect ?? 16 / 9;
  const r = rig(id, preset, { wind: O.wind, ground: O.ground }), f = r.flyer, core = r.sortie, a = core.a, A = aero(a), s = f.air;
  const throttle = O.throttle ?? (O.afloat ? 1 : trimFor(id, preset, kmh));
  if (!O.afloat) airborne(r, { height: O.alt ?? 140, fast: kmh / 3.6 / A.stall, throttle });
  else { core.s.engine = true; f.cmd.throttle = throttle; }
  const c = new Controls(f.cmd), cam = new FlightCamera(), D = new DrawnPose();
  c.settings.sensitivity = O.sensitivity ?? 1; c.settings.smoothing = O.smoothing ?? 0; c.throttle = throttle;
  if (O.dist) cam.T.dist = O.dist;
  core.pilot.lever = throttle;
  const datum = qaxis(quat(), 1, 0, 0, NOSE_DATUM), qd = quat(), at = v3(), vel = v3(), prevF = v3(), prevU = v3(), prevR = v3(), prevCam = v3(), prevAt = v3();
  const rate = O.rate ?? 60, settle = O.settle ?? 1;
  const R: ChaseResult = { frames: 0, lost: 0, lostMs: 0, firstLost: null, pointsOff: 0, below: 0, clipped: 0, coreClipped: 0, coreLost: 0, stepDeg: 0, stepAt: 0, stepDegPerS: 0, lookStepDeg: 0, turnDeg: 0, camStepM: 0, aimMoved: 0, aimDegMost: -90, lookDegMost: 0, kmh: [1e9, 0], height: [1e9, -1e9], wrecked: false, left: '' };
  let t = -settle, view: CamView = O.view ?? 'chase', streak = 0, had = false, aim0: V3 | null = null;
  const held: string[] = [];
  for (let i = 0; t < O.seconds - 1e-9; i++) {
    const dt = typeof rate === 'function' ? rate(i) : 1 / rate;
    const H = (t >= 0 && O.hand ? O.hand(t, i, dt) : null) || {};
    held.length = 0; if (H.held) held.push(...H.held);
    if (H.view) view = H.view;
    if (H.throttle !== undefined) c.throttle = H.throttle;
    if (t >= 0 && !aim0) aim0 = { ...f.cmd.aim };
    // ---- the page's order: the hands, the model, where she is drawn, the camera, the picture kept on her
    const rigidNow = f.rigid;
    if (rigidNow) rot(_n, qmul(qd, s.q, datum), v3(0, 0, 1)); else { const cs = core.s; qFromHPB(qd, cs.chi, cs.pitchAttitude ?? 0, cs.phi ?? 0); rot(_n, qd, v3(0, 0, 1)); }
    const fr = cam.frame();
    c.update(dt, { mouseDx: H.dx ?? 0, mouseDy: H.dy ?? 0, locked: true, body: false, pad: null, down: (code: string) => held.includes(code), hit: () => false } as never,
      { right: fr.right, up: fr.up, fovScale: clamp(cam.out.fov / CAMERA.fov, 0.3, 1.2), nose: _n, air: core.s.mode === 'air', free: true, lever: core.pilot.lever } as never);
    core.pilot.lever = f.cmd.throttle; core.pilot.notch = -1;
    const out = core.step(dt, { body: null, keys: NO_KEYS, wind: r.wind, waterH: 0, ground: r.groundAt }, true);
    for (const e of out.events) { r.events.push(e.what); if (e.what === 'mishap') R.wrecked = true; }
    if (core.wreck > 0) R.wrecked = true;
    if (R.wrecked) { R.left = 'wrecked at ' + r4(t); break; }
    const cs = core.s;
    if (f.rigid) { at.x = s.p.x; at.y = s.p.y; at.z = s.p.z; vel.x = s.v.x; vel.y = s.v.y; vel.z = s.v.z; qmul(qd, s.q, datum); }
    else { at.x = cs.x; at.y = cs.y; at.z = cs.z; vel.x = Math.sin(cs.chi) * cs.v; vel.y = 0; vel.z = Math.cos(cs.chi) * cs.v; qFromHPB(qd, cs.chi, cs.pitchAttitude ?? 0, cs.phi ?? 0); }
    D.update(dt, at, qd, vel, f.rigid ? s.w : null, (core as unknown as { acc?: number }).acc ?? 0, cs.mode + (f.rigid ? ':rigid' : ''));
    const buffet = f.rigid ? Math.max(sstep(0.8, 1, Math.abs(s.alpha) / A.alphaStall) * clamp(Math.sqrt(s.qbar / (0.5 * 1.225 * (1.3 * A.stall) ** 2)), 0.4, 1.6), 1.4 * f.damage.flutter, 0.7 * f.damage.stress, 0.3 * sstep(0.7, 1, f.damage.gShare)) : 0;
    const o = cam.update({
      dt, view, pos: D.p, vel, acc: f.rigid ? s.acc : null, q: D.q, bank: f.rigid ? s.phi : 0, span: a.span, aim: f.cmd.aim, aimIdle: c.aimIdle,
      eye: v3(D.p.x, D.p.y + 0.9, D.p.z), lookUp: 0, freeLook: c.freeLook, lookBack: c.lookBack, zoom: c.zoom, lookDx: c.lookDx, lookDy: c.lookDy,
      engine: clamp(cs.power * (0.5 + 0.5 * f.rev), 0, 1), rev: f.rev, buffet, jolt: 0, shake: O.shake ?? 1, cockpitRoll: 1,
      waterH: O.sea ? O.sea(t) : 0, ground: r.groundAt, widen: f.rigid ? 4 * sstep(0.6, 1.05, s.V / (a.record.topKmh / 3.6)) : 0,
    });
    const turn = !O.bare && cam.keeps(view) ? keepInFrame(o, aspect, D.p, D.q, a.span, sstep(0.05, 0.6, cam.lifted)) / DEG : 0;
    // ---- the picture, measured
    if (t >= 0) {
      R.frames++;
      const W = onPicture(o, aspect, D.p, D.q, a.span, OUTLINE), C = onPicture(o, aspect, D.p, D.q, a.span, CORE);
      const lost = view !== 'cockpit' && !seen(o, aspect, D.p, D.q, a.span);
      if (view !== 'cockpit' && W.off === OUTLINE.length) { R.pointsOff++; if (W.y1 < -1) R.below++; }
      const lookStep = had ? Math.acos(clamp(dot(prevF, o.fwd), -1, 1)) / DEG : 0;
      // (the turn of the whole picture between two frames: the angle of the one rotation that carries the old frame onto the new)
      const step = had ? Math.acos(clamp((dot(prevF, o.fwd) + dot(prevU, o.up) + dot(prevR, o.right) - 1) / 2, -1, 1)) / DEG : 0;
      if (lookStep > R.lookStepDeg) R.lookStepDeg = lookStep;
      if (step > R.stepDeg) { R.stepDeg = step; R.stepAt = t; R.stepDegPerS = step / dt; }
      if (had) R.camStepM = Math.max(R.camStepM, Math.hypot(o.pos.x - prevCam.x - (D.p.x - prevAt.x), o.pos.y - prevCam.y - (D.p.y - prevAt.y), o.pos.z - prevCam.z - (D.p.z - prevAt.z)));
      if (turn > R.turnDeg) R.turnDeg = turn;
      if (view !== 'cockpit') {
        if (W.off > 0) R.clipped++;
        if (C.off > 0) R.coreClipped++;
        if (C.off === CORE.length) R.coreLost++;
      }
      if (lost) { R.lost++; streak += dt; if (streak * 1000 > R.lostMs) R.lostMs = streak * 1000; R.firstLost ??= { t: r4(t), aimDeg: r4(Math.asin(clamp(f.cmd.aim.y, -1, 1)) / DEG), heightM: r4(D.p.y) }; }
      else streak = 0;
      if (aim0) R.aimMoved = Math.max(R.aimMoved, Math.hypot(f.cmd.aim.x - aim0.x, f.cmd.aim.y - aim0.y, f.cmd.aim.z - aim0.z));
      R.aimDegMost = Math.max(R.aimDegMost, Math.asin(clamp(f.cmd.aim.y, -1, 1)) / DEG);
      R.lookDegMost = Math.max(R.lookDegMost, Math.hypot(cam.lookNow.yaw, cam.lookNow.pitch) / DEG);
      const k = (f.rigid ? s.V : cs.v) * 3.6; R.kmh[0] = Math.min(R.kmh[0], k); R.kmh[1] = Math.max(R.kmh[1], k);
      R.height[0] = Math.min(R.height[0], D.p.y); R.height[1] = Math.max(R.height[1], D.p.y);
      if (O.each) O.each({ t, dt, pose: o, turnDeg: turn, stepDeg: step, lifted: cam.lifted, y0: W.y0, y1: W.y1, x0: W.x0, x1: W.x1, off: W.off, coreOff: C.off, lost, rig: r, cam, controls: c, drawnAt: D.p, drawnQ: D.q });
    }
    prevF.x = o.fwd.x; prevF.y = o.fwd.y; prevF.z = o.fwd.z; prevU.x = o.up.x; prevU.y = o.up.y; prevU.z = o.up.z; prevR.x = o.right.x; prevR.y = o.right.y; prevR.z = o.right.z; prevCam.x = o.pos.x; prevCam.y = o.pos.y; prevCam.z = o.pos.z; prevAt.x = D.p.x; prevAt.y = D.p.y; prevAt.z = D.p.z; had = true;
    r.t += dt; t += dt;
  }
  for (const key of ['stepDeg', 'stepAt', 'stepDegPerS', 'lookStepDeg', 'turnDeg', 'camStepM', 'lostMs', 'aimMoved', 'aimDegMost', 'lookDegMost'] as const) R[key] = r4(R[key]);
  R.kmh = [r4(R.kmh[0]), r4(R.kmh[1])]; R.height = [r4(R.height[0]), r4(R.height[1])];
  return R;
}

/** `total` counts spread over `seconds` from `from` (whole counts a frame, as a mouse gives them) */
export function sweep(total: number, seconds: number, from = 0): (t: number, dt: number) => number {
  return (t, dt) => {
    const a = clamp((t - from) / seconds, 0, 1), b = clamp((t + dt - from) / seconds, 0, 1);
    return Math.round(total * b) - Math.round(total * a);
  };
}
