// For a film of the lens at the waterline (W03): along the surface over the bright shallows below the lighthouse, the
// sea crossing the chase camera; down to five metres; a climb at the burst and a leap; the water again.
//   node tools/playtest/play.mjs tidewater --policy=bay-waterline-keys --inject --persona=keyboard --capture
import { bayPolicy } from './bay-personas.mjs';
export default bayPolicy('bay-waterline-keys', 'keys', 'waterline', { seconds: 150, describe: 'Along the surface over the bright shallows, a dive to five metres, a climb at the burst and a leap, the water again: for a film of the lens at the waterline.' });
