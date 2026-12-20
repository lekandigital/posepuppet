// Flight, against Lekan's feedback of 2026-12-20 (09 Playtest Lab): the same checked flight in each of the
// three seaplanes (policies/lab-flight.mjs says what is checked and with what limits), captured, so that
// every figure has a matched, stamped video beside it. The red M.33 is its own step where the tree has it.
// On a tree without 18 Flight's follow-up (the per-frame trace) every step says "not in this build".
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { score } from './_lib.mjs';
const RED = fileURLToPath(new URL('../../../apps/tidewater-dolphin/public/models/arcade/m33-porco-rosso.glb', import.meta.url));
const line = (id) => (run) => { const v = score(run, id); return typeof v === 'string' ? v.split(':')[0] : '—'; };
export default {
  name: 'focus-flight', title: 'Flight: take-off framing, reversals, free look, views, landing',
  asks: 'In each seaplane: is she kept on the picture through the take-off, is the drawn turning even through pitch and bank reversals, does C look round without steering and come back without a jump, does V change the view, and is the landing one the game itself did not judge hard?',
  steps: [
    { id: 'm33', policy: 'lab-flight', capture: true },
    { id: 'm33-red', policy: 'lab-flight', capture: true, flags: 'm33Livery=porco-rosso', ...(existsSync(RED) ? {} : { skip: 'the red M.33 (models/arcade/m33-porco-rosso.glb, branch asset/m33-porco-rosso) is not in this tree' }),
      expect: (run) => ({ ok: (run.loaded ? run.loaded.arcadeModels : []).some((u) => u.endsWith('/m33-porco-rosso.glb')), text: `the red livery's own file was loaded: ${(run.loaded ? run.loaded.arcadeModels : []).filter((u) => u.includes('m33')).join(', ') || 'no M.33 file at all'}` }) },
    { id: 's6b', policy: 'lab-flight-s6b', capture: true },
    { id: 'mc72', policy: 'lab-flight-mc72', capture: true },
  ],
  columns: ['model', 'profile', 'takeoff', 'pitch', 'bank', 'look', 'views', 'landing'].map((id) => ({ title: id, value: line(id) })).concat([{ title: 'Frame times ms', value: (run) => score(run, 'frame times (ms)') }]),
  notes: ['"yes" and "NO" in a column are the lab\'s checks (their limits are in policies/lab-flight.mjs; where the specification has none they are the lab\'s proposals). The shadow is not judged by any of them: look at each step\'s video.', 'Frame times taken on the box are the box\'s. A captured run\'s are slower still.'],
};
