# Storage plan: the Mac, the box, and what really needs the space

Written by Claude Fable 5.2 on 2026-12-05 (late evening), for version 2 of this package. Everything marked **measured** was measured tonight; the box was only read, never written.

## The answer in short

- **The 40 GB was my allowance, not a measured need.** The project's own files are small. What can fill the Mac during the build is (a) frames written while a playtest is being captured and (b) swap, because the Mac has 16 GB of memory. Neither can live on the box.
- **The box cannot take 40 GB today.** It has 123 GB free, but 92 GB of that is the filesystem's reserve for root. Your account can write **31 GB**. That is still plenty for what belongs there.
- **So the fix is three things together:** make the build need far less local disk; put everything that is not needed at run time on the box; and run fewer browsers at once, which is a memory limit as much as a disk one.
- **With that, the Mac needs about 20 GB free to start, not 40.** It has 6 GB free now, and 25 GB of its disk is currently held by swap. A restart should return most of that.
- **Everything the game loads, and every performance measurement, stays on the Mac's internal disk.** Nothing is run from the box, nothing uses its GPU, and the finished game has no need of it.

## What I measured

### The Mac (MacBook M5)

| Thing | Measured |
|---|---|
| Memory | 16 GB |
| Disk free | 6.3 GB of 460 GB (it was 10 GB two hours earlier) |
| Disk held by swap (the VM volume) | **24.7 GB** |
| Processes | 119 Chrome processes open besides this session |
| One checkout of the game repository | 261 MB (3,133 files). The game app is 105 MB of it |
| Shared `node_modules` (linked, not copied, into each worktree) | 0.4 GB, once |
| The repository's git store | 1.2 GB, once |
| A copy-on-write clone of a file on this disk (`cp -c`) | Costs about 0 MB |
| **A captured playtest, while it runs** | **154 MB of frames for 30 seconds: 5.1 MB per second.** 1,745 JPEG frames at 90 KB each, 58 a second. They are deleted when the video is made |
| A captured playtest, afterwards | About 8 MB per 30 seconds (video 4, samples 2.7, a highlight clip 1) |
| One headless Chrome running the game | About 1.0 GB of memory (three processes), plus 0.26 GB for its dev server |
| Context Dumps git store | 5.3 GB, and everything committed to it stays for good |
| Claude Code session logs | 2.7 GB now; each long session adds tens of megabytes |

### The box

| Thing | Measured |
|---|---|
| Filesystem | One: `/`, 1,813 GB, ext4 |
| Free blocks | 123 GB |
| **Writable by your account `o`** | **31 GB.** The other 92 GB is the 5% that ext4 reserves for root |
| CPU and memory | 32 cores, 94 GB; load about 6 from other work at the time |
| GPU | Not queried further and not used |
| Model packages | Vehicles 4.0 GB, characters 4.7 GB, animals 0.12 GB. The ones this game needs first are tiny: rowboat 17 MB, old rowboat 41 MB, scull 2.5 MB, kayak 25 MB, water-skier 3.3 MB, helipad 0.8 MB |
| Tools present | rsync 3.2.8, node 20 and 22, python3, ffmpeg, git, zstd. No Blender or glTF tools on the path |
| Link to the Mac | 46 MB a second in each direction over SSH: 1 GB in about 22 seconds |
| Other facts | The Mac cannot be reached from the box (Remote Login is off), so every transfer starts on the Mac. The Mac's `rsync` is the older `openrsync`. The whole box filesystem is also mounted read-write on the Mac at `/Volumes/Server` |

## What would have used 40 GB, item by item

| Item | Under the first version of this package | Must it be on the Mac? | Now |
|---|---|---|---|
| Nine checkouts | 2.3 GB | Yes | About 0: worktrees are made as copy-on-write clones and only changed files cost space |
| **Capture frames** | A ten-minute captured outing writes 3.1 GB before it is encoded; nine agents doing that at once, 28 GB; a thirty-minute soak, 9 GB | Yes, while capturing | Capture at 30 frames a second (the video's own rate), encode in rolling pieces, and allow two game runs at a time on the machine: a few hundred megabytes at most |
| Kept videos and samples | Several GB over hundreds of runs | No | Contact sheets and reports stay; clips and videos go to the box |
| Model packages copied over | Under 0.2 GB for the first wave | Only the final optimised file | Packages stay on the box; conversion can run there on the CPU; only the result comes back |
| Backup bundles | 0.45 GB already there, growing | No | Latest per branch on the Mac, history on the box |
| Evidence in Context Dumps | Unbounded, permanent | No | 25 MB per prompt; the rest on the box |
| Sound candidates and masters | 0.3 to 1 GB | Only the shipped files | Candidates and masters on the box |
| Your test-pass recordings | Perhaps 5 to 15 GB (not measured; depends on how you record) | While they are being processed | Archived to the box afterwards, when you say so |
| Showreel captures | Perhaps 5 to 10 GB | One take at a time | Masters to the box as each take is done |
| **Swap** | Nine agents, each with a 1 GB browser and a dev server, on a 16 GB machine | **Yes, always** | Two game runs at a time; three or four sessions at once; restart before starting |
| Session logs, system caches | 1 to 2 GB more | Yes | Unchanged |

So the honest reading of "40 GB": about a third of it could never have gone to a server, about a third disappears with a better way of working, and the rest is archives that the box holds easily.

## The arrangement

**On the Mac's internal disk (the working set):** the git store, the worktrees, `node_modules`, every asset the game loads, the pose models, the playtest harness and its scratch space, the private landmark tapes, session logs. Budget: about 5 GB for the first wave, on top of whatever swap the machine needs.

**On the box, in one new directory `~/tidewater-store/` (the store):** backup bundles, evidence clips and run videos, model conversion work, sound candidates and masters, public-build archives, showreel masters, and your recordings once processed. Budget: 15 GB to begin with, and never so much that the box drops below 12 GB writable.

**Left where it is:** the model library stays in `~/model-lab-handoff/dist/` on the box and is read in place, not copied into the store. The twenty characters already on the Mac are used from where they are.

### Rules that keep the game and the measurements honest

1. **Nothing the game loads comes from the box.** Every runtime asset is a file inside the worktree on the internal disk. A check fails the build if anything under `public/` or the built output resolves to `/Volumes/` or any network path.
2. **Nothing is run from `/Volumes/Server`.** That mount is for you to browse the store in Finder. Agents move files with `ssh` and `rsync` only, and never write through the mount, because it exposes the whole box read-write.
3. **Two game runs at a time on the whole machine** ("play slots"), whether captured or not, because each is a 1 GB browser on a shared GPU. Agents wait for a slot; the harness takes and releases it.
4. **Performance is measured alone and uncaptured:** no other game run, no transfer to or from the box in progress, no capture, and the run records free memory, swap in use, free disk and load so that a measurement taken under pressure is flagged and repeated.
5. **Transfers never overlap a measurement.** The transfer tool waits while a measurement holds the machine.
6. **The finished game needs no server.** It is static files and a browser. Anything prepared on the box is committed into the repository as a file, with the command and the input's checksum recorded, so it can be made again without the box.

### Rules for the box

1. **One writable place:** `~/tidewater-store/`. Everything else on the box is read-only for this work, as before. The model lab, its queue and its sessions are never touched.
2. **Storage first.** CPU work is allowed only for offline preparation: downloading, unpacking, converting, optimising. Always at the lowest priority (`nice -n 19 ionice -c3`), at most four threads, only when the box's load allows, and never left running as a service.
3. **Never the GPU.** Every command on the box runs with `CUDA_VISIBLE_DEVICES` empty, and no GPU tool is started.
4. **No agents on the box.** Claude Code stays on the Mac under your existing account. The box only ever runs plain commands sent over SSH from a Mac session.
5. **No sudo.** Anything that needs it is yours to do.
6. **If the box cannot be reached,** work on the game carries on. Artifacts wait on the Mac up to the local limit; then captures stop and the agent says so.

### Rules for deleting

- An agent may delete only what it generated itself (frames, run videos, staging copies), and a kept artifact only after its copy on the box has been checked by checksum.
- An agent never deletes or moves anything of yours: recordings, existing folders, earlier work. For those it copies, verifies, and writes the delete command for you in `COORDINATION/LEKAN.md`.

### Limits the agents work to

| | Value |
|---|---|
| Mac free disk to start a wave | 20 GB |
| Below 12 GB free | No captured runs; offload and prune first |
| Below 8 GB free | No game runs at all; write to `LEKAN.md` and wait |
| A worktree's untracked output, not counting caches | 300 MB |
| A prompt's folder in Context Dumps | 25 MB: reports, contact sheets, at most three clips of 3 MB |
| Store on the box | 15 GB, and the box never below 12 GB writable |
| Game runs at once | 2 |

## The tools (prompt 00 builds them)

- `tools/arcade/store.sh`: `status` (Mac free, swap, box writable, store size against its limit), `preflight` (refuses to start a wave below the limits), `push <file or folder> <place in store>` (copy, verify by checksum, record in the store's manifest; with `--remove-local` delete the local copy of something the agent generated), `pull`, `ls`, and `box-run` (run one low-priority, CPU-only command in the store's work area).
- Worktrees made as clones; a separate Vite cache for each worktree (today they all share one through the linked `node_modules`, which is why the dev server re-optimises on every start).
- Play slots and the measurement lock, as files in `COORDINATION/locks/`.
- The harness captures at 30 frames a second and refuses to capture below the disk limit; prompt 09 then makes it encode in rolling pieces so that capture never needs more than a few hundred megabytes however long the run.

Store layout: `bundles/`, `evidence/<prompt>/`, `work/<prompt>/`, `assets/<prompt>/`, `builds/`, `showreel/`, `recordings/`, and a `MANIFEST.tsv` of path, size, checksum, date and owner. Paths have no spaces, which also suits the Mac's older `rsync`.

## What you do before running anything

1. **Restart the Mac.** Swap holds 24.7 GB of the disk now; a restart clears it. Check afterwards with `df -h /System/Volumes/Data`. If it shows 20 GB or more free, that is enough to begin.
2. **Keep other heavy apps closed while agents are building,** Chrome above all. Memory is the real limit on how many sessions can run.
3. Paste prompt 00. It creates the store, checks both machines, and stops with a plain message if either is short.

Nothing else is required. Two optional steps make more room:

- **More room on the box (your decision; needs sudo; I did not run it).** `sudo tune2fs -m 1 /dev/nvme0n1p4` lowers the root reserve from 5% to 1%, which turns about 74 GB of the reserved space into writable space (about 105 GB writable in all) and still leaves root 18 GB. It moves no data and can be undone with `-m 5`. It is not needed for the first two waves; it is needed before the box can also hold the showreel masters and your recordings comfortably.
- **More room on the Mac, by archiving finished BodyArcade work to the box (your pick; nothing is deleted without you).** Real, unshared sizes: `~/Dev/bodyarcade-stage2-bundles` 5.8 GB; `~/Dev/bodyarcade-demo-video` 4.7 GB (prompts 16 and 17 read its notes and tools, which are small; the takes and frames are the bulk); `~/Dev/social-capture` 2.0 GB; old bundles in `~/.local/state/posepuppet/bundles` 0.4 GB. Note that this needs about 13 GB of the box's 31 GB, so it goes better after the reserve is lowered.

## Limits that remain

1. **Memory.** Sixteen gigabytes will not run nine agents that are all playing the game. With two play slots the others wait their turn, which costs time, not correctness. If the machine is otherwise idle, all nine sessions can be open; if you are using the Mac for other things, run three or four.
2. **The Mac still needs its own free space.** Swap, capture in progress, the code and the session logs cannot be moved. Twenty gigabytes free is the working figure.
3. **The box is 99% full for ordinary accounts** and other jobs write to it. The store stays inside its limit and watches the box's free space, but if something else fills the disk the store's writes will fail and artifacts will wait on the Mac.
4. **Your recordings** have to be on the Mac while they are recorded and processed. Recording the screen at 1080p and 30 frames a second, and filming on the phone at 1080p, keeps them to a few gigabytes; 4K would not.
5. **The performer's footage stays on the Mac,** by your earlier rule. I did not change that.
6. **No rendering or browser testing on the box.** Its Chrome cannot run WebGL until a reboot, and its GPU is off limits. Chrome, Safari, tracking and all benchmarks are on the Mac.
7. **A restart frees swap only until memory fills again.** If free disk falls during a wave, the first thing to check is swap.
