// The approved design's state and what the game supplies to it (07 Glass).
//
// tidewater-design 087e3e8 `src/model.ts` holds sample data (a roster, a story, minutes, a week of 41 active
// minutes) beside its types. Here the types and the navigation are that file's; every value comes from the game
// through `Providers`, and nothing of the prototype's samples, storage, camera or clock is used.

import type { TodayModel, TideModel, LogModel, EndingModel } from '../logic/models';
import type { GearSection } from '../logic/gear';
import type { GlassStyle } from '../logic/glassStyle';

/** model.ts `Page` (its "Today's swim" is `Summary` here; `Notice` and `Card` are the game's own two: the note before
 *  the camera is first used, and any card another part of the game shows) */
export type Page =
  | 'Controls' | 'Today' | 'Bodies & craft' | 'The log' | 'Help' | 'Settings' | 'Paused' | 'Summary'
  | 'Stand tall' | 'Sea trial' | 'Breach' | 'Finish' | 'Flight' | 'Input' | 'Notice' | 'Card' | 'Credits';

export interface ListState { query?: string; search?: boolean; index?: number; full?: boolean; detail?: boolean; direct?: boolean; scroll?: number }
export interface ViewState { tab?: number; lists?: ListState[]; step?: number; outfit?: boolean; help?: string }
export interface Route { page: Page; focus?: string; scroll?: number; view: ViewState }

/** a character: an animal, or an aircraft or a boat */
export interface Body { id: string; name: string; kind: string; line: string }
/** model.ts `typeOf`: what the launch button says for a character */
export const typeOf = (b: { kind: string }): 'Fly' | 'Row' | 'Swim' => (b.kind === 'fly' || b.kind === 'bird' ? 'Fly' : b.kind === 'row' || b.kind === 'paddle' ? 'Row' : 'Swim');
/** model.ts `activity` */
export const activity = (b: { kind: string }): 'flight' | 'row' | 'swim' => (typeOf(b) === 'Fly' ? 'flight' : typeOf(b) === 'Row' ? 'row' : 'swim');
/** an aircraft or a boat (the design's second list); the animals are the swimmers and the flying animals */
export const isCraft = (b: { kind: string }): boolean => b.kind !== 'swim' && b.kind !== 'bird';
/** model.ts `clock` */
export const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
export const cap = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);

/** model.ts `Plan`: what the next outing will be. The character is an id; length and mood are the game's own ids. */
export interface Plan { body: string; length: string; mood: string }
/** an outing under way: the plan it was launched with, which browsing and planning never change */
export interface Outing extends Plan { minutes: number; startedAt: number }
/** an outing that has ended: how long it ran */
export interface Completed extends Outing { elapsedSec: number }

/** model.ts `Attempt`: one leap, as heights over time. `samples` is null when the game recorded no comparable trace. */
export interface Attempt { samples: number[] | null; meters: number[]; tier: string; first?: boolean }
/** model.ts `target`: the teaching guide. Relative height in metres, at 150 ms intervals from dive onset. */
export const TARGET = [0, -0.02, -0.16, -0.49, -0.91, -1.12, -1.06, -0.74, -0.19, 0.47, 1.03, 1.29, 1.37, 1.39];
/** the meters' white mark (style.css `.meter b { inset: -4px auto -4px 68% }`) */
export const METER_TARGET = 0.68;

export const VIEW = ['Full body', 'Seated', 'Keyboard'] as const;

export interface PlaceInfo { name: string; text: string; found: boolean }
/** an entry of the log that is not a place: what it is called, what the log says of it, and (asked for) the rest */
export interface StoryInfo { name: string; text: string; more: string; rows?: [string, string][]; found: boolean }

/** What the game gives the interface. Each is read when a page is drawn; none is cached by the interface. */
export interface Providers {
  // ---- characters
  bodies(): Body[];
  /** who the player is in the bay now */
  who(): Body;
  /** become this character, now. Called when an outing is launched, never while choosing or browsing. */
  become(id: string): void;
  // ---- today and the week (02's director where it is in the build; the bay's own figures where it is not)
  today(): TodayModel;
  tide(): TideModel;
  setLength(id: string): void;
  setMood(id: string): void;
  /** the bay just now: is it night, a few words for the hour, and (where 02 is in the build) its words for the day */
  conditions(): { night: boolean; title: string; line: string };
  /** how many of the bay's places are found, and what they are */
  places(): PlaceInfo[];
  stories(): StoryInfo[];
  log(): LogModel | null;
  /** the Breach side game: is a round running, the best there has been (metres of air), and the water it needs */
  breach(): { active: boolean; bestM: number; canStart: boolean } | null;
  /** what the rest of the game offers on the menu just now (the Breach line, the field guide, finishing): [id, action] */
  actions(): [string, { label: string; onPress(): void; pressed?: boolean; visible?: boolean }][];
  // ---- the outing
  /** start playing: the director begins its current if there is one */
  begin(): void;
  /** end the outing now: the game answers with its own results */
  finish(): void;
  /** is there something in the game that ends an outing when its time is up (02's director) */
  timed(): boolean;
  /** seconds of play in this session, and what was done in it */
  session(): { playSec: number; activeSec: number; kicks: number; leaps: number; bestLeapM: number };
  // ---- how you play
  /** 0 full body, 1 seated, 2 keyboard: what the game is taking its input from now */
  input(): 0 | 1 | 2;
  /** the player chose how to play: the body (the camera is asked for; standing or seated is what it then sees) or the keyboard */
  setInput(i: 0 | 1 | 2): void;
  camera: { allowed: boolean; on(): boolean; want(): void };
  /** 01's verb is in the build: the dolphin dives while C (or a squat) is held and bursts when it is let go. Without it
   *  the dolphin is Tidewater's own: Space swims, W dives, S climbs, and a leap is a dive and a fast climb. The
   *  interface says the keys of whichever is running. */
  verb(): boolean;
  /** the last leap as the game measured it, or null where no comparable trace exists */
  leap(): Attempt | null;
  /** the dolphin's assist (full, standard, expert), where the swim simulation is running */
  assist(): { options: string[]; get(): number; set(i: number): void } | null;
  /** take "upright" again (the body layer's standing start), with its own progress. Null while no body is tracked. */
  standTall(): { start(): void; phase: string; progress: number; calibrations: number } | null;
  /** 01's forty second sea trial. Null where 01 is not in the build. */
  seaTrial(): { start(): void; active: boolean } | null;
  /** 05's mouse aim for the flying animals, where 05 is in the build */
  mouseAim(): { get(): boolean; set(v: boolean): void } | null;
  // ---- every setting of the game, as it lists them (07's own and other owners')
  gear(): GearSection[];
  ui: {
    glass(): GlassStyle; glassAvailable(s: GlassStyle): boolean;
    large(): boolean;
    /** small things the interface itself remembers (which character is planned next, the leap guide, the saved copy) */
    get(key: string): unknown; set(key: string, value: unknown): void;
    /** is the page dark now (the bay at night, or the player's choice) */
    dark(): boolean;
  };
  /** how a character is played, as its owner wrote it (the help slot): for the character in hand, or by id where known */
  help(id?: string): { title: string; body: { move: string; does: string }[]; keys: { keys: string; does: string }[]; note?: string };
  credits(): { title: string; rows: { what: string; who: string; kind?: string }[] }[];
  ending(data: unknown): EndingModel;
  /** 02's choice of something to wear, offered on a result (null where 02 is not in the build, or offers none) */
  look(data: unknown): { title: string; options: { id: string; name: string }[]; choose(id: string): boolean } | null;
  /** press a key of the game's own (the play display's Kick and Dive are the keyboard's Space and C) */
  key(code: string, down: boolean): void;
}
