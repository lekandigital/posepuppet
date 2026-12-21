// The climb held under the drowned bridge's middle arch for six seconds. Target: never through or over the stone from inside.
//   node tools/playtest/play.mjs tidewater --policy=bay-block-crown --inject --persona=keyboard
import { bayPolicy } from './bay-personas.mjs';
export default bayPolicy('bay-block-crown', 'keys', 'crown', { seconds: 120, describe: "The climb held under the drowned bridge's middle arch for six seconds. Target: never through or over the stone from inside." });
