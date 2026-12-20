// Flight controls (18 Flight): keys, mouse and pad turned into what the flyer is asked for. Pure
// logic (no DOM, no engine: the browser's events are read by module.ts and handed in as RawInput),
// so the whole of it is tested under Node in test/arcade/flight/controls.ts.
//
// Three things are kept apart, as War Thunder keeps them:
//   the simulation preset   Arcade or Realistic: how the air treats her (modes.ts)
//   the control profile     Mouse Aim, direct controls, mouse joystick: how the player asks
//   who is flying           the body (04's controls, untouched) or this layer
//
// Who is flying. Tidewater is played by body first, and 04's body controls stay exactly as they
// are. With no fresh body signal this layer has the aircraft. With one, it has her only while the
// player is using it: while the pointer is locked to the game, or for a moment after a flight key or
// the pad (04's own rule for its keys: 1.5 s). The body has no authority at all while this layer has
// her, and tracking coming or going never changes the profile.
//
// Bindings. Every action can be rebound (settings.bindings). The defaults are War Thunder's where
// the research could establish them, and say where each comes from (BINDINGS[action].from):
//   official     Gaijin's own documentation
//   community    current third-party key maps for the PC Mouse Aim layout (the research's best source:
//                Gaijin publishes no single default, the preset chosen in its wizard decides)
//   common       the long-standing War Thunder default as players know it; the research did not verify it
//   tidewater    this game's own choice, where War Thunder has no default or the key is taken here

import type { FlightCommand } from './flyer';
import { type V3, v3, clamp, norm, rotAbout, DEG } from './vec';

export type Action =
  | 'throttleUp' | 'throttleDown'
  | 'rollLeft' | 'rollRight' | 'pitchUp' | 'pitchDown' | 'yawLeft' | 'yawRight'
  | 'freeLook' | 'lookBack' | 'zoom' | 'view'
  | 'engine' | 'settings';

export interface BindingInfo { label: string; codes: string[]; from: 'official' | 'community' | 'common' | 'tidewater'; note: string; hold: boolean }

/** `Mouse0` .. `Mouse2` are mouse buttons (left, middle, right); everything else is a KeyboardEvent.code */
export const BINDINGS: Record<Action, BindingInfo> = {
  throttleUp: { label: 'Throttle up', codes: ['KeyW'], from: 'common', note: 'Held: the lever travels. War Thunder\'s default as players know it; not established by the research', hold: true },
  throttleDown: { label: 'Throttle down', codes: ['KeyS'], from: 'common', note: 'Held: the lever travels', hold: true },
  rollLeft: { label: 'Roll left', codes: ['KeyA', 'ArrowLeft'], from: 'community', note: 'A / D roll in current Mouse Aim key maps. The arrow is this game\'s addition', hold: true },
  rollRight: { label: 'Roll right', codes: ['KeyD', 'ArrowRight'], from: 'community', note: '', hold: true },
  pitchUp: { label: 'Nose up (stick back)', codes: ['ArrowDown'], from: 'tidewater', note: 'War Thunder leaves pitch to the mouse in its Mouse Aim layout; the presets that bind it differ. Stick back is the down arrow, as on a stick', hold: true },
  pitchDown: { label: 'Nose down (stick forward)', codes: ['ArrowUp'], from: 'tidewater', note: '', hold: true },
  yawLeft: { label: 'Rudder left', codes: ['KeyQ'], from: 'community', note: 'Q / E rudder in current Mouse Aim key maps', hold: true },
  yawRight: { label: 'Rudder right', codes: ['KeyE'], from: 'community', note: '', hold: true },
  freeLook: { label: 'Free look', codes: ['KeyC'], from: 'community', note: 'Held. War Thunder: "Mouse look activation", C', hold: true },
  lookBack: { label: 'Look back', codes: ['KeyX'], from: 'tidewater', note: 'Held. War Thunder has the action ("Look back"); no default was established', hold: true },
  zoom: { label: 'Zoom', codes: ['Mouse2', 'KeyZ'], from: 'common', note: 'Held: the right mouse button. War Thunder\'s default as players know it; not established by the research. Z is this game\'s addition', hold: true },
  view: { label: 'Change view', codes: ['KeyV'], from: 'community', note: 'V changes the camera in current key maps', hold: false },
  engine: { label: 'Engine on / off', codes: ['KeyI'], from: 'official', note: 'Gaijin\'s manual engine controls guide: engine start and stop is I', hold: false },
  settings: { label: 'Flight controls', codes: ['KeyK'], from: 'tidewater', note: 'Opens the sheet where all of this is changed', hold: false },
};
export const ACTIONS = Object.keys(BINDINGS) as Action[];
/** actions War Thunder has that these aircraft cannot do (shown as unavailable, never bound) */
export const UNAVAILABLE = [
  { label: 'Landing gear', key: 'G', why: 'floats and a hull: there is none' },
  { label: 'Flaps', key: 'F', why: 'none of the three has flaps' },
  { label: 'Air brake', key: 'H', why: 'none fitted' },
  { label: 'Fire', key: 'left mouse button', why: 'unarmed racers' },
];

export type Profile = 'mouseAim' | 'direct' | 'mouseJoystick';
export const PROFILE_NAMES: Record<Profile, string> = { mouseAim: 'Mouse Aim', direct: 'Direct controls', mouseJoystick: 'Mouse joystick' };

export interface FlightSettings {
  /** 'wt': this layer's controls. 'classic': 04's keys (A D W S, E Q, Shift), exactly as they were */
  scheme: 'wt' | 'classic';
  profile: Profile;
  preset: 'arcade' | 'realistic';
  /** Mouse Aim: 1 = 0.126 degrees of aim for each count the mouse moves; the response curve's exponent (1 = straight); smoothing, seconds */
  sensitivity: number; invertY: boolean; curve: number; smoothing: number;
  /** mouse joystick: stick travel per count, and how fast it comes back to centre, per second (0 = it stays where the
   *  hand left it, as a stick held by a hand does; found in the browser: with any centring a pull cannot be held) */
  stickSensitivity: number; stickCentre: number;
  /** the Instructor's switches */
  groundAssist: boolean; spinGuard: boolean;
  /** direct controls: the Instructor still keeps her from the stall and a spin (War Thunder's "Simplified") */
  directGuard: boolean;
  /** camera: shake 0..2, the share of her bank the horizon takes on 0..0.35, the cockpit view banks with her */
  shake: number; horizonRoll: number; cockpitRoll: boolean;
  /** how far behind her the chase camera sits, in wing spans */
  camDistance: number;
  /** camera: degrees the external view widens as she nears her top speed (0 = never) */
  speedFov: number;
  /** a body in view may take the aircraft when the mouse and keys are idle (Tidewater's way). Off: it never does */
  bodyFlies: boolean;
  /** the pad's sticks: 1 is straight; more makes small movements finer */
  padCurve: number;
  /** what a body flies in the air: 'rigid', the same aircraft a mouse flies (presets and damage apply), or 'classic', 04's point mass exactly as before */
  bodyModel: 'rigid' | 'classic';
  /** free look: 1 = the same as the aim */
  lookSensitivity: number;
  gamepad: boolean; deadzone: number;
  bindings: Record<Action, string[]>;
}

export function defaultSettings(): FlightSettings {
  const bindings = {} as Record<Action, string[]>;
  for (const a of ACTIONS) bindings[a] = [...BINDINGS[a].codes];
  return {
    scheme: 'wt', profile: 'mouseAim', preset: 'arcade',
    sensitivity: 1, invertY: false, curve: 1, smoothing: 0,
    stickSensitivity: 1, stickCentre: 0,
    groundAssist: true, spinGuard: true, directGuard: true,
    shake: 1, horizonRoll: 0.1, camDistance: 1.5, cockpitRoll: true, lookSensitivity: 1, speedFov: 4, bodyModel: 'rigid', bodyFlies: true,
    gamepad: true, deadzone: 0.12, padCurve: 1.5, bindings,
  };
}

/** whatever was saved (an older version, a hand-edited value, nothing), made whole and safe */
export function sanitize(raw: unknown): FlightSettings {
  const d = defaultSettings(), r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const num = (k: keyof FlightSettings, lo: number, hi: number): number => (typeof r[k] === 'number' && Number.isFinite(r[k] as number) ? clamp(r[k] as number, lo, hi) : (d[k] as number));
  const bool = (k: keyof FlightSettings): boolean => (typeof r[k] === 'boolean' ? (r[k] as boolean) : (d[k] as boolean));
  const out: FlightSettings = {
    scheme: r.scheme === 'classic' ? 'classic' : 'wt',
    profile: r.profile === 'direct' || r.profile === 'mouseJoystick' ? r.profile : 'mouseAim',
    preset: r.preset === 'realistic' ? 'realistic' : 'arcade',
    sensitivity: num('sensitivity', 0.1, 5), invertY: bool('invertY'), curve: num('curve', 0.6, 2.5), smoothing: num('smoothing', 0, 0.2),
    stickSensitivity: num('stickSensitivity', 0.1, 5), stickCentre: num('stickCentre', 0, 4),
    groundAssist: bool('groundAssist'), spinGuard: bool('spinGuard'), directGuard: bool('directGuard'),
    shake: num('shake', 0, 2), horizonRoll: num('horizonRoll', 0, 0.35), camDistance: num('camDistance', 1.1, 3), cockpitRoll: bool('cockpitRoll'), lookSensitivity: num('lookSensitivity', 0.1, 5),
    speedFov: num('speedFov', 0, 8), bodyModel: r.bodyModel === 'classic' ? 'classic' : 'rigid', bodyFlies: bool('bodyFlies'), padCurve: num('padCurve', 1, 3),
    gamepad: bool('gamepad'), deadzone: num('deadzone', 0, 0.5), bindings: d.bindings,
  };
  const b = r.bindings as Record<string, unknown> | undefined;
  if (b && typeof b === 'object') for (const a of ACTIONS) {
    const v = b[a];
    if (Array.isArray(v) && v.every((c) => typeof c === 'string' && c.length < 24)) out.bindings[a] = (v as string[]).slice(0, 3);
  }
  return out;
}

/** radians of aim per mouse count at sensitivity 1 (a thousand counts is 126 degrees) [E] */
export const AIM_RAD_PER_COUNT = 0.0022;
/** the throttle lever's travel while its key is held: closed to full in 1.6 s [E: War Thunder's is not published] */
export const THROTTLE_PER_S = 1 / 1.6;
/** a key on an axis reaches full deflection in a sixth of a second and lets go a little faster [E] */
export const KEY_ON_PER_S = 6, KEY_OFF_PER_S = 9;
/** with a body in view, this layer keeps the aircraft this long after the last flight key or pad movement (04's rule for its own keys) */
export const HOLD_S = 1.5;

export interface PadInput {
  /** each -1..1 after the dead zone: roll right +, pitch (stick back) +, yaw right + */
  roll: number; pitch: number; yaw: number;
  /** triggers: lever travel up and down, each 0..1 */
  throttleUp: number; throttleDown: number;
  zoom: boolean; freeLook: boolean;
  /** the right stick as a view, -1..1 */
  lookX: number; lookY: number;
}

/** one frame of what the player's hands did */
export interface RawInput {
  down(code: string): boolean;
  hit(code: string): boolean;
  /** mouse movement this frame, counts (right and DOWN positive, as the browser gives them) */
  mouseDx: number; mouseDy: number;
  /** the pointer is locked to the game (or the harness is standing in for it) */
  locked: boolean;
  pad: PadInput | null;
  /** a fresh, calibrated body signal exists */
  body: boolean;
}

export interface ControlContext {
  /** the external camera's frame (the mouse moves the aim across it) */
  right: V3; up: V3;
  /** how much narrower than normal the view is (zoomed in, the same hand movement moves the aim less) */
  fovScale: number;
  /** where she points now (to start the aim from) and whether she is in the air */
  nose: V3; air: boolean;
  /** the sortie is hers to fly (04's phase `free`); before that the aim just stays on her bows */
  free: boolean;
  /** the lever as 04's pilot has it (taken over when this layer takes the aircraft) */
  lever: number;
}

export class Controls {
  settings: FlightSettings = defaultSettings();
  /** this layer has the aircraft (else the body has, through 04's controls) */
  conventional = false;
  throttle = 0;
  /** the engine has been stopped by its key (it stays stopped until the key or the throttle is used) */
  engineCut = false;
  /** held this frame */
  freeLook = false; lookBack = false; zoom = false;
  /** free look, radians this frame (right +, up +) */
  lookDx = 0; lookDy = 0;
  /** seconds since the hand last moved the aim */
  aimIdle = 9;
  /** pressed this frame */
  hitView = false; hitSettings = false; hitEngine = false;
  /** the mouse joystick's stick */
  readonly stickPos = { x: 0, y: 0 };
  private holdT = 0;
  private readonly axis = { roll: 0, pitch: 0, yaw: 0 };
  private readonly smooth = { x: 0, y: 0 };
  private readonly smoothLook = { x: 0, y: 0 };
  private seeded = false;
  /** the mouse was the view's last frame (free look), not the aim's */
  private wasLook = false;
  /** the follow-up of 2026-12-20 (the page can leave it out: ?flyWithout=look): what the smoothing still holds of the
   *  hand's movement is dropped when the mouse changes hands between the aim and the view */
  cleanHandOver = true;

  /** the command being written (the active aircraft's flyer reads it) */
  constructor(public cmd: FlightCommand) {}

  private down(raw: RawInput, a: Action): boolean { for (const c of this.settings.bindings[a]) if (raw.down(c)) return true; return false; }
  private hit(raw: RawInput, a: Action): boolean { for (const c of this.settings.bindings[a]) if (raw.hit(c)) return true; return false; }

  /** the aim goes back onto her bows (boarding, a reset, a tow) */
  reseed(): void { this.seeded = false; this.stickPos.x = this.stickPos.y = 0; this.axis.roll = this.axis.pitch = this.axis.yaw = 0; }

  update(dt: number, raw: RawInput, ctx: ControlContext): void {
    const S = this.settings, cmd = this.cmd;
    this.hitView = this.hitSettings = this.hitEngine = false;
    this.lookDx = this.lookDy = 0;
    if (S.scheme === 'classic') { this.conventional = false; cmd.source = 'body'; this.freeLook = this.lookBack = this.zoom = false; this.seeded = false; return; }

    // ---- the keys and the pad, as axes
    const pad = S.gamepad ? raw.pad : null;
    const kRoll = (this.down(raw, 'rollRight') ? 1 : 0) - (this.down(raw, 'rollLeft') ? 1 : 0);
    const kPitch = (this.down(raw, 'pitchUp') ? 1 : 0) - (this.down(raw, 'pitchDown') ? 1 : 0);
    const kYaw = (this.down(raw, 'yawRight') ? 1 : 0) - (this.down(raw, 'yawLeft') ? 1 : 0);
    // (both keys of an axis held cancel to zero and still hold the axis: War Thunder since 21 April 2026)
    const rollHeld = this.down(raw, 'rollRight') || this.down(raw, 'rollLeft');
    const pitchHeld = this.down(raw, 'pitchUp') || this.down(raw, 'pitchDown');
    const yawHeld = this.down(raw, 'yawRight') || this.down(raw, 'yawLeft');
    const ramp = (now: number, to: number): number => now + clamp(to - now, -(Math.abs(to) < Math.abs(now) || to * now < 0 ? KEY_OFF_PER_S : KEY_ON_PER_S) * dt, (Math.abs(to) < Math.abs(now) || to * now < 0 ? KEY_OFF_PER_S : KEY_ON_PER_S) * dt);
    this.axis.roll = ramp(this.axis.roll, kRoll); this.axis.pitch = ramp(this.axis.pitch, kPitch); this.axis.yaw = ramp(this.axis.yaw, kYaw);
    const padRoll = pad && Math.abs(pad.roll) > 0, padPitch = pad && Math.abs(pad.pitch) > 0, padYaw = pad && Math.abs(pad.yaw) > 0;
    const up = this.down(raw, 'throttleUp'), dn = this.down(raw, 'throttleDown');
    const padThr = pad ? pad.throttleUp - pad.throttleDown : 0;

    // ---- who is flying
    const used = rollHeld || pitchHeld || yawHeld || up || dn || !!padRoll || !!padPitch || !!padYaw || padThr !== 0 || this.hit(raw, 'engine');
    if (used) this.holdT = HOLD_S; else this.holdT = Math.max(0, this.holdT - dt);
    const was = this.conventional;
    // (a body that is lost in flight is simply no body: this layer has her at once, with the aim on her nose and
    // the lever where it was, so she holds her course until the body is back or a hand takes her)
    this.conventional = !S.bodyFlies || !raw.body || raw.locked || this.holdT > 0;
    if (!this.conventional) { cmd.source = 'body'; this.freeLook = this.lookBack = this.zoom = false; this.seeded = false; return; }
    if (!was) { this.throttle = clamp(ctx.lever, 0, 1); this.seeded = false; }

    // ---- view keys
    this.hitView = this.hit(raw, 'view');
    this.hitSettings = this.hit(raw, 'settings');
    this.freeLook = this.down(raw, 'freeLook') || !!(pad && pad.freeLook);
    this.lookBack = this.down(raw, 'lookBack');
    this.zoom = this.down(raw, 'zoom') || !!(pad && pad.zoom);

    // ---- the throttle and the engine key
    this.hitEngine = this.hit(raw, 'engine');
    if (this.hitEngine) { this.engineCut = !this.engineCut; if (this.engineCut) this.throttle = 0; else this.throttle = Math.max(this.throttle, 0.05); }
    const travel = ((up ? 1 : 0) - (dn ? 1 : 0) + padThr) * THROTTLE_PER_S * dt;
    if (travel !== 0) { this.throttle = clamp(this.throttle + travel, 0, 1); if (travel > 0) this.engineCut = false; }
    cmd.throttle = this.engineCut ? 0 : this.throttle;

    // ---- the mouse: the aim, the view, or a stick
    let dx = raw.locked ? raw.mouseDx : 0, dy = raw.locked ? raw.mouseDy : 0;
    // the hand's movement belongs to the aim or to the view (free look), never to both; `lx`, `ly` are the view's share
    let lx = 0, ly = 0;
    if (this.cleanHandOver) {
      // With smoothing on, part of each movement is still to come when C is pressed or let go. One filter for both (as
      // it was) played the tail of a movement of the VIEW into the AIM on release, which steered her, and the tail of
      // a movement of the aim into the view on a press, which lost it. So each has its own: what the hand gave the aim
      // reaches the aim, all of it, even if C has been pressed meanwhile; what it gave the view goes to the view, and
      // what is left of that when C is let go is dropped (the view is on its way back).
      if (this.freeLook) { lx = dx; ly = dy; dx = dy = 0; }
      if (!this.freeLook && this.wasLook) this.smoothLook.x = this.smoothLook.y = 0;
      if (S.smoothing > 0) {
        const k = 1 - Math.exp(-dt / S.smoothing);
        this.smooth.x += (dx - this.smooth.x) * k; this.smooth.y += (dy - this.smooth.y) * k; dx = this.smooth.x; dy = this.smooth.y;
        this.smoothLook.x += (lx - this.smoothLook.x) * k; this.smoothLook.y += (ly - this.smoothLook.y) * k; lx = this.smoothLook.x; ly = this.smoothLook.y;
      } else { this.smooth.x = this.smooth.y = this.smoothLook.x = this.smoothLook.y = 0; }
    } else {
      if (S.smoothing > 0) {
        const k = 1 - Math.exp(-dt / S.smoothing);
        this.smooth.x += (dx - this.smooth.x) * k; this.smooth.y += (dy - this.smooth.y) * k;
        dx = this.smooth.x; dy = this.smooth.y;
      }
      if (this.freeLook) { lx = dx; ly = dy; dx = dy = 0; }
    }
    this.wasLook = this.freeLook;
    if (S.curve !== 1) {
      // (a hand moving faster than eight counts a frame at 60 frames a second is amplified or damped by the curve)
      const shape = (x: number, y: number): number => { const m = Math.hypot(x, y) / Math.max(dt * 60, 1e-3); return m > 1e-6 ? Math.pow(m / 8, S.curve - 1) : 1; };
      const g = shape(dx, dy), gl = shape(lx, ly);
      dx *= g; dy *= g; lx *= gl; ly *= gl;
    }
    const profile = S.profile;
    cmd.source = profile;
    if (!this.seeded || !ctx.free) {
      // the aim starts on her bows (level, on the water)
      const a = cmd.aim;
      a.x = ctx.nose.x; a.y = ctx.air ? ctx.nose.y : 0; a.z = ctx.nose.z; norm(a, a);
      this.seeded = true;
    }
    if (this.freeLook) {
      const k = AIM_RAD_PER_COUNT * S.lookSensitivity * ctx.fovScale;
      this.lookDx = lx * k + (pad ? pad.lookX * 2.4 * dt : 0); this.lookDy = -ly * k + (pad ? -pad.lookY * 2.4 * dt : 0);
    }
    if (profile === 'mouseAim') {
      if (!this.freeLook) this.aimIdle += dt;
      if (ctx.free && (dx !== 0 || dy !== 0)) {
        this.aimIdle = 0;
        const k = AIM_RAD_PER_COUNT * S.sensitivity * ctx.fovScale;
        const a = cmd.aim;
        rotAbout(a, a, ctx.up, -dx * k);
        rotAbout(a, a, ctx.right, -dy * k * (S.invertY ? -1 : 1));
        norm(a, a);
      }
    } else if (profile === 'mouseJoystick' && !(this.freeLook && dx === 0 && dy === 0)) {
      const k = 0.004 * S.stickSensitivity;
      const p = this.stickPos;
      p.x += dx * k; p.y += dy * k * (S.invertY ? -1 : 1);
      const l = Math.hypot(p.x, p.y); if (l > 1) { p.x /= l; p.y /= l; }
      if (S.stickCentre > 0) { const c = Math.exp(-S.stickCentre * dt); p.x *= c; p.y *= c; }
    }

    cmd.aimIdle = this.aimIdle;
    // ---- what is asked of the flyer
    const roll = padRoll ? pad!.roll : this.axis.roll, pitch = padPitch ? pad!.pitch : this.axis.pitch, yaw = padYaw ? pad!.yaw : this.axis.yaw;
    if (profile === 'mouseAim') {
      // a held key or a moved stick takes its channel from the Instructor; let go and it is handed back
      cmd.manual.roll = rollHeld || padRoll || Math.abs(this.axis.roll) > 0.02 ? roll : null;
      cmd.manual.pitch = pitchHeld || padPitch || Math.abs(this.axis.pitch) > 0.02 ? pitch : null;
      cmd.manual.yaw = yawHeld || padYaw || Math.abs(this.axis.yaw) > 0.02 ? yaw : null;
    } else {
      cmd.manual.roll = cmd.manual.pitch = cmd.manual.yaw = null;
      const j = profile === 'mouseJoystick' ? this.stickPos : null;
      cmd.stick.roll = clamp(roll + (j ? j.x : 0), -1, 1);
      cmd.stick.pitch = clamp(pitch + (j ? j.y : 0), -1, 1);
      cmd.stick.yaw = clamp(yaw, -1, 1);
      cmd.guard = S.directGuard;
    }
  }
}

/** a standard-mapping gamepad as flight input (module.ts reads navigator.getGamepads and hands the first one here) */
export function padInput(axes: readonly number[], buttons: readonly { pressed: boolean; value: number }[], deadzone: number, curve = 1): PadInput {
  const dz = (v: number): number => (Math.abs(v) <= deadzone ? 0 : Math.sign(v) * Math.pow((Math.abs(v) - deadzone) / (1 - deadzone), curve));
  const b = (i: number): { pressed: boolean; value: number } => buttons[i] ?? { pressed: false, value: 0 };
  const look = b(4).pressed;
  return {
    roll: dz(axes[0] ?? 0), pitch: dz(axes[1] ?? 0),
    yaw: look ? 0 : dz(axes[2] ?? 0),
    throttleUp: b(7).value > 0.05 ? b(7).value : 0, throttleDown: b(6).value > 0.05 ? b(6).value : 0,
    zoom: b(5).pressed, freeLook: look,
    lookX: look ? dz(axes[2] ?? 0) : 0, lookY: look ? dz(axes[3] ?? 0) : 0,
  };
}

/** a direction for the aim from a heading and an elevation (tests and the harness) */
export function aimOf(psi: number, elev: number, out: V3 = v3()): V3 {
  const c = Math.cos(elev);
  out.x = Math.sin(psi) * c; out.y = Math.sin(elev); out.z = Math.cos(psi) * c;
  return out;
}
export { DEG };
