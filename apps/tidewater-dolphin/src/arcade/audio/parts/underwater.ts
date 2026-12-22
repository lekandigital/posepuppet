// The dolphin's own water: bubbles, depth, the drowned temple, and the pod's voices.
//
// What Tidewater's own soundscape ALREADY plays, and this part therefore does not: a splash when
// the dolphin breaks the surface and when it comes back (dolphinPlayer.onSplash), the two short
// transition sounds when the camera goes under and comes up (submerge, emerge), the low-pass on
// its own sounds under water, the reef's crackle, and the humpback's song by distance. A second
// splash, a second ocean bed or a second whale would be the same thing twice.
//
// What it adds, all heard only below the surface (Core.under):
//   entry          a trail of bubbles following the dolphin down            under.bubbles
//   deep:touch     the dolphin's body meeting stone (prompt 19's ruins): one soft dull knock     under.stone
//   depth          the weight of water: a low layer that comes in below about three metres and is
//                  full at fourteen, while the Core's low-pass closes from 1,100 Hz to 500     under.deep
//   the temple     the drowned temple's own stillness: a hollow, resonant layer placed at the
//                  temple, heard within about forty metres of it and only under water          under.temple
//   Luma           a signature whistle and a few clicks now and then, placed where prompt 02's
//                  companion is (state block `current.luma`), when she is near and both are under
//                  (only when recordings of bottlenose dolphins are in the manifest)   under.whistle, under.clicks

import { clamp, follow, smoothstep } from '../acoustics';
import { Loop } from '../graph/core';
import { Placed, type Listener } from '../graph/placed';
import { MIX } from '../mix';
import { num, str, type Data, type Deps, type Part } from '../driver';

/** how far the temple is heard, metres */
export const TEMPLE_RANGE_M = 42;
/** Luma speaks when she is within this distance, and no more often than this, seconds */
export const LUMA = { withinM: 35, everyS: 14, chance: 0.6 } as const;

/**
 * Stone met again and again. Prompt 19 says `deep:touch` once for each meeting, and a body pressed along a wall
 * meets it over and over: in the game on 2026-12-22 a held push against the ruined wall brought the event six
 * times a second, each a full knock, and a tour of the ruins 23 in a minute. So: another meeting inside `againS`
 * of a knock is the same meeting and makes no new sound; one inside `softS` of the last is a lighter touch,
 * `softDb` down. And the knock stops growing with speed at `topSpeed`: the recording is all transient (its peak
 * stands 22 dB over its loudness), and at the 6.4 m/s of the dolphin following Luma home it was the loudest peak of
 * a whole outing in the game's real output, 2 dB over anything else, where the design asks for a soft dull knock.
 */
export const STONE = { againS: 0.35, softS: 1.6, softDb: 6, topSpeed: 5 } as const;

export class Underwater implements Part {
  groups = ['underwater'];
  private deep: Loop | null = null;
  private temple: Loop | null = null;
  private templeAt: Placed | null = null;
  private lumaAt: Placed | null = null;
  private gDeep = 0; private gTemple = 0;
  private started = false;
  private sinceLuma = 6;
  private depth = 0;
  private templeD = Infinity;
  private knockAt = -99;
  private knocks = 0; private sameMeeting = 0;

  constructor(private d: Deps) {}

  onEvent(type: string, e: Data): void {
    if (type === 'deep:touch') {
      // prompt 19: the dolphin's body has just met stone (a column, a wall, the temple's roof), once per meeting.
      // One soft dull knock, heard only below: louder the faster it met it, lower for the flukes than for the nose.
      const speed = clamp(num(e, 'speed', 2), 0, 9), part = clamp(Math.round(num(e, 'part', 1)), 0, 4);
      const since = this.d.now() - this.knockAt;
      if (since < STONE.againS) { this.sameMeeting++; return; }
      this.knockAt = this.d.now(); this.knocks++;
      this.d.play('under.stone', { lufs: MIX.stone + 7 * (clamp(Math.min(speed, STONE.topSpeed) / 5, 0.15, 1.3) - 0.6) - (since < STONE.softS ? STONE.softDb : 0), dest: this.d.core.under, cat: 'water', rate: 1.12 - 0.07 * part });
      return;
    }
    if (type === 'entry') {
      // the bubbles a body takes down with it: more of them after a flat entry, which stops at the surface
      const flat = str(e, 'kind') === 'flat';
      this.d.play('under.bubbles', { lufs: MIX.bubbles + (flat ? 2 : 0), dest: this.d.core.under, cat: 'water', rate: flat ? 0.9 : 1.05, delay: 0.06 });
    }
  }

  frame(dt: number, l: Listener): void {
    const d = this.d, core = d.core;
    if (!this.started) {
      if (!d.bank.ready('underwater')) return;
      this.started = true;
      const when = core.ctx.currentTime + 0.05;
      if (d.bank.has('under.deep')) { this.deep = new Loop(core, d.bank, 'under.deep', core.under, MIX.deep); this.deep.start(when, d.rnd()); }
      if (d.bank.has('under.temple')) {
        this.templeAt = new Placed(core, 9, 1, core.under);
        this.temple = new Loop(core, d.bank, 'under.temple', this.templeAt.input, MIX.temple); this.temple.start(when, d.rnd());
      }
      if (d.bank.has('under.whistle') || d.bank.has('under.clicks')) this.lumaAt = new Placed(core, 8, 1, core.under);
    }
    const under = l.underwater ? 1 : 0;
    this.depth = l.depth;
    // depth: nothing at the surface, all of it by fourteen metres. It is a property of where the listener is, so it
    // follows the camera whoever the player is (a dolphin, or a rower's camera dipped by a swell)
    this.gDeep = follow(this.gDeep, under * smoothstep(2.5, 14, l.depth), dt, 0.5);
    this.deep?.gain(this.gDeep, 0.15); this.deep?.rate(1 - 0.12 * smoothstep(4, 18, l.depth), 0.5);

    // the temple, where it stands
    const t = d.world.place('temple');
    if (t && this.temple && this.templeAt) {
      this.templeD = Math.hypot(t.x - l.x, t.y - l.y, t.z - l.z);
      this.gTemple = follow(this.gTemple, under * smoothstep(TEMPLE_RANGE_M, TEMPLE_RANGE_M * 0.35, this.templeD), dt, 0.8);
      this.templeAt.update(t, { x: 0, y: 0, z: 0 }, l);
      this.temple.gain(this.gTemple, 0.2);
    } else {
      // a world with no temple (the original island): no temple sound
      this.templeD = Infinity;
      if (this.gTemple > 0) { this.gTemple = follow(this.gTemple, 0, dt, 0.3); this.temple?.gain(this.gTemple < 1e-3 ? (this.gTemple = 0) : this.gTemple, 0.2); }
    }

    // Luma: now and then, when she is near and the listener is under with her
    this.sinceLuma += dt;
    if (this.lumaAt && under && this.sinceLuma > LUMA.everyS) {
      const luma = (d.world.block('current')?.luma ?? null) as Data | null;
      if (luma && !luma.airborne) {
        const p = { x: num(luma, 'x'), y: num(luma, 'y'), z: num(luma, 'z') };
        const dist = Math.hypot(p.x - l.x, p.y - l.y, p.z - l.z);
        if (dist < LUMA.withinM) {
          this.sinceLuma = 0;
          if (d.rnd() < LUMA.chance) {
            this.lumaAt.update(p, { x: 0, y: 0, z: 0 }, l);
            const whistle = d.rnd() < 0.6 && d.bank.has('under.whistle');
            d.play(whistle ? 'under.whistle' : 'under.clicks', { lufs: whistle ? MIX.whistle : MIX.clicks, dest: this.lumaAt.input, cat: 'animal' });
          }
        }
      }
    }
  }

  state(): Record<string, unknown> {
    return { depth: Math.round(this.depth * 10) / 10, deep: Math.round(this.gDeep * 100) / 100, temple: Math.round(this.gTemple * 100) / 100, templeM: Number.isFinite(this.templeD) ? Math.round(this.templeD) : null, luma: !!this.lumaAt, knocks: this.knocks, sameMeeting: this.sameMeeting };
  }
}
