// The flight camera (18 Flight). Pure numbers (no engine, no DOM): it is given the aircraft and
// the aim and gives back where the camera is, which way it faces and its field of view; tested in
// test/arcade/flight/camera.ts at 30, 60 and 120 frames a second.
//
// What it reproduces of War Thunder's aircraft camera (the research: DR-WT-03):
//   · four directions that are never the same thing: where the aircraft points, where it is going,
//     where the player has asked it to go (the aim), and where the camera looks
//   · the external view looks along the AIM and orbits the aircraft: swing the aim and you see the
//     aircraft from the side, already coming round. It is not a camera bolted behind the tail
//   · the horizon stays near level: the camera's up is the world's, with a share of the aircraft's
//     bank let through (`roll`); over the top of a loop the frame is carried through, not flipped
//   · free look (held) turns the camera and leaves the aim where it was; letting go springs it back
//   · look back, zoom (the camera both closes in and narrows its view), a cockpit view at the
//     pilot's eyes that banks with the aircraft, and an eased change between views
//   · the camera has inertia: the aircraft moves in the frame when it accelerates, and shakes with
//     the engine, with buffet near the stall and with a firm arrival
//   · it is kept out of the sea and the ground, and its boom shortens when the ground is in the way
//
// Every figure is this project's [E], inside the ranges the research gives as places to start
// (distance 1.2 to 2 spans was its range; 2.4 is used because at 1.2 to 2 the aircraft fills a
// third of the screen, which no War Thunder footage shows). None is a measured War Thunder value:
// none was published and none was measured. They are data (CameraTune) so that they can be fitted
// to recordings later without touching the code.
//
// All motion is frame-rate independent: exact exponential decays and exactly-stepped critically
// damped springs (vec.ts), never a per-frame lerp factor.

import { type Quat, type V3, type Spring, v3, quat, clamp, sstep, dot, cross, norm, rot, rotAbout, qFromBasis, qslerp, wrapPi, halfLife, springTo, DEG } from './vec';

export type CamView = 'chase' | 'close' | 'cockpit';

export interface CameraTune {
  /** vertical field of view, degrees: external, cockpit, and zoomed (each) */
  fov: number; fovCockpit: number; fovZoom: number; fovCockpitZoom: number;
  /** distance behind, in wing spans (`close` is that times closeK; zoomed, times zoomK) */
  dist: number; closeK: number; zoomK: number;
  /** how far the camera rides above the line through the aircraft, as an angle seen from the camera, degrees */
  above: number;
  /** the aim is drawn this far above the centre of the picture, degrees */
  aimAbove: number;
  /** share of the aircraft's bank the horizon takes on (0 = level always) */
  roll: number;
  /** half-lives, seconds: the view following the aim; the aircraft settling in the frame; the horizon coming level; free look coming back; zoom; the boom letting out again; a change of view */
  hAim: number; hLag: number; hLevel: number; hLook: number; hZoom: number; hBoom: number; viewS: number;
  /** how far the aircraft may move in the frame under acceleration, in spans */
  lagMax: number;
  /** direct controls (no aim): the view follows the aircraft, this slowly */
  hFollow: number;
  /** free look: limits up and down, degrees (all the way round sideways) */
  lookUp: number; lookDown: number;
  /** the sea under the camera: clearance kept above it, m; how far ahead its height is taken at the rate it is rising, s;
   *  how fast the height kept after a crest may fall again, m/s; the fastest rise believed, m/s */
  seaClear: number; seaLead: number; seaFall: number; seaRateMax: number;
  /** the height kept clear of is itself followed with this half-life, s (a new reading of the sea is a step: followed at
   *  once, it is a step of the camera); and however that lags, the camera is never nearer the last height read than this, m */
  hSea: number; seaLeast: number;
  /** letting go of free look: the return's half-life grows by this share for a view that is a half turn away */
  lookFar: number;
  /** her outline is kept on the picture: the view begins to turn after her when an edge of her outline passes `frameSoft`
   *  of the half-picture, and never lets it pass `frameHard` (1 is the picture's edge) */
  frameSoft: number; frameHard: number;
  /** ...and the same two for a camera that is where its boom put it: only the picture's very edge is kept */
  frameSoftFree: number; frameHardFree: number;
  /** a view thrown further than this many degrees from her is first brought back to it by the shortest way (keepInFrame) */
  frameWide: number;
}

export const CAMERA: CameraTune = {
  fov: 55, fovCockpit: 64, fovZoom: 30, fovCockpitZoom: 34,
  dist: 1.5, closeK: 0.65, zoomK: 0.8,
  above: 10, aimAbove: 1.5, roll: 0.1,
  hAim: 0.045, hLag: 0.26, hLevel: 0.22, hLook: 0.1, hZoom: 0.11, hBoom: 0.3, viewS: 0.4,
  lagMax: 0.3, hFollow: 0.2, lookUp: 80, lookDown: 70,
  seaClear: 0.6, seaLead: 0.35, seaFall: 0.5, seaRateMax: 4,
  hSea: 0.07, seaLeast: 0.15, lookFar: 0.6, frameSoft: 0.78, frameHard: 0.95, frameSoftFree: 0.93, frameHardFree: 0.995,
  frameWide: 70,
};

/** what of the follow-up of 2026-12-20 the camera does (all on; ?flyWithout=… leaves one out, for a flight before and after) */
export interface CameraPolish {
  /** the sea's floor is followed smoothly, and the boom is drawn in by as much as the ground needs, not by sixths */
  floor: boolean;
  /** free look starts from where the view is, goes all the way round, and comes back the short way */
  look: boolean;
}

/** the points her outline is judged by, in the craft frame (X port, Y up, Z bow), as shares of her span. (The shares
 *  test/arcade/flight/camera.ts uses for her wing tips and fin; floats or hull hang about a fifth of a span under her.) */
export const OUTLINE: { part: 'F' | 'W' | 'T'; x: number; y: number; z: number }[] = [
  { part: 'F', x: 0, y: 0, z: 0.42 },      // nose
  { part: 'F', x: 0, y: 0, z: -0.45 },     // stern
  { part: 'F', x: 0, y: -0.2, z: 0.1 },    // keel or floats
  { part: 'W', x: 0.5, y: 0, z: 0 },       // port tip
  { part: 'W', x: -0.5, y: 0, z: 0 },      // starboard tip
  { part: 'T', x: 0, y: 0.17, z: -0.45 },  // top of the fin
  { part: 'T', x: 0.17, y: 0, z: -0.45 },  // tailplane tips
  { part: 'T', x: -0.17, y: 0, z: -0.45 },
];

export interface CamInput {
  dt: number;
  view: CamView;
  /** the aircraft: position, velocity over the ground, attitude as drawn (body -> world), bank, span */
  pos: V3; vel: V3; q: Quat; bank: number; span: number;
  /** her acceleration, m/s2, when the flight model knows it (else it is taken from the change of velocity) */
  acc?: V3 | null;
  /** the aim (Mouse Aim), or null under direct controls */
  aim: V3 | null;
  /** seconds since the hand last moved the aim (while it is moving, the picture is not turned upright under it) */
  aimIdle?: number;
  /** the pilot's eyes in the world, and how far above the nose line the pilot looks (cockpit view) */
  eye: V3; lookUp: number;
  /** held: free look, look back, zoom */
  freeLook: boolean; lookBack: boolean; zoom: boolean;
  /** free look: the mouse this frame, radians (right +, up +) */
  lookDx: number; lookDy: number;
  /** 0..1: engine vibration, buffet; and a jolt this frame (a firm arrival), 0..1 */
  engine: number; buffet: number; jolt: number;
  /** the propeller's speed as a share of its full speed (the engine's shake quickens with it) */
  rev?: number;
  /** how much shake the player wants (0 none, 1 as designed) */
  shake: number;
  /** degrees to widen the external view by (her speed's share of this is the caller's: 0 at cruise, all of it at top speed) */
  widen?: number;
  /** the cockpit view banks with the aircraft (1) or keeps the horizon level (0, as 04's body view does) */
  cockpitRoll: number;
  /** the sea's height, and the ground's at a point (negative under water) */
  waterH: number; ground(x: number, z: number): number;
}

export interface CamPose { pos: V3; right: V3; up: V3; fwd: V3; fov: number }

const _a = v3(), _b = v3(), _c = v3(), _n = v3(), _vf = v3(), _vu = v3(), _vr = v3(), _piv = v3(), _acc = v3();
const _qa = quat(), _qb = quat(), _op = v3(), _ow = v3();

export class FlightCamera {
  readonly T: CameraTune;
  /** the external view's own frame: where it looks (before free look) and its up */
  readonly f = v3(0, 0, 1);
  readonly u = v3(0, 1, 0);
  readonly r = v3(-1, 0, 0);
  /** free look, radians (yaw right +, pitch up +), sprung */
  private readonly lookYaw: Spring = { x: 0, v: 0 };
  private readonly lookPitch: Spring = { x: 0, v: 0 };
  private yawWant = 0; private pitchWant = 0;
  private readonly zoomK: Spring = { x: 0, v: 0 };
  private boom = 1;
  /** the sea under the camera: the last height read, the rate it is rising (smoothed), and the height kept clear of */
  private seaLast = 0; private seaRate = 0; private seaKept = 0;
  /** that height as the camera follows it (a spring: a new reading does not step the camera) */
  private readonly seaFloor: Spring = { x: 0, v: 0 };
  private wasLooking = false;
  readonly polish: CameraPolish = { floor: true, look: true };
  /** the aircraft's offset in the frame (the camera's inertia), and its rate */
  private readonly lag = v3(); private readonly lagV = v3();
  private readonly lastVel = v3();
  private readonly accel = v3();
  private t = 0; private joltE = 0; private eph = 0;
  private ready = false;
  /** change of view: the pose it began from, and how far through */
  private readonly from: CamPose = { pos: v3(), right: v3(), up: v3(), fwd: v3(), fov: 55 };
  private viewT = 1; private lastView: CamView | null = null;
  readonly out: CamPose = { pos: v3(), right: v3(1, 0, 0), up: v3(0, 1, 0), fwd: v3(0, 0, 1), fov: 55 };
  /** free look is turning the camera (the mouse is the camera's, not the aim's) */
  looking = false;
  /** how far the camera was lifted this frame to clear the sea or the ground, m (0: it was where the boom put it) */
  lifted = 0;
  /** the camera met the sea or the ground with its picture upside down (the view was carried over the top near the
   *  water) and the picture has not been upright since; and how far that is being acted on, 0 to 1: see external() */
  private overTop = false; private held = 0;
  /** a change of view is still being eased (the camera is on its way from one seat to another, through her if it must) */
  get changing(): boolean { return this.viewT < 1; }
  /** her outline is kept on the picture now (keepInFrame): in the external views, and all the way through a change of
   *  view into or out of the cockpit. (It used to be left off for the whole of a change of view: a view that was being
   *  turned after her was let go at the press and taken up again four tenths of a second later, a step each time.
   *  keepInFrame lets go by itself as the lens comes near her, and takes up again as it leaves.) */
  keeps(view: CamView): boolean { return view !== 'cockpit' || this.changing; }
  /** free look as it is now, rad (yaw right +, pitch up +): for the trace and the tests */
  get lookNow(): { yaw: number; pitch: number } { return { yaw: this.lookYaw.x, pitch: this.lookPitch.x }; }

  /** (its own copy of the figures: the player's settings change them) */
  constructor(tune: CameraTune = CAMERA) { this.T = { ...tune }; }

  /** start again behind the aircraft (boarding, a reset, a tow) */
  reset(): void { this.ready = false; this.viewT = 1; this.lastView = null; }

  /** the external view's frame, for turning mouse movement into movement of the aim */
  frame(): { right: V3; up: V3; fwd: V3 } { return { right: this.r, up: this.u, fwd: this.f }; }

  update(I: CamInput): CamPose {
    const T = this.T, dt = Math.min(Math.max(I.dt, 1e-4), 0.1), o = this.out;
    // the aircraft's nose, as drawn
    _a.x = 0; _a.y = 0; _a.z = 1; rot(_n, I.q, _a);
    const speed = Math.hypot(I.vel.x, I.vel.y, I.vel.z);

    // ---- where the external view wants to look: along the aim (a little under it, so the aim is drawn above centre);
    // with no aim, between where she points and where she is going
    if (I.aim) { _b.x = I.aim.x; _b.y = I.aim.y; _b.z = I.aim.z; }
    else if (speed > 8) { _b.x = _n.x * 0.5 + (I.vel.x / speed) * 0.5; _b.y = _n.y * 0.5 + (I.vel.y / speed) * 0.5; _b.z = _n.z * 0.5 + (I.vel.z / speed) * 0.5; norm(_b, _b); }
    else { _b.x = _n.x; _b.y = _n.y; _b.z = _n.z; }
    if (!this.ready) {
      this.f.x = _b.x; this.f.y = _b.y; this.f.z = _b.z;
      this.u.x = 0; this.u.y = 1; this.u.z = 0;
      this.level(1, 0, I.bank, 1);
      this.lag.x = this.lag.y = this.lag.z = 0; this.lagV.x = this.lagV.y = this.lagV.z = 0;
      this.lastVel.x = I.vel.x; this.lastVel.y = I.vel.y; this.lastVel.z = I.vel.z;
      this.accel.x = this.accel.y = this.accel.z = 0;
      this.lookYaw.x = this.lookYaw.v = this.lookPitch.x = this.lookPitch.v = 0; this.yawWant = this.pitchWant = 0;
      this.zoomK.x = this.zoomK.v = 0; this.boom = 1; this.joltE = 0;
      this.seaLast = this.seaKept = I.waterH; this.seaRate = 0;
      this.seaFloor.x = I.waterH; this.seaFloor.v = 0; this.wasLooking = false; this.overTop = false; this.held = 0;
      this.ready = true;
    }
    // the sea under the camera. Its height reaches the page a few frames late (a read-back from the card), and in the open
    // sea it stands a metre or more either way and rises two metres a second: a fixed clearance above the last height
    // read is gone before the next one comes (03 Oars found its low chase camera under the surface one frame in twelve
    // out there, 2026-12-09; ours went under on a take-off run 1.5 km off Moanara). So the height is taken ahead at the
    // rate it is rising, and what is kept clear of comes down again only slowly after a crest. In flat water it is the
    // height read, exactly.
    {
      const rate = clamp((I.waterH - this.seaLast) / dt, -T.seaRateMax, T.seaRateMax); this.seaLast = I.waterH;
      this.seaRate += (rate - this.seaRate) * halfLife(dt, 0.08);
      this.seaKept = Math.max(I.waterH + Math.max(0, this.seaRate) * T.seaLead, this.seaKept - T.seaFall * dt);
      // A reading of the sea arrives in steps (a frame or two late on a quiet card, many frames late on a busy one), and
      // a camera standing on its floor took each step whole: 0.65 m in one frame on a take-off run (traced 2026-12-20).
      // The floor is followed, not copied; and it is never let nearer the last height read than seaLeast.
      if (this.polish.floor) { springTo(this.seaFloor, this.seaKept, T.hSea, dt); const least = I.waterH + T.seaLeast - T.seaClear; if (this.seaFloor.x < least) { this.seaFloor.x = least; this.seaFloor.v = Math.max(this.seaFloor.v, 0); } }
      else { this.seaFloor.x = this.seaKept; this.seaFloor.v = 0; }
    }
    // follow it (carrying the frame with it, so nothing flips when the aim goes over the top)
    const k = halfLife(dt, I.aim ? T.hAim : T.hFollow);
    this.f.x += (_b.x - this.f.x) * k; this.f.y += (_b.y - this.f.y) * k; this.f.z += (_b.z - this.f.z) * k;
    norm(this.f, this.f, _b.x, _b.y, _b.z);
    // The mouse moves the aim across THIS frame (up on the screen is up for the hand). Carried over the top of a
    // loop the frame arrives upside down; turning it upright there and then would reverse the hand's sense in the
    // middle of the pull, so a large correction waits until the hand has paused. Small ones are always made.
    this.level(halfLife(dt, T.hLevel * (1 + this.held)), T.roll, I.bank, I.aim ? sstep(0.12, 0.4, I.aimIdle ?? 1) : 1);

    // ---- free look and look back: the camera's own turn, sprung; the aim is not touched
    this.looking = I.freeLook;
    let yawTo: number, hl: number;
    if (this.polish.look) {
      // Pressed: the view is taken from where it IS (pressed again while it was still coming back, it used to start from
      // dead ahead and whip there in a twelfth of a second). Held: all the way round, as many times as the hand likes
      // (it stopped dead at a half turn). Let go: the same view named by its nearest angle, so the way back is the short
      // one, and a far view takes a little longer over it than a near one.
      if (I.freeLook && !this.wasLooking) { this.yawWant = this.lookYaw.x; this.pitchWant = this.lookPitch.x; }
      if (!I.freeLook && this.wasLooking) this.lookYaw.x = wrapPi(this.lookYaw.x);
      if (I.freeLook) {
        this.yawWant += I.lookDx;
        // (a head turns so far and no further: in the cockpit the wanted angle stops where the neck does)
        if (I.view === 'cockpit') this.yawWant = clamp(this.yawWant, -160 * DEG, 160 * DEG);
        this.pitchWant = clamp(this.pitchWant + I.lookDy, -T.lookDown * DEG, T.lookUp * DEG);
      } else { this.yawWant = 0; this.pitchWant = 0; }
      // (look back: straight astern by the nearer way round from where the view is)
      yawTo = I.lookBack ? this.lookYaw.x + wrapPi(Math.PI - this.lookYaw.x) : this.yawWant;
      hl = I.freeLook && !I.lookBack ? 0.02 : T.hLook * (1 + T.lookFar * Math.min(1, Math.abs(yawTo - this.lookYaw.x) / Math.PI));
    } else {
      if (I.freeLook) {
        this.yawWant = clamp(this.yawWant + I.lookDx, -Math.PI, Math.PI);
        this.pitchWant = clamp(this.pitchWant + I.lookDy, -T.lookDown * DEG, T.lookUp * DEG);
      } else { this.yawWant = 0; this.pitchWant = 0; }
      yawTo = I.lookBack ? Math.PI * (this.lookYaw.x < 0 ? -1 : 1) : this.yawWant;
      // (held free look follows the hand at once; letting go, and look back, are eased)
      hl = I.freeLook && !I.lookBack ? 0.02 : T.hLook;
    }
    this.wasLooking = I.freeLook;
    springTo(this.lookYaw, yawTo, hl, dt);
    springTo(this.lookPitch, I.lookBack ? 0 : this.pitchWant, hl, dt);
    springTo(this.zoomK, I.zoom ? 1 : 0, T.hZoom, dt);
    const z = clamp(this.zoomK.x, 0, 1);

    // ---- the aircraft's acceleration, smoothed (for the camera's inertia and nothing else)
    const ka = halfLife(dt, 0.08);
    if (I.acc) { _acc.x = I.acc.x; _acc.y = I.acc.y; _acc.z = I.acc.z; }
    else { _acc.x = (I.vel.x - this.lastVel.x) / dt; _acc.y = (I.vel.y - this.lastVel.y) / dt; _acc.z = (I.vel.z - this.lastVel.z) / dt; }
    this.lastVel.x = I.vel.x; this.lastVel.y = I.vel.y; this.lastVel.z = I.vel.z;
    const am = Math.hypot(_acc.x, _acc.y, _acc.z);
    if (am > 150) { _acc.x = _acc.y = _acc.z = 0; } // (she was put somewhere else: not an acceleration)
    this.accel.x += (_acc.x - this.accel.x) * ka; this.accel.y += (_acc.y - this.accel.y) * ka; this.accel.z += (_acc.z - this.accel.z) * ka;
    // a critically damped spring holds the aircraft at the frame's centre; acceleration pushes it off
    {
      const w = 1.67835 / T.hLag, max = T.lagMax * I.span;
      const sub = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / sub;
      for (let i = 0; i < sub; i++) {
        this.lagV.x += (-this.accel.x - 2 * w * this.lagV.x - w * w * this.lag.x) * h;
        this.lagV.y += (-this.accel.y - 2 * w * this.lagV.y - w * w * this.lag.y) * h;
        this.lagV.z += (-this.accel.z - 2 * w * this.lagV.z - w * w * this.lag.z) * h;
        this.lag.x += this.lagV.x * h; this.lag.y += this.lagV.y * h; this.lag.z += this.lagV.z * h;
      }
      const l = Math.hypot(this.lag.x, this.lag.y, this.lag.z);
      if (l > max) { const s = max / l; this.lag.x *= s; this.lag.y *= s; this.lag.z *= s; }
    }

    // ---- shake: only from what is really happening to her (engine, buffet, a jolt), band-limited, never from speed alone
    this.t += dt;
    this.joltE = Math.max(this.joltE * Math.pow(0.5, dt / 0.09), clamp(I.jolt, 0, 1));
    const t = this.t, sh = clamp(I.shake, 0, 2);
    const e = clamp(I.engine, 0, 1) * 0.035, bf = clamp(I.buffet, 0, 1) * 0.42, j = this.joltE * 1.1;
    // (the engine's shake runs at a rate that follows the propeller: about 6 turns a second ticking over, 24 flat out)
    this.eph += dt * (38 + 112 * clamp(I.rev ?? 1, 0, 1.3));
    const shP = (sh * DEG) * (e * Math.sin(this.eph) + bf * (0.6 * Math.sin(t * 61.7) + 0.4 * Math.sin(t * 87.3 + 1.3)) + j * Math.sin(t * 47 + 0.4));
    const shY = (sh * DEG) * (e * Math.sin(this.eph * 0.93 + 2) + bf * (0.5 * Math.sin(t * 53.9 + 0.7) + 0.3 * Math.sin(t * 97.1)) + j * 0.5 * Math.sin(t * 39 + 2.1));
    const shR = (sh * DEG) * (bf * 0.8 * Math.sin(t * 44.3 + 0.9) + j * 0.7 * Math.sin(t * 33 + 1.2));

    if (I.view === 'cockpit') this.cockpit(I, z, shP, shY, shR);
    else this.external(I, z, shP, shY, shR);

    // ---- a change of view is eased from the pose it left
    if (this.lastView !== null && this.lastView !== I.view) {
      const F = this.from;
      F.pos.x = this.prev.pos.x; F.pos.y = this.prev.pos.y; F.pos.z = this.prev.pos.z;
      F.fwd.x = this.prev.fwd.x; F.fwd.y = this.prev.fwd.y; F.fwd.z = this.prev.fwd.z;
      F.up.x = this.prev.up.x; F.up.y = this.prev.up.y; F.up.z = this.prev.up.z; F.fov = this.prev.fov;
      // (the pose it left is kept relative to the aircraft, so the change does not trail behind at speed)
      F.pos.x -= this.prevAt.x; F.pos.y -= this.prevAt.y; F.pos.z -= this.prevAt.z;
      this.viewT = 0;
    }
    this.lastView = I.view;
    if (this.viewT < 1) {
      this.viewT = Math.min(1, this.viewT + dt / T.viewS);
      const m = 1 - sstep(0, 1, this.viewT), F = this.from;
      o.pos.x += (F.pos.x + I.pos.x - o.pos.x) * m; o.pos.y += (F.pos.y + I.pos.y - o.pos.y) * m; o.pos.z += (F.pos.z + I.pos.z - o.pos.z) * m;
      if (this.polish.look) {
        // (turned from one view to the other as an attitude: two views that face opposite ways, as a change of view
        // in the middle of an orbit can leave them, have no direction half way between them to mix)
        cross(F.right, F.fwd, F.up); norm(F.right, F.right, 1, 0, 0);
        camQuat(o, _qa); camQuat(F, _qb); qslerp(_qa, _qa, _qb, m);
        _a.x = 1; _a.y = 0; _a.z = 0; rot(o.right, _qa, _a); _a.x = 0; _a.y = 1; rot(o.up, _qa, _a); _a.y = 0; _a.z = -1; rot(o.fwd, _qa, _a);
      } else {
        o.fwd.x += (F.fwd.x - o.fwd.x) * m; o.fwd.y += (F.fwd.y - o.fwd.y) * m; o.fwd.z += (F.fwd.z - o.fwd.z) * m; norm(o.fwd, o.fwd);
        o.up.x += (F.up.x - o.up.x) * m; o.up.y += (F.up.y - o.up.y) * m; o.up.z += (F.up.z - o.up.z) * m;
        cross(o.right, o.fwd, o.up); norm(o.right, o.right, 1, 0, 0); cross(o.up, o.right, o.fwd);
      }
      o.fov += (F.fov - o.fov) * m;
    }
    const P = this.prev;
    P.pos.x = o.pos.x; P.pos.y = o.pos.y; P.pos.z = o.pos.z; P.fwd.x = o.fwd.x; P.fwd.y = o.fwd.y; P.fwd.z = o.fwd.z;
    P.up.x = o.up.x; P.up.y = o.up.y; P.up.z = o.up.z; P.fov = o.fov;
    this.prevAt.x = I.pos.x; this.prevAt.y = I.pos.y; this.prevAt.z = I.pos.z;
    return o;
  }

  private readonly prev: CamPose = { pos: v3(), right: v3(), up: v3(0, 1, 0), fwd: v3(0, 0, 1), fov: 55 };
  private readonly prevAt = v3();

  /** carry the up vector with the view, then bring it toward the world's up (plus a share of the aircraft's bank) */
  private level(k: number, rollShare: number, bank: number, idle: number): void {
    const f = this.f, u = this.u;
    // carried: what is left of the old up across the new view
    let d = dot(u, f);
    u.x -= f.x * d; u.y -= f.y * d; u.z -= f.z * d;
    norm(u, u, 0, 1, 0);
    // the world's up across the view; near straight up or down there is none, and the carried frame stands
    d = f.y;
    _c.x = -f.x * d; _c.y = 1 - f.y * d; _c.z = -f.z * d;
    const w = Math.hypot(_c.x, _c.y, _c.z);
    if (w > 0.12) {
      _c.x /= w; _c.y /= w; _c.z /= w;
      // a share of her bank (as the sine, so that on her back the horizon is level again)
      if (rollShare > 0) rotAbout(_c, _c, f, rollShare * Math.sin(bank) * (Math.PI / 2));
      // more than 60 degrees from upright: only while the hand is still
      const kk = k * sstep(0.12, 0.45, w) * (dot(u, _c) < 0.5 ? idle : 1);
      // turned about the view by a share of the angle between them (so that from fully upside down it still comes round)
      const sn = (u.y * _c.z - u.z * _c.y) * f.x + (u.z * _c.x - u.x * _c.z) * f.y + (u.x * _c.y - u.y * _c.x) * f.z;
      const ang = Math.atan2(sn, dot(u, _c));
      rotAbout(u, u, f, ang * kk);
      d = dot(u, f); u.x -= f.x * d; u.y -= f.y * d; u.z -= f.z * d;
      norm(u, u, _c.x, _c.y, _c.z);
    }
    cross(this.r, f, u); norm(this.r, this.r, 1, 0, 0);
  }

  private external(I: CamInput, z: number, shP: number, shY: number, shR: number): void {
    const T = this.T, o = this.out;
    // the view after free look: turn about the frame's up, then tip about its right
    _vf.x = this.f.x; _vf.y = this.f.y; _vf.z = this.f.z;
    _vu.x = this.u.x; _vu.y = this.u.y; _vu.z = this.u.z;
    if (Math.abs(this.lookYaw.x) > 1e-5) rotAbout(_vf, _vf, this.u, -this.lookYaw.x);
    cross(_vr, _vf, _vu); norm(_vr, _vr, 1, 0, 0);
    if (Math.abs(this.lookPitch.x) > 1e-5) { rotAbout(_vf, _vf, _vr, this.lookPitch.x); rotAbout(_vu, _vu, _vr, this.lookPitch.x); }
    // where the aircraft sits in the frame
    const dist = T.dist * I.span * (I.view === 'close' ? T.closeK : 1) * (1 + (T.zoomK - 1) * z);
    const up = Math.tan(T.above * DEG) * dist;
    _piv.x = I.pos.x + this.lag.x; _piv.y = I.pos.y + this.lag.y + 0.05 * I.span; _piv.z = I.pos.z + this.lag.z;
    // the boom: let out slowly, drawn in at once when the ground is in the way
    this.boom += (1 - this.boom) * halfLife(I.dt, T.hBoom);
    let clear = 1;
    const blocked = (m: number): boolean => { const mx = _piv.x - _vf.x * dist * m + _vu.x * up * m, my = _piv.y - _vf.y * dist * m + _vu.y * up * m, mz = _piv.z - _vf.z * dist * m + _vu.z * up * m; return my < I.ground(mx, mz) + 0.9; };
    if (this.polish.floor) {
      // The boom is felt along a little past the camera (STAND of its length), and where the ground first stands in its
      // way is found closely; the camera stops STAND short of that. So ground that comes into the way little by little
      // draws the camera in little by little. (By whole sixths of the boom it was a jump of over two metres each time.)
      const STAND = 0.08, reach = this.boom + STAND;
      for (let i = 1; i <= 6; i++) {
        if (!blocked((i / 6) * reach)) continue;
        let lo = ((i - 1) / 6) * reach, hi = (i / 6) * reach;
        for (let n = 0; n < 7; n++) { const m = (lo + hi) / 2; if (blocked(m)) hi = m; else lo = m; }
        clear = Math.max(0.12, lo - STAND); break;
      }
    } else for (let i = 1; i <= 6; i++) {
      const s = (i / 6) * this.boom;
      if (blocked(s)) { clear = Math.max(0.12, ((i - 1) / 6) * this.boom); break; }
    }
    if (clear < this.boom) this.boom = clear;
    const b = this.boom;
    o.pos.x = _piv.x - _vf.x * dist * b + _vu.x * up * b; o.pos.y = _piv.y - _vf.y * dist * b + _vu.y * up * b; o.pos.z = _piv.z - _vf.z * dist * b + _vu.z * up * b;
    // never under the sea or the ground (the sea does not shorten the boom: it lifts the camera over it)
    const floor = Math.max(this.seaFloor.x + T.seaClear, I.ground(o.pos.x, o.pos.z) + 1);
    this.lifted = Math.max(0, floor - o.pos.y);
    // Lifted straight up, a camera that wanted to be far under her came up almost underneath her: with the ring swept
    // to 80 degrees from five metres over the sea it was a metre and a half under her keel, and the picture was her
    // belly (flown 2026-12-23). Low over the floor it keeps its distance from her instead: on the floor, at the boom's
    // own length from her, out along the line the boom lies on. While the picture is upright that line is the boom's
    // own, so the camera leaves the floor exactly where it met it. With the view carried over the top the boom's line
    // swings through her, from behind her to ahead of her, and a camera on the sea cannot follow it under her keel:
    // there the line is taken from the picture's own up, which still points back the way she came. The camera stays
    // behind her and goes round her on the sea as the picture is turned upright again (level, above; `overTop` keeps
    // it to that line until the picture is upright, and the picture is turned upright more slowly while it does:
    // turning it is what carries the camera round).
    // All of that only as far as the floor is near (`near`): with her four fifths of the boom's length or more above
    // it, a camera lifted straight up is never close to her, and that is what is done, as it always was (from twelve
    // metres the same sweep was never a fault). Between 0.6 and 0.8 of the boom's length the two are mixed; both stand
    // on the floor with her that far above them, so no mixture of them is nearer her than 0.6 of the boom (0.9 of her
    // span: outside where keepInFrame begins to let go).
    const L2 = (o.pos.x - _piv.x) ** 2 + (o.pos.y - _piv.y) ** 2 + (o.pos.z - _piv.z) ** 2, under = o.pos.y < floor;
    const near = this.polish.floor ? 1 - sstep(0.6, 0.8, (_piv.y - floor) / Math.max(Math.sqrt(L2), 1e-3)) : 0;
    const c = Math.hypot(_vf.x, _vf.z), upright = c > 1e-4 ? clamp(_vu.y / c, -1, 1) : 0;
    if (near <= 0 || upright > 0.98) this.overTop = false; else if (under && upright < 0) this.overTop = true;
    this.held = this.overTop ? near : 0;
    if (under) o.pos.y = floor;
    if (near > 0 && (under || this.overTop)) {
      const dy = o.pos.y - _piv.y;
      if (L2 > dy * dy) {
        const bx = -_vf.x * dist * upright + _vu.x * up, bz = -_vf.z * dist * upright + _vu.z * up, bl = Math.hypot(bx, bz);
        if (bl > 1e-6) {
          const h = Math.sqrt(L2 - dy * dy) / bl;
          o.pos.x += (_piv.x + bx * h - o.pos.x) * near; o.pos.z += (_piv.z + bz * h - o.pos.z) * near;
          // (the ground out there may stand higher: never under it)
          const g = I.ground(o.pos.x, o.pos.z) + 1; if (o.pos.y < g) o.pos.y = g;
        }
      }
    }
    // the look: the aim sits a little above the centre
    rotAbout(o.fwd, _vf, _vr, -T.aimAbove * DEG + shP);
    rotAbout(o.fwd, o.fwd, _vu, shY);
    rotAbout(o.up, _vu, o.fwd, shR);
    cross(o.right, o.fwd, o.up); norm(o.right, o.right, 1, 0, 0);
    cross(o.up, o.right, o.fwd); norm(o.up, o.up, 0, 1, 0);
    o.fov = T.fov + (I.widen ?? 0) * (1 - z) + (T.fovZoom - T.fov) * z;
  }

  private cockpit(I: CamInput, z: number, shP: number, shY: number, shR: number): void {
    const T = this.T, o = this.out;
    // the aircraft's own frame as drawn: nose, up, right
    _a.x = 0; _a.y = 0; _a.z = 1; rot(_vf, I.q, _a);
    _a.x = 0; _a.y = 1; _a.z = 0; rot(_vu, I.q, _a);
    // a level horizon instead of her bank, by share
    if (I.cockpitRoll < 1 && Math.abs(_vf.y) < 0.97) {
      const d = _vf.y; _c.x = -_vf.x * d; _c.y = 1 - _vf.y * d; _c.z = -_vf.z * d; norm(_c, _c, 0, 1, 0);
      const k = 1 - clamp(I.cockpitRoll, 0, 1);
      _vu.x += (_c.x - _vu.x) * k; _vu.y += (_c.y - _vu.y) * k; _vu.z += (_c.z - _vu.z) * k;
      const dd = dot(_vu, _vf); _vu.x -= _vf.x * dd; _vu.y -= _vf.y * dd; _vu.z -= _vf.z * dd; norm(_vu, _vu, 0, 1, 0);
    }
    cross(_vr, _vf, _vu); norm(_vr, _vr, 1, 0, 0);
    // the pilot's line of sight, the head turned by free look, and a head that is not bolted to the seat
    const yaw = clamp(this.lookYaw.x, -160 * DEG, 160 * DEG), pitch = I.lookUp + this.lookPitch.x;
    if (Math.abs(yaw) > 1e-5) { rotAbout(_vf, _vf, _vu, -yaw); cross(_vr, _vf, _vu); norm(_vr, _vr, 1, 0, 0); }
    rotAbout(_vf, _vf, _vr, pitch + shP * 0.6); rotAbout(_vu, _vu, _vr, pitch + shP * 0.6);
    rotAbout(_vf, _vf, _vu, shY * 0.6);
    rotAbout(o.up, _vu, _vf, shR * 0.6);
    o.fwd.x = _vf.x; o.fwd.y = _vf.y; o.fwd.z = _vf.z;
    cross(o.right, o.fwd, o.up); norm(o.right, o.right, 1, 0, 0);
    cross(o.up, o.right, o.fwd); norm(o.up, o.up, 0, 1, 0);
    // the head gives a few centimetres under load (the same spring as the external view, scaled to a neck)
    const hk = 0.015;
    this.lifted = 0;
    o.pos.x = I.eye.x + this.lag.x * hk; o.pos.y = I.eye.y + this.lag.y * hk; o.pos.z = I.eye.z + this.lag.z * hk;
    o.fov = T.fovCockpit + (T.fovCockpitZoom - T.fovCockpit) * z;
  }
}

/** an edge of her outline that has passed `soft` is let on toward `hard` and never past it (both as shares of the
 *  half-picture, soft < hard); the curve has no corner where it begins */
const eased = (v: number, soft: number, hard: number): number => (v <= soft ? v : hard - (hard - soft) * Math.exp(-(v - soft) / (hard - soft)));

/** When the whole of her cannot be on the picture, these are kept on it: her fuselage (OUTLINE's own three points) and
 *  her wing roots, as shares of her span. Her wing tips, fin and tailplane are let go first. */
export const CORE: { x: number; y: number; z: number }[] = [
  ...OUTLINE.filter((p) => p.part === 'F').map(({ x, y, z }) => ({ x, y, z })),
  { x: 0.12, y: 0, z: 0 }, { x: -0.12, y: 0, z: 0 },
];
/** her outline is kept whole while it takes up to this share of the picture between the edges it is kept inside; from
 *  there to all of it, her core is kept in its place (and a core too large in its turn is centred) */
export const FIT_FROM = 0.85;
const FRAMED = [...OUTLINE.map(({ x, y, z }) => ({ x, y, z, core: false })), ...CORE.map((p) => ({ ...p, core: true }))];
/** (nearest: how far the lens is from her middle, m) */
const _ang = { lo: 0, hi: 0, clo: 0, chi: 0, nearest: 0 };

/** Where her outline and her core lie about the view on one axis, as angles from the picture's centre, rad (`pitch`:
 *  up positive, about the view's right; else right positive, about its up). An angle, not a place on the flat picture:
 *  turning the view about that axis moves every one of them by exactly the turn, however far off the picture they are,
 *  and a point beside or behind the lens still has one. (Each is taken the short way round from her middle's.) */
function spanOf(o: CamPose, pos: V3, q: Quat, span: number, pitch: boolean): typeof _ang {
  const A = _ang; A.lo = 9; A.hi = -9; A.clo = 9; A.chi = -9; A.nearest = 9e9;
  const side = pitch ? o.up : o.right;
  const mx = pos.x - o.pos.x, my = pos.y - o.pos.y, mz = pos.z - o.pos.z;
  const mid = Math.atan2(mx * side.x + my * side.y + mz * side.z, mx * o.fwd.x + my * o.fwd.y + mz * o.fwd.z);
  for (const p of FRAMED) {
    _op.x = p.x * span; _op.y = p.y * span; _op.z = p.z * span; rot(_ow, q, _op);
    const dx = mx + _ow.x, dy = my + _ow.y, dz = mz + _ow.z;
    const a = mid + wrapPi(Math.atan2(dx * side.x + dy * side.y + dz * side.z, dx * o.fwd.x + dy * o.fwd.y + dz * o.fwd.z) - mid);
    if (p.core) { if (a < A.clo) A.clo = a; if (a > A.chi) A.chi = a; }
    else { if (a < A.lo) A.lo = a; if (a > A.hi) A.hi = a; }
  }
  A.nearest = Math.hypot(mx, my, mz);
  return A;
}

/**
 * Keep her on the picture. Called on the pose the camera was finally given, after everything that moves the camera
 * without regard to her (the sea's floor, the ground, the push out of the float and the pier): it turns the view, and
 * only the view, by just enough that her outline stays inside the picture. While her outline is well inside, it does
 * nothing at all. (Traced 2026-12-20: with the ring lifted 32 degrees on a take-off run the camera wanted to be under
 * the sea, was lifted 6 m by its floor, went on looking along the ring, and she was wholly off the bottom of the
 * picture for ten seconds.) `share` is how far the camera was MOVED off its boom, 0 to 1 (the caller knows). At 1 her
 * outline is kept well inside the picture (`frameSoft` to `frameHard`). At 0, a camera where its boom put it, only
 * the picture's very edge is kept (`frameSoftFree` to `frameHardFree`): her framing in ordinary flight is what it
 * was, but for a wing tip that would have left the picture in a hard bank (a level turn at her limit holds her at 87
 * degrees with a tip straight down: 5 % past the bottom edge for 13 frames, traced), which the view now follows by
 * under two degrees. Returns how far it turned the view, rad (0: it did nothing).
 *
 * The turn has no step in it (2026-12-23). It used to be let go the moment her outline measured larger than the
 * picture, and that was measured on the flat picture, where an outline far from the centre is stretched: two metres
 * over the sea, the ring swept up 50 degrees in a fifth of a second, the camera held up by the sea's floor, she was 25
 * degrees under the bottom edge, measured "too large to fit", and a turn of 30 degrees after her became none in one
 * frame; she was off the picture for a third of a second. Now everything is measured as angles about the view, in
 * which a turn moves her by exactly itself. Her whole outline is kept while it fits (to FIT_FROM of the picture, as it
 * always was); as it comes to fill the picture the turn passes over, with no step, to the one that keeps her CORE (her
 * fuselage and wing roots) where the outline was kept; and a core too large in its turn (the lens almost on her) is
 * centred. Up and down first, then side to side on the picture as that left it; and before either, a view thrown
 * more than `frameWide` from her is brought back to that by the shortest way.
 */
export function keepInFrame(o: CamPose, aspect: number, pos: V3, q: Quat, span: number, share = 1, T: CameraTune = CAMERA): number {
  const k = clamp(share, 0, 1), soft = T.frameSoftFree + (T.frameSoft - T.frameSoftFree) * k, hard = T.frameHardFree + (T.frameHard - T.frameHardFree) * k;
  const t = Math.tan((o.fov * DEG) / 2), ta = t * aspect;
  // the angle an edge that stands at angle `a` past the centre is let on to (`kk`: the tangent of the half-view on its
  // axis; `from`: where on the half-picture it begins to be held)
  const let_ = (a: number, kk: number, from: number): number => {
    if (a <= 0) return a;
    const v = a < 1.55 ? Math.tan(a) / kk : 1e9;
    return v <= from ? a : Math.atan(eased(v, from, hard) * kk);
  };
  // the turn that brings both edges of [lo, hi] inside
  const fit = (lo: number, hi: number, kk: number, from: number): number => (lo + let_(-lo, kk, from)) + (hi - let_(hi, kk, from));
  const turn = (A: typeof _ang, kk: number, from = soft): number => {
    const room = 2 * Math.atan(hard * kk), whole = fit(A.lo, A.hi, kk, from), E = (A.hi - A.lo) / room;
    if (E <= FIT_FROM) return whole;
    const Ec = (A.chi - A.clo) / room;
    let core = fit(A.clo, A.chi, kk, from);
    if (Ec > FIT_FROM) core += ((A.clo + A.chi) / 2 - core) * sstep(FIT_FROM, 1, Ec);
    return whole + (core - whole) * sstep(FIT_FROM, 1, E);
  };
  // (with the lens close to her the turn is let go: a lens that near sees her whole or not at all, and one inside her,
  // on its way to or from the cockpit, has her all round it. Close is the lens's distance from her middle: under half
  // a span it is within her wing tips' reach, and from there to 0.85 of a span the turn comes in. That is where it
  // came in for a camera behind her when it was measured as the depth of her stern along the view; but far below the
  // picture's edge she has little depth along the view and is no nearer)
  const mx = pos.x - o.pos.x, my = pos.y - o.pos.y, mz = pos.z - o.pos.z, D = Math.hypot(mx, my, mz);
  const close = sstep(0.5 * span, 0.85 * span, D);
  if (close <= 0) return 0;
  const fx = o.fwd.x, fy = o.fwd.y, fz = o.fwd.z;
  // A view thrown far from her (she is beside it, or behind) is first brought back the shortest way, until her middle
  // is `frameWide` from its centre: wider than any picture's corner, so the two turns below have her in front of them,
  // where up-and-down and side-to-side are separate things. (Past a right angle they are not: a point behind the lens
  // and a little to one side is neither above nor below.)
  const wide = T.frameWide * DEG, off = Math.acos(clamp((mx * fx + my * fy + mz * fz) / D, -1, 1));
  let back = 0;
  if (off > wide) {
    _a.x = fy * mz - fz * my; _a.y = fz * mx - fx * mz; _a.z = fx * my - fy * mx;
    const l = Math.hypot(_a.x, _a.y, _a.z);
    if (l > 1e-9) { _a.x /= l; _a.y /= l; _a.z /= l; back = (off - wide) * close; rotAbout(o.fwd, o.fwd, _a, back); rotAbout(o.up, o.up, _a, back); rotAbout(o.right, o.right, _a, back); }
  }
  // (+pitch: she is too high on the picture, the view turns up after her; +yaw: too far right, it turns right)
  const pitch = turn(spanOf(o, pos, q, span, true), t) * close;
  if (Math.abs(pitch) >= 1e-7) { rotAbout(o.fwd, o.fwd, o.right, pitch); rotAbout(o.up, o.up, o.right, pitch); }
  const yaw = turn(spanOf(o, pos, q, span, false), ta) * close;
  if (back === 0 && Math.abs(pitch) < 1e-7 && Math.abs(yaw) < 1e-7) return 0;
  if (Math.abs(yaw) >= 1e-7) {
    rotAbout(o.fwd, o.fwd, o.up, -yaw); cross(o.right, o.fwd, o.up); norm(o.right, o.right, 1, 0, 0);
    // (a large turn to the side moves her up or down the picture a little as well: what that put past the edge she
    // is kept inside, and only that, is taken back. In her ordinary place it is nothing)
    { const again = turn(spanOf(o, pos, q, span, true), t, hard - 1e-6) * close; if (Math.abs(again) >= 1e-7) { rotAbout(o.fwd, o.fwd, o.right, again); rotAbout(o.up, o.up, o.right, again); } }
  }
  norm(o.fwd, o.fwd);
  cross(o.right, o.fwd, o.up); norm(o.right, o.right, 1, 0, 0);
  cross(o.up, o.right, o.fwd); norm(o.up, o.up, 0, 1, 0);
  return Math.acos(clamp(fx * o.fwd.x + fy * o.fwd.y + fz * o.fwd.z, -1, 1));
}

/** the engine's camera looks down its own -Z: the pose as a quaternion for it */
export function camQuat(p: CamPose, out: Quat = quat()): Quat {
  _a.x = -p.fwd.x; _a.y = -p.fwd.y; _a.z = -p.fwd.z;
  return qFromBasis(out, p.right, p.up, _a);
}

/** where a direction in the world falls on the screen: x, y in -1..1 (right and up positive), and whether it is in front */
export function project(p: CamPose, dir: V3, aspect: number, out: { x: number; y: number; front: boolean }): { x: number; y: number; front: boolean } {
  const x = dot(dir, p.right), y = dot(dir, p.up), zf = dot(dir, p.fwd);
  const t = Math.tan((p.fov * DEG) / 2);
  out.front = zf > 0.02;
  const zz = Math.max(zf, 0.02);
  out.x = x / zz / (t * aspect); out.y = y / zz / t;
  if (!out.front) {
    // behind: pushed out to the edge it is nearest (so a mark can point the way)
    const l = Math.hypot(x, y) || 1;
    out.x = (x / l) * 2; out.y = (y / l) * 2;
  }
  return out;
}
