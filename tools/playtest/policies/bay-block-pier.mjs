// Held straight at a pier of the drowned bridge for six seconds. Target: met, never inside it.
//   node tools/playtest/play.mjs tidewater --policy=bay-block-pier --inject --persona=keyboard
import { bayPolicy } from './bay-personas.mjs';
export default bayPolicy('bay-block-pier', 'keys', 'pier', { seconds: 120, describe: "Held straight at a pier of the drowned bridge for six seconds. Target: met, never inside it." });
