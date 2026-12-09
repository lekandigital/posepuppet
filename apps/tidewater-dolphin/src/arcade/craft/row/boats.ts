// The two rowing boats, as data: which model, what the physics is told about the hull and its oars,
// where the rower sits and where each hand holds. The models' own measurements are in ./rig/*.json
// (written by ./assets/convert-boats.mjs from the model-lab packages); everything here that is a
// length or a position on a boat is read from them, so the picture and the physics cannot disagree.
//
// SEATS AND GRIPS, for prompt 12 Crew (which seats Lekan's rigged characters in these boats): use
// seatOf(), feetOf() and gripsOf() below, or `window.__ARCADE.state(['row']).row.anchors` in a page.
// The model frame is +Z bow, +X port, +Y up, origin on the keel amidships, metres. The rower faces
// the STERN (−Z). A grip is where the hand's palm is on the handle, and it moves: the craft gives
// its position every frame (RowingCraft.grips()).

import rowboatRig from './rig/rowboat.json';
import scullRig from './rig/scull.json';
import { ROWBOAT, SCULL, type RowHull } from './RowPhysics';

export interface OarRig {
  name: string;
  /** +1 port (+X), −1 starboard */
  side: number;
  station: string;
  /** the oarlock, model frame */
  lock: number[];
  /** where the oar lies when it is shipped (the pivot's position), and how far it is swung (degrees about +Y) */
  moored: number[] | null;
  mooredSweepDeg: number;
  /** the handle end and the blade tip, in the oar's own frame (the oar lies along ±X through the lock) */
  grip: number[];
  blade: number[];
  inboardM: number;
  outboardM: number;
  lengthM: number;
}

export interface BoatRig {
  id: string;
  source: string;
  triangles: number;
  hull: { lengthM: number; beamM: number; heightM: number; bowZ: number; sternZ: number; sheerY: number };
  anchors: Record<string, number[]>;
  oars: OarRig[];
  slide: { base: number[]; travelM: number; seatTop: number[] } | null;
  file: { name: string; bytes: number; drawCalls: number; materials: number; textures: number };
}

export interface BoatSpec {
  id: 'scull' | 'rowboat';
  name: string;
  rig: BoatRig;
  hull: RowHull;
  /** how deep she sits with her rower aboard: the keel below the water, m */
  draft: number;
  /** how deep she sits empty at her berth (a 14 kg shell draws almost nothing; a wooden boat a little less than laden) */
  draftLight: number;
  /** her height and trim are taken from the sea toward her bow and her stern as well as amidships (two
   *  water-query points of her own, this fraction of her length either side of amidships): for a hull
   *  long and low enough for one point's slope to put her deck ends under. 0: one point serves */
  floatEnds: number;
  /** the rower's seat (the hips' place at the FINISH of a stroke), and the feet, model frame */
  seat: number[];
  feet: number[];
  /** how far the seat travels (0 = a fixed thwart) */
  slide: number;
  /** the blade's dip below the oarlock's level: buried, and clear of the water on the recovery (radians),
   *  for a boat lying level at her laden draft on flat water. In a sea the craft works the dip out
   *  each frame from `blade` instead, so that the blade meets the water where the water is */
  dipIn: number;
  dipOut: number;
  /** the blade, by its TIP (the outboard end of the oar, where the model's blade node is): how far
   *  under the sea the tip goes for the pull, how far clear of it on the recovery, and how far out
   *  from the oarlock the blade's middle is (m). The oar slopes down to its tip and a squared blade
   *  stands 10 cm above its own axis: measured in the page, a tip 26 cm under put the blade's upper
   *  edge exactly at the surface, so the pull is set 6 to 8 cm deeper than that; a tip 14 cm under
   *  (the first setting) left half the blade in the air */
  blade: { buried: number; clear: number; mid: number };
  /** how much of the sea's slope she takes as trim and as heel (1: she lies on it). Trim is only
   *  for a boat on one point (with end points she lies along them). A rower keeps a boat on her
   *  feet: far less heel with someone aboard than lying empty */
  pitchGain: number;
  rollGain: number;
  rollGainEmpty: number;
  /** the feather node's turn for a square blade (the models' blades lie flat at 0), radians */
  squareTurn: number;
  /** half the hull's beam at the waterline (for contact with the float and piles) */
  halfBeam: number;
  boardSpan: number;
  /** how strongly Tidewater's wake follows her, and the natural frequency of her heave / pitch / roll (rad/s) */
  wake: number;
  freq: number;
  /** the chase camera, under way: behind the stern, low */
  cam: { dist: number; height: number; lookAhead: number; lookUp: number };
  /** the material settings that make the model sit in Tidewater's light (see RowModel.js) */
  look: Record<string, unknown>;
}

const oarPair = (rig: BoatRig): OarRig[] => {
  const fwd = rig.oars.filter((o) => o.station === 'forward');
  return [fwd.find((o) => o.side > 0)!, fwd.find((o) => o.side < 0)!];
};

/** the middle of a working blade, out from its oarlock (m) */
function bladeMidOf(rig: BoatRig): number { return oarPair(rig)[0].outboardM - 0.22; }

/** the dip that puts the blade's TIP `depth` m under the water (negative: that far above it): the
 *  design angle for a boat lying level at her laden draft on flat water, and what the craft's own
 *  setting of the blade against the sea comes to there */
function dipForTip(rig: BoatRig, draft: number, depth: number): number {
  const o = oarPair(rig)[0];
  return Math.asin(Math.min(Math.max((o.lock[1] - draft + depth) / o.outboardM, -0.9), 0.9));
}

// 11 cm of keel under with her rower aboard: about what 92 kg asks of a shell this fine, and it
// leaves her 18 cm of freeboard, every centimetre of which Tidewater's default sea uses
const SCULL_DRAFT = 0.11;
const ROWBOAT_DRAFT = 0.15;

export const BOATS: Record<'scull' | 'rowboat', BoatSpec> = {
  scull: {
    id: 'scull', name: 'Single scull', rig: scullRig as BoatRig, hull: SCULL, draft: SCULL_DRAFT, draftLight: 0.05, floatEnds: 0.42,
    // the seat's top at the finish (the forward end of its travel), and the stretcher
    seat: [0, (scullRig as BoatRig).slide!.base[1] + (scullRig as BoatRig).slide!.seatTop[1], (scullRig as BoatRig).slide!.base[2] + (scullRig as BoatRig).slide!.seatTop[2] + (scullRig as BoatRig).slide!.travelM / 2],
    feet: (scullRig as BoatRig).anchors.feet,
    slide: (scullRig as BoatRig).slide!.travelM,
    dipIn: dipForTip(scullRig as BoatRig, SCULL_DRAFT, 0.32), dipOut: dipForTip(scullRig as BoatRig, SCULL_DRAFT, -0.16),
    blade: { buried: 0.32, clear: 0.16, mid: bladeMidOf(scullRig as BoatRig) }, pitchGain: 0.35, rollGain: 0.3, rollGainEmpty: 0.5,
    squareTurn: Math.PI / 2, halfBeam: 0.2, boardSpan: 3, wake: 0.06, freq: 5.5,
    cam: { dist: 6.4, height: 1.25, lookAhead: 3.2, lookUp: 0.45 },
    // an untextured model: flat colours, given the finish of a racing shell (gel coat, anodised riggers)
    look: { byMaterial: { white: { roughness: 0.32 }, blue: { roughness: 0.38 }, black: { roughness: 0.45 }, steel: { roughness: 0.34, metalness: 0.85 }, wood: { roughness: 0.6 } } },
  },
  rowboat: {
    id: 'rowboat', name: 'Rowboat', rig: rowboatRig as BoatRig, hull: ROWBOAT, draft: ROWBOAT_DRAFT, draftLight: 0.1, floatEnds: 0,
    seat: (rowboatRig as BoatRig).anchors.rower_seat,
    feet: (rowboatRig as BoatRig).anchors.feet,
    slide: 0,
    dipIn: dipForTip(rowboatRig as BoatRig, ROWBOAT_DRAFT, 0.33), dipOut: dipForTip(rowboatRig as BoatRig, ROWBOAT_DRAFT, -0.17),
    blade: { buried: 0.33, clear: 0.17, mid: bladeMidOf(rowboatRig as BoatRig) }, pitchGain: 0.6, rollGain: 0.45, rollGainEmpty: 0.6,
    squareTurn: Math.PI / 2, halfBeam: 0.6, boardSpan: 2, wake: 0.12, freq: 4.2,
    cam: { dist: 5.2, height: 1.45, lookAhead: 2.4, lookUp: 0.5 },
    // the model's own maps carry the wood; its metal map is not used (weathered paint and timber, no metal)
    look: { metalness: 0, roughness: 1 },
  },
};

/** the two working oars: [port, starboard] */
export const workingOars = (b: BoatSpec): OarRig[] => oarPair(b.rig);
/** the oars that stay shipped (the rowboat carries a spare pair) */
export const spareOars = (b: BoatSpec): OarRig[] => b.rig.oars.filter((o) => o.station !== 'forward');

/** where the rower's hips are: at the catch (`legs` 0) the seat has slid toward the feet, at the finish (1) it is at `seat` */
export function seatOf(b: BoatSpec, legs = 1): number[] {
  return [b.seat[0], b.seat[1], b.seat[2] - b.slide * (1 - Math.min(Math.max(legs, 0), 1))];
}
export const feetOf = (b: BoatSpec): number[] => b.feet.slice();

/** the handle end of a working oar in the model frame, for an oar angle (0 = straight out, − toward the bow),
 *  a dip below level (radians) and which side. The craft's own grips() gives the same from the drawn nodes. */
export function gripAt(b: BoatSpec, side: number, angle: number, dip: number): number[] {
  const o = workingOars(b)[side > 0 ? 0 : 1];
  const ca = Math.cos(angle), sa = Math.sin(angle), cd = Math.cos(dip), sd = Math.sin(dip);
  // the shaft points outboard along ( side cos θ, −sin dip, −sin θ ); the handle is the other way
  return [o.lock[0] - side * ca * cd * o.inboardM, o.lock[1] + sd * o.inboardM, o.lock[2] + sa * cd * o.inboardM];
}
/** the blade's middle in the model frame, the same way */
export function bladeAt(b: BoatSpec, side: number, angle: number, dip: number): number[] {
  const o = workingOars(b)[side > 0 ? 0 : 1];
  const L = o.outboardM - 0.22;
  const ca = Math.cos(angle), sa = Math.sin(angle), cd = Math.cos(dip), sd = Math.sin(dip);
  return [o.lock[0] + side * ca * cd * L, o.lock[1] - sd * L, o.lock[2] - sa * cd * L];
}

/** everything prompt 12 needs to seat a character, for one boat (positions in the model frame) */
export function anchorsOf(b: BoatSpec): Record<string, unknown> {
  const h = b.hull.oar, D = Math.PI / 180;
  return {
    frame: '+Z bow, +X port, +Y up; origin on the keel amidships; metres. The rower faces the stern (−Z)',
    seat: { finish: seatOf(b, 1), catch: seatOf(b, 0), slideM: b.slide },
    feet: feetOf(b),
    grips: {
      port: { catch: gripAt(b, 1, h.catchDeg * D, b.dipIn), finish: gripAt(b, 1, h.finishDeg * D, b.dipIn), rest: gripAt(b, 1, 0.25, b.dipOut) },
      starboard: { catch: gripAt(b, -1, h.catchDeg * D, b.dipIn), finish: gripAt(b, -1, h.finishDeg * D, b.dipIn), rest: gripAt(b, -1, 0.25, b.dipOut) },
    },
    oarlocks: workingOars(b).map((o) => o.lock),
    waterlineY: b.draft,
    eye: b.rig.anchors.eye ?? null,
    entry: b.rig.anchors.entry_dock ?? null,
    passenger: b.rig.anchors.stern_passenger ?? null,
  };
}

/**
 * The body-input core while rowing: stroke detector v2 on (packages/body-input/src/stroke.ts), and
 * the kick detector's knee-dip source off (it counted 18 kicks on one rowing tape; with it off the
 * two real rowing tapes still count 2 and 4 from the trunk: there is no way to switch the kick
 * detector off from a profile, and the session counts kicks whoever the player is. Asked of 01 and
 * 02 in COORDINATION/REQUESTS.md).
 * Only keys that the dolphin's own profile sets back are changed: the core's configuration is
 * merged, never reset, when the activity changes, so anything else set here would follow the
 * player back into the water.
 */
export function rowBodyConfig(stance: 'facing' | 'side' = 'facing', reach = 0): Record<string, unknown> {
  return { stroke: { v2: { stance, reach } }, swim: { v2: { source: 'torso' } } };
}
