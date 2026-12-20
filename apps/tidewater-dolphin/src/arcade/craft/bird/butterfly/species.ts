// The butterfly: the definition the shared flight core flies, and the figures behind it. The model
// is the monarch (Danaus plexippus) Lekan selected; the figures are a monarch's. Another butterfly
// is another definition like this one and another entry in butterfly/models.ts. Pure data.
//
// What follows from the figures, by the same glide relations the pterosaur uses: with the wings
// held open it glides at about 2.7 m/s, sinking about 0.75 m/s (3.5 to 1: Gibo and Pallett measured
// 3.5 to 4 to 1 at 2.6 m/s); held broadside it parachutes at about 1.6 m/s. Under way it is its
// beats that carry it: 9.8 a second (Kang and others, 2018), each lifting and then pushing, so that
// the body rises and falls about five millimetres a beat as theirs did.

import type { Figure, Species } from '../core/types';

export const MONARCH: Species = {
  id: 'butterfly',
  name: 'Monarch butterfly',
  latin: 'Danaus plexippus',
  massKg: 0.00057,
  spanM: 0.099,
  wingAreaM2: 0.0031,
  aero: {
    slope: 3.3, // 2π·A/(A + 2) for aspect ratio 3.2, less for a thin plate at this size
    cl0: 0.05,
    clMax: 1.2,
    clCruise: 0.42,
    cdProfile: 0.085,
    bodyDragM2: 0.00006,
    kInduced: 1.0,
    cdPlate: 1.25,
  },
  // wings closed over the back: almost nothing left to fly on
  fold: { span: 0.12, area: 0.06, seconds: 0.18 },
  camber: { clMax: 0, cdProfile: 0, seconds: 0.2, pitchRad: 0 },
  control: {
    turn: 'yaw',
    bankMaxRad: 0.35,
    rollRate: 6,
    rollLag: 0.08,
    yawRate: 3.2, // about 185 degrees a second
    slipSeconds: 0.16,
    pitchUpRad: 0.4,
    pitchDownRad: 0.5,
    pitchLag: 0.08,
  },
  beat: {
    hz: 9.8,
    perGesture: 5, // one lift of the arms is half a second of wingbeats
    holdBeats: 3,
    burstW: 0,
    aerobicW: 0,
    reserveS: Infinity,
    recoverS: Infinity,
    liftG: 1.2,
    thrustG: 0.75,
    wander: 0.1,
    open: 1,
    pitchRad: 0.3,
  },
  gustScaleM: 2.2,
  slopeScaleM: 1.5,
};

export const FIGURES: Record<string, Figure> = {
  mass: { value: 0.57, unit: 'g', grade: 'measured', source: 'Gibo & Pallett 1979: 566 ± 81 mg, 18 migrants' },
  span: { value: 9.9, unit: 'cm', grade: 'measured', source: 'COSEWIC 2016: 9.3 to 10.5 cm; the model is fitted to 9.9' },
  wingArea: { value: 31, unit: 'cm²', grade: 'measured', source: 'from Gibo & Pallett\'s wing loading, 0.018 g/cm²' },
  beatHz: { value: 9.8, unit: 'Hz', grade: 'measured', source: 'Kang et al. 2018: 75 climbing flights of 9 monarchs, "fairly constant"' },
  bob: { value: 4.9, unit: 'mm a beat', grade: 'measured', source: 'Kang et al. 2018; here it follows from the beat\'s own lift (test: species.ts)' },
  glideRatio: { value: 3.5, unit: 'to 1', grade: 'measured', source: 'Gibo & Pallett 1979: 3.5 to 4 to 1 on dried specimens at 2.6 m/s' },
  glideSpeed: { value: 2.7, unit: 'm/s', grade: 'measured', source: 'Gibo & Pallett: 2.6 m/s measured, 3.0 assumed for the living animal' },
  cruise: { value: 4.5, unit: 'm/s', grade: 'measured', source: 'Urquhart 1960 (18 km/h, paced by car); Knight et al. 2019 (about 4.1 m/s airspeed)' },
  turn: { value: 185, unit: '°/s', grade: 'measured', source: 'Jantzen & Eisner 2008, on Pieris rapae: taken as the order of size for a butterfly' },
  liftG: { value: 1.2, unit: 'weights', grade: 'invention', source: 'the beat\'s own lift, set so that a fresh, warm monarch climbs about 1 m/s and bobs 5 mm a beat' },
  thrustG: { value: 0.75, unit: 'weights', grade: 'modelled', source: 'the drag of this wing at 4 to 5 m/s is about 0.6 of its weight, and part of the push goes into holding the nose up; at take-off the measured thrust is a ninth of the lift (Johansson & Henningsson 2021, on a fritillary)' },
  warmFly: { value: 30, unit: '°C', grade: 'measured', source: 'flies well with the thorax in the upper 20s and 30s (Kammer 1970; Masters et al. 1988: bare flight from 12.7 to 16 °C)' },
};

export const BEHAVIOUR: { what: string; grade: Figure['grade']; why: string }[] = [
  { what: 'Beats its wings 9.8 times a second whatever the player\'s arms do', grade: 'measured', why: 'Kang et al. 2018' },
  { what: 'Rises and falls with every beat; flies in bursts with glides between', grade: 'measured', why: 'Kang et al. 2018 (the bob); monarchs glide and soar (Gibo & Pallett 1979)' },
  { what: 'Changes heading quickly, banks little', grade: 'measured', why: 'Jantzen & Eisner 2008; Lund group on banked turns' },
  { what: 'Wanders: every beat throws the path about', grade: 'reconstruction', why: 'erratic flight is measured; its size here is chosen' },
  { what: 'A breeze carries it; it keeps low and in the lee of plants', grade: 'measured', why: 'Gibo & Pallett: in headwinds, flapping within a metre of the ground or grounded' },
  { what: 'Among plants the breeze is slack: about a third of the open wind at their tops, less below', grade: 'modelled', why: 'the lifted wind profile over vegetation (displacement 0.7 of its height, roughness 0.1 of it), joined to the open profile thirty metres up, and the exponential profile inside it (Cionco 1965); the bay\'s plants are not a measured canopy' },
  { what: 'Rides rising air', grade: 'measured', why: 'Gibo & Pallett; Gibo 1981: soaring to 300 m and more' },
  { what: 'Flies better warm: basks with wings open, cools in shade', grade: 'measured', why: 'Masters et al. 1988; Kammer 1970. How much it matters by the hour is this game\'s: in the tropics by day, little' },
  { what: 'Lands feet first on flowers and on the ground; rests with wings closed', grade: 'measured', why: 'ordinary behaviour; the time on a flower is not from a measured source' },
  { what: 'Cannot settle on water: it touches and lifts away', grade: 'invention', why: 'a gentle rule for play' },
  { what: 'It makes no sound', grade: 'measured', why: 'inaudible at any ordinary distance' },
];
