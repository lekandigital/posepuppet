# Seaplanes at the float

Three aircraft, taken unchanged from the Flight Playground demo
(https://github.com/lekandigital/flight-playground, `dist/models`). They are that demo's own
versions (the entries `s6b`, `mc72` and `m33` of `chatgptPlanes` in its `src/main.js`), not its
separate Lab versions. `manifest.json` here records the source file, size and SHA-256 of each;
`tools/assets/seaplanes.mjs` copies them and checks nothing else is taken.

| File | Aircraft | Source file in the demo | Model author, as recorded in the model's own metadata |
| --- | --- | --- | --- |
| `m33.glb` | Macchi M.33 (1925) | `fg-macchi-m33-70f57d9d.glb` | Emmanuel Baranger (3D / flight model), a FlightGear aircraft |
| `s6b.glb` | Supermarine S.6B (1931) | `man-supermarine-s-6b-366f4f6d.glb` | Emmanuel Baranger (3D / flight model), Pierre Geoffroy (flight model), a FlightGear aircraft |
| `mc72.glb` | Macchi-Castoldi M.C.72 (1934) | `man-macchi-castoldi-mc72-6fa2f786.glb` | A FlightGear aircraft; no author is stated in the metadata that came with the file |

## Licence

FlightGear aircraft are normally distributed under the GNU GPL, version 2 or later. The demo's
`AIRCRAFT-NOTICE.md` does not list these three aircraft individually; it says "Asset ownership and
original terms remain with their respective rights holders" (README) and that "the owner has
confirmed that licensing for the supplied aircraft and comparison models is sorted". Nothing more
is claimed here. **Confirm the licence of these three files before any public release of this
build**, and ship the GPL text and the authors' notices with them if it is the GPL.

## What is done to them at run time

Exactly what the demo does (`prepareSeaplane` in its `src/aircraft-rigs.js`, `repairMaterials` in
its `src/rig-tools.js`), reproduced in `src/arcade/world/Seaplane.js` and `EngineModel.js`: the
propeller blur and disc meshes are not drawn, the propellers turn on the file's own `spin`
animation, the control surfaces move ±16° (ailerons), ±12° (elevators) and ±10° (rudder), and the
materials get the demo's corrections. The files themselves are not edited. Two things differ from
the demo: the aircraft are drawn at their true size (the demo scales every aircraft to a 12-unit
span), and they sit in Tidewater's water.
