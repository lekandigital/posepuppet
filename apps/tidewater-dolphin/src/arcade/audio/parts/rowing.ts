// Oars: catch, drive, release, the run of the hull, the puddles left behind.
//
// Prompt 03 publishes the three moments of a stroke (REQUESTS.md, 2026-12-09):
//   row:catch     the frame the working blades go in                     oar.catch
//   (the drive)   telemetry `wet` while a blade is in the water          oar.swirl (a loop, up while wet)
//   row:release   the frame the blades come out, with the hull's speed   oar.release, then two puddles astern
//   stroke        the stroke was COUNTED (about 0.4 s after the release for a body): the confirmation,
//                 on the music's pulse like the dolphin's kick           move.kick, a little higher
// A stroke the tracker rejects still has its catch and release and no `stroke`: the blades' sounds
// follow the first two, and only the confirmation follows `stroke`.
// The hull's own run is telemetry `u`, metres a second along the keel.                   oar.hull

import { clamp, follow, smoothstep } from '../acoustics';
import { Loop } from '../graph/core';
import { MIX } from '../mix';
import { num, str, type Data, type Deps, type Part } from '../driver';

export class Rowing implements Part {
  private on = false;
  private wanted = false;
  private swirl: Loop | null = null;
  private hull: Loop | null = null;
  private gSwirl = 0; private gHull = 0;
  private force = 0.6;
  private tier = 0;
  private strokes = 0;

  constructor(private d: Deps) {}

  onEvent(type: string, e: Data): void {
    const d = this.d;
    switch (type) {
      case 'craft:board':
        if (str(e, 'kind') !== 'row') break;
        this.wanted = true;
        void d.bank.load('rowing').then(() => {
          if (!this.wanted || this.on) return;
          this.on = true;
          const when = d.core.ctx.currentTime + 0.05;
          if (d.bank.has('oar.swirl')) { this.swirl = new Loop(d.core, d.bank, 'oar.swirl', d.core.air, MIX.swirl); this.swirl.start(when, d.rnd()); }
          if (d.bank.has('oar.hull')) { this.hull = new Loop(d.core, d.bank, 'oar.hull', d.core.air, MIX.hullRun); this.hull.start(when, d.rnd()); }
        });
        break;
      case 'craft:leave':
        if (!this.wanted) break;
        this.wanted = false; this.on = false;
        this.swirl?.stop(0.3); this.hull?.stop(0.5); this.swirl = null; this.hull = null; this.gSwirl = 0; this.gHull = 0; this.tier = 0;
        break;
      case 'row:catch':
        if (!this.on) break;
        // the blades take the water: firmer after a hard stroke, never a splash
        d.play('oar.catch', { lufs: MIX.catch_ + 4 * (clamp(this.force, 0.2, 1.2) - 0.7), dest: d.core.air, cat: 'oar' });
        break;
      case 'row:release': {
        if (!this.on) break;
        const u = clamp(num(e, 'speed', 2), 0, 7);
        d.play('oar.release', { lufs: MIX.release + 2 * (u / 4 - 0.6), dest: d.core.air, cat: 'oar' });
        // the two puddles slide astern: heard a moment later, further back, at the hull's speed
        if (u > 0.6) {
          d.play('oar.puddle', { lufs: MIX.puddle, dest: d.core.air, cat: 'oar', delay: clamp(1.6 / u, 0.25, 1.2), pan: -0.45 });
          d.play('oar.puddle', { lufs: MIX.puddle - 1, dest: d.core.air, cat: 'oar', delay: clamp(1.6 / u, 0.25, 1.2) + 0.07, pan: 0.45 });
        }
        break;
      }
      case 'stroke': {
        if (!this.on) break;
        this.strokes++;
        const q = clamp(num(e, 'quality', 0.7), 0, 1);
        // 03's force is the stroke's peak blade force in newtons: a full pull is a few hundred
        const f = num(e, 'force', 0);
        this.force = f > 0 ? clamp(f / 450, 0.2, 1.2) : 0.5 + 0.5 * q;
        d.play(q < 0.3 ? 'move.kick.weak' : 'move.kick', { lufs: (q < 0.3 ? MIX.kickWeak : MIX.strokeTick) + 3 * (q - 0.65), cat: 'kick', rate: 1.189 + 0.02 * this.tier });
        break;
      }
      case 'row:run': {
        if (!this.on) break;
        const tier = clamp(Math.round(num(e, 'tier', 0)), 0, 3);
        if (tier > this.tier && tier >= 1) d.play(`move.tier.${tier}`, { lufs: MIX.tierUp - 1, cat: 'move' });
        else if (tier < this.tier) d.play('move.tier.down', { lufs: MIX.tierDown, cat: 'move' });
        this.tier = tier;
        break;
      }
    }
  }

  frame(dt: number): void {
    if (!this.on) return;
    const c = this.d.world.craft();
    if (!c || c.kind !== 'row') return;
    const u = Math.abs(num(c.t, 'u', 0));
    const wet = !!c.t.wet;
    // the drive: water working round a loaded blade. It rises in a tenth of a second and falls as fast.
    this.gSwirl = follow(this.gSwirl, wet ? clamp(0.45 + 0.55 * this.force, 0, 1.1) : 0, dt, wet ? 0.07 : 0.1);
    this.swirl?.gain(this.gSwirl, 0.04); this.swirl?.rate(0.9 + 0.2 * this.force, 0.2);
    // the run of the hull: a thin hiss that comes with speed and carries between strokes
    this.gHull = follow(this.gHull, smoothstep(0.3, 4.5, u), dt, 0.35);
    this.hull?.gain(this.gHull, 0.08); this.hull?.rate(0.85 + 0.35 * clamp(u / 5, 0, 1.2), 0.2);
  }

  state(): Record<string, unknown> { return this.on ? { swirl: Math.round(this.gSwirl * 100) / 100, hull: Math.round(this.gHull * 100) / 100, strokes: this.strokes, tier: this.tier } : { on: false }; }
}
