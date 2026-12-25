// Events the verb adds to the bus beyond the ones Keel declared (kernel/events.ts), by declaration
// merging (CONTRACT.md 4.2). Recorded in COORDINATION/DECISIONS.md.
//
// The verb's whole vocabulary, in the order a move goes:
//
//   kick           every counted kick: { rate, quality, amp, count }. quality < VERB.WEAK_Q is a weak kick
//   surge:tier     the tier changed: { tier, direction }
//   dive:start     the squat has begun (the cue; within a frame of the signal): { depth, coil }
//   coil:full      the coil is full: { depth, coil }
//   dive:end       the player is up again: { burst, coil }                                    (new)
//   burst          the fast stand: { power, tier, coil, reach }
//   air:start      the dolphin left the water: { tier, vy, hop }                              (new)
//   air:apex       the top of the leap: { metres, spins }
//   entry          back in the water: { kind: 'clean' | 'flat', chain }
//   verb:run       a chain reached a multiple of three: { runs, chain }                       (new)
//   chain:end      the chain was lost (the window ran out, or a flat entry): { length }       (new)
//   porpoise       one skip: { count, speed }
//   body:framing   which framing the player is in: { framing }
//   body:calibrated (with `summary`) the calibration changed: the sea trial ended, or it was loaded
//   trial:step     the sea trial moved on: { step, index, of, cue }                           (new)
//   trial:done     the sea trial ended: { summary }                                           (new)
//   trial:cancel   the sea trial was called off with nothing learned: { step }                (2026-12-25)
//
// The ending beat (verb/ending.module.ts, 2026-12-25):
//
//   ending:view    an outing has ended and its view is being held before the results: { place, face, eye, lifted, holdS }.
//                  `eye`: 'above' (the eye is up, or rising: `lifted`) or 'under' (the place's view is under the
//                  water and is held as it is). `holdS`: how long the results are asked to wait. Not published
//                  when there is no beat (aboard a craft; deep, with a view above)
//   ending:ready   the view has been held: the results may come
//
// Taken over from Keel: `jump` is still published at landing (same payload) so anything written
// against it keeps working; `air:apex` and `entry` are the events to use.

declare module '../kernel/events' {
  interface ArcadeEvents {
    'dive:end': { burst: boolean; coil: number };
    'air:start': { tier: number; vy: number; hop: boolean };
    'verb:run': { runs: number; chain: number };
    'chain:end': { length: number };
    'trial:step': { step: string; index: number; of: number; cue: string };
    'trial:done': { summary: unknown };
    'trial:cancel': { step: string };
    'ending:view': { place: string | null; face: number | null; eye: 'above' | 'under'; lifted: boolean; holdS: number };
    'ending:ready': Record<string, never>;
  }
}

export {};
