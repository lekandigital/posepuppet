// David reads the six locally supplied clips. No selection, generation or fallback.
// The game can begin an outing before a click has unlocked the host context or before
// the bank has decoded the first line. Only the opening can wait, never gameplay.
import { MIX, NARRATOR } from '../mix';
import { str, type Data, type Deps, type Part } from '../driver';
import type { Shot } from '../graph/core';
import { GIVES_WAY } from './progress';

export interface Line { id: string; text: string; when: string }

/** the script: what is said, and the moment it is for */
export const LINES: Line[] = [
  { id: 'start', text: 'The current is waiting.', when: 'outing:start (a swim or a voyage; never a dip, never free swimming)' },
  { id: 'offer', text: 'There is a line of light ahead.', when: 'the first event:offer of an outing' },
  { id: 'peak', text: 'The water is with you. Take it.', when: 'outing:peak: the day\'s biggest event begins' },
  { id: 'swell', text: 'The swell is still there, if you want it.', when: 'the surge falls a tier during an event (once in an event)' },
  { id: 'flat', text: 'The sea laughed. So can you.', when: 'a second flat entry in a row' },
  { id: 'glide', text: 'Home is this way. Let the bay carry you.', when: 'outing:glide' },
];

/** the least time between two lines, seconds */
export const LINE_GAP_S = 25;
/** the line for a second flat entry waits this long after the entry: the slap and its bubbles are heard, then the
 *  line. (Said in the same instant it stood 2 dB over the splash it is about, for either narrator: measured.) */
export const FLAT_LINE_AFTER_S = 0.8;
/** a line asked for while a phrase of progress is still ringing (a mark earned, a place found: parts/progress.ts)
 *  begins this long after the phrase did. Measured in the game's real output on 2026-12-22, in three outings: the way
 *  home is announced in the same frame as the last event's mark, the line (-20 LUFS) and the mark's bell (-21) began
 *  together, and "Home is this way." stood from 2 dB over to 2 dB under everything else for its first 1.2 s (2 to
 *  3 dB over as a whole, where the other lines stand 6 to 10). The three marks have fallen 10 to 15 dB by 1.3 s. */
export const LINE_AFTER_PHRASE_S = 1.3;
/** the music stays down under a line for this long at least, and for the whole of a longer line (the longest
 *  reading is 4.455 s: with a fixed 2.2 s the music would come back up under its last words) */
export const LINE_DUCK_S = 2.2;

/** where the narrator's clips are: the sound ids' prefix, and the group they are fetched as (the core's) */
export const NARRATOR_SET = { prefix: `voice.${NARRATOR.id}.`, group: `voice.${NARRATOR.id}` } as const;

/** the sound the narrator reads a line with */
export const lineId = (id: string): string => `${NARRATOR_SET.prefix}${id}`;

/** can this build speak: is every one of the six lines in its manifest */
export function narrationIn(manifest: { sounds: Record<string, unknown> }): boolean {
  return LINES.every((l) => lineId(l.id) in manifest.sounds);
}

/**
 * What a settings sheet is told about narration. The only setting a player has is on or off.
 * `narrators` has ONE entry when this build can speak and none when it cannot (or before the manifest has been
 * read), so a sheet written to the contract of 2026-12-22 morning ("offer a choice only for two or more") offers
 * none. `manifest` is null until it has been read; it is read as the game loads, so this is known before the
 * first click, with no audio context.
 */
export interface NarrationOffer { narrators: string[]; names: Record<string, string>; chosen: string | null; on: boolean }
export function narrationFor(manifest: { sounds: Record<string, unknown> } | null, s: { voiceOn: boolean }): NarrationOffer {
  const can = !!manifest && narrationIn(manifest);
  return { narrators: can ? [NARRATOR.id] : [], names: can ? { [NARRATOR.id]: NARRATOR.name } : {}, chosen: can ? NARRATOR.id : null, on: s.voiceOn };
}

export const OPENING_WAIT_MS = 5000;

/** Exists from module installation. Retain the outing state across loading, even for an
 * explicitly silent start. Never replay bus events into music, other parts or the kernel. */
export class VoiceCues {
  opening: number | null = null;
  private offered = false;
  private inEvent = false;
  private saidSwell = false;
  private flats = 0;
  private free = true;
  private flying = false;

  get quiet(): boolean { return this.free || this.flying; }

  observe(type: string, e: Data, ms: number, enabled: boolean): string | undefined {
    switch (type) {
      case 'outing:start': {
        const len = str(e, 'length');
        this.free = len === 'free' || len === '';
        this.offered = this.inEvent = this.saidSwell = false;
        this.flats = 0;
        this.opening = enabled && !this.flying && (len === 'swim' || len === 'voyage') ? ms : null;
        break;
      }
      case 'outing:end': this.free = true; this.opening = null; break;
      case 'outing:aside': this.flying = true; this.opening = null; break;
      case 'outing:resume': case 'craft:leave': this.flying = false; break;
      case 'craft:board': {
        const k = str(e, 'kind');
        this.flying = k === 'bird' || k === 'fly';
        this.opening = null;
        break;
      }
      case 'event:offer':
        this.opening = null;
        if (!this.offered) { this.offered = true; return 'offer'; }
        break;
      case 'event:accept': this.opening = null; this.inEvent = true; this.saidSwell = false; break;
      case 'event:end': this.inEvent = false; break;
      case 'outing:peak': this.opening = null; return 'peak';
      case 'outing:glide': this.opening = null; return 'glide';
      case 'surge:tier':
        if (this.inEvent && !this.saidSwell && str(e, 'direction') === 'down') { this.saidSwell = true; return 'swell'; }
        break;
      case 'entry':
        if (str(e, 'kind') !== 'flat') this.flats = 0;
        else if (++this.flats >= 2) { this.flats = 0; this.opening = null; return 'flat'; }
        break;
    }
  }
}

export class Voice implements Part {
  groups = [NARRATOR_SET.group];
  private last = -99;
  /** the line being read, if one is */
  private shot: Shot | null = null;
  private warned = new Set<string>();
  /** when the last phrase of progress began (the driver's clock) */
  private phraseAt = -99;
  said = 0;
  /** cues for which nothing was said because the clip was not there (nobody else reads them) */
  missed = 0;
  /** the last sound read */
  lastRead = '';

  constructor(private d: Deps, readonly cues = new VoiceCues()) {}

  disable(): void {
    this.cues.opening = null;
    // Closing the bus alone lets a rapid off/on reveal the tail or a scheduled line.
    if (this.shot && !this.shot.done) this.shot.stop(0.025);
  }

  private say(id: string, after = 0): void {
    const d = this.d, s = d.settings();
    if (!s.voiceOn || this.cues.quiet) return;
    if (d.now() - this.last < LINE_GAP_S) return;
    const sid = lineId(id);
    if (!d.bank.has(sid)) {
      // the clip is not there: nothing is said for this cue, by anyone. Once in the console, counted, and on.
      if (!this.warned.has(sid)) { this.warned.add(sid); console.warn(`[arcade audio] narration: ${sid} ${d.bank.entry(sid) ? 'did not load' : 'is not in this build'}; nothing is said for this cue`); }
      this.missed++;
      return;
    }
    // a phrase of progress that has just begun is let ring first (the mark at the end of the last event, and the way home)
    after = Math.max(after, LINE_AFTER_PHRASE_S - (d.now() - this.phraseAt));
    if (after < 0.02) after = 0;
    // the voice bus has been idle since the last line (lines are at least LINE_GAP_S apart): whatever its level was
    // set to meanwhile, it is put there now, as a step, so that the line does not fade in (graph/core.ts snapBus)
    d.core.snapBus('voice');
    const shot = d.play(sid, { lufs: MIX.line, dest: d.core.bus.voice, cat: 'voice', ...(after > 0 ? { delay: after } : {}) });
    if (!shot) return;
    this.shot = shot; this.lastRead = sid;
    this.last = d.now(); this.said++;
    // music gives way to a voice, for as long as the line is
    const seconds = d.bank.entry(sid)?.duration ?? LINE_DUCK_S;
    d.core.duckBus('music', 6, after + Math.max(LINE_DUCK_S, seconds + 0.15), 0.15, 0.8);
  }

  onEvent(type: string, e: Data, at: { ms: number }): void {
    if (GIVES_WAY.has(type)) this.phraseAt = this.d.now();
    const wasQuiet = this.cues.quiet;
    const cue = this.cues.observe(type, e, at.ms, this.d.settings().voiceOn);
    // The director can begin a Swim a fraction of a second before the player takes flight.
    // Stop once on that transition, including a line already audible. A later resume stays silent.
    if (!wasQuiet && this.cues.quiet && this.shot && !this.shot.done) {
      this.shot.stop(this.shot.startedAt > this.d.core.ctx.currentTime ? 0 : 0.025);
    }
    if (cue) this.say(cue, cue === 'flat' ? FLAT_LINE_AFTER_S : 0);
    if (type === 'outing:start') this.tryOpening();
  }

  /** Consume once, before playing. A bank failure is final, a decode in progress is not. */
  tryOpening(): void {
    const ms = this.cues.opening;
    if (ms === null) return;
    const bank = this.d.bank, id = lineId('start');
    const expired = this.d.nowMs() - ms > OPENING_WAIT_MS;
    if (!expired && bank.entry(id) && !bank.has(id) && !bank.unavailable(id)) return;
    this.cues.opening = null;
    if (expired) {
      this.missed++;
      console.warn(`[arcade audio] ${id} expired before audio was ready`);
    } else this.say('start');
  }

  state(): Record<string, unknown> {
    const d = this.d, s = d.settings();
    return { on: s.voiceOn, narrator: NARRATOR.id, files: LINES.filter((l) => d.bank.has(lineId(l.id))).length, said: this.said, missed: this.missed, last: this.lastRead, speaking: !!this.shot && !this.shot.done };
  }
}
