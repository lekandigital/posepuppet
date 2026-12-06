# Tidewater game: read this before working in this app

You are in the BodyArcade Tidewater game (`apps/tidewater-dolphin`), on a `game/*` branch.

1. **Read `docs/arcade/CONTRACT.md` first.** It is the authority: the rules, who owns which directory, and how to add a craft, a place, an event, per-frame logic, interface, sound, state or a flag without editing a shared file.
2. **The repository's root `CLAUDE.md` and `.claude/rules/` do not apply to this work.** They describe the older shared-world checkpoints (the box owns the branch, one checkpoint per session, a persistent headed Chrome window, stop for approval). For the Tidewater game they are superseded by the contract. The rules of theirs that still hold are restated in its section 2.
3. The design is in `docs/arcade/design/`. What prompt 00 did, and what it found, is `docs/arcade/00-keel.md`.
4. Agents talk through `/Users/lekan/Dev/tidewater-game/COORDINATION/` (start with its `README.md`). Things only Lekan can decide go in `LEKAN.md` there; keep working meanwhile.

The short version of the rules: never edit `vendor/tidewater/`; `?noArcade` stays the Checkpoint 10 app exactly; never touch `apps/flight`; 23 of 23 golden signals; no real webcam; nothing pushed, deployed or published; servers on 127.0.0.1; two game runs at a time on the machine (the harness queues for you); delete only what you generated; the box is storage only, through `tools/arcade/store.sh`.

```
tools/arcade/dev-server.sh &          # this worktree's game on port 5200 + its number
tools/arcade/check.sh [--play]        # every check; with --play, the body policies too
tools/arcade/bundle.sh                # back up your branch after each milestone
```
