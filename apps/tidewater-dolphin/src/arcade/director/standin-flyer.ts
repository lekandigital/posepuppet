// A stand-in for a body that asks nothing (02 The Current).
//
// Prompt 05 builds the real ones (a common murre, a Pteranodon, a butterfly) and registers each
// with `chapter: 0`: open to every player from the first minute. Until they exist, ?standin=flyer
// registers this instead: a plain glider with no model of its own, so that the rule "free flight
// asks nothing" can be played through the body layer and looked at. It is registered only with the
// flag, and never over a craft that already has its id. Nothing here is meant to be kept.
//
//   lean (or A / D)        turn
//   arms out (or W)        climb toward 18 m; arms in, glide at 7 m; S comes down to skim the sea
//   a wing beat            both arms out, down through the horizontal: counted as the craft's own
//                          effort (it is what makes minutes in the air active minutes)
import type { Berth, Craft, CraftCamera, CraftContext, CraftDef, CraftHelp, CraftPose, CraftSample, Vec3Like } from '../kernel/craft';
import { FLOAT } from '../world/DockSite.js';

export const FLYER_ID = 'flyer';
const CRUISE = 9, GLIDE_M = 7, HIGH_M = 18, SKIM_M = 1.2;

export class StandInFlyer implements Craft {
  readonly id = FLYER_ID;
  readonly name = 'Stand-in flyer';
  readonly kind = 'bird';
  boardRadius = 5;
  homeRadius = 20;
  boardText = 'Fly (a stand-in for the flying animals)';
  leaveText = 'Come down and be a dolphin again';
  speed = 0;
  private x = 0; private y = 0.4; private z = 0; private psi = 0; private v = 0;
  private armsWereUp = false;
  private overLand = false;
  beats = 0;

  constructor(private readonly berth: Berth) { this.moor(); }

  moor(): void { this.x = this.berth.x; this.z = this.berth.z; this.psi = this.berth.psi; this.y = 0.4; this.v = 0; this.speed = 0; }
  enter(): void { this.v = CRUISE; this.y = Math.max(this.y, 3); this.armsWereUp = false; }
  leave(): void { this.v = 0; }

  update(dt: number, ctx: CraftContext, active: boolean): void {
    if (!active) { this.y += (ctx.waterH + 0.4 - this.y) * Math.min(1, dt * 2); return; }
    const s = ctx.signal;
    let turn = (ctx.keys.down('KeyD') ? 1 : 0) - (ctx.keys.down('KeyA') ? 1 : 0);
    let want = ctx.keys.down('KeyW') ? HIGH_M : ctx.keys.down('KeyS') ? SKIM_M : GLIDE_M;
    if (s && s.confidence > 0.4) {
      turn += Math.max(-1, Math.min(1, (s.axes.leanX ?? 0) * 2.4));
      const out = s.axes.armsOut ?? 0, up = s.axes.armsRaised ?? 0;
      if (out > 0.55) want = Math.max(want, HIGH_M);
      // a wing beat: the arms come down through the horizontal after having been above it
      if (out > 0.4 && up > 0.6) this.armsWereUp = true;
      else if (this.armsWereUp && up < 0.35) { this.armsWereUp = false; this.beats++; ctx.events.push({ type: 'flap', craft: this.id, quality: 1 }); }
    }
    this.psi += Math.max(-1, Math.min(1, turn)) * 0.85 * dt;
    this.x += Math.sin(this.psi) * this.v * dt;
    this.z += Math.cos(this.psi) * this.v * dt;
    // over the sea or over the land, never through either
    const ground = ctx.terrain(this.x, this.z);
    this.overLand = ground > ctx.waterH;
    const floor = Math.max(ground, ctx.waterH);
    this.y += (floor + want - this.y) * Math.min(1, dt * 0.7);
    if (this.y < floor + 0.8) this.y = floor + 0.8;
    this.speed = this.v;
  }

  pose(): CraftPose { return { x: this.x, y: this.y, z: this.z, psi: this.psi }; }
  velocity(out: Vec3Like): Vec3Like { return out.set(Math.sin(this.psi) * this.v, 0, Math.cos(this.psi) * this.v); }
  camera(): CraftCamera { return { dist: 9, height: 2.6, lookAhead: 14, lookUp: 0.2, stiff: 2.2 }; }
  sample(): CraftSample { return { kind: 'bird', x: this.x, y: this.y, z: this.z, speed: this.v }; }
  canLeave(): { ok: boolean } { return { ok: true }; }
  help(): CraftHelp { return { title: 'Stand-in flyer', lines: [{ move: 'Lean', does: 'turn' }, { move: 'Arms out', does: 'climb' }, { move: 'Arms down through level', does: 'a wing beat' }] }; }
  status(): string { return 'flying'; }
  telemetry(): Record<string, unknown> { return { heightM: Math.round(this.y * 10) / 10, beats: this.beats, overLand: this.overLand, standIn: true }; }
}

/** the stand-in as the craft registry takes it: chapter 0, on the water off the float's west end */
export function standInFlyerDef(): CraftDef {
  const berth: Berth = { x: FLOAT.xWest - 7, z: FLOAT.z + 5, psi: 0, tie: 'none' };
  return { id: FLYER_ID, kind: 'bird', name: 'Stand-in flyer', chapter: 0, order: 90, berth, create: () => new StandInFlyer(berth) };
}
