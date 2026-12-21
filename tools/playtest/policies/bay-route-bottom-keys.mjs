// The first exploration route held a metre and a half over the bed, by keys. Target as bay-route-keys, and never in the sand.
//   node tools/playtest/play.mjs tidewater --policy=bay-route-bottom-keys --inject --persona=keyboard
import { bayPolicy } from './bay-personas.mjs';
export default bayPolicy('bay-route-bottom-keys', 'keys', 'bottom', { seconds: 240, describe: "The first exploration route held a metre and a half over the bed, by keys. Target as bay-route-keys, and never in the sand." });
