// The seaplanes' own events on the arcade bus (04 Seaplanes), added by declaration merging as
// docs/arcade/CONTRACT.md section 4.2 describes. Recorded in COORDINATION/DECISIONS.md.
//
// The kernel's craft events are published as before (craft:engine, craft:takeoff, craft:alight,
// craft:mishap, craft:reset). These add what sound (06), the interface (07), the director (02) and
// the rival ghosts (09) need to know about a flight and about the pylon course.
export {};

declare module '../../kernel/events' {
  interface ArcadeEvents {
    /** the throttle moved to a notch: 0 closed, 1 taxi, 2 cruise, 3 full */
    'fly:throttle': { craft: string; notch: number; name: string };
    /** the view changed: 'chase' | 'close' | 'cockpit' */
    'fly:view': { craft: string; view: string };
    /** she has been cast off from the float and is the player's to taxi */
    'fly:castoff': { craft: string };
    /** the start line was crossed in the air: the lap clock is running */
    'fly:lap:start': { craft: string; course: string; lap: number; best: number | null };
    /** a pylon was rounded (clean: outside it) or cut (inside it) */
    'fly:pylon': { craft: string; course: string; pylon: number; clean: boolean; seconds: number };
    /** a lap ended at the line. clean: every pylon rounded outside, no touch of the water */
    'fly:lap': { craft: string; course: string; seconds: number; clean: boolean; best: boolean; prev: number | null };
    /** a lap was given up (alighted, a mishap, turned back, too long) */
    'fly:lap:abandon': { craft: string; course: string; why: string };
    /** a touch-and-go was scored: the floats met the water and she flew on */
    'fly:touch': { craft: string; kmh: number; clean: boolean; count: number };
  }
}
