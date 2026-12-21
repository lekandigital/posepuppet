// The bay's moods (08 The Bay): what a day's conditions are made to look like, as numbers for
// Tidewater's OWN controls. Pure data and arithmetic; world/bay/BayWorld.js sets the controls.
//
// The day is not decided here. 02 The Current owns the calendar (progress/calendar.ts: the hour, the
// sky, the swell, the moon and the whale of a date, from the kernel clock's 'weather' stream) and
// publishes it as `current:day`. This file answers one question: given those conditions, what are
// the sun's hour, the cloud cover, the haze, the sea, the light under water and the exposure? In a
// build without 02 nothing is decided at all and the world is left exactly as Tidewater has it,
// unless a mood is asked for by name (?bayMood=noon|evening|haze|overcast|moonlit).
//
// Every figure is a setting of a control Tidewater already has (its Sky, Ocean and Shore tabs set the
// same ones); the defaults in DEFAULTS are what the game ships with. They were set by looking at the
// same cameras above and below water in each mood (docs/arcade/08-bay.md, "The moods").

export type Sky = 'clear' | 'gold' | 'haze' | 'overcast' | 'moonlit';
export type MoodName = 'noon' | 'evening' | 'haze' | 'overcast' | 'moonlit';
export type SeaPreset = 'Calm' | 'Breezy';

/** the day as 02 publishes it (`current:day`); only these fields are read */
export interface Day { hour: number; sky: Sky | string; swell: number; moonlit?: boolean; whale?: boolean; date?: string }

export interface Mood {
  name: MoodName;
  sky: Sky;
  /** the sun's hour, 0..24 */
  hour: number;
  /** Tidewater's sea state by its own name, and the long swell's height (its `fft.swell.scale`; 0.28 calm, 0.48 breezy) */
  sea: SeaPreset;
  swellScale: number;
  /** 0 calm … 1 a long swell, as 02's calendar counts it: what `world:weather` says */
  swell: number;
  /** cloud cover 0..1 (0.49 as shipped) */
  clouds: number;
  /** haze density (1.6) and the sun's shafts in the air (1.0) */
  haze: number;
  airShafts: number;
  /** under water: light shafts (1.0), caustics (0.75), marine snow's opacity as a multiple of what it is */
  shafts: number;
  caustics: number;
  snow: number;
  /** exposure (0.55), the environment light's multiplier (1), the moonlight's multiplier (1: only a night has any) */
  exposure: number;
  env: number;
  moon: number;
  /** bloom (0.05): raised at night so that a lit lamp glows */
  bloom: number;
  /** living light in the water: 0 none … 1 */
  glow: number;
  /** a few words, for a person */
  words: string;
}

/** what the game ships with (read back from the running page on 2026-12-21; DolphinApp.js, DolphinAppUI.js) */
export const DEFAULTS = { hour: 16.2, clouds: 0.49, haze: 1.6, airShafts: 1.0, shafts: 1.0, caustics: 0.75, exposure: 0.55, env: 1, bloom: 0.05, swellCalm: 0.28, swellBreezy: 0.48 } as const;

/** at or under this a day is calm (02's director offers a calm card only then: director/events.ts CALM_SWELL) */
export const CALM_SWELL = 0.3;
/** from this a long swell is running (02's calendar: 0.75 to 1) */
export const LONG_SWELL = 0.75;

const BASE: Record<MoodName, Omit<Mood, 'hour' | 'sea' | 'swellScale' | 'swell'>> = {
  noon: { name: 'noon', sky: 'clear', clouds: 0.36, haze: 1.3, airShafts: 1.0, shafts: 1.35, caustics: 0.9, snow: 1, exposure: 0.55, env: 1, moon: 1, bloom: 0.05, glow: 0, words: 'Clear noon' },
  evening: { name: 'evening', sky: 'gold', clouds: 0.44, haze: 2.1, airShafts: 1.3, shafts: 1.5, caustics: 0.8, snow: 1.15, exposure: 0.66, env: 1.25, moon: 1, bloom: 0.07, glow: 0, words: 'Golden evening' },
  haze: { name: 'haze', sky: 'haze', clouds: 0.5, haze: 2.7, airShafts: 0.9, shafts: 1.1, caustics: 0.7, snow: 1.2, exposure: 0.57, env: 1.05, moon: 1, bloom: 0.05, glow: 0, words: 'Soft haze' },
  overcast: { name: 'overcast', sky: 'overcast', clouds: 0.93, haze: 2.3, airShafts: 0.25, shafts: 0.4, caustics: 0.3, snow: 1.3, exposure: 0.62, env: 1.15, moon: 1, bloom: 0.05, glow: 0, words: 'Overcast' },
  // (set by looking, 2026-12-21: at 3.2 times the roof stone and the wreck were black from under water; at 11 the
  // sea's glitter was white. Eight, with more of it given to the sky's own light than to the moon's disc: BayWorld._hookMoon)
  moonlit: { name: 'moonlit', sky: 'moonlit', clouds: 0.26, haze: 1.2, airShafts: 0.6, shafts: 1.6, caustics: 1.2, snow: 0.8, exposure: 1.6, env: 2.6, moon: 8, bloom: 0.12, glow: 1, words: 'A full moon on the water' },
};

/** the hours each mood is shown at when it is asked for by name (a day from the calendar brings its own) */
export const MOOD_HOURS: Record<MoodName, number> = { noon: 12.6, evening: 17.4, haze: 15.2, overcast: 12.2, moonlit: 21.6 };

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** which mood a sky is */
export function moodOfSky(sky: string): MoodName {
  return sky === 'gold' ? 'evening' : sky === 'haze' ? 'haze' : sky === 'overcast' ? 'overcast' : sky === 'moonlit' ? 'moonlit' : 'noon';
}

/** The sea a swell figure means: calm at or under 0.3 (Tidewater's "Calm"), its usual "Breezy" above, and from 0.75 the
 *  long swell raised (toward 0.85 at 1) with the local wind left as it is: long, not rough. */
export function seaFor(swell: number): { sea: SeaPreset; swellScale: number } {
  const s = clamp(swell, 0, 1);
  if (s <= CALM_SWELL) return { sea: 'Calm', swellScale: DEFAULTS.swellCalm };
  if (s < LONG_SWELL) return { sea: 'Breezy', swellScale: DEFAULTS.swellBreezy };
  return { sea: 'Breezy', swellScale: 0.7 + 0.15 * ((s - LONG_SWELL) / (1 - LONG_SWELL)) };
}

/** the mood of a day's conditions */
export function moodFor(day: Day): Mood {
  const name = day.moonlit ? 'moonlit' : moodOfSky(String(day.sky));
  const b = BASE[name];
  const sea = seaFor(day.swell);
  const long = day.swell >= LONG_SWELL;
  return { ...b, hour: clamp(day.hour, 0, 24), sea: sea.sea, swellScale: sea.swellScale, swell: clamp(day.swell, 0, 1), words: b.words + (long ? ', a long swell running' : day.swell <= CALM_SWELL ? ', the sea calm' : '') };
}

/** a mood asked for by name (?bayMood=): its own hour, and the sea its name suggests (overcast brings the long swell) */
export function moodByName(name: string): Mood | null {
  if (!(name in BASE)) return null;
  const n = name as MoodName;
  const swell = n === 'overcast' ? 0.85 : n === 'moonlit' ? 0.22 : n === 'noon' ? 0.25 : 0.4;
  return moodFor({ hour: MOOD_HOURS[n], sky: BASE[n].sky, swell, moonlit: n === 'moonlit' });
}

/**
 * Adjustments from the URL (?bayTune=exposure:1.3,moon:4,clouds:0.9): a figure of the mood replaced for one visit,
 * so that a look can be tried without a new build. Unknown names and things that are not numbers are left out.
 */
export function tune(m: Mood, spec: string | null | undefined): Mood {
  if (!spec) return m;
  const out: Record<string, unknown> = { ...m };
  for (const part of spec.split(',')) {
    const [k, v] = part.split(':');
    const n = Number(v);
    if (k && k in m && typeof (m as unknown as Record<string, unknown>)[k] === 'number' && Number.isFinite(n)) out[k] = n;
  }
  return out as unknown as Mood;
}

/** the weekly lights: the lighthouse's lamp from 75 active minutes in the week, the harbour's lanterns from 150 (core/Progress.ts WEEK_MARKS_MIN) */
export function weekLights(activeSec: number, marksMin: readonly number[] = [75, 150]): { lamp: boolean; lanterns: boolean } {
  return { lamp: activeSec >= marksMin[0]! * 60, lanterns: activeSec >= marksMin[1]! * 60 };
}

/** how much of a lamp's light shows at an hour: full at night, a third by day (a lit lantern behind glass), rising through dusk. `night` is Tidewater's own 0..1. */
export function lampShare(night: number): number {
  return 0.3 + 0.7 * clamp(night, 0, 1);
}

/**
 * A lighthouse's flash as seen from a bearing: the lantern turns once in `period` seconds and throws `beams`
 * beams; an eye sees a flash as each sweeps past. 0..1, a narrow peak on a low steady glow.
 * `bearing`: the direction from the lamp to the eye, radians.
 */
export function flashAt(t: number, bearing: number, period = 10, beams = 2, steady = 0.22): number {
  const a = (t / period) * Math.PI * 2 * beams - bearing * beams;
  const c = 0.5 + 0.5 * Math.cos(a);
  return steady + (1 - steady) * Math.pow(c, 24);
}
