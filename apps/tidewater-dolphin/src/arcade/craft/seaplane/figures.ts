// The record of figures — every performance number the flight physics uses for each aircraft,
// marked as a HISTORICAL figure (with where it was published) or an ESTIMATE (with the reasoning).
// Data only. docs/arcade/04-seaplanes.md and public/models/arcade/CREDITS.md print it;
// test/arcade/seaplane/figures.ts checks that the physics uses exactly these values.
//
//   H   historical: a published dimension, weight, power, speed or pilot's account. `how` says what
//       kind of publication: a measurement (timed, weighed, bench-run), a maker's figure, a
//       contemporary report, or a later (secondary) tabulation
//   D   derived here from H figures by ordinary performance relations
//   E   an engineering estimate: nothing was found in print
//
// The sources were read on 2026-12-06 (by a research helper, Claude Fable 5.2; its full notes, with
// every disagreement between sources, are in the run record: schneider-figures.md). "Not opened"
// sources are named only where a source that was read quotes them.

export type Kind = 'H' | 'D' | 'E';

export interface Figure {
  /** the Airframe field this is (FlightPhysics.ts), or a name of its own for a figure the model produces */
  key: string;
  what: string;
  value: number;
  unit: string;
  kind: Kind;
  /** for H: what kind of publication. For D and E: empty */
  how?: 'measurement' | "maker's figure" | 'contemporary report' | 'secondary' | "pilot's account";
  /** source keys (SOURCES) */
  src?: string[];
  /** the reasoning (E, D), or what the sources disagree about (H) */
  note: string;
}

export const SOURCES: Record<string, { title: string; url: string }> = {
  TM712: { title: 'NACA Technical Memorandum 712, A. R. Weyl, "The Schneider Trophy Contest" (1932, NACA 1933), text and Tables I to III', url: 'https://ntrs.nasa.gov/citations/19930094705' },
  AC154: { title: 'NACA Aircraft Circular 154, "The Supermarine S.6.B. Racing Seaplane" (Dec 1931), reprinting Aircraft Engineering (the Supermarine design staff) and The Aeroplane', url: 'https://ntrs.nasa.gov/citations/19930090264' },
  TM944: { title: 'NACA Technical Memorandum 944, C. F. Bona (Fiat), "Italian High-Speed Airplane Engines" (1935, NACA 1940)', url: 'https://ntrs.nasa.gov/citations/19930094473' },
  FL25: { title: 'Flight, 8 Oct 1925 p. 654 (general arrangement drawing of the M.33), 29 Oct p. 703, 5 Nov pp. 726-731, 12 Nov p. 747', url: 'https://web.archive.org/web/2016/https://www.flightglobal.com/FlightPDFArchive/1925/1925%20-%200654.PDF' },
  FL31: { title: 'Flight, 2 Oct 1931 pp. 980-982 ("The Supermarine S.6B Monoplane: main particulars published for the first time") and pp. 989-995 (the Rolls-Royce "R")', url: 'https://web.archive.org/web/2016/https://www.flightglobal.com/FlightPDFArchive/1931/1931%20-%201051.PDF' },
  FL31LAPS: { title: 'Flight, 18 Sep 1931, table of Flt Lt Boothman\'s lap speeds; 25 Sep 1931, the three-kilometre record', url: 'https://web.archive.org/web/2016/https://www.flightglobal.com/FlightPDFArchive/1931/1931%20-%200995.PDF' },
  FL34: { title: 'Flight, 1 Nov 1934 p. 1152, "The Speed Record Raised"', url: 'https://web.archive.org/web/2016/https://www.flightglobal.com/FlightPDFArchive/1934/1934%20-%201150.PDF' },
  FAI4497: { title: 'FAI record file 4497 (Agello, 23 Oct 1934)', url: 'https://fai.org/node/150402' },
  MS31: { title: 'Motor Sport, Oct 1931, "The Last Schneider" (with Boothman\'s own report)', url: 'https://www.motorsportmagazine.com/archive/article/october-1931/42/the-last-schneider/' },
  AMMC72: { title: 'Aeronautica Militare (Italian Air Force), "Macchi Castoldi MC-72", technical data', url: 'https://www.aeronautica.difesa.it/2022/12/22/macchi-mc72/' },
  ENM33: { title: 'English Wikipedia, "Macchi M.33", figures cited to Lefebvre and Foxworth, Le Fana de l\'Aviation no. 101 (1978)', url: 'https://en.wikipedia.org/wiki/Macchi_M.33' },
  CARLE: { title: '1000aircraftphotos.com no. 11354, remarks by J. Visschedijk after D. N. James, "Schneider Trophy Aircraft 1913-1931" (not opened)', url: 'https://1000aircraftphotos.com/Contributions/CarleWillard/11354.htm' },
  END12: { title: 'English Wikipedia, "Curtiss D-12", figures cited to Lumsden (2003)', url: 'https://en.wikipedia.org/wiki/Curtiss_D-12' },
  ENS6B: { title: 'English Wikipedia, "Supermarine S.6B", figures cited to Andrews and Morgan, "Supermarine Aircraft since 1914"', url: 'https://en.wikipedia.org/wiki/Supermarine_S.6B' },
  ENMC72: { title: 'English Wikipedia, "Macchi M.C.72", figures cited to Munson (1971)', url: 'https://en.wikipedia.org/wiki/Macchi_M.C.72' },
  OMP: { title: 'Old Machine Press, "FIAT AS.6 Aircraft Engine (for the MC.72)"', url: 'https://oldmachinepress.com/2012/10/14/fiat-as-6-aircraft-engine-for-the-mc-72/' },
};

const HPW = 745.7;

export const FIGURES: Record<string, Figure[]> = {
  m33: [
    { key: 'massKg', what: 'Take-off mass', value: 1255, unit: 'kg', kind: 'H', how: 'secondary', src: ['TM712', 'ENM33'], note: 'Loaded weight in two independent tabulations (Weyl 1932: 940 empty + 315 load; Le Fana 1978: 975 empty, 1,255 gross). Not a weighing record.' },
    { key: 'wingArea', what: 'Wing area', value: 15, unit: 'm²', kind: 'H', how: 'secondary', src: ['TM712', 'ENM33', 'FL25'], note: 'Weyl and Le Fana both give 15 m². The only contemporary figure, on the drawing in Flight of 8 Oct 1925, is 175 sq ft (16.3 m²), possibly including the hull centre section.' },
    { key: 'span', what: 'Wingspan', value: 9.74, unit: 'm', kind: 'H', how: "maker's figure", src: ['FL25', 'TM712'], note: '31 ft 11 in (9.73 m) on the 1925 drawing; 9.73 or 9.74 m everywhere since. The model in the game spans 9.98 m (it is drawn a little wide); the physics uses the published span.' },
    { key: 'powerW', what: 'Engine power', value: 450 * HPW, unit: 'W (450 hp)', kind: 'H', how: 'secondary', src: ['ENM33', 'TM712', 'CARLE', 'END12'], note: 'Curtiss D-12A, direct drive. Published values run from 400 hp (Weyl) through 450 hp (Le Fana) to a nominal 500 to 507 hp; the two second-hand engines "were unable to produce their full rated power" and no 1925 measurement exists. The middle published value is used. A standard D-12 gives 443 hp at 2,200 rpm.' },
    { key: 'propEff', what: 'Propeller efficiency at speed', value: 0.75, unit: '', kind: 'E', note: 'No figure published. A fixed-pitch two-blade propeller of 1925 on a direct-drive engine; Weyl assumes 0.7 for the 1927 S.5 and reports 0.78 for the geared S.6.' },
    { key: 'propRadius', what: 'Propeller radius', value: 1.14, unit: 'm', kind: 'H', how: 'secondary', src: ['CARLE'], note: 'Two-blade tractor, diameter 7 ft 6 in (2.28 m). The model in the game draws a propeller of 0.87 m radius; the physics uses the published one.' },
    { key: 'staticFactor', what: 'Static thrust as a share of the ideal for the disc', value: 0.5, unit: '', kind: 'E', note: 'A fixed-pitch propeller pitched for top speed is partly stalled at rest. 0.5 of the actuator-disc ideal gives a thrust-to-weight of 0.42 at rest and a take-off in under half a minute; no take-off time or run is published for the M.33.' },
    { key: 'cd0', what: 'Zero-lift drag coefficient (on wing area)', value: 0.0372, unit: '', kind: 'D', src: ['CARLE'], note: 'Fitted so that 450 hp at 0.75 efficiency gives the "nearly 199 mph (320 km/h)" she reached in trials in Italy. For comparison the S.5 measured 0.035 in a British tunnel (Weyl).' },
    { key: 'oswald', what: 'Oswald efficiency', value: 0.78, unit: '', kind: 'E', note: 'A cantilever shoulder wing of aspect ratio 6.3 with tip floats on struts. Induced drag is under 5 % of the total at speed, so this matters only in the climb and the turn.' },
    { key: 'clMax', what: 'Maximum lift coefficient', value: 1.4, unit: '', kind: 'D', src: ['ENM33', 'TM712'], note: 'Chosen so that she stalls at the published 110 km/h (Le Fana) at 1,255 kg; Weyl tabulates a landing speed of 120 km/h. A 16 % thick section supports it.' },
    { key: 'rollRate', what: 'Greatest roll rate', value: 1.2, unit: 'rad/s at 60 m/s', kind: 'E', note: 'Ailerons over two-thirds of the trailing edge of a 9.7 m wing. No figure published; pilots mistrusted the wing (flutter), so it is not made quick.' },
    { key: 'torque', what: 'Swing on the take-off run (0 none, 1 violent)', value: 0.2, unit: '', kind: 'E', note: 'A single direct-drive propeller of 450 hp on a hull with tip floats: a mild swing. No account of her behaviour on the water was found.' },
    { key: 'humpV', what: 'Speed of greatest water resistance', value: 12.6, unit: 'm/s (45 km/h)', kind: 'E', note: 'Nothing published for her hull. Taken as two fifths of her unstick speed, usual for a single-step flying-boat hull.' },
    { key: 'humpRatio', what: 'Greatest water resistance as a share of the weight on the hull', value: 0.2, unit: '', kind: 'E', note: 'By analogy with the measured float figures of the British racers (0.23 to 0.25), a little less for a long planing hull.' },
    { key: 'planeRatio', what: 'Water resistance when planing, as a share of the weight still on the hull', value: 0.12, unit: '', kind: 'E', note: 'Typical of a planing hull on its step.' },
    { key: 'propRpm', what: 'Propeller revolutions at full power', value: 2200, unit: 'rpm', kind: 'H', how: 'secondary', src: ['END12'], note: 'Direct drive: the standard D-12\'s 2,200 rpm. For the sound of the engine (prompt 06).' },
    { key: 'record.topKmh', what: 'Level top speed the set is checked against', value: 320, unit: 'km/h', kind: 'H', how: 'secondary', src: ['CARLE', 'ENM33'], note: 'About 320 km/h in Italian trials. The 350 km/h in most summaries is the design figure and was never demonstrated; she was third in the 1925 Trophy at 271.08 km/h (official timing), eased for her engine and her wing.' },
  ],
  s6b: [
    { key: 'massKg', what: 'Take-off mass, race trim', value: 2720, unit: 'kg (5,995 lb)', kind: 'H', how: "maker's figure", src: ['FL31', 'AC154', 'TM712'], note: 'Supermarine\'s own breakdown: 4,560 lb empty, 160 pilot, 1,125 fuel (135 gal), 150 oil. The 6,086 lb in later books has no breakdown.' },
    { key: 'wingArea', what: 'Wing area', value: 13.5, unit: 'm² (145 sq ft)', kind: 'H', how: "maker's figure", src: ['FL31', 'AC154'], note: '' },
    { key: 'span', what: 'Wingspan', value: 9.14, unit: 'm (30 ft)', kind: 'H', how: "maker's figure", src: ['FL31', 'AC154'], note: 'The model in the game spans 9.12 m.' },
    { key: 'powerW', what: 'Engine power, race engine', value: 2350 * HPW, unit: 'W (2,350 bhp)', kind: 'H', how: 'measurement', src: ['FL31'], note: 'Rolls-Royce R: 2,350 bhp for one hour on the bench on 12 Aug 1931 (rated 2,300 bhp at 3,200 rpm). Boothman eased it from lap 2 to lap 6 of the race to hold the water temperature. The sprint engine of the 407.5 mph record gave about 2,530 hp and is not modelled.' },
    { key: 'propEff', what: 'Propeller efficiency at speed', value: 0.78, unit: '', kind: 'H', how: 'secondary', src: ['TM712'], note: 'About 0.78 at top speed for the S.6 (Holroyd, reported by Weyl), who also gives about 0.08 at the hump.' },
    { key: 'propRadius', what: 'Propeller radius', value: 1.39, unit: 'm', kind: 'H', how: "maker's figure", src: ['AC154', 'FL31'], note: 'Fairey two-blade fixed-pitch duralumin airscrew of 9 ft 1.5 in (2.78 m): the smallest that would get her off the water. The model in the game draws 1.38 m.' },
    { key: 'staticFactor', what: 'Static thrust as a share of the ideal for the disc', value: 0.38, unit: '', kind: 'D', src: ['TM712'], note: 'Gives 13.6 kN at rest. Weyl\'s efficiency of 0.08 at the hump (34 km/h) at 2,300 hp is 14.6 kN: the same within the accuracy of either.' },
    { key: 'cd0', what: 'Zero-lift drag coefficient (on wing area)', value: 0.0332, unit: '', kind: 'D', src: ['MS31', 'TM712'], note: 'Fitted so that 2,350 bhp at 0.78 efficiency gives 610 km/h. The S.5 measured about 0.035 in total in a British tunnel.' },
    { key: 'oswald', what: 'Oswald efficiency', value: 0.8, unit: '', kind: 'E', note: 'A wire-braced low wing of aspect ratio 6.2. Weyl gives induced drag as 2.7 % of the total at top speed for the S.5, so it matters only in the climb and the turn.' },
    { key: 'clMax', what: 'Maximum lift coefficient', value: 1.37, unit: '', kind: 'H', how: 'measurement', src: ['TM712'], note: 'Measured in flight on the S.5 (cine record of an alighting at 143 km/h, R&M 1300, reported by Weyl). Same designer, same family of thin symmetrical sections (RAF 27 on the S.6B). It puts her stall at 175 km/h at race weight; pilots touched the lighter S.6 at about 165 km/h.' },
    { key: 'rollRate', what: 'Greatest roll rate', value: 1.05, unit: 'rad/s at 110 m/s', kind: 'E', note: 'No figure published. Small mass-balanced ailerons on a stiff braced wing; "at 530 km/h the S.6 flies itself with hands and feet off".' },
    { key: 'torque', what: 'Swing on the take-off run (0 none, 1 violent)', value: 0.65, unit: '', kind: 'H', how: "pilot's account", src: ['AC154', 'TM712'], note: 'With a smaller airscrew "the machine swung violently to port, even with full starboard rudder"; with the 9 ft 1.5 in one the take-off was manageable. The starboard float carried more fuel to offset the torque; pilots started to the right of the wind with the stick right and back. The scale itself is this model\'s.' },
    { key: 'humpV', what: 'Speed of greatest water resistance', value: 9.4, unit: 'm/s (34 km/h)', kind: 'H', how: 'measurement', src: ['TM712'], note: 'Tank data for the 1929 S.6 floats as tabulated by Weyl: 594 kg at 34 km/h. The S.6B\'s longer floats were not published.' },
    { key: 'humpRatio', what: 'Greatest water resistance as a share of the weight on the floats', value: 0.23, unit: '', kind: 'D', src: ['TM712', 'AC154'], note: 'The S.6 measured 594 kg at 2,380 kg (0.25). Supermarine say the 1931 floats gave "a reduction in hump resistance" without a number: 0.23 is used.' },
    { key: 'planeRatio', what: 'Water resistance when planing, as a share of the weight still on the floats', value: 0.13, unit: '', kind: 'E', note: 'Typical of twin floats on the step. It gives an alighting run of about twenty seconds; Weyl reports "18 to 20 seconds for the S.6B".' },
    { key: 'propRpm', what: 'Propeller revolutions at full power', value: 1770, unit: 'rpm', kind: 'H', how: 'secondary', src: ['TM712'], note: '3,200 engine rpm through a 0.553 gear (Weyl; his take-off torque figure agrees). Engine histories give 0.605 (1,936 rpm). Unresolved.' },
    { key: 'record.topKmh', what: 'Level top speed the set is checked against', value: 610, unit: 'km/h', kind: 'H', how: 'measurement', src: ['MS31'], note: '379.05 mph over three kilometres by Stainforth in S1596 with the race engine, 13 Sep 1931 (runs entered from a shallow dive, so a little above true level speed). Later books give a "normal" maximum of 390 mph. She won the Trophy that day at 340.08 mph (547.3 km/h).' },
  ],
  mc72: [
    { key: 'massKg', what: 'Take-off mass', value: 2907, unit: 'kg', kind: 'H', how: 'secondary', src: ['ENMC72', 'AMMC72', 'FL34'], note: 'Munson\'s gross weight; the Italian Air Force gives 2,908 kg. Flight in 1934 gives 6,670 lb (3,025 kg) "with pilot and full tanks": the lower figure is taken as a record run on part fuel.' },
    { key: 'wingArea', what: 'Wing area', value: 15, unit: 'm²', kind: 'H', how: 'secondary', src: ['ENMC72', 'AMMC72'], note: 'Munson. The Italian Air Force, which owns the survivor, gives 15.40 m². Unresolved.' },
    { key: 'span', what: 'Wingspan', value: 9.48, unit: 'm', kind: 'H', how: 'secondary', src: ['AMMC72', 'ENMC72'], note: 'The model in the game spans 9.46 m.' },
    { key: 'powerW', what: 'Engine power for the record', value: 3000 * HPW, unit: 'W (3,000 hp)', kind: 'H', how: "maker's figure", src: ['TM944', 'FL34'], note: 'Fiat AS.6. Fiat\'s engineer Bona: the record engine was "capable of 3,000 horsepower at 3,300 revolutions per minute but not used to full capacity". The 3,100 hp of later summaries is a peak; 2,850 hp was the bench figure of the record-type engine.' },
    { key: 'propEff', what: 'Propeller efficiency at speed', value: 0.84, unit: '', kind: 'E', note: 'No figure published. Two coaxial propellers turning opposite ways leave a straight slipstream (Bona: thrust of the pair slightly above the sum of each alone), so a few points above the S.6\'s 0.78.' },
    { key: 'propRadius', what: 'Propeller radius', value: 1.295, unit: 'm', kind: 'H', how: 'secondary', src: ['OMP'], note: 'The only diameter in print is 8.5 ft (2.59 m). The model in the game draws 1.38 m.' },
    { key: 'staticFactor', what: 'Static thrust as a share of the ideal for the disc', value: 0.38, unit: '', kind: 'E', note: 'As the S.6B (the same kind of propeller: fixed pitch, set for top speed). Nothing is published about her take-off.' },
    { key: 'cd0', what: 'Zero-lift drag coefficient (on wing area)', value: 0.0263, unit: '', kind: 'D', src: ['FAI4497'], note: 'Fitted so that 3,000 hp at 0.84 efficiency gives the 709.209 km/h of the record.' },
    { key: 'oswald', what: 'Oswald efficiency', value: 0.8, unit: '', kind: 'E', note: 'As the S.6B: a wire-braced low wing of aspect ratio 6.0.' },
    { key: 'clMax', what: 'Maximum lift coefficient', value: 1.35, unit: '', kind: 'E', note: 'Nothing published (no stalling or alighting speed either). A thin symmetrical section like the British racers\', whose family measured 1.37. It puts her stall at 173 km/h; Italian high-speed pilots trained for landings at 200 to 250 km/h.' },
    { key: 'rollRate', what: 'Greatest roll rate', value: 1.05, unit: 'rad/s at 115 m/s', kind: 'E', note: 'As the S.6B. Agello ended the 1933 record flight with a knife-edge turn over the base; no rate is published.' },
    { key: 'torque', what: 'Swing on the take-off run (0 none, 1 violent)', value: 0, unit: '', kind: 'H', how: "maker's figure", src: ['TM944'], note: 'The reason for the two propellers: "the compensation for the reaction and gyroscopic couples".' },
    { key: 'humpV', what: 'Speed of greatest water resistance', value: 10, unit: 'm/s (36 km/h)', kind: 'E', note: 'Nothing published for her floats. Taken from the British racers\' floats (34 to 39 km/h).' },
    { key: 'humpRatio', what: 'Greatest water resistance as a share of the weight on the floats', value: 0.23, unit: '', kind: 'E', note: 'As the S.6B. With no torque to resist, her floats did not have to be oversized.' },
    { key: 'planeRatio', what: 'Water resistance when planing, as a share of the weight still on the floats', value: 0.13, unit: '', kind: 'E', note: 'As the S.6B: twin floats on the step. Nothing is published about her alighting run.' },
    { key: 'propRpm', what: 'Propeller revolutions at full power', value: 1950, unit: 'rpm', kind: 'D', src: ['OMP', 'TM944'], note: 'A 0.60 gear on 3,200 to 3,300 engine rpm; Bona\'s bearing between the two shafts turned at 3,900 rpm, which is 1,950 each way.' },
    { key: 'record.topKmh', what: 'Level top speed the set is checked against', value: 709, unit: 'km/h', kind: 'H', how: 'measurement', src: ['FAI4497', 'FL34'], note: '709.209 km/h, Francesco Agello, 23 Oct 1934: the mean of four runs over three kilometres (705.9, 710.4, 711.5, 709.0). Still the record for piston-engined seaplanes.' },
  ],
};

/** Numbers the model shares between the three aircraft, each an estimate, with its reasoning. */
export const SHARED: Figure[] = [
  { key: 'WINDMILL', what: 'Drag of a propeller windmilling with the throttle closed, as a share of the dynamic pressure on its disc', value: 0.08, unit: '', kind: 'E', note: 'Blade area of a two-blader broadside. It makes a closed throttle a real brake, as pilots describe ("the deceleration is very rapid").' },
  { key: 'IDLE', what: 'Thrust at idle, as a share of full throttle', value: 0.008, unit: '', kind: 'E', note: 'Less than the floats\' resistance at rest, so that she stops on the water with the throttle closed.' },
  { key: 'STICK_WATER', what: 'Angle of attack that full stick adds on the water', value: 9.5, unit: '°', kind: 'E', note: 'With it she unsticks at about 1.15 times her stalling speed: 201 km/h for the S.6B. Weyl: take-off and landing speeds of the racers are "in the neighbourhood of 200 km/h".' },
  { key: 'starter', what: 'Starter, from the first throttle to the engine running', value: 2.2, unit: 's', kind: 'E', note: 'A convenience: these engines were started by hand crank or compressed air over minutes.' },
  { key: 'powerLag', what: 'Lag of the power behind the lever, opening / closing', value: 1.1, unit: 's (0.7 closing)', kind: 'E', note: 'A large supercharged engine picking up.' },
  { key: 'touchdown', what: 'A firm arrival: sink over 2.6 m/s, bank over 12°, nose under −1.5°, or over 1.7 times the stalling speed. A mishap: 6 m/s, 35°, −6°, or 2.4 times', value: 2.6, unit: 'm/s', kind: 'E', note: 'No shock absorbers on floats ("the floats are subjected to enormous stresses"). A wing low at touchdown put S1596 over on 16 Sep 1931.' },
  { key: 'ALIGHT_MAX', what: 'The aid lets her onto the water below this multiple of the stalling speed', value: 1.5, unit: '', kind: 'E', note: 'Orlebar approached at 240 km/h in the S.6 and touched at about 165: 1.45 down to 1.0 of her stall.' },
];

/** What the model then does, beside what is in print: computed by the tests, not asserted here. */
export const COMPARE: { what: string; model: string; history: string; src: string[] }[] = [
  { what: 'S.6B take-off', model: '26 to 27 s and about 700 m, off at 204 to 218 km/h', history: 'Quickest in the 1931 race 17 s; the record flight 43 s; the S.6 of 1929 about 60 s and "almost a mile". Speeds "in the neighbourhood of 200 km/h"', src: ['TM712', 'FL31'] },
  { what: 'S.6B closing the throttle at 60 to 70 m and full speed', model: 'about 4.7 km to rest', history: 'Orlebar, of the S.6: "from full throttle at 60 m it takes about 5 km to pull up"', src: ['TM712'] },
  { what: 'S.6B turn at the expert level of the aid', model: '72° of bank, about 3.2 g', history: 'Orlebar: the best turns about 730 m radius at 560 km/h, which is 3.5 g and 73°. Doctrine: under 5 g', src: ['TM712'] },
  { what: 'S.6B alighting', model: 'touches at 1.15 to 1.25 times the stall (200 to 220 km/h at race weight)', history: 'S.6 (lighter): approach 240 km/h, touch about 165 km/h. Weyl tabulates about 200 km/h for the S.6B', src: ['TM712'] },
  { what: 'M.33 stall and landing', model: 'stalls at 111 km/h', history: 'Stall 110 km/h (Le Fana); landing speed 120 km/h (Weyl)', src: ['ENM33', 'TM712'] },
  { what: 'M.33 climb at full power', model: 'about 20 m/s', history: 'Weyl computes (did not measure) 20.0 m/s', src: ['TM712'] },
  { what: 'M.C.72', model: 'take-off 23 to 24 s; stall 173 km/h', history: 'Nothing in print about her take-off, alighting or stall', src: [] },
];

/** For the sound of each engine (prompt 06): what it was and how fast it turned. */
export const ENGINES: Record<string, { engine: string; cylinders: number; engineRpm: number; propRpm: number; blades: number; character: string }> = {
  m33: { engine: 'Curtiss D-12A, water-cooled V-12, unsupercharged, direct drive, on struts above the hull', cylinders: 12, engineRpm: 2200, propRpm: 2200, blades: 2, character: 'An open-exhaust V-12 of 450 hp turning its propeller at engine speed: a hard, even bark. Tired: "misfired and needed careful handling".' },
  s6b: { engine: 'Rolls-Royce R, supercharged V-12 of 36.7 litres, geared', cylinders: 12, engineRpm: 3200, propRpm: 1770, blades: 2, character: 'Very loud: 2,350 hp through stub exhausts with a supercharger whine above it, the big airscrew turning slowly (blade tips near the speed of sound at full power).' },
  mc72: { engine: 'Fiat AS.6, two V-12s in tandem (24 cylinders, 50.3 litres), supercharged, each driving one of two coaxial propellers turning opposite ways', cylinders: 24, engineRpm: 3300, propRpm: 1950, blades: 4, character: 'Twenty-four cylinders: a smoother, denser note than the R, with the beat of two propellers passing each other.' },
};

/** The record as Markdown tables (printed into docs/arcade/04-seaplanes.md and CREDITS.md). */
export function figuresMarkdown(): string {
  const names: Record<string, string> = { m33: 'Macchi M.33 (1925)', s6b: 'Supermarine S.6B (1931)', mc72: 'Macchi-Castoldi M.C.72 (1934)' };
  const kind = (f: Figure): string => (f.kind === 'H' ? `**Historical** (${f.how})` : f.kind === 'D' ? 'Derived from historical figures' : '*Estimate*');
  const src = (f: { src?: string[] }): string => (f.src && f.src.length ? f.src.join(', ') : '');
  const fmt = (f: Figure): string => (f.key === 'powerW' ? `${Math.round(f.value / 1000)} k${f.unit}` : `${f.value} ${f.unit}`.trim());
  const out: string[] = [];
  for (const id of Object.keys(FIGURES)) {
    out.push(`### ${names[id]}`, '', '| Figure | Value | What it is | Source | Notes |', '|---|---|---|---|---|');
    for (const f of FIGURES[id]) out.push(`| ${f.what} | ${fmt(f)} | ${kind(f)} | ${src(f)} | ${f.note} |`);
    out.push('');
  }
  out.push('### Shared by the three (all estimates)', '', '| Figure | Value | Reasoning |', '|---|---|---|');
  for (const f of SHARED) out.push(`| ${f.what} | ${f.value} ${f.unit} | ${f.note} |`);
  out.push('', '### What the model then does, beside what is in print', '', '| | The model | In print | Source |', '|---|---|---|---|');
  for (const c of COMPARE) out.push(`| ${c.what} | ${c.model} | ${c.history} | ${c.src.join(', ')} |`);
  out.push('', '### Sources', '');
  for (const [k, s] of Object.entries(SOURCES)) out.push(`- **${k}**: ${s.title}. ${s.url}`);
  return out.join('\n');
}
