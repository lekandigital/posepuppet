# Flight Playground comparison renders

- [Macchi M.33](m33-flight-playground.jpg)
- [Macchi-Castoldi M.C.72](mc72-flight-playground.jpg)
- [Supermarine S.6B](s6b-flight-playground.jpg)
- [S.6B and M.C.72 cover clips at their closed and open poses](cockpit-cover-travel.jpg)

The original and Blender-final exports were rendered on the Ubuntu 22.04.5 Box (`o-MacPro`) in an isolated copy of Flight Playground at `ca43087e629682ab47de15fbd72b24a8ffe1ce5b`. Headless Chrome 149, Playwright 1.60.0 and Three.js 0.180.0 ran the app's Aircraft Inspector and Free Flight scenes. The canonical model requests were fulfilled directly from the Box's finalized Tidewater delivery directory. The [aircraft manifest](../../../../apps/tidewater-dolphin/public/models/arcade/manifest.json) records the verified SHA-256 digests.

Within each pair the camera transform, focal length, exposure, lighting and pose are identical. The first exterior row uses the Playground's existing material repair. The following rows use the GLB-authored materials so that the exported finish is visible. The pilot camera uses Tidewater's measured eye position and angles down slightly to include the instruments. The running row uses Free Flight lighting and a fixed spin sample. The refreshed shots select the optional shutter discs at their declared opacity and retain the original hubs.

All three loaded and entered Free Flight with zero browser errors in both material modes. The original spin clips moved one shaft on the M.33 and S.6B and both shafts in opposite directions on the M.C.72. The refreshed variants showed one, one and two translucent shutter discs respectively. The S.6B and M.C.72 cover clips moved their original pane and frame to the 45° and 162° endpoints.

- The M.33's pale aluminum finish, race number and tricolour remain legible under both material modes. The lining and instrument panel close the visible cockpit shell while retaining the view below the wing. The center tachometer is readable, and the timber blanking plug closes the former mounting bore.
- The S.6B's blue paint, silver surfaces and white race number 1 remain discernible with the authored materials. The instrument panel and interior ribs are visible from the eye point, with the horizon through the pane.
- The M.C.72's brass radiators, red airframe and silver propellers are visible together. The lowered pilot view shows the restored gauges and liner. A slight pane reflection at the outer corners remains visible while the horizon and nacelle are clear.
