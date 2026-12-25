// Held straight at the sea stack at the surface at the burst's pace for six seconds, then let go and watched for five.
// Target: met, never inside it, in the water or in the air (2026-12-25: at this pace the stone's slope threw the
// dolphin into a leap that flew through the rock; 19's b23628e2 refuses a flight whose arc would meet stone).
//   node tools/playtest/play.mjs tidewater --policy=bay-block-stack-fast --inject --persona=keyboard
import { bayPolicy } from './bay-personas.mjs';
export default bayPolicy('bay-block-stack-fast', 'keys', 'stack', { seconds: 120, fast: true, describe: "Held straight at the sea stack at the surface at the burst's pace for six seconds, then watched for five. Target: met, never inside it, in the water or in the air." });
