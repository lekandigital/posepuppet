// Pilot — what the player is asking the aircraft for: a body (or the keys) turned into a stick and
// a throttle lever. Pure numbers: no engine, no DOM; unit-tested in test/arcade/seaplane/pilot.ts.
//
// By body:
//   lean sideways         the stick, left and right: the rudder on the water, the bank in the air
//   lean back / forward   the stick, back and forward: lift off and climb / come down
//   spread both arms      more power, a notch at a time while they are held out: taxi, cruise, full.
//                         Drop them and the lever stays where it is
//   dip the knees         one notch less; stay down a moment and the throttle closes
//   (both arms straight up is boarding and stepping off: the fleet's gesture, never the throttle)
//
// By keys: A / D and W / S (or the arrows) are the stick, E and Q move the lever while held, Shift
// is full power.
//
// Why notches. The first version moved the lever for as long as the arms were out (0.4 a second) and
// closed it for as long as the player sat low. Measured in play on 2026-12-06: a body that reacts
// 0.22 s late overshoots a lever like that by a third of its travel and then hunts (the first
// body-flown taxi pumped it between 0.17 and 0.37 for fifty seconds), and a tracker that decides
// the player has sat down (body-input's seated state: a real chair, or a waist-up framing) takes
// the new height as normal, after which "sit low" reads as nothing. A notch is a thing a body can hit and a
// screen can name from three metres: TAXI, CRUISE, FULL. Flying is the rest in this game, so the
// arms are out for two seconds at most, not for the flight.

export const NOTCH_NAMES = ['closed', 'taxi', 'cruise', 'full'] as const;

/** Where each notch puts the lever, per aircraft. Chosen from the physics (2026-12-06), not from
 *  taste: `taxi` is the lever that settles her at about 20 km/h on the water (in the air it is the
 *  power to come down on for the racers; the light M.33 just holds her height on it at 137 km/h,
 *  1.2 times her stalling speed, and the aid never lets either go slower); `cruise` is the lever that holds about twice
 *  her stalling speed in level flight (217 km/h in the M.33, about 340 in the racers), where a
 *  60° bank turns her inside the bay; `full` is everything. The racers' taxi notch is a twentieth
 *  of the lever because a twentieth of 2,350 hp is already more than the M.33's taxi power. */
export const NOTCHES: Record<string, readonly number[]> = {
  m33: [0, 0.16, 0.3, 1],
  s6b: [0, 0.05, 0.22, 1],
  mc72: [0, 0.045, 0.17, 1],
};
export const DEFAULT_NOTCHES: readonly number[] = NOTCHES.m33;

/** the body axes the pilot reads (a subset of BodySignal.axes, plus the tracker's seated state) */
export interface PilotBody {
  leanX: number;
  leanY: number;
  crouch: number;
  armsOut: number;
  armsRaised: number;
  seated?: boolean;
}

export interface PilotKeys {
  left: boolean; right: boolean; up: boolean; down: boolean;
  /** E / Q: the lever moves while the key is held */
  more: boolean; less: boolean;
  /** Shift: full power, held */
  full: boolean;
}

export const NO_KEYS: PilotKeys = { left: false, right: false, up: false, down: false, more: false, less: false, full: false };

export interface PilotState {
  /** the stick, after the hand's own lag: x + = right of the screen, y + = back (climb) */
  x: number;
  y: number;
  /** the throttle lever, 0..1 */
  lever: number;
  /** the notch the body last asked for (index into NOTCHES), or -1 after the keys moved the lever */
  notch: number;
  /** who moved last */
  source: 'body' | 'keyboard';
  /** seconds the arms have been spread, and notches taken during this spread */
  spreadT: number;
  spreadN: number;
  /** seconds the knees have been bent in this dip; the dip has been counted; it has closed the throttle */
  dipT: number;
  dipCounted: boolean;
  dipClosed: boolean;
  /** the keys win until this many seconds have passed without one */
  keysT: number;
  /** what happened this step: 'notch:2', 'closed' (cleared by the caller) */
  events: string[];
}

export function pilotState(): PilotState {
  return { x: 0, y: 0, lever: 0, notch: 0, source: 'keyboard', spreadT: 0, spreadN: 0, dipT: 0, dipCounted: false, dipClosed: false, keysT: 0, events: [] };
}

export interface PilotOpts {
  /** where the notches put the lever for this aircraft (NOTCHES[id]) */
  notches?: readonly number[];
  /** the highest notch the body may ask for now (the cast-off holds her at taxi power) */
  maxNotch?: number;
  /** false while the throttle gestures are not yet live (the first seconds aboard: the arms are still coming down from boarding) */
  throttle?: boolean;
}

/** arms: out past this, and not raised past ARMS_RAISED_MAX, is "spread" */
export const ARMS_OUT_MIN = 0.6;
export const ARMS_RAISED_MAX = 0.4;
/** seconds of spread arms before the first notch, and between notches after it */
export const SPREAD_FIRST_S = 0.35;
export const SPREAD_NEXT_S = 0.85;
/** knees: a dip is a crouch past DIP_ON; it is over below DIP_OFF */
export const DIP_ON = 0.4;
export const DIP_OFF = 0.2;
/** seconds held low that close the throttle outright (a quick dip, down and up, takes a body about 0.7 s) */
export const DIP_CLOSE_S = 1.1;
/** how fast the lever travels to the notch asked for, per second */
export const LEVER_RATE = 0.9;
/** how long the keys keep the stick after the last key, seconds */
export const KEYS_HOLD_S = 1.5;

const clamp = (x: number, lo: number, hi: number): number => Math.min(Math.max(x, lo), hi);
const dead = (v: number, d: number): number => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));

/** the notch at or below a lever position (for the read-outs: 'cruise') */
export function notchOf(lever: number, notches: readonly number[] = DEFAULT_NOTCHES): number {
  let n = 0;
  for (let i = 0; i < notches.length; i++) if (lever >= notches[i] - 0.015) n = i;
  return n;
}

/** One step. `body` is null when there is no (fresh, calibrated) body signal. */
export function pilotStep(p: PilotState, dt: number, body: PilotBody | null, keys: PilotKeys, opts: PilotOpts = {}): void {
  const anyKey = keys.left || keys.right || keys.up || keys.down || keys.more || keys.less || keys.full;
  if (anyKey) p.keysT = KEYS_HOLD_S; else p.keysT = Math.max(0, p.keysT - dt);
  let x = 0, y = 0;
  if (body && p.keysT <= 0) {
    p.source = 'body';
    // a full lean is about 10° sideways and 8° back (0.62 and 0.55 on the tracker's axes). Leaning
    // back is the smaller movement of the two, so it is given more gain: a first whole sortie by
    // body (2026-12-06) lifted off at 1.47 times the stalling speed instead of 1.3 because a full
    // lean back was only reading as two thirds of the stick
    x = clamp(dead(body.leanX * 1.5, 0.1), -1, 1);
    y = clamp(-dead(body.leanY * 2.2, 0.12), -1, 1); // lean back = stick back
    const notches = opts.notches ?? DEFAULT_NOTCHES;
    if (opts.throttle !== false) throttleByBody(p, dt, body, notches, opts.maxNotch ?? notches.length - 1);
    else { p.spreadT = 0; p.spreadN = 0; p.dipT = 0; p.dipCounted = false; p.dipClosed = false; }
    if (p.notch >= 0) {
      const to = notches[p.notch];
      p.lever += clamp(to - p.lever, -LEVER_RATE * dt, LEVER_RATE * dt);
    }
  } else {
    p.source = 'keyboard';
    x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    y = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
    const move = ((keys.more ? 1 : 0) - (keys.less ? 1 : 0)) * 0.45 * dt + (keys.full ? 1.2 * dt : 0);
    if (move !== 0) { p.lever += move; p.notch = -1; }
    p.spreadT = 0; p.spreadN = 0; p.dipT = 0; p.dipCounted = false; p.dipClosed = false;
  }
  p.lever = clamp(p.lever, 0, 1);
  // a hand on the stick, not a switch: the stick moves over a fraction of a second
  p.x += (x - p.x) * (1 - Math.exp(-dt * 6));
  p.y += (y - p.y) * (1 - Math.exp(-dt * 5));
}

function throttleByBody(p: PilotState, dt: number, b: PilotBody, notches: readonly number[], maxNotch: number): void {
  // where the lever is, as a notch (after the keys, or a reset)
  const at = p.notch >= 0 ? p.notch : notchOf(p.lever, notches);
  // ---- arms spread: a notch more after a short hold, then another for as long as they stay out
  const spread = b.armsOut > ARMS_OUT_MIN && b.armsRaised < ARMS_RAISED_MAX;
  if (spread) {
    p.spreadT += dt;
    const due = p.spreadT >= SPREAD_FIRST_S + p.spreadN * SPREAD_NEXT_S;
    if (due) {
      p.spreadN++;
      const to = Math.min(at + 1, maxNotch);
      if (to > at || p.notch < 0) { p.notch = to; p.events.push('notch:' + to); }
    }
  } else { p.spreadT = 0; p.spreadN = 0; }
  // ---- a dip of the knees: a notch less; held, the throttle closes. The tracker stops reading a
  // crouch once it decides the player has sat down (its seated state), so a dip that ends in
  // "seated" counts as held.
  const down = b.crouch > DIP_ON || (p.dipT > 0 && (b.crouch > DIP_OFF || !!b.seated));
  if (down) {
    p.dipT += dt;
    const now = p.notch >= 0 ? p.notch : notchOf(p.lever, notches);
    if (!p.dipCounted) {
      p.dipCounted = true;
      const to = Math.max(now - 1, 0);
      p.notch = to;
      p.events.push(to === 0 ? 'closed' : 'notch:' + to);
    } else if (!p.dipClosed && p.dipT >= DIP_CLOSE_S) {
      p.dipClosed = true;
      if (now > 0) { p.notch = 0; p.events.push('closed'); }
    }
    // (a seated player stays "down" only until they sit up: bound the hold so a missed release cannot latch)
    if (p.dipT > 3 && b.crouch <= DIP_OFF) { p.dipT = 0; p.dipCounted = false; p.dipClosed = false; }
  } else { p.dipT = 0; p.dipCounted = false; p.dipClosed = false; }
}
