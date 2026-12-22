// What a player may set for the flying animals, and the keys they fly with. The gear sheet is 07's;
// these are the data it binds (COORDINATION/REQUESTS.md has the exact names, values, defaults and
// help text). Kept in progress.section('bird'). Whatever was saved (an older version with three
// fields, a hand-edited value, nothing) is made whole here without losing what was set.
// Pure: no DOM, no engine.

export type BirdAction = 'turnLeft' | 'turnRight' | 'noseUp' | 'noseDown' | 'beat' | 'tuck' | 'flare' | 'view' | 'freeLook' | 'lookBack' | 'home';

export interface BindingInfo { label: string; codes: string[]; hold: boolean; note: string }

/** `Mouse0` .. `Mouse2` are mouse buttons (left, middle, right: they count only while the pointer is locked to
 *  the picture); everything else is a KeyboardEvent.code. Enter, Backspace and N are the fleet's and are not here. */
export const BIRD_BINDINGS: Record<BirdAction, BindingInfo> = {
  turnLeft: { label: 'Turn left', codes: ['KeyA', 'ArrowLeft'], hold: true, note: '' },
  turnRight: { label: 'Turn right', codes: ['KeyD', 'ArrowRight'], hold: true, note: '' },
  noseUp: { label: 'Nose up (on the ground: walk)', codes: ['KeyW', 'ArrowUp'], hold: true, note: '' },
  noseDown: { label: 'Nose down', codes: ['KeyS', 'ArrowDown'], hold: true, note: '' },
  beat: { label: 'Beat the wings (at rest: lift off)', codes: ['Space', 'Mouse0'], hold: true, note: 'A tap is one beat; held, the wings keep the animal\'s own rhythm. The left mouse button does the same while the pointer is locked' },
  tuck: { label: 'Draw the wings in', codes: ['KeyQ'], hold: true, note: 'The Pteranodon sweeps its wings back; the butterfly settles on what it is flying at' },
  flare: { label: 'Flare (at rest: open the wings)', codes: ['ShiftLeft', 'ShiftRight'], hold: true, note: '' },
  view: { label: 'Change view', codes: ['KeyV'], hold: false, note: 'Near, then far. It was C until 2026-12-20; V is the key the aircraft use (18 Flight)' },
  freeLook: { label: 'Free look', codes: ['KeyC'], hold: true, note: 'Held: the mouse looks round the animal without steering it; let go and the view comes back' },
  lookBack: { label: 'Look back', codes: ['KeyX'], hold: true, note: 'Held: the view from in front of the animal, looking back the way it came. The aircraft\'s key (18 Flight)' },
  home: { label: 'Go home', codes: ['KeyR'], hold: false, note: '' },
};
export const BIRD_ACTIONS = Object.keys(BIRD_BINDINGS) as BirdAction[];

export interface BirdSettings {
  /** realism: true = the wings do what the arms do and the air is the game's; false = generous
   *  (wings stay spread when the arms rest; the wind and its lumps are gentled) */
  realism: boolean;
  /** steer with a tilt of the arms as well as with the shoulders */
  armSteer: boolean;
  /** 0 = close, 1 = far (the V key) */
  view: number;
  /** Mouse Aim: while the pointer is locked to the picture (click it; Esc lets go) the mouse moves an aim, the view
   *  looks along it, and the animal steers itself toward it as fast as it can turn. Off: the mouse steers nothing */
  mouseAim: boolean;
  /** 1 = 0.126 degrees of aim for each count the mouse moves (the aircraft's figure) */
  aimSensitivity: number;
  aimInvertY: boolean;
  bindings: Record<BirdAction, string[]>;
}

export function defaultBindings(): Record<BirdAction, string[]> {
  const b = {} as Record<BirdAction, string[]>;
  for (const a of BIRD_ACTIONS) b[a] = [...BIRD_BINDINGS[a].codes];
  return b;
}

export const defaultSettings = (): BirdSettings => ({ realism: true, armSteer: true, view: 0, mouseAim: true, aimSensitivity: 1, aimInvertY: false, bindings: defaultBindings() });

const sameCodes = (a: string[], b: string[]): boolean => a.length === b.length && a.every((c, i) => c === b[i]);

/**
 * Make whatever was saved whole, IN PLACE (the object is the one progress keeps). What the player had set stays:
 * realism, armSteer, view, and any key they rebound. `flight`: the aircraft's saved settings, when this build has
 * them (18 Flight keeps its own bindings in progress.section('flight')): a player who moved "Change view" or "Free
 * look" there has moved them here too, unless they set the animals' own.
 */
export function sanitize(raw: Record<string, unknown>, flight?: { bindings?: Record<string, unknown> } | null): BirdSettings {
  const d = defaultSettings(), r = raw as Record<string, unknown>;
  r.realism = typeof r.realism === 'boolean' ? r.realism : d.realism;
  r.armSteer = typeof r.armSteer === 'boolean' ? r.armSteer : d.armSteer;
  r.view = r.view === 1 ? 1 : 0;
  r.mouseAim = typeof r.mouseAim === 'boolean' ? r.mouseAim : d.mouseAim;
  r.aimSensitivity = typeof r.aimSensitivity === 'number' && Number.isFinite(r.aimSensitivity) ? Math.min(Math.max(r.aimSensitivity, 0.2), 3) : d.aimSensitivity;
  r.aimInvertY = typeof r.aimInvertY === 'boolean' ? r.aimInvertY : d.aimInvertY;
  const saved = (r.bindings && typeof r.bindings === 'object' ? r.bindings : {}) as Record<string, unknown>;
  const out = d.bindings;
  const codes = (v: unknown): string[] | null => (Array.isArray(v) && v.length > 0 && v.every((c) => typeof c === 'string' && c.length > 0 && c.length < 24) ? (v as string[]).slice(0, 3) : null);
  for (const a of BIRD_ACTIONS) { const v = codes(saved[a]); if (v) out[a] = v; }
  if (flight && flight.bindings && typeof flight.bindings === 'object') for (const a of ['view', 'freeLook', 'lookBack'] as const) {
    const theirs = codes(flight.bindings[a]);
    // (the aircraft's free look has the same default, C, and their view the same, V: only a real remap there differs)
    if (theirs && sameCodes(out[a], BIRD_BINDINGS[a].codes) && !sameCodes(theirs, BIRD_BINDINGS[a].codes)) out[a] = theirs.filter((c) => !c.startsWith('Mouse') || a === 'freeLook');
  }
  r.bindings = out;
  return r as unknown as BirdSettings;
}

/** the canonical key each action is read by in core/intent.ts (the reader asks for these; the bindings answer) */
/** a key's code as a player would name it: KeyQ → Q, ArrowUp → Up, ShiftLeft → Shift, Mouse0 → the left button */
export function keyLabel(code: string): string {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (code.startsWith('Arrow')) return code.slice(5);
  if (code.startsWith('Shift')) return 'Shift';
  if (code.startsWith('Control')) return 'Ctrl';
  if (code.startsWith('Alt')) return 'Alt';
  if (code === 'Mouse0') return 'the left button';
  return code;
}
/** the key a player has for an action (the first bound), named */
export const keyFor = (s: BirdSettings, a: BirdAction): string => keyLabel(s.bindings[a]?.[0] ?? '');

const ACTION_OF: Record<string, BirdAction> = { KeyA: 'turnLeft', KeyD: 'turnRight', KeyW: 'noseUp', KeyS: 'noseDown', Space: 'beat', KeyQ: 'tuck', ShiftLeft: 'flare' };
/** the other default codes of those actions: answered through the action, so they answer "no" themselves */
const ALSO = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ShiftRight']);

export interface RawKeys { down(code: string): boolean; hit(code: string): boolean }

/**
 * The keys as the animals read them: every question about a flight key is answered by whatever is BOUND to its
 * action (a keyboard key through the game's own Input; a mouse button through `mouse`, which is true only while the
 * pointer is locked). Anything that is not a flight key passes straight through.
 */
export class BoundKeys implements RawKeys {
  bindings: Record<BirdAction, string[]> = defaultBindings();
  raw: RawKeys = { down: () => false, hit: () => false };
  /** mouse buttons held now and pressed this frame, by index (0 left, 1 middle, 2 right) */
  mouseDown = [false, false, false];
  mouseHit = [false, false, false];

  private one(code: string, hit: boolean): boolean {
    if (code.startsWith('Mouse')) { const i = Number(code.slice(5)); return hit ? !!this.mouseHit[i] : !!this.mouseDown[i]; }
    return hit ? this.raw.hit(code) : this.raw.down(code);
  }
  action(a: BirdAction, hit = false): boolean { for (const c of this.bindings[a]) if (this.one(c, hit)) return true; return false; }
  down(code: string): boolean { const a = ACTION_OF[code]; return a ? this.action(a) : ALSO.has(code) ? false : this.raw.down(code); }
  hit(code: string): boolean { const a = ACTION_OF[code]; return a ? this.action(a, true) : ALSO.has(code) ? false : this.raw.hit(code); }
}
