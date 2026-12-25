# 09 Playtest Lab: the record

Prompt 09 of the Tidewater game package (version 3). Claude Fable 5.2, no helpers. Begun
2026-12-09 15:45 EST on `game/09-lab`, from `game-keel-v1`. The manual is
`tools/playtest/README.md`; this file is what was built, what each level of evidence shows, what
was found, and what is left.

Lekan's instructions when he pasted the prompt: BAT 1 to 4 are finished, so inspect them first;
account for `game/18-flight` and the Moanara world; extend the existing harness, do not rebuild it;
reuse 04's `fly-box.sh` and `fly-mirror.mjs`; review 18's `wt-fly.mjs`; coordinate with 05; box
first.

**Resumed 2026-12-20** (Claude Fable 5.2; one read-only helper, also Fable 5.2, to read the
other owners' state) on Lekan's instructions of that day, which take precedence over the brief
where they differ: recover the test record first and say which build actually ran; make the
harness safe for the other chats (nothing deleted, nothing overwritten, no service stopped); then
finish the lab, with focused tests for the flight, animal, swimming, glass and sound feedback.
What that changed is section 1b; the results of both sittings are in section 3, kept apart.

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

### 1b. What changed on 2026-12-20

Three rows of the table above are no longer true, on purpose:

| On 2026-12-09 | Since 2026-12-20 |
|---|---|
| The whole video and all frames deleted unless `--keep-video`; a passing run leaves about a megabyte | **Nothing is deleted or overwritten by any command.** The video (one file, written through a pipe: no frames on disk), the stills and the frames of the contact sheets are kept; raw samples are kept whenever a run did not pass. A run refuses a folder that holds a run; a scenario played again goes into `<step>~2` and `SCENARIO-2.md` |
| `clean.mjs` removes what runs left; `box.sh clean` removes the work area | `clean.mjs` lists and removes nothing; `box.sh` has no `clean`, no snapshot, no "stale file" removal |
| `box.sh`: one copy per worktree, frozen as hard-linked snapshots, served on a fixed port | `box.sh`, second design: the source is fingerprinted (SHA-256 of every file, a game layer and a harness layer); a layer is copied only into a new folder named by its fingerprint, as real files, and checked against every hash each time it is used; served on a free loopback port; a server is stopped only by the id this runner started it with and only when no run holds it. `--from=<worktree>` plays another owner's game, their policies laid over the lab's harness |

And these are new:

| | Where |
|---|---|
| **Which build ran is checked**: before playing, every source file and asset the server gives is hashed against the fingerprinted source (488 files, 101.6 MB, under a second); another build is not played | `lib/source.mjs`, `lib/served.mjs`, `play.mjs` |
| **The exit status is the result** (0 pass, 1 fail, 3 refused, 4 inconclusive, 5 not the meant build, 6 the harness broke), and every result has a class: about the game (`pass`, `fail`) or not (`harness`, `environment`, `unavailable`, `inconclusive`) | `play.mjs`, `scenario.mjs` |
| **A PASS must be borne out by the game**: facts read from its own bus and state can be required (`--require=takeoff,soft-arrival`); a PASS without them is a FALSE SUCCESS | `lib/facts.mjs` |
| **One line to play any result again**, with source and served hashes, browser, adapter, flags, world, input, seed, contention, expected, observed and evidence in the record | `run.json`: `repro`, `context` |
| **The video is checked against the record**: a run-clock stamp in a corner of a captured run, read back from the finished video; black or frozen is said | `lib/footage.mjs` |
| **The harness tests itself end to end** against a stand-in game in a folder of its own | `tests/lab-pipeline.mjs`, `tests/fixture/` |
| Focus tests for the feedback of 2026-12-20 | `scenarios/focus-*.mjs`, `policies/lab-*.mjs` |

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

Three things are kept apart here and must not be added together: the Keel tag (3.1, 3.3), the
feature branches as their owners had them on the day (3.2, 3.4), and merged trial trees, which are
what First Light will meet (3.2, 3.5). Every figure taken on the box is the box's; none is a frame
rate of the game.

### 3.1 The Keel baseline of 2026-12-09 (historical; not replayed over, not edited)

Scenario `baseline` on the box, run folder `keel-baseline` (old area `09-lab/out/`, copied to
`~/tidewater-store/evidence/09-lab/recovered-2026-12-09-out/`), tree marker `game/09-lab 3f0ab2b`.
The game's files at that commit are byte for byte the Keel tag's (same fingerprint,
`cf110a535ea32ee8`), but that sitting had no check of what was served, so which build was served
is **unverified** for every row.

**A correction.** The status of that day and the session's last message say "23 steps: 14 passed,
9 failed". The run folders say **22 steps: 14 passed and 8 failed** in the first full run, and
**15 and 7** after the two first-minutes steps were played again with a corrected `tw-first`.

| Step | Policy, as | 2026-12-09 | What kind of result (classified 2026-12-20, from the records) |
|---|---|---|---|
| tour, eager, seams, breach | Keel's own, as Regular | PASS × 4 | |
| row-scull, row-rowboat | `tw-row`, `tw-row-boat` | PASS × 2 | |
| fly-m33 | `tw-fly` as Regular | PASS | Borne out by the bus (`craft:takeoff` 106.1 s, `craft:alight` `hard: false` 122 km/h). But see 3.3: this policy passes by luck |
| fly-s6b | `tw-fly-s6b` as Regular | FAIL | Took off (618 km/h), "still turning after 120 s", never alighted. **Not classified**: the policy's turn back and the aircraft's turn at that speed were not told apart |
| fly-mc72 | `tw-fly-mc72` as Regular | FAIL | The bus shows a `craft:board` at 15.6 s with prompts naming the single scull: the player was put aboard another craft than the one swum to. **Suspected game or handover defect; replayed in 3.3 with `--require=boarded:mc72`** |
| first-regular | `tw-first` as Regular | FAIL, then PASS on replay (29 s) | The first FAIL was the lab's policy (it climbed without the burst): **harness defect, fixed** (`89a00af`) |
| first-newcomer | `tw-first` as Newcomer | FAIL (300 s, no breach), again on replay | The Newcomer body never breached in five minutes at the Keel tag. A finding for 01, not a defect by itself: whether a first-timer should is a person's call |
| tour-chaser, -seated, -seated-chair, -tired-45, -erratic, -keyboard; breach-chaser | Keel's tour and Breach | PASS × 7 | |
| tour-newcomer, tour-lazy, tour-lazy-always | Keel's tour | FAIL × 3 (3 of 4 each) | The goal missed is the breach. **Not a defect**: the tour counts a breach as its fourth goal and a Lazy or Newcomer body does not reach one at the Keel tag |
| breach-lazy | `tw-breach` as Lazy | FAIL (0, 0, 0 m) | The same: what lazy effort earns, reported |

Also that day, all at the Keel tag: `m1-tw-tour`, `m2-tour-plain`, `m2-tour-keys` 4 of 4;
`m2-tour-lazy` 2 of 4 (lean then × 0.5); `keel-look` (four captured steps) PASS × 4, packs kept,
videos deleted by the harness's default of that day (**confirmed lost**); `soak-short2` PASS with 9
of 9 stills good; `keel-fly-plain` and `keel-fly-plain2` (`tw-fly` with no persona) FAIL with a
shell exit of 0.

### 3.2 Feature branches and trial trees on 2026-12-09 (historical)

Played from trial merges of the lab (at `6633aa2`) with a branch, on the box; what was served is
unverified.

| Tree | Scenario or run | Result |
|---|---|---|
| lab + `game/01-verb` (`cd3e34e`) | `verb-skill-spread` | exit 1: lab Lazy over 01's `verb-regular` FAIL (no leap); lab Regular FAIL by 01's verdict though five clean leaps of 2.7 to 3.5 m (its cue measure, on a shared card: **inconclusive**, not a game failure); lab Chaser PASS; 01's own three personas PASS |
| lab + `game/01-verb` | `verb-first-five` | exit 0: Newcomer first breach 31 s after upright, Regular 24 s, 01's own 33.8 s |
| lab + `game/02-current` (`64e189a`) | `current-standard-outing` | **inconclusive**: two of three outings played and passed by 02's verdict (564 s, 515 s); the third and the table were cut off |
| lab + 01 + 02 + 03 + 18 + Moanara | mechanical checks only | types, unit 101, controls 99, arcade 2,150 in 55 files, golden 18 of 18 pass; only the generated flag list fails. **Whether that tree plays was never tested** |
| the `flight` tree, the `all` tree, the rival ladder on the box, `planted-faults.sh` | | **never run** |

### 3.3 The Keel tag on 2026-12-20 (today's harness; every served build verified)

Game fingerprint `cf110a535ea32ee8`, served `fab8d16ac6a744e9`, adapter `amd/gcn-4`, Chrome 149,
the card shared with other sessions throughout. Runs under `.local/box/` and on the box in
`09-lab-r2/runs/`.

| Run | Policy, as | Class | What the game's own record shows |
|---|---|---|---|
| `r2-tour-regular-02` | `tw-tour`, Regular | **pass** | 4 of 4: wreck 17.4 s, temple 12.1 s, breach, dock |
| `m33x-01-plain-s1`, `m33x-03-plain-s2` | `tw-fly`, no persona, seeds 1 and 2 | **fail** | boarded at 19 s; never took off; χ = −0.392 held from 30 s to 70 s |
| `m33x-02-regular-s1` | `tw-fly`, Regular (cut at 150 s on purpose) | fail by the cut; the required fact met | `craft:takeoff` 107.1 s, 45 s airborne, top 165 m |
| `m33y-01-labtaxi-plain` | `lab-fly-taxi` (= `tw-fly`, one number changed), no persona | **pass** | `craft:takeoff` 104.0 s, 76.4 s airborne, top 172 m, `craft:alight` 183.3 s `hard: false` 125 km/h, stepped off unforced |

**Why `tw-fly` passed as Regular and failed plain** (the question from 2026-12-09). Leaving the
float the policy steers for a heading of −0.3 rad and goes on only within 0.08 rad of it. Its own
steering stops turning her at 0.092 rad off: the lean it asks for there, 2.5 degrees, is inside
the game's dead zone. With the plain body her heading sits at −0.392, 0.012 rad outside, and she
taxis straight out to sea until the policy gives up ("still beside the float after 50 s"; she is
200 m from it). With the Regular body the heading swings through the window on the way. Held
fixed: the game (one fingerprint), the aircraft, the flags, the seed, capture off, the harness
(one frozen copy). Changed, one at a time: the body (fails plain, flies Regular), then with the
plain body the one number (0.08 → 0.12): it flies the whole circuit. So: **a defect of the
policy, not of the game and not of the harness**; a failure of `tw-fly` says nothing about the
seaplane, and a pass says only that the heading swung the right way. Reported to 04 in
`COORDINATION/REQUESTS.md`; their policy is not changed. Not run (dropped to leave the shared box
to the focus tests): plain with the measured stillness, Regular with white noise, the URL flag
alone.

Two more rows on the Keel tag, same conditions:

| Run | Policy, as | Class | What the game's own record shows |
|---|---|---|---|
| `m33y-02-twfly-regular-full` | `tw-fly`, Regular, the whole flight, `--require=takeoff,soft-arrival` | **pass** | `craft:takeoff` 105.7 s, 80.2 s airborne, top 162 m, `craft:alight` 188.6 s `hard: false` 126 km/h, stepped off unforced |
| `keel-mc72-boarding-01`, `keel-mc72-boarding-02` | `tw-fly-mc72`, no persona and as Regular, each cut at 60 s on purpose, `--require=boarded:mc72` | fail by the cut; the required fact met both times | the first craft boarded WAS the M.C.72 (as Regular: at 15.9 s, off the water at 58.4 s). **The wrong boarding of 2026-12-09 (the scull) did not happen again with either body.** It is not explained and not a confirmed defect: **unverified**. The dock does offer the scull and the seaplanes within a few metres of each other (section 4) |

*(The full `baseline` table with today's harness is queued as `keel-followup-01`; its rows are added
when it has been played.)*

### 3.4 The owners' branches as they stood on 2026-12-20 (the focus scenarios)

Each is the owner's worktree as it was when it was copied (tracked and new files; a fingerprint
names it), with the lab's harness and the owner's own policies laid over it. Owners were working
while this was played: a result is about that fingerprint and no other, and each is to be played
again when the owner's verified commit arrives (the command is in each record's `repro`, and in
section 8). Every served build was verified. All on the box, the card shared.

**Flight** (`game/18-flight-polish`; policy `lab-flight`: 18's traced flight flown through the
lab's harness by keys and mouse on the browser's own clock, the aircraft boarded directly by a
labelled test hook).

| Run | Build | Result | Each check |
|---|---|---|---|
| `flight-m33-01` (uncaptured) | `2868506`, game `f9b63dc16f0e730a` | **harness** (classed "fail" by the run: the lab's own views check was wrong and is fixed, `db68560`) | model: `m33.glb` loaded · profile: scheme `wt`, `mouseAim`, `arcade` · **take-off framing: never wholly off the picture from rotation to the climb (1,174 frames); fuselage partly off for 0 s; lowest edge −0.64** · **pitch ripple 2 %, bank ripple 1 %** of the turn rate (the lab's proposed limit 15 %) · **C held 188 frames with 1,983 mouse counts: the aim moved 0°; the view went 254° round; back within 2° in 0.4 s; largest single-frame camera turn 8.3°** · views: close → cockpit → chase as pressed (the game was right) · **landing: `craft:alight` 165.6 s, `hard: false`, 147 km/h, no mishap** · frame times p50 16.7, p95 16.7, p99 16.8, longest 33 ms over 10,311 frames (the box's, shared, uncaptured) |

Captured, with the corrected check, on 18's later commit (`focus-flight-01`, build `9537bb8`,
game `4a04d3bf286ec2fa`; every video's stamp agrees with its record):

| Step | Result | Take-off framing | Pitch / bank ripple | Free look (C) | Views | Landing (the game's own) |
|---|---|---|---|---|---|---|
| `m33` (`m33.glb` loaded; wt, mouseAim, arcade) | **pass**, 8 of 8 | never wholly off the picture (1,114 frames); fuselage partly off 0 s; lowest edge −0.65 | 6 % / 4 % | aim moved 0° over 131 frames and 1,983 counts; 254° round; back in 0.4 s; largest single-frame camera turn 8.3° | chase → close → cockpit → chase | `craft:takeoff` 50 s; `craft:alight` 166 s, `hard: false`, 146 km/h |
| `s6b` (`s6b.glb`) | **pass**, 8 of 8 | never wholly off (713 frames); 0 s; lowest edge −0.64 | 7 % / 1 % | 0°; 250° round; back in 0.42 s; 8.5° | chase → close → cockpit → chase | `craft:takeoff` 50.8 s; top 495 m; `craft:alight` 171 s, `hard: false`, 216 km/h |
| `mc72` (`mc72.glb`) | **pass**, 8 of 8 | never wholly off (789 frames); 0 s; lowest edge −0.59 | 5 % / 1 % | 0°; 251° round; back in 0.42 s; 8.4° | chase → close → cockpit → chase | `craft:takeoff` 42.9 s; top 644 m; `craft:alight` 172.5 s, `hard: false`, 224 km/h |
| `m33-red` | not in this tree (the red M.33 is on `asset/m33-porco-rosso`): played from the trial worktree, **passed there: 3.5** | | | | | |

Frame times in these captured runs (p95 33 to 50 ms, single frames of up to 1.4 s) are the cost of
capturing through the mirror on a shared card. They are not the game's and not even the box's:
the uncaptured run above is the box's (p99 16.8 ms).

The S.6B and the M.C.72 are compared by flying the same hand in each; no check here compares one
aircraft's handling with another's as better or worse. The shadow is judged by none of these
checks.

**Swimming** (`game/19-underwater`; 19's own routes and divers, with the lab's requirements read
from the game's `deep` state at every sampled frame).

| Step | Build | Result | What the `deep` state showed |
|---|---|---|---|
| `focus-swimming-01/tour-keys` (keyboard, captured) | `78290cd` +1, game `c6ac918eae905305` | **pass** | deepest 19.2 m (required 12); least water between body and stone 0.05 m, the simulation's skin (30 touches, 113 pushes, its own worst overlap 0.04 m): never inside stone; camera's eye never nearer stone than 0.45 m; ended at 1.1 m. Video: the stamp agrees with the record (12 frames read, at most 50 ms apart); the game's picture reached the video 1.05 s late (median), so a moment in the record is that much later in the video. The boom was drawn in to 0.06 of its length at the least |
| `focus-swimming-01/column` (keyboard, straight at a column) | the same | **fail** | 19's own verdict: "it never met the stone (the line missed)"; the lab's `touched-stone` agrees: 0 touches, least water to stone 0.26 m. **The run says nothing about whether a column stops the dolphin: a policy defect or an assist effect, for 19** (`REQUESTS.md`) |

Again on 19's final tip (`focus-swimming-02`, build `7d4ba60`, game `6270363daea27edb`; 19 had by
then laid the column's line closer and made a miss a `SKIP`):

| Step | Input | Result | Deepest m | Least water to stone m | Touches / pushes | Camera eye m / boom least | Ended at m |
|---|---|---|---|---|---|---|---|
| `tour-keys` (captured; the video's stamp agrees) | keyboard | **pass** | 19.4 | 0.05 | 43 / 50 | 0.41 / 0.06 | 1.2 |
| `tour-lean` | a standing body | **pass** | 19.1 | 0.05 | 3 / 85 | 0.45 / 0.23 | 1.3 |
| `tour-point` | a waist-up body | **harness** (classed "fail" by the run) | 6.5 | never near stone | 0 / 0 | | 1.3 |
| `swim-point-with-pose-01` (the same policy, played alone with the pose) | a waist-up body, one arm pointed to dive | **pass** | 20.4 | 0.05 | 26 | 0.45 / 0.06 | 1.6 |
| `tour-keys-expert` | keyboard, `assist=expert` | **pass** | 19.2 | 0.04 | 7 / 211 | 0.45 / 0.23 | 0.4 |
| `column` | keyboard, straight at a standing column | **pass** | 11.1 | 0.05 | 2 / 70 | 0.46 / 0.23 | (held at 10.2) |
| `pillar` | keyboard, straight at a temple pillar | **pass** | 17.7 | 0.08 | 3 / 0 | 0.45 / 0.37 | (held at 15.9) |
| `column-fast` | | not in this tree (19's fast route is `deep-block-wall-fast`; the lab's table names a file that does not exist: the table's defect) | | | | | |
| `roof`, `bed`, `tour-keys-old` (the layer off) | | *(waiting for play slots when this was written)* | | | | | |

Every played step met every fact required of it: the depth, **the body never inside stone** (the
least water to stone at any sampled frame is the simulation's own 5 cm skin, or 4 cm with assist
off), **the camera's eye never inside stone**, a wall really met where a wall was swum at, and
back to the surface on the tours. `tour-point` failed in the table because the lab's synthetic
body had no one-arm pose for 19's "dive deeper" (19 had said it would); the pose was added the
same morning (`f71a7c6`: `pointFwd`, with the body byte for byte unchanged where it is unused) and
the same policy then passed. No route meets stone at an angle: asked of 19.

**Flying animals** (`game/05-bird`; 05's own filmed route and policies; each script's result read
again by the lab from the bus it recorded).

| Step | Build | Result | The lab's second reading |
|---|---|---|---|
| `focus-animals-01/monarch-keys` (05's `bird-route.mjs monarch`, filmed) | `5eb99ac`, game `3244c11da831a027` | **pass** (27 of 27 of its own checks: at rest on the lighthouse's rail, one beat and away outward, the missed approach, the landing on the flower flown at, home to the rail, R from the air, V and C, never inside the lighthouse's walls, no teleport, nothing asked of the player) | from the 305 bus events the script recorded: left the lighthouse yes; settled on a flower yes; 2 landings; no outing or event started |
| `focus-animals-01/glide` (`bird-route.mjs glide`: the Pteranodon left alone from 120 m) | the same | **pass** (6 of 6) | no wingbeat on the bus; steady glide 11.81 m/s through the air, sinking 1.2 m/s, 5.99 m/s over the ground (a head wind) |
| `focus-animals-01/choose` (`bird-choose`, by body) | the same | **pass** | became the Pteranodon by raising both arms at its spot; **no outing started** (required) |

"The glide as it did" is a comparison of two builds, which has not been made: this is the glide
of `5eb99ac`. Mouse Aim, the seated body and the two free flights are queued (`focus-animals-02`).

**Glass** (`game/07-glass`; the lab's own policies).

| Step | Build | Result | What the page said |
|---|---|---|---|
| `focus-glass-02/glass` (stills every 2 s) | `59e6afc` +6, game `41dca6389e262cc6` | **pass** (8 of 8) | through Escape, the Settings tile and each style's own button: Astra and Enhanced drawn by `gpu` (11 passes, 13 regions), Original by `css`, never `fallback`; the button pressed; each choice in the saved document; ended in Astra |
| `focus-glass-02/glass-restore` | the same | **pass** | "enhanced" in storage before the game loaded, no `?glass=`: started in Enhanced, drawn by `gpu` |

Seen on the way and reported to 07: `ui:glass` published twice for the first change; one still
(17.1 s) with a panel and no words in it (possibly only the mirror's lag); Escape after the choice
did not read as closing the menu (not established).

**Sound** (`game/06-sound`; the lab's own policy, with 06's probe `?soundProbe`).

| Step | Build | Result | What the engine said |
|---|---|---|---|
| `focus-glass-02/sound` (on 07's tree) | `59e6afc` +6 | **unavailable** | that tree has no sound engine that can be probed: "nothing was heard because nothing is there, which is not a pass" |
| `focus-sound-02/sound` | `e68fdb1`, game `6d00d894ed78ad1a` | **harness** (classed "fail" by the run: a FALSE SUCCESS flagged by the lab's own requirement, which was wrongly made) | **The engine was running**: phase `running`, 5 events, 4 sounds started (`water.entry.clean` × 3, `progress.place.first` × 1), each reported under half a millisecond after the event that asked for it, 51 audio files loaded, none missing. The lab's first `lab-sound` only dived by keys (to 2.5 m) and required that the engine "came out of" its underwater state; the dolphin never left the water, so it could not. Corrected (`6ed420c`): the play is Keel's Breach, and the requirement compares the engine's state with where the dolphin was, frame by frame. Queued as `focus-sound-03` |

| `focus-sound-03/sound` (Keel's Breach as Regular, three leaps, best 2.3 m) | `e8f242b`, game `139df752ec9aee9a` | **fail**, by the lab's own proposed limit (a FALSE SUCCESS flagged by `sound-under`) | `sound-running` met: phase `running`, 7 events, 3 sounds started (`water.entry.clean` × 3: one for each return to the water, each under half a millisecond late), 51 files, none missing. `breach` met. **`sound-under` not met: the engine's underwater state was on for 100 % of the 2,710 frames with the dolphin a metre or more down, changed six times, and was still on for 19 % of the 158 frames with the dolphin in the air (about 0.17 s a leap).** Whether that is the camera's state and meant, or a lag, is 06's to say (`REQUESTS.md`); the 10 % limit is the lab's, not the specification's. **Not classified as a game defect** |

Two earlier refusals are kept as records and are the lab's own defect, not the owners': the glass
and sound tables were first refused as "not the meant build" (`focus-glass-01`, `focus-sound-01`)
because the served check asked for HTML pages under `src/` (07's gallery, 06's listening page),
which the dev server rewrites on the way out. Fixed in `43c4427`. Mute is not covered by any
automated check.

### 3.5 Trial trees on 2026-12-20, and the two worlds

- **The red M.33: pass, 8 of 8, and it is the red one.** A separate trial worktree,
  `/Users/lekan/Dev/tidewater-game/trial-flight-red` (detached at `9dd891d`, on no branch): the
  lab (`43c4427`) + `game/18-flight-polish` (`e8cefde`) + `asset/m33-porco-rosso` (`34833f8`),
  merged by git with no file in conflict; game fingerprint `57e0ba2f8a533d82`, the served build
  verified. Run `focus-flight-red-01/m33-red` (`?m33Livery=porco-rosso`, captured): **the page
  asked for `/models/arcade/m33-porco-rosso.glb` and not `m33.glb`** (the step's own check);
  take-off framing never wholly off the picture from rotation to the climb (1,122 frames),
  fuselage partly off 0 s; pitch ripple 2 %, bank 1 %; C held: the aim moved 0°, 254° round;
  V: chase → close → cockpit → chase; `craft:takeoff` 50.8 s, `craft:alight` 166.9 s,
  `hard: false`, 148 km/h; the video's stamp agrees with the record (12 frames, at most 50 ms).
  Looked at (section 4): she is red all over in every frame.
- **06's trial tree** (`06-sound-trial-20261220`: 06 merged with 09, 01, 02, 03, 18 and 05) is
  06's and is read-only to the lab. It has not been played by the lab.
- **Moanara.** It is only on `bodyarcade-tidewater-archipelago` (`aa4cfad`); no game branch has
  it, so on every branch above `world=` does nothing and every result in 3.3 and 3.4 is of **the
  original island only**. **Not played on Moanara: a missing dependency, not a pass.** To play
  it, a trial worktree of a branch merged with the archipelago is needed for each feature
  (`box.sh trial --as=<name> <branch> bodyarcade-tidewater-archipelago`); none was made, because
  the Mac had 7 GiB free by 07:40 EST (each trial worktree is about 290 MB, each game copied to
  the box about 110 MB) and the box's queue was hours long.

## 4. Level 3: looked at

What was opened and looked at, by an agent, and what was seen. A caption on a sheet is made from
the game's state at that frame, so "agrees" below means the picture shows what its caption says.

**Does the recorded outcome agree with the footage? (looked at 2026-12-20)** The whole videos of
2026-12-09 are lost (the harness deleted them by its default of that day); the contact sheets and
five-second clips survive in `.local/box/keel-look/`.

| Sheet | What the record says | What the twelve frames show |
|---|---|---|
| `keel-look/fly-m33/contact.jpg` (`tw-fly` as Regular, PASS) | boarded 19.0 s, take-off run, off the water 106.3 s at 169 km/h, 130 m up, turned back, alighted 190.5 s at 124 km/h, taxied in 253.6 s | **Agrees.** Under the float and the red hull at 17.6 and 19.0 s; on the water beside the float with the throttle read-out at 34.6 s; a wake behind her at 43.5 s; clear of the water with no wake at 106.3 s; small and high against the sky at 122.3 s; banked steeply at 130.5 s; the island ahead and far at 142.9 and 145.4 s; on the water with a wake at 190.5 and 217.5 s; back at the dock at 253.6 s. In the frames from 106 s to 146 s she is small and near the middle or lower middle of the picture: nothing here contradicts, or by itself confirms, the take-off framing complaint (that is 18's camera, which the Keel tag does not have) |
| `keel-look/row-scull/contact.jpg` (PASS) | offered the scull at 15.6 s, aboard 17.1 s, rounded the mark 50.4 s, back at the float 88.4 s, stepped off 94.9 s | **Agrees.** And it shows why the M.C.72 step failed that day: the scull's berth is on the same dock as the three seaplanes, and the caption at 15.6 s reads "offers on the way in: s6b > scull". A player swimming to the M.C.72 passes through the scull's offer |
| `keel-look/breach/contact.jpg` (PASS, rounds 1.1, 0.4, 1.9 m) | three rounds of Breach | The card in the picture reads "1.1 m of air" at 22.0 s and "1.9 m of air" at 59.6 to 66.7 s: **the numbers agree.** No frame shows the dolphin out of the water: every frame is from below the surface (evenly spaced frames miss a leap of under a second). The sheet does not show a breach; the five-second clip is where one would be seen, and I did not open it |

**Since 2026-12-20 the agreement is also measured**, not only looked at: a captured run is stamped
with the run's clock and the stamp is read back from the video's own frames (`run.footage`). On
the fixture (run `lab-pipeline-02/runs/captured`) the stamp agreed with the record on every frame
read. *(The first captured runs of the real game with a stamp are in the focus scenarios: their
`footage` lines are added in 3.4 as they finish.)*

**Looked at on 2026-12-20, from today's runs** (each sheet carries the stamp in its top-left corner):

| Sheet | What the record says | What the frames show |
|---|---|---|
| `focus-flight-01/m33/contact.jpg` (the M.33 on 18's build `9537bb8`, captured) | cast off 12.4 s, the run from 19.8 s, rotation 41.4 s, off the water 51.2 s, climbing to 61.2 s and on, descending at 143.8 s | **Agrees.** Seen from behind and a little above in every frame after the float: a wake on the run, spray at rotation, clear of the water at 51.2 s. **From rotation through the climb her whole outline is on the picture in each of the five frames, a little below the middle at lift-off and at the middle in the climb**: what the trace's take-off check says. This `m33.glb` has silver wings and a red hull; it is not the red livery. A shadow cannot be made out on frames this size: nothing is said about it |
| `focus-flight-red-01/m33-red/contact.jpg` (the red M.33 from the trial worktree, captured) | the same flight; the page loaded `m33-porco-rosso.glb` | **Agrees, and she is red**: wings, hull and floats red in every frame from the float to the descent. From rotation (42.2 s) through lift-off (52.3 s) and the climb (53.5, 57.5, 62.3 s) her whole outline is on the picture, a little below the middle at lift-off, at the middle in the climb |
| `focus-swimming-01/tour-keys/contact.jpg` (19's keyboard tour, `78290cd` +1) | down to 19.2 m at the temple and back to 1.1 m in 65 s | **Agrees**: near the surface at 3 and 9 s; standing columns ahead at 15.3 s (9.9 m) with the toast "Deep water. The dolphin stays down"; the temple's roofed pavilion at 33.7 s (17.0 m); the stone head at 52.0 s; columns again on the way up at 58.2 s; near the surface at 64 s. **At 39.8 s the dolphin fills the picture, and at 45.9 s (18.0 m) a stone fills the middle of it and the dolphin cannot be made out**: the camera's boom was drawn in to 0.06 of its length. The numbers pass (the eye is never in stone); whether that view is acceptable is for a person |
| `focus-glass-02/glass/contact.jpg` (fifteen stills, one every 2 s, the dolphin over the same reef throughout) | Astra 4.4 s, Enhanced 8.0 s, Original 11.5 s, Astra 15.0 s, menu closed after 18.5 s | **Agrees for three of the four changes**: the gear sheet as a frosted, see-through panel with bright edges from 4.4 s to 10.7 s (Astra, then Enhanced: I cannot tell those two apart at this size), and as a flat pale panel at 12.9 s (Original). **Two stills do not look right**: at 15.0 s the sheet's words with no panel behind them, and at 17.1 s a glass panel with empty controls and no words. On the box the picture comes through the mirror about 1.2 s late while the words are the page's own, so one still mixes two instants; that may be all it is. Reported to 07 |

Not looked at by anyone yet: whether the glass styles look right, the shadows under the aircraft,
and the animals' landings as pictures. Each has a video or stills to open (3.4 says where).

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

- **(2026-12-20) Keel's `tw-fly` passes or fails on a heading window its own steering cannot
  reach** (section 3.3): a policy defect. `REQUESTS.md`, to 04.
- **(2026-12-20) The lab's keyboard player sent every held key twice** (to the window and to the
  document, which bubbles to the window). A key that toggles would have toggled twice. A harness
  defect, fixed; Keel's single `key:` still does it and is left as Keel wrote it. `DECISIONS.md`.
- **(2026-12-20) 04's `fly-box.sh` and the lab's first `box.sh` remove directories** (`rm -rf` of
  snapshots, of the temporary folder, of trial trees; `clean` of the whole area). The owners have
  stopped using the first; the second is replaced. Neither is to be run.
- **(2026-12-20) `tools/arcade/bundle.sh` prunes older bundles of a branch.** The lab makes its
  bundles by hand with unique names and does not call it. For Keel to decide.
- **(2026-12-20) The box's two play slots are not handed out in order of arrival**: with five
  sessions playing, a run of the lab's waited twelve minutes while runs started later went first.
  For Keel (`tools/arcade/lib/locks.mjs`) to decide; the lab has not changed it.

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

- **(2026-12-20, replaces "a passing run keeps about a megabyte") Nothing a run makes is removed.**
  Lekan: nothing is deleted without his word, and evidence is never overwritten. So the harness
  has no deleting code at all: a video is written once through a pipe, frames for a sheet are
  extracted into a folder that is kept, a replay goes into a new folder. The cost is disk: about
  18 MB a minute of video, 110 MB for each different game copied to the box. Limits are checked
  before, not cleaned up after.
- **(2026-12-20) A copy on the box is named by what it contains.** A marker file says what someone
  wrote in it; a fingerprint is recomputed from the files each time. With that, "is this the
  build I meant" has one answer whatever was synced, linked or edited in between, and it is asked
  twice: of the copy on disk before it is served, and of the bytes the server gives before a run.
- **(2026-12-20) No hard links.** They were how a served snapshot came to say it was something it
  was not. Copies are real files; the check counts links and refuses any.
- **(2026-12-20) A result has a class, and the exit status is the class.** "FAIL" used to mean
  five different things (the game, the policy, the harness, the machine, a feature that is not
  there). Only two of them are about the game.
- **(2026-12-20) A policy's verdict is an opinion; the game's bus is the record.** A pass can be
  made to depend on facts the game itself published. `arrival.hard === false` is one.
- **(2026-12-20) Owners' own tools are used, not rebuilt.** 18's traced flight, 05's filmed
  route and 19's divers are better at their own features than anything the lab would write in
  a day. The lab's part is what they cannot do for themselves: check the build, require facts
  from the game, read their results a second time from what was recorded, and put it in one
  table with one line to play each step again.
- **(2026-12-20) A frozen copy of the harness for any series of runs.** Editing the worktree
  while its `box.sh` runs changes what is being copied (it happened once: the box refused the
  half-changed copy, as it should). A series is run from `~/.local/state/posepuppet/lab-harness/<sha>/`.

## 8. What is left

**Not played, with the command for each** (the last queue was stopped by the lab at 09:58 EST on
2026-12-20 because the Mac was down to 2 GiB of free disk and every table brings its reports back
to it; nothing below has been reported as passing):

```
F=~/.local/state/posepuppet/lab-harness/6d5ccd3/tools/playtest/box.sh      # a frozen copy of the harness
export TW_LAB_FETCH=/Users/lekan/Dev/tidewater-game/09-lab/.local/box
$F scenario focus-swimming --from=19-underwater --name=focus-swimming-02          # finishes it: roof (in flight when stopped), bed, the layer off
$F scenario focus-animals --from=05-bird --name=focus-animals-02                  # Mouse Aim, the body and seated routes, the free flights
$F scenario baseline --from=00-keel --name=keel-followup-01                       # the Keel tag's 22 steps with today's harness
```

A table that was interrupted is finished by giving the same command again: steps that have a
result are kept and read, the rest are played, and a new `SCENARIO-<n>.md` is written beside the
old one. To read what a half-played table holds without playing anything, add `--dry`. With the
box shared by five sessions each run waited 10 to 30 minutes for a play slot today; these three
are several hours.

**Not done, and why:**

- **Moanara** (3.5): no trial worktree was made. Every result is of the original island.
- **"The Pteranodon's glide unchanged under matched wind"**: this build's glide was measured
  (3.4); the comparison with the build of 2026-12-09 was not made. The command:
  `box.sh scenario focus-animals --only=glide --from=<a checkout of 7de5276> --policies=05-bird --name=<new>`,
  then the two `result.json` side by side (the wind is in each `track.json`).
- **Mute** has no automated check (no muted state to read under `?noAudio`). Asked of 06.
- **An oblique impact under water**: no route. Asked of 19.
- **The shadow under the aircraft**: no automated check; the captured flights are for looking.
- **Frame-time distributions that are the game's**: every figure today is the box's, with the card
  shared. A measurement is the Mac, alone, uncaptured (`play.mjs --measure`), and the Mac was
  never free of memory pressure today, so none was taken.
- **The S.6B's failure of 2026-12-09** ("still turning after 120 s") is not classified.
- **Never played, either day:** `handover`, `decline-wander`, `week`, `seated-outing`,
  `dip-voyage`, the half-hour `soak`, the `oars` tree, the rival ladder on the box (`rivals.mjs
  make`), `planted-faults.sh` against the real engine (the fixture covers what it proves).
- **The lab's persona over 05's `bird-fly`**, and a tape regression against the flap detector
  (05's request of 2026-12-09): not done.
- **Unmeasured timing.** Response-time limits (a cue within 150 ms) are not held to on a run that
  shared the card, and every run today did: they are reported, marked "not judged", and need a
  quiet machine.

**What only a person can settle** is in `COORDINATION/HUMAN_TEST_ADDITIONS.md` (09-lab,
2026-12-20): whether the take-off framing, the reversals and the free look FEEL right, the
shadows, how each glass style looks, the sound, the camera under water, and whether a first-timer
should be able to breach in five minutes.

**Left on disk by this work, none of it removed** (what may go is Lekan's decision):
on the box `~/tidewater-store/work/09-lab-r2/` (about 2 GB: ten copies of a game at
110 MB each, one install of the packages at 390 MB, harness copies of 4 MB each, the runs and
their videos); two unfinished harness copies there (`tree/*.part`, from the README edit described
in section 7); on the Mac the trial worktree `trial-flight-red` (294 MB), nine frozen harness copies
in `~/.local/state/posepuppet/lab-harness/` (35 MB in all), four bundles (1 MB), what was brought
back in `.local/` (94 MB), and a scratch copy of the game in the system's temporary folder
(110 MB, the served-build test): about 0.55 GB in all.

## 9. The unfinished checks, 2026-12-21

Lekan's list of that day ("Resume only the unfinished checks"), in his order. Nothing above this
section is edited by it: sections 3.1 to 3.5 are the record of 2026-12-09 and 2026-12-20, and the
Keel baseline there is historical. Everything below was played on the box with its processor
heavily loaded by other work (load average 45 to 48 on 32 cores) and its card shared: **no figure
here is a timing, and none is judged as one.** Each row's build was served from a copy checked
against its fingerprint, and the served bytes were checked before play.

**What was found first.** `focus-swimming-02` had finished on the box after the queue of 12-20 was
stopped (roof and bed passed; the layer-off run failed as it should). `focus-animals-02` and
`keel-followup-01` were never started. No integration build exists yet (no branch, no status file
from 10): real Sound and Glass acceptance, and "both worlds in the proper integration tree", are
blocked on it. One server of the lab's own had been left running on the box since 12-20 (`box.sh
serve` keeps what it starts): stopped by its own id at the end of this sitting (pid 753324, port
5500, 20:42 EST, after checking it was the lab's and idle; nobody else's server was touched).

### 9.1 Swimming (19 at `7d4ba60`, game `6270363daea27edb`, served `28fef36b2702295a`)

The table was corrected first (`46d5207`): the step it called "column-fast" named a policy that does
not exist; 19's fast route is the ruined WALL, and it is now its own step, required to have met
the wall and to have arrived fast. Column and pillar stay separate. New: stone met on the slant
(the lab's own line: 19's wall route lined up from 45 and 65 degrees round, the angle MEASURED
from the stone's face normal at first contact), getting away from stone, the true bed, and the
layer-off run as a control. `no-penetration` and `camera-clear` now also read the page's own
minimum over every frame, and allow nothing below zero (they allowed 5 cm, at sampled frames).

`focus-swimming-03` (harness `46d5207`), thirteen runs, then `focus-swimming-04` (harness
`97df69a`) for the three steps the lab's own facts had wrongly failed:

| Step | Input | Result | Deepest m | Least water to stone / to the bed, m | First contact: m/s, degrees off the normal, m slid in 2 s | What it shows |
|---|---|---|---|---|---|---|
| `tour-keys` (captured; the video's stamp agrees) | keyboard | **pass** | 19.4 | 0.05 / 0.10 | | down the colonnade to the floor and back; never in stone, never in the bed; the camera's eye 0.45 m from stone at the least |
| `tour-lean` | a standing body | **pass** | 20.3 | 0.05 / 0.10 | | the same |
| `tour-point` | a waist-up body, one arm pointed | **pass** (in the table now, with the pose added on 12-20) | 20.1 | 0.05 / 0.10 | | the same |
| `tour-keys-expert` | keyboard, assist off | **harness** in `-03` (a FALSE SUCCESS of the lab's own making); replayed in `-04` | 19.6 | 0.05 / 0.10 | | the tour came back up to 2.2 m; the lab's `surfaced` read the run's LAST sample, by which time the dolphin, let go nose down with assist off, had sunk to 9.3 m. `surfaced` now means "came back up after its deepest point" (`58a8726`) |
| `impact-column` | keyboard, a standing column | **pass** | 11.1 | 0.05 (every frame) / — | 4.48, 50, 3.84 | met (2 touches), never inside, slid on |
| `impact-pillar` | keyboard, a temple pillar | **pass** | | 0.05 / 0.10 | 3.92, 43, 5.37 | met (8 touches), never inside |
| `impact-wall-fast` | keyboard, the ruined wall "at the burst's speed" | **fail: a FALSE SUCCESS, and a real one** | | 0.05 / 0.10 | **4.99**, 60, 7.80 | 19's policy said PASS; the wall was met and never entered (10 touches), but **the first contact was at 4.99 m/s, the ordinary top speed, not the burst's 9**: the run did not test a fast impact. A defect of the route (19's), not shown to be the game's. Reported to 19 |
| `impact-oblique-a` | keyboard, the wall from 45° round (the lab's line) | **pass** | | 0.05 / 0.28 | 5.13, **52**, 8.52 | met on the slant (a sloping face: normal 0.74, 0.61, −0.28); slid 8.5 m; never inside |
| `impact-oblique-b` | keyboard, the wall from 65° round | **pass** | | 0.05 / 0.10 | 4.16, **61**, 5.86 | met on the slant (an upright face); slid 5.9 m; never inside |
| `getaway` | keyboard, held against a column 6 s, then turned away | **harness** in `-03`; replayed in `-04` | 11.0 | 0.05 / 0.51 | | held (2 touches), then 41 m away in 9 s, not touching, no stone within reach. The lab's `got-away` took "no stone within reach" for a missing reading (`97df69a`) |
| `roof` | keyboard, the climb held under the roof | **pass** | 18.1 | 0.05 / 0.10 | | never higher than 4.0 m over the floor inside the temple (underside 4.7) |
| `bed` | keyboard, the dive held into the bed | **harness** in `-03`; replayed in `-04` | 12.1 | none near / 0.10 | | the bed held it up (never below it). Over open sand there is no stone near the camera; the lab's `camera-clear` took that for a missing reading (`97df69a`) |
| `control-layer-off` | keyboard, `deep=off` | **control**, as expected | 16.0 | | | the parent build's behaviour: the leg under the roof given up. Not a test of the new layer; counted as neither pass nor failure |

By the first-contact normal, 19's own "straight" impacts were themselves 43 to 60 degrees off the
face (a body of five spheres meets a round column on its shoulder): with the lab's two lines that
is five contacts between 43 and 61 degrees, each sliding 3.8 to 8.5 m in the next two seconds, none
entering the stone. **Not covered in that table: a fast impact.**

`focus-swimming-04` (harness `97df69a`), the three steps the lab's own facts had wrongly failed.
**It is not the same build as `-03`:** 19 had moved on in the hour between, so this table was
played on `game/19-underwater` `a1e43d4` with one uncommitted file (game `8bb835f5d3ae2c7c`,
served `4953af82190ba895`, verified). All three pass, each with every required fact:

| Step | Result | Deepest m | Least water to stone / to the bed, m | First contact: m/s, degrees, m slid | What it shows |
|---|---|---|---|---|---|
| `tour-keys-expert` | **pass** | 19.9 | 0.05 / 0.10 | 4.07, 61, 5.32 | the tour with assist off, to the basin floor and back up; ended at 0.4 m (on this later build the dolphin did not sink away afterwards) |
| `getaway` | **pass** | 11.6 | 0.05 / 0.24 | 4.66, 49, 4.54 | held against the column (5 touches), then 45 m from the last contact, not touching, no stone within reach |
| `bed` | **pass** | 12.3 | none near / 0.10 | | the dive held into the bed: never below it; over open sand no stone near the body or the camera |

**19 answered in code the same evening** (`3532006`, 17:47 EST): its fast route now begins the burst
twelve metres out and says SKIP itself when it arrives under 7 m/s; it has oblique routes of its
own (`deep-glance`, `-slow`, `-fast`, `-steer`, `-lean`, `-corner`, `-corner-lean`); and two
collision changes (a body wedged in a gap backs out the way it came; a body squeezed between stone
and the bed is a pinch). The lab's table has 19's routes as steps `glance*` (`b2c605d`), and the
tip is pinned in `trial-deep-3532006` for `focus-swimming-05` (section 9.6).

### 9.2 Flying animals (05 at `bec89c0`, game `6e9e2a546d1842bb`, served `3e8697c8377ad205`)

`bec89c0`'s game code is `c747edc`'s (05's last change to it; the commits after are its record).
Reused from 05's own evidence, not flown again: the keyboard route on that code (`w-route-keys`,
27 of 27) and choosing an animal (`k-bird-choose`); 05's builds are named by its own marker, not
by the lab's served check.

| Step (`focus-animals-03`) | Flown by | Result | What the game's own bus and state showed |
|---|---|---|---|
| `route-mouse` (05's `bird-route.mjs monarch-mouse`, filmed) | Mouse Aim | **pass**, 28 of 28 of its own checks, and the lab's second reading of its bus | off the lighthouse's rail; the missed approach; settled on the flower flown at; off again and not straight back onto it; home onto the rail; R from the air; V twice (one press, one step); C held and let go; never inside the lighthouse's walls; the aim steering nearly all of its time in the air; nothing asked |
| `route-body` (`bird-route-body`) | a standing body | **pass**, every required fact | `bird:takeoff` from the lighthouse at 3.1 s; `bird:land` on a flower at 110.7 s; **off again from the flower at 118.8 s**; home on the lighthouse at 173.2 s; steered by the body for 100 % of 1,084 sampled frames in the air; at rest it sank 0 m; no outing, no passage clock. Drops with the wings drawn in: 8.2 s in all, 1.33 s the longest |
| `route-seated` (`bird-route-body-seated`) | a seated body | **pass**, every required fact | lighthouse 3.1 s; flower 120.2 s; off again 129.1 s; home 186.3 s; body 100 % of 1,237 frames; sank 0 m at rest; no outing, no clock. Drops: 9.6 s in all, 1.33 s the longest |
| `glide` (`bird-route.mjs glide`, a fixed game date) | nobody | **pass**, 6 of 6 | 11.81 m/s through the air, sinking 1.2; in its picture throughout; no wingbeat |
| `pteranodon-body` (`bird-fly`) | a standing body | **pass**, every required fact | vaulted from the rock at 12.8 s, climbed 24 m on beats, glided, turned −109° and 58°, gained 60 m circling in rising air, down on the ground at 318.8 s; body 100 % of its time in the air; no outing, no passage clock |
| `pteranodon-seated` (`bird-seated`) | a seated body | **pass**, every required fact | vaulted by a beat of the arms at 5.2 s and flew the whole flight seated, down at 253.8 s; body 100 %; no outing, no clock |

Looked at, of the Mouse Aim route's own stills (`.local/box/focus-animals-03/route-mouse/`):
`01-away-from-the-lighthouse.jpg` shows the monarch clear of the lighthouse over the trees with
its strip reading "Butterfly · gliding", height 12 m, 3.0 m/s; `03-on-the-flower.jpg` shows it
settled on a heliconia's bract with "Butterfly · on a heliconia" and the prompt "Space to fly",
the lighthouse behind. In both the top bar reads "ACTIVE 0:00 · Places 0/8": the session's clock,
standing at zero for a player who has not swum; not a passage clock. The 92 MB film `route.mp4`
is beside them (not watched end to end by the lab).

**The free flights** belong on a tree that has 02's director in it, since "nothing asked" means
little where nothing could ask. `trial-bird-current` (05 `bec89c0` merged with 02 `64e189a`,
detached `513ab2f`; game `8ebe476d7d48470a`, served `ab856787850e0a8e`, verified), run
`focus-animals-free-01`:

| Step | Result as recorded | In the air | Passage clock | What the bus showed |
|---|---|---|---|---|
| `free-pteranodon` (three minutes, no aim) | **fail: a FALSE SUCCESS of the lab's own making** | 176 s, from the rock at 6.2 s, to 168 m | **none** (no `passage:start`; the block empty at every sampled frame) | `outing:start` (swim, steady) at 1.98 s, as the dolphin; `outing:aside` at 2.25 s; `craft:board` at 2.27 s; then nothing of an outing, an event or a passage to the end |
| `free-butterfly` | the same | 177 s, from the lighthouse at 5.4 s | **none** | the same order: 1.99, 2.27, 2.30 s |

So: **no unsolicited passage clock on free flight**, and 02's rule (an outing is set aside for a
body that asks nothing) held exactly. The lab's requirement `no-outing` counted the outing that had
begun 0.3 s earlier as the dolphin: the lab's mistake, not 05's or 02's. Replaced for flights by
`no-outing-aloft` (`e138b75`: from the boarding on nothing starts, moves on, resumes, is offered or
ends, no passage begins, and an outing already running is set aside within a second), and flown
again as `focus-animals-free-02` (harness `e138b75`, the same game and served build): **both
pass**, each with `bird-took-off`, `no-outing-aloft` and `no-passage-clock` (the Pteranodon 176 s
in the air, the monarch 132 s). What is left for 02 and 10 to judge is filed in `REQUESTS.md`
(17:56 EST): a `journey` load begins the day's current two seconds in, for a player who then only
flies, and the session's summary carries "outing 1: not finished" for them.

### 9.3 Sound and glass

No pinned integrated build exists, so these were played on each owner's tip and on 06's own two
trial trees (06 merged with 09, 01, 02, 03, 18 and 05; and 06 merged with 07), which are the
nearest things to one. They are rehearsals of the acceptance checks, not acceptance.

**Sound on 06's tip** (`fa2cdaa`, game `d1615cef1c63e245`, served `c4fb43d391e6c840`; run
`focus-sound-04`, harness `97df69a`):

| Step | Result | What was read |
|---|---|---|
| `sound` (`lab-sound`: three leaps with 06's probe; the listener's tape, the camera, the swimmer and the REAL mixer at every look) | **pass** | engine running, 51 audio files loaded, none missing; each sound on time (latest 0.6 ms). Six changes of the listener through the surface: the mixer was half way across 0.03 s later at the median, 0.05 s at the most (the lab's limit 0.4 s); the two disagreed at 0 % of 1,990 looks; the underwater bus's own gain went 0 to 1 |
| `mute` (`lab-mute`, with `--audio`: the sound really on) | **pass** | M: the host muted, the arcade engine's master gain 0.64 → 0, the engine's own `muted` true; M again: 0.64, false. The audio context running throughout |

**The sound-under finding of 2026-12-20, settled.** That day the lab reported the engine "under
water" at 19 % of the frames with the dolphin in the air. Replayed with the camera, the swimmer
and the mixer side by side: the game told the sound "under" at 2 % of the 127 looks with the
dolphin in the air, and at those looks the camera was 6 to 12 cm under the surface with the
dolphin 12 to 28 cm under by its own reference point; with the listener already OUT of the water
the mixer was still under at 0 % of them. So the old figure was **a bad comparison of the lab's
(the sound listens from the camera, and the lab had compared it with the swimmer) plus camera
submersion; not an audio fault.** Withdrawn in `REQUESTS.md` (18:29 EST).

**Glass on 07's tip** (`34a8366`, game `120d52b2996540e1`; run `focus-glass-03`, harness `97df69a`):

| Step | Result | What was read |
|---|---|---|
| `glass` (`lab-glass`: astra, enhanced, Astra Reference, original, Astra Reference again, each by its own button in the real menu) | **harness** (recorded FAIL; both failed checks are the lab's own mistakes) | every style reached; the page and the state agree on each; astra, enhanced and Astra Reference drawn by their own pass ("gpu": 11 passes, 11 regions; Astra Reference 17 regions), original by "css"; each button shown pressed; each choice in the saved progress document; five `ui:glass` events for five choices (07's fix of the doubled event holds); saved "reference" at the end. **Not valid: "captures the keys" and "holds the bay"**: the lab sent its keys straight to the window, where no interface can take them first and no person's key starts, and it read the sea's clock, which a held bay does not stop. Corrected (`40b005e`: `keysTo: 'focus'`; the card's `pauses` and the session's `playSec`) and played again as `focus-glass-04` (section 9.6) |
| `glass-restore` | **pass** | Astra Reference saved before the load: the game started in it, drawn by its own pass |
| `glass-restore-enhanced` | **pass** | the same for "enhanced" |

**The Naturalist** (06's trial tree at `8ccd12c`, game `41a47f5d8374e24e`, served
`d3d060f60c5fa116`; run `focus-naturalist-06trial-01`). A real complete set exists there: the
engine names its narrators as george and naturalist, six files of six for each, none missing.
02's whole outing was played by body with narration on and the Naturalist chosen (8 minutes;
the outing passed: every rest at least as long as its event). The run is recorded **FAIL, and that
is the lab's mistake**: it read the probe's list of sounds heard, which keeps the last 400, and
the two lines read in the first two minutes had left it (550 sounds were started). By the engine's
own voice state at every sampled frame, re-read from the kept samples: `voice.naturalist.start`
begun at 2.2 s (`outing:start` at 2.0 s), `.offer` at 102.4 s (the first `event:offer` at 102.4),
`.peak` at 276.1 s (275.8), `.glide` at 407.5 s (407.0); four lines begun, no fallback, the
original narrator read nothing. Corrected (`7b20c0d`) and played again as
`focus-naturalist-06trial-02` (section 9.6).

**The Pteranodon's glide beside the checkpoint of 2026-12-09** (`7de5276`, a separate detached
worktree `trial-bird-7de5276`, game `0dad649f6155109c`, served `dc33a3ac06a0d1ad`, flown with
today's `bird-route.mjs` by `--policies=05-bird`; run `focus-animals-glide-7de5276-01`). Set side
by side by `glide-compare.mjs` (kept on the box as `runs/glide-compare-7de5276-vs-bec89c0-01.md`):

| | `7de5276` | `bec89c0` | Difference |
|---|---|---|---|
| Started at | 150, 120, 330, 215°, 11.5 m/s, game date 2026-12-21 | the same | none |
| Wingbeats on the bus | 0 | 0 | |
| Wind met, mean m/s | 6.00 | 5.99 | 0.1 apart on average, 0.54 at the most, over 677 samples: **matched** |
| Airspeed, steady part | 11.87 | 11.87 | 0 |
| Sink, steady part | 1.16 | 1.16 | 0 |
| Time in the air / distance | 83 s / 506 m | 83 s / 506 m | 0 |

**Unchanged.** (05's own pair, `r20-glide-checkpoint-1` against `t-pteranodon-glide`, says the
same by the same tool: 11.88 against 11.87, sink 1.16 both, winds 0.29 apart.)

**Glass again, with the lab's two mistakes corrected** (`focus-glass-04`, harness `7b20c0d`; 07
`34a8366`, the same game, served `e797d371f99c3797`): every style reached, drawn, pressed and saved
as before, and **Astra Reference holds the bay: yes** (its card says `pauses`; the session's play
clock advanced 0 s in 2.4 s, twice; 8.6 s in 8.57 s once the menu was closed; the sea's own clock
ran on). The step is still recorded FAIL, on "captures the keys", **and that is a third mistake of
the lab's**: it judged "no steering" by degrees turned, and the dolphin was turning because the
shore was turning it (no bank at all; a steering key banks it 51 degrees at once). By the kept
samples Astra Reference took both keys: 0 kicks, 0 degrees of bank, the keys having gone to
`button[data-v=reference]`. Corrected (`744107f`: the bank is the measure) and played again as
`focus-glass-05` (section 9.6).

**What that run did find, and it is 07's:** under astra and under enhanced, with the menu open and
the focus on nothing (the body), **a Space reached the game**: one kick counted each time and the
dolphin went from 0.5 to 5.0 m/s behind the open menu (9.3 and 10.9 m; that is how it came to the
beach). D did nothing. In `arcade/ui/cards.ts` the key handler returns for Space without stopping
it unless the focus is on a button inside the layer. Seen again on 06's 06 + 07 tree below
(9.4 and 10.9 m). Filed for 07 (`REQUESTS.md`, 19:32 EST).

**Sound and glass in one build: 06's own 06 + 07 tree** (`06-sound-trial-07-20261221`, detached
`7b4fdb1`: 06 `69ed277` merged with 07 `34a8366`; game `e8fd8b821d19e11c`, served
`df5fb03388ac7d45`, verified; run `focus-glass-sound-0607-01`, harness `7b20c0d`). Not 10's pinned
build, which does not exist: the nearest thing to it.

| Step | Result | What was read |
|---|---|---|
| `glass` | **harness** (recorded FAIL on "captures the keys": the lab's turn measure again) | all four styles reached, drawn by their own pass, pressed, saved; Astra Reference's card pauses and the session's clock stands still; under it 0 kicks. Space under astra and enhanced: one kick each (07's, above) |
| `glass-restore` | **pass** | Astra Reference saved before the load: started in it, drawn by its own pass |
| `sound` | **pass** | six changes of the listener: the mixer half way across 0.02 s later at the median, 0.09 s at the most; disagreeing at 0 % of 2,019 looks |
| `mute` (sound on) | **pass** | master 0.64 → 0 → 0.64 |
| `pause` (`lab-pause`: sound on, Astra Reference saved, Escape opens the menu) | **pass**, 6 of 6 | the card pauses; the session's play clock ran 0.00 s in 2.4 s (the sea's 2.37 s); Space and D behind it: 0 kicks, no turn; **06's world bus 1 → 0, silent 0.3 s after the menu was seen open, while the master stayed at 0.64 and the music bus at 0.8** (a pause is not a mute); menu closed: the clock ran again and the world bus was back 0.33 s later |

Not covered by any of it: mute from 07's own Sound tile (the lab presses M); the Naturalist offered
in 07's settings (06 asked 07 for the control on 12-21: it is not built); how anything sounds.

### 9.4 Flight

**The S.6B's "turning timeout" of the 2026-12-09 baseline, classified** (from its kept samples,
`~/tidewater-store/work/09-lab/out/keel-baseline/fly-s6b/` on the box; nothing replayed). She took
off at 66 s and turned at about 5 degrees a second with 53 to 57 degrees of bank: at over 600 km/h
and full throttle, a circle of about 2 km radius. She came within 0.23 rad of the float's bearing
1,027 m out and overflew the float before the policy's own test for "lined up" (0.12 rad) was
met; the second circuit ran into the 120 s limit. No mishap, no stall: **a defect of 04's policy
`tw-fly-s6b` (it never slows her before turning in), not of the aircraft, and nothing to do with
the skim**, which was not in that build. Filed for 04 (`REQUESTS.md`, 17:56 EST). On 18's follow-up
the lab's own S.6B flight, which throttles back first, passed 8 of 8 on 12-20.

**The skim.** 18 said its skim build was ready at 16:49 EST. Pinned for the runs: the lab's trial
worktree `trial-flight-skim` (detached `5887dd7`: 18's tip `1cff5f0` and the red M.33 `34833f8`;
its game layer is 18's plus the red M.33's five files and nothing else; game `6b43ce88995243ba`).
Each step is 18's own script `wt-trace.mjs … m33 arcade skim --cadence=60 --sea=calm --stills`,
unchanged, on a frame clock of its own (the same hand on any machine: nothing here is a speed or a
frame rate), flown by the lab's `policies/lab-skim.mjs`, which reads 18's record by the limits 18
proposed. 18's own `ok` (nothing threw, nothing damaged) is not taken for the verdict: a pass that
never touched the water is a failure of a skim. Run `focus-skim-01` (harness `4380243`), on the
box's AMD card:

| Step | Result | 200 km/h: contacts, keel lowest m, most g | 280 km/h | What it shows |
|---|---|---|---|---|
| `skim` (the build's own M.33) | **pass**, 15 of 15 | 9, −0.43, 1.58 | 8, −0.36, 2.26 | still flying at all 13 named moments of each pass; no `craft:alight`, `craft:takeoff` or `craft:mishap` in any moment's bus; 04's stats unmoved; no damage; `skimOn` true; ended in the air |
| `skim-red` (the red M.33, filmed) | **pass**, 16 of 16 | 6, −0.40, 1.91 | 6, −0.38, 2.35 | the same; `m33-porco-rosso.glb` was the file loaded |
| `dive` (assistance off, ten degrees down at 280) | **pass**, 3 of 3 | | | `craft:mishap`, ended on the water, 04's mishaps 0 → 1: a steep dive is still 04's. Reported: a gentle touch with the assistance off was a skim (1 contact, flew on) |
| `wide` (200 km/h at 30, 120 and uneven frames; the Realistic preset; the S.6B at 314 and the M.C.72 at 311 km/h) | **fail: 38 of 39** | | | every brush still flying, nothing on the bus, no damage, 1 to 5 contacts, 1.63 to 2.48 g, **except the M.C.72: 2.65 g at the most** (the limit 2.6) with her keel's lowest reading 2.16 m under the surface. The limit is 18's for the M.33 at 200 and 280; holding the racers to it is the lab's extension: **for 18 to judge.** Reported, not judged: direct controls never touched; Breezy, Choppy, Storm: 1, 2, 2 contacts, 1.37, 2.48, 1.49 g, no arrival, no damage |
| `without` (`?flyWithout=skim`) | **control**, as expected | 0, 2.34, 1.41 | 0, 1.99, 2.27 | the layer as it was: held off the water, no contact, no `flight:skim` |
| `without-dive` | **control**, as expected | | | the dive is a mishap either way; and with the skim off the gentle touch with the assistance off is a mishap too |

The table's file was written after the flights by a corrected harness (`8b4f8bb`) from the six
kept records: the lab's wrapper had used a field name the table-writer keeps for itself, and the
writer broke. Nothing was flown again. Its "Build served" column therefore says "not checked";
the served build was checked before the first step of the original table and of
`focus-flight-02` on the same copy.

Looked at, four stills of `skim-red/flight/` (the lab's own eyes, the AMD card):
`19-pass280-side-touch.jpg`: white spray streaming aft along her waterline at 273 km/h, height
0 m. `14-pass280-brush.jpg`, `20-pass280-side-brush.jpg`: at 1 m and 0 m with no spray in the
frame (each taken a second and a half after its touch). `17-pass280-wake-behind.jpg`: looking back
at 286 km/h and 2 m, no wake that could be made out with confidence. Two things for 18 and 07,
neither a failed check: the strip under the wordmark reads "Macchi M.33 · alighting" while she
skims at 274 to 276 km/h; and the "alight here" marker's label is drawn over the flight strip in
two of the four. Whether the spray and the wake look right, and how a skim feels, are a person's
(the two films are there for it).

### 9.5 The acceptance set for an integration build, and its rehearsal

`scenarios/acceptance.mjs` (given to 10 in `REQUESTS.md` at 16:30 EST, before any integration
build exists): fifteen short checks, each proved on its owner's branch first, taking the build as
`--from=`:

```
L=/Users/lekan/Dev/tidewater-game/09-lab/tools/playtest/box.sh
$L scenario acceptance --from=<the integration worktree> --name=accept-<tag>-01          # the whole set
$L scenario acceptance --from=<…> --name=accept-<tag>-01 --only=alive,glass,sound,mute   # a part; the same name carries on a table
$L scenario acceptance --from=<…> --name=accept-<tag>-legacy-01 --flags=world=legacy     # the other world: a new name
$L scenario acceptance --from=<…> --name=accept-<tag>-01 --dry                           # what a half-played table holds; plays nothing
```

Steps: `alive` (the standing start and a tour by body), `glass`, `glass-restore`, `sound`, `mute`,
`pause`, `naturalist`, `flight`, `skim`, `swim-tour`, `swim-wall`, `swim-control` (a control),
`animal-choose`, `animal-free`, `animal-route`. The served build is hashed against the worktree
before the first step (a wrong build: exit 5). Exit 0 only if every step passed; 1 if one failed;
4 if nothing failed but something is unsettled; 6 if the harness itself broke. A feature or policy
not in the build, a SKIP, and a process that merely ended cleanly are never a pass.

**Rehearsed on 06's merged trial tree** (`06-sound-trial-20261220`, detached `8ccd12c`: 06 merged
with 09, 01, 02, 03, 18 and 05 as they stood on 12-20; game `41a47f5d8374e24e`, served
`d3d060f60c5fa116`, verified; run `acceptance-rehearsal-06trial-01`, harness `97df69a`; table
exit 1). It is an old merge of one owner's making, not an integration build: the table is a
rehearsal of the commands and of the classes, not an acceptance of anything.

| Step | Class | Cause |
|---|---|---|
| `alive` | **pass** (4 of 4) | the merged game loads, takes the standing start and is swum by body |
| `glass` | **not in this build** | the tree has no 07 (no `ui` state): said so, counted as unsettled |
| `sound` | **harness** (recorded FAIL) | the lab's judge: a wave uncovered the camera a second after the policy's last look at the mixer, and the lab judged a change it had no looks for. Corrected `1763a14`; replayed in `-02` |
| `mute` | **pass** | master 0.64 → 0 → 0.64 with the sound on |
| `flight` | **not in this build** | the tree has 18's first branch, not its follow-up (`?flyTrace`): `lab-flight` says SKIP |
| `swim-tour` | **not in this tree** | no 19 there (`deep-tour-keys.mjs` absent) |
| `animal-choose` | **fail** (cause not established) | 05's `bird-choose` "became nothing": at the Pteranodon's choosing spot (12, 0.43) the game offered the S.6B (berthed at 21, 1.78) at all 14 sampled frames within 4 m; the swimmer passed at 5.6 m/s. Either two offers in reach of one spot in the merged game, or 05's swimmer too fast on a tree with 01's swimming. Filed for 05 and 10 (`REQUESTS.md`, 18:29 EST) |
| `animal-free` | **harness** (recorded FALSE SUCCESS) | the lab's `no-outing` (section 9.2). Replayed in `-02` with `no-outing-aloft` |

Not rehearsed there (not in that tree, or added to the set afterwards): `glass-restore`, `pause`,
`naturalist` (played separately on the same tree: section 9.3), `skim`, `swim-wall`,
`swim-control`, `animal-route`.

### 9.6 Played again after a correction, and on the owners' later tips

Each of these is a new named run: a changed test or a changed build never carried on an old table.

**Swimming on 19's reworked routes** (`focus-swimming-05`, harness `7b20c0d`; the lab's pinned
tree `trial-deep-3532006`, whose game is 19's as 19 played it, game `8bb835f5d3ae2c7c`, served
`4953af82190ba895`, verified: the same game as `-04`; 19's policies from a frozen copy of
`63d79cc`). Table exit 1.

| Step | Result | First contact by the lab: m/s, degrees off the normal | 19's own figure | What it shows |
|---|---|---|---|---|
| `tour-keys` (captured; the video's stamp agrees) | **pass** | | | to 19.1 m and back; stone never nearer than 0.05 m, the bed 0.10 m |
| `tour-lean` | **pass** | | | to 20.5 m and back by a standing body |
| `impact-wall-fast` | **pass, with `fast-impact:7`** | 8.99, 26 | 8.16 m/s | **the fast impact, flown at last**: held against the ruined wall for 9.2 s, 8 touches, never inside. Closes the finding of section 9.1 |
| `glance` (19's oblique route, cruising) | **harness** (recorded FALSE SUCCESS: the lab's `got-away`) | 3.97, 31 | 4.88 m/s, 28° | met on the slant, slid 7.2 m in two seconds, ended 23 m from its last contact and not touching. The lab asked for half a metre of water to stone; the game reports 0.35 m at the most inside a structure's box. Corrected `4879ba6`; replayed as `-06` |
| `glance-fast` (on the burst) | **harness** (recorded FALSE SUCCESS: the lab's speed) | 6.75, 56 | 7.78 m/s, 36° | the lab read the 0.3 s before the touch, while the burst was still gathering; the dolphin's own speed in the frame before the touch was 7.78. Corrected `4879ba6`; replayed as `-06` |
| `glance-steer` (the turn held into the wall) | **pass** | 5.1, 33 | 5.1 m/s, 23° | slid 16.3 m along it; never inside; away |
| `glance-lean` (a standing body) | **pass** | 5.23, 67 | 5.33 m/s, 38° | slid 19.3 m; never inside; away |
| `glance-corner-lean` (a standing body into the inside corner) | **pass** | 5.38, 65 | 5.41 m/s, 49° | 46 touches in the corner, never inside, 0.53 m over the bed at the least, away |
| `glance-slow`, `glance-corner` | **not judged** (19's own SKIP: met 11° and 1° off the normal, not an oblique meeting) | | | unsettled, not a pass |
| `impact-oblique-a` (the lab's own line) | **not judged** (the lab's SKIP: 73° off the normal) | 5.13, 73 | | 19's routes are the ones to go by now |
| `getaway` | **pass** | | | 37 m from the column, not touching |

The lab's angle is the path over the 0.3 s before the touch against the stone's normal; 19's is the
simulation's own velocity at the touch, and is the better figure. They differ by 3 to 29 degrees
and agree in every run on whether the meeting was oblique.

**The Naturalist again** (`focus-naturalist-06trial-02`, harness `7b20c0d`; 06's trial tree, the
same game and served build as before): **pass.** Lines begun, by the engine's own count:
`voice.naturalist.start` at 2 s, `.offer` at 102 s, `.peak` at 267 s, `.glide` at 399 s, each at
its moment on the bus; four expected, four read by the Naturalist; the original narrator read
nothing; fallbacks counted by the engine: 0; 02's outing finished by body. How the voice sounds is
a person's.

**The acceptance rehearsal again, the three steps whose tests had changed**
(`acceptance-rehearsal-06trial-02`, harness `7b20c0d`; the same tree and served build; exit 1):
`sound` **pass** (the mixer 0.04 s behind the listener at the most); `animal-free` **pass**
(`bird-took-off`, `no-outing-aloft`, `no-passage-clock`; 176 s in the air); `animal-choose`
**fail, as before**: "became nothing" (offered s6b, scull, mc72, scull, s6b, scull, mc72, rowboat,
m33, rowboat; the Pteranodon never). Seen twice now on that tree; with 05 and 10.

**19's two oblique routes again, with the lab's two measures corrected** (`focus-swimming-06`,
harness `4879ba6`; the same game, served build and policies as `-05`; exit 1):

| Step | Result | First contact: m/s, degrees off the normal | What it shows |
|---|---|---|---|
| `glance` | **pass**, every fact | 5.08, 50 (19's own: 37°) | met on the slant, slid, never inside, 21.6 m from its last contact nine seconds on, not touching, no stone within reach |
| `glance-fast` | **fail: a FALSE SUCCESS, and this time a real one** | **6.55**, 44 (19's own: 6.55 m/s, 20°) | 19's policy says PASS; everything held (5 touches, never inside, away), **but the burst had not built: she met the wall at 6.55 m/s, under the 7 the table asks of a "fast" meeting.** In `-05` the same route on the same build arrived at 7.78 m/s (the dolphin's own speed in the frame before the touch). So the fast oblique meeting was flown at speed once in two tries; the route does not arrive fast every time. For 19 (its own SKIP rule for a slow arrival is on `deep-block-wall-fast`, not on this route) |

**The ordinary flights on the skim build** (`trial-flight-skim`, game `6b43ce88995243ba`):

| Run | Served | Result | Cause |
|---|---|---|---|
| `focus-flight-02` (harness `4380243`) | `7139ee497a605e37`, verified | **harness** (all four recorded FAIL on `look` alone) | the lab's limit on the camera's way back from a free look was 15 degrees in ONE FRAME whatever the frame's length. In each flight one frame was of double length (33 ms: the loaded box, capturing) and turned 16.3 to 16.4 degrees at the very rate (480 to 490 °/s) at which its 16.7 ms neighbours turned 8: no jump. Take-off framing, pitch and bank ripple, views, the soft arrival: all yes, in all four. Corrected `d34ed4a` (a rate: 900 °/s, which is 15 degrees in a sixtieth of a second) |
| `focus-flight-03` (harness `d34ed4a`) | the same | **pass: M.33, the red M.33, S.6B, M.C.72 each 8 of 8, captured, every video's stamp agreeing with its record** | on the picture through the take-off (never off it); pitch and bank reversals even; C steers nothing, the view goes 250 to 254 degrees round and is back in 0.4 s; V cycles the three views; `craft:alight` with `hard: false` at 147, 146, 221 and 224 km/h, no mishap. **These four were flown under the ORIGINAL limit, not the corrected one**: the trial tree carries the lab's own `lab-flight.mjs` as it was when the tree was made, and the runner let a game tree's copy of a policy override the harness's. No frame was dropped this time (8.3 to 8.5 degrees in a frame at the most), so they pass the stricter reading. The runner is corrected (`acd1141`: an older copy of one of the harness's own policies that the game tree never changed no longer overrides it); no other run of the day was touched by it (only the lab's own trial trees carry `lab-*` policies, and the others were played at the harness they were made from, or with an owner's policies) |

So the skim build flies its ordinary flights as 18's follow-up did on 12-20, and the skim's own
table stands as in section 9.4.

**Glass a third time, clean** (`focus-glass-05`, harness `744107f`; 07 `34a8366`, game
`120d52b2996540e1`, served `e797d371f99c3797`, verified): **pass, 12 of 12.** All four styles
reached, drawn by their own pass, pressed and saved; Astra Reference captures the keys (0 kicks, 0
degrees of bank, the keys having gone to its own button), holds the bay (the card pauses; the
session's clock 0 s in 2.4 s, twice) and lets it go (5.07 s in 5.07 s). Reported, and 07's: Space
under astra and enhanced with the focus on nothing, one kick each (9.3 and 10.9 m): the third run
to show it.

**And on 06's 06 + 07 tree** (`focus-glass-sound-0607-02`, harness `744107f`; game
`e8fd8b821d19e11c`, served `df5fb03388ac7d45`): `glass` **pass, 12 of 12**; `pause` **pass** again
(world bus 1 → 0 with the master at 0.64, and back).

### 9.7 The lab's own mistakes of the day

Thirteen recorded failures, or tables, of 2026-12-21 were wrong because the lab was. Each is kept
as recorded, named where it is cited, corrected in the commit given, and held by a planted case in
`tools/playtest/tests/lab-facts.mjs` (59 cases; in the one check command) where a case can hold it.
None was reported to an owner as the owner's.

| What the lab did | Where it showed | Corrected |
|---|---|---|
| read "came back up" from the run's last sample | `focus-swimming-03/tour-keys-expert` | `58a8726` |
| took "no stone within reach" (no number) for a missing reading | `focus-swimming-03/bed`, `/getaway` | `97df69a` |
| counted, as an outing in free flight, the one 02 begins as the dolphin and sets aside at the boarding | `focus-animals-free-01`, `acceptance-rehearsal-06trial-01/animal-free` | `e138b75` (`no-outing-aloft`) |
| sent keys straight to the window, where no open menu can take them | `focus-glass-03/glass` | `40b005e` (`keysTo: 'focus'`) |
| read the sea's clock for the bay's | `focus-glass-03/glass` | `40b005e` (the card's `pauses`, the session's `playSec`) |
| judged "no steering" by degrees turned (the shore was turning the dolphin) | `focus-glass-04/glass`, `focus-glass-sound-0607-01/glass` | `744107f` (the bank) |
| judged a change of the listener that came after its last look at the mixer | `acceptance-rehearsal-06trial-01/sound` | `1763a14` |
| read who had spoken from a list that keeps the last 400 sounds | `focus-naturalist-06trial-01` | `7b20c0d` (the engine's own voice state) |
| used, in its own wrapper's result, a name the table-writer keeps for itself; and a broken table-writer exited 1 like a failed step | `focus-skim-01` (no table until rebuilt) | `8b4f8bb` (and exit 6) |
| limited the camera's return in degrees per frame whatever the frame's length | `focus-flight-02`, all four | `d34ed4a` (a rate) |
| read a contact's speed from the 0.3 s before it | `focus-swimming-05/glance-fast` | `4879ba6` (the frame before the touch) |
| asked for half a metre of water to stone where the game reports 0.35 at the most | `focus-swimming-05/glance` | `4879ba6` |
| let a game tree's older copy of a lab policy override the harness's own | `focus-flight-03` (a pass, under the older limit) | `acd1141` |

And two of 2026-12-20, withdrawn today: the sound's "under water" figure (the lab had compared the
mixer with the swimmer, and the sound listens from the camera), and the question put to 07 about
Escape (the lab had read a closed menu as open).

What the pattern says, for whoever uses the harness next: a first run of a new check is a test of
the check. Read the owner's own figures beside the lab's before calling a failure theirs.

### 9.8 What is left

**Found, and with its owner** (all in `COORDINATION/REQUESTS.md` of 2026-12-21):

| Owner | What | State |
|---|---|---|
| 19 | the "fast" wall route arrived at 5 m/s | closed: 19 reworked it; flown at 8.2 m/s and held (`focus-swimming-05`) |
| 19 | `deep-glance-fast` does not arrive fast every time (7.78, then 6.55 m/s) | open, for 19 |
| 07 | Space with the focus on nothing reaches the game behind an open menu (astra, enhanced; three runs, two builds) | open, for 07 |
| 18 | the M.C.72's brush at 2.65 g against a 2.6 the lab extended to the racers, her keel reading 2.16 m under; the strip reading "alighting" in a skim; the alight marker's label over the flight strip | open, for 18 to judge |
| 05, 10 | on 06's merged tree the body-chosen Pteranodon never came on offer (the S.6B was offered at its spot), twice | open |
| 02, 10 | a `journey` load begins the day's current two seconds in, for a player who then only flies | open, a question for 10 |
| 04 | `tw-fly-s6b`'s approach test (the S.6B "timeout" of 12-09) | open, for 04 |
| 10 | the acceptance command set | given; no integration build yet |

**Not played, and why:**
- **Real Sound and Glass acceptance on a pinned integrated build, and both worlds in the
  integration tree:** there is no integration branch or worktree (none on the Mac, none on the
  remote, no status file from 10). What stands in for it is above: 06's own two trial trees.
  Moanara is on no game branch the lab could find merged with any of today's work.
- **Mute from 07's Sound tile, and the Naturalist chosen in 07's settings:** the first is not
  checked (the lab presses M); the second control is not built (06 asked 07 for it today).
- **The Keel baseline with today's harness** (`keel-followup-01`, 22 steps): never started. It is
  history beside the current branches; an hour and a half of the box's card that today went to the
  owners' current work.
- **`focus-animals-02`** of 12-20: superseded by `focus-animals-03` on 05's later tip; never started,
  and not to be resumed (a different build).
- **Uncontended performance:** nothing here is a timing. Every frame rate in every table is the
  box's, shared; the integration session's own runs are the ones for that.

**For a person** (added to `HUMAN_TEST_ADDITIONS.md`): how a skim feels and whether its spray and
wake look right (`focus-skim-01/skim-red/flight/film-chase200.mp4`, `film-chase280.mp4`); how the
Naturalist sounds; whether a world that falls silent behind Astra Reference's menu and comes back
a third of a second after it closes sounds right; whether the monarch coming to the ground thirteen
times in three aimless minutes (one of two such flights) is how it should wander; the four glass
styles by eye.

**To carry on:**

```
cd /Users/lekan/Dev/tidewater-game/09-lab
H=$(git rev-parse --short HEAD); F=~/.local/state/posepuppet/lab-harness/$H        # a frozen copy of the harness for a series
[ -e "$F" ] || { mkdir -p "$F" && git archive HEAD tools | tar -x -C "$F" && printf '{"head":"%s","branch":"game/09-lab (frozen copy)","uncommitted":0,"subject":"frozen harness for a series of runs"}\n' "$(git rev-parse HEAD)" > "$F/.lab-source.json"; }
export TW_LAB_FETCH=$PWD/.local/box
$F/tools/playtest/box.sh scenario acceptance --from=<10's integration worktree> --name=accept-<its tag>-01      # when there is one
$F/tools/playtest/box.sh scenario focus-swimming --from=<a pinned tree of 19's next tip> --name=focus-swimming-07 --only=glance-fast   # when 19 has looked at it
$F/tools/playtest/box.sh scenario baseline --from=00-keel --name=keel-followup-01                                # the historical baseline, if wanted
```


## 10. Making a failure meaningful, and the first pinned candidate (2026-12-24 and 25)

Lekan's brief of 2026-12-23 for 09 ("Playtest Lab · make a failure meaningful"): audit the acceptance set and every
policy it requires for obsolete interface selectors, false positives and skips treated as passes; retire
`lab-naturalist` as a production acceptance test; reach the default interface through its real frame; one deliberate
failure for each risky gate, with recovery on real code; a split table (passed, failed, skipped, blocked, unrun, needs
a person); keyboard, seated, standing, expired and interrupted sessions in one build; and acceptance only on a
candidate pinned by 10. The harness was built on 2026-12-24 against 07's combined trial folder (a rehearsal: never a
result about a candidate). 10 pinned **candidate A** (`65368d37`) on 2026-12-25 at 00:19 EST; what was played on it
is in 10.7 on.

Everything of sections 1 to 9 is HISTORICAL from here: those tables were played on owners' branches and trial trees,
with the first version of the acceptance set, and are kept as they were. None of them is current acceptance.

### 10.1 The audit: what the set of 2026-12-21 could no longer tell

Read against the owners' handoffs of 2026-12-22 and 23 (`COORDINATION/REQUESTS.md`) and the code of 07's Astra host
(`src/arcade/ui/astra-ui/host.ts`, `game.ts`). Each row is a way the old set could have called a wrong build right,
or a right build wrong.

| Step of the old set | What was wrong with it on a build of 2026-12-23 or later | What was done |
|---|---|---|
| `naturalist` (`lab-naturalist`) | The build has one narrator and no choice of one (06, `2de0df4`): the policy can only say SKIP, so the table could never settle, and narration went unjudged | Retired from acceptance. In its place: `lab-narration-off` and `lab-narration-missing` (10.4) |
| `glass` (`lab-glass`) | It looks for the earlier interface's controls (`[data-id="glass"] .ba-seg button[data-v=…]`, `[data-ctl="glass"] …`, a "Settings" tile) and reads `data-ba-glass-draw` on the page, which under Astra's interface is "css" whatever is drawn (07 holds its own compositor off there). It presses by `element.click()`, which reaches an element whatever lies over it | Retired from acceptance. `lab-frame.mjs glass` chooses each style by its own radio with a real press, and compares the pictures (10.3) |
| `glass-restore` (`lab-glass-restore`) | It saves Astra Reference and passes when the game starts in it. Astra Reference is now what a save with NO style starts in: the check could not fail | Retired from acceptance. The reload in `lab-frame.mjs glass` is on Enhanced, which is not the default; `lab-glass-restore-enhanced` stays |
| `mute`, `pause` (`lab-mute`, `lab-pause`) | Both pass against Astra as they are (07, 2026-12-23). But both press M and Escape by dispatched events, neither touches a control, and both load the game with `soundAuto` (06's switch for automated play: a sound context opened at once, not by the player's first press) | Kept, as readings of the mixer. The controls themselves, with no sound flag in the address, are `lab-frame.mjs sound` |
| `skim` (`lab-skim`) | It holds the limits 18 proposed on 2026-12-21 and withdrew on 2026-12-22 (never over 2.6 g, no damage, a dry near miss at a metre and a half, the strip never reading "alighting"), and reads the `skim` piece, in which she is placed in the air. 18's piece is now `water`: a real take-off, contact required | Superseded by `lab-water` (18's own script unchanged, read by the lab). `lab-skim.mjs` stays to read the flights of 2026-12-21 |
| `swim-wall` (`deep-block-wall-fast` with the lab's `fast-impact:7`) | 19 withdrew four of its own passes on 2026-12-22: the first touch had been other stone, metres from the wall. Its route now says SKIP when the first touch is not at the wall or not fast | Kept. A SKIP is sorted as skipped, never passed (the lab's player has always classed it so); the lab's `camera-clear` reads `deep.cam.eye`, which is the eye itself on a copy of 19 from `2a715bc9` on (candidate A has `21f623fd`) |
| every step | The set went straight to the bay (`noCamera` skips Today by design), so nothing a player does first was ever played: Today, the launch, Pause, Finish | The `frame-` steps open on Today and use its controls |
| every step | Nothing said which world a run was played in but the address | `lib/world.mjs`: read from the page; `--world=` holds each step to it |
| the runner (`scenario.mjs`) | A scenario's own check that "could not be judged" did not unsettle the table: with every step passing, the exit status was 0 | Such a check now leaves the table unsettled (exit 4) |

Not wrong, and checked: a policy's own SKIP has always been classed `unavailable` by `play.mjs` (exit 4) and never
counted; a step whose policy is not in the tree is "not in this tree"; a clean process exit alone has never been a
pass since 2026-12-20.

### 10.2 Old failures set against newer handoffs, before anything is assigned

| Recorded as open on 2026-12-21 | What the owner has said since | Where it stands |
|---|---|---|
| 19: `deep-glance-fast` passed a meeting at 6.55 m/s | 19, 12-22 14:50 and 17:58: fixed in the route (`speedIn` at least 7 m/s at that contact, and at the wall); a third of plays are SKIPs by design | Closed as a finding. The lab holds no limit of its own beyond 19's |
| 07: a Space with the focus on nothing kicks the dolphin behind an open menu | 07, 12-23: under Astra every key goes to the frame first and none pressed in a menu reaches the game | Asked of the build again in `lab-frame.mjs keys`, with real keys |
| 18: the M.C.72's 2.65 g against a 2.6 g limit; her keel 2.16 m under; "alighting" at 275 km/h | 18, 12-22 18:24: the limit is withdrawn; the keel figure was read against a level that is gone; the strip is fixed | Closed: the lab no longer holds 18's withdrawn limits |
| 05 and 10: the Pteranodon never offered on 06's merged tree (the S.6B offered instead) | 05, 12-22 12:22: the game's, and 05's; mended on 12-20 (`70dc76c`, `14467c7`), after the copy of 05 in that tree | To be seen on the candidate: `animal-choose` (in the bay) and `frame-roster` (Astra's roster) |
| 02 and 10: an outing begun for a player who only flies | 02: the outing is set aside at boarding (`outing:aside`) | Reported by `frame-roster`, not judged |
| 06 (12-23 05:22): `bird-free-butterfly` fails on 05's final tip ("in the air only 84 s of 180") | 05's answer of 12-22 to the same policy: its synthetic body's arms coming down are wings drawn in, and a monarch with its wings in near the ground settles, as built | The policy's hand, by 05's word. The acceptance set flies the Pteranodon's twin, which passes. A monarch free flight that asks what the animal is built to do is still owed by the lab |
| 06 (12-23 03:16): five underwater checks fail when 09's tree is merged with 19's | 19: its own offline player, fixed in `ea38d9b6`; 09 has nothing to change | Closed |

### 10.3 What the harness can do now

`tools/playtest/README.md` ("Accepting an integration build") is the manual; each file's header says what it judges.

- **`policies/lab-frame.mjs`**: the default interface from outside the page. Every press is a real pointer press at a
  point on the screen and every key a real key to whatever has the focus; what is judged is the game's own state.
  Thirteen parts: `today`, `keys`, `glass`, `sound`, `release`, `lock`, `roster`, `providers`, `expire`,
  `interrupt`, `denied`, `returning`, `slow`. A build whose default interface is not Astra's frame fails every part.
- **The start screen is not pressed.** The engine's own start overlay is stood down under the arcade's interface
  (`display: none`): a player cannot press it, and the interface comes up by itself. The lab's first version clicked
  it by script, as 07's own check does; it now leaves it alone, and a build that needed the scripted click would fail.
- **The four styles' pictures.** The water under the glass differs from itself by 4.5 to 5.5 levels of 255 in half a
  second (measured on the box), and Astra's styles differ in the depth of their refraction (3, 6.5, about 9 and
  about 12.5, read in its package): over live water two neighbouring styles could not be told apart. A fixed test
  picture is put under the glass through 07's own `remount`, each style is drawn over it by Astra's real renderer, and
  every two styles must differ by more than three times what either differs from itself. The live bay is put back.
- **Sound through the controls that exist.** Astra's play display shows its Sound control only while the sound is
  off, and for a moment after a change: with the sound on there is nothing there to press. So: M mutes; the control
  then shown is pressed (the sound comes back); pressed again while it still shows (it mutes: click-to-mute); and
  Settings · Sound's own switch is pressed both ways. The address carries no sound flag.
- **Pointer lock.** A headless browser grants none: asked of a blank page with a real press it answers
  "WrongDocumentError: The root document of this element is not valid for pointer lock" (the Mac's Chrome and the
  box's alike). So `release` judges what does not need it (after a press on the open water the first Escape
  releases and does not pause; the second pauses), and `lock` runs in a browser with a window (`--headed`; on the
  box under `xvfb-run`), where the press must lock the pointer to the game's canvas.
- **Which world.** `lib/world.mjs` reads the engine's own layout object in the page (2048 m: the original island;
  8192 m: the Moanara Isles) and counts the Moanara files the page was given. `--world=` on a scenario holds every
  step that can read it to that world.
- **A production-shaped build.** `production.mjs` copies the fingerprinted game, builds it once in the copy (the
  game's config writes its assets beside its source whatever output folder is named, so neither a candidate nor a
  fingerprinted copy is ever built in), serves `dist/` as plain files, and plays parts of `lab-frame` on it. A
  missing file is a 404 there; on a dev server it is the page itself with status 200 (10's finding), which is also
  why `lab-frame` now looks at what came back for each model and sound and not only its status.
- **A missing provider.** `tests/make-missing-provider.sh` makes a disposable copy of a tree with one owner's module
  file left out (the arcade layer finds modules by file name: no file, no provider); `scenarios/providers-missing.mjs`
  must then fail.
- **Measuring.** `policies/lab-perf.mjs` and `scenarios/measure-frame.mjs`: cold and warm start, frame pacing with
  the interface up at the screen's own density, through menu changes and remounts and with no interface, input
  latency, heap. A measurement only on the Mac, alone.
- **The split table.** `split.mjs` sorts every step of the tables it is given, and every item of the brief
  (`scenarios/_ids.mjs`), and lists what needs a person. `inventory.mjs` says what evidence is still there.

### 10.4 Narration: what the lab checks, and what it does not

The lab checks three things, on the route a player gets:

1. **Narration saved Off stays off** (`lab-narration-off`): through a whole outing by body the engine's own state says
   off at every look and begins no line.
2. **A missing recording is silence, and nobody else reads** (`lab-narration-missing`): with every address under
   `/audio/arcade/voice/` refused to the page and narration saved On, the engine must count cues as unread for want
   of their recording (which shows a line was wanted), begin no line, and be given no other file that could be a
   voice.
3. **No other narrator is asked for**: every narration file the page requests is listed in each record.

**It does not assert which recordings the narrator's lines are** (the identity of the six loaded buffers), nor that a
line is read aloud when narration is on. The brief asked for both ("assert real loaded David buffers"), and this is
the lab session's own decision, not an oversight: by 06's record the six recordings were made with a voice model
fitted to a reference recording, and their redistribution rights are unconfirmed; nothing in the record shows that
the person whose voice the reference is agreed to it. The lab therefore does not make a build's health depend on that
voice being the one heard. 10 took the same position for candidate A ("did not test, compare or vouch for them").
Lekan can overrule this. 06's own harnesses exist for exactly those checks (`make/harness/narration-startup.mjs`,
`narration-returning.mjs`, `sound-narration.mjs`); the lab did not run them.

### 10.5 Real tapes on the final 01, 03 and 05 detectors (G046)

Trial worktree `trial-profiles-20261224` (the lab at `97c9dd86` merged, on no branch, with 19 `21f623fd` carrying 01,
03 `ec0ec280` and 05 `eaa3b786`; detached `2979b34e`). The private tapes were read where they are; only counts were
printed (`evidence/tapes/` in the run folder). Detectors in that tree: kick v2, stroke v2, 01's legs, 05's flap.

| Tape (a real person) | Detector, as the game configures it | Observed | Target | The regression line (2026-12-09) | What it means for a player |
|---|---|---|---|---|---|
| leaning forward and back | kicks (dolphin) | 0 | 0 | 0 | nothing |
| leaning left and right | kicks (dolphin) | 0 | 0 | 0 | nothing |
| leaning forward and back | strokes (rowing) | **1** | 0 | 1: no worse | a rower who rocks at the catch without pulling can be given one stroke: a short push of the boat, once |
| leaning left and right | strokes (rowing) | 0 | 0 | 0 | nothing |
| six pulls with rests, standing | kicks (dolphin) | **3** | 0 | 3: no worse | only if a player makes rowing pulls while they are the dolphin: three kicks nobody meant |
| about 24 quick strokes, from the knees up | kicks (dolphin) | **18** | 0 | 18: no worse | the same case, worse at speed: a kick for three strokes in four |
| six pulls with rests | kicks while rowing (torso only) | **2** | 0 | 2: no worse | the boat does nothing with a kick, but the session's kick total counts them whoever the player is (03's own note in `craft/row/boats.ts`): two kicks on a rower's record that were never made |
| about 24 quick strokes | kicks while rowing (torso only) | **4** | 0 | 4: no worse | the same |
| six pulls with rests | strokes (rowing) | 6 | 6 | at target | every pull counted once |
| about 24 quick strokes | strokes (rowing) | 24 | 24 ± 1 | at target | every stroke counted |
| arms beaten as wings | kicks (dolphin) | **1** | 0 | 1: no worse | a player who flaps while they are the dolphin gets one kick |
| arms beaten as wings | strokes (rowing) | 0 | 0 | at target | nothing |
| the two leaning and the two rowing tapes | wing beats | 0 each | 0 | at target | no accidental flapping from leaning or rowing |
| all five | hops (01's legs) | 0 each | 0 | at target | no accidental hop |
| a person standing still | kicks, strokes | 0, 0 | 0 | at target | nothing |

17 lines at target, 6 known misses, **no regression**: the six misses are the six of 2026-12-09, each exactly at its
recorded figure, on detectors that have since changed owners' hands. They are detector misses with a named
consequence, not failures of the build; whether each matters is a person's to weigh (the two "kicks as the dolphin
while making rowing pulls" cases need a player doing the wrong activity's movement).

New and reported, with no target: on the one real tape of arms beaten as wings, 05's flap detector (as the animals
configure it before a wing calibration) counts **1** beat. Counted from the tape's own landmarks by the lab (both
wrists rising above the shoulders and coming down again), the tape holds 2 such beats in 25.6 s. Two beats is too
little to judge a detector by: a tape with a real run of wing beats is needed (Lekan's own recordings, through
`intake.mjs`), and 05's request of 2026-12-09 for a tape regression of the flap detector is still open for that reason.

The recordings stay private: `intake.mjs` writes landmark tapes only, outside every worktree, and nothing of a tape is
printed but counts.

### 10.6 Rehearsals of the new checks (07's combined trial folder; NOT a candidate, and not acceptance)

Played on the box against `07-glass-trial-20261223` (a plain folder of every lane's tip of 2026-12-23 with 07's
working files; game `16fbcb38fa7bdd72`, each served build verified byte for byte), to find the lab's own mistakes
before a candidate was spent on them. The original island only: that folder has no other world.

| Run (`09-lab/.local/box/<run>/`) | Harness | What it showed |
|---|---|---|
| `frame-dev-01` | `bb6c21f1` | the lab's own: the Paused page's Resume is not found by its accessible name (found by what it shows since) |
| `frame-dev-02` | `6f22dbd6` | `today` 11 of 11, `keys` 10 of 10, `roster` 6 of 6. Four things of the lab's own: the start screen was clicked by script (a player cannot see it); the sound part looked for a control that is not shown while the sound is on; two neighbouring styles could not be told apart over moving water; `providers` was asked of an address with `noAudio`, where the sound seam is closed and Astra rightly says so |
| `frame-dev-03` | `ca176b4c` | the table below |

`frame-dev-03`, fifteen steps:

| Step | Result | What it said |
|---|---|---|
| `today` | pass, 11 of 11 | Today up by itself with nothing pressed, the bay held (clock 0.2 s); "Swim" launches; one Space one kick; Pause holds; Resume; Finish asked once; Done to Today |
| `keys` | pass, 10 of 10 | Space, D, C and W held two seconds on Today, Paused, Settings, and with the Music slider in focus: no kick, no bank, the clock still |
| `glass` | pass, 17 of 17 | four styles by their own radios; over the fixed picture every pair differs (0.83 to 4.96 of 255 a colour; each style against itself 0 to 0.11); Enhanced restored after a reload |
| `sound` | pass, 15 of 15 | M: master 0.48 → 0.003; the control then shown ("Sound off") pressed: back to 0.468; pressed again while it read "Sound on": muted; Pause: world bus 1 → 0.009 in 0.5 s with the master at 0.48; Settings · Sound's switch both ways; narration saved Off: no line |
| `release` | pass, 7 of 7 | after a press on the open water the first Escape releases ("released") and does not pause; the second pauses |
| `lock` | pass, 9 of 9 | in a browser with a window (under `xvfb-run`): the press locks the pointer to the game's canvas, `flight.locked` true; Escape gives it back without pausing. Reported: at the float with the engine stopped the aim did not move under the locked pointer |
| `roster` | pass, 6 of 6 | Pteranodon and Butterfly offered by name; launched as `pteranodon`; its model given; no passage clock. Reported: the director starts an outing and sets it aside (`outing:start`, `outing:aside`) |
| `providers` | pass, 4 of 4 | Astra's list of what is missing is empty with the sound on |
| `expire` | **FAIL** | a Dip, swum by a keyboard player who only kicks: the countdown reached zero at 240 s and 151 s later the outing was still under way, phase "easy", nothing said |
| `interrupt` | could not be judged (the lab's limit) | a headless browser does not take the focus from a page when another tab is brought forward (played in a browser with a window since). Closed mid-outing and opened again: Today, no outing under way, the save readable, a new outing takes a key |
| `denied` | FAIL: **the lab's own mistake** | it asked for the body's source to be "none"; the body layer says source "camera", phase "denied", which is the game knowing it was refused (corrected). Reported: after the refusal no sentence about the camera is on the page, and Astra's way of playing reads "Full body" |
| `returning` | pass, 8 of 8 | an older save's glass style, levels and narration Off shown; nothing rewritten by opening the game or its settings; a finished outing only added to it |
| `slow` | pass, 6 of 6 | processor four times slower: 17.9 → 5.8 frames a second on the shared box; five keys, five kicks; Pause and Resume as they should. Reported: the session's play clock ran 5.1 s in 9.6 s |
| `control-port`, `control-legacy` | controls, behaved | asked for by address, neither interface is the default: both fail the gate, as they must |

Two of these are about the game and are told to owners only as rehearsal findings, to be seen again on the candidate
(10.7): the countdown standing at zero, and what a player is told after the camera is refused.

### 10.7 Candidate A: first contact (2026-12-25, a partial table under a "pre" name)

10 First Light pinned **candidate A** on 2026-12-25 at 00:19 EST: commit `65368d370d25709222c031a4e16ba7ca15dfceaa`
(on no branch; `refs/first-light/candidate/A-20261224`), folder `10-candidate-A-20261224`, every owner's committed
tip of 2026-12-24 14:14 EST unchanged with the Moanara branch merged: 19 `21f623fd` (carrying 01 `cd3e34e7`), 02
`64e189a6`, 03 `ec0ec280`, 18-flight-polish `27abede6` (carrying 04 `45b93625`), `asset/m33-porco-rosso`
`34833f8a`, 05 `eaa3b786`, 06 `6462e0b2`, 08 `a5b6b7fa`, 09 `85e4d576`, 07 `24986a9d`, archipelago `aa4cfad7`.
The lab reads that folder and never writes into it. Its game layer fingerprints as `b00f9f7588956bd3`, the figure in
10's own manifest; the copy on the box (1,573 files) verifies byte for byte, and every step below was refused unless
the server's bytes matched it. The harness in A is the lab's at `85e4d576`; the lab's later commits are played OVER A
from frozen copies of the lab's own worktree (`--from=<the candidate folder>`), as 10 asked.

Where things could be played: the box only, by its Wi-Fi address (`TW_BOX=box-wifi`; the wired one is down). The Mac
had 5 GiB free, under the 8 GiB game-run limit: nothing was run there, and the limit was not touched.

`accept-A-20261224-moanara-pre-01` (harness `13e53c0c`; seven steps, the ones that had never been run; the Moanara
Isles, read in the page as an 8192 m domain with its coast file given). It is a partial table and is kept as it was
played; the full tables are 10.9.

| Step | Result | What it said |
|---|---|---|
| `frame-providers` | pass, 7 of 7 | Astra's list of what the build lacks is empty; all eighteen state blocks of a complete build are there (01 verb · 02 current, outing · 03 row · 04 fly · 05 bird · 06 audio · 07 ui · 08 bay · 18 flight · 19 deep, ruins); the sound engine running; twenty module files given to the page |
| `frame-interrupt` | could not be judged: **the lab's own limit** | a browser with a window keeps a driven page in front just as a headless one does. Corrected (10.8). Closed mid-outing and opened again: Today, no outing under way, the save readable, a new outing takes a key |
| `frame-denied` | pass, 7 of 7 | at the plain address the game opens on Today by itself; "Full body" asked for; the browser asked for the camera once and refused; the body layer says "camera, denied"; the game still played by the keyboard. **Reported:** after the refusal no sentence about the camera is anywhere on the screen, and Astra's way of playing reads "Full body" |
| `production` | FAIL: **the lab's own mistake** | the copy built is the fingerprinted source (1,573 files); it builds; `dist` is 402 files, 178 MB, fingerprint `58932cd639503ed6`; on it `providers` 7 of 7, `today` 13 of 13, `returning` 10 of 10, in the Moanara world. The one file "missing" was the lab's own question to the page about its world (corrected, 10.8). Nothing the page itself asked for was missing |
| `narration-missing` | pass | a whole Swim by body (487 s, home reached); six recordings refused to the page; narration on by the engine's own word at all 1,154 looks; **5 cues counted as unread, no line begun, no other voice given** |
| `water-graze` | **FAIL** | 18's nine assertions all held (six contacts at about 197 km/h, no arrival counted, flying at the end); the red M.33's file given. But the page threw "TypeError: t.closest is not a function" dozens of times during the flight: 07's key handler (`astra-ui/host.ts`, `onPageKey`) asks `.closest` of a key event whose target is not an element. 18's script and the lab's keyboard players send their keys to the window. A person's key always comes from an element, so no player can cause it; the key reaches the game all the same, beside the interface instead of through it |
| `control-water` | control did not behave: **the lab's own mistake** | with the layer off: no contact, and 18's piece fails, as it must. The lab then judged the same page errors in a control (corrected, 10.8) |

### 10.8 The lab's own mistakes of this sitting

Each was met in a rehearsal or in the first contact with A, corrected before the tables of 10.9, and none was sent
to an owner as theirs.

1. The Paused page's Resume was looked for by its accessible name; it is found by what it shows.
2. The engine's start screen was clicked by script. A player cannot see it under this interface. It is left alone.
3. The sound part looked for a Sound control on the play display with the sound on. Astra shows none then.
4. Two neighbouring glass styles were compared over moving water. They are compared over a fixed picture.
5. `providers` was asked of an address with `noAudio`. Astra rightly said the sound was not there.
6. `denied` asked for the body's source to be "none". "camera, denied" is the game knowing it was refused.
7. `interrupt` expected a driven browser to take the focus from a page when another tab comes forward. Neither a
   headless one nor one with a window does. The page is now told what a browser tells it (blur on the window and
   the frame, the document hidden), and the record says that a script said it.
8. `production` counted the lab's own question about the world (a single module a built game does not serve) as a
   file missing from the build. A built game is now asked the app's own word (`app.world`) as well.
9. `lab-water` judged what the page threw in its control, which is only about the gate failing with the layer off.
10. `scenarios/_ids.mjs` named an offline check that did not exist (`lab-frame-fixture`). Removed.

### 10.9 Candidate A, both worlds: the two acceptance tables (2026-12-25)

`accept-A-20261224-moanara-01` (the default world) and `accept-A-20261224-legacy-01` (`world=legacy`, the original
island). Game `b00f9f7588956bd3` (`65368d37`, detached, nothing uncommitted: 10's manifest); served
`2dedd0fb37155c08`, verified byte for byte before the first step and by every step; harness `game/09-lab` `91d578b9`
as a frozen copy laid over A. The box (AMD), one job at a time, 34 steps a table. Synthetic players and real presses:
nothing here is a person's.

**True route.** The thirteen `frame-` steps and `production` open the game as a player gets it: the default
interface by itself, Today, the launch by Today's own button, real presses and real keys to whatever has the focus
(`/?today=1`, with `noCamera`, `noAudio` or `noSave` where the part says so; `frame-denied` is the plain address).
The steps played by an automated body go straight to the bay: the game shows Today only to a player it may offer the
camera to. 18's water flights are 18's flight harness (`?bench&flyHarness`), not a player's opening.

| | Moanara (8192 m) | The original island (2048 m) |
|---|---|---|
| passed | 27 | 26 |
| failed | 4: `frame-expire`, `water-graze`, `water-steps`, `animal-route` | 4: the same four |
| skipped | 0 | 1: `swim-wall` (19's policy: the first stone met was on the run-in; "play it again") |
| controls that behaved | 3: `control-interface`, `control-water`, `control-swim` | 3 |
| of those, NOT what they say (10.10) | `pause` (a false pass) | `pause` (a false pass); the three water rows (the wrong world) |

What failed, and whose it is:

- **`frame-expire`, both worlds: the build's.** A Dip launched by Today's own button, a keyboard player who kicks
  and follows nothing. The countdown the player is shown reached zero 240 s after the launch; 151 s later the outing
  was still under way (phase "easy") with nothing said. A carries 02 at `64e189a6`; 02 has since changed the rule on
  its branch (`4a39ea0f`: an outing ends when its time has run) and asked Lekan, whose design said an outing left
  alone waits. The lab's check implied a rule in its name and should not have: from `3ca5c63a` it judges only that a
  countdown does not stand at zero while the outing goes on, which either rule can satisfy.
- **`water-graze`, `water-steps` (Moanara): 07's key handler, not the flight.** Every one of 18's assertions held:
  9 of 9 with six contacts at about 197 km/h; 8 of 8 with seven, ended at steps:11 as meant; the aircraft file
  drawn was the one named. The one failing check is the lab's "the page threw nothing during the flight":
  `TypeError: t.closest is not a function`, 48 to 52 times, from `astra-ui/host.ts` line 654 (`onPageKey`) asked
  about a key event whose target is the window. Only a scripted key does that. 18's script counts every page error
  as its own failure, so the same would fail 18's own run.
- **`animal-route` (05's `bird-route-body`), both worlds: not assigned.** Moanara: off the lighthouse's rail (it
  dropped 0.95 m; the policy allows 0.6), a heliconia in 16.8 s, off again, home to the ground 18.05 m from the rail.
  The original island: 553 s in the air, 74 gusts, the flowers never reached in 260 s. 05's handoff of 2026-12-22
  gives this route "on 05 alone" only and says of its keyboard twin that in a breezy bay a miss "is the pilot, not a
  fault". 06 reported the same kind of miss for `bird-free-butterfly` on 2026-12-23. It stays in the set as
  `animal-route-body` and is 05's to read; the set's `animal-route` is now 05's own check for a build with the bay
  in it (`bird-bay.mjs route --choose --mood=haze`: the monarch taken through the game, a pilot that knows the wind).

What held, in both worlds: the game opens on Astra's frame by itself, and an outing is launched, paused, resumed and
finished by the frame's own controls (13 of 13); no key reaches the game behind Today, Paused or Settings (12 of 12);
the four glass styles are each chosen by their own radio, drawn by Astra's own renderer, differ over a fixed picture
(0.56 to 13.6 of 255 between pairs) and Enhanced survives a reload (19 of 19); M, the play display's Sound control
and Settings · Sound's switch move the real master, Pause holds the world bus and is not a mute, narration saved Off
stays off (15 of 15); the pointer is locked to the canvas by a press in a browser with a window, and the first Escape
gives it back without pausing (11 of 11; 9 of 9 headless); the roster offers both animals and launches the
Pteranodon as nothing else (8 of 8); a session survives losing the focus (said by script) and a close mid-outing
(10 of 10); a refused camera leaves the game playable by keys (7 of 7); a returning save is not rewritten and an
outing only adds to it (10 of 10); at about 7 frames a second one key is still one kick (8 of 8); every provider is
there (7 of 7); alive by a standing body, a seated body and the keyboard; the saved style restored; the mixer; a
whole Swim with narration off and with its recordings refused (silence, nobody else reads); a whole flight with a
soft arrival; the tour of the ruins; stone at 8.99 m/s in Moanara; the Pteranodon offered at its place, taken by
both arms, and flown freely for 176 s of 180 with nothing asked.

**P08, the production-shaped build.** A's fingerprinted source is copied (1,573 files, each the same), built once by
its own config (538 modules; `dist` 402 files, 178 MB, fingerprint `58932cd639503ed6`) and served as plain files, a
404 for anything not there. On it `providers` 7 of 7, `today` 13 of 13 and `returning` 10 of 10, in each world;
nothing the page asked for was missing. Twenty module files are given to the page on the dev server, the twenty of
10's manifest. With `audio/module.ts` left out of a disposable copy (`providers-missing-A-nosound-01`, the dev
server): Astra says "06 sound: not in this build", there is no `audio` block and no engine, and the providers part
FAILS as it must. That control on a BUILT copy was not in this table (10.10, item 16).

Reported and not judged: at about 7 frames a second (a browser's throttle) the session's play clock ran 5.8 s in
9.2 s (Moanara) and 6.4 s in 9.1 s (the original island); on the box at two device pixels, a trial of `lab-perf`
with other runs going, the play display ran at 14.5 frames a second and the bay alone (`uiOff`) at 50.7 (NOT a
measurement); `lab-pipeline` on the box against its own fixture: 42 of 42.

### 10.10 What the tables showed about the lab itself

Seven more mistakes of the lab's own, each found by reading the tables of 10.9 against their own records and stills.
None was sent to an owner as theirs. The rows they spoil are withdrawn by name in the split table and were played
again under new names (10.12).

11. **A FALSE PASS: `pause` said "the menu held the bay" while the dolphin swam on behind it.** The step's own record:
    14.80 m (Moanara) and 14.98 m (the original island) travelled behind the open menu. The policy reported the
    distance and excused it ("a glide from before is not a key"); `lab-frame today`'s "Pause holds the bay" asked
    the clocks only. Lekan's rule is that the outing's place is kept beneath a menu, and 10 measured the same fault
    by other means (its blocker 2). Both now judge the distance (half a metre allowed, the lab's own figure). A is
    expected to fail both.
12. The original-island table's three water rows were flown in the default world: the table's world was not handed to
    18's script, and the rows could not say which world they were in, so the table's own check did not catch it.
    `lab-water` now hands it on, reads the world in the page through 18's own `--eval`, and judges it.
13. Every still of the `frame-` parts but the glass one shows the interface over black. The box presents no WebGPU
    canvas, and only the glass part put up the frame mirror. Nobody could judge a look from them. A part `look`
    takes pictures for a person with the mirror up.
14. `frame-denied` reported that the page shows nothing outside Astra's frame after the camera is refused. The still
    shows the body layer's chip "BODY · CAMERA DENIED". The reading asked `offsetParent`, which is null for anything
    laid out fixed.
15. `handover`'s step `outing-with-a-row` named events that compose no boat on its day (`crossing` became the
    scull's event on 2026-12-09). 02 found it and said what does compose one.
16. The missing-provider control was played on the dev server only. P08 asks for the failure on a built copy.
17. No step took a flying animal the way a player does and then flew it: the roster part stopped at the launch, and
    the free flight was put aboard by a call. `frame-aloft` does: Astra's roster, Today's button, a real Space held
    and let go, ninety seconds by keys.

### 10.11 For other owners, from candidate A

Each is in `COORDINATION/REQUESTS.md` under 2026-12-25 with its evidence; none is a change the lab made.

| For | What | Evidence |
|---|---|---|
| 10, kernel, 01 | behind an open menu the dolphin travels on: 14.8 and 15.0 m in the hold, a keyboard player, both worlds | `…-01/pause/report.md`; 10's own probe |
| 02, 07 | the countdown stands at zero for 151 s with the outing under way (A); fixed on 02's branch, the rule is Lekan's | `…-01/frame-expire/result.json` |
| 07 | `onPageKey` throws at a key whose target is not an element; one guard | `…-moanara-01/water-graze/flight/result.json` |
| 07, 01 | after the camera is refused Astra says nothing and shows "Full body"; the only sign is the body layer's chip | `…/frame-denied/stills/02-camera-refused.jpg` |
| 10, kernel | at about 7 frames a second the play clock runs at 0.63 to 0.70 of the wall clock | `…/frame-slow/result.json` |
| 05 | the monarch's route by body fails in both worlds of A; is it the pilot of 12-20 or the flight? | `…-01/animal-route/` |
| 19 | the wall run skipped on the original island (first stone on the run-in at 3.07 m/s) | `…-legacy-01/swim-wall/` |
| 05 | on the real fly tape the flap detector counts 1 beat where the lab's landmark count is 2 (10.5) | `evidence/tapes/` in the run folder |
