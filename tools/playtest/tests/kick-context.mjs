import { synthesize } from '../lib/synth.mjs';
import { loadOffline } from '../lib/bundle.mjs';
const { landmarksToSignals } = await loadOffline();
const K = { kick: { hz: 1.5 } };
const cases = {
  'stand → kick1.5': [{ label: 's', dur: 3 }, { label: 'K', dur: 6, ...K }],
  'kick1.0 8s → stand 5 → kick1.5': [{ label: 's', dur: 3 }, { label: 'a', dur: 8, kick: { hz: 1 } }, { label: 's', dur: 5 }, { label: 'K', dur: 6, ...K }],
  'handsFwd 3 → stand 5 → kick1.5': [{ label: 's', dur: 3 }, { label: 'h', dur: 3, pose: { handsFwd: 1 } }, { label: 's', dur: 5 }, { label: 'K', dur: 6, ...K }],
  'leanY-8 kick 5 → handsFwd → stand → kick1.5': [{ label: 's', dur: 3 }, { label: 'a', dur: 5, kick: { hz: 1 }, pose: { leanY: -8 } }, { label: 'h', dur: 3, pose: { handsFwd: 1 } }, { label: 's', dur: 5 }, { label: 'K', dur: 6, ...K }],
  'stand → kick1.0 → kick1.5 (no gap)': [{ label: 's', dur: 3 }, { label: 'a', dur: 6, kick: { hz: 1 } }, { label: 'K', dur: 6, ...K }],
  'stand 5 → kick1.5 → kick 1.0': [{ label: 's', dur: 5 }, { label: 'K', dur: 6, ...K }, { label: 'a', dur: 6, kick: { hz: 1 } }],
};
for (const [name, segments] of Object.entries(cases)) {
  const tape = synthesize({ name, segments });
  const { signals } = landmarksToSignals(tape.frames, {});
  const iK = tape.segments.find((s) => s.label === 'K').index;
  const idx = tape.truth.map((t, i) => (t.seg === iK ? i : -1)).filter((i) => i >= 0);
  const n = signals[idx.at(-1)].swim.count - signals[idx[0]].swim.count;
  console.log(name.padEnd(46), 'kicks in the 1.5 Hz segment:', n, '/ 9   rate', signals[idx.at(-1)].swim.rate);
}
