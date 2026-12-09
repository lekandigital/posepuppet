# Seaplanes at the float

Three aircraft from the Flight Playground demo (https://github.com/lekandigital/flight-playground,
`dist/models`, commit `ca43087`): that demo's own versions (the entries `s6b`, `mc72` and `m33` of
`chatgptPlanes` in its `src/main.js`), not its separate Lab versions. Until 2026-12-08 the files
here were byte for byte the demo's. On 2026-12-08 they were **refinished in Blender by Codex on
the box** and the refinished files replaced them (branch `asset/schneider-seaplane-fidelity`,
integrated as `ad96786`, `811eda8`, `f253c8c`): the airframes, propeller blades and the `spin` and
`control_surfaces` animation are the demo's, unchanged; the liveries and surface materials were
redone, the FlightGear aircraft's own cockpit parts were restored, and propeller sweeps were
added. `manifest.json` records, for each file, its size and SHA-256, the SHA-256 of the demo's
original and of the cockpit donor, and the Blender master it was published from; what was changed
and why, with matched before-and-after pictures, is in `docs/arcade/seaplane-fidelity/README.md`;
the builder, the donor archive and the original COPYING files are in `tools/assets/`
(`schneider-*.py`, `schneider-cockpit-sources.zip` and `.md`).

| File | Aircraft | Source file in the demo | Triangles | Size | Model authors, as the aircraft's own files record them |
| --- | --- | --- | --- | --- | --- |
| `m33.glb` | Macchi M.33 (1925), MM49, race number 7 at Baltimore | `fg-macchi-m33-70f57d9d.glb` | 33,984 | 6.54 MB | Emmanuel Baranger (3D model and flight model), a FlightGear aircraft |
| `s6b.glb` | Supermarine S.6B (1931), S1595, race number 1 | `man-supermarine-s-6b-366f4f6d.glb` | 36,717 | 6.91 MB | Laurent Hayvel and Emmanuel Baranger (3D model), Pierre Geoffroy (flight model), a FlightGear aircraft |
| `mc72.glb` | Macchi-Castoldi M.C.72 (1934), MM181 | `man-macchi-castoldi-mc72-6fa2f786.glb` | 24,832 | 4.00 MB | Vespasiano and Emmanuel Baranger, with updates by Patrizio Mellis, a FlightGear aircraft |

(Before the refinish: 29,968, 16,330 and 12,356 triangles; 4.15, 4.06 and 2.04 MB. Two of the
files are now over the 5 MB the game's contract aims at for a model; the weight is their colour,
normal and roughness-metal textures.)

Metres, at true size. Reference used for scale: the published spans (9.74, 9.14 and 9.48 m); the
models span 9.98, 9.12 and 9.46 m (the airframes were not changed by the refinish).

## Licence

**The owner's statement.** Lekan, who owns this project, states that he holds licences for every
aircraft in it, these three included. He made that statement in the brief for this work
(2026-12-05), after the note that used to stand here asked for the licence to be confirmed before
a public build, and asked for it to be recorded here. It is recorded on 2026-12-06. Nothing in
this folder was licensed by anyone else on his behalf, and no further right is claimed here.

**The authors' notices** travel with the models: `NOTICE.md` in this folder is served beside the
three files in every build. It names the authors as the models' own metadata records them and says
where the models came from. If a model is ever replaced or re-exported, its notice goes with it.

For the record: FlightGear aircraft are normally distributed under the GNU GPL, version 2 or
later, and the demo these files come from says "Asset ownership and original terms remain with
their respective rights holders". The demo's `AIRCRAFT-NOTICE.md` lists four other aircraft, not
these three.

## What is done to them at run time

`src/arcade/craft/seaplane/EngineModel.js` recognises a refinished file by its tag
(`asset.extras.tidewaterFidelity`) and draws it with the materials it carries: base colour, normal
and roughness-metal maps, index of refraction, specular and clearcoat. (A file without the tag
still gets the corrections the demo makes to these models: its `repairMaterials`.) The files
themselves are not edited. In the game:

- the propellers turn on the file's own `spin` animation; when they are fast, the file's
  propeller sweeps are shown in place of the solid blades, and they cast no shadow;
- the control surfaces move ±16° (ailerons), ±12° (elevators) and ±10° (rudder), as in the demo;
- the cockpits' tachometers, airspeed needles, altimeters and the M.33's climb needle turn, by the
  travel the FlightGear aircraft's own instrument definitions give them (the tables are in
  `src/arcade/craft/seaplane/instruments.ts`, taken from the donor archive named above);
- the M.33 carries a closed volume under her cockpit so that the sea is not drawn inside her hull;
- the aircraft are drawn at their true size and sit in Tidewater's water, and a lap ghost is drawn
  from the same geometry in one translucent material (`EngineModel.ghost`).

## How they fly: historical figures and estimates

Every performance number the flight physics uses, per aircraft, marked as a historical figure (with
where it was published) or an estimate (with the reasoning). The same record is in
`src/arcade/craft/seaplane/figures.ts` (a test fails if the physics and the record differ) and in
`docs/arcade/04-seaplanes.md`. Sources were read on 2026-12-06.

<!-- figures:begin -->
### Macchi M.33 (1925)

| Figure | Value | What it is | Source | Notes |
|---|---|---|---|---|
| Take-off mass | 1255 kg | **Historical** (secondary) | TM712, ENM33 | Loaded weight in two independent tabulations (Weyl 1932: 940 empty + 315 load; Le Fana 1978: 975 empty, 1,255 gross). Not a weighing record. |
| Wing area | 15 m² | **Historical** (secondary) | TM712, ENM33, FL25 | Weyl and Le Fana both give 15 m². The only contemporary figure, on the drawing in Flight of 8 Oct 1925, is 175 sq ft (16.3 m²), possibly including the hull centre section. |
| Wingspan | 9.74 m | **Historical** (maker's figure) | FL25, TM712 | 31 ft 11 in (9.73 m) on the 1925 drawing; 9.73 or 9.74 m everywhere since. The model in the game spans 9.98 m (it is drawn a little wide); the physics uses the published span. |
| Engine power | 336 kW (450 hp) | **Historical** (secondary) | ENM33, TM712, CARLE, END12 | Curtiss D-12A, direct drive. Published values run from 400 hp (Weyl) through 450 hp (Le Fana) to a nominal 500 to 507 hp; the two second-hand engines "were unable to produce their full rated power" and no 1925 measurement exists. The middle published value is used. A standard D-12 gives 443 hp at 2,200 rpm. |
| Propeller efficiency at speed | 0.75 | *Estimate* |  | No figure published. A fixed-pitch two-blade propeller of 1925 on a direct-drive engine; Weyl assumes 0.7 for the 1927 S.5 and reports 0.78 for the geared S.6. |
| Propeller radius | 1.14 m | **Historical** (secondary) | CARLE | Two-blade tractor, diameter 7 ft 6 in (2.28 m). The model in the game draws a propeller of 0.87 m radius; the physics uses the published one. |
| Static thrust as a share of the ideal for the disc | 0.5 | *Estimate* |  | A fixed-pitch propeller pitched for top speed is partly stalled at rest. 0.5 of the actuator-disc ideal gives a thrust-to-weight of 0.42 at rest and a take-off in under half a minute; no take-off time or run is published for the M.33. |
| Zero-lift drag coefficient (on wing area) | 0.0372 | Derived from historical figures | CARLE | Fitted so that 450 hp at 0.75 efficiency gives the "nearly 199 mph (320 km/h)" she reached in trials in Italy. For comparison the S.5 measured 0.035 in a British tunnel (Weyl). |
| Oswald efficiency | 0.78 | *Estimate* |  | A cantilever shoulder wing of aspect ratio 6.3 with tip floats on struts. Induced drag is under 5 % of the total at speed, so this matters only in the climb and the turn. |
| Maximum lift coefficient | 1.4 | Derived from historical figures | ENM33, TM712 | Chosen so that she stalls at the published 110 km/h (Le Fana) at 1,255 kg; Weyl tabulates a landing speed of 120 km/h. A 16 % thick section supports it. |
| Greatest roll rate | 1.2 rad/s at 60 m/s | *Estimate* |  | Ailerons over two-thirds of the trailing edge of a 9.7 m wing. No figure published; pilots mistrusted the wing (flutter), so it is not made quick. |
| Swing on the take-off run (0 none, 1 violent) | 0.2 | *Estimate* |  | A single direct-drive propeller of 450 hp on a hull with tip floats: a mild swing. No account of her behaviour on the water was found. |
| Speed of greatest water resistance | 12.6 m/s (45 km/h) | *Estimate* |  | Nothing published for her hull. Taken as two fifths of her unstick speed, usual for a single-step flying-boat hull. |
| Greatest water resistance as a share of the weight on the hull | 0.2 | *Estimate* |  | By analogy with the measured float figures of the British racers (0.23 to 0.25), a little less for a long planing hull. |
| Water resistance when planing, as a share of the weight still on the hull | 0.12 | *Estimate* |  | Typical of a planing hull on its step. |
| Propeller revolutions at full power | 2200 rpm | **Historical** (secondary) | END12 | Direct drive: the standard D-12's 2,200 rpm. For the sound of the engine (prompt 06). |
| Level top speed the set is checked against | 320 km/h | **Historical** (secondary) | CARLE, ENM33 | About 320 km/h in Italian trials. The 350 km/h in most summaries is the design figure and was never demonstrated; she was third in the 1925 Trophy at 271.08 km/h (official timing), eased for her engine and her wing. |

### Supermarine S.6B (1931)

| Figure | Value | What it is | Source | Notes |
|---|---|---|---|---|
| Take-off mass, race trim | 2720 kg (5,995 lb) | **Historical** (maker's figure) | FL31, AC154, TM712 | Supermarine's own breakdown: 4,560 lb empty, 160 pilot, 1,125 fuel (135 gal), 150 oil. The 6,086 lb in later books has no breakdown. |
| Wing area | 13.5 m² (145 sq ft) | **Historical** (maker's figure) | FL31, AC154 |  |
| Wingspan | 9.14 m (30 ft) | **Historical** (maker's figure) | FL31, AC154 | The model in the game spans 9.12 m. |
| Engine power, race engine | 1752 kW (2,350 bhp) | **Historical** (measurement) | FL31 | Rolls-Royce R: 2,350 bhp for one hour on the bench on 12 Aug 1931 (rated 2,300 bhp at 3,200 rpm). Boothman eased it from lap 2 to lap 6 of the race to hold the water temperature. The sprint engine of the 407.5 mph record gave about 2,530 hp and is not modelled. |
| Propeller efficiency at speed | 0.78 | **Historical** (secondary) | TM712 | About 0.78 at top speed for the S.6 (Holroyd, reported by Weyl), who also gives about 0.08 at the hump. |
| Propeller radius | 1.39 m | **Historical** (maker's figure) | AC154, FL31 | Fairey two-blade fixed-pitch duralumin airscrew of 9 ft 1.5 in (2.78 m): the smallest that would get her off the water. The model in the game draws 1.38 m. |
| Static thrust as a share of the ideal for the disc | 0.38 | Derived from historical figures | TM712 | Gives 13.6 kN at rest. Weyl's efficiency of 0.08 at the hump (34 km/h) at 2,300 hp is 14.6 kN: the same within the accuracy of either. |
| Zero-lift drag coefficient (on wing area) | 0.0332 | Derived from historical figures | MS31, TM712 | Fitted so that 2,350 bhp at 0.78 efficiency gives 610 km/h. The S.5 measured about 0.035 in total in a British tunnel. |
| Oswald efficiency | 0.8 | *Estimate* |  | A wire-braced low wing of aspect ratio 6.2. Weyl gives induced drag as 2.7 % of the total at top speed for the S.5, so it matters only in the climb and the turn. |
| Maximum lift coefficient | 1.37 | **Historical** (measurement) | TM712 | Measured in flight on the S.5 (cine record of an alighting at 143 km/h, R&M 1300, reported by Weyl). Same designer, same family of thin symmetrical sections (RAF 27 on the S.6B). It puts her stall at 175 km/h at race weight; pilots touched the lighter S.6 at about 165 km/h. |
| Greatest roll rate | 1.05 rad/s at 110 m/s | *Estimate* |  | No figure published. Small mass-balanced ailerons on a stiff braced wing; "at 530 km/h the S.6 flies itself with hands and feet off". |
| Swing on the take-off run (0 none, 1 violent) | 0.65 | **Historical** (pilot's account) | AC154, TM712 | With a smaller airscrew "the machine swung violently to port, even with full starboard rudder"; with the 9 ft 1.5 in one the take-off was manageable. The starboard float carried more fuel to offset the torque; pilots started to the right of the wind with the stick right and back. The scale itself is this model's. |
| Speed of greatest water resistance | 9.4 m/s (34 km/h) | **Historical** (measurement) | TM712 | Tank data for the 1929 S.6 floats as tabulated by Weyl: 594 kg at 34 km/h. The S.6B's longer floats were not published. |
| Greatest water resistance as a share of the weight on the floats | 0.23 | Derived from historical figures | TM712, AC154 | The S.6 measured 594 kg at 2,380 kg (0.25). Supermarine say the 1931 floats gave "a reduction in hump resistance" without a number: 0.23 is used. |
| Water resistance when planing, as a share of the weight still on the floats | 0.13 | *Estimate* |  | Typical of twin floats on the step. It gives an alighting run of about twenty seconds; Weyl reports "18 to 20 seconds for the S.6B". |
| Propeller revolutions at full power | 1770 rpm | **Historical** (secondary) | TM712 | 3,200 engine rpm through a 0.553 gear (Weyl; his take-off torque figure agrees). Engine histories give 0.605 (1,936 rpm). Unresolved. |
| Level top speed the set is checked against | 610 km/h | **Historical** (measurement) | MS31 | 379.05 mph over three kilometres by Stainforth in S1596 with the race engine, 13 Sep 1931 (runs entered from a shallow dive, so a little above true level speed). Later books give a "normal" maximum of 390 mph. She won the Trophy that day at 340.08 mph (547.3 km/h). |

### Macchi-Castoldi M.C.72 (1934)

| Figure | Value | What it is | Source | Notes |
|---|---|---|---|---|
| Take-off mass | 2907 kg | **Historical** (secondary) | ENMC72, AMMC72, FL34 | Munson's gross weight; the Italian Air Force gives 2,908 kg. Flight in 1934 gives 6,670 lb (3,025 kg) "with pilot and full tanks": the lower figure is taken as a record run on part fuel. |
| Wing area | 15 m² | **Historical** (secondary) | ENMC72, AMMC72 | Munson. The Italian Air Force, which owns the survivor, gives 15.40 m². Unresolved. |
| Wingspan | 9.48 m | **Historical** (secondary) | AMMC72, ENMC72 | The model in the game spans 9.46 m. |
| Engine power for the record | 2237 kW (3,000 hp) | **Historical** (maker's figure) | TM944, FL34 | Fiat AS.6. Fiat's engineer Bona: the record engine was "capable of 3,000 horsepower at 3,300 revolutions per minute but not used to full capacity". The 3,100 hp of later summaries is a peak; 2,850 hp was the bench figure of the record-type engine. |
| Propeller efficiency at speed | 0.84 | *Estimate* |  | No figure published. Two coaxial propellers turning opposite ways leave a straight slipstream (Bona: thrust of the pair slightly above the sum of each alone), so a few points above the S.6's 0.78. |
| Propeller radius | 1.295 m | **Historical** (secondary) | OMP | The only diameter in print is 8.5 ft (2.59 m). The model in the game draws 1.38 m. |
| Static thrust as a share of the ideal for the disc | 0.38 | *Estimate* |  | As the S.6B (the same kind of propeller: fixed pitch, set for top speed). Nothing is published about her take-off. |
| Zero-lift drag coefficient (on wing area) | 0.0263 | Derived from historical figures | FAI4497 | Fitted so that 3,000 hp at 0.84 efficiency gives the 709.209 km/h of the record. |
| Oswald efficiency | 0.8 | *Estimate* |  | As the S.6B: a wire-braced low wing of aspect ratio 6.0. |
| Maximum lift coefficient | 1.35 | *Estimate* |  | Nothing published (no stalling or alighting speed either). A thin symmetrical section like the British racers', whose family measured 1.37. It puts her stall at 173 km/h; Italian high-speed pilots trained for landings at 200 to 250 km/h. |
| Greatest roll rate | 1.05 rad/s at 115 m/s | *Estimate* |  | As the S.6B. Agello ended the 1933 record flight with a knife-edge turn over the base; no rate is published. |
| Swing on the take-off run (0 none, 1 violent) | 0 | **Historical** (maker's figure) | TM944 | The reason for the two propellers: "the compensation for the reaction and gyroscopic couples". |
| Speed of greatest water resistance | 10 m/s (36 km/h) | *Estimate* |  | Nothing published for her floats. Taken from the British racers' floats (34 to 39 km/h). |
| Greatest water resistance as a share of the weight on the floats | 0.23 | *Estimate* |  | As the S.6B. With no torque to resist, her floats did not have to be oversized. |
| Water resistance when planing, as a share of the weight still on the floats | 0.13 | *Estimate* |  | As the S.6B: twin floats on the step. Nothing is published about her alighting run. |
| Propeller revolutions at full power | 1950 rpm | Derived from historical figures | OMP, TM944 | A 0.60 gear on 3,200 to 3,300 engine rpm; Bona's bearing between the two shafts turned at 3,900 rpm, which is 1,950 each way. |
| Level top speed the set is checked against | 709 km/h | **Historical** (measurement) | FAI4497, FL34 | 709.209 km/h, Francesco Agello, 23 Oct 1934: the mean of four runs over three kilometres (705.9, 710.4, 711.5, 709.0). Still the record for piston-engined seaplanes. |

### Shared by the three (all estimates)

| Figure | Value | Reasoning |
|---|---|---|
| Drag of a propeller windmilling with the throttle closed, as a share of the dynamic pressure on its disc | 0.08  | Blade area of a two-blader broadside. It makes a closed throttle a real brake, as pilots describe ("the deceleration is very rapid"). |
| Thrust at idle, as a share of full throttle | 0.008  | Less than the floats' resistance at rest, so that she stops on the water with the throttle closed. |
| Angle of attack that full stick adds on the water | 9.5 ° | With it she unsticks at about 1.15 times her stalling speed: 201 km/h for the S.6B. Weyl: take-off and landing speeds of the racers are "in the neighbourhood of 200 km/h". |
| Starter, from the first throttle to the engine running | 2.2 s | A convenience: these engines were started by hand crank or compressed air over minutes. |
| Lag of the power behind the lever, opening / closing | 1.1 s (0.7 closing) | A large supercharged engine picking up. |
| A firm arrival: sink over 2.6 m/s, bank over 12°, nose under −1.5°, or over 1.7 times the stalling speed. A mishap: 6 m/s, 35°, −6°, or 2.4 times | 2.6 m/s | No shock absorbers on floats ("the floats are subjected to enormous stresses"). A wing low at touchdown put S1596 over on 16 Sep 1931. |
| The aid lets her onto the water below this multiple of the stalling speed | 1.5  | Orlebar approached at 240 km/h in the S.6 and touched at about 165: 1.45 down to 1.0 of her stall. |

### What the model then does, beside what is in print

| | The model | In print | Source |
|---|---|---|---|
| S.6B take-off | 26 to 27 s and about 700 m, off at 204 to 218 km/h | Quickest in the 1931 race 17 s; the record flight 43 s; the S.6 of 1929 about 60 s and "almost a mile". Speeds "in the neighbourhood of 200 km/h" | TM712, FL31 |
| S.6B closing the throttle at 60 to 70 m and full speed | about 4.7 km to rest | Orlebar, of the S.6: "from full throttle at 60 m it takes about 5 km to pull up" | TM712 |
| S.6B turn at the expert level of the aid | 72° of bank, about 3.2 g | Orlebar: the best turns about 730 m radius at 560 km/h, which is 3.5 g and 73°. Doctrine: under 5 g | TM712 |
| S.6B alighting | touches at 1.15 to 1.25 times the stall (200 to 220 km/h at race weight) | S.6 (lighter): approach 240 km/h, touch about 165 km/h. Weyl tabulates about 200 km/h for the S.6B | TM712 |
| M.33 stall and landing | stalls at 111 km/h | Stall 110 km/h (Le Fana); landing speed 120 km/h (Weyl) | ENM33, TM712 |
| M.33 climb at full power | about 20 m/s | Weyl computes (did not measure) 20.0 m/s | TM712 |
| M.C.72 | take-off 23 to 24 s; stall 173 km/h | Nothing in print about her take-off, alighting or stall |  |

### Sources

- **TM712**: NACA Technical Memorandum 712, A. R. Weyl, "The Schneider Trophy Contest" (1932, NACA 1933), text and Tables I to III. https://ntrs.nasa.gov/citations/19930094705
- **AC154**: NACA Aircraft Circular 154, "The Supermarine S.6.B. Racing Seaplane" (Dec 1931), reprinting Aircraft Engineering (the Supermarine design staff) and The Aeroplane. https://ntrs.nasa.gov/citations/19930090264
- **TM944**: NACA Technical Memorandum 944, C. F. Bona (Fiat), "Italian High-Speed Airplane Engines" (1935, NACA 1940). https://ntrs.nasa.gov/citations/19930094473
- **FL25**: Flight, 8 Oct 1925 p. 654 (general arrangement drawing of the M.33), 29 Oct p. 703, 5 Nov pp. 726-731, 12 Nov p. 747. https://web.archive.org/web/2016/https://www.flightglobal.com/FlightPDFArchive/1925/1925%20-%200654.PDF
- **FL31**: Flight, 2 Oct 1931 pp. 980-982 ("The Supermarine S.6B Monoplane: main particulars published for the first time") and pp. 989-995 (the Rolls-Royce "R"). https://web.archive.org/web/2016/https://www.flightglobal.com/FlightPDFArchive/1931/1931%20-%201051.PDF
- **FL31LAPS**: Flight, 18 Sep 1931, table of Flt Lt Boothman's lap speeds; 25 Sep 1931, the three-kilometre record. https://web.archive.org/web/2016/https://www.flightglobal.com/FlightPDFArchive/1931/1931%20-%200995.PDF
- **FL34**: Flight, 1 Nov 1934 p. 1152, "The Speed Record Raised". https://web.archive.org/web/2016/https://www.flightglobal.com/FlightPDFArchive/1934/1934%20-%201150.PDF
- **FAI4497**: FAI record file 4497 (Agello, 23 Oct 1934). https://fai.org/node/150402
- **MS31**: Motor Sport, Oct 1931, "The Last Schneider" (with Boothman's own report). https://www.motorsportmagazine.com/archive/article/october-1931/42/the-last-schneider/
- **AMMC72**: Aeronautica Militare (Italian Air Force), "Macchi Castoldi MC-72", technical data. https://www.aeronautica.difesa.it/2022/12/22/macchi-mc72/
- **ENM33**: English Wikipedia, "Macchi M.33", figures cited to Lefebvre and Foxworth, Le Fana de l'Aviation no. 101 (1978). https://en.wikipedia.org/wiki/Macchi_M.33
- **CARLE**: 1000aircraftphotos.com no. 11354, remarks by J. Visschedijk after D. N. James, "Schneider Trophy Aircraft 1913-1931" (not opened). https://1000aircraftphotos.com/Contributions/CarleWillard/11354.htm
- **END12**: English Wikipedia, "Curtiss D-12", figures cited to Lumsden (2003). https://en.wikipedia.org/wiki/Curtiss_D-12
- **ENS6B**: English Wikipedia, "Supermarine S.6B", figures cited to Andrews and Morgan, "Supermarine Aircraft since 1914". https://en.wikipedia.org/wiki/Supermarine_S.6B
- **ENMC72**: English Wikipedia, "Macchi M.C.72", figures cited to Munson (1971). https://en.wikipedia.org/wiki/Macchi_M.C.72
- **OMP**: Old Machine Press, "FIAT AS.6 Aircraft Engine (for the MC.72)". https://oldmachinepress.com/2012/10/14/fiat-as-6-aircraft-engine-for-the-mc-72/
<!-- figures:end -->
