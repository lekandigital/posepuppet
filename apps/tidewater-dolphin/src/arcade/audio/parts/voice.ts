// Narration: six short spoken lines, OFF unless the player turns it on (settings.voiceOn), read by one narrator.
//
// A handful of lines in the game's own words, about the world and never about the player's body, phrased as
// invitations, tied to an outing's hard moments. The research says brief invitational cues help effort in hard
// moments and says nothing about whether they bring anyone back: this is an option to test, not an assumption.
//
// All lines are recorded ahead of time (make/generated.py --narrator --sole, from takes made with the service named
// in each clip's manifest record). Only the Opus clips and the manifest are used during play. The six clips load
// with the core, so a cue in the first seconds of an outing can be read.
//
// ONE NARRATOR (Lekan, 2026-12-22). There is no choice of narrator and no second voice in the build: the sets that
// were selectable on 2026-12-20 to 22 are in ../archive/narrators/ and nothing here knows of them.
//
// The rules:
//   - nothing is said while narration is off, in free exploration, or to a player flying an animal or an aircraft;
//   - at least LINE_GAP_S between two lines, so two readings never overlap;
//   - if the clip for a cue is not there (it is not in this build, or its file failed to load), NOTHING is said for
//     that cue: no other voice reads it. The fact is counted (`missed`), said once in the console, the music is
//     left alone, and play goes on. The next cue is tried as usual.
// Turning narration off, or muting, silences a line at once: that is the voice bus and the master (mix.ts, driver.ts).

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
/** the music stays down under a line for this long at least, and for the whole of a longer line (the narrator's
 *  longest reading is 4.8 s: with a fixed 2.2 s the music would come back up under its last words) */
export const LINE_DUCK_S = 2.2;

/** where the narrator's clips are: the sound ids' prefix, and the group they are fetched as (the core's) */
export const NARRATOR_SET = { prefix: `voice.${NARRATOR.id}.`, group: 'voice' } as const;

/** the sound the narrator reads a line with */
export const lineId = (id: string): string => `${NARRATOR_SET.prefix}${id}`;

/** can this build speak: is every one of the six lines in its manifest */
export function narrationIn(manifest: { sounds: Record<string, unknown> }): boolean {
  return LINES.every((l) => lineId(l.id) in manifest.sounds);
}

/**
 * What a settings sheet is told about narration. The only setting a player has is on or off (and its level).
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

export class Voice implements Part {
  groups = [NARRATOR_SET.group];
  private last = -99;
  private offered = false;
  private inEvent = false;
  private saidSwell = false;
  private flats = 0;
  private free = true;
  private flying = false;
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

  constructor(private d: Deps) {}

  private say(id: string, after = 0): void {
    const d = this.d, s = d.settings();
    // off by default; nothing is asked of a player who is flying an animal for its own sake, or resting in an aircraft
    if (!s.voiceOn || this.free || this.flying) return;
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

  onEvent(type: string, e: Data): void {
    if (GIVES_WAY.has(type)) this.phraseAt = this.d.now();
    switch (type) {
      case 'outing:start': { const len = str(e, 'length'); this.free = len === 'free' || len === ''; this.offered = false; if (len === 'swim' || len === 'voyage') this.say('start'); break; }
      case 'outing:end': this.free = true; break;
      case 'outing:aside': this.flying = true; break;
      case 'outing:resume': this.flying = false; break;
      case 'craft:board': { const k = str(e, 'kind'); this.flying = k === 'bird' || k === 'fly'; break; }
      case 'craft:leave': this.flying = false; break;
      case 'event:offer': if (!this.offered) { this.offered = true; this.say('offer'); } break;
      case 'event:accept': this.inEvent = true; this.saidSwell = false; break;
      case 'event:end': this.inEvent = false; break;
      case 'outing:peak': this.say('peak'); break;
      case 'outing:glide': this.say('glide'); break;
      case 'surge:tier': if (this.inEvent && !this.saidSwell && str(e, 'direction') === 'down') { this.saidSwell = true; this.say('swell'); } break;
      case 'entry': if (str(e, 'kind') === 'flat') { if (++this.flats >= 2) { this.flats = 0; this.say('flat', FLAT_LINE_AFTER_S); } } else this.flats = 0; break;
    }
  }

  state(): Record<string, unknown> {
    const d = this.d, s = d.settings();
    return { on: s.voiceOn, narrator: NARRATOR.id, files: LINES.filter((l) => d.bank.has(lineId(l.id))).length, said: this.said, missed: this.missed, last: this.lastRead, speaking: !!this.shot && !this.shot.done };
  }
}
