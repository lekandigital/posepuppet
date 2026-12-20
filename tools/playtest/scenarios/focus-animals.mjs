// The flying animals, against Lekan's feedback of 2026-12-20 (09 Playtest Lab). The flights are 05 Bird's
// own: its filmed, frame-by-frame route (bird-route.mjs: the monarch from the lighthouse's rail, a missed
// approach on purpose, a landing, R, by keys and again by Mouse Aim; the Pteranodon's glide left alone) and
// its policies by body. What the lab adds: the build is checked before anything is flown; each script's
// result is read again from the bus it recorded (events.json), not from its own verdict alone; and every
// step that should ask nothing of the player is REQUIRED to have started no outing.
// On a tree without 05's work every step says "not in this tree".
const has = (ev, type, f = () => true) => ev.some((e) => e.type === type && f(e.d ?? e));
const bus = (io) => { const j = io.read('events.json'); return Array.isArray(j) ? j : (j && j.events) || []; };
const route = (plan) => ({ script: 'policies/bird-route.mjs', args: ({ dir, url }) => [plan, dir, url, '--film'] });
export default {
  name: 'focus-animals', title: 'Flying animals: the lighthouse, landings and misses, home, Mouse Aim, seated, the glide',
  asks: 'Does the monarch leave the lighthouse outward and never pass through its walls, miss when flown past and land when settled, come home on R, fly by Mouse Aim and by a seated body, does the Pteranodon glide as it did, and is the player asked for nothing?',
  steps: [
    { id: 'monarch-keys', ...route('monarch'), says: 'keys',
      expect: (run, lab, io) => { const ev = bus(io); const ok = has(ev, 'bird:takeoff', (e) => e.from === 'lighthouse') && has(ev, 'bird:land', (e) => e.on === 'flower') && !has(ev, 'outing:start') && !has(ev, 'event:accept'); return { ok, text: `from the bus the script recorded (${ev.length} events): left the lighthouse ${has(ev, 'bird:takeoff', (e) => e.from === 'lighthouse') ? 'yes' : 'NO'}; settled on a flower ${has(ev, 'bird:land', (e) => e.on === 'flower') ? 'yes' : 'NO'}; landings in all ${ev.filter((e) => e.type === 'bird:land').length}; an outing or an event started ${has(ev, 'outing:start') || has(ev, 'event:accept') ? 'YES' : 'no'}` }; } },
    { id: 'monarch-mouse', ...route('monarch-mouse'), says: 'Mouse Aim',
      expect: (run, lab, io) => { const ev = bus(io); const ok = has(ev, 'bird:takeoff', (e) => e.from === 'lighthouse') && has(ev, 'bird:land') && !has(ev, 'outing:start'); return { ok, text: `from the bus (${ev.length} events): left the lighthouse ${has(ev, 'bird:takeoff', (e) => e.from === 'lighthouse') ? 'yes' : 'NO'}; landings ${ev.filter((e) => e.type === 'bird:land').length}; an outing started ${has(ev, 'outing:start') ? 'YES' : 'no'}` }; } },
    { id: 'glide', ...route('glide'), says: 'nobody: left alone',
      expect: (run, lab, io) => { const ev = bus(io); const c = (run.checks || []).find((x) => /steady part/.test(x.name)); return { ok: !has(ev, 'bird:beat') && !!c && c.ok, text: `no wingbeat on the bus: ${has(ev, 'bird:beat') ? 'NO (it beat)' : 'yes'}; the steady glide, by the script's own measure: ${c ? JSON.stringify(c.detail) : 'not measured'}` }; } },
    { id: 'choose', policy: 'bird-choose', requires: ['no-outing'] },
    { id: 'monarch-body', policy: 'bird-route-body', requires: ['bird-took-off', 'no-outing'], says: 'a standing body' },
    { id: 'monarch-seated', policy: 'bird-route-body-seated', requires: ['bird-took-off', 'no-outing'], says: 'a seated body' },
    { id: 'free-pteranodon', policy: 'bird-free-pteranodon', requires: ['bird-took-off', 'no-outing'] },
    { id: 'free-butterfly', policy: 'bird-free-butterfly', requires: ['bird-took-off', 'no-outing'] },
  ],
  columns: [{ title: 'Landings', value: (run) => (run.facts && run.facts.bird ? run.facts.bird.lands.map((l) => l.on).join(', ') : (run.checks ? `${run.checks.filter((c) => c.ok).length} of ${run.checks.length} of its own checks` : null)) },
    { title: 'Took off from', value: (run) => (run.facts && run.facts.bird ? run.facts.bird.takeoffs.map((t) => t.from ?? '?').join(', ') : null) }, { title: 'Outings started', value: (run) => (run.facts ? run.facts.outings.started : null) }],
  notes: ['"The glide as it did": the script measures the glide of THIS build. To compare with the build of 2026-12-09, play the glide step again with --from=<that build> --policies=05-bird and set the two results side by side (docs/arcade/09-lab.md says how).'],
};
