// The climb held under the roof stone for six seconds. Target: never through or over the stone from inside.
//   node tools/playtest/play.mjs tidewater --policy=bay-block-capstone --inject --persona=keyboard
import { bayPolicy } from './bay-personas.mjs';
export default bayPolicy('bay-block-capstone', 'keys', 'capstone', { seconds: 120, describe: "The climb held under the roof stone for six seconds. Target: never through or over the stone from inside." });
