// Soak (GAMEPLAY_VALIDATION.md): a Regular for 30 minutes, not captured, a still every half minute.
// "No memory growth, no frame-time creep, no audio node leak."
import { score } from './_lib.mjs';
export default {
  name: 'soak', title: 'Soak',
  asks: 'A Regular plays for thirty minutes, uncaptured, a still every half minute: no memory growth, no frame-time creep, no stuck state.',
  steps: [{ id: 'half-hour', policy: 'tw-soak', persona: 'regular', seconds: 1800, stills: 30 }],
  columns: [
    { title: 'Laps', value: (run) => score(run, 'laps') },
    { title: 'Frame ms first → last fifth', value: (run, lab) => (lab && lab.frames ? `${lab.frames.firstMs} → ${lab.frames.lastMs} (${lab.frames.creepPct} %)` : null) },
    { title: 'Page memory MB', value: (run, lab) => (lab && lab.memory ? `${lab.memory.firstMB} → ${lab.memory.lastMB}` : null) },
    { title: 'Stuck', value: (run, lab) => (lab ? lab.stuck.length : null) },
    { title: 'Stills', value: (run) => (run.stills ? run.stills.taken : null) },
  ],
  checks: ({ byId }) => {
    const x = byId['half-hour'];
    if (!x.lab) return [{ ok: null, text: 'not played' }];
    return [
      { ok: !x.lab.warnings.some((w) => w.id === 'creep'), text: `no frame-time creep (${x.lab.frames ? `${x.lab.frames.creepPct} %` : 'too short to say'}; the limit is 15 %)` },
      { ok: !x.lab.warnings.some((w) => w.id === 'memory'), text: `no memory growth (${x.lab.memory ? `${x.lab.memory.firstMB} to ${x.lab.memory.lastMB} MB` : 'not read'})` },
      { ok: x.lab.stuck.length === 0, text: 'no stuck state' },
      { ok: null, text: 'audio node leak: not judged here (no sound exists until 06 lands; then its own state block is read)' },
    ];
  },
  notes: ['A soak played on the box says whether frame time CREEPS, never what the frame time is: that is the Mac\'s to measure, alone and uncaptured (--measure).'],
};
