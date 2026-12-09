// Week (GAMEPLAY_VALIDATION.md): seven simulated days with a set clock.
// "Tide kept; lighthouse lit at 75; chapter opens after a kept week; an absorbed week; welcome back after six days."
import { score } from './_lib.mjs';
export default {
  name: 'week', title: 'Week',
  asks: 'Seven simulated days and more with a set clock: the tide is kept, the lighthouse is lit at 75 active minutes, a chapter opens after a kept week, a missed week is absorbed, and a player six days away is welcomed back.',
  steps: [{ id: 'fortnight', policy: 'cur-week', seconds: 2700, says: '02\'s week' }],
  columns: [
    { title: 'Outings', value: (run, lab) => (lab ? lab.outings.length : null) },
    { title: 'Tide kept', value: (run) => (run.player && run.player.bus ? (run.player.bus.byType['tide:kept'] ?? 0) : null) },
    { title: 'Lighthouse', value: (run) => (run.player && run.player.bus ? (run.player.bus.byType['tide:lighthouse'] ?? 0) : null) },
    { title: 'Chapter opened', value: (run) => (run.player && run.player.bus ? (run.player.bus.byType['chapter:open'] ?? 0) : null) },
    { title: 'Welcome back', value: (run) => (run.player && run.player.bus ? (run.player.bus.byType['welcome:back'] ?? 0) : null) },
  ],
  checks: ({ byId }) => {
    const x = byId.fortnight;
    if (!x.run) return [{ ok: null, text: 'not played: the week needs 02 The Current (its policy cur-week and its progress)' }];
    const by = (x.run.player && x.run.player.bus && x.run.player.bus.byType) || {};
    return [
      { ok: x.passed === true, text: `02's own verdict: ${x.verdict}` },
      { ok: (by['tide:kept'] ?? 0) >= 1, text: `the tide was kept (the bus said so ${by['tide:kept'] ?? 0} times)` },
      { ok: (by['chapter:open'] ?? 0) >= 1, text: `a chapter opened (${by['chapter:open'] ?? 0})` },
      { ok: (by['welcome:back'] ?? 0) >= 1, text: `a player away for days was welcomed back (${by['welcome:back'] ?? 0})` },
    ];
  },
  notes: ['The lighthouse at 75 active minutes is not reached by six dips: 02\'s unit tests hold it (test/arcade/current); this scenario reports whether the bus said it.'],
};
