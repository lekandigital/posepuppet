# Schneider racing seaplane cockpit sources

`schneider-cockpit-sources.zip` contains the cockpit AC3D geometry, subassembly XML and original PNG artwork from the FlightGear aircraft downloads below. It also contains their original GPL version 2 COPYING files and exterior tangent-space normal textures. Archive entries retain upstream filenames and bytes. Emmanuel Baranger is credited as the 3D author in the three aircraft set files. The S.6B set also credits Pierre Geoffroy for its flight model.

| Aircraft | FlightGear archive | SHA-256 of full upstream archive |
| --- | --- | --- |
| Macchi M.33 | [Macchi-M33.zip](https://mirrors.ibiblio.org/flightgear/ftp/Aircraft-trunk/Macchi-M33.zip) | `e0532cf76edbf3f831050736c2bd52f3015974131a1ad53f3e5c96a38e55d00c` |
| Macchi-Castoldi M.C.72 | [Macchi-Castoldi-MC72.zip](https://mirrors.ibiblio.org/flightgear/ftp/Aircraft-trunk/Macchi-Castoldi-MC72.zip) | `a14ce0970d7c1c9657ebd7b8b505a884e484d56ba2988e24f257416bd2d1363f` |
| Supermarine S.6B | [Supermarine-S.6B.zip](https://mirrors.ibiblio.org/flightgear/ftp/Aircraft-trunk/Supermarine-S.6B.zip) | `4b18bd430085fe5785568c1c216c4c4674859d6895269eba4c8599aad19d7b2a` |

The cockpit importer uses the original exterior GLB's `i1_interior` node. AC3D geometry already uses the GLB orientation. XML coordinates in FlightGear's aft/right/up basis map to `(x, z, -y)` in glTF. Panel origins and the M.33 panel's pitch come directly from the nested source XML files.

| Aircraft | Panel position in glTF metres | Imported detail |
| --- | --- | --- |
| M.33 | `(-0.202, -0.418, 0)` with 25° about the glTF +Z axis | Wood panel, nine period-style instruments, internal wood and frame, original seat, separate control stick and two pedals |
| M.C.72 | `(0.296, 0.703, 0)` | Panel, twin tachometers and eight additional instruments, armature, interior surround and separate pedals |
| S.6B | `(-0.117, 0.540, 0)` | Panel, instruments and magnetos, metal cockpit bracing and floor, seat and throttle lever |

The M.33 tachometer fills the donor artificial horizon's center mount. A wood plug fills the old tachometer opening. The Smithsonian dates the first production artificial horizon to 1929. The other panel placements follow the source reconstruction. The Macchis’ timber texture regions retain their grain with a warmer, darker varnish finish under inspection lighting. The M.C.72 is the only aircraft in this set for which a photograph of the actual instrument layout was available. [Smithsonian artificial horizon](https://airandspace.si.edu/collection-objects/artificial-horizon-sperry-possible-doolittle-guggenheim-artifact/nasm_A19711850000) · [M.C.72 instrument panel photograph](https://www.ilpostalista.it/coll-2/salari55/00.pdf#page=10)

Cockpit controls and instrument needles are retained as named geometric pieces in their rest poses. The original FlightGear throttle, stick, pedals and gauges obtain animation from simulator property bindings in the bundled XML. The exterior assembly provides the interior and exterior views of the same windscreen. Duplicate interior glass, matching duplicate moving trim, glass over the dial faces and the pilot avatars are omitted. The exported aircraft keep their existing gameplay control contract.
