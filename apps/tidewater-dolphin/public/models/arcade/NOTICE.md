# Notice: the three seaplane models

These files travel together: `m33.glb`, `s6b.glb`, `mc72.glb`, this notice, `CREDITS.md` and
`manifest.json`.

The alternate `m33-porco-rosso.glb` uses the same Macchi M.33 model and Emmanuel Baranger's
original red texture as its paint reference. The same source terms and attribution apply.

| Model | Author, as recorded in the model's own metadata | Origin |
| --- | --- | --- |
| Macchi M.33 (`m33.glb`) | Emmanuel Baranger (3D model and flight model) | A FlightGear aircraft, converted to glTF for the Flight Playground demo |
| Supermarine S.6B (`s6b.glb`) | Laurent Hayvel and Emmanuel Baranger (3D model), Pierre Geoffroy (flight model) | A FlightGear aircraft, converted to glTF for the Flight Playground demo |
| Macchi-Castoldi M.C.72 (`mc72.glb`) | Vespasiano and Emmanuel Baranger, with updates by Patrizio Mellis | A FlightGear aircraft, converted to glTF for the Flight Playground demo |

The airframes, source blade geometry and original animation tracks come from Flight Playground
(https://github.com/lekandigital/flight-playground, commit `ca43087`). The Tidewater refinish adds
revised liveries and surface materials, restored FlightGear cockpit parts, and optional blade sweeps.
`manifest.json` records both the original and revised checksums. The donor archive, original COPYING
files and exact source information are kept alongside the asset builder under `tools/assets/`.
Asset ownership and original terms remain with their respective rights holders.

The project's owner states that he holds licences for every aircraft in the project (recorded in
`CREDITS.md`, 2026-12-06). FlightGear aircraft are normally distributed under the GNU General
Public License, version 2 or later; where that licence applies to a model here, its text is at
https://www.gnu.org/licenses/old-licenses/gpl-2.0.html and this notice and the authors' names above
must stay with the model.

Only the visual models are used, with one thing from their instrument definitions: how far each
cockpit needle turns for a reading (`src/arcade/craft/seaplane/instruments.ts`). The game's flight
physics is its own (`src/arcade/craft/seaplane/FlightPhysics.ts`): no FlightGear flight-model file
is included.
