// The first exploration route with its open legs at the burst's pace, by keys. Target as bay-route-keys.
//   node tools/playtest/play.mjs tidewater --policy=bay-route-fast-keys --inject --persona=keyboard
import { bayPolicy } from './bay-personas.mjs';
export default bayPolicy('bay-route-fast-keys', 'keys', 'fast', { seconds: 240, fast: true, describe: "The first exploration route with its open legs at the burst's pace, by keys. Target as bay-route-keys." });
