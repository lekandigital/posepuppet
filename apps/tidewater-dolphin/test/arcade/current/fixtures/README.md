# Fixtures for 02 The Current's tests

## Version 1 progress documents (`progress-v1-*.json`)

Real version 1 documents, for the migration tests in `../progress.ts`. They were not written by
hand: **version 1's own code wrote them**. `Progress.ts`, `Session.ts` and the kernel's `clock.ts`
were taken from the tag `game-keel-v1` (commit `c60ac9e`) and driven the way the game drove them at
the tag: one `Session` per visit, fed frames and body signals at sixty a second, with places,
breaches, timed passages (each with its ghost path), `finish()`, the ending's two taps through
`progress.feeling()`, and two other owners' `section()`s.

Each file is exactly the string version 1 stored in `localStorage` under
`bodyarcade.tidewater.progress.v1`: compact JSON, no trailing newline. The tests check that this
string is still there, byte for byte, after a migration, so do not reformat these files.

| File | What it is |
|---|---|
| `progress-v1-first-week.json` (595 bytes) | A first week: two short visits on 1 and 3 December 2026 (2026-W49, 342 active seconds: the tide is kept), three places, three breaches (best 1.4 m), one answer to the two taps. No passages, no sections. |
| `progress-v1-rich.json` (15,537 bytes) | Ten weeks, nine visits. Kept: W40, W41, W43, W44, W47, W48. W42 was played for 96 active seconds (not kept); W45 and W46 were not played at all. Four passage records with ghost paths (`swim:wreck-temple` run three times, best 41.3 s on the second; `swim:pier-wreck`; `row:pier-wreck`; `swim:temple-pier`), all eight places, swimming and rowing, seven answers to the two taps, the Breach game's best, and the sections `row` and `ui`. Under version 2's rule (one quiet week absorbed) the longest run is four kept weeks: W40, W41, W43, W44. |

To make them again (the same sources give the same bytes; checked by running it twice):

```
cd apps/tidewater-dolphin
H=/private/tmp/h1-v1 && mkdir -p $H/core $H/kernel
for f in core/Progress.ts core/Session.ts kernel/clock.ts; do
  git show game-keel-v1:apps/tidewater-dolphin/src/arcade/$f > $H/$f
done
npx tsx test/arcade/current/fixtures/_make-v1-fixtures.ts $H
```

SHA-256 as made on 2026-12-06:

```
fabaa78256dabe80ccd0248d49b9ecffbd81f6f6a5c3053b05656ee40f2b3e45  progress-v1-first-week.json
8b2d0c5dbce0a5d601fe9f41164577770c005398d0d95f52d03905441bed6097  progress-v1-rich.json
```

## Helpers

- `_make-v1-fixtures.ts`: the generator above.
- `_h.ts`: a counting in-memory storage, deep equality, the fixture reader, and the word check
  used for "the game never says missed, lost, streak".

Files whose names start with an underscore are skipped by the test runner (`test/arcade.ts`).
Other files in this folder belong to the tests that read them.
