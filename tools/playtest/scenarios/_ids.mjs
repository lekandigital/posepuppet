// The items Prompt 09 was asked to return a result for (Lekan's brief of 2026-12-23, "Playtest Lab · make a failure
// meaningful"), and where the evidence for each comes from. Read by tools/playtest/split.mjs, which sorts every step
// of the tables it is given into passed, failed, skipped, blocked, unrun and needs a person, and then says of each
// item what its steps said.
//
//   steps     '<scenario>:<step>' ('*' for every step of that scenario); a bare '<step>' is acceptance's
//   offline   checks that play nothing (tools/playtest/tests/…): their results are given to split.mjs with --offline=
//   person    what only a person can say: it is ALWAYS listed under "needs a person", whatever the steps said
//   declined  what this lab does not check, and who does
// An item with no step played is `unrun`; an item is never `passed` on the strength of a step that was skipped,
// blocked or not run.
export const IDS = [
  { id: 'G044', title: 'The game exercised through realistic players, keyboard, seated and free-flying input (keep intact)',
    steps: ['alive', 'alive-seated', 'alive-keyboard', 'animal-free', 'flight'], person: [] },
  { id: 'G045', title: 'Repeatable reports tied to the served build and actual game events (keep intact)',
    steps: ['*'], offline: ['lab-pipeline', 'lab-facts', 'lab-split'], person: [],
    note: 'judged from the tables themselves: every step\'s served build verified, every pass borne out by the bus' },
  { id: 'G046', title: 'Real movement recordings kept private; accidental strokes, kicks and flapping detected',
    steps: [], offline: ['lab-tapes'], person: ['whether each known detector miss matters to a player (a stroke counted on a lean; kicks counted while rowing): the counts are reported beside their targets, the consequence is a person\'s to weigh'] },
  { id: 'G048', title: 'The retired Naturalist requirement replaced in the combined acceptance suite',
    steps: ['narration-off', 'narration-missing', 'frame-sound'], person: [],
    declined: ['which recordings the narrator\'s lines are (the identity of the loaded buffers), and that a line is read when narration is on: not checked by this lab (docs/arcade/09-lab.md, section 10); 06\'s own harnesses check them (narration-startup, narration-returning, sound-narration)'] },
  { id: 'G049', title: 'All four real glass presets and the sound controls driven through default Astra',
    steps: ['frame-glass', 'frame-sound', 'frame-keys', 'frame-release', 'frame-lock', 'glass-restore-enhanced', 'mute', 'pause', 'control-interface'],
    person: ['how each glass style looks, dark glass included (the stills of frame-glass, on a machine that shows the bay)', 'whether muted is silent at the loudspeaker'] },
  { id: 'G050', title: 'Acceptance on the same complete pinned build in both worlds', steps: ['*'], person: [],
    note: 'needs two acceptance tables of one candidate, one for each world, each naming its world, its revisions and its served fingerprint' },
  { id: 'G051', title: 'The Pteranodon and free flight reachable from normal play',
    steps: ['frame-roster', 'frame-aloft', 'animal-choose', 'animal-free', 'animal-route', 'animal-route-body'], person: ['flying either animal by hand'],
    note: 'frame-aloft is the route a player has (Astra\'s roster, Today\'s button, real keys); animal-route is 05\'s own script with the monarch taken through the game; animal-free is put aboard by a call; animal-route-body is 05\'s pilot of 2026-12-20, which reads no wind' },
  { id: 'G052', title: 'Remaining persona, rival, long-session and handover checks',
    steps: ['handover:*', 'decline-wander:*', 'week:*', 'seated-outing:*', 'dip-voyage:*', 'soak:*', 'frame-expire', 'frame-interrupt'], offline: ['rivals', 'planted-faults'],
    person: ['a genuinely sustained session by a person'] },
  { id: 'G053', title: 'Responsiveness and resource use on the target hardware without contention',
    steps: ['measure-frame:*'], person: ['perceived smoothness at Retina density on the Mac'],
    note: 'only a run made with the machine alone (the measure lock) counts; a shared card\'s figures are never judged' },
  { id: 'G054', title: 'Actual motion, appearance, audio and comfort reviewed in addition to automated results',
    steps: ['focus-frame:frame-look'], person: ['occlusion (stone between the camera and the dolphin)', 'landings', 'shadows', 'the skim', 'dark glass', 'the narrator and the mix by ear', 'comfort over a whole session'],
    note: 'the lab supplies matched full-resolution stills and clips; every judgment here is a person\'s' },
  { id: 'G055', title: 'Prior play evidence preserved; confirmed loss recorded without overwriting history',
    steps: [], offline: ['inventory'], person: [] },
  { id: 'H09', title: 'The larger world\'s start time, memory and long-frame costs on the target machines',
    steps: ['measure-frame:*'], person: [], note: 'both worlds of one candidate, cold and warm, the machine alone: needs two measure-frame tables' },
  { id: 'P08', title: 'Modules verified; a deliberately missing required provider fails on a production-shaped build',
    steps: ['frame-providers', 'production', 'providers-missing:control-missing'], person: [] },
  { id: 'P09', title: 'The original human-journey requirements checked with actual user gestures and truthful evidence',
    steps: ['frame-today', 'frame-keys', 'frame-expire', 'frame-interrupt', 'frame-denied', 'frame-returning', 'frame-slow', 'alive', 'alive-seated', 'alive-keyboard'],
    person: ['a person in front of a real camera, standing and seated', 'a real slow machine (the lab only throttles a browser)'],
    note: 'every body here is synthetic and says so; the presses and keys of the frame- steps are real ones' },
];
