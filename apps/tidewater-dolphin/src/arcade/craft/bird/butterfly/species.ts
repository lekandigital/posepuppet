// The butterfly: the definition the shared flight core flies. The model is the monarch (Danaus
// plexippus) Lekan selected; the figures are a monarch's. Another butterfly is another file like
// this one and another model entry (butterfly/models.ts). Pure data.

import type { Figure, Species } from '../core/types';

export const MONARCH: Species = {
  id: 'butterfly',
  name: 'Monarch butterfly',
  latin: 'Danaus plexippus',
  massKg: 0.0005,
  spanM: 0.099,
  wingAreaM2: 0.003,
  aero: {
    slope: 3.2,
    cl0: 0.1,
    clMax: 1.25,
    cdProfile: 0.1,
    bodyDragM2: 0.00006,
    kInduced: 1.3,
    cdPlate: 1.25,
  },
  // wings closed over the back: nothing left to fly on
  fold: { span: 0.12, area: 0.06, seconds: 0.18 },
  camber: { clMax: 0, cdProfile: 0, seconds: 0.2 },
  control: {
    turn: 'yaw',
    bankMaxRad: 0.35,
    rollRate: 6,
    rollLag: 0.08,
    yawRate: 3.6,
    slipSeconds: 0.16,
    pitchUpRad: 0.5,
    pitchDownRad: 0.5,
    pitchLag: 0.08,
  },
  beat: {
    hz: 10,
    perGesture: 5,
    holdBeats: 3,
    burstW: 0,
    aerobicW: 0,
    reserveS: Infinity,
    recoverS: Infinity,
    liftG: 1.5,
    thrustG: 0.17,
    wander: 0.12,
    open: 1,
    pitchRad: 0.45,
  },
  gustScaleM: 2.2,
  slopeScaleM: 1.5,
};

export const FIGURES: Record<string, Figure> = {};
