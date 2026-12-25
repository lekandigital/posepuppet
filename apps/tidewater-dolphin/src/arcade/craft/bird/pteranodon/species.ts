// Pteranodon: the definition the shared flight core flies, and the figures behind it. Every figure
// says where it is from and how sure it is; docs/arcade/05-bird.md is the record for a reader.
// Pure data.
//
// THE CHOICE OF SIZE AND MASS (the prompt asks for it to be said):
//   The model is a crested male, 5.43 m across as the lab packaged it. Large males reached six to
//   seven metres; Witton's (2008) large morph is 5.96 m and Palmer's (2011) notional animal 5.8 m.
//   It is drawn and flown at 6.0 m (1.105 × the file).
//   Published masses for an animal of about this span run from about 14 kg to 37 kg (Palmer gives
//   13.9 to 32 kg at 5.8 m; Witton 36.7 kg at 5.96 m; the 1970s models 15 to 17 kg at seven metres).
//   This one is Henderson's (2010) volumetric model, 18.6 kg with 2.26 m² of wing at 5.34 m, scaled
//   to 6.0 m at the same proportions: 26.4 kg and 2.85 m², a wing loading of 91 N/m². It is the
//   middle of the range, it is one author's whole animal and not a mix of two, and its wing is the
//   broad one the model in the file has (aspect ratio 12.6; Witton's narrow wing is 17.9).
//   On Witton's mass the same animal would stall near 12 m/s and sink 1.2 m/s; on the 1970s' it would
//   stall under 7 and sink 0.4. Every speed here goes with the square root of the mass chosen.
//
// What follows from it, by the standard glide relations with the drag figures Goto and others (2022)
// took from Palmer's wind tunnel: stall 9.7 m/s clean and 8.5 m/s with the wing cambered for the
// flare; least sink about 0.8 m/s; best glide about 12 to 1 near 10 m/s; a circle of 16 m radius at
// 30 degrees of bank. The published figures for the nearest case (18.6 kg, 2.26 m²: stall 8.1, least
// sink 0.90 at 10.1, best glide 11.6 at 10.9 m/s) are what test/arcade/bird/species.ts holds it to.

import type { Figure, Species } from '../core/types';

/** the model file's own wingspan, m (the lab's measure of the extended bind pose) */
export const FILE_SPAN_M = 5.43;
/** the span it is drawn and flown at, m */
export const SPAN_M = 6.0;
/** metres of world to a metre of file */
export const SCALE = SPAN_M / FILE_SPAN_M;

const HENDERSON = { massKg: 18.6, spanM: 5.34, areaM2: 2.26 };
const k = SPAN_M / HENDERSON.spanM;

export const PTERANODON: Species = {
  id: 'pteranodon',
  name: 'Pteranodon',
  latin: 'Pteranodon longiceps',
  massKg: Math.round(HENDERSON.massKg * k * k * k * 10) / 10, // 26.4
  spanM: SPAN_M,
  wingAreaM2: Math.round(HENDERSON.areaM2 * k * k * 100) / 100, // 2.85
  aero: {
    slope: 5.4, // 2π·A/(A + 2) for aspect ratio 12.6
    cl0: 0.3,
    clMax: 1.6,
    clCruise: 1.05,
    cdProfile: 0.05,
    bodyDragM2: 0.0285, // 0.01 × the wing's area
    kInduced: 1.1,
    cdPlate: 1.25,
  },
  // the wing finger swept back: a narrower, faster wing (a membrane cannot be furled away in flight)
  fold: { span: 0.6, area: 0.66, seconds: 1.2 },
  // the pteroid lowered and the membrane slackened: a deep section for flying slowly and for the flare.
  // (`self`, the share of `pitchRad` the flare raises the nose by with no nose asked, is left at the core's quarter:
  // it is part of the flared flight held by test/arcade/bird/glide.ts since 2026-12-20. With a quarter, a flare alone
  // touches at 11.3 m/s against the 11.5 a clean landing allows; with the nose held up as well, at 8.5 to 8.9. Six
  // tenths would make the flare alone 10.7 to 10.9: measured on 2026-12-25 and put to Lekan, not applied:
  // test/arcade/bird/landing.ts)
  camber: { clMax: 0.5, cdProfile: 0.07, seconds: 0.9, pitchRad: 0.1 },
  control: {
    turn: 'bank',
    bankMaxRad: 0.61, // 35 degrees: wide, slow circles
    rollRate: 0.5,
    rollLag: 0.9, // it answers late
    yawRate: 0.5,
    slipSeconds: Infinity,
    pitchUpRad: 0.09, // a full lean back is its slowest flight, just short of the stall
    pitchDownRad: 0.3,
    pitchLag: 0.7,
  },
  beat: {
    hz: 2.0,
    perGesture: 1,
    holdBeats: 1,
    burstW: 1300,
    aerobicW: 150,
    reserveS: 35,
    recoverS: 90,
    liftG: 0,
    thrustG: 0,
    wander: 0,
    open: 0.92,
    pitchRad: 0.3,
  },
  gustScaleM: 55,
  slopeScaleM: 24,
};

/** the figures behind the definition: for the species record, the log and the menu */
export const FIGURES: Record<string, Figure> = {
  span: { value: SPAN_M, unit: 'm', grade: 'measured', source: 'large males 6 to 7 m (bones); Witton 2008 large morph 5.96 m; the model file is 5.43 m, drawn at 1.105' },
  mass: { value: PTERANODON.massKg, unit: 'kg', grade: 'modelled', source: 'Henderson 2010 (18.6 kg at 5.34 m, via Goto et al. 2022) scaled to 6.0 m; the published range is about 14 to 37 kg' },
  wingArea: { value: PTERANODON.wingAreaM2, unit: 'm²', grade: 'modelled', source: 'Henderson 2010 (2.26 m² at 5.34 m, aspect ratio 12.6) scaled to 6.0 m' },
  clMax: { value: 1.6, unit: '', grade: 'modelled', source: 'Palmer 2011: wing sections reached about 2.0 in the tunnel; 1.6 for the whole wing, 2.1 with full camber' },
  cdProfile: { value: 0.05, unit: '', grade: 'measured', source: 'Palmer 2011 wind-tunnel sections, faired bone (0.077 unfaired), as used by Goto et al. 2022' },
  kInduced: { value: 1.1, unit: '', grade: 'modelled', source: 'Goto et al. 2022' },
  bodyDrag: { value: 0.01, unit: '× wing area', grade: 'modelled', source: 'Goto et al. 2022' },
  beatHz: { value: 2.0, unit: 'Hz', grade: 'reconstruction', source: 'seabird scaling (Sato et al. 2009) gives 2.0 to 2.5 Hz at this mass, and its use for pterosaurs is disputed; the model\'s own clip is 2 a second' },
  burstW: { value: 1300, unit: 'W', grade: 'invention', source: 'no published muscle power for Pteranodon; sized so that flat-out beating climbs 2 to 3 m/s in flight and can hold it up for a moment at a standstill (a launch)' },
  aerobicW: { value: 150, unit: 'W', grade: 'reconstruction', source: 'Brower 1983: sustained power "not enough for continuous level flapping"; set at three quarters of the least power level flight needs' },
  reserveS: { value: 35, unit: 's', grade: 'modelled', source: 'Witton & Habib 2010: anaerobic burst flapping of 30 to 60 s (for Quetzalcoatlus)' },
  bankMax: { value: 35, unit: '°', grade: 'invention', source: 'a limit for play; Goto et al. 2022 compute circling to 40°' },
};

/** how it behaves, each line graded (the same marking as short strings the log and the menu can show) */
export const BEHAVIOUR: { what: string; grade: Figure['grade']; why: string }[] = [
  { what: 'Soars: gains height in rising air, spends it gliding', grade: 'modelled', why: 'Palmer 2011: a slow soarer in thermals and along slopes' },
  { what: 'Sinks about 0.8 m/s at 10 m/s; glides about 12 to 1', grade: 'modelled', why: 'glide relations with Palmer\'s drag figures, Henderson\'s mass' },
  { what: 'Beats its wings only in bursts; cannot hold level by flapping', grade: 'reconstruction', why: 'Brower 1983; Witton & Habib 2010' },
  { what: 'Launches by a vault from all fours', grade: 'reconstruction', why: 'Habib 2008, from bone strength; no kinematics are published: the speed and angle of the vault here are invented' },
  { what: 'Lands slowly with deeply cambered wings, stalling onto its feet', grade: 'reconstruction', why: 'Palmer 2011; a trackway of a small pterodactyloid landing feet first (Mazin et al. 2009)' },
  { what: 'Rough air and strong wind trouble it', grade: 'modelled', why: 'Palmer 2011: "extreme vulnerability to strong winds and turbulence"; here it follows from its light wing loading' },
  { what: 'Dips to the surface for a fish', grade: 'reconstruction', why: 'fish in the gut of specimens (measured); how it took them is not known; skimming is ruled out (Humphries et al. 2007)' },
  { what: 'Can leave the water again with a push, at a cost', grade: 'modelled', why: 'water launch is modelled as feasible for a small pterosaur (Pittman et al. 2022); for an animal this size it is this game\'s decision' },
  { what: 'Does not rest afloat for long', grade: 'modelled', why: 'Hone & Henderson 2014: it floats low with the head near the water' },
  { what: 'Circles at 35° of bank at most, answers slowly', grade: 'invention', why: 'chosen for play within what its wing allows' },
  { what: 'It is silent', grade: 'invention', why: 'its voice is unknown; none is given' },
];
