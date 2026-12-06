# Shared contract: what every implementation prompt agrees to

Written by Claude Fable 5.2 on 2026-12-05; revised the same night (version 2) with the storage and machine rules that `STORAGE.md` explains. Nine agents will work on one game at the same time. This document is what lets them do that without rewriting each other's files or building parts that do not fit. Every prompt in `prompts/` tells its agent to read this first.

Prompt `00 Keel` turns sections 4 to 7 into real code and may improve names and shapes while doing so. When it finishes, **the code and `docs/arcade/CONTRACT.md` in the repository are the authority**, and this file is the record of intent. If the two differ, follow the repository and say so in your notes.

## 1. Where the work happens

| Thing | Value |
|---|---|
| Repository | The PosePuppet repo; game app at `apps/tidewater-dolphin` |
| Starting point | Commit `31a2e4e` (branch `bodyarcade-tidewater-arcade`; on GitHub in `lekandigital/posepuppet-private`) |
| Existing worktree | `/Users/lekan/Dev/posepuppet-arcade` (detached at `31a2e4e`). Leave it as the reference; do not build in it after Keel |
| Game trunk | Branch `game/main`, created by Keel from `31a2e4e`. Tag `game-keel-v1` marks the contract baseline |
| Each prompt's branch | `game/<nn>-<name>`, cut from `game-keel-v1` (for example `game/01-verb`) |
| Each prompt's worktree | `/Users/lekan/Dev/tidewater-game/<nn>-<name>`, made by Keel's `tools/arcade/new-worktree.sh` as a copy-on-write clone of the Keel checkout, so it costs almost no disk until files change. It links `node_modules` the way the existing worktree does and has its own Vite cache |
| Dev server port | `5200 + nn` on `127.0.0.1` only (Keel 5200, Verb 5201, … First Light 5210). 5189 is pristine Tidewater; 5198 and 5199 belong to the old checkouts |
| Pose models for the dev server | `POSEPUPPET_PUBLIC=/Users/lekan/Dev/posepuppet/public` |
| The store, on the box | `box:~/tidewater-store/`, used only through `tools/arcade/store.sh` over SSH. It holds backup bundles, evidence clips and run videos, conversion work, masters and archives. Never anything the game loads at run time. See rules 10 and 15 to 17, section 10 and `STORAGE.md` |
| Shared notes between agents | `/Users/lekan/Dev/tidewater-game/COORDINATION/` (plain files, not in git; see section 9) |
| This package | The folder this file is in. Read-only for implementation agents |
| Each prompt's own record | A new folder in Context Dumps: `<today>/Tidewater <nn> <Name> run (<today>)/` with its `PROGRESS.md`, reports and contact sheets, 25 MB at most (section 3), following `/Users/lekan/Downloads/Context Dumps/AGENTS.md` |

Commits are local. **Nothing is pushed, merged into another agent's branch, deployed or published** by any prompt except where a prompt's header says Lekan has allowed it. After each milestone, back up with `tools/arcade/bundle.sh`: it writes an incremental bundle (`git bundle create … game-keel-v1..HEAD`), keeps only the latest per branch on the Mac in `~/.local/state/posepuppet/bundles/`, and copies every one to the store's `bundles/` on the box. A copy on Lekan's own box over SSH is a backup, not a push; the rule above is about GitHub, deployment and anything public.

**The repository's root `CLAUDE.md` and `.claude/rules/` describe the old shared-world checkpoints** (the box owns the branch, one checkpoint per session, a persistent headed Chrome window). For this work they are replaced by this contract. The rules from them that still hold are restated in section 2. Keel adds a short `apps/tidewater-dolphin/CLAUDE.md` saying so.

## 2. Rules that bind everyone

These come from Lekan's standing instructions. They are not negotiable inside a prompt.

1. **Tidewater's vendored source is never edited** (`apps/tidewater-dolphin/vendor/tidewater/`). Everything is an additive layer. With `?noArcade` the page is the Checkpoint 10 app exactly.
2. **Tiny Skies (`apps/flight`) is not touched.** Changes to shared packages (`packages/body-input`, `packages/pose-runtime`) are opt-in; with the options off, `node tools/playtest/tests/golden-signals.mjs` must report all 23 streams identical.
3. **The swim simulation's default behaviour and replay digest do not change.** New behaviour comes through opt-in setters or options, as `setKickModel` does.
4. **The player dolphin model is never changed or replaced.**
5. **Tidewater must still look like Tidewater.** Compare against the pristine build (`?original`, port 5189) from the same camera when you touch anything visual.
6. **Real models, not procedural stand-ins, in the finished game.** Existing stand-ins may remain until their replacement lands. Do not polish a stand-in.
7. **No real webcam in development.** Use the harness, landmark tapes and `?bodyVideo=`. The camera opens only on a person's click.
8. **No push, merge to `main`, deploy, publish, outreach or spending** without Lekan. The ElevenLabs key stays in `/Users/lekan/Dev/posepuppet/.env.local`; it never appears in code, logs, assets or commits. Check credits before a batch and ask before any paid top-up.
9. **Servers bind to 127.0.0.1.** No `git reset --hard`, `git clean -fd`, force-push, `pkill`, `killall`, or `|| true` to hide a failure. Stop only processes you started, by their id.
10. **The box is for storage, and only in one place.** The single writable directory is `box:~/tidewater-store/` (the store). Everything else on the box is read-only: model packages are read in place from `box:~/model-lab-handoff/dist/`, and nothing belonging to the model lab, its Codex queue or its sessions is ever written, started or stopped. CPU work on the box is allowed only for offline preparation (downloading, unpacking, converting, optimising) through `store.sh box-run`: lowest priority, at most four threads, only when the box's load allows, never left running. **Never its GPU:** every command runs with `CUDA_VISIBLE_DEVICES` empty. No Claude Code or other agent is started on the box, no sudo, no new service, port or scheduled job. If the box cannot be reached, carry on with the game and say so.
11. **No space models, no Rigs of Rods boats, no Wind Mirror work.**
12. **Honest numbers.** Active minutes, counts, metres, seconds, effort against the player's own usual. No calories to the digit, no heart rate from the camera, no health claims, no ranking of players' bodies.
13. **Shoulders (lean) is the default steering in every body.** Options live in the gear sheet. No body gets its own developer panel.
14. **Light and dark for every interface surface. Safari must work.**
15. **Disk and memory on the Mac.** The Mac has 16 GB of memory and, on Dec 5, had 6 GB of disk free with 25 GB held by swap (`STORAGE.md` has the measurements). The limits: no wave starts below 20 GB free; below 12 GB free, make no captured runs until you have offloaded and pruned; below 8 GB, make no game runs and write to `COORDINATION/LEKAN.md`. `store.sh preflight` checks these. Keep a worktree's untracked output under 300 MB, not counting caches: `frames/` is always deleted, and run videos and clips are pushed to the store and removed locally once their copy is verified. Do not keep a built `dist/`. **Delete only what you generated.** Never delete or move anything of Lekan's; for those, copy to the store, verify, and write the delete command for him. Record triangle counts and file sizes for every model you add; aim for 5 MB or less per model and say why when one is larger.
16. **Everything the game loads is a local file.** Runtime assets live inside the worktree on the Mac's internal disk and are committed to the repository. Nothing under `public/` or in a build may resolve to `/Volumes/` or any network path, and nothing is run from `/Volumes/Server`: that mount shows the whole box read-write, it is there for Lekan to browse the store, and agents never write through it. The finished game depends on no server. Anything prepared on the box comes back as a file, with the command and the input's checksum recorded in the credits so that it can be made again without the box.
17. **Two game runs at a time on the machine, and measurements alone.** Any run of the game in a browser, captured or not, takes one of two play slots in `COORDINATION/locks/`; the harness takes and releases it, and you wait when both are held. A performance measurement takes the machine alone: no other game run, no capture, no transfer in progress. Transfers to and from the box wait while a measurement is running.

## 3. Evidence and reporting

Every prompt reports under the four headings of `GAMEPLAY_VALIDATION.md`: mechanical correctness, automated play, looked-at quality, and what a person must judge. It never claims fun or feel from the first three. It adds its lines to the human test plan (section 9).

**Where evidence goes.** A prompt's Context Dumps folder is committed to a git repository that keeps every file for good, so it holds 25 MB at most: reports, contact sheets, and no more than three clips of about 3 MB each. Every other clip, and any run video worth keeping, goes to the store (`store.sh push <file> evidence/<nn-name>/`), and the folder carries an `EVIDENCE.md` that lists each stored file with its place in the store, size, checksum and what it shows. Lekan can open them in Finder under `/Volumes/Server/home/o/tidewater-store/`. Performance numbers come from uncaptured runs; a captured run is for looking at.

## 4. Module map and ownership

After Keel, the arcade layer is organised so that each prompt owns directories, not shared files. **Own** means you may create, change and delete. Anything not yours is read-only; if you need a change there, file a request (section 9).

Paths are under `apps/tidewater-dolphin/` unless they start with `packages/` or `tools/`.

| Area | Path | Owner |
|---|---|---|
| Kernel: event bus, registries, clock and seed, flags, shared types | `src/arcade/kernel/` | 00 Keel, then frozen (changes by request to 10 First Light) |
| Entry and host wiring | `src/arcade/index.ts`, `src/DolphinApp.js`, `src/DolphinAppUI.js`, `src/main.ts`, `src/arcade/world/{Fleet.js,preload.js,DockSite.js}` | 00 Keel, then frozen |
| Body layer, calibration, framing, the burst signal | `src/arcade/body/`; `packages/body-input/src/legs.ts` (new) | 01 The Verb |
| Body-input shared files | `packages/body-input/src/{types,schema,pipeline,index}.ts` | 00 Keel declares every optional block listed in section 6; afterwards changes by request only |
| The verb: surge, coil, burst, breach, flow, porpoise, breach camera | `src/arcade/verb/`; `src/arcade/play/Breach.ts`; the opt-in additions to `src/dolphin/sim.ts`, `src/input/swimControls.ts`, `src/dolphin/cameraRig.ts` | 01 The Verb |
| Verb events (breach line, deep hold, porpoise sprint) | `src/arcade/events/verb/` | 01 The Verb |
| Director, outing, the current, Luma | `src/arcade/director/` | 02 The Current |
| Progress: tide, marks, par, log, rivals, sea legs, calendar, ending data | `src/arcade/progress/`; `src/arcade/core/{Session,Progress}.ts` | 02 The Current |
| Passages and pace events (pod run, against the tide, escort, the narrows) | `src/arcade/play/Passages.ts`; `src/arcade/events/current/` | 02 The Current |
| Rowing | `src/arcade/craft/row/` (takes over `RowPhysics.ts`, `world/RowingBoat.js`); `packages/body-input/src/stroke.ts` additions; `src/arcade/events/row/`; `public/models/arcade/row/` | 03 Oars |
| Seaplanes | `src/arcade/craft/seaplane/` (takes over `FlightPhysics.ts`, `world/Seaplane.js`, `world/EngineModel.js`); `src/arcade/events/seaplane/`; `public/models/arcade/{m33,s6b,mc72}.glb` | 04 Seaplanes |
| Bird | `src/arcade/craft/bird/` (takes over `BirdPhysics.ts`); `packages/body-input/src/flap.ts` (new); `src/arcade/events/bird/`; `public/models/arcade/bird/` | 05 Bird |
| Sound | `src/arcade/audio/`; `public/audio/arcade/` | 06 Sound |
| Interface: every DOM element and stylesheet of the arcade layer | `src/arcade/ui/` | 07 Glass |
| The bay: places data, additions, wildlife, traffic, time and weather, markers' look | `src/arcade/world/bay/`; `src/arcade/play/Places.ts`; `src/additions/`; `public/models/additions/` | 08 The Bay |
| Playtest harness | `tools/playtest/` except `policies/` | 09 Playtest Lab |
| Policies | `tools/playtest/policies/<prefix>-*.mjs`, one prefix per prompt (`verb-`, `cur-`, `row-`, `fly-`, `bird-`, `ui-`, `bay-`) | Each owner; existing `tw-*` policies belong to Keel |
| Tests | `test/arcade/<area>/*.ts` (Keel splits today's `test/arcade.ts`) | Each owner for its area |
| Records | `docs/arcade/<nn>-<name>.md`, one per prompt; `docs/arcade/CONTRACT.md`; `docs/arcade/design/` (copies of this package's design documents) | Each owner; Keel for the last two |
| Credits | `public/models/arcade/<area>/CREDITS.md`, `public/audio/arcade/CREDITS.md` | Each owner; Keel makes `src/credits.ts` gather them |

Wave 3 prompts (12 to 15) get their ownership from First Light when it finishes; their prompts say what to expect.

## 5. How the parts talk: the kernel

The intent, for Keel to realise. Names may change; the roles may not.

### 5.1 The event bus

One typed publish and subscribe bus, `arcade.bus`. Producers never call consumers. Sound, interface, progress and the harness all listen to the same events.

| Event | Payload (in outline) | Published by |
|---|---|---|
| `body:calibrated`, `body:framing`, `body:lost`, `body:found` | calibration summary; `full` / `waist` / `seated` | 01 |
| `kick` | quality 0..1, rate | 01 |
| `surge:tier` | tier 0..3, direction | 01 |
| `dive:start`, `coil:full` | depth, coil | 01 |
| `burst` | power, tier, coil, reach | 01 |
| `air:apex` | metres, spins | 01 |
| `entry` | `clean` or `flat`, chain length | 01 |
| `porpoise` | count, speed | 01 |
| `stroke`, `row:run`, `row:powerten` | quality, rate, tier | 03 |
| `flap`, `glide`, `plunge`, `pullout` | quality, height, depth | 05 |
| `craft:board`, `craft:leave`, `craft:engine`, `craft:takeoff`, `craft:alight`, `craft:mishap` | craft id, kind | Kernel fleet; 03, 04, 05 |
| `place:arrive`, `place:first` | place id | 08 data, kernel detection |
| `passage:start`, `passage:end` | id, seconds, best | 02 |
| `event:offer`, `event:accept`, `event:decline`, `event:tick`, `event:end` | event id, the one number, mark earned | 02 (framework), event owners |
| `outing:start`, `outing:segment`, `outing:peak`, `outing:glide`, `outing:end` | length, mood, seed, segment name | 02 |
| `mark:earned`, `rival:beaten`, `log:entry`, `chapter:open`, `tide:kept`, `tide:lighthouse`, `tide:harbour`, `sealegs:level` | ids and values | 02 |
| `world:time`, `world:weather`, `world:appearance` | hour, sky, swell; the whale, a low pass | 08 |

Every event carries a timestamp. The bus keeps a short ring buffer that `window.__ARCADE.state()` exposes, so the harness can read what happened without each agent editing the adapter.

### 5.2 Registries

So that nobody edits `preload.js`, `Fleet.js` or a central list again.

- **Bodies and craft.** `registry.craft.add({ id, kind, name, chapter, berth, load(), create() })`. The craft object implements the interface `Fleet.js` already expects (`update, pose, velocity, camera, sample, moor, enter, canLeave, help, gauges, readout, status, wakeScale`, optional `hint, homeMark, telemetry, boardAt, bodyConfig`), written down as a TypeScript type. **Boarding must offer the craft the player is facing and nearest to, never a different one** (the Dec 5 regression).
- **Events.** `registry.events.add(card)`, where a card declares `id, body, effort ('easy'|'steady'|'hard'), seconds [min,max], usesLegs, needs (depth, room, place, chapter), begin(ctx), update(dt), number(), end()`. The director chooses and schedules; the owner implements.
- **Places.** `registry.places.add({ id, name, position or follow, radius, chapter, text })`.
- **Markers.** A small kit any owner may use for gates, buoys, pylons, light ribbons and ghost buoys (`kernel/markers`), with one plain default look. The Bay may restyle the kit; it does not have to place other owners' markers.
- **State providers.** `registry.state.add(name, fn)` adds a block to `window.__ARCADE.state()`.

### 5.3 The interface seam

No prompt other than 07 writes DOM or CSS. Others ask for interface through typed slots on `arcade.hud`:

| Slot | For |
|---|---|
| `ring` | The rhythm ring: pulse, quality, tier, coil |
| `number` | The one number during an event, with its unit and the mark thresholds |
| `cue` | One line of instruction in world terms; optional pose glyph |
| `place` | Arrival card |
| `prompt` | "Raise both arms to board the scull" |
| `gauges` | A craft's read-outs as data |
| `toast` | Small notices |
| `card` | Ending, log, calibration, welcome back, as data |

Keel ships a plain default renderer for each slot (using today's `hud.ts` and `arcade.css`) so that every agent can see its work. Glass replaces the renderers without changing the slots.

### 5.4 The sound seam

No prompt other than 06 creates audio nodes or adds audio files. Sound is driven by bus events. An owner who needs a sound that no event implies files a request naming the event to add.

### 5.5 Clock and seed

`kernel/clock` gives the local date, the week key, the day's seed and a seeded random stream per purpose (`route`, `weather`, `events`). Tests and the harness can set the date. Nothing else reads `Date` or `Math.random` for game decisions.

### 5.6 Flags

URL flags keep working (`noArcade`, `noCamera`, `noSave`, `noAudio`, `kick=legacy`, `turn=legacy`, `bodyVideo=`, `crafts=`, `hud=0`). Keel adds `open` (open bay), `date=YYYY-MM-DD`, `persona=`, `assist=`, `framing=`, `mood=`, `length=`. New flags are registered in `kernel/flags` with a one-line description so the list in `docs/arcade/CONTRACT.md` is generated.

## 6. Body signal additions

`BodySignal` stays version 1 and stays backward compatible: every addition is an optional block that is absent unless a profile switches it on. Keel declares the types; the owners fill them.

| Block | Fields (in outline) | Owner |
|---|---|---|
| `legs` | `crouchRate` (signed, per second, against the calibrated standing speed), `squatDepth` (0..1 of calibrated), `burst` event with power, `hop` event for porpoising | 01 |
| `swim` (exists) | adds `quality` 0..1 per kick | 01 |
| `stroke` (exists) | adds `length` (0..1 of calibrated reach), `hinge` (hips and knees bending), `quality` | 03 |
| `flap` | `count`, `rate`, `span`, `symmetry`, `tuck` 0..1, `quality` | 05 |
| `gait` (exists) | unchanged; consumed by 14 later | — |

**Calibration** is one object stored with progress and published on `body:calibrated`: upright, lean range, kick depth and comfortable cadence, squat depth, standing speed, reach and raise, stroke length, wing span, framing. 01 owns its structure and the sea trial; 03 and 05 add their fields through it.

## 7. Progress document, version 2

One JSON document in localStorage. Key moves to `bodyarcade.tidewater.progress.v2`; version 1 is read once, migrated without loss and left in place. 02 owns the schema. Other prompts store their data through `progress.section('<area>')`, which gives them a namespaced object and a save call, so they never edit the schema file.

Outline: `v`, `weeks`, `totals`, `records` (bay records per body), `places`, `feelings`, `calibration`, `marks`, `par`, `log` (chapters, entries), `rivals`, `sealegs`, `cosmetics`, `settings` (assist, framing, mood, open bay), `sections` (per area).

Export and import as a file are part of version 2.

## 8. Assets

- **Format the engine reads:** binary glTF with embedded buffers; no Draco, no meshopt, no sparse accessors, no morph targets. Rigid models with named pivots go through `EngineModel`; skinned models through the vendored `engine/render/Skinning.js` (see `src/dolphin/DolphinSkinnedModel.js`). Loaders and materials from three.js do not apply. The model lab's packages ship a `runtime/shared/loadPackage.ts` written for three.js; use it as a description of the package, not as code to import.
- **Where models are:** characters on the Mac at `/Users/lekan/Dev/bodyarcade-threejs/local/rig-library/lab/<id>/`; vehicles and animals on the box at `~/model-lab-handoff/dist/{vehicles,animals}/<slug>/`, read in place and never copied wholesale; seaplanes already in the game. To use a package, either convert it on the box's CPU with `store.sh box-run` (the work goes in the store's `work/<nn-name>/`) or pull that one package to local scratch; either way bring back only the finished file and delete the scratch copy. The packages are small (the rowboat is 17 MB, the scull 2.5 MB).
- **Masters and candidates** (unoptimised models, full-size textures, sound candidates, anything that is not shipped) live in the store's `assets/<nn-name>/`, not in the repository and not on the Mac.
- **Every model you add** gets a line in your area's `CREDITS.md` with source, author, licence, and what you changed. If a package's licence is recorded as unknown, use it in development, flag it in your record, and list it under "for Lekan to decide before any public build". Lekan has said he holds licences for every aircraft; record that statement for the seaplanes and ship the authors' notices.
- **Scale is real.** Metres. State the reference you used.

## 9. Coordination between agents

A shared folder outside git: `/Users/lekan/Dev/tidewater-game/COORDINATION/`. Keel creates it.

| File | Use |
|---|---|
| `STATUS/<nn>-<name>.md` | Each agent overwrites its own: branch, last commit, what works, what is in progress, what it needs. Updated at every milestone |
| `REQUESTS.md` | Append-only. One entry per request to another owner or to the kernel: date, from, to, what, why, the smallest change that would do. The owner answers in the same entry |
| `HUMAN_TEST_ADDITIONS.md` | Append-only. Each agent adds the lines only a person can check for its work, in the format of `HUMAN_TEST_PLAN.md` |
| `DECISIONS.md` | Append-only. A decision that affects another agent (a renamed event, a changed unit), with the reason |
| `LEKAN.md` | Append-only. Things only Lekan can decide. Keep working on everything that does not depend on the answer |
| `locks/` | The two play slots and the measurement lock (rule 17). The harness manages them, and a lock left by a dead process is cleared automatically |

Read `REQUESTS.md` and `DECISIONS.md` when you start, at each milestone and before you finish. **Do not wait for an answer.** Build against the contract, stub what you lack behind the seam it will arrive through, and note the stub. If a request to the frozen kernel is small and blocks you, make the change on your own branch in a separate, clearly labelled commit, record it in `DECISIONS.md`, and First Light will reconcile it.

## 10. Machines

- **The Mac is where the game runs.** Rendering, tracking, physics, every browser and every benchmark are on the MacBook M5, natively, from its internal disk. It has 16 GB of memory, and memory is the real limit: one headless Chrome running the game uses about 1 GB, plus a quarter of a gigabyte for its dev server.
- **Play slots:** two game runs at a time across all agents (rule 17). The harness records load, free memory, swap in use and free disk with every run and flags a run taken under pressure; repeat a flagged measurement before relying on it. Final performance evidence belongs to First Light, measured alone and uncaptured.
- **Concurrency:** three or four sessions at once is comfortable. All nine can be open if the Mac is otherwise idle, because the play slots keep the browsers to two; they will wait on each other more.
- **The box is the store.** It has 32 cores and 94 GB of memory, which this work uses lightly and only for offline preparation. Its disk had 31 GB writable on Dec 5; the store takes 15 GB at most and never leaves the box under 12 GB. Its GPU is not used. Its Chrome cannot run WebGL until a reboot, so nothing is rendered or tested there. Transfers run at about 46 MB a second and always start from the Mac.

## 11. Done

A prompt is finished when: its deliverables exist; the repository's existing checks and its own pass; the golden signals and the default simulation digest are unchanged; `?noArcade` is unchanged; it has been played by at least three personas and looked at; its record in `docs/arcade/` and its Context Dumps `PROGRESS.md` say what was built, what each level of evidence shows and what is left; its status file, human-test lines and any requests are written; its work is committed and bundled; its kept clips are in the store with an `EVIDENCE.md`; and its worktree holds no leftover frames, videos, builds or staging copies.
