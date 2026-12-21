// Every place of the bay that stands still in swimmable water, nearest first, by lean. Target: each says it was arrived at.
//   node tools/playtest/play.mjs tidewater --policy=bay-places-lean --inject
import { bayPolicy } from './bay-personas.mjs';
export default bayPolicy('bay-places-lean', 'lean', 'places', { seconds: 600, describe: "Every place of the bay that stands still in swimmable water, nearest first, by lean. Target: each says it was arrived at." });
