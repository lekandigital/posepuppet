// Every finishing place the bay offers, by keys. Target: each reached.
//   node tools/playtest/play.mjs tidewater --policy=bay-finishes-keys --inject --persona=keyboard
import { bayPolicy } from './bay-personas.mjs';
export default bayPolicy('bay-finishes-keys', 'keys', 'finishes', { seconds: 600, describe: "Every finishing place the bay offers, by keys. Target: each reached." });
