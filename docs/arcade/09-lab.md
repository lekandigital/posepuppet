# 09 Playtest Lab: the record

Prompt 09 of the Tidewater game package (version 3). Claude Fable 5.2, no helpers. Begun
2026-12-09 15:45 EST on `game/09-lab`, from `game-keel-v1`. The manual is
`tools/playtest/README.md`; this file is what was built, what each level of evidence shows, what
was found, and what is left.

Lekan's instructions when he pasted the prompt: BAT 1 to 4 are finished, so inspect them first;
account for `game/18-flight` and the Moanara world; extend the existing harness, do not rebuild it;
reuse 04's `fly-box.sh` and `fly-mirror.mjs`; review 18's `wt-fly.mjs`; coordinate with 05; box
first.

## 1. What was built

| Asked for | What exists | Where |
|---|---|---|
| Personas any policy can be run as | Nine, and five skill levels: `regular`, `newcomer`, `chaser`, `lazy` (`lazy:always`), `seated` (`seated:chair`), `tired` (`tired:<s>`), `erratic`, `keyboard`, `freeflier`, `skill:1..5`. A persona is a filter between the policy and the body, the body's own limits, a reaction time and a style. `--persona=` on `play.mjs` | `lib/personas.mjs`, `src/player.ts` |
| A flap command; what the squat and burst need; realistic stillness; three flight mappings; a keyboard player; a free flier | Each arm on its own, a `wing` command (beat, span, asymmetry, tuck, sweep, lag), a held glide, a hop, a seated body, a rowing stroke with hips and knees; stillness measured on four real clips; the keyboard persona (no body: held keys through the adapter's keymap, or a policy's own keys and mouse); the free flier | `lib/performer.mjs`, `lib/synth.mjs`, `games/tidewater.mjs` (`keymap`), `policies/tw-freeflight.mjs` |
| Scenarios with one table each | Fourteen: smoke, first-five, standard-outing, dip-voyage, skill-spread, handover, decline-wander, week, seated-outing, soak, free-flight, flight, baseline, measure. A step whose policy is not in the tree is reported as not run, with the reason | `scenario.mjs`, `scenarios/` |
| Reports that answer the questions | Every run: response times from the body's move to the game's cue and the world's answer (from the whole bus); the outing composed against the outing played; effort bands (an estimate, labelled); earnings; dead time; stuck states; frame-time creep; page memory; the warning signs of `GAMEPLAY_VALIDATION.md` raised by themselves | `lib/judge.mjs` |
| Looked-at packs | `contact.jpg`, `distance-480.jpg`, `best.mp4`; the whole video and all frames deleted unless `--keep-video` | `lib/pack.mjs` |
| The rivals | Every run keeps the routes it completed as ghosts in 02's format; `rivals.mjs make` plays five skills and builds a ladder of five named rivals a route | `lib/ghosts.mjs`, `rivals.mjs`, `policies/tw-rival.mjs` |
| One command | `tools/arcade/check.sh`: the lab's tests, `--smoke`, a five-line answer | `tools/arcade/check.sh` (one labelled commit: the file is Keel's) |
| Real tapes as regressions | The five tapes against every detector the tree has, with targets and a ratchet | `tests/lab-tapes.mjs` |
| An intake for Lekan's recordings | Video on the Mac's own disk → landmark tapes only → labelled clips → the regression set | `intake.mjs`, `lib/extract.mjs` (clips served by byte range) |
| Light on the disk, honest about the machine | Capture in rolling pieces; a passing run leaves about a megabyte; `--stills` for a soak; `clean.mjs`; every record says where it ran, on which adapter, under what pressure and with which lock | `lib/capture.mjs`, `clean.mjs`, `play.mjs` |
| The harness on the box | `box.sh`: `play`, `scenario`, `check` as one command each; trial trees of other branches; the frame mirror installed by the harness | `box.sh`, `lib/mirror.mjs` |
| A README | A policy in ten minutes; what each number means and cannot mean | `README.md` |

What was reused, not rebuilt: `play.mjs`'s loop and outputs, the performer, the adapter, the
locks and limits (Keel); the box work area, environment and snapshot server (04's `fly-box.sh`,
which still works beside `box.sh`); the frame mirror (04); the ghost format and the five rival
names (02); the personas' reference figures (01's `verb-personas.mjs`, the package's table).

## 2. Level 1: mechanical correctness

`tools/arcade/check.sh` on the Mac: 12 of 12, about 500 checks, eleven seconds.

| Test | Checks | What it holds |
|---|---|---|
| `tests/golden-signals.mjs` | 23 of 23 streams | The default body-input output is unchanged, the five real tapes included |
| `tests/lab-performer.mjs` | 50 | The old performer byte for byte (four digests of the Keel file); the measured stillness; every new move; every persona |
| `tests/lab-judge.mjs` | 36 | Fourteen planted faults each raise their warning, a clean record raises none; ghosts and ladders in 02's format |
| `tests/lab-tapes.mjs` | 7 at target, 7 known | Real footage against every detector in the tree |
| Keel's own | types, unit 101, controls 99, arcade 204, kick v2, local assets, flags | Unchanged |

**Each persona is what it says** (offline, the same routine played by each):

| Claim | Measured |
|---|---|
| Lazy really moves half as much | 1.86 m of joint travel against Regular's 3.87 (0.48) |
| Lazy squats and kicks at half depth; plays its best while the game measures it | squat 0.30 against 0.60; kick depth 0.55; while measured 1.02, afterwards 0.56 |
| Newcomer kicks at 60 %, slower and unevenly; squats shallower; hesitates 1 to 2 s; leans at the start | depth 0.63; 15 beats against 20; squat 0.42; 1.38 s mean; 7 degrees |
| Hesitation holds the action, not the steering | at 0.5 s into a change: still kicking, already leaning the new way |
| Chaser deeper, faster, stands faster | depth 1.14; 22 beats against 20; squat 0.70; stands in 0.20 s against 0.27 (Newcomer 1.37) |
| Seated shows only the upper body | visibility: shoulders and arms 0.99, knees and ankles 0.09; a squat is a 30 degree fold |
| Seated on a chair | legs in view (0.98), read as seated by body-input |
| Tired falls off by a third | cadence 1.2 to 0.8, depth × 0.67 |
| Erratic drops out and comes back | four mistakes of three kinds in two minutes; 38 frames lost; tracking back at the end |

**Stillness.** The performer's 1 mm of white noise matched a real still person's mean joint speed
and nothing else. Measured on real footage (standard deviation in mm across the picture, down it,
and in depth; the part that moves from frame to frame):

| | Real (four clips) | White noise | The model |
|---|---|---|---|
| Shoulders | 0.9 to 1.8, 0.9 to 1.7, 3.2 to 7.8 | 1.0, 1.0, 2.0 | 1.3, 1.1, 3.9 |
| Wrists | 1.6 to 3.7, 2.3 to 5.8, 3.9 to 7.1 | 1.0, 1.0, 2.0 | 1.8, 2.7, 3.9 |
| Hips | 0.1 to 0.3, 0.1 to 0.3, 0.2 to 0.9 | 1.0, 1.0, 2.0 | 0.2, 0.2, 0.4 |
| Ankles | 2.0 to 3.3, 1.4 to 2.3, 5.6 to 8.9 | 1.0, 1.0, 2.0 | 2.5, 1.6, 6.5 |
| Frame-to-frame correlation | 0.66 to 0.93 | 0.0 | 0.72 to 0.77 |
| Slow drift | 1 to 4 mm | 0.15 mm | 1 to 3.5 mm |
| Mean joint speed, m/s | 0.063 to 0.083 | 0.094 | 0.073 |

It was fitted on three clips and then checked against a fourth it had not seen (twenty seconds of
a person standing still, taken in with `intake.mjs`): it agreed joint by joint to within a third
except knees and ankles in depth, which were refitted on all four. Personas use it. A policy that
names no persona keeps the old noise, so that every number the other sessions established stands.

**Real tapes** (the dolphin's profile unless said; measured 2026-12-09):

| Tape | Target | Counted | |
|---|---|---|---|
| Lean forward and back, lean left and right | 0 kicks, 0 strokes | 0, 0 | at target (with 03's stroke v2: **1 stroke on the forward-and-back tape**) |
| The performer rowing, six pulls | 6 strokes; 0 kicks | 10 (Keel's detector); 6 with 03's v2. 3 kicks (2 under 03's rowing profile) | known |
| Fast rowing, about 24 strokes | 24 ± 1; 0 kicks | 23; 24 with 03's v2. **18 kicks** (4 under 03's rowing profile) | known |
| The performer flapping | 0 kicks, 0 strokes | 1 kick; 3 strokes (0 with 03's v2) | known |
| Twenty seconds standing still (intake) | 0, 0 | 0, 0 | at target |
| Any tape, 01's legs detector | 0 hops | 0 on all five | at target |

A "known" miss is reported on every run and fails the check only if it gets worse.

## 3. Level 2: automated play

*(Results are added below as each scenario finishes on the box: sections 3.1 onward.)*

## 4. Level 3: looked at

*(Added with the baseline: the contact sheets looked at, and what was seen.)*

## 5. Level 4: what only a person can say

Nothing here says whether the game is enjoyable, comfortable or worth returning to, and no report
the harness writes may be quoted as saying so; every report ends by saying it. The lab's own lines
for Lekan's pass are in `COORDINATION/HUMAN_TEST_ADDITIONS.md` under 09: whether the personas'
figures are near a real person's (his recordings, through `intake.mjs`, answer it with numbers),
whether the gentlest rival is beatable, and twenty seconds of standing still.

## 6. Found while building, for other owners

- **04's `fly-box.sh` never refreshes a served snapshot** (its marker file is a hard link that
  `sync` writes into): a run can play old code without saying so. `box.sh` does not have it.
  `DECISIONS.md`, 2026-12-09 16:30.
- **03's stroke detector v2 counts one stroke on the lean tape** (a person leaning forward and
  back). `REQUESTS.md`.
- **A dolphin's kick detector counts rowing as kicking** on real footage (3 and 18 kicks on the two
  rowing tapes; 2 and 4 under 03's rowing profile). 03 had asked 01 and 02 about kicks aboard a
  craft; the tape test now holds the figures.

## 7. Decisions, and why

- **A persona is a filter, not a parameter of each policy.** It is the only way "any policy as any
  persona" is true without every owner rewriting theirs. Owners' own persona parameters are left
  alone, and are not to be stacked with the lab's.
- **The old performer is byte-identical with no persona.** Everything measured before today was
  measured on it.
- **Lazy leans at 70 %.** At half lean Keel's tour circled its marks and never arrived, which shows
  nothing about what lazy effort earns.
- **A passing run keeps about a megabyte.** Raw samples and the video only on failure or on request.
- **A missing cue is "not measurable" only where the whole verb is missing.** Where the build
  publishes the rest of the verb, a cue that never comes is a fault (found by planting one).
- **Rivals are cut from the run's own record**, not asked of the game: any run of any policy can
  become a rival, and the format is held by a test.
- **The intake writes outside every worktree** (`~/.local/state/posepuppet/tapes`): worktrees are
  removed after a merge, and the existing tapes folder is read-only to the lab.
- **Known misses on real tapes are a ratchet**, not a failure: a regression test has to be green on
  the day it is written and red the day something gets worse.

## 8. What is left

*(Written at the end of the run.)*
