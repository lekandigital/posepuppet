# 08 The Bay (record and hand-over)

Prompt 08 of the Tidewater game package, run by Claude Fable 5.2 on 2026-12-21 on Lekan's brief of
that day ("TIDEWATER 08 — THE BAY": run before 10 First Light; implement, playtest and hand off in
one session). Branch `game/08-bay`, from `game-keel-v1` (`c60ac9e`). Local only: nothing was pushed,
merged or deployed. No helpers were used.

The bay is the same size. What changed is what is in it: sixteen places with a reason to go to each,
real stone to swim under, a first route that needs no waypoints, four moods of light, two lights a
week of play earns, animals that notice the swimmer, and one look for every marker.

**Nobody has played any of this.** What a machine could check is under "Evidence"; what only a
person can say is in `COORDINATION/HUMAN_TEST_ADDITIONS.md` under 08.

## Stage B of the 24 December pack (2026-12-25): "restore older underwater art and placement goals"

The newest section; everything below it is the record of 2026-12-21, unchanged. Lekan's brief of 2026-12-24 for 08
(K046, W01 to W04, W06, D20 to do; K037, K038, K040, K042, K043, K045, W05, W07 to keep intact), run by Claude Fable 5.2
with no helpers, in two sittings on 2026-12-25 (10:14 to 13:14 EST, stopped for the Mac's disk; from 15:20 EST). **A
result for every one of those IDs, with its evidence and its kind, is in
[`08-bay/stage-B-20261225.md`](08-bay/stage-B-20261225.md)** (where a page run had not come back from the box it says
so: seven owners shared two play slots all day). Still nobody has played any of 08.

**What changed in the game** (`a5b6b7fa`, the tip in candidate A, to this section's commit):

1. **The places' lines are true in the world in play** (D20). The cove lies on different floors in the two worlds and
   the lines were written for the original island: in the Moanara Isles, the default, four depths were wrong by one
   to four metres. A depth in a line is now the world's own, in words (`play/Places.ts`, `metresInWords`): the wreck
   twelve metres on the island and fourteen in Moanara, the temple twenty and twenty-four, the fallen roof
   seventeen and twenty, the wreck garden nine and ten. Wrong in both worlds and reworded: the manatee meadow is
   "off the end of the pier" (it said "east of the float"); the far buoy says "the whole bay fits in one look" (it
   said "the whole island") and is "far out to seaward, a little east of the bay" (it said "to the south-east").
   `test/arcade/bay/words.ts` reads every depth and bearing a line names back against the world.
2. **The far buoy's ending faces the lighthouse's lantern** ("looking home at the light" faced due north: 12 degrees
   off on the island, 25 in Moanara).
3. **Each ending view says from where it is seen** (`finish.look`: over the water or under it, the eye's height, how
   far up it looks), for 01's rise of the camera at an ending. Two of the five are under-water views.
4. **The wreck garden's figure is called what he looks like**: "A pale stone figure on his back in the seagrass
   beside a small hull" (it said "A white figure lying in the weed": in twelve pictures of him, both worlds by day
   and Moanara by moonlight, he is pale weathered stone the colour of the sand, and from the side the seagrass
   hides him). `6b39c986`.
5. **The mooring buoys, NOT COMMITTED: Lekan's to take or leave.** At 0.64 m they are wholly inside the 0.9 m of the
   waterline that Tidewater shades as wet and dark: the "white buoys" are black in every picture, in both worlds. A
   change that stands them 1.75 m out of the water is in the worktree (`world/bay/BayWorld.js`) and as a patch in
   the run folder (`mooring-buoys-uncommitted.patch`). Its pictures are in: white cones with a blue band over a
   dark wet foot, in both worlds, their lanterns lit by moonlight. The branch's tip has the low buoys.

Nothing else of the game: no place moved, no scenery moved, no flag added, the ocean and `vendor/tidewater` untouched.

**The Moanara sea stack** (the one failing check of candidate A in the default world). Diagnosed apart by 08 and 19
and agreed in `COORDINATION/REQUESTS.md` (2026-12-25 10:23 to 10:31): a leap through the stack, in BOTH worlds (the
original island's check passed by a tenth of a second of its own clock); the flight of a leap asked nothing of stone.
**19 fixed it (`b23628e2` on `game/19-underwater`); 08 tested it** and changed nothing in the stack. 08's tests now
follow every press at stone for five seconds after the keys are up, measure the body against the stone itself at
every frame in the water and in the air, and leap at the stack on purpose: they fail on candidate A's simulation in
both worlds and pass with 19's commit.

**Verified, nothing to mend** (pictures from fixed positions laid from the page's own map, both worlds:
`tools/playtest/policies/bay-views.mjs`): the floor is not uniformly blue (W01); brightness falls smoothly with depth
and habitats differ at one depth, with no separate green band in mid-water (W02); terrain shores have their wash and
foam (W04); no fish or animal is in stone or under the sand at the temple, the wreck or the kelp wall, on a first
visit, a return or a walk in (W06).

**Verified in the page in the default game, kept intact:** the day by date (clear noon, gold, haze, overcast; the
same date twice identical), the lighthouse lamp and the harbour lanterns in the Moanara Isles, the humpback inshore
on her weekend and offshore on every other day tried, the butterfly's perches and shelter following the lighthouse
flowers when they are switched off and on (both worlds).

**The waterline (W03).** A stationary lens held at the sea's own height while the sea crosses it, both worlds: dry,
split and submerged pictures with one clean waterline and the two halves each in its own light. The game's own
chase camera at a leap, filmed in the default game: it leaves the water with the dolphin and comes back in after
it (submerged, split, dry; dry, split, submerged), the dolphin in every frame, one horizon. While swimming along
the surface the camera stays just under it: the default game crosses the waterline at a leap, not under a swell.

**Reproduced, with its causes separated, and not 08's to mend (K046):** leaves within half a metre of the monarch's
lens smear when it is parked in the breeze (the leaves sway and the engine's temporal filter cannot follow them;
with the wind off the same view is sharp) and on an approach or a turn (the engine's motion blur; with the shutter
shut the same view is sharp). Not focus, not texture, not clipping. Asked of 05 and the host (10).

**Found and not mended, each asked of its owner:** the placed sea stack has no wash at its waterline (Lekan); a body
that begins inside a place never "arrives" there, so the monarch does not find the lighthouse it lives on (the
kernel, 10); the village beach cannot be found from the water (Lekan); the first key of a visit, held, is one
kick and a drift (the interface moves that key into its frame and the swim controls forget it: 07 and 10; not the
verb, as 01 showed).

**For First Light:** take this branch's tip with 19's `b23628e2`. On candidate A + `b23628e2` + this branch at
`6b39c986`, on the box (`trials/08-bay-trial-A19tip-20261225`): types clean; the bay's tests 162 of 162 in Moanara and
163 of 163 on the original island; `tools/arcade/check.sh` 13 of 13, with the whole arcade suite 3,948 of 3,948 in
Moanara; the whole arcade suite on the original island 3,984 of 3,984; no merge conflict. (On the Mac in the
morning, one line of a place's words earlier: 3,962 and 3,998. The box has 15 checks fewer, which need the private
tapes kept on the Mac, and one more, the new one.) `25bd566c` alone does not compile (`369a967f` mends it). The local handoff is
`~/Downloads/Context Dumps/2026-12-25/Tidewater 08 The Bay - stage B of the 24 December pack (2026-12-25)/HANDOFF-10.md`.

## Run it

```sh
cd /Users/lekan/Dev/tidewater-game/08-bay
tools/arcade/dev-server.sh --port=5208          # then http://127.0.0.1:5208/
```

| Address | What it shows |
|---|---|
| `http://127.0.0.1:5208/?bayStart=lighthouse` | The dolphin in the water below the lighthouse, where the first route starts |
| `…/?bayStart=lighthouse&bayMood=evening` | The same in a mood: `noon`, `evening`, `haze`, `overcast`, `moonlit` |
| `…/?bayMood=moonlit&bayLights=harbour` | A moonlit night with the lamp and the harbour's lanterns lit (as a week of 150 minutes has them) |
| `…/?bayStart=bridge` (`colonnade`, `stack`, `garden`, `bowl`) | Open water squarely off that place |
| `…/?noArcade` | The Checkpoint 10 app: none of 08 is there |

Stone is solid only in a build that also has 19 Underwater (see "What 08 needs from others"). The
build that has everything 08 was tested against is the trial worktree
`/Users/lekan/Dev/tidewater-game/trial-bay` (09 + 19 + 02 + 05 + 08, on no branch):
`cd /Users/lekan/Dev/tidewater-game/trial-bay && tools/arcade/dev-server.sh --port=5218`.

## The map

![The home bay, every place numbered, the first route drawn](08-bay/map.png)

North is up; x runs east, z runs south (out to sea). Depth lines at 1.8 m (red: the dolphin cannot
swim inshore of it), 5, 10 and 20 m. White discs are the eight places of the Keel tag, yellow the
eight 08 added, magenta the first route. Made from this world's own terrain by
`test/arcade/bay/_survey.ts` and `_mapData.ts`; in the Moanara world the places are found again by
the same rules and sit elsewhere (state block `bayMap` gives them for whatever world is loaded).

## The sixteen places

Ids, names, lines and radii of the first eight are the Keel tag's, unchanged. Every place now also
carries a `silhouette` (what is seen of it from a distance) and a `reason` (why go). The `text` is
its field-guide entry in 02's log. Chapter is the chapter of 02's log the place is listed in; a
place with none is in chapter 1 by 02's rule (`progress/log.ts`). Chapters are data: nothing is
hidden by one, and every place can be found from the first minute.

| # | id | Name | Ch. | Where (x, y, z) | Seen from a distance as | Why go |
|---|---|---|---|---|---|---|
| 1 | `pier` | The pier | 1 | 65, 0, 37 | A long deck on piles running out from the beach, the float beside it | Every boat and aircraft is boarded here |
| 2 | `village` | The village beach | 1 | 54, 1, −77 | Roofs and palms above the sand at the head of the bay | The way ashore |
| 3 | `wreck` | The wreck | 1 | 56, −11, 114 | A mast leaning out of the kelp | The first deep dive: twelve metres, with fish in the hull |
| 4 | `kelp` | The kelp wall | 1 | 53, −7, 127 | Tall stalks with the light coming down between them | To swim along a wall of it, and through |
| 5 | `temple` | The drowned temple | 1 | 5, −17, 156 | Eight pillars under a round roof, twenty metres down | The bottom of the bay, and a roof to pass under |
| 6 | `head` | The stone head | 1 | −9, −17, 147 | A face as tall as a door, west of the colonnade | To be looked at by it |
| 7 | `lighthouse` | The lighthouse | 1 | 226, 21, 136 | A white tower on the eastern headland; lit, in a week that has earned it | The landmark of the east side, and where the butterfly lives |
| 8 | `whale` | The humpback | 1 | where she is | A long dark back and a blow, out beyond the mouth of the bay | To swim under her |
| 9 | `meadow` | The manatee meadow | 1 | 47, −5, 76 | Pale sand and green blades under bright water, two slow grey shapes over them | The gentlest water in the bay; they do not mind company |
| 10 | `garden` | The wreck garden | 1 | 101, −7, 130 | A pale stone figure on his back in the seagrass beside a small hull, nine metres down (ten in the Moanara Isles; "A white figure lying in the weed" until 2026-12-25) | To work out what happened here |
| 11 | `moorings` | The mooring field | 2 | 97, 0, 46 | A scatter of white buoys east of the pier | Slalom water; and at night, in a week that has earned it, a field of lights |
| 12 | `buoy` | The far buoy | 2 | 142, 0, 530 | A tall cage buoy with a light, far out to the south-east | The longest swim there is; the lighthouse is still in sight |
| 13 | `stack` | The sea stack | 3 | 107, −2, 220 | A tall leaning tower with a lower shoulder, standing clear of the eastern shore | The one landmark that stands in the dolphin's own water |
| 14 | `bridge` | The drowned bridge | 3 | 90, −9, 168 | A break in a screen of kelp, and a dark arch behind it | To thread it |
| 15 | `bowl` | The deep bowl | 5 | −26, −9, 220 | Nothing: darker blue, and no floor in sight | Depth enough for the highest leaps |
| 16 | `roof` | The fallen roof | 5 | 5, −17, 145 | A slab as long as a boat, held over the aisle between the colonnade and the temple | To pass under stone, seventeen metres down |

**One thing mended in the first eight.** The humpback's place was at the world's origin, off the
village beach: Tidewater never moves her `group` (02 found this on 2026-12-09). Her place now
follows `whale.brain.position`.

**Ending views.** Five places carry `finish { hours, face, line }` (02's `AnchorDef.finish`), so
that an outing can end somewhere worth looking from at the hour it is worth it: the meadow by day
(8 to 16.5), the mooring field and the far buoy from dusk (17 to 24; the moorings also until 6),
under the sea stack in low light (6 to 10.5 and 16.4 to 20), over the deep bowl at midday (10.5 to
15.3). That is two or three for every mood. They are data for 02's director, listed in the state
block `bayMap.finishes`; 08 ends nothing itself.

## The first route

`?bayStart=lighthouse`. No waypoint is drawn; each leg ends at something that can be seen from the
one before. 430 m on the original island, about a minute and a half at an easy pace, deepest 17.6 m.

1. **Start** in three and a half metres of water below the lighthouse, facing the sea stack.
2. **Toward the sea stack**, the tower at the east head, and round its foot on the seaward side.
3. **The break in the kelp**: turn back in; a screen of kelp stands across the way with one gap in
   it, and a dark arch behind the gap.
4. **Under the middle arch** of the drowned bridge (3.4 m of clear height, 11 m wide) and out.
5. **The head of the colonnade**: across the open basin to the line of columns, and **down between
   them** as the floor falls from 11 to 17 m.
6. **Under the roof stone**, the last slab of the colonnade's roof, still up on four columns.
7. **Into the temple** and out of its far side.
8. **Up over the rim of the basin** and **past the wreck garden**: a skiff in the seagrass, a marble
   soldier on his back, two drums of a column.
9. **The clear shallows**, two metres of bright water over sand, and home below the lighthouse.

The route is laid from the sites found in whatever world is loaded (`world/bay/route.ts`,
`layRoute`), so it is a route in the Moanara cove as well (492 m there). `arcade.bay.route` has the
legs; `arcade.bay.starts` the named starts.

## What was built, and where

| | Where |
|---|---|
| Stone to swim under: the sea stack, the drowned bridge, the fallen roof, the wreck garden; a shoal off the stack | `src/additions/BayScenery.js` (`BAY_MODELS`, `BAY_CATEGORIES`, `BAY_PLACERS`), wired in `SceneryAdditions.js` |
| Flowers by the lighthouse and at the hill's stand | `src/additions/BayFlowers.js` (more of Tidewater's own heliconia and strelitzia, appended to `app.vegetation.records`) |
| The sixteen places | `src/arcade/play/Places.ts`, `play/places.module.ts` |
| Where 08's places are in this world; the route | `src/arcade/world/bay/sites.ts`, `route.ts` (pure) |
| The moods, the week's lights, the lighthouse's flash | `world/bay/moods.ts` (pure) |
| The lamp, the lanterns, the buoys, living light; the mood set on Tidewater's controls | `world/bay/BayWorld.js` |
| Fish that part, terns over the shoal, frigatebirds in rising air, the humpback's day, a distant boat, the pod | `world/bay/BayLife.js` |
| The look of every world marker | `world/bay/BayMarkers.js` |
| Wiring, events, state, flags | `world/bay/module.ts`, `bay.flags.ts` |
| Two models | `public/models/additions/canal_bridge.glb`, `marble_statue.glb`; `manifest.json`, `CREDITS.md` |
| Tests | `test/arcade/bay/`: `places.ts`, `flowers.ts`, `moods.ts`, `life.ts`, `swim.ts` |
| Routes for 09 | `tools/playtest/policies/bay-*.mjs` |

### Stone

The Checkpoint 10 scenery (eight categories) is record for record what it was; `test/unit.ts` still
pins it, and `?noArcade` places nothing of 08's. 08's scenery is a second list that exists only
with the arcade layer:

| Category | What | Where (original island) |
|---|---|---|
| `seaStack` | A tower of bedded rock 17 m out of the water with a lower shoulder on its landward side and rocks awash at its foot | 122, 214 |
| `drownedBridge` | A stone bridge of three arches at 2.2 times its size (30 m long), its deck 3.2 m under. The middle arch is open (3.4 m high, 11 m wide); the two low side arches are full of fallen rock; a screen of kelp with one break stands before it | 90, 168 |
| `fallenRoof` | One roof slab laid on four columns over the aisle between the colonnade and the temple, 5.2 m of water under it; two pieces of rubble beside | 4.5, 145.4 |
| `wreckGarden` | A marble soldier three times life on his back in the seagrass beside the existing sunken skiff, two drums of a column, weed | 101, 130 |
| `shoal` | Silversides, jacks and barracuda off the stack: no geometry, fish only | 72 to 108 m off the stack |
| `headlandFlowers` | Fourteen plants: nine below the lighthouse, five at the hill's existing stand | 222, 121 and 217, −26 |

Each can be switched off like the others (Play tab; `?additions=<the ids to keep>`). A switched-off
category leaves open water: no field, no collider, no volume (tested by walking a probe through
where the stone was).

**How it is solid.** 08 declares models `solid` and places instances; it builds no collision of its
own. The Checkpoint 10 layer gives every category a max-height field, which can only say "nothing
may be above this", so it cannot have a way under an arch. 19 Underwater builds signed-distance
volumes from every solid instance in `additions.categories`, with real openings. So: with 19, the
bridge's arch, the roof stone and the temple are stone with a way through; without 19 they are
drawn and can be swum through. One category stands out of the water (`seaStack`): its max-height
field is cut at −2.5 m (`capField`) so the swimmable water is what it was, and 19's volumes carry
the part above.

### Flowers and rising air (for 05's animals)

**The perch is untouched.** On the same build with and without `headlandFlowers`, 05 puts the
butterfly on the same rail at the same heading to fifteen decimal places (223.368, 35.007, 135.370;
heading 2.968; the rail's third side, which looks north), and 05's own check passes ("fresh from
being chosen it is at rest on the rail: feet on the rail's top"). 05 chooses the side that looks at
the nearest flower to the tower, so the nearest new flower is put squarely off the side it chooses
today, and every other new plant is further from the tower than that one. Nothing is planted within
14 m of the tower or as high as the rail: the launch is as clear as it was.

**Three groups of plants** (nineteen; Tidewater's own heliconia and bird of paradise, drawn by its
own mesh, material and level-of-detail type):

| | Where | What it is for |
|---|---|---|
| The keeper's flowers, 9 plants | 14 to 21 m north of the tower, 10 to 12 m below the rail (225, 124) | Where the rail looks. The calm day's flowers |
| The lee bed, 5 plants | 40 m east of the tower, 10 m below the rail (263, 145) | Where a monarch that leaves the rail in the default breeze comes down |
| The stand, 5 plants | Round the plant that was the nearest flower, 165 m north (217, −27) | Several plants within reach of one another where there was one |

05's perch finder takes them without any change of 05's: 354 perches with the first fourteen, 312
without (measured before the lee bed was added; it reads `app.vegetation.records`).

**Why two beds by the lighthouse.** This was found by flying it in the page, not by reasoning. In
the game's default breeze (7 m/s at ten metres) a monarch cruises at 4.5 m/s, so it cannot fly up
the wind over open ground. One beat off the rail and three seconds on it is 20 m east and 6 m ABOVE
the rail (the air rises over the headland); nothing upwind of where it then is can be reached, not
flowers 11 m from its perch and not the rail. So the lee bed is put where a descent marched over the
terrain from that point comes down (`BayFlowers.js`, `DRIFT`).

Flown by 05's own steering rule (`bay-firstflight.mjs`, which is 05's `bird-route.mjs` `goTo` and
its pause after lift-off, kept the same by hand), in a merge of 09, 19, 02, 05 and 08 on the Mac,
2026-12-21:

| Day | Breeze | Flown at | Result |
|---|---|---|---|
| `noon`, 12.6 h | calm, 3.5 m/s | the keeper's flowers | reached in 17 s, settled on the plant it flew at, home on the rail in 2 s |
| `moonlit`, 21.6 h | calm | the keeper's flowers | 3 s, settled, home in 16 s |
| tonight by 02's calendar: moonlit, 21.6 h | 7 m/s | the lee bed | 6 s, settled |
| `evening`, 17.4 h | 7 m/s | the lee bed | 50 s, settled |
| `haze`, 15.2 h | 7 m/s | the lee bed | **not reached**: the air rising off the sunlit headland carried it to 54 m and 190 m out over the sea |
| `haze` and `evening` | 7 m/s | the keeper's flowers | **not reached** (never nearer than 25 m) |
| `noon`, with none of 08's flowers | calm | the old stand, 165 m | 44 s, home in 37 s |
| `haze` and `evening`, with none of 08's flowers | 7 m/s | the old stand, 165 m | **not reached** in 150 s (83 m short) |

So: on a calm day the first flight went from 44 s to between 3 and 17 s, and it can get home. In
the breeze, by night and in the evening, it has somewhere to come down within a minute of leaving;
it cannot get back up the wind to the rail from there (R takes it home: 05's key). On a breezy
sunny afternoon nothing planted helps: that is 05's air, at an hour 05 did not test (its record is
at Tidewater's own 16.2 h; the calendar's days are 8.6 to 17.4 h and 08 now sets them). See
"Limits" and the entry for 05 and First Light in `REQUESTS.md`.

**05's own route in a merged build.** `bird-route.mjs monarch` flies at the perch nearest home,
which is now one of the keeper's flowers. On a calm day it passes all 27 of its checks with 08's
flowers (box, `bay08-a8ac861-monarch-calm`: down in 16 s, settled on the plant it flew at, home on the
same side of the rail). On a breezy day it fails its second step ("it flies down
to the flowers": 240 s, nearest 20 m; box, 2026-12-21, on a breezy moonlit night). With none of 08's
flowers the same step is not reached either in this merge on a breezy day (table above), so the
flowers did not break a route that passed; but the route does not pass here, and 05 or First Light
should know it.

**Rising air** is 05's own (`craft.air.plumeNear`). 08 only shows where it is: a pair of
frigatebirds circles in each of the four plumes nearest the float, as real ones do. Nothing in the
Pteranodon's glide or wind model is read or changed.

### Depth, moods and time

Under water the world answers the hour: shafts, caustics, particles ("marine snow"), haze and
exposure are set together by the mood, through controls Tidewater already has (its own Sky, Ocean
and Shore tabs set the same ones). Nothing is drawn by 08 except the living light.

| Mood | Sky word (02's) | Hour by name | Clouds | Haze | Shafts under water | Caustics | Exposure | Sea |
|---|---|---|---|---|---|---|---|---|
| `noon` | `clear` | 12.6 | 0.36 | 1.3 | 1.35 | 0.9 | 0.55 | Calm |
| `evening` | `gold` | 17.4 | 0.44 | 2.1 | 1.5 | 0.8 | 0.66 | Breezy |
| `haze` | `haze` | 15.2 | 0.50 | 2.7 | 1.1 | 0.7 | 0.57 | Breezy |
| `overcast` | `overcast` | 12.2 | 0.93 | 2.3 | 0.4 | 0.3 | 0.62 | Breezy, the long swell raised (0.76 of scale) |
| `moonlit` | `moonlit` | 21.6 | 0.26 | 1.2 | 1.6 | 1.2 | 1.6 | Calm; moonlight ×8; living light |

**Whose day it is.** 02 owns the calendar. Its director publishes `current:day { hour, sky, swell,
moonlit, whale }` from the kernel clock's `weather` stream (the same date gives the same day on
every machine); 08 makes the world that day and says what it actually set. In a build without 02
nothing is decided and the world is exactly as Tidewater has it, unless `?bayMood=` asks.

**Living light.** On a moonlit night a faint trail of blue-green motes is left where the swimmer
moves fast near the surface (180 pooled motes, one draw call, nothing by day).

### The week's lights

The week's active minutes are the progress record's (`arcade.progress.thisWeek().activeSec`); the
marks are Keel's `WEEK_MARKS_MIN` (75 and 150). 08 keeps no count of its own.

- **75 minutes: the lighthouse's lamp.** It turns (two beams, once in ten seconds) and is drawn
  larger with distance so that it is a point of light from the far buoy, 400 m out. By day a lit
  lantern behind glass; at night the brightest thing in the bay.
- **150 minutes: the harbour's lanterns.** Posts along the pier and a lantern on each of the five
  mooring buoys, with real local lights on the water at night.

Both go dark when a new week begins and are earned again. `tide:lighthouse` and `tide:harbour`
(01's events) light them at the moment they are earned.

### Animals that notice

- **Fish part.** Tidewater's schools fled the camera. While the dolphin is the player they part
  around the dolphin.
- **Terns work the shoal** off the stack and plunge into it; a plunge is published once.
- **Frigatebirds** circle where the air really rises (above).
- **The humpback** is offshore, off the mouth of the bay, on ordinary days, and comes on a loop
  through the bay on the days 02's calendar gives her (`current:day.whale`: the first weekend of
  each month).
- **A boat far out** on about seven days in ten (the kernel clock's `traffic` stream), working to
  and fro along a line 250 to 370 m to seaward of the far buoy, the same boat all that day. Nothing
  of 08's moves inside the bay: her line is checked against the rowing lanes and the seaplanes'
  water before she is made, and the terns' lanes are over the shoal, off the stack.
- **The pod** joins at surge tier two and leaves when the surge has been gone for a few seconds.
  The dolphins are 02's (`director/module.ts`, `podCompanions`); 08 only asks them alongside. See
  "What 08 needs from others": this needs a two-line change of 02's.

### Markers

The kernel's pooled markers (buoy, pylon, float, the current's ribbon beads) are re-bodied in place
to one restrained look: a slim post, a small weighted foot, a pale bead for a head, the same above
and below water. By day the bead is white; at night it is a dim point (it bloomed like a street
lamp at first). `arcade.bay.palette` gives the colours to 02 for the current's ribbon. Glass's
menus, buttons and HUD are untouched: 08 changes nothing in `ui/`.

## Events, state, flags

| Event (08 publishes) | When |
|---|---|
| `world:time { hour }` | Whenever the bay sets the sun's hour. 02's director stops setting the hour itself the first time it hears this |
| `world:weather { sky, swell }` | With every mood: the sky by 02's word, the sea on 02's scale. 0.3 or under means Tidewater's "Calm" is really set (02 offers a calm card only then) |
| `world:appearance { what, x?, z? }` | `lighthouse-lamp`, `harbour-lanterns`, `moonlight`, `living-light`, `birds-diving`, `pod`, `pod-leaves`, `humpback`, `boat` |

It listens for `current:day` (02), `tide:lighthouse`, `tide:harbour`, `surge:tier` (01).

State blocks: `bay` (mood, hour, sky, swell, sea, night, wind, lamp, lanterns, weekMin, living,
sites, route), `bayLife` (terns, dives, frigates, whale, boat, pod), `bayMap` (places, sites, lamp,
route, starts, finishes).

Flags (`docs/arcade/FLAGS.md`): `bayStart`, `bayMood`, `bayTune`, `bayLights`, `bayWhale`.

API: `arcade.bay` = `{ sites, lamp, route, starts, mood(), world(), lights(), setDay(day), palette }`.

## What 08 needs from others

| From | What | Without it |
|---|---|---|
| 19 Underwater | Its volumes (nothing to change: it reads `additions.categories`) | The arch, the roof stone and the statue are drawn but not solid |
| 02 The Current | `current:day` (it publishes it already) | No day: the world is as Tidewater has it |
| 02 The Current | `pod` and `podFree` on `arcade.current` (two lines; `REQUESTS.md`, 2026-12-21) | The pod never joins a surge |
| 05 Bird | Nothing: its perch finder reads `app.vegetation.records` | — |
| 05 Bird | To read `additions.flowers()` when a category is toggled (asked in `REQUESTS.md`) | Switching `headlandFlowers` off in the Play tab leaves its perches until reload |
| 01 The Verb | `surge:tier`, `tide:lighthouse`, `tide:harbour` | The lights still follow the week's minutes; no pod |

## Assets

Two models, both CC0, both already converted in the repository's own asset store
(`posepuppet-arcade/assets/future-games/models/`), copied byte for byte (SHA-256 checked):

| File | Work | Author | Licence | Source |
|---|---|---|---|---|
| `canal_bridge.glb` (879 KB) | Canal bridge | ninelionar | CC0 | <https://opengameart.org/content/canal-bridge> |
| `marble_statue.glb` (724 KB) | Medieval Statue | Daniel Andersson | CC0 | <https://opengameart.org/content/medieval-statue> |

`public/models/additions/manifest.json` and `CREDITS.md` are regenerated (27 assets, 25 sources).
Everything else 08 draws is made of models and plants already in the game.

## Evidence

Under the four headings of `design/GAMEPLAY_VALIDATION.md`. The fourth is empty: no person has
played any of it. Run folders are on the box under `~/tidewater-store/work/09-lab-r2/runs/` and
copied to `08-bay/.local/box/` on the Mac (not in git); Mac records are in `08-bay/.local/`.

### 1. Mechanical correctness (no page)

| Check | Keel (`c60ac9e`) | `game/08-bay` |
|---|---|---|
| `npx tsc --noEmit` | pass | pass |
| `test/unit.ts` (pins the Checkpoint 10 scenery) | 101 | 101 |
| `test/controls.ts` | 99 | 99 |
| `test/arcade.ts` | 204 in 12 files | 280 in 17 files (the same, plus 76 in `test/arcade/bay/`) |
| Golden signals | 23 of 23 | 23 of 23 byte-identical |
| Kick v2 | pass | pass |
| Local assets only | 232 files | 244 files |
| Flag list current | 19 | 24 |

`test/arcade/bay/` on the branch (76 checks run; `swim.ts` says it is skipped: no stone without 19):

- `places.ts`: the six new categories beside the eight, every one with a bed in this world; nothing
  of 08's in a rowing lane or the seaplanes' water; the far buoy in sight of the lamp; the route laid,
  every point of it with water under it, its openings wide enough for a body; a world missing one of
  the route's places has no route.
- `flowers.ts`: in 18 placings of the vegetation's own flowers round the tower, the side of the rail
  05 chooses is the same with the new flowers as without them; nothing in the lighthouse's plan, on a
  tree or on steep ground; a lee bed wherever there is ground downwind; `?original` tells the
  vegetation nothing; `?noArcade` plants nothing.
- `moods.ts`: the moods as numbers; with the real `Progress` across a week's end: the lamp lit at 76
  minutes, still lit after save and reload, the lanterns at 151, both dark in the new week.
- `life.ts`: the layer builds on Tidewater's own bird, fish and whale objects; three terns with lanes
  over the shoal; the fish handed the swimmer; the humpback's offshore loop is water she can swim; a
  boat on most days and the same boat all day; a boat whose model is late; the pod called and let go.

In the trial merges (09 `f01649d` + 19 `63d79cc` + 02 `64e189a` + 05 `bec89c0` + 08 `a8ac861`;
commit `0d8b75f`, and `957dec5` with the Moanara branch `aa4cfad`): `tsc` clean and 136 bay checks in
each world. `swim.ts` there swims the route against 19's real volumes with 19's own offline player:
by keys at three assists and by a standing body, forward, in reverse, along the bottom and at the
burst's pace; every leg, under the arch, under the roof stone, through the temple; every place on it
arrived at by the kernel's own detector; never inside stone; the camera's eye never in stone; the same
run twice is the same to the byte; stone holds at a pier, a column on the slant, the stack, under the
arch's crown and under the roof stone; with no underwater layer the same stone is a block (the
control); a category switched off leaves open water.

The whole arcade suite in the trial merge: 2,077 pass and 5 fail. The five are 19's own waist-up
("point") checks in `underwater/route.ts` and `glance.ts`, which pass on 19's branch alone and fail
in a merge of 09 and 19 without 08. 08 touches none of those files (`REQUESTS.md`, to First Light).

### 2. Automated play (the real page)

On the box's AMD card through the lab's runner (frozen harness `97df69a`; each run's served build
checked against its source byte for byte), in the trial merge unless said. Keys are a keyboard
persona with a 220 ms reaction; "body" is a synthetic player through the real body-input chain.

| Run | Policy | Result |
|---|---|---|
| `bay08-3d01b88-route-moonlit` (captured) | `bay-route-keys` | PASS: the route in 99 s, to 17.8 m; under the arch, under the roof stone, through the temple; arrived at stack, bridge, roof, temple, garden |
| `bay08-a8ac861-route-moonlit` (captured) | `bay-route-keys` on a real moonlit night, at the final build | PASS: 98 s, to 17.8 m, the same threads and arrivals (it waited 18 s for 19's stone) |
| `bay08-3d01b88-route-lean` | `bay-route-lean` (body) | PASS: 104 s, to 17.6 m, the same threads and arrivals |
| `bay08-3d01b88-route-reverse` | `bay-route-reverse-keys` | PASS: in reverse in 101 s, to 18.0 m |
| `bay08-3d01b88-places-keys` | `bay-places-keys` | PASS: 13 places arrived at in 243 s (every place a dolphin can reach but the humpback's) |
| `bay08-3d01b88-finishes-keys` | `bay-finishes-keys` | PASS: the five finishing places in 221 s |
| `bay08-3d01b88-moanara-route` (captured) | `bay-route-keys`, Moanara | PASS: 118 s, to 22.2 m; arrived at stack, bridge, garden, wreck, kelp, roof, temple |
| `bay08-3d01b88-moanara-places` | `bay-places-keys`, Moanara | PASS: 13 places in 198 s |
| `bay08-3d01b88-block-pier` | swim at a pier of the bridge | PASS: held 11.6 s, never inside it (least 0.05 m) |
| `bay08-3d01b88-block-post` | a column of the roof, on the slant | PASS: held 9.1 s, never inside it |
| `bay08-3d01b88-block-stack` | the stack at the surface | PASS: held 12 s (one correction of 0.73 m as the stack's volume arrived: see "Limits") |
| `bay08-3d01b88-block-capstone` | climb under the roof stone | **FAIL**: the swimmer was there 13 s after Start, before 19 had built the stone, and rode over a block |
| `bay08-a8ac861-block-capstone` | the same, waiting for the stone (19 s) | PASS: never higher than 3.3 m over the floor inside its plan (underside 5.2 m) |
| `bay08-3d01b88-block-crown` | climb under the arch | **FAIL** the same way (8.4 m over the floor) |
| `bay08-a8ac861-block-crown` | the same, waiting for the stone (18 s) | PASS: never higher than 2.6 m over the floor inside its plan (underside 3.7 m), never inside stone |
| `bay08-a8ac861-route-keys` (captured), `-route-reverse`, `-route-bottom`, `-route-fast`, `-block-stack`, `-moanara-route` | the routes again at the final build, each waiting 13 to 19 s for the stone | PASS: 97 s; in reverse 102 s; along the bottom 101 s, to 19.5 m; at the burst's pace 69 s; the stack held 12.7 s; Moanara 118 s, to 22.0 m |
| `bay08-18e5704-route-moonlit` (captured) | `bay-route-keys` by moonlight with the living light made faint | PASS: 99 s, to 18.0 m |
| `bay08-3d01b88-monarch` | 05's own `bird-route.mjs monarch`, a breezy moonlit night | **FAIL** at "it flies down to the flowers" and at "home" (see "Flowers") |
| `bay08-a8ac861-monarch-calm` | 05's own `bird-route.mjs monarch`, a calm day (`bayMood=noon`) | PASS, 27 of 27: down to one of 08's flowers in 16 s, settled feet first on the plant it flew at, off again, home on the same side of the rail |

On the Mac, in the trial merge (`trial-bay-mac`):

- `bay-firstflight.mjs`: twenty-two flights on record in `08-bay/.local/firstflight/`; the table under "Flowers" gives the eleven that bear on the plants as they now stand (the others tried places the bed is not in).
- `bay-pod.mjs` (with `02-pod.patch` applied to that copy only): PASS: both dolphins alongside 2.5 s
  after the surge's second tier was said on the bus (3 m off each bow), `pod` published once, let go
  4.5 s after the tier fell.
- 19's volumes whole 24.9 s after Start at 60 frames a second (73 jobs, 4.0 s of building).

**The same day twice** (`bay-dump.mjs --flags=date=…` in the merged game on the box, `bay08-18e5704-day-*`):
2026-12-24 twice: the same to every figure (clear, 13.0 h, swell 0.48, Tidewater's "Breezy", the
humpback offshore, the boat at 68, 804). 2026-12-26: clear, 13.0 h, swell 0.38, the boat at 62, 864.
2027-01-02, the first weekend of the month: haze, 8.6 h, **the humpback inshore**. Node says the same
boat for the same dates from the same clock (`life.ts`).

**The switches** (08 alone on the box, `bay08-18e5704-original` and `-noarcade`; no page error in
either): with `?original` all fourteen categories start off and none of 08's plants is told to the
vegetation (70 heliconias and 16 birds of paradise, as Tidewater scattered them); with `?noArcade`
there are exactly the Checkpoint 10 app's eight categories with their own counts, none of 08's exists,
and there is no arcade state at all. The swim simulation is not touched by any file of 08's, and its
replay checks in `test/unit.ts` and `test/controls.ts` pass unchanged.

What the merged page says of itself (`bay-dump.mjs`, `bay08-a8ac861-trial-dump`): no page error, no
warning; three terns patrolling; eight frigatebirds in four plumes; the humpback offshore (not her
weekend); no boat today, and Node says the same of 2026-12-21 from the same clock; 370 perches; the
butterfly's home as above.

### 3. Looked at (stills and recordings, by the session that built it)

| What | Where | Seen |
|---|---|---|
| Before: the Keel build, 25 cameras at three hours | `bay08-baseline-keel-20261221a` | The bay as it was |
| After, the same cameras, early in the build | `bay08-after-78d262c-20261221a` | The stack reads from below the lighthouse and from the float; the first bridge and roof stone |
| After, the same cameras, at the final build | `bay08-18e5704-after` (pairs with the baseline in the run record's `evidence/16` and `17`) | The stack on the horizon from the float, beside the east head and from 400 m out; the bridge behind its kelp where there was open blue; the arch from inside; the roof stone on its columns; a column drum in the garden |
| Four moods, 19 cameras, above and below water | `bay08-moods-c37178c-a` | Each readable under water; overcast flat and quiet; the long swell |
| The moonlit night, three settings | `bay08-moon-2493915-a`, `-b`, `-c` | At 3.2 times the moon the roof stone was black from under water, at 11 the sea's glitter was white: eight |
| Lights, markers and flowers by day and night at the final build | `bay08-3d01b88-lights` (the build is `a8ac861`) | The lamp lit from its own water, from across the bay and from the far buoy; lanterns on the pier and the five buoys; markers thin and pale by day, dim by night; the keeper's flowers below the rail |
| The five ending views in five moods, above and below | `bay08-3d01b88-endings` (the build is `a8ac861`) | Each a view worth stopping for at its hours; at night the lamp, the lanterns and the far buoy's light |
| The route, recorded, in both worlds | `…-route-moonlit/contact.jpg`, `…-moanara-route/contact.jpg` | The place cards come up at the stack, the bridge, the temple, the garden. **This "moonlit" recording was an over-exposed evening**: the fault found by looking at it and mended (see "Limits") |
| The merged game in four moods, 25 cameras | `bay08-18e5704-trial-moods` | Each mood at its own hour (12.6, 17.4, 12.2, 21.6) with 02 present; the stack on the horizon from the float in every one. By moonlight the bridge behind its kelp and the roof stone are hard to make out in a still |
| The route by moonlight again | `bay08-18e5704-route-moonlit/contact.jpg` | The living light a faint trail of sparks; the columns and the temple readable at 18 m in motion |
| The animals, on a day with a boat (2026-12-22 by the game's date) | `bay08-18e5704-life`, `-life-inshore` | The boat a speck from the far buoy and a small hull from 55 m; the humpback's shape offshore and, by flag, inshore; the shoal as streaks (it flees the free camera). The terns are too small to see in these |
| The animals a minute in, and the frigatebirds | `bay08-0f66dbd-minute-in` (the page's own account), `bay08-77c079f-frigates` | By the page: three terns, eight plunges in 82 s, each published once where it happened; eight frigatebirds in four plumes rising 2.8 to 4.1 m/s at noon; the boat out; the fish following the swimmer. In the pictures a frigatebird is one dark speck 200 m up from the water: a sign to something flying at its height, hardly one from the sea. The boat from 55 m is a small hull with a mast |
| The pod | `08-bay/.local/pod/mac-b/pod-alongside.jpg` | One dolphin on each bow, in the picture (the first placing had them at its edges) |
| 05's route, the butterfly | `bay08-3d01b88-monarch` | Day on the rail and night two seconds after leaving it: the fault found and mended |

### 4. A person

Nobody. `COORDINATION/HUMAN_TEST_ADDITIONS.md` has eleven things under 08 (B1 to B11).

## Measured: frame times

MacBook M5, headless Chrome, WebGPU, 1280×720, under the harness's measurement lock, nothing
recorded (capture runs are the box's and are not timed). `bay-frames.mjs` flies the free camera
along one path in world coordinates for 72 s (out from the float, round the east head, down to the
bed, through the bridge's water, down the colonnade, under the roof stone, across the basin to the
wreck garden, out to sea looking home) and takes each frame's interval from the page's own
animation clock; the first five seconds are not counted. Keel and 08 one after the other, each pair
minutes apart. **The Mac was not quiet today**: 12 to 20 GB of swap in use and other sessions at
work throughout; each record carries the machine's load.

As played (the display holds both builds at 60):

| Pair | Keel `c60ac9e` | 08 | 
|---|---|---|
| a, 08 at `3d01b88` | 4,321 frames · 60.0 fps · p50 16.7 / p95 16.8 / p99 16.8 ms · slowest 16.8 · none over 20 ms | 4,318 · 60.0 · 16.7 / 16.7 / 16.8 · slowest 66.6 · 1 over 20 ms |
| b | 4,321 · 60.0 · 16.7 / 16.8 / 16.8 · 16.8 · 0 | 4,313 · 59.9 · 16.7 / 16.8 / 16.8 · 83.3 · 4 |
| c (the machine busy: both fell) | 4,093 · 56.8 · 16.7 / 33.3 / 33.4 · 66.7 · 219 | 3,149 · 43.7 · 16.7 / 33.4 / 33.4 · 100 · 1,164 |
| d, 08 at `19fbb2d` (the final build) | 4,321 · 60.0 · 16.7 / 16.7 / 16.8 · 16.8 · 0 | 4,245 · 58.9 · 16.7 / 16.8 / 33.3 · 83.4 · 73, all in twelve seconds under the roof stone and across the basin |
| e | 4,318 · 60.0 · 16.7 / 16.8 / 16.8 · 66.7 · 1 | 4,316 · 59.9 · 16.7 / 16.7 / 16.8 · 66.6 · 3 |

The cost of a frame with the display's hold taken off (`--uncapped`: frames stepped back to back, a
cost and not a rate anybody sees), mean ms: Keel 12.2, 11.5, 15.8; 08 13.4, 19.4, 15.5. The same
build moved more between runs than the two builds differ.

What each part of 08 costs, measured inside one page so that the machine's drift cancels
(`bay-cost.mjs`, six views, each part switched off and on three times): with all of 08's scenery off
the frame changed by −0.6 to +0.9 ms (median +0.3); no single category, and not the lamp, lanterns
and buoys together, cost as much as 2 ms in more than one view. The machine's own spread between
rounds was larger than any of it (everything on, under water: 11 to 22 ms).

**What this says.** 60 frames a second, with p50, p95 and p99 the same as Keel's, in four of five
pairs. 08 has a few more single slow frames (1 to 4 in 4,300, against none or one) and one run with
a burst of 73 that the next run at the same place did not have. The cause is not established: first
use of things as they come into view, or the machine. It is not the weight of the scenery.

## Limits: what is left, said plainly

1. **Nobody has played it.** Every judgement of how it looks is the builder's, from stills.
2. **The butterfly and the breeze.** In the default breeze nothing upwind of where a monarch is
   carried can be reached, and on a breezy sunny afternoon it is lifted out to sea. 08's flowers make
   calm days easy and give breezy evenings and nights somewhere to come down; they cannot do more.
   The breeze and the rising air are 05's, the hours 02's calendar's. Open with 05 and Lekan
   (`REQUESTS.md`, 2026-12-21 19:06).
3. **Stone is not there for the first half-minute.** 19 builds its volumes 3 ms a frame, 08's last:
   whole 25 s after Start on the Mac at 60 frames a second, longer on a slow machine. Until then the
   arch and the roof stone are blocks nobody can swim under, and the sea stack is not solid above
   2.5 m under. From the float that water is 20 s away at the burst's pace. The routes wait for
   `deep.ready`. Asked of 19 (`REQUESTS.md`).
4. **The pod needs 02's patch** (`docs/arcade/08-bay/02-pod.patch`, thirteen added lines, tried in the page), and
   01 for a real surge: the check said the tier by hand.
5. **A few more single slow frames than Keel** (above).
6. **The moonlit night was set by eye from stills** at one hour (21.6) and has not been swum in
   motion by a person. A day's hour later than 17.4 exists only on moon nights.
7. **Plants at arm's length** (05's fourth request: leaves within half a metre of the butterfly's
   camera smear) are not improved: the same vendored leaf material at the same resolution.
8. **Switching `headlandFlowers` off in the Play tab** hides plants whose perches 05 still holds until
   the page is loaded again (asked of 05: read `additions.flowers()`).
9. **The bridge and the roof stone are shells**, not closed solids, in 19's volumes: a point deep
   inside the slab reads as open. Contact held from every side that was played.
10. **The far-out boat** is the sunken skiff's own model at its coarsest level, drawn from 250 m or
    more: it is not meant to be seen close to, and has no wake.
11. **Named starts** (`?bayStart=`) are for demonstrations and tests: a player started beside stone
    meets item 3.

## For First Light (10)

**The branch.** `game/08-bay`, local, from `game-keel-v1` (`c60ac9e`). The game as tested is
`a8ac861`; `19fbb2d` adds one camera set to a tool; later commits are this record. The tip is in
`COORDINATION/STATUS/08-bay.md`. A bundle of `game-keel-v1..game/08-bay`, verified, is named there.

**What it touches outside its own folders.** Nothing of another owner's. Its own, by the contract:
`src/arcade/world/bay/`, `src/arcade/play/Places.ts`, `play/places.module.ts`, `src/additions/`
(`SceneryAdditions.js` changed; `BayScenery.js`, `BayFlowers.js` new), `public/models/additions/`
(two models, the manifest, the credits), `tools/playtest/policies/bay-*.mjs`, `test/arcade/bay/`,
`docs/arcade/08-bay.md` and `08-bay/`, and the generated `docs/arcade/FLAGS.md`. The kernel is
untouched. `vendor/tidewater` is untouched.

**Merging.** In my trial merges (`git merge-tree`, on no branch) with 09 `f01649d`, 19 `63d79cc`,
02 `64e189a` and 05 `bec89c0`, one file was changed by more than one side: `docs/arcade/FLAGS.md`
(regenerate it: `cd apps/tidewater-dolphin && npx tsx ../../tools/arcade/gen-flags.mjs`). With the
Moanara branch `aa4cfad` also `tools/playtest/lib/browser.mjs` (take the lab's).

**Order matters in three places.**
- 08's module is at 45, before `play/places` (50), which registers the places from the sites 08
  finds. Keep it before.
- 08's system is at 35 and does its first-frame work in `drive`, which must run before 02's
  director's `drive` (60): that is how the hour stays the world's. If either moves, a mood asked for
  by name is lit at 02's hour.
- The scenery is placed before the ocean exists: the lee bed reads the ocean's shipped wind (25
  degrees) where there is no ocean yet. If the default wind direction changes, change `seaWind` in
  `BayFlowers.js` or the bed is in the wrong place.

**What it needs, by build.**

| With | 08 gives |
|---|---|
| Keel alone | The scenery drawn (not solid under an arch), sixteen places, the route laid, the lamp and lanterns by the week, terns, fish that part, a boat far out, the markers' look, moods only by `?bayMood=` |
| + 19 | Stone with a way through, after the first half-minute |
| + 02 | The day's mood from the calendar, from the first frame; the humpback's weekend; ending views offered |
| + 02 with `02-pod.patch`, + 01 | The pod at the surge's second tier |
| + 05 | Flowers the butterfly's perches find; frigatebirds in its rising air |

**To check it again** (in the integration worktree; the box commands are the lab's runner, 09's
`tools/playtest/box.sh`):

```sh
tools/arcade/check.sh                                          # all pass; arcade 280 on 08 alone
cd apps/tidewater-dolphin && npx tsx test/arcade.ts bay        # 136 checks where 19 is present

tools/playtest/box.sh play bay-route-keys --persona=keyboard --capture --from=<worktree>
tools/playtest/box.sh play bay-route-lean --from=<worktree>
tools/playtest/box.sh play bay-route-reverse-keys --persona=keyboard --from=<worktree>
tools/playtest/box.sh play bay-places-keys --persona=keyboard --from=<worktree>
tools/playtest/box.sh play bay-finishes-keys --persona=keyboard --from=<worktree>
for n in pier crown capstone post stack; do tools/playtest/box.sh play bay-block-$n --persona=keyboard --from=<worktree>; done

# against a served build (--url=…), each writes a record and never over an old one
node tools/playtest/policies/bay-dump.mjs --out=<file.json> --flags=birdDebug          # what the page says of its bay
node tools/playtest/policies/bay-firstflight.mjs --out=<file.json> --flags=bayMood=noon # the butterfly, a calm day: PASS
node tools/playtest/policies/bird-route.mjs monarch <dir> --flags=bayMood=noon          # 05's own route: 27 of 27
node tools/playtest/policies/bay-pod.mjs --out=<dir>                                    # exit 5 without 02's patch
node tools/playtest/policies/bay-shots.mjs --out=<dir> --moods=noon,evening,overcast,moonlit --set=wide,route,lights,endings,life --flags=bayLights=harbour
node tools/playtest/policies/bay-frames.mjs --out=<file.json> [--uncapped]              # needs the machine alone
node tools/playtest/policies/bay-cost.mjs --out=<file.json>
```

**Not 08's, met on the way.** 19's five waist-up checks fail in any merge with 09's tip (above).
05's route fails in a breeze in this merge with 08's flowers and its crossing is not reached
without them. Both are in `REQUESTS.md`.
