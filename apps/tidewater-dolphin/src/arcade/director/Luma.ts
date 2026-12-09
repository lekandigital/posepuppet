// Luma — the companion dolphin — and the plain swimming body she, the pod and the ghosts share.
// Pure logic: where a swimmer is and how it is moving. director/Swimmers.js draws them.
//
// Luma swims the current a little ahead of the player's own recent pace (about ten percent, which
// is what a slightly better partner is worth: people keep going about a quarter longer beside one).
// She leads; she never pushes:
//
//   lead     ahead on the current, weaving a little, coming up for air now and then
//   wait     the player has stopped or fallen back: she idles where she is, turned toward them
//   return   the player has left the current: she comes back to them, then leads off again
//   station  an event has given her a place (at the head of the pod, pacing a par)
//   leap     the player left the water, so she does; or she is showing how
//
// She does not speak, and she is never in the way: she keeps ahead and to one side of the line the
// camera looks down.

import { pointAlong, project, projectNear, type Pt } from './bay';

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export interface SwimPose { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; airborne: boolean; kickRate: number }

/** a body that swims toward where it is told, with a turning circle and a top speed (no physics beyond that) */
export class SwimBody {
  x = 0; y = -1.4; z = 0; yaw = 0; pitch = 0; roll = 0; speed = 0;
  airborne = false;
  private vy = 0;
  private yawRate = 0;
  /** water under the surface the body keeps to unless told otherwise */
  cruiseDepth = 1.4;
  maxSpeed = 7.5;
  turnRate = 2.4;

  place(x: number, z: number, yaw: number, depth = this.cruiseDepth): void {
    this.x = x; this.z = z; this.yaw = yaw; this.y = -depth; this.speed = 0; this.pitch = 0; this.roll = 0; this.airborne = false; this.vy = 0;
  }

  /** leave the water (a leap of about `height` metres) */
  leap(height = 2): void {
    if (this.airborne) return;
    this.airborne = true;
    this.vy = Math.sqrt(2 * 7.5 * Math.max(0.4, height + Math.max(0, -this.y)));
    // (a leap needs way on; a breath at the surface does not)
    if (height >= 1) this.speed = Math.max(this.speed, 4.5);
  }

  /** swim toward a point at up to `want` m/s, at `depth` metres under the surface */
  chase(dt: number, tx: number, tz: number, want: number, depth = this.cruiseDepth, waterH = 0, canGo: (x: number, z: number) => boolean = () => true): void {
    if (dt <= 0) return;
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    const aim = d > 0.3 ? Math.atan2(dx, dz) : this.yaw;
    const err = wrap(aim - this.yaw);
    const rate = clamp(err * 3.2, -this.turnRate, this.turnRate);
    this.yawRate += (rate - this.yawRate) * Math.min(1, dt * 6);
    this.yaw = wrap(this.yaw + this.yawRate * dt);
    // slow for a tight turn and on arriving
    const target = clamp(Math.min(want, d * 1.4 + 0.4), 0, this.maxSpeed) * (1 - Math.min(0.55, Math.abs(err) * 0.4));
    this.speed += clamp(target - this.speed, -5 * dt, 3.5 * dt);
    const nx = this.x + Math.sin(this.yaw) * this.speed * dt, nz = this.z + Math.cos(this.yaw) * this.speed * dt;
    if (canGo(nx, nz)) { this.x = nx; this.z = nz; } else { this.speed *= 0.6; this.yaw = wrap(this.yaw + 1.6 * dt); }
    if (this.airborne) {
      this.vy -= 7.5 * dt;
      this.y += this.vy * dt;
      this.pitch = clamp(-Math.atan2(this.vy, Math.max(this.speed, 1.5)), -1.2, 1.2);
      if (this.y < waterH - 0.5 && this.vy < 0) { this.airborne = false; this.vy = 0; }
    } else {
      const ty = waterH - depth;
      const vy = clamp((ty - this.y) * 1.8, -3.2, 3.2);
      this.y += vy * dt;
      this.pitch += (clamp(-Math.atan2(vy, Math.max(this.speed, 1.2)), -0.8, 0.8) - this.pitch) * Math.min(1, dt * 4);
    }
    this.roll += (clamp(this.yawRate * 0.45, -0.7, 0.7) - this.roll) * Math.min(1, dt * 5);
  }

  pose(): SwimPose {
    return { x: this.x, y: this.y, z: this.z, yaw: this.yaw, pitch: this.pitch, roll: this.roll, speed: this.speed, airborne: this.airborne, kickRate: clamp(this.speed / 3.2, 0, 2.2) };
  }
}

/** 'bide': the player is out of the water (in the air, or over land) and she bides where they left it */
export type LumaMode = 'lead' | 'wait' | 'return' | 'station' | 'idle' | 'bide';

export interface LumaInput {
  dt: number;
  player: { x: number; y: number; z: number; speed: number; airborne: boolean; kind?: string };
  /** the current ahead of the player (null: there is none, she keeps company) */
  line: Pt[] | null;
  /** the surface height where she is */
  waterH: number;
  canGo(x: number, z: number): boolean;
  /** the easy stretch in hand is a rest: she takes it easy, and shows that it is one */
  resting?: boolean;
  /** hold at the end of the line (a gate that is not open yet): she plays there */
  holdAtEnd?: boolean;
  /** The player is not in the water (flying, or over land): she bides about here, where they left
   *  it, and is there when they come back. She never chases something she cannot reach. */
  waitAt?: Pt | null;
}

export class Luma {
  readonly body = new SwimBody();
  /** Her own top speed. She has to be able to lead a player at full stretch: the dolphin holds 9 m/s in
   *  a burst, and a body that tops out at the shared 7.5 m/s is left behind without limit (measured:
   *  53 m astern after a minute beside a player at 8 m/s, 130 m at 9). */
  static readonly TOP_SPEED = 11;
  mode: LumaMode = 'idle';
  /** the player's recent pace, m/s (what "ten percent ahead" is ten percent of) */
  pace = 3.6;
  private sL = 0;
  private stationT: { x: number; z: number; yaw: number; speed: number; depth: number } | null = null;
  private breathT = 6;
  private awayT = 0;
  private playT = 0;
  private bideT = 0;
  /** the place she is making for (in the world), while she leads or waits */
  private making: Pt | null = null;
  private weave = 0;
  private demoQ: { kind: 'leap' | 'dive'; t: number }[] = [];
  private lastAir = false;
  /** how far ahead of the player she likes to be, metres */
  lead = 8.5;
  /** which side of the current she keeps to (+1 right of the way, −1 left): set by the director, so that she is not squarely ahead */
  sideSign = 1;

  constructor() { this.body.maxSpeed = Luma.TOP_SPEED; }

  place(x: number, z: number, yaw: number): void { this.body.place(x, z, yaw); this.sL = 0; }

  station(x: number, z: number, yaw: number, speed: number, depth = 1.4): void { this.stationT = { x, z, yaw, speed, depth }; }
  release(): void { this.stationT = null; }

  /** show a move: a leap now, or a dive and a rise */
  show(kind: 'leap' | 'dive'): void { if (this.demoQ.length < 3) this.demoQ.push({ kind, t: 0 }); }

  update(i: LumaInput): void {
    const b = this.body, p = i.player, dt = i.dt;
    if (dt <= 0) return;
    // (what she leads by is a swimmer's pace, or a rowed boat's: a body in the air is not a fast swimmer)
    const onWater = !i.waitAt && (p.kind === undefined || p.kind === 'swim' || p.kind === 'row');
    if (onWater && p.speed > 1.2 && !p.airborne) this.pace += (clamp(p.speed, 1.5, 9) - this.pace) * Math.min(1, dt / 6);
    // she leaps when the player does
    if (p.airborne && !this.lastAir && !b.airborne && Math.hypot(p.x - b.x, p.z - b.z) < 60) b.leap(1.6 + Math.max(0, p.y) * 0.5);
    this.lastAir = p.airborne;
    this.weave += dt;
    let depth = 0.95 + 0.35 * Math.sin(this.weave * 0.7);
    // a breath at the surface now and then (a low arc), more often when there is nothing else going on
    this.breathT -= dt;
    if (this.breathT <= 0 && !b.airborne && this.mode !== 'station') { b.leap(0.5); this.breathT = 9 + ((this.weave * 7.3) % 7); }
    // a move being shown
    const demo = this.demoQ[0];
    if (demo) {
      demo.t += dt;
      if (demo.kind === 'leap') { if (!b.airborne && demo.t < 0.2) b.leap(2.6); if (demo.t > 2.2) this.demoQ.shift(); }
      else { depth = demo.t < 2.4 ? 6.5 : depth; if (demo.t > 2.4 && demo.t < 2.6 && !b.airborne) b.leap(2.2); if (demo.t > 4.6) this.demoQ.shift(); }
    }

    if (this.stationT) {
      this.mode = 'station';
      const s = this.stationT;
      const d = Math.hypot(s.x - b.x, s.z - b.z);
      // ahead of the spot by a touch so that she arrives moving, not stopped. Inside six metres she closes
      // the faster the further she still is (with a flat 0.4 m/s to spare she took a quarter of a minute
      // over the last few metres to a station moving at 4 m/s, and was 4 m off it after ten seconds).
      b.chase(dt, s.x + Math.sin(s.yaw) * 2, s.z + Math.cos(s.yaw) * 2, d > 6 ? Math.max(s.speed * 1.6, 5.5) : s.speed + 0.4 + d * 0.27, s.depth, i.waterH, i.canGo);
      return;
    }
    if (i.waitAt) {
      // slow circles a few metres across, about where the player left the water
      this.mode = 'bide';
      this.bideT += dt;
      const a = this.bideT * 0.3, r = 5;
      // (unhurried once she is there; she comes back to the place briskly if she is not)
      const off = Math.hypot(i.waitAt.x - b.x, i.waitAt.z - b.z);
      b.chase(dt, i.waitAt.x + Math.sin(a) * r, i.waitAt.z + Math.cos(a) * r, off > 9 ? Math.min(6, 1.6 + off * 0.3) : 1.6, depth, i.waterH, i.canGo);
      this.awayT = 0;
      return;
    }
    const dP = Math.hypot(p.x - b.x, p.z - b.z);
    if (!i.line || i.line.length < 2) {
      // no current: she keeps company, off the player's bow
      this.mode = 'idle';
      b.chase(dt, p.x + Math.sin(this.weave * 0.23) * 9, p.z + Math.cos(this.weave * 0.23) * 9, dP > 14 ? this.pace * 1.15 : 1.5, depth, i.waterH, i.canGo);
      return;
    }
    const pr = project(i.line, p);
    const len = lineLength2(i.line);
    // the player has left the current, or is going the other way: come back for them
    const strayed = pr.off > 34;
    this.awayT = strayed ? this.awayT + dt : Math.max(0, this.awayT - dt * 2);
    if (this.awayT > 3.5) {
      // The player has left the current. She comes to them, and then keeps them company on the side
      // the current lies, until they come back to it. (As first written she led off again as soon
      // as she reached them, and so went to and fro between a player who stayed away and the current.)
      this.mode = 'return';
      const near = pointAlong(i.line, pr.s);
      const dx = near.x - p.x, dz = near.z - p.z, d = Math.hypot(dx, dz) || 1;
      const tx = p.x + (dx / d) * 8, tz = p.z + (dz / d) * 8;
      b.chase(dt, tx, tz, Math.hypot(tx - b.x, tz - b.z) > 10 ? Math.max(5.5, this.pace * 1.3) : Math.max(p.speed, 1.2), depth, i.waterH, i.canGo);
      this.sL = pr.s;
      return;
    }
    // (her body trails the point she is making for by about 0.7 s of swimming: the point is set that much further on,
    // so that she is `lead` metres ahead at a gentle pace and at a burst alike)
    const lead = this.lead + clamp(p.speed, 0, 10) * 0.72;
    // The line is cut afresh from the player every frame, so "so many metres up it" names a different
    // place each time. The point she is making for is a PLACE: it is found again on today's line (near
    // where it was, for a way that winds back beside itself). Coming to the line from elsewhere (the
    // start, a station, a return), it is where she is if that is about where she should be, and
    // otherwise where she should be. As first written the measure was simply kept, which carried the
    // point forward with the player: a Luma who began well ahead stayed 43 m ahead for the whole of a
    // warm-up, out of sight (measured 2026-12-09), and her first place was taken from the nearest part
    // of the whole line, which on a winding way could be 50 m up it.
    const fresh = this.mode !== 'lead' && this.mode !== 'wait';
    if (fresh || !this.making) this.sL = clamp(projectNear(i.line, b, pr.s + lead, lead + 6, lead + 8).s, pr.s, pr.s + lead + 8);
    else this.sL = projectNear(i.line, this.making, this.sL, 14, 14).s;
    const ahead = this.sL - pr.s;
    const easy = i.resting ? 0.85 : 1;
    const stopped = p.speed < 0.9;
    // How fast that place moves up the current. Short of her lead: faster than the player (a tenth
    // faster than their pace at least, and enough to make the lead up in about three seconds: she took
    // 28 s to draw level with a swimmer who came back to the water 22 m up the current). A little
    // beyond her lead: a little slower than they swim, so that it eases back to it. Well beyond it:
    // hardly at all, so that they come up to her.
    const v = ahead < lead ? Math.max(this.pace * 1.1 * easy, p.speed + (lead - ahead) * (i.resting ? 0.15 : 0.35), 2.4) : stopped ? 0 : ahead < lead + 8 ? p.speed * (1 - 0.25 * ((ahead - lead) / 8)) : 0.4;
    this.sL = clamp(this.sL + v * dt, pr.s - 4, len);
    this.mode = stopped || ahead > lead + 8 ? 'wait' : 'lead';
    const waiting = this.mode === 'wait';
    const at = pointAlong(i.line, this.sL);
    this.making = { x: at.x, z: at.z };
    const atEnd = this.sL >= len - 1.5;
    if (atEnd && i.holdAtEnd) {
      // the gate is not open yet: she circles it and plays, so there is something to watch
      this.playT += dt;
      const r = 7, a = this.playT * 0.55;
      if (this.playT % 6 < dt && !b.airborne) b.leap(1.8);
      b.chase(dt, at.x + Math.sin(a) * r, at.z + Math.cos(a) * r, 3.4, depth, i.waterH, i.canGo);
      return;
    }
    this.playT = 0;
    // a little to one side of the line, so she is never squarely in front of the camera
    const side = this.sideSign * (3.4 + 0.7 * Math.sin(this.weave * 0.5));
    const tx = at.x + Math.cos(at.psi) * side, tz = at.z - Math.sin(at.psi) * side;
    if (waiting && Math.hypot(tx - b.x, tz - b.z) < 3) {
      // idle where she is, turned back toward the player
      b.chase(dt, b.x + (p.x - b.x) * 0.05, b.z + (p.z - b.z) * 0.05, 0.5, depth, i.waterH, i.canGo);
    } else {
      // well short of where she should be (the player came back ahead of her): she sprints, up to her own top speed
      const gap = Math.hypot(tx - b.x, tz - b.z);
      b.chase(dt, tx, tz, gap > this.lead ? Math.min(Luma.TOP_SPEED, Math.max(v * 1.25, p.speed + 1.5 + gap * 0.25)) : Math.max(v * 1.25, 2.2), depth, i.waterH, i.canGo);
    }
  }
}

function lineLength2(pts: Pt[]): number {
  let s = 0;
  for (let k = 1; k < pts.length; k++) s += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z);
  return s;
}
