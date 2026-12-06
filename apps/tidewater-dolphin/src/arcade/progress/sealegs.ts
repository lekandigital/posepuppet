// Sea legs — a level that rises with active minutes only. Pure logic.
//
// It never gates play and nothing it gives changes how fast anyone swims. Each step offers a choice
// of one look: paint and trim for the boats, blade colours, a seaplane livery, and for the player's
// own figure (the rower, the pilot, the figure on the ending card) clothing and glasses. The player
// dolphin is never altered. This file owns the DATA and the CHOICE; 12 Crew builds the wardrobe that
// shows them.
//
// A choice is never forced and never expires: an unanswered one simply waits.

/** active seconds needed to stand at level n (n ≥ 0). Each level asks ten minutes more than the last:
 *  10, 30, 60, 100, 150, 210 … minutes. A first level comes inside a first week. */
export function secondsForLevel(n: number): number {
  const k = Math.max(0, Math.floor(n));
  return 600 * (k * (k + 1)) / 2;
}

export interface SeaLegsView {
  level: number;
  /** seconds into the current level, and how many it takes */
  intoSec: number;
  needSec: number;
  /** 0..1 along the bar to the next level */
  frac: number;
  /** levels whose look has not been chosen yet */
  pending: number[];
}

export function levelFor(activeSec: number): { level: number; intoSec: number; needSec: number } {
  let level = 0;
  while (secondsForLevel(level + 1) <= activeSec && level < 200) level++;
  const base = secondsForLevel(level), next = secondsForLevel(level + 1);
  return { level, intoSec: activeSec - base, needSec: next - base };
}

export interface SeaLegsData {
  /** the level last announced (so a level is announced once) */
  level: number;
  /** seconds given as a welcome back, on top of active time */
  bonusSec: number;
  /** level → the id of the look chosen there */
  choices: Record<string, string>;
}

export function seaLegsView(data: SeaLegsData, activeSec: number): SeaLegsView {
  const l = levelFor(activeSec + data.bonusSec);
  const pending: number[] = [];
  for (let n = 1; n <= l.level; n++) if (!data.choices[String(n)] && choiceAt(n)) pending.push(n);
  return { ...l, frac: l.needSec > 0 ? Math.min(1, l.intoSec / l.needSec) : 0, pending };
}

// ------------------------------------------------------------------ the looks

export type CosmeticSlot = 'glasses' | 'kit' | 'scull-paint' | 'blades' | 'rowboat-trim' | 'livery' | 'cap' | 'ending-figure';

export interface CosmeticOption { id: string; name: string }
export interface CosmeticChoice { level: number; slot: CosmeticSlot; title: string; options: CosmeticOption[] }

/** what each level offers. Data only; ids are stable so 12 Crew can key its wardrobe on them. */
export const CHOICES: CosmeticChoice[] = [
  { level: 1, slot: 'glasses', title: 'Glasses for the water', options: [{ id: 'glasses:round-tortoise', name: 'Round tortoiseshell' }, { id: 'glasses:wire-gold', name: 'Gold wire' }, { id: 'glasses:none', name: 'None, thank you' }] },
  { level: 2, slot: 'blades', title: 'Colours for your blades', options: [{ id: 'blades:white-blue', name: 'White with a blue tip' }, { id: 'blades:oxblood', name: 'Oxblood' }, { id: 'blades:varnish', name: 'Plain varnish' }] },
  { level: 3, slot: 'kit', title: 'Something to row in', options: [{ id: 'kit:guernsey', name: 'A navy guernsey' }, { id: 'kit:stripe', name: 'A striped jersey' }, { id: 'kit:oilskin', name: 'A yellow oilskin' }] },
  { level: 4, slot: 'scull-paint', title: 'Paint for the scull', options: [{ id: 'scull:cream', name: 'Cream with a green line' }, { id: 'scull:black', name: 'Black lacquer' }, { id: 'scull:cedar', name: 'Bare cedar' }] },
  { level: 5, slot: 'cap', title: 'Something for your head', options: [{ id: 'cap:flying', name: 'A leather flying cap' }, { id: 'cap:watch', name: 'A watch cap' }, { id: 'cap:straw', name: 'A straw boater' }] },
  { level: 6, slot: 'rowboat-trim', title: 'Trim for the rowboat', options: [{ id: 'rowboat:red-gunwale', name: 'A red gunwale' }, { id: 'rowboat:blue-gunwale', name: 'A blue gunwale' }, { id: 'rowboat:tar', name: 'Tarred black' }] },
  { level: 7, slot: 'livery', title: 'A livery for the M.33', options: [{ id: 'livery:m33-rosso', name: 'Racing red' }, { id: 'livery:m33-argento', name: 'Bare silver' }, { id: 'livery:m33-azzurro', name: 'Sky blue' }] },
  { level: 8, slot: 'glasses', title: 'Another pair of glasses', options: [{ id: 'glasses:aviator', name: 'Aviators' }, { id: 'glasses:blue-tint', name: 'Blue tinted rounds' }, { id: 'glasses:keep', name: 'Keep the ones I have' }] },
];

export function choiceAt(level: number): CosmeticChoice | null {
  return CHOICES.find((c) => c.level === level) ?? null;
}

/** Take the look offered at a level. Returns the slot it fills, or null if that level offers
 *  nothing or the option is not one of its own. A choice can be changed later: nothing is lost. */
export function choose(data: SeaLegsData, cosmetics: Record<string, string>, level: number, optionId: string): CosmeticSlot | null {
  const c = choiceAt(level);
  if (!c || !c.options.some((o) => o.id === optionId)) return null;
  data.choices[String(level)] = optionId;
  if (!optionId.endsWith(':keep')) cosmetics[c.slot] = optionId;
  return c.slot;
}

/** the welcome back: a small gift of time toward the next level (seconds) */
export const WELCOME_BACK_BONUS_SEC = 180;
