# Execution order: what runs when, where, and beside what

Written by Claude Fable 5.2 on 2026-12-05; revised the same night (version 2) for storage. Read with `SHARED_CONTRACT.md`, which has the rules and the ownership table in full, and `STORAGE.md`, which has the measurements behind the disk and memory rules.

## Before you start anything

1. **Restart the Mac.** It had 6 GB free on Dec 5, with 25 GB of the disk held by swap; a restart clears the swap. Afterwards `df -h /System/Volumes/Data` should show about 20 GB free or more, which is what a wave needs. (Version 1 of this package asked for 40 GB. That was an allowance, not a measurement; `STORAGE.md` shows where the space really goes and why 20 is enough now.)
2. **Keep other heavy apps closed while agents are building,** Chrome above all. The Mac has 16 GB of memory, and memory decides how many sessions can run.
3. Glance at `MASTER_PLAN.md` section 7 (your decisions). None blocks the first two waves. Two of them make more room if you want it: lowering the box's root reserve, and archiving finished BodyArcade folders from the Mac to the box.
4. Nothing else. Keel sets up branches, worktrees, ports, the coordination folder and the store on the box (`~/tidewater-store/`) itself, checks both machines, and stops with a plain message if either is short of space.

## The shape

```
00 Keel ──► tag game-keel-v1
              │
              ├─► 01 The Verb ─────────┐
              ├─► 02 The Current ──────┤
              ├─► 03 Oars ─────────────┤
              ├─► 04 Seaplanes ────────┤
              ├─► 05 Bird ─────────────┼─► 10 First Light ─► YOUR HUMAN PASS ─► 11 After the Swim
              ├─► 06 Sound ────────────┤                                            │
              ├─► 07 Glass ────────────┤                    ┌───────────────────────┤
              ├─► 08 The Bay ──────────┤                    ├─► 12 Crew
              └─► 09 Playtest Lab ─────┘                    ├─► 13 Fleet and Traffic
                                                            ├─► 14 Shore and Legs
                                                            └─► 15 Share ─► 16 Showreel ─► 17 Performer
```

Wave 3 (12 to 15) can start as soon as First Light has produced `game/main` with everything merged; it does not have to wait for your pass, though 14 is better informed by it. Prompts 11 to 15 all branch from the `game-first-light` tag and are merged together afterwards by a **second run of prompt 10**, which tags `game-second-light`; 16 starts from that.

## Every prompt at a glance

Each prompt creates its own worktree and branch with Keel's script; you only paste the prompt. Ports are on 127.0.0.1.

| # | Prompt | Branch and worktree (`/Users/lekan/Dev/tidewater-game/…`) | Port | Needs first | Can run beside | GPU | Box |
|---|---|---|---|---|---|---|---|
| 00 | Keel | `game/main` in `00-keel` | 5200 | — | Nothing. Run it alone | Medium | **Creates the store** (`~/tidewater-store/`) and tests a round trip |
| 01 | The Verb | `game/01-verb` in `01-verb` | 5201 | 00 | 02–09 | **Heavy** (plays constantly) | No |
| 02 | The Current | `game/02-current` in `02-current` | 5202 | 00 | 01, 03–09 | Heavy | No |
| 03 | Oars | `game/03-oars` in `03-oars` | 5203 | 00 | 01, 02, 04–09 | Medium | Reads two or three boat packages; converts there or pulls them; store for clips |
| 04 | Seaplanes | `game/04-seaplanes` in `04-seaplanes` | 5204 | 00 | 01–03, 05–09 | Medium | No |
| 05 | Bird | `game/05-bird` in `05-bird` | 5205 | 00 | 01–04, 06–09 | Medium | Reads the murre and pteranodon packages; converts there or pulls them; store for clips |
| 06 | Sound | `game/06-sound` in `06-sound` | 5206 | 00 | 01–05, 07–09 | Light | No. Uses the ElevenLabs key |
| 07 | Glass | `game/07-glass` in `07-glass` | 5207 | 00 | 01–06, 08, 09 | Light | No |
| 08 | The Bay | `game/08-bay` in `08-bay` | 5208 | 00 | 01–07, 09 | **Heavy** (visual comparison) | Optional: reads a few environment models; store for frames and clips |
| 09 | Playtest Lab | `game/09-lab` in `09-lab` | 5209 | 00 | 01–08 | Medium | No |
| 10 | First Light | `game/main` in `10-first-light` | 5210 | 01–09 finished or parked | Nothing while it measures performance | Heavy, alone | No |
| — | Your human pass | The First Light build | 5210 | 10 | — | — | — |
| 11 | After the Swim | `game/11-after` in `11-after` | 5211 | Your pass | 12–15 with care (it touches detectors) | Medium | No |
| 12 | Crew | `game/12-crew` in `12-crew` | 5212 | 10 | 13, 14, 15 | Medium | Read-only, optional (swim and jump runtimes) |
| 13 | Fleet and Traffic | `game/13-fleet` in `13-fleet` | 5213 | 10, and your vehicle review point 3 | 12, 14, 15 | Medium | Reads several vehicle packages; converts there or pulls them |
| 14 | Shore and Legs | `game/14-shore` in `14-shore` | 5214 | 10; better after your pass | 12, 13, 15 | Medium | Reads the bicycle and skier packages; converts there or pulls them |
| 15 | Share | `game/15-share` in `15-share` | 5215 | 10 | 12, 13, 14 | Light | No |
| 16 | Showreel and launch kit | `game/16-showreel` in `16-showreel` | 5216 | 11, and 12–15 as far as they went | 17 after its shot list exists | Heavy while capturing | No |
| 17 | Performer direction | No code branch | — | 16's shot list | — | Light | No |

## How many at once

The contract allows all nine of wave 1 together. In practice the Mac's memory and its one GPU are the limit: each agent tests its work by running the game in a headless Chrome that takes about 1 GB, and the Mac has 16. So only **two game runs happen at a time on the whole machine** (the play slots in the contract's rule 17); agents queue for a slot. That keeps the browsers to 2 GB however many sessions are open, keeps swap from eating the disk, and keeps measurements honest. The cost is waiting: with nine sessions open, each will spend more time queued.

A comfortable way to run the wave, if you prefer not to launch nine sessions at once:

| Batch | Prompts | Why together |
|---|---|---|
| A | 01, 02, 06, 07 | The game and its two senses. Only 01 and 02 render heavily |
| B | 03, 05, 09 | Two bodies and the lab; start when A's heavy playing settles, or straight away if the machine keeps up |
| C | 04, 08 | The seaplanes are mostly built; the bay is the heaviest visual work |

Starting B and C while A is still running is fine if the Mac is otherwise idle. If you are using it for other things, keep to one batch at a time. Agents are told to repeat any measurement that the harness flags as taken under load or memory pressure, and to leave final performance evidence to First Light, which measures alone.

Fable usage: these are long tasks. Each prompt keeps a `PROGRESS.md`; if a session stops at a limit, open a new session and paste the resume line at the bottom of that prompt.

## Who owns which files

The full table is `SHARED_CONTRACT.md` section 4. In one line each:

- **00** the kernel and the host wiring, then frozen.
- **01** `src/arcade/body/`, `src/arcade/verb/`, verb events, the legs detector, the opt-in simulation and camera additions.
- **02** `src/arcade/director/`, `src/arcade/progress/`, session and progress, passages, pace events.
- **03**, **04**, **05** each their own `src/arcade/craft/<body>/`, events, models and one detector file.
- **06** `src/arcade/audio/` and audio assets. **07** `src/arcade/ui/`. **08** `src/arcade/world/bay/`, places, additions.
- **09** `tools/playtest/` except other owners' policy files.

Three shared seams keep them apart: the event bus (producers publish, sound and interface listen), the interface slots (nobody but 07 writes DOM or CSS), and the registries (nobody edits a central list).

## How agents talk to each other

Through files in `/Users/lekan/Dev/tidewater-game/COORDINATION/`, not through you: a status file each, an append-only `REQUESTS.md`, `DECISIONS.md`, `HUMAN_TEST_ADDITIONS.md`, and `LEKAN.md` for things only you can decide. Agents are told never to wait on a request: they stub behind the seam and carry on. You can read `LEKAN.md` whenever you like; it is the only file there that asks anything of you.

## Integration order (First Light)

Merged into `game/main` one at a time, running the checks after each:

1. **09 Playtest Lab** (tools only; gives the personas for everything after)
2. **01 The Verb** (the centre; changes the dolphin's options)
3. **02 The Current** (depends on the verb's events)
4. **07 Glass** (renders the slots the first two fill)
5. **06 Sound** (listens to everything)
6. **08 The Bay** (places and markers the events sit on)
7. **03 Oars**, **04 Seaplanes**, **05 Bird** (each a registered body; order among them does not matter)

Expected conflicts, all small if the contract was followed: the kernel's event and flag lists (additions by several owners), `packages/body-input/src/types.ts` (optional blocks), credits. Requests filed against the frozen kernel are reconciled here.

A prompt that did not finish is parked, not merged: its body or system is simply absent, and the log opens fewer chapters. Nothing else depends on it.

## Resource conflicts to know about

| Resource | Conflict | Rule |
|---|---|---|
| Mac GPU and memory | Every agent's headless Chrome (about 1 GB each; the Mac has 16 GB) | Two play slots for the whole machine; repeat flagged runs; First Light measures alone, uncaptured, with no transfer running |
| Mac disk | Capture frames (5 MB per second captured, while a run is being recorded), swap, run videos | Start a wave at 20 GB free; no captures below 12 GB; no game runs below 8 GB. Under 300 MB of untracked output per worktree; `frames/` always deleted; clips and videos go to the store |
| Ports | — | One per prompt, listed above |
| `node_modules` | All worktrees link to `/Users/lekan/Dev/posepuppet` | Nobody runs `npm install` in a worktree. A new dependency is a request to Keel or First Light, and needs a reason |
| Private tapes | Two regression tests read `/Users/lekan/Dev/posepuppet-playtest/.local/playtest/tapes` | Read-only; do not move that worktree |
| The box | Holds the model packages, the Codex queue and other work; 31 GB writable | Writes only in `~/tidewater-store/` (15 GB at most, and the box never below 12 GB writable); model packages read in place; CPU only, lowest priority, for offline preparation; never the GPU; no agents run there |
| Transfers to the box | They use disk and network while they run | They wait while a measurement is in progress; nothing the game loads is ever read over the network |
| ElevenLabs credits | One key | Only 06 generates audio; it checks the balance first and asks before paying |
| The live site | `quick-body-flight-demo`, where pushing `main` deploys | Only 15 reads it, and nobody pushes |

## What you do between waves

| When | You |
|---|---|
| Before wave 1 | Restart the Mac and check it has about 20 GB free; paste 00; when it reports done, paste the wave 1 prompts |
| During wave 1 | Nothing required. Optionally answer `LEKAN.md` |
| After wave 1 | Paste 10 |
| After 10 | **Your one human pass** with `HUMAN_TEST_PLAN.md` (about ninety minutes, recorded). Then paste 11 with your notes |
| After 11 | Decide which of 12–15 to run; do vehicle review point 3 if you want 13 |
| After wave 3 | Paste 10 again with the line "This is the second run: wave 1 is already merged; integrate 11 and 12 to 15." It merges them, replays the scenarios and tags `game-second-light`. Confirm its short checklist |
| Last | 16, then 17 |
