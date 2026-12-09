// Every event on the arcade bus, with its payload. This is the vocabulary the nine prompts share.
//
// HOW TO ADD AN EVENT WITHOUT EDITING THIS FILE (it is frozen after game-keel-v1): in a file of
// your own directory,
//
//   declare module '../kernel/events' {            // the path from your file to this one
//     interface ArcadeEvents { 'row:feather': { craft: string; clean: boolean } }
//   }
//
// and publish it. TypeScript merges the declaration, so every listener sees the type. Record the
// new name in COORDINATION/DECISIONS.md; First Light folds the additions back in here.
//
// The second column of each group says who publishes. "live at keel" means the event is already
// published by the code at the game-keel-v1 tag; the others are declared so that producers and
// listeners can be written against the same shape before the producer exists.
//
// Payloads marked `?` are optional because the Keel-era producer cannot fill them yet (a stroke has
// a force today, and gets a quality from prompt 03).

export interface ArcadeEvents {
  // ---- the body (01 The Verb). body:calibrated and body:lost are live at keel (from the standing start)
  'body:calibrated': { calibrations: number; summary?: unknown };
  'body:framing': { framing: 'full' | 'waist' | 'seated' };
  'body:lost': Record<string, never>;
  'body:found': Record<string, never>;

  // ---- the verb (01)
  kick: { rate: number; quality?: number; amp?: number; count?: number };
  'surge:tier': { tier: 0 | 1 | 2 | 3; direction: 'up' | 'down' };
  'dive:start': { depth: number; coil?: number };
  'coil:full': { depth: number; coil: number };
  burst: { power: number; tier: number; coil: number; reach: number };
  'air:apex': { metres: number; spins: number };
  entry: { kind: 'clean' | 'flat'; chain: number };
  porpoise: { count: number; speed: number };

  // ---- rowing (03). stroke and row:catch are live at keel, from the boat's own physics
  stroke: { craft: string; force?: number; quality?: number; rate?: number; tier?: number; length?: number };
  'row:catch': { craft: string };
  'row:run': { craft: string; tier: number };
  'row:powerten': { craft: string; stroke: number; speed: number };

  // ---- the bird (05)
  flap: { quality: number; rate?: number; height?: number };
  glide: { height: number; quality?: number };
  plunge: { height: number; depth?: number };
  pullout: { depth: number; quality?: number };

  // ---- craft (the kernel's fleet; 03, 04, 05). All live at keel
  'craft:board': { craft: string; kind: string; name: string };
  'craft:leave': { craft: string; kind: string; forced: boolean };
  'craft:refuse': { craft: string; why: string };
  'craft:engine': { craft: string; state: 'starting' | 'on' | 'off' };
  'craft:takeoff': { craft: string };
  'craft:alight': { craft: string; hard: boolean; kmh: number };
  'craft:mishap': { craft: string; say: string };
  'craft:reset': { craft: string; why: 'towed' | 'reset' };

  // ---- places (data from 08 The Bay; the kernel detects arrival). Live at keel
  'place:arrive': { place: string; name: string; first: boolean };
  'place:first': { place: string; name: string; found: number; total: number };

  // ---- passages (02 The Current). Live at keel
  'passage:start': { id: string; name: string; kind: string; best: number | null };
  'passage:end': { id: string; name: string; kind: string; seconds: number; best: boolean; prev: number | null };
  'passage:abandon': { id: string; kind: string };

  // ---- events inside an outing (02 owns the framework; each event's owner publishes tick and end)
  'event:offer': { event: string; body: string; place?: string };
  'event:accept': { event: string };
  'event:decline': { event: string };
  'event:tick': { event: string; number: number; unit?: string };
  'event:end': { event: string; number: number; unit?: string; mark: 0 | 1 | 2 | 3 };

  // ---- the outing (02)
  'outing:start': { length: 'dip' | 'swim' | 'voyage' | 'free'; mood?: string; seed: number; date: string };
  'outing:segment': { name: string; index: number };
  'outing:peak': { event?: string };
  'outing:glide': { place?: string };
  'outing:end': { activeSec: number; playSec: number; length?: string };

  // ---- coming back (02)
  'mark:earned': { on: string; mark: 1 | 2 | 3 };
  'rival:beaten': { rival: string; on: string };
  'log:entry': { entry: string; chapter?: number };
  'chapter:open': { chapter: number };
  'tide:kept': { week: string; weeks: number };
  'tide:lighthouse': { week: string; minutes: number };
  'tide:harbour': { week: string; minutes: number };
  'sealegs:level': { level: number };

  // ---- the world (08)
  'world:time': { hour: number };
  'world:weather': { sky: string; swell: number };
  'world:appearance': { what: string; x?: number; z?: number };

  // ---- Keel-era facts: published by today's code under plain names, until their owners replace them
  /** a leap was measured, at landing (01 replaces it with air:apex and entry) */
  jump: { metres: number };
  /** one round of the Breach side game ended (01) */
  'breach:round': { metres: number; best: boolean; round: number };
  /** Finish was pressed and the session folded into the record (02 replaces it with outing:end) */
  'session:finish': { activeSec: number; playSec: number };
  /** who the player is changed: 'dolphin' | 'walk' | 'boat' | 'arcade' */
  'mode:change': { mode: string; prev: string };
}

export type ArcadeEventName = keyof ArcadeEvents;
