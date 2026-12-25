// The flying animals' shared vocabulary: what a species IS (data), what the player ASKS (intent),
// what the air is DOING where the animal is, and the animal's state in flight. One flight core
// (flight.ts) turns these into motion for every species; an animal adds only what is truly its
// own (how it launches, lands, rests). Pure numbers: nothing here imports the engine.
//
// Frames, as every craft: world metres, y up, +z out to sea; a heading ψ points forward =
// (sin ψ, cos ψ); a right turn DEcreases ψ; bank φ > 0 = right wing down.

/** how sure a figure is: what the species record prints beside it */
export type Grade = 'measured' | 'modelled' | 'reconstruction' | 'invention';

export interface Figure { value: number; unit: string; grade: Grade; source: string }

export interface Species {
  id: string;
  name: string;
  latin: string;
  // ---- the animal
  massKg: number;
  /** full span, m, and wing area at full span, m² */
  spanM: number;
  wingAreaM2: number;
  // ---- the wing as an aerofoil
  aero: {
    /** lift slope of the whole wing, per radian of angle of attack */
    slope: number;
    /** lift coefficient at zero body angle (a cambered wing lifts at zero angle) */
    cl0: number;
    clMax: number;
    /** the lift coefficient it flies at with no input (its cruise); absent = best glide */
    clCruise?: number;
    /** profile drag coefficient of the wing (on the wing's area) and drag area of the body, m² */
    cdProfile: number;
    bodyDragM2: number;
    /** induced drag factor: CDi = k · CL² / (π · aspect ratio) */
    kInduced: number;
    /** drag coefficient of the wing held broadside to the flow (a stalled, parachuting wing) */
    cdPlate: number;
  };
  /** the wing drawn in: at `open` = 0 the span and area are these shares of full */
  fold: { span: number; area: number; seconds: number };
  /** slow-flight camber (a membrane wing can deepen its section): what full camber adds to the wing, and how
   *  much further the nose may be raised with it (rad): the flare */
  camber: {
    clMax: number; cdProfile: number; seconds: number; pitchRad: number;
    /** how much of `pitchRad` the flare raises the nose by ITSELF, with no nose asked (absent: a quarter). A flare
     *  that leaves the nose where it was adds drag and little else: the animal arrives as fast as it glided */
    self?: number;
  };
  // ---- how it is steered
  control: {
    /** 'bank': it turns by rolling and letting the lift pull it round. 'yaw': it turns its body and the air follows */
    turn: 'bank' | 'yaw';
    bankMaxRad: number;
    /** roll: fastest rate (rad/s) and the lag of the answer (s) */
    rollRate: number;
    rollLag: number;
    /** direct heading authority at full input (rad/s); for a 'yaw' animal this is the turn */
    yawRate: number;
    /** how fast a sideways slip dies away (s); Infinity for an animal that never slips */
    slipSeconds: number;
    /** body attitude: range above and below the trimmed glide (rad), and the lag of the answer (s) */
    pitchUpRad: number;
    pitchDownRad: number;
    pitchLag: number;
  };
  // ---- what a wingbeat is
  beat: {
    /** the animal's own wingbeat frequency in flight, beats a second */
    hz: number;
    /** model wingbeats per player gesture (1 = the wing follows the arm; more = a burst) */
    perGesture: number;
    /** a held key, or a steady rhythm, may keep the wings going for at most this many beats before the next gesture */
    holdBeats: number;
    /** thrust along the flight path, as mechanical power: flat out with a full reserve, and what can be kept up for ever */
    burstW: number;
    aerobicW: number;
    /** seconds of flat-out beating in a full reserve, and seconds to refill it at rest */
    reserveS: number;
    recoverS: number;
    /** force from the beat itself, as multiples of body weight averaged over one beat at full strength:
     *  upward (the downstroke carries the weight) and along the heading (the clap of the upstroke) */
    liftG: number;
    thrustG: number;
    /** how far each beat throws the path about, m/s per beat (the wandering flight of an insect) */
    wander: number;
    /** wings while beating are at least this far open */
    open: number;
    /** how far a working wing raises the body's attitude at full strength, rad (thrust is spent on height, not speed) */
    pitchRad: number;
  };
  /** the size of the lumps in the air this animal feels, m (a butterfly feels eddies a pterosaur flies through) */
  gustScaleM: number;
  /** how the terrain's slope is read for rising air: differences taken over this many metres */
  slopeScaleM: number;
}

/** what the player asks for this frame, from the body or the keyboard (intent.ts) */
export interface Intent {
  /** −1..1, + = turn right */
  turn: number;
  /** −1..1, + = nose up (slower, toward the stall), − = nose down (faster) */
  pitch: number;
  /** 0..1, how wide the wings are held */
  spread: number;
  /** player wing beats that landed this frame, and how strong the last was (0..1) */
  beats: number;
  strength: number;
  /** a key held down, or an unbroken rhythm: keep beating at this strength (0 = no) */
  hold: number;
  /** wings drawn in against the body */
  fold: boolean;
  /** 0..1 slow-flight camber: the flare */
  flare: number;
  /** a push off the ground: 0, or its power 0..1 on the frame it happens */
  vault: number;
  /** 0..1: crouched, ready to push */
  crouch: number;
  source: 'body' | 'keyboard';
  /** this frame's nose and beats are being held for the player by a course asked from outside (shared/course.ts):
   *  flown as a key's are, and its beats are not the player's own work */
  asked?: boolean;
}

export const noIntent = (): Intent => ({ turn: 0, pitch: 0, spread: 1, beats: 0, strength: 0, hold: 0, fold: false, flare: 0, vault: 0, crouch: 0, source: 'keyboard' });

/** the air where the animal is */
export interface AirSample {
  /** velocity of the air, m/s (y = upward) */
  x: number; y: number; z: number;
  /** of the upward part: what the slope gives, what a thermal gives */
  ridge: number;
  thermal: number;
  /** 0..1: how far inside a thermal's core (0 = outside any) */
  core: number;
  /** the gust's part of the wind right now, m/s (a length, for publishing) */
  gust: number;
  /** 0..1: how much of the wind the plants upwind are keeping off */
  shelter: number;
  /** 0..1: direct sun here */
  sun: number;
}

export const stillAir = (): AirSample => ({ x: 0, y: 0, z: 0, ridge: 0, thermal: 0, core: 0, gust: 0, shelter: 0, sun: 1 });

/** the animal in the air */
export interface Flight {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** heading of the body */
  psi: number;
  /** bank, + = right wing down */
  bank: number;
  /** attitude of the body above the horizon, rad */
  theta: number;
  /** 0..1 the spread reached, 0..1 the camber reached */
  open: number;
  camber: number;
  /** the model's wings: where in the beat (0..1), beats still to run, the strength of the beat in hand (0..1) */
  phase: number;
  beatsLeft: number;
  beatStrength: number;
  /** 0..1 what is left for flat-out beating */
  reserve: number;
  /** 0..1 multiplier on a beat's strength that the animal itself sets (a cold butterfly) */
  vigor: number;
  // ---- read-outs, written every step
  airspeed: number;
  /** flight path angle through the air, rad (+ = climbing through the air) */
  gamma: number;
  alpha: number;
  cl: number;
  /** 0..1 how far past the stall the wing is; `stalled` is more than half */
  stall: number;
  stalled: boolean;
  /** load on the wing, in weights */
  load: number;
  /** m/s: the air's rise where it is; its own sink through that air; the two together */
  airUp: number;
  sink: number;
  climb: number;
  lift: number; drag: number; thrust: number;
  /** model wingbeats completed since it was made (monotonic) */
  beatCount: number;
  /** seconds in the air, metres flown through the air */
  airTime: number;
  distance: number;
}

export function newFlight(x = 0, y = 0, z = 0, psi = 0): Flight {
  return {
    x, y, z, vx: 0, vy: 0, vz: 0, psi, bank: 0, theta: 0, open: 1, camber: 0, phase: 0, beatsLeft: 0, beatStrength: 0, reserve: 1, vigor: 1,
    airspeed: 0, gamma: 0, alpha: 0, cl: 0, stall: 0, stalled: false, load: 0, airUp: 0, sink: 0, climb: 0, lift: 0, drag: 0, thrust: 0, beatCount: 0, airTime: 0, distance: 0,
  };
}

export const RHO = 1.2; // air at sea level in the tropics, kg/m³
export const G0 = 9.81;
export const clamp = (x: number, lo: number, hi: number): number => Math.min(Math.max(x, lo), hi);
export const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrapPi = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** a small seeded generator (mulberry32): the flight core never reads Math.random */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
