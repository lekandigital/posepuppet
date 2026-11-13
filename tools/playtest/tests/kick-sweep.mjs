// Sweep: torso-wave (dolphin kick) rate × depth → kicks counted by the real body-input core.
import { synthesize } from '../lib/synth.mjs';
import { loadOffline } from '../lib/bundle.mjs';
const { landmarksToSignals } = await loadOffline();
const hzs = [0.5, 0.7, 0.9, 1.0, 1.2, 1.4, 1.6, 2.0];
const amps = [0.08, 0.12, 0.18, 0.25, 0.35];
console.log('kicks counted in 10 s (expected = hz*10) | rows: crunch depth, cols: kick Hz');
console.log('depth'.padEnd(7) + hzs.map((h) => String(h).padStart(7)).join(''));
for (const amp of amps) {
  let row = String(amp).padEnd(7);
  for (const hz of hzs) {
    const tape = synthesize({ name: 'k', segments: [{ label: 'stand', dur: 3 }, { label: 'kick', dur: 10, kick: { hz, amp, pitchDeg: 4 } }] });
    const { signals } = landmarksToSignals(tape.frames, {});
    const start = tape.truth.findIndex((t) => t.seg === 1);
    const n = signals.at(-1).swim.count - signals[start].swim.count;
    row += `${n}/${Math.round(hz * 10)}`.padStart(7);
  }
  console.log(row);
}
