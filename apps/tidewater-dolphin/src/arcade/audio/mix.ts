// The mix: how loud everything is, what gives way to what, and the player's own settings.
// Plain data and arithmetic (tested in Node); the engine only applies it.
//
// Levels are loudness targets in LUFS (momentary, as each file measures in the manifest), the way
// Tidewater's own soundscape sets its levels, so the two sit together: its surf breaking 10 m away
// is -15, its gull at 10 m -21, its boat's engine at the helm at full speed -22, its wind -36.
//
// THE ORDER (what is always on top, what gives way):
//   1. A recognised move's confirmation. Never ducked, never muffled, never under an engine.
//   2. The voice, when it is switched on (it is off). Music gives way to it.
//   3. The body the player is: engine, oars, wings, the dolphin's own water.
//   4. The world: water on a hull, wind, wildlife, things placed and passing.
//   5. Music. Under an engine it is the bed alone, and quiet.
// Tidewater's own soundscape (surf, birds, the whale, its wind) is left as it is: nothing here
// plays what it already plays, and nothing here turns it down.

import { clamp } from './acoustics';
import type { BusName } from './manifest';

export const MIX = {
  // ---- the verb (effects bus)
  kick: -27, kickWeak: -34, tierUp: -24, tierDown: -31,
  dive: -27, coil: -29, burst: -20, burstRange: 6, tear: -20, apexNote: -33,
  entryClean: -23, entryFlat: -16, hop: -25, hopLand: -27, run: -23, step: -30,
  // ---- places and progress (effects bus): small, and never a fanfare for nothing
  place: -30, placeFirst: -23, mark: -21, rival: -22, tide: -22, lighthouse: -21, chapter: -21,
  offer: -31, accept: -27, small: -28, page: -32, lap: -24, pylon: -30, ten: -26, board: -28,
  // ---- music (music bus): the bed is always there; the layers enter with the surge
  bed: -31, ripple: -30, swell: -28, surge: -27, phase: -30,
  // ---- the aircraft on the water (air). Two things pull against each other here, and both were measured on a sortie
  // played in the game and rendered from its own telemetry (2026-12-20). The engine must not be lost under the water
  // on the take-off run: at -23 / -20 / -22 the water alone after the touch was 3.7 dB over the engine at full power.
  // And the instant she leaves the water must be heard, which is the water stopping: at those levels the spray band
  // was 8.6 dB down a fifth of a second after she lifted (6.6 already in the second tenth); 3 to 4 dB lower it was 5.7
  // (3.7), and less for the M.C.72, whose engines fill that band. The second is the thing asked for first, so the
  // water is 1 to 2 dB under where it began, not 3 to 4: 7.1 dB down from a fifth of a second on (5.1 in the second tenth).
  hullLap: -34, wash: -24.5, spray: -22, slap: -23, touch: -19, touchHard: -15, mishap: -14, shed: -21,
  // ---- wind (air): the first thing heard to change in a dive, the last thing left when the engine stops
  // (from outside it was 6 dB under the cockpit's and a closed-throttle glide measured -36 LUFS, nearly nothing: now 3 under)
  windCockpit: -25, windOutside: -28, windWing: -26, gust: -29,
  // ---- the airframe (air)
  creak: -27, flutter: -22, crack: -14,
  // ---- the engine's moments (air; the continuous engine's own levels are in engine/voice.ts)
  // (the catch is all peaks: at -21 it reached the safety's bend once the craft in hand was held at her own level)
  starter: -25, catch: -24, tick: -38,
  // ---- oars (air)
  catch_: -26, release: -30, swirl: -31, hullRun: -31, puddle: -37, strokeTick: -26,
  // ---- the pteranodon (air)
  // (the vault is all peak: at -20 it was the one sound in the game that reached the safety's bend, -1 dBTP in a run)
  stroke: -22, flare: -23, vault: -23, feet: -33, fold: -31, luff: -24, dip: -27, voice: -28,
  // ---- the butterfly (air): the place, heard from ten centimetres up. The wings sit under the grass.
  // (Played in the game the butterfly's three minutes measured -21 LUFS, louder than the dolphin's whole outing: the
  // game sends a gust about every five seconds, where the scripted minute had one, and the breeze sat on top of
  // Tidewater's own wind. The monarch's world is the quietest in the game: the place 4 dB down, the breeze 6 (it goes
  // under Tidewater's wind, not beside it), a gust 5, the wings with them.)
  meadow: -33, flutter_: -45, land: -46, breeze: -33,
  // ---- under water (under): what the dolphin's own world adds to Tidewater's reef bed
  bubbles: -27, deep: -33, temple: -35, clicks: -34, whistle: -31, drops: -25, stone: -27,
  // ---- the voice (voice bus; off)
  // -17 since 2026-12-22 (it was -20 for the two earlier narrators). This narrator's voice sits low: about two
  // thirds of its energy is under 300 Hz (a third, for the earlier two), so at equal loudness the band that carries
  // speech (300 Hz to 4 kHz) is 2.8 to 3.0 dB weaker than theirs was. Measured in the game's real output at -20: while
  // words were being said the line stood 7.4, 7.1, 4.5 and 7.5 dB over everything else (start, offer, peak, way home)
  // where the first narrator had stood 13.7, 7.9 and 8.6 on the first three, and at the peak, the busiest moment of an
  // outing, it was under 3 dB over for 40 % of its speaking time. Three dB puts its speech band where theirs was.
  line: -17,
} as const;

/** how far the butterfly's wings must sit under the grass it flies through, dB (a tested rule) */
export const WINGS_UNDER_GRASS_DB = 8;

/**
 * The player's sound settings, kept with their progress in `progress.section('sound')`: the section
 * and the key names are the ones prompt 07's gear sheet already binds (`ui/logic/gear.ts`,
 * SOUND_DEFAULTS: master, music, effects, quieter, pteranodonVoice). 07's sheet has one row for
 * "the bay, the engines, your own moves": while `world` is absent from the section it follows
 * `effects`, so that row works as labelled. `world`, `voice` and `voiceOn` are the rows asked of
 * 07 in REQUESTS.md (2026-12-20); they work the moment they are written.
 */
/**
 * The narrator. ONE voice reads every line (Lekan, 2026-12-22): there is no choice of narrator, and the only
 * narration settings a player has are on or off (`voiceOn`) and its level (`voice`). A `narrator` key that a build
 * of 2026-12-20 to 22 wrote into a save is left where it is and is not read. The sets that were once selectable
 * are in archive/narrators/ and the game loads none of them.
 */
export const NARRATOR = { id: 'david', name: 'David' } as const;

export interface AudioSettings {
  /** everything (on top of the host's own volume and mute) */
  master: number;
  music: number; effects: number; world: number; voice: number;
  /** one switch that tames engines, wind and music and leaves the moves' confirmations alone */
  quieter: boolean;
  /** narration: spoken lines. Off unless the player turns it on */
  voiceOn: boolean;
  /** the pteranodon's voice is unknown; the game's guess at it is OFF unless the player turns it on (Lekan, 2026-12-20) */
  pteranodonVoice: boolean;
}

export const DEFAULT_SETTINGS: AudioSettings = { master: 1, music: 0.8, effects: 1, world: 1, voice: 1, quieter: false, voiceOn: false, pteranodonVoice: false };

/** what "quieter" takes off, dB */
export const QUIETER = { engineDb: -8, musicDb: -6, windDb: -4, waterDb: -5 } as const;

/** music under an engine: flying is a rest, the engine is the sound; the bed stays, low */
export const MUSIC_UNDER_ENGINE_DB = -9;
/** music in free flight (a chosen animal, nothing accepted): the place and a quiet bed */
export const MUSIC_FREE_FLIGHT_DB = -7;

export function busLevels(s: AudioSettings): Record<BusName, number> {
  return { music: clamp(s.music, 0, 1), effects: clamp(s.effects, 0, 1), world: clamp(s.world, 0, 1), voice: s.voiceOn ? clamp(s.voice, 0, 1) : 0 };
}

export function readSettings(raw: unknown): AudioSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<AudioSettings>;
  const n = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 1) : d);
  const b = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
  const D = DEFAULT_SETTINGS;
  const effects = n(r.effects, D.effects);
  return { master: n(r.master, D.master), music: n(r.music, D.music), effects, world: n(r.world, effects), voice: n(r.voice, D.voice), quieter: b(r.quieter, D.quieter), voiceOn: b(r.voiceOn, D.voiceOn), pteranodonVoice: b(r.pteranodonVoice, D.pteranodonVoice) };
}

/**
 * The narration level a save is given at the moment the player switches narration ON (Lekan's decision, 2026-12-23).
 *
 * An older settings sheet had a level slider for narration, and a save may hold that level at zero. The sheet now
 * shows one control for narration, the switch; with a level of zero the switch would give a narrator who is enabled
 * and silent, with nothing on the sheet to bring him up. So: when narration is switched from off to on and the
 * saved level is zero, the level goes back to the default (1). A level above zero is the player's and is kept.
 *
 * Returns the level to write, or null to leave the save exactly as it is. It is asked ONLY at the switch
 * (adapter.ts narrationSwitchedOn, on the interface's own `settings:change`): reading a save never raises a level,
 * so a save that is loaded, or a sheet that is opened, rewrites nothing, and readSettings above stays a plain read.
 * Master volume and mute are not touched: they are applied after the voice bus, as before.
 */
export function narrationLevelAtSwitchOn(saved: unknown): number | null {
  return typeof saved === 'number' && Number.isFinite(saved) && saved <= 0 ? DEFAULT_SETTINGS.voice : null;
}

// ------------------------------------------------------------------ tempo

/** the music is made at this tempo and may be played from 120 to 140 beats a minute */
export const MUSIC_BPM = 130;
export const BPM_RANGE: [number, number] = [120, 140];
/** beats to a movement, simplest first: a movement on every second beat, on every beat, every third, every fourth */
const WHOLE: [number, string][] = [[2, 'two beats to a movement'], [1, 'a beat to a movement'], [3, 'three beats to a movement'], [4, 'four beats to a movement']];
/** then the two cross-rhythms a body falls into easily: the movement lands on a beat every second or third time */
const CROSS: [number, string][] = [[1.5, 'three beats to two movements'], [4 / 3, 'four beats to three movements']];
/** how far the tempo may sit from the player's own pace and still be "their" tempo (a body entrains to music within a few percent) */
export const TEMPO_PULL = 0.06;

/**
 * The tempo for a player whose comfortable cadence is `perSecond` movements a second (kicks,
 * strokes, wing beats): a simple multiple of it inside 120 to 140 beats a minute, so that a
 * movement made at the player's own pace lands on the beat.
 *
 * Whole numbers of beats to a movement are tried first and may pull the player's pace by up to
 * six percent to stay inside the range (72 kicks a minute gets 140, which invites 70). If no whole
 * number is that close, the two easy cross-rhythms are tried. If nothing is, the nearest is held
 * at the edge of the range. `invites` is the cadence the music then asks for, movements a second.
 */
export function tempoFor(perSecond: number): { bpm: number; ratio: number; words: string; exact: boolean; invites: number } {
  const c = clamp(perSecond, 0.3, 3) * 60;
  const fit = (list: [number, string][]): { bpm: number; ratio: number; words: string; miss: number } | null => {
    let best: { bpm: number; ratio: number; words: string; miss: number } | null = null;
    for (const [m, words] of list) {
      const want = c * m, bpm = clamp(want, BPM_RANGE[0], BPM_RANGE[1]), miss = Math.abs(Math.log(want / bpm));
      if (!best || miss < best.miss - 1e-9) best = { bpm, ratio: m, words, miss };
    }
    return best;
  };
  const whole = fit(WHOLE)!, cross = fit(CROSS)!;
  const pick = whole.miss <= TEMPO_PULL ? whole : cross.miss <= TEMPO_PULL ? cross : whole.miss <= cross.miss ? whole : cross;
  return { bpm: pick.bpm, ratio: pick.ratio, words: pick.words, exact: pick.miss < 1e-6, invites: pick.bpm / 60 / pick.ratio };
}

/**
 * In the game the arcade's sound and Tidewater's own soundscape reach the loudspeakers side by side, each after its
 * own limiter, and nothing limits their sum (Tidewater's graph is not the arcade's to re-route). A sortie played in
 * the game with both on (2026-12-20, the M.33, the game's volume at its default 0.8) peaked at -4.4 dBFS together:
 * at full volume that is -0.5, and the two faster aircraft are hotter. So in the game the arcade's output sits this
 * far under its own level: room for the sum. (The listening page and the offline renders are the driver's own level.)
 */
export const BESIDE_TIDEWATER_DB = -2.5;

/** the craft the player has in hand is heard at its own level inside this many metres (graph/placed.ts: holdM): the
 *  game's chase camera is 17 m behind an aircraft on the water, up to 37 m behind the M.33 in flight and 45 m behind
 *  the two racers at 380 km/h (measured in sorties played in the game); 60 leaves room */
export const OWN_CRAFT_HOLD_M = 60;

// ---- where in its file a sound is started
//
// Being started on time is not being heard on time. The first sortie played in the game (2026-12-20) showed an
// engine's catch beginning 149 ms after the call that started it, with nothing late anywhere: the file itself held
// 149 ms of silence before the first cylinder fired. Measured across every sound: the breach's burst came within
// 12 dB of its own peak 237 ms into its file, an oar's catch 190 ms, two of the Pteranodon's three wing strokes
// 355 ms (most of a 2 Hz stroke late). So the manifest carries each one-shot's measured rise (make/manifest.py), and:
//
//   every sound    skips the silence at its head
//   a confirmation (anything that answers a move or marks a physical instant) starts where its body is no more
//                  than BODY.withinS away, and never earlier than BODY.beforeS before it is within 20 dB of its
//                  peak, with a short fade so that starting inside the sound does not click
//
// Music, the phrases of progress, speech, a gust and the Pteranodon's guessed voice keep their own attack: a swell
// is what they are.
export const BODY = {
  /** the body (within 12 dB of the sound's own peak) is heard no later than this after the start */
  withinS: 0.06,
  /** and the start is at least this long before the sound is within 20 dB of its peak, when that is later */
  beforeS: 0.01,
  /** the fade when the start falls inside the sound */
  fadeS: 0.008,
  classes: ['move', 'water', 'oars', 'engine', 'airframe', 'animal', 'world'] as string[],
  not: ['ptero.voice'] as string[],
};

/** is this sound a confirmation: something whose body must come at once? */
export function bodyFirst(id: string, cls: string): boolean { return BODY.classes.includes(cls) && !BODY.not.includes(id); }

/** how far into its file (or its slice) a sound is started, and the fade that needs */
export function startAt(id: string, e: { class: string; rise?: [number, number, number][] }, slice = 0): { lead: number; fade: number } {
  const r = e.rise ? e.rise[Math.min(slice, e.rise.length - 1)] : undefined;
  if (!r) return { lead: 0, fade: 0 };
  const [silent, p20, p12] = r;
  const head = Math.max(0, silent - 0.002);
  if (!bodyFirst(id, e.class)) return { lead: head, fade: 0 };
  const lead = Math.max(head, p20 - BODY.beforeS, p12 - BODY.withinS);
  return { lead, fade: lead > silent + 0.001 ? BODY.fadeS : 0 };
}
