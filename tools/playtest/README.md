# The playtest harness

Bodies that play the game, and how the game is judged from what they do.

Nobody building Tidewater has a body or a camera. This harness stands in for one: a synthetic
performer makes the 33 body landmarks a pose detector would report, they pass through the game's
real tracking and input code, and a small player function (a **policy**) watches the game a fifth
of a second late and tells the body what to do next. Nothing in the game is bypassed: no control
key is pressed and no test hook is called.

Three things it can establish, and one it cannot (the four levels of
`docs/arcade/design/GAMEPLAY_VALIDATION.md`):

| | The harness |
|---|---|
| 1. Mechanical correctness | `tools/arcade/check.sh` |
| 2. Automated play: a body of a given skill can do the thing; how long it takes; where it sticks; how an outing is paced | `play.mjs`, personas, scenarios, every run's report |
| 3. Looked-at quality | the pack a captured run leaves: you must open it and look |
| 4. Whether it is enjoyable, comfortable, worth returning to | **Not here. Only a person can say. No report from this harness may be quoted as saying so.** |

## The commands

Play belongs on the box (the Mac has run out of memory three times with sessions playing on it).

```
tools/arcade/check.sh                                              # every mechanical check, about a minute, one screen
tools/playtest/box.sh play tw-tour                                 # one policy by body, on the box; the report comes back
tools/playtest/box.sh play tw-tour --persona=lazy --capture        # the same policy as another body, recorded
tools/playtest/box.sh scenario first-five                          # a named suite and its one table
tools/playtest/box.sh check --smoke                                # the mechanical checks and a smoke run, on the box
tools/playtest/box.sh status                                       # what is on the box, what is running, what space is left
```

**From another owner's worktree, with nothing merged** (the one command to use early):

```
/Users/lekan/Dev/tidewater-game/09-lab/tools/playtest/box.sh play <your policy> --from=<your worktree or its name> [--persona=… --capture --require=…]
```

It plays the game of your worktree (tracked and new files, as they are at that moment; the
worktree is read, never written) with the lab's harness and your policies laid over it: every file
under your `tools/playtest/policies/`, and any file under `tools/playtest/` the lab does not have.
A harness file you changed that the lab also has is the lab's, and the record lists it.

What every `box.sh` command does, each time:

1. **Fingerprints the source** (`lib/source.mjs`): the SHA-256 of every file of the game layer
   (`apps/tidewater-dolphin`, `packages`, the root package files) and of the harness layer (`tools/`).
2. **Copies a layer to the box only if no copy with that fingerprint is there**, into a new folder
   named by the fingerprint, as real files (no hard links), and checks the copy against every file's
   hash **every time it is used**. A copy is never written again.
3. **Serves the game from that copy** on a free loopback port, or uses the server already serving it.
4. **Runs.** `play.mjs` first asks the server for every source file and asset and compares the bytes
   with the fingerprinted source (`lib/served.mjs`). A build that is not the meant one is not played.
5. **Brings the reports back** to `.local/box/<name>/`, never over a file already there.
6. **Stops the server only if this command started it and no other run is using it.**

**Nothing is deleted or overwritten, by any command.** A run never writes into a folder that holds
a run; a scenario played again goes into `<step>~2` and writes `SCENARIO-2.md`; the video, the
stills and the frames of a contact sheet are kept. The cost: each different game copied to the box
is about 110 MB that nobody removes (what may go is Lekan's decision; `box.sh status` and
`node tools/playtest/clean.mjs` list what there is). Play from a worktree when you mean to test
it, not after every edit.

**The exit status is the result:**

| | |
|---|---|
| 0 | pass: the policy's verdict, borne out by every fact it requires of the game |
| 1 | fail: the game failed the policy; or a FALSE SUCCESS (a PASS a required fact does not bear out); or a warning sign the step said it would not accept (`--fail-on=`) |
| 3 | refused before starting: a folder that holds a run, a policy that is not in the tree, a disk limit |
| 4 | inconclusive: no verdict, the run did not finish, or it was played on purpose on an unverified build |
| 5 | the served build is not the meant build: nothing was played |
| 6 | the policy or the harness broke: no evidence about the game |
| 7 | (`box.sh`) the box could not be set up, or its copies do not match the source |

A table (`scenario.mjs`) exits 1 if a step failed, 4 if nothing failed but something is unsettled,
0 only when every step passed. A status of 0 is never the whole answer: read `class` and `outcome`.

What `box.sh` wraps, to run by hand on a machine that is serving the game:

```
TIDEWATER_URL=http://127.0.0.1:5209 node tools/playtest/play.mjs tidewater --policy=tw-tour --inject [--persona=…] [--capture]
TIDEWATER_URL=http://127.0.0.1:5209 node tools/playtest/scenario.mjs first-five
node tools/playtest/scenario.mjs --list
```

Every game run takes one of two play slots on its machine and waits when both are held (the box is
shared by every session: a run may wait many minutes). On the Mac a run is refused under 8 GiB of
free disk and a captured run under 12.

## A policy in ten minutes

A policy is one file in `tools/playtest/policies/`, named with your area's prefix (`verb-`, `cur-`,
`row-`, `fly-`, `bird-`, `ui-`, `bay-`; `tw-` is the lab's). Copy this, change the middle.

```js
// tools/playtest/policies/bird-first-flight.mjs
export default {
  name: 'bird-first-flight',
  describe: 'Board the murre, take off, fly a minute, land.',        // one line, in the report's header
  seconds: 180,                                                      // the most it may take
  flags: 'crafts=murre&date=2026-12-21',                             // the game's URL query (noCamera, noSave are always added)
  state: ['bird', 'bus'],                                            // extra blocks of window.__ARCADE.state() to see each step
  policy: function (s, t, mem, goal) {
    // s    the game's state, as it was a reaction time ago: the dolphin (s.x, s.y, s.z, s.yaw, s.pitch,
    //      s.speed, s.phase, s.kicks, s.depthHere, s.body) and s.arcade.<block> for every block you named
    // t    seconds since the run began      mem  yours, kept between steps (starts as {})
    if (s.body && s.body.source !== 'none' && !s.body.calibrated) return { tag: 'standing start' };   // stand until the game says ready
    if (mem.t0 === undefined) mem.t0 = t;
    if (t - mem.t0 > 60) return { tag: 'done', done: true, note: `flew ${Math.round(t - mem.t0)} s` };
    return { tag: 'flying', pose: { leanX: 4 }, wing: { hz: 1.4, amp: 0.5 } };
  },
  score({ mem, lab, events }) {                                      // after the run; `verdict` must start PASS or FAIL
    return { 'seconds flown': mem.t0 !== undefined ? 60 : 0, verdict: mem.t0 !== undefined ? 'PASS: flew a minute' : 'FAIL: never got ready' };
  },
};
```

Rules that will save you an hour:

- **The policy function runs in the page.** It is sent as source text: it must not use anything
  from outside itself (no imports, no variables of the file). It may read
  `window.__ARCADE.state([...])` on demand for something large or rare.
- **Return what the body should do this step** (thirty steps a second). Anything you leave out goes
  back to neutral. `tag` names the phase (the report times the phases); `note` writes a line in the
  run's log (the same note is written once); `done: true` ends the run two and a half seconds later.
- **What a body can be asked to do:**

  | | |
  |---|---|
  | `pose` | `leanX`, `leanY` (degrees; + is the player's own right, and toward the camera), `crouch` 0..1 (0.6 is a full squat), `tall`, `armsOut`, `armsUp`, `handsFwd` 0..1, `yaw`, `stepX` (metres), `hop` (metres off the floor), `sit` 0..1, `elbow` 0..1 (forearms folded in), `sweep` -1..1, and one arm on its own: `armOutR`, `armUpR`, `armOutL`, `armUpL` (R is the player's own right) |
  | `kick` | `{ hz, amp }` the torso wave. The reference is 1.2 a second at 0.25 |
  | `dip` | `{ hz, depth }` knee dips (the leg-driven kick) |
  | `row` | `{ spm, amp, hinge }` a rowing stroke; `hinge` 0..1 bends the hips and knees into the catch |
  | `flap` | `{ hz, amp }` both arms out, beating together |
  | `wing` | `{ hz, amp, span, asym, tuck, sweep, lag }` arms as wings; `hz: 0, amp: 0` is a held glide |
  | `march`, `sway` | `{ hz, liftDeg }`, `{ hz, amp }` |
  | `dropout: true` | the detector loses the body this frame |
  | `key: 'KeyB'` | one press of a key a player would press with a hand (a menu choice). Never a control |
  | `keys: [...]`, `mouse: { dx, dy }` | the keys held this step and mouse counts: for a policy written for a keyboard player |

  The body is rate-limited like a person (lean 40 degrees a second, a squat or a stand in half a
  second): ask for a pose and it gets there as a body would.
- **Keys behind an open menu: `keysTo: 'focus'`.** By default a held key is dispatched on the
  window, where every listener of the game is: nothing can take it first, and no person's key ever
  starts there. A policy that asks "does this open card keep keys from the game" must say
  `keysTo: 'focus'` (or `--keys-to=focus`): the key then goes to whatever has the focus and travels
  as a real one does. On 2026-12-21 the lab "failed" Astra Reference for letting keys through and
  for not stopping the clock; both were the lab's: its keys took the short cut, and it read the
  sea's clock (`time`) where the bay's is the arcade session's (`arcade.session.playSec`).
- **Write it at the reference form** (1.2 kicks a second at 0.25, a 0.6 squat, 9 degrees of lean)
  and let a persona make it lazy, new or expert. Do not build personas into a policy.
- **A policy's sample is a reaction time old.** After you cause something, wait before you read
  the result.
- **When a run fails, suspect the policy first.** On 2026-12-09 five of seven failed runs in one
  session were the test's own geometry or branch order. Then look: a PASS is not evidence that an
  event is about what its name says (02 found its escort led to the world's origin after a dozen
  passing runs, by recording one and looking).
- **Do not edit source while a run is playing on the Mac's dev server** (Vite reloads the page and
  the run dies). On the box each run plays a frozen snapshot, so there you can.

## Personas: any policy as any body

```
node tools/playtest/play.mjs tidewater --policy=<any> --inject --persona=<id>[:<variant>]
```

| Persona | Body | Used to show |
|---|---|---|
| `regular` | the reference form | the standard outing's pacing and totals |
| `newcomer` | kicks at 60 % depth, slower and uneven; shallow slow squats; leaning when the standing start begins; hesitates 1 to 2 s at each new thing; sees the game 320 ms late | a first breach under 90 s; nothing needs skill |
| `chaser` | deeper, quicker, stands fast, hardly hesitates | the ceiling exists and can be reached |
| `lazy` | half of everything that is effort, slowly (it leans at 70 % so that it can still arrive). Calibrates honestly first; `lazy:always` is lazy from the first frame | lazy movement earns little |
| `seated` | only the upper body is seen; a squat becomes a forward fold. `seated:chair` sits with its legs in the picture | the game is playable and markable seated |
| `tired` | regular for five minutes, then a third off cadence and depth. `tired:<seconds>` moves the moment | declining is graceful |
| `erratic` | regular, with a mistake every 14 to 26 s: tracking lost, out of frame, a held lean, sat down, arms out | recovery |
| `keyboard` | **no body and no camera.** A body policy's commands become the keys the game's own help names (the adapter's `keymap`); or the policy gives `keys` | everything works without a camera |
| `freeflier` | a regular body with no goal | a flying animal can be flown with nothing asked |
| `skill:1` … `skill:5` | five bodies at rising skill | rival ladders |

A persona is a filter between your policy and the body: it changes how deep, how fast, how evenly
and how soon the body does what the policy asked, and gives the body its own limits, its own
reaction time and a stillness measured on real footage. Your policy does not change and does not
need to know. Two cautions: **do not stack** (a policy that already plays its own lazy player, run
with `--persona=lazy`, is a quarter-effort player); and a persona's way of *deciding* (what it
follows, what it declines) can only be honoured by a policy that reads it, in
`mem.lab.persona.style`.

Personas are generated bodies, not people. Their value is comparison: Lazy against Regular against
Chaser on the same task.

## Scenarios

`node tools/playtest/scenario.mjs --list`. Each plays several policies and personas one after
another and writes one table, `SCENARIO.md`. It plays what exists in the tree and says plainly
which steps it could not play because their owner's policy is not there.

| Scenario | What it is for |
|---|---|
| `smoke` | the game is alive by body (a minute) |
| `first-five` | a Newcomer's first minutes: upright, first kick, first tier, first breach; no dead time over 10 s; no key |
| `standard-outing` | a Regular through a ten-minute current on three dates: rests, the peak, the finish |
| `dip-voyage` | the 4 and the 18 minute shapes |
| `skill-spread` | Lazy, Regular, Chaser on each event: the number rises with form |
| `handover` | float, scull, rowing, seaplane: the craft boarded is the craft wanted |
| `decline-wander` | Tired and Erratic: nothing breaks, tracking comes back |
| `week` | a simulated fortnight: the tide, the chapter, welcome back |
| `seated-outing` | a seated player plays everything and earns marks |
| `soak` | half an hour, a still every half minute: no creep, no growth, no stuck state |
| `free-flight` | the three flying animals, by body and by keyboard: nothing asked, nothing locked |
| `flight` | the seaplanes by body (04) and by mouse and keys (18) |
| `baseline` | everything playable at the Keel tag |
| `focus-flight` | the lab's checked flight in each seaplane (and the red M.33 where the tree has it): take-off framing, pitch and bank ripple, free look without steering, views, a landing the game did not judge hard; captured |
| `focus-skim` | 18's skim, for flight acceptance: 18's own `wt-trace.mjs … skim` flown unchanged by `policies/lab-skim.mjs` and read by the limits 18 proposed: at 200 and 280 km/h she touches the sea and flies on (still flying at every moment, no arrival or mishap on the bus, 04's counts unmoved, no damage, never over 2.6 g; a pass that never touched is a failure); a steep dive with the assistance off is still a mishap; other frame rates, the other preset, the racers; and two CONTROLS with `?flyWithout=skim`. `lab-skim.mjs <which> <new dir> --read=<a folder wt-trace wrote>` reads a flight already flown and flies nothing |
| `focus-swimming` | 19's routes through the drowned colonnade, with what each is required to show read from the game's `deep` state: the tours (keys, a standing body, a waist-up body, assist off); stone met head-on (column, pillar), at speed (the wall), on the slant (the lab's own line); getting away from stone; the roof; the bed; and the layer-off run as a CONTROL |
| `focus-animals` | 05's filmed monarch route by Mouse Aim (and keys), its routes by a standing and a seated body, the Pteranodon by body and its glide, the free flights: left the lighthouse, landed, took off again, steered by what the run names, nothing asked in flight (`no-outing-aloft`: from the boarding on, no outing starts, moves on, resumes or ends, no event is offered, no passage begins, and an outing 02 had already started as the dolphin is set aside within a second; `no-passage-clock`). `glide-compare.mjs` sets two builds' glides side by side |
| `focus-glass-sound` | all four glass styles through the real menu (Astra Reference too), the saved choice restored, keys behind an open menu, the bay held; the probed sound engine, its mixer against the camera it listens from, mute with the sound really on, pause (`lab-pause`: Astra Reference's menu holds the bay AND the world's sound, the master staying up, and gives both back; it needs 06 and 07 in one build), the Naturalist's narration |
| `acceptance` | **for an integration build** (10 First Light): fifteen short checks, each already proved on its owner's branch, taking the build as `--from=`: alive by body, the four glass styles and the saved choice, the sound running, muting and held by a pause, the Naturalist, a whole flight, 18's skim, the ruins and back with stone holding, an animal chosen freely with nothing asked |
| `lab-fx` | the harness's own fixture (a stand-in game): `tests/lab-pipeline.mjs` plays it |

To play someone else's branch with this harness, nothing merged: `--from=` (above). When the
branch's policies need its own changed harness files, make a separate worktree of the two merged
(computed by git, committed to no branch) and play from there:

```
tools/playtest/box.sh trial --as=verb game/01-verb          # → ../trial-verb, detached; a file both changed: the harness's is the lab's, anything else the branch's
../trial-verb/tools/playtest/box.sh scenario skill-spread
```

A branch's policies of today against an older build of it: `--from=<the old build> --policies=<the branch's worktree>`.

**For an integration build** (the acceptance set; give it early and often, it takes the build as an argument):

```
/Users/lekan/Dev/tidewater-game/09-lab/tools/playtest/box.sh scenario acceptance --from=<the integration worktree> --name=<a new name>
… --only=alive,glass,sound        # a part of it
… --flags=world=legacy            # the other world, with a new --name
… --dry                           # what a half-played table holds, playing nothing
```

Exit 0 only if every step passed; 1 if one failed; 4 if nothing failed but something is unsettled. A
feature or a policy that is not in the build, a `SKIP`, or a run that merely ended cleanly leaves the
table unsettled: none of them is ever counted as a pass. It times nothing (the box's card is shared).

**A control step** (`control: { expect: 'fail', says: … }` on a step) is there to show the OLD
behaviour beside the new: the same route with the new layer switched off. When it ends as expected it
is counted as neither a pass nor a failure; when it does not, the table is unsettled. It is never a
test of the feature.

To add a scenario, copy one of the files in `scenarios/`: a list of steps (`policy`, `persona`,
`seconds`, `flags`, `date`, `requires`, `capture`, `stills`, or `script` + `args` for an owner's own
script that writes a `result.json`), `columns` for the table, `checks` for what it is meant to show,
and a step's own `expect(run, lab, { read })` for a second look at what the run recorded.

## Accepting an integration build (since 2026-12-24)

The default interface is Astra's own package in a frame over the bay. A policy that runs inside the page and clicks
by script cannot say whether a player could have pressed the thing, so the interface is driven from OUTSIDE the page,
with real presses and real keys, and judged from the game's own state:

```
F=~/.local/state/posepuppet/lab-harness/<sha>            # a frozen copy of this harness (see "The commands")
export TW_LAB_FETCH=$PWD/.local/box TW_BOX=box-wifi      # TW_BOX: the box's address when `box` (wired) is down
C=/Users/lekan/Dev/tidewater-game/10-candidate-<label>   # read, never written
$F/tools/playtest/box.sh scenario acceptance --from=$C --world=archipelago --name=accept-<label>-moanara-01
$F/tools/playtest/box.sh scenario acceptance --from=$C --flags=world=legacy --world=legacy --name=accept-<label>-legacy-01
tools/playtest/tests/make-missing-provider.sh $C ../trial-fixture-<label>-no-sound-<date>     # a copy, one module left out
$F/tools/playtest/box.sh scenario providers-missing --from=../trial-fixture-<label>-no-sound-<date> --name=providers-missing-<label>-01
node tools/playtest/split.mjs .local/box/accept-<label>-moanara-01 .local/box/accept-<label>-legacy-01 .local/box/providers-missing-<label>-01 [--offline=<results.json>] --out=<new file.md>
```

| File | What it is |
|---|---|
| `policies/lab-frame.mjs <part> <new folder> <url>` | thirteen parts of the default interface: `today`, `keys`, `glass`, `sound`, `release`, `lock`, `roster`, `providers`, `expire`, `interrupt`, `denied`, `returning`, `slow`. Its header says what each judges. A build whose default interface is not Astra's frame fails every part; `?ui=port` never passes |
| `scenarios/acceptance.mjs` | the acceptance set, third version (2026-12-25: `frame-aloft`, the Pteranodon from Astra's own launch into free flight by keys; `animal-route` is 05's `bird-bay.mjs route --choose`; the water steps carry the table's world): those parts; a standing body, a seated body and the keyboard; the mixer; narration off and a missing recording; flight; the water at speed; stone; the flying animals; the production build; and four controls that show a gate can fail |
| `scenarios/focus-frame.mjs` | the thirteen parts alone, for a rehearsal on an owner's build |
| `policies/lab-narration-off.mjs`, `lab-narration-missing.mjs` | narration saved Off is silent through an outing; with its recordings kept from the page (`block` on a policy: the record lists every address refused) the game is silent and nobody else reads. Which recordings the lines are is NOT checked here (docs/arcade/09-lab.md, 10.4) |
| `policies/lab-water.mjs` | 18's `water` piece (a real take-off; contact required), read by the lab. `lab-skim.mjs` stays to read the flights of 2026-12-21 and is not an acceptance check: 18 withdrew its limits on 2026-12-22 |
| `production.mjs <new folder> <parts>` | the game built once in a copy and served as plain files, with the frame's parts played on it: a file that is not in the build is a 404 there (a dev server answers it with the page and 200) |
| `scenarios/providers-missing.mjs`, `tests/make-missing-provider.sh` | a disposable copy with one owner's module left out: the providers part must fail on it |
| `policies/lab-perf.mjs`, `scenarios/measure-frame.mjs` | cold and warm start, frame pacing with the interface up at the screen's own density, through menus and remounts and with no interface, input latency, heap. A measurement only on the Mac, alone (the measure lock); anywhere else, or with `--trial`, the figures are recorded and the result is inconclusive |
| `lib/world.mjs`, `--world=archipelago|legacy` on a scenario | every run says which world the page built (the engine's own domain size, and the Moanara files it was given), and a step that can read it is held to the world named |
| `split.mjs <run folders…>` | one table for a decision: every step sorted into passed, failed, skipped, blocked, unrun; controls apart; every item of the brief (`scenarios/_ids.mjs`) with what its steps said; and what needs a person |
| `inventory.mjs <folders…> [--copies] [--md]` | what play evidence is still there and what a record says was made and is not. It reads only. `--copies` for folders brought back by `box.sh fetch` (what is not in a copy is not a loss) |

Three things worth knowing before reading a table:

- **A headless browser grants no pointer lock** (asked of a blank page with a real press it answers "WrongDocumentError").
  `lab-frame.mjs lock --headed` plays in a browser with a window; on Linux without a display it runs itself under
  `xvfb-run`. Headless, the part says "could not be judged" and never passes.
- **The glass styles are compared over a fixed test picture**, put under the glass through 07's own
  `__GLASS.astra.remount(<canvas>)`: the water under the glass differs from itself by about five levels of 255 in half
  a second, more than two neighbouring styles differ from each other.
- **A scenario's own check that could not be judged leaves the table unsettled** (exit 4), as an unjudged step does.

## What a run leaves, and how to read it

`.local/playtest/<run>/` (or `.local/box/<name>/` when it was played on the box; the bulky files
stay on the box under `09-lab-r2/runs/<name>/` unless fetched with `--raw` or `--video`):

| File | |
|---|---|
| `report.md` | the result and its class; which build it was and one line to play it again; the run; then **what it says about the game** |
| `run.json` | the same as data: `class`, `outcome`, `verdict`, `required`, `facts`, `source`, `served`, `repro`, `context`, `footage`, `lab`, `pressure`, `where` |
| `player.json` | your policy's `mem` and notes |
| `events.json` | every event the game published during the run, on the run's clock; what the interface told the player, each time it changed; each outing's own record |
| `ghosts.json` | each passage, event or lap the run completed, as a ghost in 02's format |
| `video.mp4`, `contact.jpg`, `distance-480.jpg`, `best.mp4`, `sheet-frames/` | a captured run: the whole video (always kept), twelve captioned frames, the same 480 pixels wide (the three-metre check), the best five seconds, and the frames the sheets were made from |
| `stills/` | every still of a run given `--stills=<seconds>` (a soak is never captured) |
| `samples.json` | the game's state at every sampled frame: kept whenever the run did not pass, or with `--keep-samples` |
| `collected.json` | a long list the game kept for itself and a policy asked for (18 Flight's per-frame trace) |

**Read `class` first.** `pass` and `fail` are about the game. `harness` (the policy or the harness
broke), `environment` (this machine could not run it, or the served build was not the meant one),
`unavailable` (the build does not have the thing: a policy's `SKIP`) and `inconclusive` (no
verdict; the run did not finish) say nothing about the game either way and are never counted as a
pass. To play a result again, copy `repro` from the record.

**Facts a pass must be borne out by.** `--require=takeoff,soft-arrival` (or `requires:` on the
policy, or on a scenario's step): each is read from the game's own bus and state by `lib/facts.mjs`,
which lists them all. A PASS with a required fact missing is a FALSE SUCCESS, and a failure.

### What each number means, and what it cannot mean

| In the report | It is | It is not |
|---|---|---|
| **Response** (move → answer, ms) | From the frame the synthetic body *began* a move (a squat, a stand, both arms, a rhythm) to the game's event on its bus, or to the first sampled state that shows the answer. Includes the body's own travel and the tracker | The latency a person feels: the pose detector adds its inference time (measured on this Mac on 2026-12-09: 10 ms median, 14 ms at the 95th percentile, lite model) and a camera adds its own delay, which nothing here measures; and a real body does not move like the synthetic one |
| **Warning signs** | The limits of `GAMEPLAY_VALIDATION.md`, raised automatically: a cue over 150 ms; the dive over 0.6 s; stand to surface over 1.5 s; a move with no answer; over 10 s with nothing on screen to do or follow; a rest shorter than its event; two hard events in a row; a peak after 80 %; an outing far off its planned length or unfinished; a stuck state; frame time creeping over 15 %; memory growing | A verdict on the design. A warning is a thing to look at. No warning does not mean it is good |
| **The outing, composed and played** | The director's own record (02) of what it planned and what happened, or, without one, the same rebuilt from the bus | Whether the pacing feels right |
| **Effort bands** | **An estimate**: what the body was asked to do (cadence × depth against the persona's own full form; a squat and stand counted as three hard seconds). Labelled as an estimate wherever it appears | A measurement of exertion, heart rate, calories, or how tired a person would be. Never quote it as one |
| **Earned** | What the bus says the player was given: an event's number and mark, a best, a place found, a leap's height | Whether earning it was satisfying |
| **Nothing to do** | The longest stretch with no cue, prompt, number or card on screen and nothing addressed to the player on the bus | Boredom. A player may be happy swimming with nothing asked |
| **Stuck** | The body working for 15 s without the player moving a metre; tracking lost over 5 s; a run that reached its time limit | Every way a person can get lost |
| **Frames a second** | The page's own frame times. **On the box they are the box's, never the game's**, and the report says so each time. A run flagged "under pressure" (captured, shared, load, memory, swapping, stills) is not a measurement anywhere | The game's performance, unless it was the Mac, alone, uncaptured: `play.mjs … --measure` |
| **Body travel (m)** | How far the body's main joints moved in all, before any noise: the proof that a Lazy run really moved less | Effort |
| **Class** | What kind of result this is: about the game (`pass`, `fail`) or not (`harness`, `environment`, `unavailable`, `inconclusive`) | A verdict on the game when it is one of the last four |
| **Build served** | Every source file and asset the server gave, hashed against the fingerprinted source before the run. "verified" means byte for byte | A check of the browser, the adapter or the box: those are in `context` |
| **The video against the record** | The run-clock stamp read back from a dozen frames of the finished video, against what the record says each frame is; whether the picture is black or frozen; on the box, how late the game's picture reached the video | Whether what is IN the picture is right: open the contact sheet and look |
| **Mirror lag** | On the box the picture is read back from the graphics card; with the card shared it can trail the interface by up to two seconds | A fault in the game. Capture alone if the timing in the picture matters |

A scenario's PASS means synthetic players did these things and the numbers are inside their limits.
It is the start of looking, not the end of it.

## Rivals, tapes, recordings, what is left behind, the harness's own tests

```
tools/playtest/box.sh run 'node tools/playtest/rivals.mjs make --out="$HOME/tidewater-store/work/09-lab-r2/runs/rivals-1"' --serve    # five skills on every passage → rivals.data.ts (a new folder each time)
node tools/playtest/rivals.mjs export <run folders …>          # a ladder from any pile of runs (outings give events, sorties give laps)
node tools/playtest/tests/lab-tapes.mjs                        # the real tapes against every detector (the Mac only: the tapes are private)
node tools/playtest/intake.mjs add <video> --cuts=4-22:kick=18,26-48:squat,52-80:row=14     # Lekan's recordings → landmark tapes → the regression set
node tools/playtest/clean.mjs [--box]                          # what this worktree's runs left behind, with sizes: a LIST. It removes nothing
node tools/playtest/tests/lab-pipeline.mjs                     # the harness itself, end to end, against its fixture (also: check.sh --pipeline)
tools/playtest/tests/lab-served-build.sh                       # with the real game: a changed build is the one served; a stale server is refused
tools/playtest/tests/planted-faults.sh                         # faults planted in the real engine, on the box (occasional: each costs a 110 MB copy)
```

Regenerate the rivals whenever the verb's tuning changes: a rival's time is only a rival if a
player in the same build could swim it. The real tapes and anything cut from a recording are
private: they are read where they are, never copied into a commit, and only landmark tapes are
ever written.

## Where things are

| | |
|---|---|
| `play.mjs`, `playtest.mjs` | play a policy in a closed loop; replay a fixed routine or a tape |
| `scenario.mjs`, `scenarios/` | the suites |
| `box.sh` | the harness on the box, second design (2026-12-20): fingerprinted copies, nothing removed. 04's `fly-box.sh` and the first design removed directories: do not use them |
| `lib/source.mjs`, `lib/served.mjs` | the fingerprint of a source; what a server really serves, against it |
| `lib/facts.mjs` | what the game itself said happened: the facts a pass can be required to show |
| `lib/footage.mjs` | the run-clock stamp on a captured run, and the check of the video against the record |
| `lib/performer.mjs`, `lib/synth.mjs` | the synthetic body |
| `lib/personas.mjs` | the personas and the filter |
| `lib/judge.mjs` | what a run says about the game |
| `lib/ghosts.mjs`, `rivals.mjs` | ghosts and ladders |
| `lib/capture.mjs`, `lib/pack.mjs`, `lib/mirror.mjs` | recording straight into one video (no frames on disk); the looked-at pack; the picture on the box (04's frame mirror) |
| `src/player.ts`, `src/inject.ts` | what runs in the page |
| `games/tidewater.mjs` | the adapter: what is sampled, what each move should be answered by, the keyboard player's keys. Owners add state and flags from their policies and never edit it; to have a move of yours timed, ask in `COORDINATION/REQUESTS.md` |
| `tests/` | `golden-signals` (23 streams, byte for byte), `kick-v2`, `lab-performer`, `lab-judge`, `lab-facts` (planted runs for the required facts: each one a mistake the lab made once or a fault it must not let through), `lab-tapes`; `lab-pipeline` and its `fixture/` (a stand-in game, never Tidewater); `lab-served-build.sh`; `planted-faults.sh` |
| `policies/lab-*.mjs` | the lab's own: `lab-flight` (+ `-s6b`, `-mc72`), `lab-glass`, `lab-glass-restore` (+ `-enhanced`), `lab-sound`, `lab-mute`, `lab-naturalist`, `lab-deep-getaway`, `lab-deep-oblique` (+ `-b`), `lab-fly-taxi`, `lab-build-marker`, and the fixture's `lab-fx-*`. Those built on an owner's policy read it at load, change nothing of it, and say SKIP on a tree that does not have it |
| `glide-compare.mjs` | two runs of 05's glide side by side; refuses the comparison unless started the same, no wingbeat, and the winds matched |
| `intake.mjs`, `clean.mjs` | recordings in; a list of what runs have left (nothing is removed) |
