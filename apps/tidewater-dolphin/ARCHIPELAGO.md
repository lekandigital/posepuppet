# The Moanara Isles

Tidewater's world is now an archipelago of two islands, **Moanara Nui** and **Moanara Iti**, in
an 8 km square of sea. The original island is still there, unchanged, one switch away.

| | Moanara Isles (default) | Original island |
| --- | --- | --- |
| How to get it | open the app | `?world=legacy` (or Play tab → World → Original island) |
| Land | 3,745,856 m² (700 football fields): Nui 88 %, Iti 12 % | 838,072 m² |
| Highest point | 580 m (Nui), 265 m (Iti) | 306 m |
| Terrain domain | 8192 m square, 4096² samples, 2 m apart | 2048 m square, 2048² samples, 1 m apart |
| Terrain code | `src/archipelago/ArchipelagoTerrainData.js` | `vendor/tidewater/src/world/TerrainData.js` |

The names are invented. Nothing of the reference islands is reproduced except the outline of
their shores.

## Where the shapes come from

The shorelines are the measured shorelines of Great and Little Saint James (NOAA CUSP, from
`saint-james-geodata`), put through one similarity transform per island by
`tools/archipelago/bake.py`:

    world = s · diag(−1, 1) · (source − a) + b

- `diag(−1, 1)` mirrors the pair east to west: `(x, z) → (−x, z)`.
- `s` is one uniform scale per island. No stretching, no warping.
- Little Saint James becomes Moanara Nui, the main island: `s = 3.3575`.
- Great Saint James becomes Moanara Iti: `s = 0.8374`.
- The scales are solved so that each island's dry land (its footprint, minus its mapped ponds,
  plus the rocks that travel with it) is 88 % and 12 % of 700 football fields
  (700 × 5351.215 m² = 3,745,850 m²).
- Iti stays north of Nui, on the mirrored bearing between the two measured centroids (16.6° east
  of north). Only the distance changes: the channel between them is 300 m at its narrowest (the
  measured islands are 227 m apart).
- Nui is placed so the beach at the head of its south-facing cove lies on the original bay's
  beach. That is why everything anchored to the bay still stands where it did.

Checks the bake and `npm run test:archipelago` make, with the figures of the committed package:

| Check | Result |
| --- | --- |
| Dry land of the baked polygons | 3,745,845 m² (700.0 fields) |
| Dry land inside the shorelines, measured on the game's heightfield | 3,745,856 m² (target 3,745,851): Nui 3,296,452, Iti 449,404 |
| Share of Moanara Nui | 88.0 % |
| Every baked vertex mapped back through the inverse transform onto the measured shoreline | within 0.8 cm |
| Where the terrain meets the sea against the baked shoreline, every 6 m (4410 samples) | median 0.93 m, 95th percentile 2.63 m, on a 2 m grid |
| The same on beaches / in the home cove | median 0.84 m / 0.12 m |
| Rock awash seaward of the shoreline (stacks, crags, wave-cut platforms) | 56,500 m², not counted as land |
| Sample points with no shoreline within 12 m (spits and slots thinner than the grid) | 82 of 4,492 (1.8 %) |

Twenty-one small rocks of the survey are left out: scaled with Nui they would land more than
250 m out to sea. The six ponds inside the two islands' shores are kept as inland water (one
lagoon of 4.1 ha on Nui, two ponds on Iti); they lie at sea level, behind their beaches.

## The relief is Tidewater's, on a new skeleton

Only the outline is measured. The inside of the islands is made by Tidewater's own generator:
`ArchipelagoTerrainData` is a derived copy of `TerrainData` with the same beach and seabed
profiles, sea cliffs, ridge envelope carved by the engine's slope-aligned erosion noise, volcanic
plugs, outcrops, layered cliffs, sea stacks, wave-cut platforms, the bay's cusps, bar, berm, dunes
and scarp, footpaths, seagrass and rubble, and the same material masks. What differs:

1. **The coast is data.** `CoastField.js` turns the baked polygons into an exact signed distance
   to the shore on the terrain grid. The original computes its coast from three ellipses.
2. **The grid.** 2 m samples over 8192 m. Tidewater builds its profile at 2 m and adds a last
   octave of relief at 1 m; here the profile is as fine as Tidewater's and that last octave is
   not there. The detail textures of the terrain material are unchanged.
3. **The skeleton** (`MoanaraShape.js`). Nui is the eroded rim of a breached caldera: its long
   north-east shore is the drowned crater ("the Sound"), the rim stands behind it as fluted walls
   up to the summit tooth (580 m), runs out north as a knife ridge and east to a head. South of
   the rim the home valley drops to the cove and the village. A spine runs south-west to a
   cliff-bound tableland. Low hills close the lagoon basin in the east. Iti is one peak with a
   ridge down each of its four arms.
4. **Rock and sand follow the shore.** Each stretch of shoreline carries a cliff weight read from
   the measured ground behind it. Where the reference islands are cliffed the coast stands as sea
   cliffs (taller than the originals); where they are low there are beaches backed by lowland.
5. **Scale.** Gullies, sea cliffs and stacks are larger, for massifs twice as high.

The water is untouched. No file of the ocean, the shore waves, the swash simulation, the surf,
the water material or the swim simulation was edited. They receive new inputs only: the height
texture, the shore-wave field (still 4 m cells, now 2048² of them) and the coast distance.

## What stays where, and what moved

The home cove is narrower than the original bay (about 250 m of beach instead of 320 m), and its
floor is entered with the distances the original bay would give, so the depths match:

| Fixture | Original | Moanara |
| --- | --- | --- |
| Pier foot (55, −64) | +1.55 m | +1.56 m |
| Pier end (55, 40) | −4.33 m | −4.49 m |
| Boat dock (64.5, 36.5) | −4.03 m | −4.27 m |
| Dolphin spawn (0, 66) | −6.12 m | −6.14 m |
| Float, west / east end | −1.80 / −1.94 m | −2.01 / −2.06 m |
| Berths: M.33, M.C.72, S.6B | −2.31, −2.23, −2.10 m | −2.39, −2.35, −2.30 m |
| Berths: rowboat, scull | −1.82, −1.92 m | −1.94, −2.10 m |
| Wreck site (56, 114) | −12.9 m | −15.3 m |
| Temple site (4.5, 140) | −17.8 m | −20.7 m |

Unchanged coordinates: beach, pier, boat dock, village, walker start, dolphin spawn, the float
and every berth, the footpaths, the breaker stations' window, the swash simulation's patch.

Moved:

- **The reef**: from (−78, 58) to (−84, 74), 17 m, because the cove's west flank comes within
  45 m of the old site. Same depth of sand under it. `WORLD.reef` carries the new place.
- **The lighthouse** (scenery additions): on the head east of the cove, at (378, 30), 65 m above
  the sea and 330 m from the pier. It was at (222, 132), which is now water.

## Files

| File | What it is | Derived from |
| --- | --- | --- |
| `public/world/moanara/coast.json` | the baked shorelines, cliff weights, ponds, rocks (242 kB) | `tools/archipelago/bake.py` |
| `public/world/moanara/bake-report.json` | scales, areas, channel, margins, transform checks | the same |
| `src/archipelago/layout.js` | world switch, the two changes to `WORLD` | new |
| `src/archipelago/CoastField.js` | shore distance, island id, cliff weight on the grid | new |
| `src/archipelago/MoanaraShape.js` | ridges, tablelands, plugs, valleys, sea stacks | `world/terrain/IslandShape.js` |
| `src/archipelago/ArchipelagoTerrainData.js` | the heightfield and its masks | `world/TerrainData.js` |
| `src/archipelago/ArchipelagoScatter.js` | plant placement over all the land | `world/vegetation/Scatter.js` |
| `src/archipelago/ArchipelagoVegetation.js` | the vegetation, using that scatter | `world/Vegetation.js` |
| `src/archipelago/ArchipelagoRocks.js` | rocks; one method re-derived | `Rocks._place` |
| `src/archipelago/ArchipelagoReef.js` | the reef on a 2 m terrain (a 1 m view of one mask) | subclass, nothing copied |

`vendor/tidewater/` is not edited. `eval/evidence/Archipelago*-vs-*.diff` and
`MoanaraShape-vs-IslandShape.diff` record every difference from the vendored files
(`tools/archipelago/evidence-diffs.sh` rewrites them).

Edits outside `src/archipelago/`, all inert in the legacy world:

- `src/DolphinApp.js`: picks the world, builds the terrain, vegetation, rocks and reef classes
  for it, sizes the shore field, and lets the coarsest terrain LOD reach past 4096 m.
- `src/dolphin/tidewaterWorld.ts`: the dolphin's swim field covers the land's bounding box plus
  256 m when the terrain has one (3.3 M cells instead of 16.8 M). The original island's field is
  built exactly as before.
- `src/additions/SceneryAdditions.js`: the lighthouse candidates for Moanara.
- `src/DolphinAppUI.js`: Play tab → World.

## Tools

Run from `apps/tidewater-dolphin`.

| Command | Does |
| --- | --- |
| `~/Dev/geo-venv/bin/python tools/archipelago/bake.py --geodata ~/Dev/saint-james-geodata` | re-bakes the coast package and its previews (on the box, where the geodata is) |
| `node tools/archipelago/coast-preview.mjs` | map of the coast field with a metric grid |
| `node tools/archipelago/terrain-preview.mjs [--legacy]` | painted relief, sea-level skylines, a report, without a browser |
| `npm run test:archipelago` | 18 checks on the geography (land area, shoreline, swim field, channel, take-off water, home-cove fixtures) |
| `node tools/archipelago/shots.mjs [--views …] [--world legacy]` | in-game shots at named cameras through the review window |
| `node tools/archipelago/perf.mjs` | the engine's frame-time bench in both worlds, same cameras |

On the box the game renders on the RTX card with no display:

    POSEPUPPET_PUBLIC=~/Dev/posepuppet/public npx vite --host 127.0.0.1 --port 5261 --strictPort
    VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/nvidia_icd.json TIDEWATER_CHROMIUM=/usr/bin/google-chrome \
      TIDEWATER_CHROME_ARGS="--disable-gpu-sandbox --use-angle=vulkan --enable-features=Vulkan --disable-vulkan-surface" \
      TIDEWATER_DOLPHIN_PORT=5261 node review.mjs --headless --viewport=1440x810 --url=/?noAudio
    TIDEWATER_DOLPHIN_URL=http://127.0.0.1:5261 node tools/archipelago/shots.mjs

Page screenshots are black in that setup (nothing is presented without a surface), so the shots
are read back from the GPU. The playtest harness takes the same switches in
`PLAYTEST_CHROME_ARGS`, with `PLAYTEST_CHANNEL=chrome`.

## Known limits

- **Surf breaks on the home beach only.** The engine looks for its breaker stations in one
  fixed window. Other beaches have shore waves and wet sand, not plunging lips.
- **The minimap** (fishing only) still draws the 1280 m around the home cove.
- **Surf sound** is panned as if the sea were always to the south.
- **Hill shadows and bounce light** are baked on fixed 512² maps, now 16 m cells instead of 4 m.
- **Beyond 4 km** the terrain is drawn at its coarsest level (102 m between vertices).
- **Loading** takes 12 s longer on the box (34 s instead of 22 s: terrain 6.7 s instead of 2.6 s,
  plants 4.0 s instead of 1.5 s, the swim field 2.0 s instead of 0.7 s, a larger shore field),
  and the page holds about twice the memory (843 MB of JS heap instead of 449 MB).
- **One octave of ground relief** is not there (2 m samples instead of 1 m), and thin sea stacks
  and spits narrower than the grid are blunted.
- **No creature flight** (murre, Pteranodon, butterfly) exists on this branch, so none was flown.

## Measured results (2026-12-09, on the box)

The records are in `eval/archipelago/`; the tools above rewrite them.

**Frame time is the same.** `perf.md`: the engine's own bench, the same seven home-cove cameras in
both worlds, 1440 × 810, RTX 3090 Ti, the faster of two runs.

| | Original island | Moanara Isles |
| --- | ---: | ---: |
| Wall time per frame, mean of the seven views | 7.36 ms | 7.36 ms |
| GPU time per frame | 4.86 ms | 4.94 ms |
| CPU time per frame | 4.04 ms | 4.09 ms |
| Far side and flight-height views (Moanara only), wall | | 6.0 to 7.8 ms |
| Trees and shrubs / palms / understory plants | 18,343 / 233 / 44,816 | 61,854 / 1,584 / 163,776 |
| Rocks / colliders | 714 / 1,103 | 2,814 / 1,983 |

**The geography holds** (`validation.json`, 18 of 18): land area, shoreline, one height array
behind rendering, collision and the swim field, the channel (300 m shore to shore, 200 m of it
deeper than 2 m, 8.4 m in the middle), 3.9 km of straight take-off water due south of the float
(1.15 km on the original island), the home cove's fixtures.

**Flight** (`flight-check-archipelago.json`): each seaplane boarded at her berth, taxied round
with the keys, run and climbed to 140 m in the game. M.33: off in 56 s after 1.7 km; S.6B: 28 s,
1.1 km; M.C.72: 21 s, 0.8 km. No mishap; the nearest land at lift-off was 0.7 to 1.5 km away.

**Regression, both worlds side by side:**

| Suite | Original island | Moanara Isles |
| --- | --- | --- |
| `npm test` (unit, controls, arcade; headless) | pass | pass (the same run: it builds the original terrain) |
| `npm run test:archipelago` | n/a | 18 of 18 |
| `npm run build` (type check and production build, with the coast package in `dist/`) | pass | pass (one build serves both) |
| `test/play.mjs` (live dolphin trials) | 45 of 46 | 44 of 46 |
| `test/modes.mjs` (walk, boat, fishing, additions) | 51 of 53 | 51 of 53 |
| Play policies (`playtest-policies.md`) | tour and breach pass; both rowing and all three flight policies fail | tour, breach and the rowboat pass; the scull and all three flight policies fail |

What fails, and why it is or is not the new world:

- `play.mjs` "camera NormalFollow while cruising" fails in both worlds.
- `play.mjs` "charge released" fails on Moanara only. The run ends 15 m from a coral head that
  the engine's seeded reef scatter places at (−1, 3) off the new beach; the containment current
  slows the dolphin there, as it is meant to near anything shallower than 1.8 m.
- `modes.mjs` stopped with an exception in both worlds before this work (a spread over a record
  with no position). With that line fixed, the same two checks fail in both: additions off still
  reports structure, and the swimmers' records lack a lab path.
- The flight policies stall at taxi-out and the scull is not boarded, in both worlds. The rowboat
  policy passes on Moanara and fails on the original island: the water at the float is 0.12 m
  deeper here, which lets the dolphin close enough to be taken aboard.

## Integrating into the game branches

The branch is `bodyarcade-tidewater-archipelago`, based on `31a2e4e`. A trial merge
(`git merge-tree`) into `game/main`, `game/01-verb`, `game/02-current` and `game/03-oars` is
clean. Into `game/04-seaplanes` one file conflicts, `tools/playtest/lib/browser.mjs` (both sides
add `PLAYTEST_CHROME_ARGS`): keep that branch's version.

After merging, a branch runs on Moanara by default and on the original island with
`?world=legacy`. What each branch should look at (`node tools/archipelago/depth-at.mjs` answers
"what is at this point in both worlds"):

- **Anything that assumes the domain is ±1024 m.** It is ±4096 m on Moanara. Read
  `terrainData.size`, never a literal. Aircraft are not stopped at the domain edge in either world.
- **Anything that indexes a terrain mask by metres.** Texels are 2 m: use
  `(x − origin) / texel`. `terrainData.landBounds`, `islandAt(x, z)` and
  `coastDistance(x, z).island` (0 sea, 1 Nui, 2 Iti) are new.
- **02 The Current.** All twenty anchors of `director/bay.ts` are still water, the inner ones
  within 1 m of their old depth, the outer ones 5 to 10 m deeper. Only `point` (186, 334) has lost
  its meaning: the lighthouse is now on the head at (378, 30), so "under the lighthouse" is around
  (385, 255).
- **03 Oars.** The day gate (5, 32) and both lanes ((5, 60) to (5, 310) and to (5, 560)) are open
  water, 3.8 m to 30 m deep. Nothing to change.
- **04 Seaplanes.** The pylon course no longer goes round an island: its four pylons are in the
  water, but its legs cross Moanara Nui (580 m high). It needs re-laying. A circuit of both
  islands that keeps every pylon 550 m or more off the shore and inside the domain:
  (1750, 1100), (1500, −3050), (−1200, −2600), (−1850, 1050), about 14.2 km a lap against 7.5 km.
  The start line (250, 400) to (250, 2400) still works; the course's `centre` should move to
  about (0, −1000).
- **05 (murre, Pteranodon, butterfly; not started).** Ledges and sea cliffs: the tableland of the
  south-west lobe, the heads of the south coast, the arms of Iti. Updraught walls: the crater
  wall above the Sound. Warm low ground and flowers: the home valley, the lagoon basin, the floor
  of the crater behind the Sound's beach.

## Not verified

- **Nobody has played it.** Every check above is a script or a capture. A person has not swum,
  rowed, walked or flown on the new islands.
- **Walking and the boat away from the home cove.** `modes.mjs` exercises the walker and the boat
  at the village and the pier, as before. Nothing walked the new valleys or drove to the Sound.
- **A whole sortie.** The flight check stops at 140 m. Turning back, alighting and taxiing in on
  the new world were not flown, because the body policy that does them stalls at taxi-out on
  this branch in both worlds.
- **The Mac.** Everything was run on the box's RTX 3090 Ti. Frame times and memory on the M5 Mac
  (16 GB) were not measured.
