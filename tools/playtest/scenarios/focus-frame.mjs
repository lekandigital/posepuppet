// The default interface, reached and used through its real frame (09 Playtest Lab, 2026-12-24): the thirteen parts of
// policies/lab-frame.mjs (real presses and real keys, judged from the game's own state), and the controls that show
// each gate CAN fail: the same parts asked of an interface that is not the default one.
//
//   today, keys, glass, sound, release, lock, roster, providers, expire, interrupt, denied, returning, slow
//                     see policies/lab-frame.mjs
//   control-port      `today` with ?ui=port (the hand port of 2026-12-22, asked for by address): it must FAIL, because
//                     an interface that has to be asked for is not the default. A control: never a pass of anything
//   control-legacy    the same with ?ui=legacy
//
// A part whose check could not be made on the machine it ran on is `inconclusive`, never a pass (the pointer's lock
// in a browser that grants none; the picture of the glass where the bay is black).
// On an owner's own branch this is a rehearsal; acceptance is scenarios/acceptance.mjs on the integration build.
const frame = (part, { flags, world, more = [] } = {}, extra = {}) => ({ id: `frame-${part}`, script: 'policies/lab-frame.mjs', says: 'real presses and keys in the frame',
  args: ({ dir, url }) => [part, dir, url, ...(flags ? [`--flags=${flags}`] : []), ...(world ? [`--expect-world=${world}`] : []), ...more], ...extra });
export default {
  name: 'focus-frame', title: 'The default interface through its real frame: Today, keys, the four glass styles, the sound controls, the pointer, the roster, the providers',
  asks: 'Does the game open on Astra\'s own interface by itself; is an outing launched, paused, resumed and finished by the frame\'s own controls; does no key pressed in a menu reach the game; do all four glass styles really draw and the chosen one survive a reload; do the Sound control, M and Pause do to the real mixer what they say; is the pointer taken and given back in flight; are the Pteranodon and the butterfly both in the roster; and is every system Astra reads really in the build?',
  steps: ({ flags, world, where }) => { const o = { flags, world }; return [
    frame('today', o), frame('keys', o), frame('glass', o), frame('sound', o), frame('release', o), frame('lock', { ...o, more: where === 'mac' ? [] : ['--headed'] }), frame('roster', o), frame('providers', o),
    frame('expire', o), frame('interrupt', { ...o, more: where === 'mac' ? [] : ['--headed'] }), frame('denied', o), frame('returning', o), frame('slow', o),
    { ...frame('today', { flags: [flags, 'ui=port'].filter(Boolean).join('&'), world }), id: 'control-port', control: { expect: 'fail', says: 'the hand port asked for by address (?ui=port): never the default interface' } },
    { ...frame('today', { flags: [flags, 'ui=legacy'].filter(Boolean).join('&'), world }), id: 'control-legacy', control: { expect: 'fail', says: 'the earliest interface asked for by address (?ui=legacy): never the default interface' } },
  ]; },
  columns: [
    { title: 'World built', value: (run) => (run && run.world ? `${run.world.id ?? 'could not be told'}${run.world.terrainSize ? ` (${run.world.terrainSize} m)` : ''}` : null) },
    { title: 'Route', value: (run) => (run && run.route ? String(run.route).slice(0, 90) : null) },
    { title: 'Interface that came up', value: (run) => (run && run.interface ? `${run.interface.mode}${run.interface.frame ? ' (frame)' : ''}` : null) },
    { title: 'Checks (yes / no / could not)', value: (run) => (run && Array.isArray(run.checks) ? `${run.checks.filter((c) => c.judged && c.ok === true).length} / ${run.checks.filter((c) => c.judged && c.ok === false).length} / ${run.checks.filter((c) => c.judged && c.ok === null).length}` : null) },
  ],
  notes: ['Every press here is a real pointer press and every key a real key; what is judged is read from the game. How the glass looks and how anything sounds is for a person: the stills are in each step\'s folder.',
    'Narration is saved Off for the sound part, and must stay silent there. Which recordings the narrator\'s lines are is not checked by the lab (docs/arcade/09-lab.md, section 10).'],
};
