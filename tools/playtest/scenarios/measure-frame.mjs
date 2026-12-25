// Start time, frame pacing, input latency and memory of the default game with its interface up, at the density of
// the screen it is played on (09 Playtest Lab, 2026-12-25; G053, H09). policies/lab-perf.mjs says what each figure is.
//
//   node tools/playtest/scenario.mjs measure-frame --out=<new folder> [--flags=world=legacy] [--world=legacy]
//       on the Mac, with the candidate served there (TIDEWATER_URL) and nothing else playing: each step takes the
//       measurement lock. Give each world its own folder.
//
//   retina     two device pixels to a CSS pixel (the Mac's own screen), 1440 × 900
//   one        one device pixel, 1440 × 900 (a quarter of the pixels: a representative lower setting)
//   small      one device pixel, 1280 × 720 (the size the playtests run at)
// On any other machine every step says so and measures nothing: a frame rate taken on the box is never the game's.
// Nothing here is judged against a limit. What is fast enough is 10 First Light's and Lekan's to say; the table sets
// the figures side by side.
const perf = (id, dpr, viewport, { flags, where }) => ({ id, script: 'policies/lab-perf.mjs', says: 'the machine alone, uncaptured',
  args: ({ dir, url }) => [dir, url, `--dpr=${dpr}`, `--viewport=${viewport}`, ...(flags ? [`--flags=${flags}`] : [])],
  ...(where === 'mac' ? {} : { skip: `this is ${where}: performance is measured on the Mac only, alone (to try the tool elsewhere: policies/lab-perf.mjs … --trial)` }) });
const sp = (run, name, key) => (run && run.spans && run.spans[name] ? run.spans[name][key] : null);
export default {
  name: 'measure-frame', title: 'Measure the default game with its interface up (the Mac, alone, uncaptured)',
  asks: 'How long does the game take to start cold and warm; how evenly are frames paced with Astra\'s interface up, through menu changes and remounts, and with no interface at all; how soon is a key counted; and how much memory does it hold: at the Mac\'s own density and at two lower settings?',
  steps: (o) => [perf('retina', 2, '1440x900', o), perf('one', 1, '1440x900', o), perf('small', 1, '1280x720', o)],
  columns: [
    { title: 'World', value: (run) => (run && run.world ? run.world.id : null) },
    { title: 'Cold / warm start s', value: (run) => (run && run.starts && run.starts.cold ? `${run.starts.cold.readyS} / ${run.starts.warm ? run.starts.warm.readyS : '?'}` : null) },
    { title: 'Play fps · p50 / p95 / p99 / longest ms', value: (run) => (sp(run, 'play', 'fps') ? `${sp(run, 'play', 'fps')} · ${sp(run, 'play', 'p50ms')} / ${sp(run, 'play', 'p95ms')} / ${sp(run, 'play', 'p99ms')} / ${sp(run, 'play', 'maxMs')}` : null) },
    { title: 'Play missed / frames', value: (run) => (sp(run, 'play', 'frames') ? `${sp(run, 'play', 'missed')} / ${sp(run, 'play', 'frames')}` : null) },
    { title: 'Menus p95 / longest ms', value: (run) => (sp(run, 'menus', 'frames') ? `${sp(run, 'menus', 'p95ms')} / ${sp(run, 'menus', 'maxMs')}` : null) },
    { title: 'Remounts ms each · longest frame', value: (run) => (run && run.remounts ? `${run.remounts.eachMs.join(', ')} · ${sp(run, 'remount', 'maxMs')}` : null) },
    { title: 'No interface fps · p95 ms', value: (run) => (sp(run, 'baseline', 'fps') ? `${sp(run, 'baseline', 'fps')} · ${sp(run, 'baseline', 'p95ms')}` : null) },
    { title: 'Key counted ms (median / most)', value: (run) => (run && run.inputLatency && run.inputLatency.play ? `${run.inputLatency.play.medianMs} / ${run.inputLatency.play.maxMs}` : null) },
    { title: 'Heap MB (play / after remounts)', value: (run) => (sp(run, 'play', 'heapMB') ? `${sp(run, 'play', 'heapMB')} / ${run.remounts ? run.remounts.heapAfterMB : '?'}` : null) },
    { title: 'Machine at the start', value: (run) => (run && run.machineAtStart ? `load ${run.machineAtStart.load[0]}, ${run.machineAtStart.freeMemGiB} GiB free` : null) },
  ],
  checks: ({ runs }) => { const got = runs.filter((x) => x.run); return [{ ok: !got.length ? null : got.every((x) => x.run.ok === true), text: got.length ? `every step was a measurement taken on the Mac with the machine quiet (${got.filter((x) => x.run.ok === true).length} of ${got.length})` : 'not measured here: the Mac, alone, with the candidate served on it' }]; },
  notes: ['Perceived smoothness on a real Retina screen is a person\'s to say; these are the figures to set beside it.', 'Speaker and display latency are not in the input figure: it ends at the frame the game counted the key in.'],
};
