// The flight layer's per-frame trace (18 Flight, the follow-up of 2026-12-20). Pure numbers (no
// engine, no DOM): one row for every frame that is DRAWN, so that a hitch shorter than the ten
// samples a second of wt-fly.mjs can be found and laid against what caused it: the hand, the
// flight model's steps, the pose that was drawn, the camera, the marks, and where the aircraft's
// outline fell on the picture after every camera correction.
//
// It records and never acts: with ?flyTrace off nothing here is called, and with it on nothing it
// writes is read by the game. tools/playtest/policies/wt-trace.mjs flies a scripted flight on a
// frame clock of its own and takes the rows out of the page.

import { type Quat, type V3, v3, rot, DEG } from './vec';
import { OUTLINE, type CamPose } from './camera';
export { OUTLINE };

/** one row per drawn frame; the names are the file's header */
export const TRACE_COLUMNS = [
  'i', 't', 'dt', 'realMs',            // frame number; game seconds since the trace began; the frame's time step, s; the page's clock, ms
  'steps', 'rem',                      // fixed steps of the flight model this frame; what was left in its accumulator after them, s
  'air', 'rigid',                      // 1 in the air (04's mode); 1 while the rigid body has her
  'mdx', 'mdy', 'held',                // mouse counts taken this frame; held actions as bits (HELD)
  'aimPsi', 'aimElev',                 // the aim: heading and elevation, rad
  'lookYaw', 'lookPitch',              // free look as the camera has it, rad
  'sx', 'sy', 'sz',                    // the flight model's position
  'psi', 'theta', 'phi',               // the flight model's heading, pitch and bank, rad
  'p', 'q', 'r',                       // roll, pitch and yaw rates, rad/s
  'V', 'alpha', 'n',                   // airspeed m/s (speed over the water afloat); angle of attack rad; load g
  'da', 'de', 'dr', 'thr',             // the surfaces, each -1..1; the lever 0..1
  'lim', 'push',                       // what limits her (LIMITERS); pushing instead of rolling over
  'rx', 'ry', 'rz',                    // the position she was DRAWN at
  'rqx', 'rqy', 'rqz', 'rqw',          // the attitude she was drawn at (body -> world)
  'cx', 'cy', 'cz',                    // the camera, after every correction
  'cfx', 'cfy', 'cfz', 'cux', 'cuy', 'cuz', 'fov',  // its forward and up, and its field of view, degrees
  'view',                              // 0 chase, 1 close, 2 cockpit
  'noseX', 'noseY', 'aimX', 'aimY',    // the two marks on the picture, -1..1 (right and up positive)
  'bx0', 'bx1', 'by0', 'by1',          // her whole outline on the picture, -1..1 (beyond that is off it)
  'outF', 'outW', 'outT',              // points of her fuselage, wing and tail that are off the picture (or behind the camera)
  'seaH', 'floorUp',                   // the sea's height as the camera was given it; how far the camera was lifted to clear sea or ground, m
  // ---- the water (2026-12-20, skim.ts), as the flight model's last step of the frame had it
  'clr', 'un',                         // her lowest hull point over the water under it, m (under nought: in it; 99: not looked at); the speed at which her bottom is closing with the water at her deepest point, along her bottom's own normal, m/s
  'wload', 'wetT', 'vlost',            // the water's push in weights; seconds of the present contact; what its drag has taken from her speed, m/s
  'open', 'gnd',                       // how far the hold-off is let go, 0..1; the ground assistance's share, 0..1
  'wake', 'dmg', 'seaN',               // 1 while the wake is being fed at a contact; her airframe's damage, 0..1; readings of the sea near her that the last answer used
  // ---- open water (2026-12-22)
  'vy', 'depth', 'cts',                // her vertical speed, m/s (up positive); how far under her deepest hull point is, m; contacts begun since she last left the water
  'hit', 'face', 'clear',              // the speed the present (or last) contact was met at, along the water's normal, m/s; the wave's face under her hull, rise per metre along her way; 1 over open water, 0 over shallows or by anything solid
] as const;
export type TraceColumn = (typeof TRACE_COLUMNS)[number];

export const HELD = { freeLook: 1, lookBack: 2, zoom: 4, rollL: 8, rollR: 16, pitchU: 32, pitchD: 64, yawL: 128, yawR: 256, thrU: 512, thrD: 1024 } as const;
export const LIMITERS = ['', 'alpha', 'g', 'ground', 'approach', 'spin', 'speed'] as const;

export interface Outline { x0: number; x1: number; y0: number; y1: number; outF: number; outW: number; outT: number }

const _p = v3(), _w = v3();

/** where the aircraft's outline falls on the picture, from the camera as it was finally placed */
export function outlineOnScreen(cam: CamPose, aspect: number, pos: V3, q: Quat, span: number, out: Outline): Outline {
  const t = Math.tan((cam.fov * DEG) / 2);
  out.x0 = out.y0 = 9; out.x1 = out.y1 = -9; out.outF = out.outW = out.outT = 0;
  for (const o of OUTLINE) {
    _p.x = o.x * span; _p.y = o.y * span; _p.z = o.z * span;
    rot(_w, q, _p);
    const dx = pos.x + _w.x - cam.pos.x, dy = pos.y + _w.y - cam.pos.y, dz = pos.z + _w.z - cam.pos.z;
    const zf = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
    let off = true;
    if (zf > 0.05) {
      const x = (dx * cam.right.x + dy * cam.right.y + dz * cam.right.z) / zf / (t * aspect);
      const y = (dx * cam.up.x + dy * cam.up.y + dz * cam.up.z) / zf / t;
      if (x < out.x0) out.x0 = x; if (x > out.x1) out.x1 = x; if (y < out.y0) out.y0 = y; if (y > out.y1) out.y1 = y;
      off = Math.abs(x) > 1 || Math.abs(y) > 1;
    }
    if (off) { if (o.part === 'F') out.outF++; else if (o.part === 'W') out.outW++; else out.outT++; }
  }
  return out;
}

export interface TraceMark { i: number; t: number; what: string }

export class FlightTrace {
  /** recording (the page turns it on with ?flyTrace, the harness with __FLIGHT.trace.start()) */
  on = false;
  readonly rows: number[][] = [];
  readonly marks: TraceMark[] = [];
  /** rows kept at most (ten minutes at 120 frames a second) */
  max = 72000;
  private i = 0; private t = 0;
  /** what the frame's first half (the craft's update) saw, kept for its second half (the camera) */
  readonly pending = { mdx: 0, mdy: 0, steps: 0, rem: 0, dt: 0, held: 0 };

  start(): void { this.rows.length = 0; this.marks.length = 0; this.i = 0; this.t = 0; this.on = true; }
  stop(): void { this.on = false; }

  mark(what: string): void { if (this.on) this.marks.push({ i: this.i, t: Math.round(this.t * 1e4) / 1e4, what }); }

  /** one drawn frame: `row` holds the columns after `i` and `t`, in order */
  push(dt: number, row: number[]): void {
    if (!this.on) return;
    this.t += dt;
    if (this.rows.length < this.max) {
      const r = [this.i, Math.round(this.t * 1e5) / 1e5];
      for (let k = 0; k < row.length; k++) { const x = row[k]; r.push(Number.isFinite(x) ? Math.round(x * 1e5) / 1e5 : 0); }
      this.rows.push(r);
    }
    this.i++;
  }

  dump(): { columns: readonly string[]; rows: number[][]; marks: TraceMark[]; held: typeof HELD; limiters: readonly string[] } {
    return { columns: TRACE_COLUMNS, rows: this.rows, marks: this.marks, held: HELD, limiters: LIMITERS };
  }
}
