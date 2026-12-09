# Schneider seaplanes for Tidewater

The three replacement GLBs were rebuilt and finished in Blender 5.1.2 on the box (`o-MacPro`). The published files retain the original Tidewater airframe, propeller and control-surface data. Each Blender master has packed textures, the imported rig and clips, an exterior camera, a pilot-eye camera and studio lighting.

## Delivery

Tidewater base is `game/04-seaplanes` at `4cee166ab0719e40f8c5ae608184ce520cb013e1`. The local delivery branch is `asset/schneider-seaplane-fidelity` in `/Users/lekan/Dev/tidewater-game/seaplane-fidelity`.

| Commit | Contents |
| --- | --- |
| `ace0defbd801bc166ac9113721d7193f06c5c83e` | Replacement models, manifest, donor source and Blender build tools |
| `6cd18cc771556663e0dba7f341f52b864b55c484` | Tidewater aircraft loader and display integration, Blender master visibility |
| Delivery branch tip | This handoff and comparison renders |

| Aircraft | Drop-in asset from worktree root | Blender master from box delivery root |
| --- | --- | --- |
| Macchi M.33 (1925) | `apps/tidewater-dolphin/public/models/arcade/m33.glb` | `blender/m33-tidewater.blend` |
| Macchi-Castoldi M.C.72 (1934) | `apps/tidewater-dolphin/public/models/arcade/mc72.glb` | `blender/mc72-tidewater.blend` |
| Supermarine S.6B (1931) | `apps/tidewater-dolphin/public/models/arcade/s6b.glb` | `blender/s6b-tidewater.blend` |

Box delivery root is `/home/o/model-lab-handoff/tidewater-schneider-fidelity-2026-12-08`. On the Mac it is mounted at `/Volumes/Server/home/o/model-lab-handoff/tidewater-schneider-fidelity-2026-12-08`. The box has the exact replacement files under `delivered/`, original assets under `original/`, the project files and Blender review exports under `blender/`, and `schneider-seaplane-fidelity.bundle` at the delivery root. The bundle has a prerequisite of Tidewater base commit `4cee166`. From a clone with that commit, `git fetch /path/to/schneider-seaplane-fidelity.bundle asset/schneider-seaplane-fidelity:asset/schneider-seaplane-fidelity` brings in the delivery branch.

The paused Claude worktree at `/Users/lekan/Dev/tidewater-game/04-seaplanes` still has its pending changes. Resume Claude's session there and cherry-pick the two code and asset commits when ready. The file names, scale, orientation, pivot names and original spin and surface channels match the old loader contract. The [manifest](../../../apps/tidewater-dolphin/public/models/arcade/manifest.json) has the exact SHA-256 checksums for both revisions.

## What changed

- **M.33.** Recreated the Baltimore race livery for MM49, no. 7, with a duck-egg-blue hull, silver-doped wing panels, silver nacelle, dark planing surfaces and Italian tail colours. The conversion atlas names the Porco Rosso film aircraft. The 1925 photos establish the markings and tonal contrast. The SBS painting guide informs the silver outer wings, where a separate scale reconstruction calls for dark straw, and neither reference establishes an exact 1925 paint formula. The original decorative gun meshes remain in the file as an inactive variant. The open hull has selective two-sided material, recovered varnished timber lining, seat, stick, pedals and gauges. A period-style tachometer fills the donor panel's central aperture. The propeller and wind-driven dynamo keep their separate original pivots. [1925 archive photograph](https://www.flickr.com/photos/sdasmarchives/10214078655) · [Italian Air Force M.33](https://www.aeronautica.difesa.it/en/2023/10/05/macchi_m-33/) · [SBS painting guide](https://m.media-amazon.com/images/I/61Z8%2BBhskbL._AC_SL1027_.jpg) · [Alternative scale drawing](https://pfmrc.eu/applications/core/interface/file/attachment.php?id=32520#page=1)
- **M.C.72.** Restored the warm red finish, brass and copper-toned radiator fields, silver spinners and blades, pale float undersides and Italian tricolour for MM181. The underside follows the surviving aircraft's light satin appearance. Published descriptions differ on the coating. The recovered cockpit includes the panel, twin tachometers, armature, wood framing and pedals. Its two shafts still turn independently in opposite directions. The new cover animation uses the source hinge and 162° travel. [Italian Air Force MM181](https://www.aeronautica.difesa.it/news/musam-conferito-allmc-72-del-museo-storico-di-vigna-di-valle-il-prestigioso-premio-asme/) · [Preserved aircraft photographs](https://commons.wikimedia.org/wiki/Category:Macchi_M.C.72_at_the_Museo_Vigna_di_Valle) · [Cockpit photograph](https://www.ilpostalista.it/coll-2/salari55/00.pdf#page=10)
- **S.6B.** Restored Schneider blue lacquer, silver radiator and cowling fields, and the rudder tricolour. Replaced the source atlas's mismatched race number 7 with the white race number 1 worn by winner S1595. The recovered cockpit includes the panel, magnetos, bracing, floor, seat and throttle. Its source cover hinge now has a 45° clip. [Science Museum S1595](https://collection.sciencemuseumgroup.org.uk/objects/co8636069/supermarine-seaplane-s-6b-s-1595) · [1931 race photo](https://www.thisdayinaviation.com/13-september-1931/) · [Science Museum archive identification of S1596 no. 7](https://discovery.nationalarchives.gov.uk/download/GB%200069%20KAV#page=25) · [Contemporary Supermarine construction report](https://ntrs.nasa.gov/citations/19930090264)

The original exported colour atlas pixels match the source PNGs. The converter stripped colour-profile metadata, but the source profiles were sRGB and glTF base colour remains sRGB. The larger appearance problem was one high-roughness opaque material across different surfaces, inappropriate converted IOR and specular settings in the raw export, and a compatibility pass that dulled roughness and metal response. The revised atlases retain their detailed UV artwork. They use separate gloss and metallic response, and the M.C.72 and S.6B use their original FlightGear tangent-space normal maps at 2048². The M.33 uses low-amplitude silver-dope wing rib relief. The donor ZIP preserves the full source artwork, terms and reconstruction provenance. [Cockpit and texture source record](../../../apps/tidewater-dolphin/tools/assets/schneider-cockpit-sources.md)

Blender authored the final lacquer clearcoat and windscreen alpha, IOR, roughness and reflection settings. Blender's normal glTF export resamples some original action channels, so the publisher transplants only the edited material values from the Blender review GLB. The delivered binary chunks and rig remain identical to the assembled model. The original asset buffers, rest transforms and existing clips were independently compared to the pre-change exports on the box.

## Tidewater loading and shadows

- Apply both implementation commits for the full look. `EngineModel.js` recognizes the `schneider-fidelity-1` asset tag and uses authored glTF materials, sRGB base colour and linear normal and metallic-roughness maps. Legacy models keep their established preparation. Existing aircraft gameplay, physics, controls, course, and sortie code require no adjustment.
- The active `i0_vitres` pane remains visible from both views and draws as BLEND without depth writes or shadow casting. The duplicate `i0_HDRvitres` remains inactive. The M.33's Tidewater water mask still controls the sea under its cockpit. The asset's interior, culling and clear pane address separate model-side visibility issues.
- `spin` continues to pose the original shafts, hubs, blades and M.33 dynamo. The presentation adapter swaps the solid blades for optional BLEND sweeps when the existing visual spin rate is high. Each sweep rides its corresponding pivot and never casts a disk shadow. Tidewater's live flight continues to hold the covers closed. The separately articulated `cockpit_cover` clips can be used by future visual controls. The restored cockpit controls and needles remain separate meshes in their authored rest positions.
- For an external viewer, the optional `i0_propdisc_shutter*` nodes start with alpha zero. To display one at high RPM, set the material opacity to its `motionBlurOpacity` extra, hide the blade named by the node's `motionBlurBlade` extra and keep the spinner visible. Set glass, inactive alternates and sweeps to skip shadow casting if the viewer overrides glTF transparency. The Blender masters hide dormant variants in the rendered studio. Their original objects remain in the aircraft collection.
- A full Tidewater sortie and island lighting pass remains with Claude. The box aircraft-only WebGPU harness used Tidewater's material loader, lit renderer and shadow passes with the exact delivery bytes. It confirmed both transparent materials skip cast shadows and the shutter switch leaves solid geometry available. Actual world shadows, ocean interactions, weather and dock camera composition still need to be evaluated in the live scene.

## Evidence

| View | Matched comparisons |
| --- | --- |
| Model Tester | [M.33](model-tester/m33-comparison.jpg) · [M.C.72](model-tester/mc72-comparison.jpg) · [S.6B](model-tester/s6b-comparison.jpg) · [Capture details](model-tester/README.md) |
| Flight Playground | [M.33](flight-playground/m33-flight-playground.jpg) · [M.C.72](flight-playground/mc72-flight-playground.jpg) · [S.6B](flight-playground/s6b-flight-playground.jpg) · [Cover travel](flight-playground/cockpit-cover-travel.jpg) · [Capture details](flight-playground/README.md) |
| Box Blender | [Exterior and cockpit studio renders](box-studio.jpg) |

Each browser pair used identical camera, light and exposure settings on the box. The three models were inspected in both viewers at rest, at the pilot eye point, close to the glass and propellers, and under power. Both opening covers were exercised. The original airframe dimensions and sampled spin and control-surface rotations matched. Khronos glTF Validator reports zero errors. Its warnings concern runtime tangent generation and metadata on some retained source PNGs. Model Tester, Flight Playground and the Tidewater adapter loaded those maps. Tidewater's existing mechanical suite passed 101 unit, 99 controls and 425 arcade checks, with all 23 golden signals byte-identical.

## Rebuild and resume

The Blender authoring and publishing steps on the box are reproducible from the checked-in scripts and untouched original GLBs. From the box delivery root:

```sh
python3 tools/schneider-fidelity.py original assembled
"$HOME/.local/bin/blender" --background --factory-startup --python-exit-code 8 -t 4 \
  -P tools/schneider-blender.py -- assembled blender --export-glb --render
python3 tools/schneider-publish.py assembled blender delivered
```

The source asset import is Flight Playground `main` at `ca43087e629682ab47de15fbd72b24a8ffe1ce5b`. Its Lab rig commits `3bfe2e0` (M.33), `befa708` (S.6B) and `e78294a` (M.C.72), source packs under `/Users/lekan/Downloads/flight-playground-handoff/`, and the archived Model Tester development record supplied the earlier mechanical references. The current Tidewater [04 Seaplanes record](../04-seaplanes.md) documents its gameplay setup and earlier fixes.

The paused Claude session is `450b680a-bd33-4bb6-98f6-8dd8d7e3b485` in `~/.claude/projects/-Users-lekan-Dev-misccomputerthings/`. It reached the usage limit during the natural-wind sortie rerun. Its stills and the fixes in `adbe7f2` and `4cee166` are newer than the archived progress summary. Use that session's last state and the pending worktree diff when resuming.
