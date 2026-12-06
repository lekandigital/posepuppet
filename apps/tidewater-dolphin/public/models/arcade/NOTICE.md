# Notice: the three seaplane models

These files travel together: `m33.glb`, `s6b.glb`, `mc72.glb`, this notice, `CREDITS.md` and
`manifest.json`.

| Model | Author, as recorded in the model's own metadata | Origin |
| --- | --- | --- |
| Macchi M.33 (`m33.glb`) | Emmanuel Baranger (3D model and flight model) | A FlightGear aircraft, converted to glTF for the Flight Playground demo |
| Supermarine S.6B (`s6b.glb`) | Emmanuel Baranger (3D model and flight model), Pierre Geoffroy (flight model) | A FlightGear aircraft, converted to glTF for the Flight Playground demo |
| Macchi-Castoldi M.C.72 (`mc72.glb`) | No author is stated in the metadata that came with the file | A FlightGear aircraft, converted to glTF for the Flight Playground demo |

The models are used as they are in the Flight Playground demo
(https://github.com/lekandigital/flight-playground, commit `ca43087`): geometry, paint, propellers,
proportions and animation are unchanged, and the files are byte for byte that demo's
(`manifest.json` holds their checksums). Asset ownership and original terms remain with their
respective rights holders.

The project's owner states that he holds licences for every aircraft in the project (recorded in
`CREDITS.md`, 2026-12-06). FlightGear aircraft are normally distributed under the GNU General
Public License, version 2 or later; where that licence applies to a model here, its text is at
https://www.gnu.org/licenses/old-licenses/gpl-2.0.html and this notice and the authors' names above
must stay with the model.

Only the visual models are used. The game's flight physics is its own
(`src/arcade/craft/seaplane/FlightPhysics.ts`): no FlightGear flight-model file is included.
