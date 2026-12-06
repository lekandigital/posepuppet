// fly-lap — the pylon course by body: a whole sortie (fly-sortie.mjs) with two laps of the island
// in the middle. The first lap is flown wide, turning after each pylon; the second begins each
// turn a radius early and rounds the pylons as closely as that arc allows, beside the ghost of the
// first. What is checked: both laps clean, the second faster, the ghost shown. (04 Seaplanes)
//
//   FLY_PLANE=m33|s6b|mc72 TIDEWATER_URL=http://127.0.0.1:5304 node tools/playtest/play.mjs tidewater --policy=fly-lap --inject
import sortie from './fly-sortie.mjs';
const laps = Number(process.env.FLY_LAPS ?? 2) || 2;
export default {
  ...sortie,
  name: sortie.name.replace('fly-sortie', 'fly-lap'),
  describe: sortie.describe.replace('board, start,', `board, start, take off, fly ${laps} laps of the pylon course round the island,`),
  seconds: 900,
  goal: { ...sortie.goal, laps },
};
