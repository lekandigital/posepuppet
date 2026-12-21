// The first exploration route the other way round, by keys. Target as bay-route-keys.
//   node tools/playtest/play.mjs tidewater --policy=bay-route-reverse-keys --inject --persona=keyboard
import { bayPolicy } from './bay-personas.mjs';
export default bayPolicy('bay-route-reverse-keys', 'keys', 'reverse', { seconds: 240, describe: "The first exploration route the other way round, by keys. Target as bay-route-keys." });
