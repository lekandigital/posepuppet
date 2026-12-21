// Held at one of the roof's columns on the slant for six seconds. Target: met, never inside it, not held there for good.
//   node tools/playtest/play.mjs tidewater --policy=bay-block-post --inject --persona=keyboard
import { bayPolicy } from './bay-personas.mjs';
export default bayPolicy('bay-block-post', 'keys', 'post', { seconds: 120, describe: "Held at one of the roof's columns on the slant for six seconds. Target: met, never inside it, not held there for good." });
