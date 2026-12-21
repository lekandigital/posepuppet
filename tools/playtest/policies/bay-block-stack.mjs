// Held straight at the sea stack at the surface for six seconds. Target: met, never inside it.
//   node tools/playtest/play.mjs tidewater --policy=bay-block-stack --inject --persona=keyboard
import { bayPolicy } from './bay-personas.mjs';
export default bayPolicy('bay-block-stack', 'keys', 'stack', { seconds: 120, describe: "Held straight at the sea stack at the surface for six seconds. Target: met, never inside it." });
