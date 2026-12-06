// Rivals — authored ghosts with names and a buoy they hold. They give the water company and a
// ladder without a server: each is a recorded run of a passage or an event by a synthetic player
// of a given skill (09 Playtest Lab generates them from its personas, in the format of ./ghost.ts).
//
// The rule that matters: a rival is always only a little ahead of the player's own best. The one
// offered is the next one up, never the top one. Beating a rival puts the player on the buoy and
// brings the next. Nobody real is ranked.

import type { Better } from './marks';
import type { GhostRun } from './ghost';

export interface Rival {
  /** 'wren' */
  id: string;
  /** 'Wren' */
  name: string;
  /** what they hold: 'passage:wreck-temple' or 'event:pod-run' (the key marks and par use, without the travel kind) */
  on: string;
  /** who ran it: 'swim' | 'row' | 'fly' | 'bird' */
  kind: string;
  /** 1 (gentlest) … 5 */
  skill: number;
  /** their result: a time in seconds for a passage, the event's own number for an event */
  number: number;
  unit: string;
  better: Better;
  run: GhostRun;
}

export interface RivalState {
  /** ids beaten on each route key (`${kind}:${on}`) */
  beaten: Record<string, string[]>;
}

export const routeKey = (kind: string, on: string): string => `${kind}:${on}`;

const ahead = (a: number, b: number, better: Better): boolean => (better === 'higher' ? a > b : a < b);

/** the rivals of one route for one kind of travel, gentlest first */
export function ladder(all: Rival[], kind: string, on: string): Rival[] {
  return all.filter((r) => r.kind === kind && r.on === on).sort((a, b) => (a.better === 'higher' ? a.number - b.number : b.number - a.number) || a.skill - b.skill);
}

/** did this result beat that rival */
export function beats(result: number, rival: Rival): boolean {
  return ahead(result, rival.number, rival.better);
}

/** The rival to swim against next: the gentlest one not yet beaten. That is the next one up from
 *  the player's best, and never the top one while anyone gentler still holds the run. Null once
 *  the whole ladder has been beaten (the player holds the buoy). */
export function nextRival(all: Rival[], kind: string, on: string, beaten: string[]): Rival | null {
  return ladder(all, kind, on).find((r) => !beaten.includes(r.id)) ?? null;
}

/** who holds the buoy: the player once anyone has been beaten and nobody gentler is left unbeaten at the top */
export function holder(all: Rival[], kind: string, on: string, beaten: string[]): { rival: Rival | null; you: boolean; left: number } {
  const l = ladder(all, kind, on);
  const next = l.find((r) => !beaten.includes(r.id)) ?? null;
  return { rival: next, you: l.length > 0 && !next, left: l.filter((r) => !beaten.includes(r.id)).length };
}

/** every rival a result beats that had not been beaten yet, gentlest first (one good run can pass two) */
export function newlyBeaten(all: Rival[], kind: string, on: string, beaten: string[], result: number): Rival[] {
  return ladder(all, kind, on).filter((r) => !beaten.includes(r.id) && beats(result, r));
}

/** the line on the buoy */
export function buoyLine(h: { rival: Rival | null; you: boolean }, routeName: string): string {
  if (h.you) return `You hold ${routeName}`;
  return h.rival ? `${h.rival.name} holds ${routeName}` : routeName;
}
