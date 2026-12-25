# Macchi M.33 Porco Rosso colorway

> **Since 2026-12-25 the red M.33 is the default** (Lekan's decision; `COORDINATION/DECISIONS.md`, "Lekan's answers", item 2; built by 04 in `src/arcade/craft/seaplane/livery.ts`). The usual URL now loads `m33-porco-rosso.glb`; `?m33Livery=blue` loads the light-blue M.33, and `?m33Livery=porco-rosso` still loads the red one. The paragraph below describes the selection as this asset was delivered on 2026-12-09.

Tidewater selects the red M.33 when its URL includes `?m33Livery=porco-rosso`. The usual URL selects the light-blue Baltimore M.33. Both use the same flight model, cockpit instruments, rig and propeller animation. The M.C.72 and S.6B retain their existing models and paint.

The red finish uses the airframe's original Emmanuel Baranger texture for panel, seam and wear detail. The glaze, satin wing fabric, warm spinner, varnished timber planing surfaces and vertical Italian tricolor follow the film's palette. The airframe keeps its M.33 shape and distinct cockpit. [Studio Ghibli reference stills](https://www.ghibli.jp/works/porco/)

## Files and rebuild

- [Tidewater GLB](../../../apps/tidewater-dolphin/public/models/arcade/m33-porco-rosso.glb)
- [Aircraft manifest](../../../apps/tidewater-dolphin/public/models/arcade/manifest.json)
- [Blender build script](../../../apps/tidewater-dolphin/tools/assets/m33-porco-rosso.py)

The box delivery is under `/home/o/model-lab-handoff/tidewater-schneider-fidelity-2026-12-08/porco-rosso/`. The packed Blender master is `blender/m33-porco-rosso.blend`, the loadable model is `delivered/m33-porco-rosso.glb`, and the `m33-porco-rosso.bundle` at the delivery root contains branch `asset/m33-porco-rosso` based on Tidewater `game/04-seaplanes` commit `45b9362532efa406858d0a4240ec3f33569ef6ca`.

From the box's parent delivery folder, with NumPy and Pillow available:

```sh
python3 tools/m33-porco-rosso.py delivered/m33.glb porco-rosso \
  --blender "$HOME/.local/bin/blender"
```

Blender 5.1.2 was used on the box for the packed master, the final surface settings and the studio renders. The publisher applies those surface edits to the GLB with the original hierarchy, geometry and clip data intact.

## Validation

- [Model Tester side by side](model-tester/m33-colorways.jpg) covers exterior quarters, the windscreen, cockpit and both propeller states.
- [Flight Playground side by side](flight-playground/m33-colorways.jpg) exercises the existing M.33 loader, authored materials and Free Flight under matched cameras and lighting.

Both viewers ran on the box. The red and blue files match across all 92 nodes, 72 meshes, 295 geometry and animation accessors, both animation clips and the neutral solid dimensions. Tidewater's actual `Seaplane.load` loaded both the blue default and red selection on the box, with seven instrument bindings and the same triangle count in both. An unrecognized option and the other aircraft resolved to their usual files. Khronos glTF Validator reported zero errors.
