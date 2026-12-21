// The flying animals, against Lekan's feedback of 2026-12-20 and his list of 2026-12-21 (09 Playtest Lab).
// The flights are 05 Bird's own: its filmed, frame-by-frame route (bird-route.mjs: the monarch off the
// lighthouse's rail, a missed approach on purpose, a landing, off again, home, R, V and C; by keys and by
// Mouse Aim; and the Pteranodon's glide left alone) and its policies by body. What the lab adds:
//   - the build is checked before anything is flown (05's scripts do not check it themselves);
//   - each script's result is read a second time from the bus it recorded, not from its verdict alone;
//   - each route by body is REQUIRED to show, from the game's own bus and state: it left the lighthouse,
//     it landed (where it should), it took off AGAIN after landing, it was really steered by the body for
//     nine tenths of its time in the air, it never sank off its perch at rest, no outing started, and
//     no passage clock was put on the player (lib/facts.mjs has each).
// Second version, 2026-12-21: the first had no relaunch, no check of who was steering, none of the
// passage clock, and listed the free flights on a tree where they prove little (05 alone has no
// chapters: the free flights belong on a tree merged with 02; `box.sh trial` makes one).
// The keyboard route on the final game is 05's own run `w-route-keys` (27 of 27 on `c747edc`, the last
// change to the game's code): reused, not flown again; play `route-keys` to have the lab's own.
// On a tree without 05's work every step says "not in this tree".
const has = (ev, type, f = () => true) => ev.some((e) => e.type === type && f(e.d ?? e));
const bus = (io) => { const j = io.read('events.json'); return Array.isArray(j) ? j : (j && j.events) || []; };
// (the glide is given a fixed game date, so that two builds are started under the same day's seed: 2026-12-21)
const route = (plan) => ({ script: 'policies/bird-route.mjs', args: ({ dir, url }) => [plan, dir, url, '--film', ...(plan === 'glide' ? ['--flags=date=2026-12-21'] : [])] });
const second = (run, lab, io) => {
  const ev = bus(io), lands = ev.filter((e) => e.type === 'bird:land'), offs = ev.filter((e) => e.type === 'bird:takeoff');
  const firstLand = lands.length ? ev.indexOf(lands[0]) : -1, again = firstLand >= 0 && offs.some((e) => ev.indexOf(e) > firstLand);
  const named = (re) => (run.checks || []).filter((c) => re.test(c.name)), say = (re) => { const c = named(re); return c.length ? `${c.filter((x) => x.ok).length} of ${c.length}` : 'no such check'; };
  const ok = has(ev, 'bird:takeoff', (e) => e.from === 'lighthouse') && has(ev, 'bird:land', (e) => e.on === 'flower') && again && !has(ev, 'outing:start') && !has(ev, 'event:accept') && !has(ev, 'passage:start') && named(/^V|V:|V again/).every((c) => c.ok) && named(/^C |C held|C let go/).every((c) => c.ok);
  return { ok, text: `from the bus the script recorded (${ev.length} events): left the lighthouse ${has(ev, 'bird:takeoff', (e) => e.from === 'lighthouse') ? 'yes' : 'NO'}; settled on a flower ${has(ev, 'bird:land', (e) => e.on === 'flower') ? 'yes' : 'NO'}; ${lands.length} landings, ${offs.length} takeoffs, off again after landing ${again ? 'yes' : 'NO'}; an outing, an event or a passage clock started ${has(ev, 'outing:start') || has(ev, 'event:accept') || has(ev, 'passage:start') ? 'YES' : 'no'}; the script's own checks of V: ${say(/^V|V:|V again/)}, of C: ${say(/^C |C held|C let go/)}` };
};
const body = ['bird-took-off:lighthouse', 'bird-landed:flower', 'bird-relaunched', 'bird-flown-by:body', 'bird-rest-held', 'no-outing-aloft', 'no-passage-clock'];
const B = (run) => (run && run.facts ? run.facts.bird : null);
export default {
  name: 'focus-animals', title: 'Flying animals: off the lighthouse, landing, off again, home; Mouse Aim, a standing body, a seated body; the glide; nothing asked',
  asks: 'Does the monarch leave the lighthouse, land where it is flown, take off again and come home, by Mouse Aim, by a standing body and by a seated one; is the animal really flown by the input the run names; does the Pteranodon fly by body and glide untouched; and is the player asked for nothing (no outing, no passage clock)?',
  steps: [
    { id: 'route-mouse', ...route('monarch-mouse'), says: 'Mouse Aim', expect: second },
    { id: 'route-body', policy: 'bird-route-body', requires: body, says: 'a standing body' },
    { id: 'route-seated', policy: 'bird-route-body-seated', requires: body, says: 'a seated body' },
    { id: 'pteranodon-body', policy: 'bird-fly', requires: ['bird-took-off', 'bird-landed', 'bird-flown-by:body', 'no-outing-aloft', 'no-passage-clock'], says: 'a standing body' },
    { id: 'pteranodon-seated', policy: 'bird-seated', requires: ['bird-took-off', 'bird-landed', 'bird-flown-by:body', 'no-outing-aloft', 'no-passage-clock'], says: 'a seated body' },
    { id: 'glide', ...route('glide'), says: 'nobody: left alone',
      expect: (run, lab, io) => { const ev = bus(io); const c = (run.checks || []).find((x) => /steady part/.test(x.name)); return { ok: !has(ev, 'bird:beat') && !!c && c.ok, text: `no wingbeat on the bus: ${has(ev, 'bird:beat') ? 'NO (it beat)' : 'yes'}; the steady glide, by the script's own measure: ${c ? JSON.stringify(c.detail) : 'not measured'}` }; } },
    { id: 'free-pteranodon', policy: 'bird-free-pteranodon', requires: ['bird-took-off', 'no-outing-aloft', 'no-passage-clock'], says: 'a standing body, no aim (belongs on a tree merged with 02)' },
    { id: 'free-butterfly', policy: 'bird-free-butterfly', requires: ['bird-took-off', 'no-outing-aloft', 'no-passage-clock'], says: 'a standing body, no aim (belongs on a tree merged with 02)' },
    { id: 'route-keys', ...route('monarch'), says: 'keys', expect: second },
  ],
  columns: [{ title: 'Landings', value: (run) => (B(run) ? B(run).lands.map((l) => l.on).join(', ') : (run.checks ? `${run.checks.filter((c) => c.ok).length} of ${run.checks.length} of its own checks` : null)) },
    { title: 'Took off from (again after landing)', value: (run) => (B(run) ? `${B(run).takeoffs.map((t) => t.from ?? '?').join(', ')} (${B(run).relaunches})` : null) },
    { title: 'Steered by, % of its time in the air', value: (run) => (B(run)?.flown ? Object.entries(B(run).flown.by).map(([k, v]) => `${k} ${v}`).join(', ') : null) },
    { title: 'Drops with the wings in: s in all / longest', value: (run) => (B(run)?.flown ? `${B(run).flown.dropS} / ${B(run).flown.longestDropS}` : null) },
    { title: 'Sank at rest m', value: (run) => B(run)?.flown?.restSinkM }, { title: 'Outings / passages started', value: (run) => (run.facts ? `${run.facts.outings.started} / ${run.facts.passage ? run.facts.passage.started.length : '?'}` : null) }],
  notes: ['"The glide as it did": play the glide step on the build of 2026-12-09 as well (`--from=<a checkout of 7de5276> --policies=05-bird`) and set the two side by side with `node tools/playtest/glide-compare.mjs <run A> <run B>`: it refuses the comparison unless the two were started the same, neither beat its wings, and the winds they met were matched.',
    'A drop is the animal in the air with its wings drawn in and falling faster than 3 m/s (a body whose arms have come down): it is counted, not judged; whether it is comfortable is for a person.',
    'Every figure was taken on the box with its card and processor shared: none is a speed or a frame rate of the game.'],
};
