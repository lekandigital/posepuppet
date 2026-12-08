# Rowing boats: credits

The two boats the player rows in Tidewater (prompt 03 Oars, 2026-12-06 to 08). Both come from the
model lab's finished packages on the box (`~/model-lab-handoff/dist/vehicles/<slug>/`), converted by
`src/arcade/craft/row/assets/convert-boats.mjs`. Metres; model frame +Z bow, +X port, +Y up, origin
on the keel amidships.

| File | What it is | Source | Author | Licence | Triangles | Draw calls | Size |
|---|---|---|---|---|---|---|---|
| `rowboat.glb` | A wooden rowing boat with two working oars and a spare pair, 4.06 m × 1.29 m | "Wooden rowing boat with oars", <https://sketchfab.com/3d-models/5d966daa726f45238da50407787be8fa>; lab package `wooden-rowboat-with-oars--f9128bdf` | assetfactory | Sketchfab Standard (<https://sketchfab.com/licenses>): may be used in a product, commercial use allowed; the model may not be redistributed on its own. The lab records it as cleared to commit | 8,560 | 5 | 891,336 bytes (0.89 MB) |
| `scull.glb` | A single scull with two sculls on riggers and a sliding seat, 8.05 m × 0.32 m | An older download found on the Mac as `~/Downloads/model.glb`; lab package `narrow-rowing-shell-model-downloads--d68f2260` | **unknown** | **unknown** | 43,324 | 12 | 919,268 bytes (0.92 MB) |

## The scull's licence is not known

The lab's own record for the scull says: licence class unknown, commercial use unknown, not cleared
to commit, "local only". It is used here because prompt 03 names it as the prepared scull and asks
for packages of unknown licence to be flagged. It is committed on a local branch that has not been
pushed anywhere. **It must be cleared, or replaced, before the game is public.** The question is
in `COORDINATION/LEKAN.md`. Replacing it means one new GLB through the same converter and a new
`rig/scull.json`; nothing else in the game names the file.

## Real size, and where it comes from

- **Rowboat.** The author gives no dimensions. The lab scaled the hull (0.379 of the source) so that
  the oarlocks are 1.168 m apart, the middle of the 44 to 48 inch spread a fixed-seat builder
  recommends (<https://angusrowboats.com/blogs/news/fixed-seat-rowing-geometry>), lowered the
  thwarts to the seat-to-oarlock ratio in <https://clcboats.com/blogs/life-of-boats/geometry-of-rowing>,
  and sized the oars by the same article's formula (2.42 m). She floats 0.15 m deep.
- **Scull.** Scaled by the lab to 8.05 m, the length of an Empacher single
  (<https://www.empacher.com/fileadmin/DE/downloads/BOFO25-1__01.25_.pdf>); the lab notes the
  source hull is wider than that boat's. Sculls 2.91 m with 0.885 m inboard, oarlocks 1.57 m apart,
  0.655 m of seat travel. She floats 0.13 m deep (the lab's analogue is 0.17).

## What was changed in conversion (nothing was remodelled)

- Every static part is baked into one mesh per material: 42 parts become 1 draw call for the
  rowboat, 56 become 4 for the scull (plus the seat and the oars). All source triangles are kept.
- Each oar keeps its pivots as named nodes (`sweep_…` → `lift_…` → `feather_…`) at its oarlock, with
  the oar lying along ±X, and its handle end and blade tip as empty nodes (`grip_…`, `blade_…`).
  The scull's seat is the node `slide_seat`.
- The lab's water-mask helper (an unlit box) is dropped. A closed, low-poly **hull volume** made
  from the hull's own sections (the node `water_mask`, 1,156 and 1,144 triangles, never drawn) is
  added: Tidewater's renderer does not draw the sea behind the nearest face of such a volume,
  which is how there is no water inside either boat.
- The rowboat's three textures (base colour, normal, occlusion-roughness-metal; 2048 px, 7.1 MB as
  PNG and JPEG) are re-encoded as JPEG at 1024 px (0.6 MB). The scull has no textures: five flat
  colours, given a gel-coat and anodised finish in `src/arcade/craft/row/boats.ts`.
- The rowboat's metal map is not used (weathered paint and timber: the source marks the whole
  boat as metal).

## Masters

The unoptimised originals are the lab packages themselves, on the box, unchanged. Copies of the two
source GLBs as they were pulled are in the store: `box:~/tidewater-store/assets/03-oars/`.

## Not used

- `old-wooden-rowboat--b0702dd1` (CC-BY; its brown-wood livery awaits Lekan's confirmation): not
  pulled. The rowboat above is cleared, lighter, and has its oars rigged at the oarlocks.
- `wooden-kayak-paddle--85ee1d97`: the kayak is left for prompt 13.
