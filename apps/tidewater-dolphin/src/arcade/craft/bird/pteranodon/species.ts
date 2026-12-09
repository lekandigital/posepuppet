// Pteranodon: the definition the shared flight core flies. Every figure says where it is from and
// how sure it is; the record for a reader is docs/arcade/05-bird.md. Pure data.
//
// The animal in the file is "Male Pteranodon - Natural Locomotion Rig" (Animal Animator), 5.43 m
// across as packaged by the lab. See SCALE below for the size it is drawn and flown at.

import type { Figure, Species } from '../core/types';

/** the model file's own wingspan, m (the lab's measure of the extended bind pose) */
export const FILE_SPAN_M = 5.43;

/**
 * The size it is flown at. PROVISIONAL until the published table is in hand (see FIGURES).
 * The model is drawn at SCALE × the file.
 */
export const SCALE = 1.0;

export const PTERANODON: Species = {
  id: 'pteranodon',
  name: 'Pteranodon',
  latin: 'Pteranodon longiceps',
  massKg: 25,
  spanM: FILE_SPAN_M * SCALE,
  wingAreaM2: 2.3,
  aero: {
    slope: 5.2,
    cl0: 0.25,
    clMax: 1.6,
    cdProfile: 0.02,
    bodyDragM2: 0.012,
    kInduced: 1.15,
    cdPlate: 1.2,
  },
  // the wing finger swept back: a narrower, faster wing (it cannot furl its membrane away in flight)
  fold: { span: 0.55, area: 0.62, seconds: 1.2 },
  // the pteroid lowered and the membrane slackened: a deep section for the flare
  camber: { clMax: 0.55, cdProfile: 0.06, seconds: 0.9 },
  control: {
    turn: 'bank',
    bankMaxRad: 0.66,
    rollRate: 0.55,
    rollLag: 0.9,
    yawRate: 0.5,
    slipSeconds: Infinity,
    pitchUpRad: 0.2,
    pitchDownRad: 0.3,
    pitchLag: 0.7,
  },
  beat: {
    hz: 1.6,
    perGesture: 1,
    holdBeats: 1,
    burstW: 1100,
    aerobicW: 190,
    reserveS: 22,
    recoverS: 75,
    liftG: 0,
    thrustG: 0,
    wander: 0,
    open: 0.92,
    pitchRad: 0.3,
  },
  gustScaleM: 55,
  slopeScaleM: 24,
};

/** the figures behind the definition, for the species record and for the menu's data strings */
export const FIGURES: Record<string, Figure> = {};
