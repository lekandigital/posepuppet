// One aircraft's engine as sound: the model's numbers (./model.ts) applied to loops.
//
//   pull loops ──┐
//   coast loops ─┼→ exhaust → low-pass (opens with load and speed) ─┬→ sum → width → placed → air
//   (the M.C.72's second half: the same loops again, a fraction of a percent off)
//                └→ 150 Hz low-pass → rumble (cockpit: the airframe) ┤
//   motor loops (turning, not firing) ───────────────────────────────┤
//   prop loops (the blade rate), cross loops (M.C.72: the blades crossing) ─┤
//   charge loops (the supercharger) ─────────────────────────────────┘
//
// Every loop of every family starts at the same instant from crank angle zero and plays at
// (speed now ÷ the speed it was made at), so they stay locked to each other for as long as the
// engine exists; only gains change. The loops, their speeds and the engine's figures all come
// from the manifest: nothing here names an aircraft.

import { clamp } from '../acoustics';
import { Loop, type Bank, type Core, Param } from '../graph/core';
import { Placed, Width, type Listener } from '../graph/placed';
import type { Vec3 } from '../acoustics';
import { DEFAULT_TRIMS, engineStep, familyMix, newEngineState, type EngineFigures, type EngineInput, type EngineOut, type EngineState, type EngineTrims, type FamilyMix } from './model';

export type Family = 'pull' | 'coast' | 'motor' | 'prop' | 'cross' | 'charge';

/** target loudness (LUFS) of each family at full speed, full load, from its reference place */
export const ENGINE_MIX: Record<Family, number> = { pull: -15, coast: -15, motor: -22, prop: -18, cross: -21, charge: -25 };

interface Set { revs: number[]; loops: Loop[]; mix: FamilyMix; second?: Loop[] }

/** per-aircraft character that is not a figure: how the two views differ, and whether there are two engines */
export interface EngineCharacter {
  trims: EngineTrims;
  /** two engines in tandem that are not locked to each other (the Fiat AS.6): the second runs this
   *  fraction faster or slower, wandering slowly between the two bounds */
  twin?: { min: number; max: number; periodS: number };
  /** metres at which the outside mix is at its own level (about the chase camera's distance) */
  refM: number;
}

export const CHARACTER: Record<string, EngineCharacter> = {
  // the nacelle is on struts above and behind the pilot's head: the propeller is close in the cockpit
  m33: { trims: { ...DEFAULT_TRIMS, prop: [-1, 0], exhaust: [0, -3] }, refM: 14 },
  // stub exhausts a metre or two ahead of the pilot, the big slow airscrew further off
  s6b: { trims: { ...DEFAULT_TRIMS, prop: [-6, 0], exhaust: [1, -3], charge: [-2, -7] }, refM: 14 },
  // two engines ahead of the pilot; the two were not mechanically locked
  mc72: { trims: { ...DEFAULT_TRIMS, prop: [-5, 0], exhaust: [1, -3], charge: [-3, -7] }, twin: { min: 0.0025, max: 0.009, periodS: 23 }, refM: 14 },
};

export class EngineVoice {
  readonly state: EngineState = newEngineState();
  readonly placed: Placed;
  private width: Width;
  private sum: GainNode; private exhaust: GainNode; private exLp: BiquadFilterNode; private rumbleLp: BiquadFilterNode; private rumble: GainNode;
  private exHz: Param; private rumbleGain: Param;
  private sets = new Map<Family, Set>();
  private t = 0;
  private roughPhase = 0;
  private twinNow = 0;
  private levels: Record<Family, number> | null = null;
  out: EngineOut | null = null;
  readonly figures: EngineFigures;
  private disposed = false;
  private nodes = 0;

  /**
   * @param onlyRev a light voice for an aircraft that is not the player's (a ghost on the course):
   *                only the firing loops and the propeller, and only those made near this speed
   */
  constructor(private core: Core, bank: Bank, readonly craft: string, figures: EngineFigures, private character: EngineCharacter = CHARACTER[craft] ?? { trims: DEFAULT_TRIMS, refM: 14 }, onlyRev?: number) {
    this.figures = figures;
    const ctx = core.ctx;
    this.placed = new Placed(core, character.refM);
    this.width = new Width(core);
    this.sum = ctx.createGain(); this.exhaust = ctx.createGain(); this.rumble = ctx.createGain(); this.rumble.gain.value = 0;
    this.exLp = ctx.createBiquadFilter(); this.exLp.type = 'lowpass'; this.exLp.Q.value = 0.6; this.exLp.frequency.value = 3000;
    this.rumbleLp = ctx.createBiquadFilter(); this.rumbleLp.type = 'lowpass'; this.rumbleLp.Q.value = 0.7; this.rumbleLp.frequency.value = 150;
    this.exhaust.connect(this.exLp); this.exLp.connect(this.sum);
    this.exhaust.connect(this.rumbleLp); this.rumbleLp.connect(this.rumble); this.rumble.connect(this.sum);
    this.sum.connect(this.width.input); this.width.output.connect(this.placed.input);
    this.exHz = new Param(this.exLp.frequency, ctx, 1e-3); this.rumbleGain = new Param(this.rumble.gain, ctx);
    this.nodes = 5; core.census.nodes += this.nodes;

    const group = `engine:${craft}`;
    const when = ctx.currentTime + 0.06;
    for (const fam of ['pull', 'coast', 'motor', 'prop', 'cross', 'charge'] as Family[]) {
      if (onlyRev !== undefined && (fam === 'coast' || fam === 'motor')) continue;
      const near = (id: string): boolean => { if (onlyRev === undefined) return true; const q = Number(bank.entry(id)!.meta!.rev) / onlyRev; return q > 1 / 1.45 && q < 1.45; };
      const ids = bank.ids(group).filter((id) => bank.entry(id)!.meta?.family === fam && bank.has(id) && near(id))
        .sort((a, b) => Number(bank.entry(a)!.meta!.rev) - Number(bank.entry(b)!.meta!.rev));
      if (!ids.length) continue;
      const dest = fam === 'pull' || fam === 'coast' ? this.exhaust : this.sum;
      const revs = ids.map((id) => Number(bank.entry(id)!.meta!.rev));
      const loops = ids.map((id) => new Loop(core, bank, id, dest, ENGINE_MIX[fam]));
      const set: Set = { revs, loops, mix: { gain: revs.map(() => 0), rate: revs.map(() => 1) } };
      // the second engine (and its propeller): the same loops, begun a third of the way round, run a shade off
      if (character.twin && (fam === 'pull' || fam === 'coast' || fam === 'prop')) set.second = ids.map((id) => new Loop(core, bank, id, dest, ENGINE_MIX[fam] - 3));
      for (const l of loops) l.start(when);
      if (set.second) for (const l of set.second) l.start(when, 0.37);
      this.sets.set(fam, set);
    }
  }

  get ready(): boolean { return this.sets.has('pull') || this.sets.has('coast'); }
  has(f: Family): boolean { return this.sets.has(f); }

  /** one frame: the telemetry, where she is and how she moves, and the listener */
  update(dt: number, input: EngineInput, pos: Vec3, vel: Vec3, l: Listener, masterTrim = 1): EngineOut {
    this.t += dt;
    const o = engineStep(this.state, input, dt, this.character.trims, this.sets.has('charge'));
    this.out = o;
    this.placed.update(pos, vel, l, this.state.cockpit);
    const dop = this.placed.rate;
    // a rough engine: its level wanders a little, slowly and unevenly (never a tremolo)
    this.roughPhase += dt * (2.1 + 1.3 * Math.sin(this.t * 0.37));
    const wob = 1 - o.rough * 0.35 * (0.5 + 0.5 * Math.sin(this.roughPhase) * Math.sin(this.roughPhase * 0.618 + 1));
    const tw = this.character.twin;
    if (tw) this.twinNow = tw.min + (tw.max - tw.min) * (0.5 + 0.5 * Math.sin((this.t / tw.periodS) * 2 * Math.PI));
    const level: Record<Family, number> = { pull: o.pull * wob, coast: o.coast * wob, motor: o.motor, prop: o.prop, cross: o.prop, charge: o.charge };
    this.levels = level;
    for (const [fam, set] of this.sets) {
      familyMix(set.revs, o.rev, set.mix);
      const twin = set.second ? Math.SQRT1_2 : 1;
      // the blades' crossing sounds at the sum of the two propellers' rates: half the difference above the first
      const famRate = fam === 'cross' ? 1 + this.twinNow / 2 : 1;
      for (let i = 0; i < set.loops.length; i++) {
        const g = set.mix.gain[i] * level[fam] * masterTrim;
        set.loops[i].gain(g * twin, 0.035);
        set.loops[i].rate(set.mix.rate[i] * dop * famRate, 0.03);
        if (set.second) {
          set.second[i].gain(g * twin, 0.035);
          set.second[i].rate(set.mix.rate[i] * dop * (1 + this.twinNow), 0.03);
        }
      }
    }
    this.exHz.to(o.exhaustHz, 0.06);
    this.rumbleGain.to(o.rumble, 0.1);
    this.width.set(o.width, 0.12);
    return o;
  }

  /** the largest pitch shift any sounding loop is under now, as a ratio (for the state block and tests) */
  get stretch(): number {
    let w = 1;
    // only what can be heard counts: a family whose own level is nothing is not being stretched for anyone
    for (const [fam, set] of this.sets) { if ((this.levels?.[fam] ?? 0) < 0.02) continue; for (let i = 0; i < set.revs.length; i++) if (set.mix.gain[i] > 0.05) w = Math.max(w, set.mix.rate[i] > 1 ? set.mix.rate[i] : 1 / set.mix.rate[i]); }
    return clamp(w, 1, 99);
  }

  dispose(fade = 0.25): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const set of this.sets.values()) { for (const l of set.loops) l.stop(fade); if (set.second) for (const l of set.second) l.stop(fade); }
    this.sets.clear();
    const drop = (): void => {
      try { this.sum.disconnect(); this.exhaust.disconnect(); this.exLp.disconnect(); this.rumbleLp.disconnect(); this.rumble.disconnect(); } catch { /* */ }
      this.width.dispose(); this.placed.dispose();
      this.core.census.nodes -= this.nodes; this.nodes = 0;
    };
    // the graph is let go once the loops have faded (a frame-driven caller may call finish() itself)
    this.finish = drop;
    this.finishAt = this.core.ctx.currentTime + fade + 0.1;
  }

  private finish: (() => void) | null = null;
  private finishAt = 0;

  /** call each frame after dispose(): frees the graph when the fade is over. True when done. */
  reap(): boolean {
    if (!this.finish) return this.disposed;
    if (this.core.ctx.currentTime < this.finishAt) return false;
    this.finish(); this.finish = null;
    return true;
  }
}
