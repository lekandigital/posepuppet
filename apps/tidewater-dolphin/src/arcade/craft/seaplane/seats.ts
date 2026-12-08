// Seats — where the pilot sits and looks in each aircraft (published for prompt 12 Crew, and used
// by the cockpit view). Measured on the models' own cockpit parts on 2026-12-06 (the windscreen,
// the cockpit rim, the M.C.72's headrest); nothing in the model files is changed.
//
// Two frames are given for every point:
//   craft   the frame the game moves: +z bow, +x port, y up from the waterline at rest (metres)
//   model   the glTF file's own: nose -x, y up, +z port (metres), i.e. a child of the model's root node
// craft = (model.z, model.y + lift, -model.x), where `lift` is how high the model's origin rides
// above the waterline at rest (the craft's holder).

export interface Seat {
  /** the pilot's hips, craft frame */
  hip: [number, number, number];
  /** the pilot's eyes, craft frame: the cockpit view's camera */
  eye: [number, number, number];
  /** the same eye point in the model's frame */
  eyeModel: [number, number, number];
  /** how far the model's origin is above the waterline at rest */
  lift: number;
  /** the pilot's line of sight relative to the fuselage datum, degrees up (the long noses hide the horizon dead ahead) */
  lookUpDeg: number;
  /** open cockpit: 'open'; behind a windscreen with a headrest fairing: 'faired' */
  cockpit: 'open' | 'faired';
  /** what was measured, and what is judgement */
  note: string;
}

const seat = (eyeModel: [number, number, number], lift: number, lookUpDeg: number, cockpit: Seat['cockpit'], note: string): Seat => {
  const eye: [number, number, number] = [eyeModel[2], +(eyeModel[1] + lift).toFixed(3), -eyeModel[0]];
  // a seated pilot's hips are about 0.72 m below the eyes and 0.12 m behind them
  return { hip: [eye[0], +(eye[1] - 0.72).toFixed(3), +(eye[2] - 0.12).toFixed(3)], eye, eyeModel, lift, lookUpDeg, cockpit, note };
};

export const SEATS: Record<string, Seat> = {
  // hull keel 1.33 below the origin, drawing 0.45: origin 0.88 above the water
  m33: seat([0.22, -0.15, 0], 0.88, -2, 'open',
    'Open cockpit in the hull behind the wing: rim x -0.26 to 0.56, y -0.47 to -0.20; windscreen y -0.35 to -0.10; wing x -2.04 to 0.08, y -0.08 to 0.23. Eyes behind the screen and just below the wing: the pilot looks forward UNDER the wing and the engine, over the hull. (Tried first at y 0.05, inside the height of the wing: the wing filled the middle of the view. Looked at 2026-12-08.) Eye height is judgement: there is no pilot figure in the model.'),
  // float keels 1.79 below the origin, drawing 0.50: origin 1.29 above the water
  s6b: seat([0.55, 0.80, 0], 1.29, 3, 'faired',
    'Windscreen frame x -0.14 to 0.37, y 0.59 to 0.75; fuselage top y 0.80. Eyes just behind and level with the top of the screen. The nose and cylinder banks hide the view ahead, as they did: look slightly up and to the side.'),
  // float keels 1.64 below the origin, drawing 0.52: origin 1.12 above the water
  mc72: seat([0.74, 0.95, 0], 1.12, 3, 'faired',
    'Windscreen frame x 0.25 to 0.62, y 0.73 to 0.98; headrest pad at x 0.90, y 0.79 to 0.94. Eyes between the screen and the headrest, at the top of the screen.'),
};
