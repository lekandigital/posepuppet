// Every place of the bay that stands still in swimmable water, nearest first, by keys. Target: each says it was arrived at.
//   node tools/playtest/play.mjs tidewater --policy=bay-places-keys --inject --persona=keyboard
import { bayPolicy } from './bay-personas.mjs';
export default bayPolicy('bay-places-keys', 'keys', 'places', { seconds: 600, describe: "Every place of the bay that stands still in swimmable water, nearest first, by keys. Target: each says it was arrived at." });
