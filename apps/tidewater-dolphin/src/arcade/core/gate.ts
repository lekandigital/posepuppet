// Which bodies are open to the player, and what is said beside one that is not yet (02 The Current).
// Pure: core/module.ts hands the first rule to the craft registry (kernel.registry.craft.gate) and
// shows the line in the prompt.
//
//   open bay                       every body, at once (a setting, ?open, or a run that saves nothing)
//   chapter 0                      open to every player from the first minute, whatever the log says
//                                  (05's flying animals: nothing is earned first, nothing is asked)
//   chapter n (1 when not given)   open once the log has reached chapter n
import { CHAPTERS } from '../progress/log';

export interface GateCraft { id: string; name: string; chapter?: number }

/** may something of this chapter be used now */
export function chapterOpen(chapter: number | undefined, reached: number, openBay: boolean): boolean {
  return openBay || (chapter ?? 1) <= reached;
}

/** what is said alongside a craft that is not open yet: when it opens, and nothing more */
export function lockedLine(def: { name: string; chapter?: number }): string {
  const n = Math.min(Math.max(def.chapter ?? 1, 1), CHAPTERS.length);
  return `The ${def.name.toLowerCase()} is for a later page of the log: "${CHAPTERS[n - 1].name}". Keep the week's tide and it opens.`;
}

/** The craft the player is alongside that is not open to them yet, or null. A craft that is open
 *  never answers, so the line can never be shown for a body of chapter 0. */
export function lockedNear(crafts: GateCraft[], berths: Record<string, { x: number; z: number } | undefined>, isOpen: (id: string) => boolean, x: number, z: number): GateCraft | null {
  for (const c of crafts) {
    if (isOpen(c.id)) continue;
    const b = berths[c.id];
    if (b && Math.abs(b.x - x) < 5 && Math.abs(b.z - z) < 13) return c;
  }
  return null;
}
