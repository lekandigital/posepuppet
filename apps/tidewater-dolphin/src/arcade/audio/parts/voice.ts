// Narration: six short spoken lines, OFF unless the player turns it on (settings.voiceOn), read by the narrator
// the player has chosen (settings.narrator).
//
// A handful of lines in the game's own words, about the world and never about the player's body, phrased as
// invitations, tied to an outing's hard moments. The research says brief invitational cues help effort in hard
// moments and says nothing about whether they bring anyone back: this is an option to test, not an assumption.
//
// All lines are generated ahead of time. See make/voxcpm2.py for Tidewater, and make/elevenlabs.py
// and make/generated.py for the older sets. Only the Opus clips and manifest are used during play.
// Tidewater and the fallback (George) load with the core so an immediate cue can use the main voice.
// Naturalist loads on demand. Saved IDs and the original voice.<id> asset names are stable.
//
// The rules, whoever reads:
//   - nothing is said while narration is off, in free exploration, or to a player flying an animal or an aircraft;
//   - at least LINE_GAP_S between two lines, so two readings never overlap;
//   - a line that has begun is never cut by a change of narrator: the new voice reads the NEXT cue. A cue is never
//     said again because the narrator changed;
//   - if the chosen narrator's clip for a cue is not there (a build without that set, a file that failed to load,
//     a set still loading), the original reads that cue, the fact is logged once, and play goes on.
// Turning narration off, or muting, silences a line at once: that is the voice bus and the master (mix.ts, driver.ts).

import { MIX, NARRATOR_NAME, NARRATORS, type Narrator } from '../mix';
import { str, type Data, type Deps, type Part } from '../driver';
import type { Shot } from '../graph/core';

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
/** the music stays down under a line for this long at least, and for the whole of a longer line (the second
 *  narrator's longest reading is 3.8 s: with a fixed 2.2 s the music came back up under its last words) */
export const LINE_DUCK_S = 2.2;

/** where each narrator's clips are: the sound ids' prefix, and the group they are fetched as */
export const NARRATOR_SETS: Record<Narrator, { prefix: string; group: string }> = {
  voxcpm2: { prefix: 'voice.voxcpm2.', group: 'voice.voxcpm2' },
  george: { prefix: 'voice.', group: 'voice' },
  naturalist: { prefix: 'voice.naturalist.', group: 'voice.naturalist' },
};

/** the sound a narrator reads a line with */
export const lineId = (n: Narrator, id: string): string => `${NARRATOR_SETS[n].prefix}${id}`;

/** the narrators a build can actually speak with: every one of the six lines is in its manifest. (An interface
 *  offers only these, so a build without a set never offers a silent choice.) */
export function narratorsIn(manifest: { sounds: Record<string, unknown> }): Narrator[] {
  return NARRATORS.filter((n) => LINES.every((l) => lineId(n, l.id) in manifest.sounds));
}

/**
 * What a settings sheet needs to build a choice of narrator, and nothing it has to know for itself: the ids this
 * build has a WHOLE set for (in the order to show them), the name to show for each, and which one the next cue
 * will really be read by (`chosen`: the saved one if the build has it, else the one the sound falls back to).
 * `manifest` is null until it has been read; the list is then empty and no choice should be offered. It is read
 * as the game loads, so all of this is known before the first click, with no audio context.
 */
export interface NarrationOffer { narrators: Narrator[]; names: Partial<Record<Narrator, string>>; chosen: Narrator | null; saved: Narrator; on: boolean }
export function narrationFor(manifest: { sounds: Record<string, unknown> } | null, s: { voiceOn: boolean; narrator: Narrator }): NarrationOffer {
  const narrators = manifest ? narratorsIn(manifest) : [];
  const names: Partial<Record<Narrator, string>> = {};
  for (const n of narrators) names[n] = NARRATOR_NAME[n];
  const chosen = narrators.includes(s.narrator) ? s.narrator : narrators.includes('george') ? 'george' : narrators[0] ?? null;
  return { narrators, names, chosen, saved: s.narrator, on: s.voiceOn };
}

export class Voice implements Part {
  groups = [NARRATOR_SETS.voxcpm2.group, NARRATOR_SETS.george.group];
  private last = -99;
  private offered = false;
  private inEvent = false;
  private saidSwell = false;
  private flats = 0;
  private free = true;
  private flying = false;
  /** the line being read, if one is */
  private shot: Shot | null = null;
  private asked = new Set(this.groups);
  private warned = new Set<string>();
  said = 0;
  /** cues the original read because the chosen narrator's clip was not there */
  fellBack = 0;
  /** the last sound read (which narrator's, which line) */
  lastRead = '';

  constructor(private d: Deps) {}

  /** Fetch a non-core set the first time it is wanted. */
  frame(): void {
    const s = this.d.settings();
    if (!s.voiceOn) return;
    const g = NARRATOR_SETS[s.narrator].group;
    if (this.asked.has(g) || !this.d.bank.ids(g).length) return;
    this.asked.add(g);
    void this.d.bank.load(g);
  }

  private say(id: string, after = 0): void {
    const d = this.d, s = d.settings();
    // off by default; nothing is asked of a player who is flying an animal for its own sake, or resting in an aircraft
    if (!s.voiceOn || this.free || this.flying) return;
    if (d.now() - this.last < LINE_GAP_S) return;
    let sid = lineId(s.narrator, id);
    if (s.narrator !== 'george' && !d.bank.has(sid)) {
      // the chosen narrator cannot read this cue: the original does, and it is said once in the console why
      const why = !d.bank.entry(sid) ? 'is not in this build' : this.asked.has(NARRATOR_SETS[s.narrator].group) ? 'has not loaded (still loading, or it failed)' : 'was not loaded yet';
      if (!this.warned.has(sid)) { this.warned.add(sid); console.warn(`[arcade audio] narration: ${sid} ${why}; the original voice reads this cue`); }
      this.fellBack++;
      sid = lineId('george', id);
    }
    const shot = d.play(sid, { lufs: MIX.line, dest: d.core.bus.voice, cat: 'voice', ...(after > 0 ? { delay: after } : {}) });
    if (!shot) return;
    this.shot = shot; this.lastRead = sid;
    this.last = d.now(); this.said++;
    // music gives way to a voice, for as long as the line is: whoever reads it, and however long they take
    const seconds = d.bank.entry(sid)?.duration ?? LINE_DUCK_S;
    d.core.duckBus('music', 6, after + Math.max(LINE_DUCK_S, seconds + 0.15), 0.15, 0.8);
  }

  onEvent(type: string, e: Data): void {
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
    const loaded = (n: Narrator): number => LINES.filter((l) => d.bank.has(lineId(n, l.id))).length;
    return { on: s.voiceOn, narrator: s.narrator, files: loaded('george'), voxcpm2: loaded('voxcpm2'), naturalist: loaded('naturalist'), said: this.said, fellBack: this.fellBack, last: this.lastRead, speaking: !!this.shot && !this.shot.done };
  }
}
