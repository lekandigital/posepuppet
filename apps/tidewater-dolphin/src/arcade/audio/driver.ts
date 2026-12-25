// The arcade layer's sound: one driver behind the kernel's sound seam.
//
// It listens (every bus event, as published) and it reads (the craft in hand's telemetry and the
// other owners' state blocks, once a frame). It calls nobody, moves nothing, and never looks at a
// model's nodes or clips. Each kind of sound is a "part" (./parts): the verb's moves, music, the
// seaplanes, rowing, the flying animals, places and progress, the voice.
//
// The driver is given its world through AudioWorld, so the same code is driven by the game
// (module.ts), by the listening page's scripted sequences (listen/), by the offline renders the
// measurements are made from, and by the soak test in Node.

import type { Vec3 } from './acoustics';
import { Bank, Core, Shots, type Census, type Shot, type ShotOpts } from './graph/core';
import type { Listener } from './graph/placed';
import { busLevels, type AudioSettings } from './mix';
import { Animals } from './parts/animals';
import { Moves } from './parts/moves';
import { Music } from './parts/music';
import { Progress } from './parts/progress';
import { Rowing } from './parts/rowing';
import { Seaplane } from './parts/seaplane';
import { Underwater } from './parts/underwater';
import { narrationIn, Voice, VoiceCues } from './parts/voice';

/** the craft the player is aboard: what it says of itself, where it is, how it moves */
export interface CraftNow { id: string; kind: string; t: Record<string, unknown>; pos: Vec3; vel: Vec3 }

export interface AudioWorld {
  craft(): CraftNow | null;
  /** another owner's state block by name (`bird`, `flight`, `flyCourse`, `current`, `outing`), or null when that owner is not in the build */
  block(name: string): Record<string, unknown> | null;
  /** a place of the bay by id (the kernel's places registry), or null when it is not in this world */
  place(id: string): Vec3 | null;
  /** the player's own body when it is not a craft: where the dolphin is and how fast (null aboard a craft or ashore) */
  swimmer(): { x: number; y: number; z: number; speed: number } | null;
}

export interface Deps {
  core: Core; bank: Bank; shots: Shots; world: AudioWorld;
  settings: () => AudioSettings;
  rnd: () => number;
  /** seconds on the driver's own clock (advances with frame()) */
  now: () => number;
  nowMs: () => number;
  /** play a file once (graph/core Shots.play), and note how late it started after the event that asked for it */
  play: (id: string, o: ShotOpts) => Shot | null;
}

export type Data = Record<string, unknown>;
export interface Part {
  /** groups this part wants loaded from the start */
  groups?: string[];
  onEvent?(type: string, d: Data, at: { t: number; ms: number }): void;
  frame?(dt: number, l: Listener): void;
  /** a line for the `audio` state block */
  state?(): Record<string, unknown>;
}

export const num = (o: Data | null | undefined, k: string, d = 0): number => (o && typeof o[k] === 'number' && Number.isFinite(o[k] as number) ? (o[k] as number) : d);
export const str = (o: Data | null | undefined, k: string, d = ''): string => (o && typeof o[k] === 'string' ? (o[k] as string) : d);

export interface Heard { id: string; by: string; lateMs: number; t: number }

export class ArcadeAudio {
  readonly core: Core; readonly bank: Bank; readonly shots: Shots;
  readonly parts: { moves: Moves; music: Music; seaplane: Seaplane; rowing: Rowing; animals: Animals; underwater: Underwater; progress: Progress; voice: Voice };
  private list: Part[];
  private t = 0;
  private settingsNow: AudioSettings;
  /** the last sounds started, newest last (the latency test reads this) */
  readonly heard: Heard[] = [];
  private pendingEvent: { type: string; ms: number } | null = null;
  events = 0;
  /** told of every sound started: (id, the event that asked, ms from its publication to the start, the event's own ms, whether it began at once (no deliberate delay), the sound's own output, seconds from its start to its body, whether it is a confirmation) */
  onPlayed: ((id: string, by: string, scheduledMs: number, eventMs: number, atOnce: boolean, from: AudioNode, bodyIn: number, confirm: boolean) => void) | null = null;
  /** events that arrived and that no part answers and no reason covers (SILENT below): a new event from another owner */
  readonly unknown = new Map<string, number>();

  constructor(ctx: BaseAudioContext, bank: Bank, world: AudioWorld, settings: AudioSettings, rnd: () => number = Math.random, private nowMs: () => number = () => (typeof performance !== 'undefined' ? performance.now() : 0), cues?: VoiceCues) {
    this.core = new Core(ctx); this.bank = bank; this.shots = new Shots(this.core, bank, rnd);
    this.settingsNow = settings;
    const deps: Deps = {
      core: this.core, bank, shots: this.shots, world, settings: () => this.settingsNow, rnd, now: () => this.t, nowMs,
      play: (id, o) => {
        const shot = this.shots.play(id, o);
        if (shot) {
          const l = this.late(), lateMs = l.ms + (o.delay ?? 0) * 1000;
          this.heard.push({ id, by: l.by, lateMs, t: this.t });
          if (this.heard.length > 400) this.heard.shift();
          this.onPlayed?.(id, l.by, lateMs, this.pendingEvent?.ms ?? 0, !o.delay, shot.gain, shot.bodyIn, shot.confirm);
        }
        return shot;
      },
    };
    this.parts = { moves: new Moves(deps), music: new Music(deps), seaplane: new Seaplane(deps), rowing: new Rowing(deps), animals: new Animals(deps), underwater: new Underwater(deps), progress: new Progress(deps), voice: new Voice(deps, cues) };
    this.list = Object.values(this.parts) as Part[];
    this.applySettings();
  }

  /** can this build speak: every line of the narrator's set is in the manifest */
  narrates(): boolean { return narrationIn(this.bank.manifest); }

  /** the groups to fetch before anything can sound (the rest load when they are first wanted) */
  coreGroups(): string[] { return [...new Set([...this.parts.voice.groups, ...this.list.flatMap((p) => p.groups ?? [])])]; }
  async loadCore(): Promise<void> { await Promise.all(this.coreGroups().map((g) => this.bank.load(g))); }

  setSettings(s: AudioSettings): void {
    if (!s.voiceOn && this.settingsNow.voiceOn) this.parts.voice.disable();
    this.settingsNow = s;
    this.applySettings();
  }
  get settings(): AudioSettings { return this.settingsNow; }
  private applySettings(): void {
    const b = busLevels(this.settingsNow);
    for (const name of Object.keys(b) as (keyof typeof b)[]) this.core.setBus(name, b[name]);
    this.setMaster(this.hostVolume, this.hostMuted);
  }

  /** every bus event, as it is published */
  onEvent(e: { type: string; t: number; ms: number; data: unknown }): void {
    this.events++;
    const d = (e.data && typeof e.data === 'object' ? e.data : {}) as Data;
    this.pendingEvent = { type: e.type, ms: e.ms };
    for (const p of this.list) p.onEvent?.(e.type, d, e);
    this.pendingEvent = null;
    if (!HANDLED.has(e.type) && !SILENT_BY_DESIGN.has(e.type)) this.unknown.set(e.type, (this.unknown.get(e.type) ?? 0) + 1);
  }

  /** how late a sound asked for now is, against the event that asked (ms) */
  late(): { by: string; ms: number } {
    return this.pendingEvent ? { by: this.pendingEvent.type, ms: Math.max(0, this.nowMs() - this.pendingEvent.ms) } : { by: 'frame', ms: 0 };
  }

  /** once a frame */
  frame(dt: number, l: Listener): void {
    this.t += dt;
    const voice = this.parts.voice;
    if (voice.cues.opening !== null) {
      this.pendingEvent = { type: 'outing:start', ms: voice.cues.opening };
      try { voice.tryOpening(); } finally { this.pendingEvent = null; }
    }
    this.core.tick();
    this.core.listen(l.underwater, l.depth, dt);
    for (const p of this.list) p.frame?.(dt, l);
  }

  private hostVolume = 1; private hostMuted = false;
  /**
   * The host's own volume and mute (Tidewater's M key; 07's Sound switch through the seam), under the player's own Master.
   * `volume` is Tidewater's own value, 0 to 1 as its slider has it. Tidewater's soundscape turns that into a gain by
   * SQUARING it (a perceptual taper: SoundScape._applyVolume), and the arcade's sound does the same. It did not: at
   * the default 0.8 the arcade's sound sat 1.9 dB over the sea it is in, and turning the game down to 0.5 turned the
   * arcade's sound UP against it by 6 dB (read in Tidewater's source on 2026-12-20, while writing a check of the
   * controls in a real browser).
   */
  setMaster(volume: number, muted: boolean): void {
    this.hostVolume = volume; this.hostMuted = muted;
    const v = Math.min(1, Math.max(0, volume));
    this.core.setMaster(v * v * this.settingsNow.master * this.hostTrim, muted);
  }

  private hostTrim = 1;
  /** a fixed trim of the whole output, dB: the game's adapter leaves room for Tidewater's own soundscape beside it (mix.ts) */
  setHostTrim(db: number): void { this.hostTrim = Math.pow(10, db / 20); this.setMaster(this.hostVolume, this.hostMuted); }

  state(): Record<string, unknown> {
    const c: Census = this.core.census;
    const out: Record<string, unknown> = {
      running: (this.core.ctx as AudioContext).state ?? 'offline', t: Math.round(this.t * 10) / 10, events: this.events,
      sources: c.sources, nodes: c.nodes, shots: c.shots, loops: c.loops, started: c.started, ended: c.ended,
      decodedS: Math.round(this.bank.decodedSeconds), under: Math.round(this.core.underwater * 100) / 100, closeIn: Math.round(this.core.closeIn * 100) / 100,
      last: this.heard.slice(-6).map((h) => `${h.id}<${h.by}+${Math.round(h.lateMs)}ms`),
    };
    for (const [name, p] of Object.entries(this.parts) as [string, Part][]) { const s = p.state?.(); if (s) out[name] = s; }
    return out;
  }
}

/**
 * Events that have no sound on purpose, each with its reason. Anything else that arrives and
 * starts nothing is counted in `unknown` and shown by the state block, so that a new event from
 * another owner is noticed instead of passing in silence.
 */
export const SILENT: Record<string, string> = {
  'body:lost': 'Tracking lost is "nothing alarming" in the feedback table: the dolphin glides on and a small note appears. A sound would read as a fault of the player\'s.',
  'body:found': 'As body:lost: coming back into view is not an achievement.',
  'body:framing': 'A change of framing is the body layer\'s business; the interface says it.',
  'chain:end': 'A chain ending is the absence of the next link. A sound for it would punish stopping.',
  'event:decline': 'Declining an event is swimming on: the game never marks it.',
  'event:tick': 'The number on screen ticks; sound follows the moves that earn it, not the count.',
  'passage:abandon': 'Leaving a passage is not a failure.',
  'fly:lap:abandon': 'Giving up a lap is not a failure.',
  'outing:aside': 'The outing waits while the player flies an animal: the music steps back (music part), nothing is announced.',
  'outing:resume': 'As outing:aside: the outing is taken up again without a word; the music follows the body again.',
  'mode:change': 'Who the player is changes with craft:board and craft:leave, which have their sounds.',
  'craft:reset': 'A tow home happens off stage.',
  'fly:throttle': 'The lever is heard in what the engine does a moment later.',
  'fly:view': 'The view is heard as the cockpit and outside mixes crossing.',
  'fly:castoff': 'The mooring line slipping is under the engine starting; there is no recording that would carry over it.',
  'flight:control': 'Who has the controls is the interface\'s to say.',
  'current:day': 'The day\'s conditions set Tidewater\'s own soundscape (its hour, wind and surf); nothing is added here until prompt 08 publishes world:time and world:weather.',
  'world:time': 'Tidewater\'s own soundscape follows the hour (birds by time of day, crickets at night).',
  'world:weather': 'Tidewater\'s own soundscape follows wind and surf.',
  'world:appearance': 'The whale and a low pass are heard as themselves (Tidewater\'s whale; a placed source), not announced.',
  'session:finish': 'Keel-era: outing:end is the event that has the ending\'s music.',
  'jump': 'Keel-era: air:apex and entry carry the leap\'s sounds once prompt 01 is in the build (used only when they never arrive).',
  'postcard:taken': 'A still is taken silently: a shutter would be a camera in a world that has none.',
  'welcome:back': 'Coming back is greeted by Luma and the day, not by a jingle.',
  'kick': 'A counted kick always sounds; listed here only for a kick that arrives before the sounds have loaded.',
  'glide': 'Gliding is the wing\'s air, which follows the bird state every frame.',
  'bird:air': 'Rising air is felt in the climb and heard as the air over the wing changing; a signal for it would be an instruction.',
  'bird:rest': 'Resting is quiet. (The pteranodon\'s rare, speculative call is timed by the animals part, not by this event.)',
  'bird:surface': 'The murre is deferred (Lekan, 2026-12-09); the listener going under is already heard.',
  'plunge': 'The murre\'s dive through the surface: the murre is deferred (Lekan, 2026-12-09), and neither animal that was built goes under.',
  'pullout': 'The murre\'s pull-out from its dive: the murre is deferred (Lekan, 2026-12-09).',
  'flap': 'The kernel\'s legacy flap is published beside bird:beat, which has the wing\'s sound.',
  'trial:done': 'The sea trial ends into play; body:calibrated has the small confirmation.',
  'log:entry': 'A page of the log is turned by the interface; chapter:open has the sound.',
  'sealegs:level': 'Sea legs are a quiet measure of the player against themselves; the ending says it.',
  'tide:harbour': 'The harbour lighting is seen; tide:kept and tide:lighthouse carry the week\'s two sounds.',
  'event:accept': 'Taking an event on is swimming through its gate: the gate\'s own soft tone is event:offer\'s.',
  'breach:round': 'Keel-era side game; the leap itself has its sounds.',
  'craft:refuse': 'Being refused is said in the prompt; a sound would scold.',
  'fly:lap:start': 'Crossing the line starts a clock the interface shows.',
  'deep:layer': 'Going into the deep layer and coming out of it (prompt 19) is heard as depth itself: the weight of water follows the listener\'s depth continuously, and a signal at one depth would be a step in it.',
  'settings:change': 'The interface saying a setting was changed (prompt 07). The narration switch is applied immediately, including the legacy level rule (a narration level of zero put back to the default when narration is switched on: adapter.ts narrationSwitchedOn, called by module.ts).',
  'ui:theme': 'The interface changing between its light and dark themes (prompt 07): something seen. Listed because it arrives in any build that has the interface: of the 68 kinds of event the merged game sent the sound over twenty-one plays on 2026-12-23 it was the only one in neither list.',
  'ui:glass': 'The interface saying which glass style is drawn (prompt 07): something seen. Published whenever a player changes the style in Settings; in neither list until every event the combined trial declares or publishes was laid against these two lists on 2026-12-25.',
  'outing:homeward': 'The outing turning for home because the time that is left is the way home\'s (prompt 02, 2026-12-25): the events not begun are put down without a word. Nothing is announced here either: `outing:glide` follows it when the player is swimming, and that is the event with the way-home line and its music.',
  'ending:view': 'The dolphin\'s camera rising to the finishing place\'s view at an outing\'s ending (prompt 01, 2026-12-25): something seen. The ending has its music at `outing:end`, and the eye leaving the water is heard as the surface itself, because the listener is the camera. Not in candidate A; listed from 01\'s declaration so that the combined build does not count it as unknown.',
  'ending:ready': 'The ending\'s view has been held and the results may come (prompt 01, 2026-12-25): a word for the interface, with nothing to hear.',
  'trial:cancel': 'A sea trial called off by the player (prompt 01, 2026-12-25): nothing was learned and nothing is announced; `trial:step` has the small confirmation of a step that was taken.',
  'bird:course': 'A climb or a descent held for the player of a flying animal, beginning or ending (prompt 05, 2026-12-25). The beats given for the player are heard as beats (`bird:beat`) and the air over the wing follows the bird state every frame; a signal for the course itself would be an instruction.',
  'audio:tape': 'The sound\'s own record of what it was told, published only under ?soundProbe for the harness to keep.',
  'audio:probe': 'The sound\'s own measurements, published only under ?soundProbe for the harness to keep.',
};
const SILENT_BY_DESIGN = new Set(Object.keys(SILENT));

/**
 * Every event a part answers, with a sound or with a change of state (a loop cut, a layer of music, a
 * switch). test/arcade/audio/driver.ts reads the parts' own source and fails if this list and the
 * code disagree, so it cannot go stale.
 */
export const ANSWERED: readonly string[] = [
  'air:apex', 'air:start', 'bird:beat', 'bird:dip', 'bird:gust', 'bird:land', 'bird:rest', 'bird:stall', 'bird:takeoff', 'bird:vault',
  'body:calibrated', 'burst', 'chapter:open', 'coil:full', 'craft:alight', 'craft:board', 'craft:engine', 'craft:leave', 'craft:mishap',
  'craft:takeoff', 'deep:touch', 'dive:end', 'dive:start', 'entry', 'event:accept', 'event:end', 'event:offer', 'flight:damage', 'flight:failure',
  'flight:flutter', 'flight:skim', 'flight:strain', 'fly:lap', 'fly:pylon', 'fly:touch', 'jump', 'kick', 'mark:earned', 'outing:aside', 'outing:end',
  'outing:glide', 'outing:peak', 'outing:resume', 'outing:segment', 'outing:start', 'passage:end', 'passage:start', 'place:arrive', 'place:first',
  'porpoise', 'rival:beaten', 'row:catch', 'row:powerten', 'row:release', 'row:run', 'stroke', 'surge:tier', 'tide:kept', 'tide:lighthouse',
  'trial:step', 'verb:run',
];
const HANDLED = new Set(ANSWERED);
