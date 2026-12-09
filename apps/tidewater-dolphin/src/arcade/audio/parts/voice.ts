// A voice, as an option that is OFF until Lekan says otherwise (settings.voiceOn).
//
// A handful of short lines in the game's own words, about the world and never about the player's
// body, phrased as invitations, tied to the outing's hard moments. The research says brief
// invitational cues help effort in hard moments and says nothing about whether they bring anyone
// back: this is an option to test, not an assumption.
//
// THE FILES DO NOT EXIST YET. The lines are spoken by ElevenLabs, and the account is on the Free
// plan (no commercial licence): nothing is generated until Lekan has answered that
// (COORDINATION/LEKAN.md, 2026-12-09). The wiring is complete: when files named voice.<id> are in
// the manifest and the switch is on, the lines play. Until then this part is silent by construction.

import { MIX } from '../mix';
import { str, type Data, type Deps, type Part } from '../driver';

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

export class Voice implements Part {
  groups = ['voice'];
  private last = -99;
  private offered = false;
  private inEvent = false;
  private saidSwell = false;
  private flats = 0;
  private free = true;
  private flying = false;
  said = 0;

  constructor(private d: Deps) {}

  private say(id: string): void {
    const d = this.d;
    // off by default; nothing is asked of a player who is flying an animal for its own sake, or resting in an aircraft
    if (!d.settings().voiceOn || this.free || this.flying) return;
    if (d.now() - this.last < LINE_GAP_S) return;
    const shot = d.play(`voice.${id}`, { lufs: MIX.line, dest: d.core.bus.voice, cat: 'voice' });
    if (!shot) return;
    this.last = d.now(); this.said++;
    // music gives way to a voice
    d.core.duckBus('music', 6, 2.2, 0.15, 0.8);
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
      case 'entry': if (str(e, 'kind') === 'flat') { if (++this.flats >= 2) { this.flats = 0; this.say('flat'); } } else this.flats = 0; break;
    }
  }

  state(): Record<string, unknown> { return { on: this.d.settings().voiceOn, files: LINES.filter((l) => this.d.bank.has(`voice.${l.id}`)).length, said: this.said }; }
}
