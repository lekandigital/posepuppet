// The rivals: authored ghosts that hold the timed passages. Each is a recorded run of a synthetic
// player through the real input chain (the playtest harness), in the format of ./ghost.ts.
//
// 09 Playtest Lab owns the making of these (five per route, from its personas at rising skill) and
// regenerates them whenever the verb's tuning changes. Until its runs arrive this file holds the
// few that 02 The Current made with the existing closed-loop player (tools/playtest/policies/
// cur-rival.mjs, turned into this file by tools/playtest/policies/cur-rivals-export.mjs).
//
// It is data: nothing here is computed in the game.
import type { Rival } from './rivals';

export const RIVALS: Rival[] = [];
