# 00 Keel: the foundation (record)

Prompt 00 of the Tidewater game package (v2), run by Claude Fable 5.2 on 2026-12-06 on the MacBook
M5. Branch `game/main`, from `31a2e4e`; tag `game-keel-v1`. No helpers were used.

What every later prompt needs is in `CONTRACT.md`. This file is the record: what was done, what
each level of evidence shows, what is left, and the missing write-up of milestone 7.

## What was built

| | Where |
|---|---|
| Storage and machine tools | `tools/arcade/`: `store.sh`, `bundle.sh`, `new-worktree.sh`, `remove-worktree.sh`, `dev-server.sh`, `check.sh`, `check-local-assets.mjs`, `gen-flags.mjs`, `shot.mjs`, `limits.env`, `lib/{locks,limits,machine,clone-tree}.mjs` |
| Harness | play slots and the measurement lock in every `launch()`; `--measure`; capture at 30 frames a second with a disk limit, frames always deleted; machine state and `pressure` in every run; the adapter reads `__ARCADE.state(keys)`; policies declare `state` and `flags`; `--date` |
| The store | `box:~/tidewater-store/` with its README and `MANIFEST.tsv` |
| Boarding fix | `src/arcade/kernel/boarding.ts`, `world/Fleet.js`, `craft/row/RowingBoat.js`, `craft/seaplane/Seaplane.js`; policy `tw-row` |
| Kernel | `src/arcade/kernel/`: `bus`, `events`, `registry`, `craft`, `places`, `clock`, `flags`, `keel.flags`, `hud`, `markers`, `sound`, `boarding`, `index` |
| Modules | `src/arcade/modules.ts`; `core/module.ts`, `craft/row/module.ts`, `craft/seaplane/module.ts`, `play/{places,passages,breach}.module.ts`, `ui/module.ts`, `world/module.ts` |
| Moves | `craft/row/` (RowPhysics, RowingBoat), `craft/seaplane/` (FlightPhysics, Seaplane, EngineModel), `craft/bird/` (BirdPhysics); berths into each craft's registration; the old HUD into default slot renderers (`ui/hud.ts`) |
| Body signal | `legs`, `flap`, `swim.quality`, `stroke.length/hinge/quality` declared in `packages/body-input/src/{types,schema,index}.ts` |
| Progress | `progress.section(name, defaults)`; day and week keys from the kernel clock |
| Tests | `test/arcade.ts` is a runner over `test/arcade/<area>/`; 201 checks in 12 files |
| Records | `docs/arcade/{CONTRACT,00-keel,FLAGS}.md`, `docs/arcade/design/`, `apps/tidewater-dolphin/CLAUDE.md` |
| Coordination | `/Users/lekan/Dev/tidewater-game/COORDINATION/` |

## Evidence

Reported under the headings of `design/GAMEPLAY_VALIDATION.md`. Nothing here says the game is fun
or that boarding feels right: no person has played it.

### 1. Mechanical correctness

| Check | Before (`31a2e4e`) | After (`game-keel-v1`) |
|---|---|---|
| `npx tsc --noEmit` | pass | pass |
| `test/unit.ts` | 101 | 101 |
| `test/controls.ts` | 99 | 99 |
| `test/arcade.ts` | 74 in one file | 201 in 12 files (the same 74, plus 47 boarding, 80 kernel and progress) |
| Golden signals | 23 of 23 | 23 of 23 byte-identical |
| Kick v2 | all pass lines met | all pass lines met |
| Local assets only | (new) | pass: 232 files under `public/` and `src/` |
| Flag list current | (new) | 19 flags |

Storage tools, each exercised on the real machines:

- **Round trip.** `evidence/00-keel/roundtrip-test.bin` (3 MB) pushed, verified by SHA-256 at both ends, listed, pulled back with the same checksum; a folder likewise; `store.sh verify` clean.
- **Refusals.** Forced limits (`TW_MAC_WAVE_GB=999`, `TW_MAC_CAPTURE_GB=999`, `TW_BOX_FLOOR_GB=40`, `TW_STORE_MAX_GB=0`) each refused with a plain message; a bad place and a name with a space refused; with `TW_BOX_HOST=unreachable.invalid` every command (status, preflight, push, pull, ls, verify, box-run, init, rm) exited 3 saying the box cannot be reached, and `preflight --local` and every game check still passed.
- **`--remove-local`** deleted a scratch file after verifying, and kept a git-tracked file. **`rm`** refused files owned by another prompt.
- **`box-run`**: `CUDA_VISIBLE_DEVICES` empty, four threads, cores 28 to 31, nice 19, idle I/O class, in `work/00-keel/`; refused with `TW_BOX_MAX_LOAD=0`; a 30 s sleep was stopped by a 2 s limit (exit 124).
- **Locks.** With both play slots held, a third run waited and started when one freed; a measurement waited for the running game, then held the machine; a `store.sh push` waited for the measurement; a lock left by a dead process was cleared.
- **Worktree.** `new-worktree.sh 99 throwaway` made a clean worktree as a copy-on-write clone: **3 MB of disk** (with Node's `COPYFILE_FICLONE` it was 320 MB: that flag copies in full on macOS, and `COPYFILE_FICLONE_FORCE` answers ENOSYS). `check.sh` passed in it, its dev server ran on port 5299 with its own Vite cache, and `remove-worktree.sh --delete-branch` removed it.
- **Capture.** A 30-second captured run now writes **79 MB of frames at exactly 30 a second (2.6 MB a second)**; before, 154 MB at 58 a second (5.1 MB a second). The game held 60 fps while captured. Frames are gone afterwards.
- **A leak found and closed.** The dev server ran the build's `closeBundle` hook whenever it restarted or closed and left a 140 MB `dist/` in the worktree. It now fills `dist/` only on a real build.

### 2. Automated play, through the body layer (`--inject`)

Synthetic player, 220 ms reaction, the real continuity filter and body-input, no keys except B in
`tw-breach`. Apple M5, headless Chrome, WebGPU, 1280×720, one run at a time.

| Policy | Before | After |
|---|---|---|
| `tw-tour` | PASS, 4 of 4; upright 2.2 s; wreck 15.0 s, temple 11.9 s, breach 13.5 s, dock 9.8 s | PASS, 4 of 4; upright 2.2 s; 15.0, 12.0, 13.6, 10.0 s; 60 fps |
| `tw-breach` | PASS: 2.5, 0.3, 2.2 m | PASS: 2.5, 0.5, 2.5 m |
| `tw-row` | **FAIL**: never offered the scull in 90 s | **PASS**: offered the scull at 15.5 s (after the S.6B), aboard 1.5 s later, 210 m rowed, top 4.2 m/s, back and stepped off at 95 s |
| `tw-row-boat` | **FAIL**: offered the rowboat at 47 s, arms up 12 s, not taken aboard | **PASS**: offered at 16.6 s (after the M.C.72), aboard 1.5 s later, 141 m, top 2.3 m/s, stepped off |
| `tw-keel-seams` | (new) | PASS: date set by the policy, fleet limited by a flag, extra state blocks, bus and interface slots read |
| `tw-fly` | FAIL (not Keel's): aboard the M.33 in 1.5 s, still beside the float after 50 s | FAIL, the same way (below) |

The November figures for rowing were 4.2 m/s in the scull and 2.3 m/s in the rowboat: unchanged.

### 3. Looked at

- **Each craft's prompt.** The dolphin placed level with each of the five craft, 3 m off the float's seaward edge: the prompt names that craft in all five stills (`contact-prompts.jpg` in the run folder). From there the dolphin's camera is under water; the craft are seen from below.
- **Rowing contact sheets** (`tw-row`, `tw-row-boat`): swimming in, the offer, aboard beside the float, under way, the mark, back, stepped off. The bar, the body help, the read-outs and Tidewater's gauges are where they were.
- **Nothing else moved.** Deterministic stills (`shot.mjs --bench`, 120 stepped frames, free camera) of the float from the sea, from the shore and from the pier, on this build and on `31a2e4e` served from a throwaway clone on port 5198:

  | View | SSIM against `31a2e4e` | PSNR |
  |---|---|---|
  | From the sea | 0.9995 | 49 dB |
  | From the shore | 0.9999 | 64 dB |
  | From the pier | 0.9998 | 56 dB |
  | `?noArcade` | 0.9999 | 62 dB |
  | The same build against itself (run-to-run noise) | 0.9998 | |

  In the amplified difference the only thing that lights up is the key cap of Tidewater's own prompt pill, mid-animation. The float, its fittings and all five craft are where they were.
- **The default markers** (`?markers=demo`): pylons, a gate, a ribbon of wands, a buoy with a topmark, a labelled point, a ghost. The first buoy and ribbon floats were unreadable (dark): Tidewater shades anything within about 0.9 m of the waterline as wet. They were rebuilt taller, and looked at again: the pylons, the wands' white heads and the buoy's orange topmark read from twenty metres; the buoy's body is dark, as everything at the waterline is.
- **`?noArcade`**: `DolphinApp.js` and `main.ts` are untouched; `DolphinAppUI.js` changed in two lines that run only when the arcade exists; the still matches.

Not looked at: light and dark, and Safari (nothing visual was added that a player sees); sound (none).

### 4. What a person must judge

Added to `COORDINATION/HUMAN_TEST_ADDITIONS.md`: whether the craft offered is the one a person
expects as they swim along the float; whether a boat behind the float is findable at all; whether
raising both arms boards what they meant; whether stepping off by lowering and raising the arms is
natural; whether "N for the next craft" is noticed.

## The boarding regression, exactly

At `31a2e4e` both rowing policies failed. From the runs' own samples:

1. The policy aimed 4 m to the **shore side** of the boat. The water there is about 1.9 m; the swim simulation treats water under 1.8 m as shore (`MIN_SWIM_DEPTH` in `src/dolphin/tidewaterWorld.ts`) and pushes a swimmer away within a 12 m band (`SHORE_PUSH` in `sim.ts`). The dolphin was carried east along the contour, under the float, out past the pier and back round. It never reached the boats' side.
2. From the seaward side the nearest boarding **point** was always a seaplane's: their points are on the float's seaward edge (z = +0.2), the boats lie behind it (z = −3.3 and −3.8).
3. When a boat did become nearest (under the float), the arms-up hold took 0.8 s, the dolphin glided on at 5 m/s, and the game boarded **whatever was nearest when the hold completed**; with the arms still up it then stepped off again 2.3 s later.

The rule that replaced it is in `CONTRACT.md` section 5. It took four playtest rounds to get right,
and each round's finding is now a unit test:

- the first latch was dropped on the very frame the hold completed (a logic slip the pure tests did not model, so the whole decision became one tested class, `Boarding`);
- "the offer when the arms arrive" is too late: the player answers the prompt they saw when they began to raise them, about 0.7 s earlier for the synthetic player;
- a hold that completes before the boat is near enough to step off must wait, not be thrown away;
- the boats' reach has to span the float: at 8 m a swimmer level with the scull was carried out of reach within two seconds.

## The chase camera, for prompt 01

**What is wrong.** The dolphin's chase camera (`src/dolphin/cameraRig.ts`, collision in
`TidewaterCameraCollision`, `src/dolphin/tidewaterWorld.ts`) goes through moored hulls, wings and
floats, and sits under the float among its drums. Seen in the Dec 5 `tw-row` sheet at 80 s and in
today's prompt stills (the M.33's red hull across the top of the frame from below).

**Why.** The camera collides with the terrain, with Tidewater's `Colliders` (the float's deck is
there, as an 8 cm slab, and the guide piles as cylinders), and with boxes added through
`camCollision.addBox`. Only Tidewater's own boat has a box. The arcade's craft have no colliders at
all (they must not: the dolphin swims under them, and a rowing boat resolves itself against
`colliders`), and the float's drums are drawn but not solid.

**The small way in.** `app.dolphin.camCollision.addBox(cx, cz, hx, hz, rotY, yMin, yMax)` is public
and camera-only. A box per moored craft at its berth, and one for the float's drums, would do it.
Suggested sizes (half extents along and across the hull, heading −π/2): scull 4.1 × 0.35, rowboat
1.9 × 0.8, each seaplane's fuselage and floats 4.6 × 2.0 (the M.33 3.3 across), y from −0.6 to 3.2;
the float 19.7 × 1.25 at x 33.7, y from −0.9 to 0.7.

**Why it was not done here.** The boxes are static and cannot be removed, while a craft leaves its
berth when boarded (harmless, since the dolphin's camera is not in use then, but it is a trap for
later). More to the point, the dolphin swims **under** the float to reach nothing: its camera wants
to sit behind and above it, inside the float's box, and `clampPoint` would push it out sideways at
exactly the moment the player is reading a boarding prompt. That needs tuning by eye by whoever owns
the camera, and 01 is about to rebuild it for the breach.

The craft's own chase camera (`Fleet.chase`) only keeps above the sea and the ground. It passes
through the float and the pier when a boat is brought in close. That is 03's and 04's.

## Milestone 7 (the Schneider seaplanes): the record that was never written

November's `ARCADE.md` stops at milestone 6. This is milestone 7 as it stands in the code at
`31a2e4e` (commits `3bcc20a`, Fable's uncommitted work checked in by Codex, and `31a2e4e`, Codex's
re-mooring), moved by Keel into `craft/seaplane/` without change. After this, the milestone numbers
are retired: work is named by prompt.

**What exists**

- **Three aircraft** at the float: the Macchi M.33 (1925), the Supermarine S.6B (1931) and the Macchi-Castoldi M.C.72 (1934). `public/models/arcade/{m33,s6b,mc72}.glb` (4.2, 4.1 and 2.0 MB), byte-identical to the Flight Playground demo's files, with `CREDITS.md` and a `manifest.json` of sources and checksums; `tools/assets/seaplanes.mjs` copies and checks them. Lekan has said he holds licences for every aircraft; the models' own metadata names FlightGear authors, and `CREDITS.md` records both.
- **`EngineModel.js`** (219 lines): loads a rigid glTF node tree into Tidewater's engine with its own animation clips, repairs materials the way the demo does, hides named meshes. No skins, no morph targets.
- **`Seaplane.js`** (547 lines): the craft. True size; propellers on the file's own spin clip at a rate that follows the throttle; ailerons, elevators and rudder move; rides the sea on a damped spring, rises on its floats as it planes; spray from the float steps and a burst on touchdown; grounding, sliding contact with solid things at taxi speed, a mishap at speed (then towed back to the mooring); hints for each phase of the flight in the prompt; a mark that shows the way home beyond 160 m; a close and a far chase view (C); R puts her back on her mooring.
- **Body controls**: arms spread opens the throttle (it stays where it is left), sitting low closes it, leaning sideways steers on the water and banks in the air, leaning back is stick back. Both arms up is boarding and stepping off, so it is not the throttle. Keys: E / Q throttle, Shift full power, W / S, A / D.
- **`FlightPhysics.ts`** (406 lines, 120 Hz): each aircraft's own weight, wing, power and drag from historical figures; lift, stall, thrust falling with speed, water drag with a hump, torque swing on the take-off run, touchdown and crash conditions, wind; and a flying aid (`assist`) that turns the stick into a bank and a climb, levels her hands-off, limits bank to what the speed can carry, and settles her onto the water with the throttle closed.
- **Berths** alongside the float's seaward edge, bows west, boarded at the dock-side float (`boardAt`).
- **Policies**: `tw-fly` (M.33), `tw-fly-s6b`, `tw-fly-mc72`.

**What was verified**

- `test/arcade/seaplane/physics.ts` (25 checks, passing today): top speeds within 3% of the documented 346, 630 and 709 km/h; each gets off the water under her own power, climbs away, turns right on a right bank at about two g; the S.6B swings left by tens of degrees on the run and the contra-rotating M.C.72 does not; a stall sinks; a flat slow level arrival is a touchdown and a dive or a dug-in wing is not; a headwind shortens the run; a whole flight on the flying aid from the water and back onto it for all three; hands off after lift-off she holds level.
- Today, by body: the dolphin reaches the M.33, both arms up, **aboard in 1.5 s**; arms spread starts the engine (starter at 22 s, running at 24 s); she taxis away from the float at up to 18 km/h.
- Today, looked at: all three moored alongside, from the sea, the shore and the pier (the stills above).

**What was not**

- **No flight has ever been completed by body.** `tw-fly` fails today exactly as on Dec 5: 50 s after boarding it reports "still beside the float", having taxied 247 m. Its `taxi-out` stage waits for the heading to be within 0.08 rad of −0.3 rad *and* 12 m clear of the berth; the heading settles at about −0.384 rad (−22°), 0.084 rad off, so the test is missed by a hair for the whole 50 s while the throttle is pumped between 0 and 0.35. Whether that is the policy's tolerance or a steady steering error under the body mapping was not investigated: it is 04's. The November record's only body-flown run "died at 20 s".
- No time trial, no pylon course, no events. `Seaplane.sample()` returns `working: false`: flying counts no active time, and nothing tells the player so.
- No real camera, no sound, no person. The wings pass over the float between the guide piles by eye only; nothing checks them against the piles.
- `tw-fly-s6b` and `tw-fly-mc72` were not run.

## Decisions, with reasons

| Decision | Why |
|---|---|
| Mac first, box second (`CONTRACT.md` section 8) | Lekan asked for the arrangement to be decided for the measured machines: 34 GiB free on the Mac, 30 GiB writable on a box that is 99% full for ordinary accounts |
| Limits in one file, overridable by environment | Shell and Node agree; tests force refusals without editing anything |
| Every harness `launch()` takes a play slot | Later scripts queue without their authors remembering to |
| Modules found by `import.meta.glob`; per-frame systems | The package's registries left no way for an owner to get a frame or to be loaded without editing `index.ts` |
| Events extended by declaration merging | Nine owners adding events to one file is the collision the prompt exists to prevent |
| `pipeline.ts` not touched | The prompt asked for types only, and Tiny Skies shares the package |
| Places detection in the kernel, place data with 08 | The contract's split; passages and events need the exact crossings every frame |
| The ending, the guide and Breach left as they were, behind slots | A refactor: if a frame looks different, find out why |
| What modules preload is built on its own random generator in `?bench` mode | 112 pooled marker objects drew ids from the seeded generator and moved the birds in every reference shot (SSIM 0.966); with this, 0.9995 or better |
| The dolphin's camera left alone | Above |
| One game run at a time from 05:40 | Two at once took swap from 4.4 to 6.7 GB and free disk to 10 GiB |

## What is left

Everything in `CONTRACT.md` section 10. Besides those:

- The harness's capture still writes loose frames (2.6 MB a second); rolling encode is 09's.
- `tools/playtest/tests/tidewater-e2e-video.mjs` was not run (it needs one of the private clips).
- `apps/tidewater-dolphin/ARCADE.md` is November's record and is left as written, with a pointer here.
- The store holds one test file (`evidence/00-keel/roundtrip-test.bin`), the Keel bundle, and the two rowing run videos.
