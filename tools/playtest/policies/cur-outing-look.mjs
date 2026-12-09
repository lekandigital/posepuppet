// cur-outing, captured to be looked at. The same policy and the same player; on the box (where the
// page's picture has to be mirrored for a recording to show it: fly-mirror.mjs, 04's) the mirror is
// installed before the first step. On the Mac, or uncaptured, this is cur-outing exactly.
//
//   node tools/playtest/play.mjs tidewater --policy=cur-outing-look --inject --capture \
//     --flags='length=swim&events=crossing,narrows,pod-run' --date=2026-12-22 --seconds=400
import base from './cur-outing.mjs';
import { withMirror } from './fly-mirror.mjs';

export default { ...base, name: 'cur-outing-look', policy: withMirror(base.policy) };
