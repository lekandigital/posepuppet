// The acceptance set for an INTEGRATION build (10 First Light's pinned candidate), 09 Playtest Lab.
// Second version, 2026-12-24 (the first, of 2026-12-21, is in the branch's history at 85e4d57 and its tables are kept
// as they were played: they are HISTORICAL, never current acceptance). What changed and why is in
// docs/arcade/09-lab.md, section 10; in short:
//   - the default interface is Astra's own frame, so it is reached and used through that frame with real presses and
//     keys (policies/lab-frame.mjs), and an interface that has to be asked for by address can never pass;
//   - `lab-naturalist` is retired here: the build has one narrator and no choice of one, so the step could only SKIP.
//     In its place: narration saved Off stays off, and a missing recording is silence with nobody else reading;
//   - `lab-glass` and `lab-glass-restore` are retired here: the first looks for the earlier interface's buttons, the
//     second restores the style that is now the DEFAULT and so can no longer fail. The frame's `glass` part chooses
//     all four and reloads on one that is not the default; `lab-glass-restore-enhanced` stays (Enhanced is not the default);
//   - the skim is read by 18's current criteria (policies/lab-water.mjs), not the limits 18 withdrew on 2026-12-22;
//   - keyboard, seated and standing players, a session that runs out and one that is interrupted are all asked of the
//     same build.
//
//   <frozen harness>/tools/playtest/box.sh scenario acceptance --from=<the candidate's worktree> --name=<a new name>
//   … --only=frame-today,frame-glass     a part of it        … --dry     what a half-played table holds
//   … --world=archipelago                                     the world this table is of: every step that can read the world is held to it
//   … --flags=world=legacy --world=legacy                     the other world, as a second table with its own --name
//
// The served build is checked byte for byte against <the candidate's worktree> before the first step and again by
// each step. Exit status: 0 only if every step passed and every control behaved; 1 if a step failed; 4 if nothing
// failed but something is unsettled. A step whose feature or policy is not in the build, a SKIP, a check that could
// not be made on the machine, or a process that merely ended cleanly IS NEVER COUNTED AS A PASS.
// What it does NOT do: time anything (a shared card's figures are unjudged; scenarios/measure.mjs on a machine left
// alone is for that), look at anything (the stills and videos are for a person), say how anything feels, or check
// which recordings the narrator's lines are (section 10 of the record says why that is left to 06's own harnesses).
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { score } from './_lib.mjs';
const TRACE = existsSync(fileURLToPath(new URL('../policies/wt-trace.mjs', import.meta.url)));
const BAY = existsSync(fileURLToPath(new URL('../policies/bird-bay.mjs', import.meta.url)));
const safe = ['no-penetration', 'camera-clear', 'above-bed'];
// every owner's state block a complete build has: 01 verb · 02 current, outing · 03 row · 04 fly · 05 bird · 06 audio ·
// 07 ui · 08 bay · 18 flight · 19 deep, ruins · Keel's own. One that is not there is a provider that is not there.
const NEED = 'body,session,craft,fleet,ui,verb,current,outing,flight,fly,row,bird,bay,deep,ruins,passage,breach,audio';
const frame = (part, { flags, world, more = [] } = {}, extra = {}) => ({ id: `frame-${part}`, script: 'policies/lab-frame.mjs', says: 'real presses and keys in the frame',
  args: ({ dir, url }) => [part, dir, url, ...(flags ? [`--flags=${flags}`] : []), ...(world ? [`--expect-world=${world}`] : []), ...more], ...extra });
const water = (which, { flags, world } = {}, extra = {}, more = []) => ({ id: `water-${which}`, script: 'policies/lab-water.mjs', says: '18\'s own script, read by the lab', args: ({ dir, url }) => [which, dir, url, ...(flags ? [`--flags=${flags}`] : []), ...(world ? [`--expect-world=${world}`] : []), ...more],
  ...(TRACE ? {} : { skip: "18 Flight's script (tools/playtest/policies/wt-trace.mjs) is not in this tree" }), ...extra });
export default {
  name: 'acceptance', title: 'Acceptance set for an integration build (third version, 2026-12-25)',
  asks: 'Does the integrated game open on its default interface by itself and is it used through that interface\'s own controls; is it alive by a standing body, a seated body and the keyboard; do the four glass styles really draw and the chosen one come back; do the sound controls do to the real mixer what they say; is narration that was switched off silent, and is the game silent when a recording is missing; does a session that runs out end itself, and one that is interrupted come back whole; a whole flight with a soft arrival; the water touched at speed; the dive to the ruins and back with stone holding; a flying animal chosen freely with nothing asked; and is every system the build is meant to have really in it?',
  steps: ({ flags, world, where }) => { const o = { flags, world }; return [
    // ---- the default interface, through its real frame
    frame('providers', { ...o, more: [`--need=${NEED}`] }), frame('today', o), frame('keys', o), frame('glass', o), frame('sound', o), frame('roster', o), frame('aloft', o), frame('release', o),
    // (the browser's own pointer lock: a headless browser grants none. Off the Mac it is played in a browser with a window
    // on a virtual display; on the Mac it stays headless and says "could not be judged", until a person or --headed)
    frame('lock', { ...o, more: where === 'mac' ? [] : ['--headed'] }),
    frame('expire', o), frame('interrupt', o), frame('denied', o), frame('returning', o), frame('slow', o),
    // ---- the same build as it would be shipped: built once, served as plain files (a missing file is a 404 there)
    { id: 'production', script: 'production.mjs', says: 'built and served as plain files', args: ({ dir }) => [dir, 'providers,today,returning', `--need=${NEED}`, ...(flags ? [`--flags=${flags}`] : []), ...(world ? [`--expect-world=${world}`] : [])] },
    { ...frame('today', { flags: [flags, 'ui=port'].filter(Boolean).join('&'), world }), id: 'control-interface', control: { expect: 'fail', says: 'an earlier interface asked for by address (?ui=port): never the default, so never a pass' } },
    // ---- alive: a standing body, a seated body, the keyboard
    { id: 'alive', policy: 'tw-tour', persona: 'regular', seconds: 300 },
    { id: 'alive-seated', policy: 'tw-tour', persona: 'seated:chair', seconds: 300 },
    // (the keyboard player's keys go to whatever has the focus, as a person's do, so that they pass through the interface's
    // own key path: a key dispatched on the window is thrown at by 07's handler on a build of 2026-12-24 and reaches the
    // game beside the interface, not through it)
    { id: 'alive-keyboard', policy: 'tw-tour', persona: 'keyboard', seconds: 300, options: ['--keys-to=focus'] },
    // ---- glass and sound by the page's own state (the frame's parts above are the real controls)
    { id: 'glass-restore-enhanced', policy: 'lab-glass-restore-enhanced' },
    { id: 'sound', policy: 'lab-sound' },
    { id: 'mute', policy: 'lab-mute', options: ['--audio'] },
    { id: 'pause', policy: 'lab-pause', options: ['--audio'] },
    { id: 'narration-off', policy: 'lab-narration-off' },
    { id: 'narration-missing', policy: 'lab-narration-missing' },
    // ---- flight, and the water at speed (18's own script, unchanged, read by the lab)
    { id: 'flight', policy: 'lab-flight' },
    // (the M.33 a player is given by default is the blue one: the red colourway needs ?m33Livery=porco-rosso in a build of
    // 2026-12-24, which is 04's, 18's and Lekan's to settle. So the first is flown as the default aircraft, the second red.)
    water('graze', o, {}, ['--blue']), water('steps', o),
    water('without', o, { id: 'control-water', control: { expect: 'pass', says: 'the open-water layer switched off (?flyWithout=skim): no contact, and 18\'s own piece fails' } }),
    // ---- under water: the tour, stone at speed, and the same tour with the layer off
    { id: 'swim-tour', policy: 'deep-tour-keys', requires: ['deep-reached:12', ...safe, 'surfaced'] },
    { id: 'swim-wall', policy: 'deep-block-wall-fast', requires: ['touched-stone', 'fast-impact:7', ...safe] },
    { id: 'control-swim', policy: 'deep-tour-keys', flags: 'deep=off', control: { expect: 'fail', says: 'the parent build\'s behaviour (the tour with the underwater layer off)' } },
    // ---- the flying animals: chosen in the bay, flown freely, and the monarch's route by body
    { id: 'animal-choose', policy: 'bird-choose', requires: ['no-outing-aloft', 'no-passage-clock'] },
    { id: 'animal-free', policy: 'bird-free-pteranodon', requires: ['bird-took-off', 'no-outing-aloft', 'no-passage-clock'] },
    // (the monarch's route in the finished bay, as 05's handoff of 2026-12-22 says a build with the bay in it is to be
    // checked: 05's own script, by real keys, the monarch taken through the game itself: the dolphin swims to its place and
    // takes it with Enter. Its informed pilot knows the wind; the hazy afternoon is the day 05 tabulated.)
    { id: 'animal-route', script: 'policies/bird-bay.mjs', says: '05\'s own script: real keys, chosen through the game', args: ({ dir, url }) => ['route', dir, url, '--choose', '--mood=haze', ...(flags ? [`--flags=${flags}`] : [])],
      ...(BAY ? {} : { skip: "05 Bird's script (tools/playtest/policies/bird-bay.mjs) is not in this tree" }) },
    // (the same route by a synthetic body: 05's pilot of 2026-12-20, which reads no wind. 05 says of its keyboard twin that
    // in a breezy bay it does not reach the flowers "and that is the pilot, not a fault"; for this one 05 has said nothing
    // about a build with the bay's wind in it. It is played and its result is 05's to read: see section 11 of the record.)
    { id: 'animal-route-body', policy: 'bird-route-body', requires: ['bird-took-off:lighthouse', 'bird-landed:flower', 'bird-relaunched', 'bird-flown-by:body', 'no-outing-aloft', 'no-passage-clock'] },
  ]; },
  columns: [
    { title: 'World built', value: (run) => (run && run.world ? `${run.world.id ?? 'could not be told'}${run.world.terrainSize ? ` (${run.world.terrainSize} m)` : ''}` : null) },
    { title: 'Route', value: (run, lab, x) => (!run ? null : run.route ? String(run.route).slice(0, 70) : x && x.step && x.step.policy ? 'straight to the bay (an automated body: no Today)' : null) },
    { title: 'What it said', value: (run) => (!run ? null : String(score(run, 'verdict') ?? run.verdict ?? run.outcome ?? '').slice(0, 90)) },
  ],
  checks: ({ byId, runs }) => [
    { ok: byId.alive && byId.alive.run ? byId.alive.passed === true : null, text: 'the integrated game loads, takes the standing start and is swum by body' },
    { ok: byId['frame-today'] && byId['frame-today'].run ? byId['frame-today'].passed === true : null, text: 'the game opens on its default interface by itself and an outing is launched, paused, resumed and finished through it' },
    { ok: byId['frame-providers'] && byId['frame-providers'].run ? byId['frame-providers'].passed === true : null, text: 'no system the interface reads is missing from the build' },
    { ok: byId['control-interface'] && byId['control-interface'].run ? byId['control-interface'].cls === 'control' : null, text: 'the interface gate can fail: an interface asked for by address did not pass it' },
    (() => { const ids = runs.filter((x) => x.run && x.run.world).map((x) => x.run.world.id), seen = [...new Set(ids)]; return { ok: !ids.length ? null : seen.length === 1 && seen[0] !== null, text: `every step that can say which world it was played in says the same one (${seen.map((w) => w ?? 'could not be told').join(', ') || 'none said'}; ${ids.length} steps said)` }; })(),
  ],
  notes: ['Both worlds: this set plays the world the build loads by default (name it with --world=archipelago so that each step is held to it). For the other, give it again with --flags=world=legacy --world=legacy and a new --name: two tables, never one.',
    'Steps played by an automated body go straight to the bay (the game shows Today only to a player it may offer the camera to); the `frame-` steps are the ones that go through the opening a person gets. The Route column says which.',
    'Narration: the lab checks that Off is off and that a missing recording is silence. It does not check which recordings the lines are, or a line read aloud: docs/arcade/09-lab.md, section 10.',
    'Each step\'s own file in tools/playtest/policies/ says exactly what it checks and what it cannot. Limits that are the lab\'s own proposals are named there.',
    'Not in this set, and why: lab-glass and lab-glass-restore (retired: the earlier interface\'s buttons; a restore of what is now the default), lab-naturalist (retired: one narrator), lab-skim (superseded by lab-water).'],
};
