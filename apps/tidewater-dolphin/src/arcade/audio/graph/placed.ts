// A source that is somewhere in the world: it falls away with distance, loses its top end to the
// air, sits where it is between the ears, and shifts in pitch as it passes (acoustics.ts has the
// laws; this file only applies them to nodes). Engines, ghost aircraft, a boat, the pod, a wing:
// anything placed plays into `input` and multiplies its playback rates by `rate`.

import { airCutoffHz, behindOf, clamp, distanceGain, dopplerRate, panOf, type Vec3 } from '../acoustics';
import { Param, type Core } from './core';

/** the listener, as the engine is told about it each frame (the kernel's seam gives position and
 *  water only; direction and velocity are taken from the game's camera: see module.ts) */
export interface Listener {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** forward, in the horizontal plane */
  fx: number; fz: number;
  underwater: boolean;
  depth: number;
}

export const ZERO: Vec3 = { x: 0, y: 0, z: 0 };

/** stereo width: 1 leaves a stereo signal as it is, 0 folds it to the middle */
export class Width {
  readonly input: GainNode;
  readonly output: ChannelMergerNode;
  private direct: Param[]; private cross: Param[];
  private nodes: AudioNode[] = [];

  constructor(private core: Core) {
    const ctx = core.ctx;
    this.input = ctx.createGain();
    this.input.channelCount = 2; this.input.channelCountMode = 'explicit'; this.input.channelInterpretation = 'speakers';
    const split = ctx.createChannelSplitter(2);
    this.output = ctx.createChannelMerger(2);
    this.input.connect(split);
    const g = [0, 1, 2, 3].map(() => ctx.createGain());
    split.connect(g[0], 0); g[0].connect(this.output, 0, 0); // L to L
    split.connect(g[1], 1); g[1].connect(this.output, 0, 1); // R to R
    split.connect(g[2], 0); g[2].connect(this.output, 0, 1); // L to R
    split.connect(g[3], 1); g[3].connect(this.output, 0, 0); // R to L
    this.direct = [new Param(g[0].gain, ctx), new Param(g[1].gain, ctx)];
    this.cross = [new Param(g[2].gain, ctx), new Param(g[3].gain, ctx)];
    this.nodes = [this.input, split, this.output, ...g];
    core.census.nodes += this.nodes.length;
    this.set(1);
  }

  set(w: number, tau = 0.1): void {
    const x = clamp(w, 0, 1), d = (1 + x) / 2, c = (1 - x) / 2;
    for (const p of this.direct) p.to(d, tau);
    for (const p of this.cross) p.to(c, tau);
  }

  dispose(): void {
    for (const n of this.nodes) { try { n.disconnect(); } catch { /* */ } }
    this.core.census.nodes -= this.nodes.length;
    this.nodes = [];
  }
}

export class Placed {
  readonly input: GainNode;
  private lp: BiquadFilterNode;
  private pan: StereoPannerNode | null;
  private gain: Param; private hz: Param; private panP: Param | null;
  /** what a source here must multiply its playback rate by (the pitch of something passing) */
  rate = 1;
  /** metres to the listener at the last update */
  distance = 0;
  /**
   * For the craft the player has in hand: inside this distance she is heard at her own level. The chase camera's
   * distance is framing, not a place to listen from: the game's own camera sits 17 m behind an aircraft on the water
   * and 30 to 37 m behind her in flight (measured in the first sortie played in the game), and by the law of distance
   * that took 8 dB off the player's own engine exactly when she was flying. Beyond it the law goes on from here.
   * 0 (the default): a thing in the world, heard by the law from its own reference distance.
   */
  holdM = 0;
  private count = 0;

  /**
   * @param refM  the distance at which a sound here plays at its own level (it is never louder than that)
   * @param rolloff 1 for a point (6 dB a doubling); nearer 0.6 for something long
   */
  constructor(private core: Core, private refM: number, private rolloff = 1, dest: AudioNode = core.air) {
    const ctx = core.ctx;
    this.input = ctx.createGain();
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.Q.value = 0.5;
    this.input.connect(this.lp);
    this.pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (this.pan) { this.lp.connect(this.pan); this.pan.connect(dest); } else this.lp.connect(dest);
    this.gain = new Param(this.input.gain, ctx); this.hz = new Param(this.lp.frequency, ctx, 1e-3);
    this.panP = this.pan ? new Param(this.pan.pan, ctx, 1e-3) : null;
    this.count = this.pan ? 3 : 2;
    core.census.nodes += this.count;
  }

  /**
   * @param inside 0..1: the listener is aboard the source (the cockpit): no distance, no pan, no shift
   */
  update(src: Vec3, vel: Vec3, l: Listener, inside = 0): void {
    const d = Math.hypot(src.x - l.x, src.y - l.y, src.z - l.z);
    this.distance = d;
    const out = 1 - clamp(inside, 0, 1);
    const ref = Math.max(this.refM, this.holdM);
    const g = 1 - out + out * distanceGain(d, ref, this.rolloff);
    // the air between: counted from the edge of the held distance, so that her top end is not closed by the framing either
    const dAir = d <= ref ? Math.min(d, this.refM) : this.refM + (d - ref);
    const behind = behindOf(src, l, l.fx, l.fz);
    // the air's low-pass, a little lower for something behind the head; open when aboard
    const hz = 20000 * (1 - out) + out * airCutoffHz(dAir) * (1 - 0.3 * behind);
    this.gain.to(g, 0.05);
    this.hz.to(clamp(hz, 350, 20000), 0.08);
    this.panP?.to(out * panOf(src, l, l.fx, l.fz, Math.max(this.refM * 0.25, 1.5)) * 0.85, 0.08);
    const dop = dopplerRate(src, vel, l, { x: l.vx, y: l.vy, z: l.vz });
    this.rate = 1 + (dop - 1) * out;
  }

  dispose(): void {
    try { this.input.disconnect(); this.lp.disconnect(); this.pan?.disconnect(); } catch { /* */ }
    this.core.census.nodes -= this.count;
    this.count = 0;
  }
}
