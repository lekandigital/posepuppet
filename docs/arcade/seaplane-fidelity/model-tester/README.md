# Model Tester comparisons

| Aircraft | Matched comparison | Solid length × height × span |
| --- | --- | --- |
| Macchi M.33 | [Comparison sheet](m33-comparison.jpg) | 8.2564 × 2.6717 × 9.9832 m |
| Macchi-Castoldi M.C.72 | [Comparison sheet](mc72-comparison.jpg) | 8.2521 × 3.5202 × 9.4689 m |
| Supermarine S.6B | [Comparison sheet](s6b-comparison.jpg) | 8.7917 × 3.6991 × 9.1130 m |

## Capture conditions

Both columns were rendered on the box (`o-MacPro`, Linux x86_64) in headless Chrome 149.0.7827.200 with Playwright 1.60.0 and SwiftShader. They use the actual Model Tester Tidewater cards and their plain Three.js r184 `GLTFLoader` path. The comparison sheets were assembled on the box from those renders. The original image column uses the assets served by the Model Tester from its Tidewater checkout. Their SHA-256 checksums match the corresponding files at `4cee166`. In a separate browser context, request interception supplied the Blender-authored GLBs in `/home/o/model-lab-handoff/tidewater-schneider-fidelity-2026-12-08/delivered/` to the same model URLs for the updated image column. The served Model Tester application and both reference checkouts stayed intact.

The canvas was 1040 × 680 px for every capture. Each pair shares identical camera coordinates, target, field of view, Neutral tone mapping, RoomEnvironment intensity, sun position and hemisphere light. Grid, figure, turntable and ground shadow were off. Model Tester’s floor sits at y = 0, above part of the airframes in their native model coordinates. Screenshots use the stage’s light theme and fill the browser viewport.

- **Stationary and exterior views.** The `spin` clip is paused at time zero. The solid blades and hubs are visible. Alternate HDR panes and legacy blur and disc geometry are hidden for the paired captures.
- **Under power.** The `spin` clip is held at 0.147 s. The original column uses the solid blades. The updated column displays the new shutter disks at their authored `motionBlurOpacity` and hides the corresponding blades. The original hubs remain visible. This illustrates the high-RPM visual switch a consuming implementation can apply.
- **Cabin.** The inward view starts at the Tidewater model-frame eye point. The downward view shifts the camera aft and upward to show the original instruments, floor and cockpit structure. The outward close-up shows the installed pane and the cockpit through it.
- **Cover access.** The M.C.72 and S.6B comparisons show the stock closed baseline and the updated `cockpit_cover` animation near full opening, at 98% of the clip. The original raw GLBs expose no cover animation in Model Tester.

## Inspection

The neutral solid envelopes in the table matched exactly at both exports, with optional presentation geometry excluded. Model Tester’s clip selector and scrubber sampled 0%, 14.7%, 31.7% and 73% of each clip. The original spin and flight-surface tracks had identical bound node names and quaternion samples before and after. The M.C.72 retained equal and opposite propeller rotations. The updated M.C.72 and S.6B cover clips were also exercised. All six card loads completed without application errors.

The M.33’s restored cockpit closes the line of sight through the hull and recovers the wooden shell, dial faces, stick and pedals. The M.C.72 shows two separate propellers, readable cockpit instruments, wood framing and the ribbed brass radiator finish. The S.6B’s two-tone finish separates blue paint and silver metal, and its seat view shows the recovered black instrument panel and green interior structure. Each pane transmits the scene from either side and remains visible through its tint and reflection. The optional propeller displays soften the blade silhouettes while retaining the hubs. Some angular highlights on the propellers and metal fairings follow the geometry of the source meshes.

Model Tester’s generic importer forces shadow casting on all meshes. The exported windscreens and optional disks use blend materials, and Tidewater’s aircraft loader skips shadow casting for those materials. The stage materials and fixed lighting in these sheets document appearance and articulation. Tidewater integration and shadows should be judged in Tidewater’s own view.

To open the cards while the box tunnel is running, use [M.33](http://127.0.0.1:8794/#vehicles/tidewater-m33), [M.C.72](http://127.0.0.1:8794/#vehicles/tidewater-mc72) or [S.6B](http://127.0.0.1:8794/#vehicles/tidewater-s6b). The server stays read-only for this validation. A local browser session can route `/tidewater/arcade/<id>.glb` to the chosen revision and set camera and clip states through `window.__mt`.

## Capture asset checksums

| GLB | Original SHA-256 | Updated SHA-256 |
| --- | --- | --- |
| `m33.glb` | `b9270266d47298e5208a0ed61937f9bafee19895230a4c6267caae0ec9dbe999` | `a4d1cbcee2aaf1bd3e88d1c0b0a2c40b93f245781a99fae1bead265e14b99b06` |
| `mc72.glb` | `b994bd99ff9661670c8dd87d5628df0b3df9f715cdbb3801def92028e28e0398` | `ce4eedcec1de6f41948043125bbfc22307373875bde0c75ca3fee51fb160296c` |
| `s6b.glb` | `cc1155a3912a59ec2004165ba0ae9e0e4fdea8b20a78c736f5dd3074e7fcad3c` | `c78f7a1084fd7c04650cdf64a80cab2976fee5783f523a2f80c818a1c491c78c` |
