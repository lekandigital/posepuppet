// The verb's moves: one sound for each row of the feedback table (CORE_GAMEPLAY_LOOP section 4),
// started in the same call that hears the event. Prompt 01 publishes the events; this file only
// answers them.
//
//   kick            a soft low beat (a weak one: a duller tick)             move.kick / move.kick.weak
//   surge:tier      a rising chime going up, a soft step going down         move.tier.1..3 / move.tier.down
//   dive:start      the world's sound closes in, a low press of water       (Core.closeIn) + move.dive
//   coil:full       a held tone, until the stand                            move.coil
//   burst           a rush that rises with power                            move.burst
//   air:start       the surface tears                                       water.tear   (a skip: move.hop)
//   air:apex        near-silence: world and music drop for a breath         (ducks) + move.apex, very quiet
//   entry           clean: a neat stitch of water. flat: a slap             water.entry.clean / water.entry.flat
//   porpoise        a skip, and its landing 0.72 s later (01 publishes no landing)   move.hop, water.hop
//   verb:run        a chain of three                                        move.run
//   trial:step      the sea trial moved on                                  move.step

import { clamp, follow } from '../acoustics';
import type { Shot } from '../graph/core';
import { MIX } from '../mix';
import { num, str, type Data, type Deps, type Part } from '../driver';

/** seconds a skip lasts (01's fixed low arc; DECISIONS.md 2026-12-09, 01-verb, item 1) */
const SKIP_S = 0.72;
/** the weakest kick that still counts as a kick and not a weak one (01's VERB.WEAK_Q) */
const WEAK_Q = 0.3;

export class Moves implements Part {
  groups = ['moves'];
  private squat = false;
  private coil: Shot | null = null;
  private tier = 0;
  private sawEntry = false;
  private kicks = 0;

  constructor(private d: Deps) {}

  onEvent(type: string, e: Data): void {
    const d = this.d;
    switch (type) {
      case 'kick': {
        const q = num(e, 'quality', 0.7);
        this.kicks++;
        if (q < WEAK_Q) d.play('move.kick.weak', { lufs: MIX.kickWeak, cat: 'kick' });
        // a better kick is a little fuller, never louder than the tier it is building
        else d.play('move.kick', { lufs: MIX.kick + 3 * (clamp(q, WEAK_Q, 1) - 0.65), cat: 'kick', rate: 1 + 0.02 * this.tier });
        break;
      }
      case 'surge:tier': {
        const tier = clamp(Math.round(num(e, 'tier', 0)), 0, 3), up = str(e, 'direction', tier > this.tier ? 'up' : 'down') === 'up';
        this.tier = tier;
        if (up && tier >= 1) d.play(`move.tier.${tier}`, { lufs: MIX.tierUp, cat: 'move' });
        else if (!up) d.play('move.tier.down', { lufs: MIX.tierDown, cat: 'move' });
        break;
      }
      case 'dive:start':
        this.squat = true;
        d.play('move.dive', { lufs: MIX.dive, cat: 'move' });
        break;
      case 'coil:full':
        this.coil?.stop(0.05);
        // nothing is gained by holding past about three seconds, and the tone does not reward it
        this.coil = d.play('move.coil', { lufs: MIX.coil, cat: 'move', attack: 0.08, maxS: 3.2 });
        break;
      case 'dive:end':
        this.squat = false;
        this.coil?.stop(0.12); this.coil = null;
        break;
      case 'burst': {
        this.squat = false;
        this.coil?.stop(0.06); this.coil = null;
        const p = clamp(num(e, 'power', 0.8), 0.5, 1.2), t = clamp(num(e, 'tier', 0), 0, 3);
        const x = (p - 0.5) / 0.7;
        d.play('move.burst', { lufs: MIX.burst + MIX.burstRange * (x - 0.6) + 1.2 * (t - 1.5), rate: 0.92 + 0.16 * x + 0.02 * t, cat: 'move' });
        break;
      }
      case 'air:start':
        if (e.hop) break; // a skip's own sound is porpoise's
        d.play('water.tear', { lufs: MIX.tear + 1.5 * (clamp(num(e, 'tier', 1), 0, 3) - 1.5), cat: 'water' });
        break;
      case 'air:apex': {
        const m = num(e, 'metres', 1);
        if (m >= 1.2) {
          // the breath at the top: everything in the world and the music steps back for about a third of a second
          d.core.duckBus('world', 14, 0.32, 0.05, 0.35);
          d.core.duckBus('music', 9, 0.32, 0.05, 0.5);
          d.play('move.apex', { lufs: MIX.apexNote + clamp(m - 2, 0, 4), cat: 'move', attack: 0.04 });
        }
        break;
      }
      case 'entry':
        this.sawEntry = true;
        if (str(e, 'kind') === 'flat') d.play('water.entry.flat', { lufs: MIX.entryFlat, cat: 'water' });
        else d.play('water.entry.clean', { lufs: MIX.entryClean, cat: 'water', rate: 1 + 0.03 * clamp(num(e, 'chain', 0), 0, 6) });
        break;
      case 'jump':
        // Keel-era: only until prompt 01's entry exists in the build
        if (!this.sawEntry) d.play('water.entry.clean', { lufs: MIX.entryClean, cat: 'water' });
        break;
      case 'porpoise':
        d.play('move.hop', { lufs: MIX.hop, cat: 'move', rate: 1 + 0.015 * clamp(num(e, 'count', 0), 0, 8) });
        d.play('water.hop', { lufs: MIX.hopLand, cat: 'water', delay: SKIP_S });
        break;
      case 'verb:run':
        d.play('move.run', { lufs: MIX.run, cat: 'move' });
        break;
      case 'trial:step':
        d.play('move.step', { lufs: MIX.step, cat: 'move' });
        break;
      case 'body:calibrated':
        if (e.summary) d.play('move.step', { lufs: MIX.step + 2, cat: 'move', rate: 1.5 });
        break;
    }
  }

  frame(dt: number): void {
    // the world closes in within about 80 ms of the squat's event and opens again more slowly
    this.d.core.closeIn = follow(this.d.core.closeIn, this.squat ? 1 : 0, dt, this.squat ? 0.03 : 0.14);
  }

  state(): Record<string, unknown> { return { squat: this.squat, tier: this.tier, kicks: this.kicks }; }
}
