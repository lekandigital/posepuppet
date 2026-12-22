// Places and progress: arriving somewhere, a mark earned, a rival beaten, the tide kept, the
// lighthouse lit, a chapter opening; boarding and leaving; the pylon course's small marks.
// Small, in the music's key, and never a fanfare for nothing: each is one short phrase.

import { clamp } from '../acoustics';
import { MIX } from '../mix';
import { num, str, type Data, type Deps, type Part } from '../driver';

/** the events that bring a phrase of progress the music gives way to (the narrator waits for the same ones: parts/voice.ts) */
export const GIVES_WAY = new Set(['mark:earned', 'rival:beaten', 'tide:kept', 'tide:lighthouse', 'chapter:open', 'place:first']);

export class Progress implements Part {
  groups = ['progress'];
  private lastPlace = -99;

  constructor(private d: Deps) {}

  onEvent(type: string, e: Data): void {
    const d = this.d, fx = 'progress';
    // a mark, a rival, the tide, a chapter, a place found: the music gives way for the phrase (measured on 2026-12-20:
    // a mark's bell stood only 3 dB over the surge's top layers without this)
    if (GIVES_WAY.has(type)) d.core.duckBus('music', 5, 1.3, 0.08, 0.9);
    switch (type) {
      case 'place:arrive':
        // a first arrival is place:first's; a return is a breath, and never twice in a few seconds (a boundary crossed and re-crossed)
        if (!e.first && d.now() - this.lastPlace > 8) { d.play('progress.place', { lufs: MIX.place, cat: fx }); this.lastPlace = d.now(); }
        break;
      case 'place:first': d.play('progress.place.first', { lufs: MIX.placeFirst, cat: fx }); this.lastPlace = d.now(); break;
      case 'mark:earned': { const m = clamp(Math.round(num(e, 'mark', 1)), 1, 3); d.play(`progress.mark.${m}`, { lufs: MIX.mark, cat: fx }); break; }
      case 'event:end': { const m = clamp(Math.round(num(e, 'mark', 0)), 0, 3); if (m === 0) d.play('progress.small', { lufs: MIX.small, cat: fx }); break; } // a mark has mark:earned's sound
      case 'event:offer': d.play('progress.offer', { lufs: MIX.offer, cat: fx }); break;
      case 'rival:beaten': d.play('progress.rival', { lufs: MIX.rival, cat: fx }); break;
      case 'tide:kept': d.play('progress.tide', { lufs: MIX.tide, cat: fx }); break;
      case 'tide:lighthouse': d.play('progress.lighthouse', { lufs: MIX.lighthouse, cat: fx }); break;
      case 'chapter:open': d.play('progress.chapter', { lufs: MIX.chapter, cat: fx }); break;
      case 'passage:start': d.play('progress.offer', { lufs: MIX.offer + 2, cat: fx, rate: 1.26 }); break;
      case 'passage:end': d.play(e.best ? 'progress.mark.2' : 'progress.small', { lufs: e.best ? MIX.mark : MIX.small, cat: fx }); break;
      case 'craft:board': d.play('world.board', { lufs: MIX.board, cat: fx, dest: d.core.air }); break;
      case 'craft:leave': d.play('world.board', { lufs: MIX.board - 2, cat: fx, dest: d.core.air, rate: 0.84 }); break;
      case 'fly:pylon': d.play(e.clean ? 'progress.pylon' : 'progress.pylon.cut', { lufs: MIX.pylon, cat: fx }); break;
      case 'fly:lap': d.play(e.best ? 'progress.mark.3' : e.clean ? 'progress.mark.1' : 'progress.small', { lufs: MIX.lap, cat: fx }); break;
      case 'row:powerten': {
        const n = clamp(Math.round(num(e, 'stroke', 1)), 1, 10);
        d.play('progress.ten', { lufs: MIX.ten + (n === 10 ? 3 : 0), cat: fx, slice: n - 1 });
        break;
      }
      case 'outing:end': if (str(e, 'length') !== 'free') d.play('progress.tide', { lufs: MIX.tide - 3, cat: fx, rate: 0.75, delay: 0.4 }); break;
    }
  }
}
