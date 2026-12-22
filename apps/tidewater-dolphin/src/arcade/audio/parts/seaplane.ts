// The seaplanes: the engine (engine/voice.ts), the water she rides on, the wind, the airframe.
//
// Everything is read from prompt 04's telemetry (as 18-flight keeps it in the air) and from bus
// events; nothing is read from a model. A seaplane is a boat before she is an aircraft:
//
//   at the float      water lapping the floats                               sea.lap
//   taxiing           wash along the hull, the odd slap                       sea.wash, sea.slap
//   the take-off run  the slaps quicken, spray rises; on the step the wash    sea.spray, sea.slap
//                     lightens and hisses; at craft:takeoff ALL the water
//                     noise stops inside a tenth of a second (the moment),
//                     after one last light skip of the floats               sea.slap
//   alighting         the touch by speed and hardness, a skip, the run-out,   sea.touch, sea.wash
//                     the settling, and the lapping coming back
//   a mishap          one heavy fall of water and the engine gone             sea.mishap
//   a skim            (18-flight, flight:skim) too fast to alight, she brushes  sea.touch, sea.spray,
//                     the water and stays in the air: a light bright touch,     sea.slap
//                     the hiss of the water for exactly as long as she
//                     touches, quick light slaps, and at the end it is gone
//                     as at unstick. No wash: she displaces nothing.
//
// Wind is the air over the cockpit (telemetry `air.kmh`): it is the first thing to change in a dive
// and the last thing left when the engine stops.

import { clamp, dB, follow, smoothstep, type Vec3 } from '../acoustics';
import { EngineVoice } from '../engine/voice';
import { inputFromTelemetry, type EngineFigures } from '../engine/model';
import { Loop, type Shot } from '../graph/core';
import type { Listener } from '../graph/placed';
import { MIX, OWN_CRAFT_HOLD_M, QUIETER } from '../mix';
import { num, str, type CraftNow, type Data, type Deps, type Part } from '../driver';

interface Ghost { voice: EngineVoice; label: string; last: Vec3 }
const MAX_GHOSTS = 2;

export class Seaplane implements Part {
  private craft: string | null = null;
  private voice: EngineVoice | null = null;
  private leaving: EngineVoice[] = [];
  private loops = new Map<string, Loop>();
  private g = { lap: 0, wash: 0, spray: 0, windIn: 0, windOut: 0, creak: 0, flutter: 0 };
  private wet = 0;
  private slapIn = 0;
  /** 18's skim: flight:skim has said she is brushing the water (and has not yet said she is clear) */
  private skimming = false;
  /** how much of the skim's water is sounding, 0 to 1 (follows `touching`) */
  private skim = 0;
  private strain = false; private fluttering = false;
  private ticked = true;
  private tick: Shot | null = null;
  private ghosts: Ghost[] = [];
  private derived: string[] = [];
  private wanted: string | null = null;
  private drop: string[] = [];

  constructor(private d: Deps) {}

  /** where the aircraft's own sounds play: at the aircraft */
  private at(): AudioNode { return this.voice?.placed.input ?? this.d.core.air; }

  private figures(craft: string): EngineFigures | null {
    const f = this.d.bank.manifest.figures?.[craft];
    return f ? { cylinders: f.cylinders, engineRpm: f.engineRpm, propRpm: f.propRpm, blades: f.blades } : null;
  }

  private begin(craft: string): void {
    this.wanted = craft;
    const d = this.d;
    void Promise.all([d.bank.load(`engine:${craft}`), d.bank.load('seaplane')]).then(() => {
      if (this.wanted !== craft || this.craft === craft) return;
      const fig = this.figures(craft);
      if (!fig) return;
      // one aircraft's engine is about 45 MB decoded: the ones not in hand are let go (they are fetched again from
      // the browser's cache if she is boarded again)
      for (const g of d.bank.groups()) if (g.startsWith('engine:') && g !== `engine:${craft}` && d.bank.ready(g) && !this.drop.includes(g)) this.drop.push(g);
      this.craft = craft;
      this.voice = new EngineVoice(d.core, d.bank, craft, fig);
      // the craft in hand: the chase camera's distance is framing, not a listening place (a ghost keeps the law of distance)
      this.voice.placed.holdM = OWN_CRAFT_HOLD_M;
      const when = d.core.ctx.currentTime + 0.05;
      for (const [key, id, lufs] of [['lap', 'sea.lap', MIX.hullLap], ['wash', 'sea.wash', MIX.wash], ['spray', 'sea.spray', MIX.spray], ['windIn', 'wind.cockpit', MIX.windCockpit], ['windOut', 'wind.outside', MIX.windOutside], ['creak', 'air.creak', MIX.creak], ['flutter', 'air.flutter', MIX.flutter]] as [string, string, number][]) {
        if (!d.bank.has(id)) continue;
        // at the aircraft: it falls away with distance and sits where she is. Only the cockpit's wind is at the listener.
        const l = new Loop(d.core, d.bank, id, key === 'windIn' ? d.core.air : this.voice.placed.input, lufs);
        l.start(when, d.rnd());
        this.loops.set(key, l);
      }
    });
  }

  private end(): void {
    this.wanted = null;
    // The game stops the engine as the player steps off (craft:engine 'off' arrives with craft:leave), and her voice
    // ends with the stepping off. So the cooling metal, which waits for her to stop turning, was never reached in the
    // game's own flow: of every run played in the game on 2026-12-20, none started it. It is heard from the float
    // now: once, as her voice goes, if she ran this visit and has not ticked yet.
    const cooling = !!this.voice && this.voice.state.hasRun && !this.ticked;
    if (this.voice) { this.voice.dispose(0.4); this.leaving.push(this.voice); this.voice = null; }
    for (const l of this.loops.values()) l.stop(0.4);
    this.loops.clear();
    for (const k of Object.keys(this.g) as (keyof Seaplane['g'])[]) this.g[k] = 0;
    for (const gh of this.ghosts) { gh.voice.dispose(0.3); this.leaving.push(gh.voice); }
    this.ghosts = [];
    this.tick?.stop(0.3); this.tick = null;
    if (cooling) { this.ticked = true; this.tick = this.d.play('eng.tick', { lufs: MIX.tick, dest: this.d.core.air, cat: 'engine', attack: 1.5, delay: 0.5 }); }
    this.craft = null; this.strain = false; this.fluttering = false;
    this.skimming = false; this.skim = 0;
  }

  onEvent(type: string, e: Data): void {
    const d = this.d;
    switch (type) {
      case 'craft:board': if (str(e, 'kind') === 'fly') this.begin(str(e, 'craft')); break;
      case 'craft:leave': if (this.craft || this.wanted) this.end(); break;
      case 'craft:engine': {
        if (!this.craft) break;
        const st = str(e, 'state');
        if (st === 'starting') { this.tick?.stop(0.2); this.tick = null; d.play(`eng.${this.craft}.starter`, { lufs: MIX.starter, dest: this.voice?.placed.input ?? d.core.air, cat: 'engine' }); }
        else if (st === 'on') { d.play(`eng.${this.craft}.catch`, { lufs: MIX.catch, dest: this.voice?.placed.input ?? d.core.air, cat: 'engine' }); this.ticked = false; }
        break;
      }
      case 'craft:takeoff':
        // unstick: the water lets go of her. One last light skip of the floats, and then the wash, the hiss and the
        // slapping are simply gone, inside a tenth of a second. The instant is heard as what stops. (A longer sound
        // of water falling from the floats was tried on 2026-12-20 and measured: it filled the gap it should leave.)
        this.wet = 0;
        for (const k of ['lap', 'wash', 'spray'] as const) { this.g[k] = 0; this.loops.get(k)?.gain(0, 0.025); }
        d.play('sea.slap', { lufs: MIX.shed, dest: this.at(), cat: 'water', rate: 1.35, maxS: 0.22 });
        break;
      case 'fly:touch': {
        const kmh = num(e, 'kmh', 120);
        d.play('sea.touch', { lufs: MIX.touch + 4 * (clamp(kmh / 160, 0.3, 1.3) - 1) - (e.clean ? 3 : 0), dest: this.at(), cat: 'water', rate: e.clean ? 1.08 : 0.94 });
        break;
      }
      case 'craft:alight': {
        this.skimming = false;
        const hard = !!e.hard, kmh = num(e, 'kmh', 110);
        d.play('sea.touch', { lufs: (hard ? MIX.touchHard : MIX.touch) + 3 * (clamp(kmh / 150, 0.4, 1.3) - 1), dest: this.at(), cat: 'water', rate: hard ? 0.86 : 1 });
        // a hard arrival skips: a second, lighter touch
        if (hard) d.play('sea.touch', { lufs: MIX.touch - 4, dest: this.at(), cat: 'water', rate: 1.12, delay: 0.55 });
        break;
      }
      case 'craft:mishap': this.skimming = false; d.play('sea.mishap', { lufs: MIX.mishap, dest: this.at(), cat: 'water' }); break;
      case 'flight:skim': {
        // 18-flight: too fast to alight, her keel or a float brushes the water and she stays in the air (`mode` stays
        // 'air', no craft:alight, no craft:takeoff). `on` at the first touch; `off` once she has been clear a third
        // of a second. The hiss between the two follows state().flight.skim.touching, frame by frame (below).
        if (!this.craft) break;
        if (e.on) {
          if (this.skimming) break;
          this.skimming = true;
          this.slapIn = 0.06; // the chop is heard at once, not after the touch has died away
          const kmh = num(e, 'kmh', 220);
          // a brush, not an arrival: lighter and brighter than an alighting's touch, and short
          d.play('sea.touch', { lufs: MIX.touch - 4 + 3 * (clamp(kmh / 260, 0.4, 1.3) - 1), dest: this.at(), cat: 'water', rate: 1.22, maxS: 0.6 });
        } else if (this.skimming) {
          // clear of it: as at unstick, what is heard is the water's sound gone, after one light skip
          this.skimming = false; this.skim = 0;
          this.g.spray = 0; this.loops.get('spray')?.gain(0, 0.025);
          d.play('sea.slap', { lufs: MIX.shed, dest: this.at(), cat: 'water', rate: 1.4, maxS: 0.2 });
        }
        break;
      }
      case 'flight:strain': this.strain = !!e.on; break;
      case 'flight:flutter': this.fluttering = !!e.on; break;
      case 'flight:damage': d.play('air.crack', { lufs: MIX.crack - 6 + 5 * clamp(num(e, 'level', 0.5), 0, 1), dest: this.at(), cat: 'engine', rate: 1.15 }); break;
      case 'flight:failure': d.play('air.crack', { lufs: MIX.crack, dest: this.at(), cat: 'engine', rate: 0.8 }); break;
    }
  }

  frame(dt: number, l: Listener): void {
    for (let i = this.leaving.length - 1; i >= 0; i--) if (this.leaving[i].reap()) this.leaving.splice(i, 1);
    if (this.drop.length && this.leaving.length === 0) { for (const g of this.drop) if (g !== `engine:${this.craft}`) this.d.bank.drop(g); this.drop = []; }
    const c: CraftNow | null = this.d.world.craft();
    if (!this.voice || !this.craft || !c || c.kind !== 'fly') return;
    const d = this.d, t = c.t, s = d.settings();
    const fig = this.voice.figures;
    const flight = d.world.block('flight');
    const dmg = (flight?.damage ?? null) as Data | null;
    const { input, derived } = inputFromTelemetry(t, fig, dmg ? clamp(num(dmg, 'engine', 0), 0, 1) : 0);
    this.derived = derived;
    const trim = s.quieter ? dB(QUIETER.engineDb) : 1;
    const o = this.voice.update(dt, input, c.pos, c.vel, l, trim);

    // ---- the water
    const onWater = str(t, 'mode', 'water') === 'water';
    const v = Math.max(0, num(t, 'kmh', 0)) / 3.6;
    // without 04's figures (an older telemetry): planing from speed, spray from speed and power
    const planing = typeof t.planing === 'number' ? clamp(t.planing as number, 0, 1) : onWater ? smoothstep(14, 26, v) : 0;
    const spray = typeof t.spray === 'number' ? clamp(t.spray as number, 0, 1) : onWater ? smoothstep(6, 20, v) * (1 - 0.5 * planing) : 0;
    this.wet = follow(this.wet, onWater ? 1 : 0, dt, onWater ? 0.12 : 0.03);
    // On the step she rides on a hand's breadth of float: the wash thins and the hiss of planing takes over. It does
    // not fade as she gathers speed; it stays until the instant she lifts, which is what makes that instant heard.
    const hiss = planing * smoothstep(8, 20, v);
    // a skim: in the air by every other measure, with the water under a float or her keel. It sounds only while
    // she touches (18's state().flight.skim.touching; without that block, for as long as the event says), and
    // harder the harder the water pushes (`load`, in her own weights, 1.2 at the most)
    const sk = ((flight?.skim ?? null) as Data | null);
    const brushing = !onWater && this.skimming && (sk ? !!sk.touching : true);
    const push = sk ? clamp(num(sk, 'load', 0.5) / 1.2, 0, 1) : 0.5;
    this.skim = follow(this.skim, brushing ? 1 : 0, dt, brushing ? 0.04 : 0.03);
    const want = {
      lap: this.wet * (1 - smoothstep(0.8, 3.5, v)),
      wash: this.wet * smoothstep(1.2, 13, v) * (1 - 0.25 * planing),
      spray: Math.max(this.wet * Math.max(Math.pow(spray, 1.2), 0.9 * hiss), this.skim * (0.55 + 0.45 * push)),
    };
    this.g.lap = follow(this.g.lap, want.lap, dt, 0.6);
    this.g.wash = follow(this.g.wash, want.wash, dt, 0.25);
    // (the skim's hiss comes and goes with the touch itself, not with the take-off run's slower breath)
    this.g.spray = this.skimming ? want.spray : follow(this.g.spray, want.spray, dt, 0.18);
    // "Quieter" holds the take-off run's water down with the engine (it is the loudest half minute of a sortie)
    const wq = s.quieter ? dB(QUIETER.waterDb) : 1;
    this.loops.get('lap')?.gain(this.g.lap, 0.1);
    this.loops.get('wash')?.gain(this.g.wash * wq, 0.05); this.loops.get('wash')?.rate(0.8 + 0.5 * clamp(v / 30, 0, 1.2) + 0.25 * planing, 0.1);
    this.loops.get('spray')?.gain(this.g.spray * wq, this.skimming ? 0.025 : 0.05); this.loops.get('spray')?.rate(0.9 + 0.35 * Math.max(planing, this.skim), 0.1);
    // the hull slapping the chop: quickening with speed, lighter and faster once she is on the step
    if (brushing) {
      // the chop under a float at speed: quick and light, harder with the push
      this.slapIn -= dt;
      if (this.slapIn <= 0) {
        this.slapIn = 0.09 + 0.13 * d.rnd();
        d.play('sea.slap', { lufs: MIX.slap - 4 + 4 * push + (s.quieter ? QUIETER.waterDb : 0), dest: this.at(), cat: 'water', rate: 1.25 + 0.15 * d.rnd(), maxS: 0.25, pan: (d.rnd() - 0.5) * 0.5 });
      }
    } else if (onWater && v > 2) {
      this.slapIn -= dt;
      if (this.slapIn <= 0) {
        const per = clamp(2.4 / (v / 4), 0.11, 1.6) * (1 - 0.35 * planing) * (0.7 + 0.6 * d.rnd());
        this.slapIn = per;
        d.play('sea.slap', { lufs: MIX.slap + 6 * (clamp(v / 22, 0.2, 1.1) - 1) - 2 * planing + (s.quieter ? QUIETER.waterDb : 0), dest: this.at(), cat: 'water', rate: 0.95 + 0.25 * planing + 0.1 * d.rnd(), pan: (d.rnd() - 0.5) * 0.6 * (1 - this.voice.state.cockpit * 0.3) });
      }
    } else this.slapIn = 0.2;

    // ---- the wind: the air over the cockpit; dynamic pressure goes with the square of speed
    const air = (t.air ?? null) as Data | null;
    const airKmh = Math.max(0, air ? num(air, 'kmh', 0) : num(t, 'kmh', 0));
    const q = clamp(Math.pow(airKmh / 420, 1.7), 0, 1.6);
    const wtrim = s.quieter ? dB(QUIETER.windDb) : 1;
    const ck = this.voice.state.cockpit;
    this.g.windIn = follow(this.g.windIn, q * ck * wtrim, dt, 0.15);
    this.g.windOut = follow(this.g.windOut, q * (1 - ck) * wtrim, dt, 0.15);
    const wr = 0.75 + 0.55 * clamp(airKmh / 600, 0, 1.2);
    this.loops.get('windIn')?.gain(this.g.windIn, 0.06); this.loops.get('windIn')?.rate(wr, 0.15);
    this.loops.get('windOut')?.gain(this.g.windOut, 0.06); this.loops.get('windOut')?.rate(wr * this.voice.placed.rate, 0.15);

    // ---- the airframe (18-flight): she creaks under load beyond her limit and flutters past her speed
    const buffet = flight ? clamp(num(flight, 'buffet', 0), 0, 1) : 0;
    this.g.creak = follow(this.g.creak, this.strain ? 1 : 0.5 * buffet, dt, 0.2);
    this.g.flutter = follow(this.g.flutter, this.fluttering ? 1 : 0, dt, 0.12);
    this.loops.get('creak')?.gain(this.g.creak, 0.08);
    this.loops.get('flutter')?.gain(this.g.flutter, 0.05);

    // ---- the quiet after: hot metal ticking as it cools, once, when she has stopped turning
    if (!this.ticked && this.voice.state.hasRun && this.voice.state.stoppedFor > 1.0 && !input.engine && !input.starting) {
      this.ticked = true;
      this.tick = d.play('eng.tick', { lufs: MIX.tick, dest: this.voice.placed.input, cat: 'engine', attack: 1.2 });
    }

    // ---- ghost aircraft on the pylon course: placed engines that pass
    this.ghostsFrame(dt, l, fig, o.ease);
  }

  private ghostsFrame(dt: number, l: Listener, fig: EngineFigures, ease: number): void {
    const d = this.d;
    const list = ((d.world.block('flyCourse')?.ghosts ?? []) as Data[]).slice(0, MAX_GHOSTS);
    while (this.ghosts.length > list.length) { const g = this.ghosts.pop()!; g.voice.dispose(0.4); this.leaving.push(g.voice); }
    for (let i = 0; i < list.length; i++) {
      const gd = list[i];
      const pos = { x: num(gd, 'x'), y: num(gd, 'y'), z: num(gd, 'z') };
      let g = this.ghosts[i];
      if (!g) {
        g = { voice: new EngineVoice(d.core, d.bank, this.craft!, fig, undefined, 0.9), label: str(gd, 'label'), last: pos };
        this.ghosts[i] = g;
      }
      const v = num(gd, 'kmh', 300) / 3.6, yaw = num(gd, 'yaw', 0);
      // velocity from the ghost's own heading and speed (04's `yaw`: heading, radians; x east, z south)
      const vel = { x: Math.sin(yaw) * v, y: dt > 0 ? clamp((pos.y - g.last.y) / dt, -60, 60) : 0, z: -Math.cos(yaw) * v };
      g.last = pos;
      g.voice.update(dt, { engine: true, starting: false, rev: 0.9, power: 0.85, load: 0.5, cockpit: false, rough: 0 }, pos, vel, l, 0.9 * ease);
    }
  }

  state(): Record<string, unknown> {
    const v = this.voice;
    if (!v || !v.out) return { craft: this.craft, wanted: this.wanted };
    const r = (x: number): number => Math.round(x * 1000) / 1000;
    return {
      craft: this.craft, rev: r(v.out.rev), fire: r(v.state.fire), open: r(v.state.open), eased: r(v.state.eased), cockpit: r(v.state.cockpit),
      pull: r(v.out.pull), coast: r(v.out.coast), motor: r(v.out.motor), prop: r(v.out.prop), charge: r(v.out.charge), exhaustHz: Math.round(v.out.exhaustHz),
      stretch: r(v.stretch), distance: Math.round(v.placed.distance), doppler: r(v.placed.rate),
      water: { lap: r(this.g.lap), wash: r(this.g.wash), spray: r(this.g.spray), skim: r(this.skim) }, wind: r(this.g.windIn + this.g.windOut),
      ghosts: this.ghosts.length, derived: this.derived,
    };
  }
}
