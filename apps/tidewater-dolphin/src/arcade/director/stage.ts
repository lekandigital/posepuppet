// The ghost stage — who is swimming beside the player as a ghost right now. A small shared seam:
// whoever has a recorded run to show (a timed passage, the monthly lighthouse run) sets it here,
// and the director poses the translucent swimmers from it each frame (director/module.ts). Pure
// data, no engine.
//
//   stage.own    the player's own best run                 the pale blue ghost
//   stage.rival  the rival they are swimming against now   the warm ghost, with a name
//
// `t` is the seconds into the run to show: the owner advances it with its own clock. A run whose
// `kind` is not 'swim' has no model to be drawn with yet (03, 04 and 05 own those bodies), and is
// shown as the kernel's `ghost` marker instead: a point of light with a label.

import type { GhostRun } from '../progress/ghost';

export interface Staged { run: GhostRun; t: number; label: string }

export const stage: { own: Staged | null; rival: Staged | null } = { own: null, rival: null };

export function clearStage(): void {
  stage.own = null;
  stage.rival = null;
}
