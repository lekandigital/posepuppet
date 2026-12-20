// What of the aircraft is DRAWN (18 Flight, the follow-up of 2026-12-20). Pure numbers; tested in
// test/arcade/flight/draw.ts. The flight model is not touched by any of it: it goes on taking its
// fixed steps and handing over between 04's water model and the air exactly as before.
//
// Two things were wrong with drawing the model's latest step as it stood (both traced, both seen):
//
//   Between steps. 04's Sortie advances her in whole steps of 1/120 s from an accumulator, and a frame
//   drew the last whole step. A display whose frames are not a whole number of steps long (12.5 ms on
//   a 120 Hz adaptive display running at 80; any frame late by half a step) therefore drew her one
//   step on, then two, then one: at 290 km/h that is 0.67 m, 1.34 m, 0.67 m between frames that are
//   the same time apart. The camera is fixed to her, so it is the whole world that is seen to judder.
//   Here she is drawn where the model WILL be at the frame's own time: its last step carried on by its
//   own velocity and turn rate for the part of a step the accumulator still holds (under 8.4 ms). It is
//   never behind the model, so nothing is added to the time the hand waits: it removes half a step of it.
//
//   At a hand-over. On the water she is drawn at 04's sprung height and 04's eased pitch and bank; in
//   the air at the rigid body's own. The two differ by what those springs lag (20 cm of height at
//   unstick in the bay's ordinary sea; half a degree), and the change was made in one frame, with the
//   camera. Here the difference at that frame is kept and let go smoothly (half of it every 0.09 s).

import { type Quat, type V3, v3, quat, qmul, qconj, qslerp, qnorm, qIntegrate, qcopy } from './vec';

export interface DrawTune {
  /** the half-life with which a hand-over's step is let go, s */
  hEase: number;
  /** a step larger than these is not a hand-over (she was put somewhere else): it is not eased. m, rad */
  maxStep: number; maxTurn: number;
  /** the fixed step of the flight model, s: no more than this is ever carried on */
  step: number;
}
export const DRAW: DrawTune = { hEase: 0.09, maxStep: 2.5, maxTurn: 0.45, step: 1 / 120 };

export interface DrawPolish {
  /** carried on between the flight model's steps */
  between: boolean;
  /** a hand-over's step eased */
  handover: boolean;
}

const IDENT: Quat = { x: 0, y: 0, z: 0, w: 1 };
const _q = quat(), _c = quat();

export class DrawnPose {
  /** where and how she is drawn this frame */
  readonly p = v3();
  readonly q = quat();
  /** what is still owed of a hand-over's step: a place and a turn, in the world */
  readonly owedP = v3();
  readonly owedQ = quat();
  readonly polish: DrawPolish = { between: true, handover: true };
  private key = '';
  private ready = false;
  private readonly lastV = v3();

  constructor(readonly T: DrawTune = DRAW) {}

  /** forget everything (boarding, a reset, a tow, another hand on her) */
  reset(): void { this.ready = false; this.owedP.x = this.owedP.y = this.owedP.z = 0; qcopy(this.owedQ, IDENT); this.key = ''; }

  /** true while a hand-over's step is still being let go */
  get easing(): boolean { return Math.abs(this.owedP.x) + Math.abs(this.owedP.y) + Math.abs(this.owedP.z) > 1e-4 || Math.abs(this.owedQ.w) < 1 - 1e-9; }

  /**
   * One frame. `at`, `att`: the flight model's place and attitude after its last step. `vel`: her velocity over the
   * ground, m/s. `w`: her turn rate in her own axes (vec.ts), or null when the model has none to give. `held`: what the
   * model's accumulator still holds, s. `key`: a word that changes when the model that has her changes.
   */
  update(dt: number, at: V3, att: Quat, vel: V3, w: V3 | null, held: number, key: string): void {
    const T = this.T, P = this.polish;
    const h = P.between ? Math.min(Math.max(held, 0), T.step) : 0;
    const x = at.x + vel.x * h, y = at.y + vel.y * h, z = at.z + vel.z * h;
    qcopy(_q, att);
    if (h > 0 && w) qIntegrate(_q, w.x, w.y, w.z, h);
    if (P.handover && this.ready && key !== this.key) {
      // where she would have been drawn this frame had nothing changed hands, against where she is to be drawn now
      const ox = this.p.x + this.lastV.x * dt - x, oy = this.p.y + this.lastV.y * dt - y, oz = this.p.z + this.lastV.z * dt - z;
      qmul(_c, this.q, qconj(_c, _q)); qnorm(_c);
      const turn = 2 * Math.atan2(Math.hypot(_c.x, _c.y, _c.z), Math.abs(_c.w));
      if (Math.hypot(ox, oy, oz) <= T.maxStep && turn <= T.maxTurn) { this.owedP.x = ox; this.owedP.y = oy; this.owedP.z = oz; qcopy(this.owedQ, _c); }
      else { this.owedP.x = this.owedP.y = this.owedP.z = 0; qcopy(this.owedQ, IDENT); }
    } else if (!P.handover) { this.owedP.x = this.owedP.y = this.owedP.z = 0; qcopy(this.owedQ, IDENT); }
    else {
      const k = Math.pow(0.5, dt / T.hEase);
      this.owedP.x *= k; this.owedP.y *= k; this.owedP.z *= k;
      qslerp(this.owedQ, IDENT, this.owedQ, k);
      if (Math.abs(this.owedP.x) + Math.abs(this.owedP.y) + Math.abs(this.owedP.z) < 1e-5) this.owedP.x = this.owedP.y = this.owedP.z = 0;
      if (Math.abs(this.owedQ.w) > 1 - 1e-10) qcopy(this.owedQ, IDENT);
    }
    this.key = key; this.ready = true;
    this.p.x = x + this.owedP.x; this.p.y = y + this.owedP.y; this.p.z = z + this.owedP.z;
    qnorm(qmul(this.q, this.owedQ, _q));
    this.lastV.x = vel.x; this.lastV.y = vel.y; this.lastV.z = vel.z;
  }
}
