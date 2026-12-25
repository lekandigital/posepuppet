// What the player is asking of a flying animal, read from the body or from the keyboard. One
// reader for every species: the same key does the same thing in each, and the same gesture. What
// an animal makes of a beat or a spread is the species' business (types.ts, flight.ts).
//
//   body                                   keyboard
//   lean sideways (or tilt the arms)        A / D, ← / →          turn
//   lean back / forward                     W / S, ↑ / ↓          nose up / nose down
//   beat the arms                           Space (tap, or hold)  beat the wings
//   arms held wide                          (as it is)            wings spread: a glide
//   arms down at the sides                  Q (held)              wings drawn in
//   arms wide and high, held                Shift (held)          the flare: slow, cambered wings
//   squat, then stand fast                  Space on the ground   the push that launches it
//
// Pure: no engine, no DOM. The keyboard wins for a moment after any flight key (as on every craft).

import type { Intent } from './types';
import { clamp, noIntent, smooth } from './types';

export interface KeysLike { down(code: string): boolean; hit(code: string): boolean }

/** as much of the body signal as the reader uses */
export interface BodyLike {
  confidence: number;
  axes: { leanX: number; leanY: number; crouch: number; armsOut: number; armsRaised: number };
  flap?: { active: boolean; count: number; rate: number; span: number; symmetry: number; tuck: number; quality: number };
}

export interface ReadOptions {
  /** standing on something: the beat and the squat mean "push off" */
  grounded: boolean;
  /** −1..1 how far the pair of arms is tilted (+ = the right arm lower: bank right), or null when not known */
  armTilt: number | null;
  /** the generous setting: wings stay spread when the arms rest at the sides */
  wingsStayOpen: boolean;
  /** the species' own beat rhythm for a held key, beats a second (a key cannot be beaten like an arm) */
  keyBeatHz: number;
  /** how fast a turn or nose key comes on and goes off, per second (absent or 0: at once, all or nothing). With these
   *  a tap is a small correction and a held key is the whole of it a moment later */
  keyRampOn?: number; keyRampOff?: number;
  /** how much of the full nose-up a held key gives (absent: all of it). The butterfly's: with the key held it
   *  climbs as it flies (a little over half), where all of it stands it on its tail at walking pace */
  keyNoseUp?: number;
}

const FLIGHT_KEYS = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight'];
const dead = (v: number, d: number): number => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
/** a key on an axis: toward `to` at `on` a second, back toward nothing (or through it) at `off`; no rates: at once */
function ramp(now: number, to: number, on: number | undefined, off: number | undefined, dt: number): number {
  if (!on) return to;
  const leaving = Math.abs(to) < Math.abs(now) || to * now < 0, step = (leaving ? off || on : on) * dt;
  return now + clamp(to - now, -step, step);
}

export class IntentReader {
  readonly intent: Intent = noIntent();
  private lastCount = -1;
  private flare = 0;
  // the squat that becomes a push: how deep it got, and when it was last that deep
  private squat = 0;
  private squatT = -10;
  private squatHiT = -10;
  private prevCrouch = 0;
  // the turn and nose keys as they have come on so far (see ReadOptions.keyRampOn)
  private keyTurn = 0;
  private keyPitch = 0;
  // a key held on the ground: since when
  private keyDownT = -1;
  private keyBeatT = 0;
  keyboardUntil = 0;

  reset(): void {
    this.lastCount = -1; this.flare = 0; this.squat = 0; this.squatT = -10; this.prevCrouch = 0; this.keyDownT = -1; this.keyBeatT = 0; this.keyTurn = 0; this.keyPitch = 0;
    Object.assign(this.intent, noIntent());
  }

  read(keys: KeysLike, body: BodyLike | null, now: number, dt: number, o: ReadOptions): Intent {
    const c = this.intent;
    c.beats = 0; c.vault = 0; c.asked = false;
    if (FLIGHT_KEYS.some((k) => keys.down(k))) this.keyboardUntil = now + 1.5;
    const useBody = !!body && body.confidence > 0.35 && now > this.keyboardUntil;

    if (useBody && body) {
      const ax = body.axes, f = body.flap;
      c.source = 'body';
      // shoulders steer (the default in every body); a tilted pair of arms adds to it
      const lean = dead(ax.leanX * 1.5, 0.1);
      const tilt = o.armTilt !== null && f && f.span > 0.45 ? dead(o.armTilt * 1.4, 0.18) : 0;
      c.turn = clamp(lean + tilt, -1, 1);
      c.pitch = clamp(-dead(ax.leanY * 1.6, 0.12), -1, 1); // lean back: nose up
      const span = f ? f.span : clamp(ax.armsOut, 0, 1);
      const tuck = f ? f.tuck : 1 - clamp(ax.armsOut * 1.4, 0, 1);
      c.fold = !o.wingsStayOpen && tuck > 0.6;
      c.spread = o.wingsStayOpen ? Math.max(span, 0.9) : c.fold ? 0 : smooth(0.1, 0.85, span);
      // beats: every one the detector counted since last frame, at the quality it gave the last
      if (f) {
        if (this.lastCount >= 0 && f.count > this.lastCount) { c.beats = Math.min(f.count - this.lastCount, 3); c.strength = clamp(f.quality, 0, 1); }
        this.lastCount = f.count;
      }
      c.hold = 0;
      // the flare: arms wide and well above the shoulders, held (a beat passes through this height; it does not stay)
      const high = span > 0.5 && ax.armsRaised > 0.5 && !(f && f.active && f.rate > 0.6) ? smooth(0.5, 0.85, ax.armsRaised) : 0;
      this.flare += (high - this.flare) * (1 - Math.exp(-dt / (high > this.flare ? 0.35 : 0.15)));
      c.flare = this.flare > 0.08 ? this.flare : 0;
      // the push: a squat (at least a third of the way down) followed by a fast stand
      c.crouch = clamp(ax.crouch, 0, 1);
      if (ax.crouch > this.squat || now - this.squatT > 1.4) { this.squat = ax.crouch; this.squatT = now; }
      // (a FAST stand: from nearly the bottom of the squat to under half of it inside half a second)
      if (ax.crouch >= 0.85 * this.squat) this.squatHiT = now;
      if (o.grounded && this.squat > 0.3 && ax.crouch < 0.55 * this.squat && now - this.squatHiT < 0.5) {
        const rise = (this.prevCrouch - ax.crouch) / Math.max(dt, 1e-3); // per second
        c.vault = clamp(0.45 + 0.4 * this.squat + 0.12 * rise, 0.4, 1);
        this.squat = 0;
      }
      // on the ground a full beat of the arms is a push too (the forelimbs do the launching)
      if (o.grounded && c.beats > 0 && c.vault === 0) c.vault = clamp(0.35 + 0.6 * c.strength, 0.35, 0.9);
      this.prevCrouch = ax.crouch;
      this.keyDownT = -1; this.keyTurn = 0; this.keyPitch = 0;
    } else {
      c.source = 'keyboard';
      const kt = (keys.down('KeyD') || keys.down('ArrowRight') ? 1 : 0) - (keys.down('KeyA') || keys.down('ArrowLeft') ? 1 : 0);
      const kp = (keys.down('KeyW') || keys.down('ArrowUp') ? 1 : 0) - (keys.down('KeyS') || keys.down('ArrowDown') ? 1 : 0);
      this.keyTurn = ramp(this.keyTurn, kt, o.keyRampOn, o.keyRampOff, dt);
      this.keyPitch = ramp(this.keyPitch, kp, o.keyRampOn, o.keyRampOff, dt);
      c.turn = this.keyTurn; c.pitch = this.keyPitch > 0 ? this.keyPitch * (o.keyNoseUp ?? 1) : this.keyPitch;
      c.fold = keys.down('KeyQ');
      c.spread = c.fold ? 0 : 1;
      const shift = keys.down('ShiftLeft') || keys.down('ShiftRight');
      this.flare += ((shift ? 1 : 0) - this.flare) * (1 - Math.exp(-dt / 0.2));
      c.flare = this.flare > 0.04 ? this.flare : 0;
      const space = keys.down('Space');
      if (o.grounded) {
        // hold to crouch, let go to push: the longer the crouch (up to 0.6 s), the harder the push
        c.hold = 0;
        if (space) { if (this.keyDownT < 0) this.keyDownT = now; c.crouch = clamp((now - this.keyDownT) / 0.45, 0.2, 1); }
        else {
          if (this.keyDownT >= 0) c.vault = clamp(0.6 + 0.4 * ((now - this.keyDownT) / 0.6), 0.6, 1);
          this.keyDownT = -1; c.crouch = 0;
        }
      } else {
        this.keyDownT = -1; c.crouch = 0;
        // a tap is one beat; held, the wings keep the species' own rhythm
        if (keys.hit('Space')) { c.beats = 1; c.strength = 1; this.keyBeatT = now; }
        else if (space && now - this.keyBeatT >= 1 / Math.max(o.keyBeatHz, 0.2)) { c.beats = 1; c.strength = 1; this.keyBeatT = now; }
        c.hold = space ? 1 : 0;
      }
      this.lastCount = body && body.flap ? body.flap.count : -1;
      this.squat = 0;
    }
    return c;
  }
}

/**
 * How far the pair of arms is tilted, from the latest landmarks (the mirrored picture: the slot
 * called "left" is the player's own right arm). −1..1, + = the player's right wrist lower than
 * their left by an arm's length: bank right. Null when the arms are not both in view.
 */
export function armTilt(norm: { x: number; y: number; visibility: number }[] | null | undefined): number | null {
  if (!norm || norm.length < 17) return null;
  const sR = norm[11], sL = norm[12], wR = norm[15], wL = norm[16]; // the player's own right / left
  if (Math.min(sR.visibility, sL.visibility, wR.visibility, wL.visibility) < 0.5) return null;
  const sw = Math.hypot(sR.x - sL.x, sR.y - sL.y);
  if (sw < 1e-3) return null;
  const arm = 2.2 * sw;
  // picture y grows downward: a lower wrist has the larger y
  const right = (wR.y - sR.y) / arm, left = (wL.y - sL.y) / arm;
  return clamp(right - left, -1, 1);
}
