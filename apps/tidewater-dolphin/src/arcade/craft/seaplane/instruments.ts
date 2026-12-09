// The cockpits' instruments — which needle turns with what, and by how much. Pure data and one
// interpolation (no engine, no DOM): tested in test/arcade/seaplane/telemetry.ts.
//
// The refinished models (Codex, 2026-12-08) carry their gauges as named parts in their rest
// poses: a dial face and a needle for each. The tables below are the FlightGear aircraft's own
// (tools/assets/schneider-cockpit-sources.zip, the `<interpolation>` of each instrument's XML;
// GPL v2 like the models they came with, see public/models/arcade/NOTICE.md): the value a gauge
// reads against the angle its needle stands at, in degrees, turning clockwise as the pilot sees
// it. Each needle turns about the line through the middle of its own dial, at right angles to it.
//
// What feeds them is what feeds the propeller and the sound: the tachometers read the crankshaft
// speed that telemetry gives as `engineRpm` (the one propeller speed, through the gearing), the
// airspeed needles the air over the cockpit, the altimeters her height above the sea, the M.33's
// climb needle her rate of climb. So the cockpit cannot say one thing while the propeller and the
// engine's sound say another.
//
// Left still, on purpose: fuel, oil, water and volt gauges, compass, turn needles, magnetos (the
// game models none of them), and the S.6B's throttle lever (its pivot is not in the bundled files).

export type Reading = 'engineRpm' | 'knots' | 'feet' | 'feetPerMin';
export interface Hand {
  /** the needle's node in the model file */
  node: string;
  /** the dial face it turns on (its middle is the pivot, its plane the axis) */
  face: string;
  reads: Reading;
  /** value → degrees, rising in value; outside it the needle stays at the end */
  table?: [number, number][];
  /** or degrees per unit, without limit (an altimeter's hands go round and round) */
  perUnit?: number;
}

const M33_ASI: [number, number][] = [[0, 0], [32.4, 65], [43.2, 113], [54, 175], [64.79, 233], [75.59, 283], [86.39, 332], [97.19, 380], [107.99, 423], [134.99, 515], [161.99, 577], [215.98, 650]];
const M33_VSI: [number, number][] = [[-2000, -173], [-1500, -126], [-1000, -84], [-500, -41.5], [0, 0], [500, 41.5], [1000, 84], [1500, 126], [2000, 173]];
const S6B_ASI: [number, number][] = [[0, 12], [86.9, 28], [104.28, 47], [121.66, 72], [139.04, 98], [156.41, 126], [173.79, 153], [191.17, 177], [208.55, 203], [225.93, 226], [243.31, 244], [260.69, 262], [278.07, 281], [295.45, 297], [312.83, 312], [330.21, 327], [347.59, 345]];
const S6B_RPM: [number, number][] = [[0, 28], [1600, 42], [1800, 58], [2000, 78], [2200, 100], [2400, 123], [2600, 143], [2800, 166], [3000, 190], [3200, 210], [3400, 232], [3600, 252], [3800, 271], [4000, 290], [4200, 306], [4400, 322], [4500, 332]];
const MC72_RPM: [number, number][] = [[0, 0], [500, 40], [1000, 80], [1500, 118], [2000, 155], [2500, 192], [3000, 229], [3500, 268], [4000, 310]];
const MC72_ASI: [number, number][] = [[0, 0], [53.99, 25], [107.99, 77], [161.98, 155], [215.98, 205], [269.97, 257], [323.97, 283], [377.97, 335], [404.96, 360]];
const altimeter = (prefix: string): Hand[] => [0.36, 0.036, 0.0036].map((perUnit, i) => ({ node: `${prefix}_alt-Needle${i + 1}`, face: `${prefix}_face`, reads: 'feet' as const, perUnit }));

export const INSTRUMENTS: Record<string, Hand[]> = {
  m33: [
    // her tachometer has two hands: one turn of the slow one is 10,000 rev/min, of the fast one 1,000
    { node: 'cockpit_rpm-rpm_needle1', face: 'cockpit_rpm-rpm_face', reads: 'engineRpm', table: [[0, 0], [5000, 180]] },
    { node: 'cockpit_rpm-rpm_needle2', face: 'cockpit_rpm-rpm_face', reads: 'engineRpm', table: [[0, 0], [5000, 1800]] },
    { node: 'cockpit_asi-asi_needle', face: 'cockpit_asi-asi_face', reads: 'knots', table: M33_ASI },
    { node: 'cockpit_vsi-vsi_needle', face: 'cockpit_vsi-vsi_face', reads: 'feetPerMin', table: M33_VSI },
    ...altimeter('cockpit_alt-alt'),
  ],
  s6b: [
    { node: 'cockpit_rpm-rpm_needle', face: 'cockpit_rpm-rpm_face', reads: 'engineRpm', table: S6B_RPM },
    { node: 'cockpit_asi-airspeed_needle', face: 'cockpit_asi-airspeed_face', reads: 'knots', table: S6B_ASI },
  ],
  mc72: [
    // two engines, two tachometers; both turn at the one speed the game models
    { node: 'cockpit_Rpm-tachimeter1_needle', face: 'cockpit_Rpm-tachimeter1_face', reads: 'engineRpm', table: MC72_RPM },
    { node: 'cockpit_Rpm-tachimeter2_needle', face: 'cockpit_Rpm-tachimeter2_face', reads: 'engineRpm', table: MC72_RPM },
    { node: 'cockpit_Speed-airspeed_needle', face: 'cockpit_Speed-airspeed_face', reads: 'knots', table: MC72_ASI },
    ...altimeter('cockpit_alt-alt'),
  ],
};

/** where a needle stands for a value, degrees clockwise as the pilot sees it */
export function handDeg(h: Hand, value: number): number {
  if (h.perUnit !== undefined) return value * h.perUnit;
  const t = h.table ?? [];
  if (!t.length) return 0;
  if (value <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (value <= t[i][0]) { const [a, da] = t[i - 1], [b, db] = t[i]; return da + ((db - da) * (value - a)) / (b - a); }
  return t[t.length - 1][1];
}

/** what the gauges read, from the same numbers the propeller, the read-out and the sound take */
export function readings(o: { engineRpm: number; airKmh: number; heightM: number; climbMs: number }): Record<Reading, number> {
  return { engineRpm: o.engineRpm, knots: o.airKmh / 1.852, feet: Math.max(0, o.heightM) * 3.28084, feetPerMin: o.climbMs * 196.85 };
}
