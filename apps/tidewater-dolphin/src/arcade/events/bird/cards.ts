// The flying animals' events (05 Bird owns this directory): small things to do on the wing, each
// with one plain number, each as optional as the next. An event is only ever something the player
// took on (02's director offers it at a gate that can be flown past; `?birdEvent=<id>` begins one
// for development). Outside one, nothing here runs and nothing is asked.
//
//   warm-air      the Pteranodon: metres of height gained in rising air with the wings still.
//                 What it rewards is patience: finding the air that rises and staying in it. Height
//                 bought with wingbeats does not count.
//   flower-round  the butterfly: flowers settled on, each counted once.
//
// Each is the kernel's EventCard plus the optional extras 02's director reads (better, cue, par0,
// demo, peak, format: DECISIONS.md 2026-12-06, "How the director runs an event card"). A card
// publishes nothing itself: whoever runs it (the director, or the development runner in module.ts)
// publishes event:tick and event:end and fills the number slot.

import type { EventCard } from '../../kernel';
import type { FlyingAnimal } from '../../craft/bird/shared/FlyingAnimal';

export interface BirdCard extends EventCard {
  better: 'higher' | 'lower';
  cue(): string;
  par0(): number;
  demo: 'none';
  peak: boolean;
  format(n: number): string;
  /** the marks' thresholds when the runner has no par of the player's own: [low water, high water, spring tide] */
  marks: [number, number, number];
  /** for the development runner, which has no gate: is the animal where this event is done? (absent: anywhere) */
  ready?(): boolean;
}

const markOf = (n: number, m: [number, number, number]): 0 | 1 | 2 | 3 => (n >= m[2] ? 3 : n >= m[1] ? 2 : n >= m[0] ? 1 : 0);

/** the Pteranodon's: height gained in rising air, wings still */
export function warmAir(get: () => FlyingAnimal | null): BirdCard {
  let gained = 0, lastY = 0, inAir = 0;
  const marks: [number, number, number] = [20, 45, 80];
  return {
    id: 'warm-air', body: 'pteranodon', name: 'The warm air', effort: 'easy', seconds: [100, 160], usesLegs: false, unit: 'm',
    better: 'higher', demo: 'none', peak: false, marks,
    par0: () => 45,
    format: (n) => `${Math.round(n)} m`,
    cue: () => (inAir > 0.5 ? 'Stay in it: wings still, a slow circle' : 'Find rising air: warm ground, or a slope the wind meets'),
    begin() { const a = get(); gained = 0; inAir = 0; lastY = a ? a.s.y : 0; },
    update(dt) {
      const a = get();
      if (!a) return;
      const y = a.s.y, dy = y - lastY; lastY = y;
      if (a.mode !== 'air') { inAir = 0; return; }
      const rising = a.airNow.ridge + a.airNow.thermal > 0.3;
      inAir += ((rising ? 1 : 0) - inAir) * (1 - Math.exp(-dt / 0.8));
      // only what the air gave: a working wing's height is not counted
      if (rising && a.s.beatsLeft <= 0 && dy > 0) gained += dy;
    },
    number: () => Math.round(gained),
    end: () => markOf(gained, marks),
  };
}

/** the butterfly's: flowers settled on, each once */
export function flowerRound(get: () => FlyingAnimal | null): BirdCard & { landed(x: number, z: number, plant: string): void } {
  const seen = new Set<string>();
  // (counting only from begin() to end(): until 2026-12-25 a landing after the round had ended was still added, so
  // the round's own figure went on growing after it had been published. In a page: ended with 0, read 1 six seconds on)
  let open = false;
  const marks: [number, number, number] = [2, 4, 6];
  return {
    id: 'flower-round', body: 'butterfly', name: 'Flower to flower', effort: 'easy', seconds: [80, 130], usesLegs: false, unit: 'flowers',
    better: 'higher', demo: 'none', peak: false, marks,
    par0: () => 4,
    format: (n) => `${Math.round(n)} ${Math.round(n) === 1 ? 'flower' : 'flowers'}`,
    cue: () => { const a = get(); return a && a.grounded() ? 'Lift off, and settle on another flower' : 'Settle on a flower: draw your wings in when you are flying at it'; },
    // (the monarch lives on the lighthouse now, and the nearest flowers are a minute's flight from it: the round
    // is of flowers, so it begins among them)
    ready() { const a = get() as (FlyingAnimal & { perches?: { nearest(x: number, y: number, z: number, reach: number): unknown } }) | null; return !!a && !!a.perches && a.perches.nearest(a.s.x, a.s.y, a.s.z, 30) !== null; },
    begin() { seen.clear(); open = true; },
    update() { /* it counts when a landing is published: see landed() */ },
    number: () => seen.size,
    end: () => { open = false; return markOf(seen.size, marks); },
    /** told of each landing on a flower: counted while the card runs (a flower is a place a fifth of a metre across: sat on again, it is the same flower) */
    landed(x, z, plant) { if (open) seen.add(`${plant}:${Math.round(x * 5)}:${Math.round(z * 5)}`); },
  };
}
