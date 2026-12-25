// What the flying animals publish, beyond the kernel's own `flap`, `glide`, `plunge` and `pullout`
// (which they publish with `species` added). Declared here by declaration merging, as
// kernel/events.ts says to; listed in COORDINATION/DECISIONS.md. Sound (06), the interface (07),
// the log (02) and the harness read these and the `bird` state block; nobody reads a model's
// clips or joints.

/** what an animal is on, or leaving, or arriving at */
export type Surface = 'ground' | 'water' | 'flower' | 'leaf' | 'rock' | 'float' | 'lighthouse' | 'air';
export type RestState = 'standing' | 'resting' | 'basking' | 'feeding' | 'afloat';

declare module '../../../kernel/events' {
  interface ArcadeEvents {
    /** a wingbeat (the pterosaur: each stroke) or a burst of them (the butterfly: `beats` strokes at `rate` a second).
     *  `strength` 0..1; `reserve` 0..1 what is left for flat-out beating, where the species has a reserve */
    'bird:beat': { species: string; craft: string; strength: number; rate: number; beats: number; by: 'body' | 'keyboard'; reserve?: number };
    /** the push that launches it (the pterosaur's vault from all fours) */
    'bird:vault': { species: string; craft: string; power: number; from: Surface };
    'bird:takeoff': { species: string; craft: string; from: Surface; plant?: string };
    /** `clean`: on its feet, slowly. `speed`: m/s at the touch */
    'bird:land': { species: string; craft: string; on: Surface; clean: boolean; speed: number; plant?: string };
    /** entering rising air (`kind` says which), or leaving it (`kind: 'none'`); `rising` m/s */
    'bird:air': { species: string; craft: string; kind: 'thermal' | 'slope' | 'none'; rising: number };
    /** a gust took hold of it: `strength` m/s */
    'bird:gust': { species: string; craft: string; strength: number };
    /** the surface of the sea going over it and coming back (the murre, when it is built) */
    'bird:surface': { species: string; craft: string; under: boolean };
    /** a dip to the sea's surface in flight */
    'bird:dip': { species: string; craft: string; speed: number };
    /** what it is doing when it is not flying, each time that changes */
    'bird:rest': { species: string; craft: string; state: RestState; on: Surface; plant?: string };
    /** it stalled, or flew again */
    'bird:stall': { species: string; craft: string; stalled: boolean };
    /** a climb or a descent held for the player from a control on the screen began (`on`) or ended (`why`: released,
     *  player, time, reached, spent, landed, paused, left, home): shared/course.ts */
    'bird:course': { species: string; craft: string; kind: 'climb' | 'descend'; on: boolean; why?: string };
  }
}

export {};
