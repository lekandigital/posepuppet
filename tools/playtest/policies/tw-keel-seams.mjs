// The seams prompt 00 Keel added, seen from a playtest: a policy sets the game's date and limits
// the fleet through its own `flags`, asks for extra blocks of state by name through `state`, and
// reads the game's event bus and what the interface was told, all without anyone editing the
// harness adapter. The player takes the standing start and swims for a few seconds.
export default {
  name: 'tw-keel-seams',
  describe: 'Checks the kernel seams from outside: the date is set by the policy, the fleet is limited by a flag, extra state blocks arrive by name, bus events and interface slots can be read.',
  seconds: 40,
  flags: 'date=2026-12-25&crafts=scull',
  state: ['clock', 'flags', 'fleet', 'bus', 'hud', 'markers'],
  policy: function (s, t, mem) {
    const A = s.arcade;
    if (!A) return { tag: 'no arcade layer', done: true };
    if (mem.seen === undefined) { mem.seen = {}; mem.types = {}; }
    for (const e of A.bus || []) mem.types[e.type] = (mem.types[e.type] || 0) + 1;
    if (s.body && s.body.source !== 'none' && !s.body.calibrated) return { tag: 'standing start' };
    if (mem.t0 === undefined) mem.t0 = t;
    mem.seen = {
      date: A.clock && A.clock.date, week: A.clock && A.clock.week, clockSet: A.clock && A.clock.set, seed: A.clock && A.clock.seed,
      flags: A.flags, fleet: A.fleet, bar: A.hud && A.hud.bar && A.hud.bar.label, actions: A.hud && Object.keys(A.hud.actions || {}).sort().join(','),
      busTypes: Object.keys(mem.types).sort().join(','), markers: (A.markers || []).length,
    };
    if (t - mem.t0 > 8) return { tag: 'done', done: true, note: `date ${mem.seen.date}, fleet ${mem.seen.fleet}, bus saw ${mem.seen.busTypes || 'nothing'}` };
    return { tag: 'swimming', pose: { leanX: 3 }, kick: { hz: 1.2, amp: 0.25 } };
  },
  score({ mem }) {
    const v = mem.seen || {};
    const checks = {
      'the game\'s date is the one the policy set': v.date === '2026-12-25' && v.week === '2026-W52' && v.clockSet === true,
      'the fleet is limited by the policy\'s flag': Array.isArray(v.fleet) && v.fleet.join() === 'scull',
      'the flags in force are reported': !!v.flags && v.flags.date === '2026-12-25' && v.flags.crafts === 'scull' && 'noSave' in v.flags,
      'the bus was read (the standing start published body:calibrated)': (v.busTypes || '').includes('body:calibrated'),
      'the interface slots were read (the bar and its buttons)': v.bar === 'Dolphin' && v.actions === 'breach,finish,places',
    };
    const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
    return { ...Object.fromEntries(Object.entries(checks).map(([k, ok]) => [k, ok ? 'yes' : 'NO'])), seen: v, verdict: failed.length ? `FAIL: ${failed.join('; ')}` : 'PASS: every seam read from outside' };
  },
};
