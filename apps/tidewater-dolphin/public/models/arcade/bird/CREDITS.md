# Playable animal model credits

Both models are by [Animal Animator](https://animalanimator.com/) and are licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).

| Game asset | Original work |
| --- | --- |
| `pteranodon/pteranodon.glb` | [Male Pteranodon - Natural Locomotion Rig](https://sketchfab.com/3d-models/male-pteranodon-natural-locomotion-rig-cfc9ae11a807447dbcaece3753ded59f) |
| `butterfly/monarch.glb` | [Monarch Butterfly (Danaus plexippus) - Animated](https://sketchfab.com/3d-models/monarch-butterfly-danaus-plexippus-animated-9682aebc9f93491b9cf1d0b2f021a87f) |

BodyArcade repacked the models for Tidewater by reducing textures, removing unused attributes, and renaming and thinning animation clips. The pack reports are included alongside the models.

## The record, model by model

The two paragraphs above were added to this branch at 17:20 on 2026-12-09 by a commit that is not
prompt 05's own (`1d14a97`); they agree with each download's `license.txt` and are kept as they
stand. What follows is the record prompt 05 asks for.

| | Pteranodon | Monarch butterfly |
| --- | --- | --- |
| Game file | `pteranodon/pteranodon.glb` | `butterfly/monarch.glb` |
| Title | Male Pteranodon - Natural Locomotion Rig | Monarch Butterfly (Danaus plexippus) - Animated |
| Author | Animal Animator (<https://sketchfab.com/animalanimator>) | Animal Animator (<https://sketchfab.com/animalanimator>) |
| Licence in the download's `license.txt` | CC-BY-4.0: "Author must be credited. Commercial use is allowed." | CC-BY-4.0, the same words |
| Licence in the model lab's pack record | **"unknown: keep local"** | **"unknown; local only"** |
| Taken from | the lab's package `model-lab-handoff/dist/animals/pteranodon/` on the box (rigged and animated by the author; the lab added the `landing` clip) | the lab's package `model-lab-handoff/dist/animals/monarch/` (the author's rig and clips; the lab added `flutter`, `glide`, `land`, `takeoff`, `rest`) |
| Triangles, vertices, joints | 69,542 · 49,161 · 69 (unchanged) | 35,528 · 20,725 · 60 (unchanged) |
| File size | 3,861,348 bytes (was 35,265,260) | 2,364,984 bytes (was 16,441,060) |
| Textures | four JPEGs: 2048, 1024, 1024 and 256 px (were PNGs up to 4096 px; one unused image dropped) | five JPEGs at 1024 px |
| Clips | `stand`, `walk`, `launch`, `flap`, `glide`, `bite`, `landing` | `flutter`, `flight`, `glide`, `land`, `takeoff`, `rest`, `perched`, `spread` |
| Size in the game | span 6.0 m (the model's 5.43 m × 1.105) | span 0.099 m (life size) |

**Licence: settled (Lekan, 2026-12-20).** Lekan has the approvals and the licensing rights to use
these models. The question raised on 2026-12-09 is closed: each download's own `license.txt` says
CC-BY-4.0, and the model lab's pack record said "unknown: keep local" only because it had never
been reconciled with it. Both records are kept in the table above as the history of where the
files came from. The credit to the author (the first table) travels with the files wherever they go.

**What was changed** (by `tools/assets/bird/pack-animal.mjs`, run on the box; each file's
`*.pack-report.json` beside it has the numbers):

- every skinned mesh joined into one mesh on the one skeleton (the engine draws one skinned mesh);
- tangents and the second to fifth texture coordinates dropped; joint indices as bytes, weights as
  normalised bytes;
- textures resized and re-encoded as JPEG;
- clips renamed, channels that never leave the rest pose dropped, keys thinned (a key is dropped
  where the pose between its neighbours is within the tolerance in its pack file: 0.08°, and
  0.5 mm for the Pteranodon, 0.02 mm for the monarch);
- clips not used by the game left out: the Pteranodon's `video/quad_launch`; the monarch's
  `Danaus_plexippus_Landing`, `Landing_InPlace`, `Takeoff`, `Takeoff_InPlace`.

Nothing was done to the shape, the skin weights or the poses. The Pteranodon's folded wing membrane
passes through itself in the author's ground and launch poses (hundreds of small crossings; a few
dozen in flight); two repairs were tried on copies and neither was good enough to keep, so the
file has the author's poses (see `docs/arcade/05-bird.md`, "The folded membrane").

No common murre is here: the scan's wings do not open, and it was left out on Lekan's instruction
of 2026-12-09 (`src/arcade/craft/bird/murre/README.md`).
