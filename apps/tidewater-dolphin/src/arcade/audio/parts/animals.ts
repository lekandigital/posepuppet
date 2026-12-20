// The flying animals prompt 05 built: the Pteranodon and the monarch butterfly. (The common murre
// is deferred: Lekan, 2026-12-09. Its events are listed as silent in driver.ts with that reason.)
//
// Everything is read from 05's `bird` state block (every frame) and its `bird:*` events. Each
// animal sounds like what can be defended about it, and says what it is in the manifest.
//
// THE PTERANODON. A very large membrane wing: slow, heavy, soft-edged strokes (bird:beat), the air
// over a span of several metres (a loop that follows airspeed), the membrane filling in the flare
// (a loop that follows how steeply and slowly it is arriving), the vault of the launch
// (bird:vault), feet and folded wings on rock (bird:land). ITS VOICE IS UNKNOWN. The game's guess
// at one is rare (never in flight, never more than once in about a minute), restrained, built from
// what living archosaurs do without a songbird's voice box, marked speculative in the manifest,
// and behind a switch that is OFF unless the player turns it on (settings.pteranodonVoice; Lekan, 2026-12-20).
//
// THE BUTTERFLY. It makes no sound a person can hear, and none is invented. Being a butterfly
// sounds like the place from ten centimetres up: leaves moving and the day's insects (one loop, a
// field recording that has both, loudest low down and fading with height), and a breeze that is suddenly large (bird:gust). A
// wing sound exists only with the listener within about half a metre, and always sits well under
// the grass (mix.WINGS_UNDER_GRASS_DB, a tested rule). Landing on a flower is almost nothing.

import { clamp, follow, smoothstep } from '../acoustics';
import { Loop } from '../graph/core';
import type { Listener } from '../graph/placed';
import { MIX, WINGS_UNDER_GRASS_DB } from '../mix';
import { num, str, type Data, type Deps, type Part } from '../driver';

/** the least time between two of the pteranodon's speculative calls, and how long it must have been resting first, seconds */
export const PTERO_VOICE = { everyS: 55, afterRestS: 12, chance: 0.5 } as const;
/** what a butterfly can be on that is among plants (prompt 05's Surface): there the place is leaves and insects */
const GREEN = new Set(['flower', 'leaf', 'ground']);
/** how near the listener must be for a butterfly's wings to be heard at all, metres */
export const FLUTTER_WITHIN_M = 0.6;

export class Animals implements Part {
  private species: string | null = null;
  private wanted: string | null = null;
  private loops = new Map<string, Loop>();
  private g = { air: 0, flare: 0, meadow: 0, breeze: 0 };
  private restT = 0;
  private sinceVoice = 40;
  private resting = false;
  private flutterIn = 0;
  private voiced = 0;
  private flutterDb = -99;

  constructor(private d: Deps) {}

  private begin(species: string): void {
    this.wanted = species;
    const d = this.d, group = `animal:${species}`;
    void d.bank.load(group).then(() => {
      if (this.wanted !== species || this.species === species) return;
      this.species = species;
      const when = d.core.ctx.currentTime + 0.05;
      const want: [string, string, number][] = species === 'pteranodon'
        ? [['air', 'ptero.air', MIX.windWing], ['flare', 'ptero.flare', MIX.flare]]
        : species === 'butterfly' ? [['meadow', 'meadow.grass', MIX.meadow], ['breeze', 'meadow.breeze', MIX.breeze]] : [];
      for (const [key, id, lufs] of want) {
        if (!d.bank.has(id)) continue;
        const l = new Loop(d.core, d.bank, id, d.core.air, lufs);
        l.start(when, d.rnd());
        this.loops.set(key, l);
      }
    });
  }

  private end(): void {
    this.wanted = null; this.species = null;
    for (const l of this.loops.values()) l.stop(0.5);
    this.loops.clear();
    for (const k of Object.keys(this.g) as (keyof Animals['g'])[]) this.g[k] = 0;
    this.resting = false; this.restT = 0;
  }

  onEvent(type: string, e: Data): void {
    const d = this.d;
    if (type === 'craft:board') {
      if (str(e, 'kind') === 'bird') {
        // 05 registers each animal under its species' name; the `bird` block confirms it each frame
        const id = str(e, 'craft');
        this.begin(id);
      }
      return;
    }
    if (type === 'craft:leave') { if (this.wanted) this.end(); return; }
    if (!this.species || !type.startsWith('bird:')) return;
    const sp = str(e, 'species', this.species);
    if (sp === 'pteranodon') {
      switch (type) {
        case 'bird:beat': {
          const s = clamp(num(e, 'strength', 0.7), 0.2, 1.2);
          // one stroke of a wing several metres long: heavy, slow, soft at the edges
          d.play('ptero.stroke', { lufs: MIX.stroke + 5 * (s - 0.8), dest: d.core.air, cat: 'wing', rate: 0.92 + 0.12 * s });
          break;
        }
        case 'bird:vault': d.play('ptero.vault', { lufs: MIX.vault + 4 * (clamp(num(e, 'power', 0.7), 0.3, 1.2) - 0.8), dest: d.core.air, cat: 'animal' }); break;
        case 'bird:land': {
          const on = str(e, 'on', 'ground');
          if (on === 'water') d.play('water.hop', { lufs: MIX.dip + 2, dest: d.core.air, cat: 'water', rate: 0.8 });
          else {
            d.play('ptero.feet', { lufs: MIX.feet + (e.clean ? 0 : 5), dest: d.core.air, cat: 'animal' });
            d.play('ptero.fold', { lufs: MIX.fold, dest: d.core.air, cat: 'animal', delay: 0.5 });
          }
          break;
        }
        case 'bird:dip': d.play('water.hop', { lufs: MIX.dip, dest: d.core.air, cat: 'water', rate: 1.15 }); break;
        case 'bird:stall': if (e.stalled) d.play('ptero.luff', { lufs: MIX.luff, dest: d.core.air, cat: 'wing' }); break;
        case 'bird:gust': d.play('ptero.luff', { lufs: MIX.luff - 5 + clamp(num(e, 'strength', 3), 0, 8) * 0.5, dest: d.core.air, cat: 'wing', rate: 0.8 }); break;
        case 'bird:rest': this.resting = true; break;
        case 'bird:takeoff': this.resting = false; this.restT = 0; break;
      }
    } else if (sp === 'butterfly') {
      switch (type) {
        // a gust is the one loud thing in a butterfly's world: the breeze that is suddenly large
        case 'bird:gust': d.play('meadow.gust', { lufs: MIX.gust + clamp(num(e, 'strength', 2), 0, 6) * 0.6 - 2, dest: d.core.air, cat: 'animal' }); break;
        // landing on a flower or a leaf is almost nothing: a stem takes a weight of half a gram. On anything that
        // is not a plant (the lighthouse's rail, where prompt 05 has it live since 2026-12-20; rock; the float) it is nothing at all
        case 'bird:land': if (GREEN.has(str(e, 'on', 'flower'))) d.play('meadow.land', { lufs: MIX.land, dest: d.core.air, cat: 'animal' }); break;
        // bird:beat, bird:takeoff, bird:dip, bird:rest: nothing. A butterfly's wings are not heard from where a camera is.
      }
    }
  }

  frame(dt: number, l: Listener): void {
    if (!this.species) return;
    const d = this.d;
    const b = d.world.block('bird');
    if (!b) return;
    const flying = str(b, 'mode') === 'air';
    const v = num(b, 'airspeed', 0), agl = num(b, 'agl', 0);
    if (this.species === 'pteranodon') {
      // the air over the wing: with the square of airspeed (a slow soarer: 10 to 17 m/s is its whole world)
      this.g.air = follow(this.g.air, flying ? clamp(Math.pow(v / 15, 2), 0, 1.6) : 0, dt, 0.3);
      this.loops.get('air')?.gain(this.g.air, 0.1); this.loops.get('air')?.rate(0.8 + 0.35 * clamp(v / 18, 0, 1.3), 0.3);
      // the flare: the membrane cambered and filling like a sail as it sheds speed close to the ground
      const camber = num(b, 'camber', 0), pitch = num(b, 'pitch', 0);
      const flare = flying ? smoothstep(12, 2.5, agl) * clamp(0.6 * smoothstep(0.35, 0.9, camber) + 0.8 * smoothstep(0.12, 0.45, pitch), 0, 1) * smoothstep(3, 9, v) : 0;
      this.g.flare = follow(this.g.flare, flare, dt, 0.18);
      this.loops.get('flare')?.gain(this.g.flare, 0.08);
      // the speculative voice: only at rest, only after a while, rarely, and only if the switch is on
      this.sinceVoice += dt;
      if (this.resting && !flying) {
        this.restT += dt;
        if (d.settings().pteranodonVoice && this.restT > PTERO_VOICE.afterRestS && this.sinceVoice > PTERO_VOICE.everyS) {
          this.sinceVoice = 0;
          if (d.rnd() < PTERO_VOICE.chance) { d.play('ptero.voice', { lufs: MIX.voice, dest: d.core.air, cat: 'animal' }); this.voiced++; }
        }
      } else this.restT = 0;
    } else if (this.species === 'butterfly') {
      // the place, from ten centimetres up: loudest in the grass, fading as it climbs out of it
      // (at rest it is the place it rests on: grass and insects among plants, none of that on the lighthouse's rail)
      const low = flying ? smoothstep(7, 0.6, agl) : GREEN.has(str(b, 'on', 'flower')) ? 1 : 0;
      const shelter = clamp(num(b, 'shelter', 0), 0, 1), wind = num(b, 'wind', 0), gust = num(b, 'gust', 0);
      this.g.meadow = follow(this.g.meadow, low * (0.75 + 0.5 * clamp(wind / 4, 0, 1)), dt, 0.6);
      // the breeze: small in the lee of the grass, large out of it
      this.g.breeze = follow(this.g.breeze, clamp((wind + 0.6 * gust) / 5, 0, 1.5) * (1 - 0.7 * shelter), dt, 0.4);
      this.loops.get('meadow')?.gain(this.g.meadow, 0.15);
      this.loops.get('breeze')?.gain(this.g.breeze, 0.12);
      // its wings: only with the listener almost touching it, and always under the grass
      const dist = Math.hypot(num(b, 'x') - l.x, num(b, 'y') - l.y, num(b, 'z') - l.z);
      this.flutterDb = -99;
      if (flying && !!b.beating && dist < FLUTTER_WITHIN_M) {
        this.flutterIn -= dt;
        if (this.flutterIn <= 0) {
          this.flutterIn = 0.5 + 0.2 * d.rnd();
          // never louder than the grass less the margin, whatever the settings above say
          const lufs = Math.min(MIX.flutter_, MIX.meadow - WINGS_UNDER_GRASS_DB) - 6 * clamp(dist / FLUTTER_WITHIN_M, 0, 1);
          this.flutterDb = lufs;
          d.play('meadow.flutter', { lufs, dest: d.core.air, cat: 'wing' });
        }
      }
    }
  }

  state(): Record<string, unknown> {
    if (!this.species) return { species: null };
    const r = (x: number): number => Math.round(x * 100) / 100;
    return this.species === 'pteranodon'
      ? { species: this.species, air: r(this.g.air), flare: r(this.g.flare), resting: this.resting, voiced: this.voiced, sinceVoice: Math.round(this.sinceVoice) }
      : { species: this.species, meadow: r(this.g.meadow), breeze: r(this.g.breeze), flutterLufs: this.flutterDb, grassLufs: r(MIX.meadow + 20 * Math.log10(Math.max(this.g.meadow, 1e-3))) };
  }
}
